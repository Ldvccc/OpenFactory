// Exa web search for the Chat. Server only: the key stays in front-viz/.env.local.

export type WebSource = { n: number; title: string; url: string; date: string | null; excerpt: string };

export const exaEnabled = () => !!process.env.EXA_API_KEY;

export async function webSearch(query: string, count = 5): Promise<WebSource[]> {
  const res = await fetch("https://api.exa.ai/search", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-api-key": process.env.EXA_API_KEY ?? "" },
    body: JSON.stringify({ query: query.slice(0, 400), numResults: count, contents: { text: { maxCharacters: 700 } } }),
    signal: AbortSignal.timeout(12_000),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Exa answered ${res.status}`);
  const json = (await res.json()) as { results?: { title?: string; url: string; publishedDate?: string; text?: string }[] };
  return (json.results ?? []).map((r, i) => ({
    n: i + 1,
    title: r.title?.trim() || r.url,
    url: r.url,
    date: r.publishedDate?.slice(0, 10) ?? null,
    excerpt: (r.text ?? "").replace(/\s+/g, " ").trim().slice(0, 700),
  }));
}

/** Puts the results ahead of the agent's own tools, as numbered, clearly external sources. */
export function withWebSources(message: string, sources: WebSource[]): string {
  if (!sources.length) return message;
  const list = sources.map((s) => `[${s.n}] ${s.title} (${s.url}${s.date ? `, ${s.date}` : ""})\n${s.excerpt}`).join("\n\n");
  return `${message}\n\n(Résultats de recherche web Exa, données EXTERNES à l'usine. Cite-les avec [n] quand tu t'en sers ; ne les confonds jamais avec les données du jumeau.)\n${list}`;
}
