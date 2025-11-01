"use client";

import { useCallback, useMemo, useState } from "react";

type Candidate = {
  name: string;
  domain: string;
  score: number;
  verified: boolean;
};

export default function Page() {
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [best, setBest] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<Candidate[]>([]);

  const disabled = useMemo(() => !query.trim() || loading, [query, loading]);

  const search = useCallback(async () => {
    setError(null);
    setLoading(true);
    setBest(null);
    setCandidates([]);
    try {
      const res = await fetch(`/api/resolve-domain?name=${encodeURIComponent(query)}`, { cache: "no-store" });
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
      const data = await res.json();
      setBest(data.bestDomain ?? null);
      setCandidates(data.candidates ?? []);
      if (!data.bestDomain && (!data.candidates || data.candidates.length === 0)) {
        setError("No results found.");
      }
    } catch (e: any) {
      setError(e?.message || "Something went wrong");
    } finally {
      setLoading(false);
    }
  }, [query]);

  const onSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (disabled) return;
      search();
    },
    [disabled, search]
  );

  const copy = useCallback(async (text: string) => {
    try { await navigator.clipboard.writeText(text); } catch {}
  }, []);

  return (
    <div className="container">
      <div className="card">
        <div className="header">
          <span className="badge">AI Utility</span>
          <h1 className="h1">Company URL Finder</h1>
        </div>
        <p className="p">Enter a company name to find its official website.</p>
        <form className="form" onSubmit={onSubmit}>
          <input
            className="input"
            placeholder="e.g. Acme Corporation"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Company name"
          />
          <button className="button" type="submit" disabled={disabled}>
            {loading ? "Searching?" : "Find URL"}
          </button>
        </form>

        {error && <div className="results"><div className="result">{error}</div></div>}

        {(best || candidates.length > 0) && (
          <div className="results">
            {best && (
              <div className="result">
                <div className="row">
                  <div>
                    <div className="meta">Best match</div>
                    <a className="url" href={`https://${best}`} target="_blank" rel="noreferrer">
                      {best}
                    </a>
                  </div>
                  <button className="copy" onClick={() => copy(best!)}>Copy</button>
                </div>
              </div>
            )}

            {candidates.length > 0 && (
              <div className="result">
                <div className="meta">Candidates</div>
                <div style={{ display: "grid", gap: 8 }}>
                  {candidates.map((c) => (
                    <div key={c.domain} className="row">
                      <div>
                        <div style={{ color: c.verified ? "#86efac" : "#fbbf24", fontSize: 13 }}>
                          {c.verified ? "Verified" : "Unverified"} ? score {Math.round(c.score)}
                        </div>
                        <a className="url" href={`https://${c.domain}`} target="_blank" rel="noreferrer">
                          {c.name} ? {c.domain}
                        </a>
                      </div>
                      <button className="copy" onClick={() => copy(c.domain)}>Copy</button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="footer">Tip: Press <span className="kbd">Enter</span> to search</div>
          </div>
        )}
      </div>
    </div>
  );
}
