import { NextResponse } from "next/server";

type ClearbitCompany = {
  name: string;
  domain: string;
  logo?: string;
};

function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .replace(/\u00ae|\u2122|\u00a9/g, " ") // ? ? ?
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenSet(str: string): Set<string> {
  return new Set(normalizeName(str).split(" ").filter(Boolean));
}

function jaccard(a: Set<string>, b: Set<string>): number {
  const inter = new Set([...a].filter((x) => b.has(x))).size;
  const uni = new Set<string>([...a, ...b]).size || 1;
  return inter / uni;
}

function domainMatchesName(domain: string, name: string): boolean {
  const core = normalizeName(name).replace(/(inc|llc|ltd|plc|corp|corporation|company|co)\b/g, "").trim();
  if (!core) return false;
  const host = domain.split(".")[0];
  return host.includes(core.replace(/\s+/g, ""));
}

function scoreCandidate(input: string, candidate: ClearbitCompany): number {
  const a = tokenSet(input);
  const b = tokenSet(candidate.name);
  let score = 0;
  const j = jaccard(a, b);
  score += j * 80; // token overlap dominates
  if (normalizeName(candidate.name) === normalizeName(input)) score += 30; // exact-ish
  if (domainMatchesName(candidate.domain, input)) score += 20; // domain resemblance
  return score;
}

async function verifyDomain(domain: string): Promise<boolean> {
  const url = `https://${domain}`;
  try {
    const res = await fetch(url, { method: "HEAD", redirect: "follow", cache: "no-store" });
    if (res.ok) return true;
  } catch {}
  try {
    const res2 = await fetch(url, { method: "GET", redirect: "follow", cache: "no-store" });
    return res2.ok;
  } catch {
    return false;
  }
}

export const revalidate = 60; // cache API for a minute on the edge/CDN

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const name = (searchParams.get("name") || "").slice(0, 120);
  if (!name.trim()) return NextResponse.json({ error: "Missing name" }, { status: 400 });

  const endpoint = `https://autocomplete.clearbit.com/v1/companies/suggest?query=${encodeURIComponent(name)}`;
  let suggestions: ClearbitCompany[] = [];
  try {
    const res = await fetch(endpoint, { next: { revalidate: 60 } });
    if (res.ok) {
      suggestions = (await res.json()) as ClearbitCompany[];
    }
  } catch {}

  const ranked = suggestions
    .filter((s) => s?.domain && s?.name)
    .map((s) => ({ ...s, score: scoreCandidate(name, s) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 8);

  // verify top few domains in parallel
  const withVerification = await Promise.all(
    ranked.map(async (r) => ({ ...r, verified: await verifyDomain(r.domain) }))
  );

  const best = withVerification.find((r) => r.verified) || withVerification[0];

  return NextResponse.json({
    query: name,
    bestDomain: best?.domain || null,
    candidates: withVerification.map((c) => ({ name: c.name, domain: c.domain, score: c.score, verified: c.verified })),
  });
}
