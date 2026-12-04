// Server only. Web search with Exa (https://exa.ai): the key stays on the server (EXA_API_KEY).
export type Source = { n: number; title: string; url: string; date: string | null; snippet: string };

export function exaConfigured(): boolean {
  return Boolean(process.env.EXA_API_KEY);
}

export async function exaSearch(query: string, numResults = 5): Promise<Source[]> {
  const key = process.env.EXA_API_KEY;
  if (!key) throw new Error("Web search is not configured: add EXA_API_KEY to front-viz/.env.local.");
  const res = await fetch("https://api.exa.ai/search", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-api-key": key },
    body: JSON.stringify({ query, numResults, type: "auto", contents: { highlights: { numSentences: 3 } } }),
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`Exa search failed (HTTP ${res.status}).`);
  const json = (await res.json()) as { results?: { title?: string; url: string; publishedDate?: string; highlights?: string[]; text?: string }[] };
  return (json.results ?? []).map((r, i) => ({
    n: i + 1,
    title: r.title?.trim() || r.url,
    url: r.url,
    date: r.publishedDate ? r.publishedDate.slice(0, 10) : null,
    snippet: (r.highlights?.join(" … ") || r.text || "").slice(0, 500),
  }));
}
