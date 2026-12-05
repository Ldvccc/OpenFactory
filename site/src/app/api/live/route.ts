// Live figures for the marketing site, read server side from the twin's public read API (no CORS, no key).
// One twin read every 2 s at most, whatever the number of visitors. { live: false } when the twin is off
// or answers with an error (e.g. public reads disabled): the page then shows dashes, never "live".
type Live = Record<string, unknown> & { live: boolean };

const TTL_MS = 2000;
let cache: { at: number; value: Promise<Live> } | null = null;

async function read(): Promise<Live> {
  const base = (process.env.TWIN_API_URL ?? "http://127.0.0.1:8080").replace(/\/$/, "");
  try {
    const res = await fetch(`${base}/api/v1/state?view=summary`, { cache: "no-store", signal: AbortSignal.timeout(1500) });
    if (!res.ok) return { live: false };
    const { state: s } = await res.json();
    if (!s) return { live: false };
    const k = s.kpis ?? {};
    const chat = Array.isArray(s.chat) ? s.chat : [];
    const lastAgent = [...chat].reverse().find((m: { author?: string }) => m.author === "agent");
    return {
      live: true,
      t: s.clock?.sim_minute ?? null,
      oee: k.oee_pct ?? null,
      vph: k.throughput_vph ?? null,
      target: k.target_rate_vph ?? null,
      produced: k.vehicles_produced ?? null,
      lostEur: k.lost_value_eur ?? null,
      stations: (s.stations ?? []).map((st: Record<string, unknown>) => ({ id: st.id, name: st.name, andon: st.andon, status: st.status, load: st.load_pct })),
      buffers: (s.buffers ?? []).map((b: Record<string, unknown>) => ({ level: b.level_veh ?? null, max: b.max_veh ?? null })),
      agent: lastAgent?.text ? String(lastAgent.text).slice(0, 220) : null,
    };
  } catch {
    return { live: false };
  }
}

export async function GET() {
  if (!cache || Date.now() - cache.at > TTL_MS) cache = { at: Date.now(), value: read() };
  return Response.json(await cache.value, { headers: { "Cache-Control": "no-store" } });
}
