// Live figures for the marketing site, read server side from the twin's public read API
// (no CORS, no key: reads are public). Falls back to { live: false } when the twin is off.
export async function GET() {
  const base = (process.env.TWIN_API_URL ?? "http://127.0.0.1:8080").replace(/\/$/, "");
  try {
    const res = await fetch(`${base}/api/v1/state?view=summary`, { cache: "no-store", signal: AbortSignal.timeout(1500) });
    const { state: s } = await res.json();
    const k = s?.kpis ?? {};
    const chat = Array.isArray(s?.chat) ? s.chat : [];
    const lastAgent = [...chat].reverse().find((m: { author?: string }) => m.author === "agent");
    return Response.json({
      live: true,
      t: s?.clock?.sim_minute ?? null,
      oee: k.oee_pct ?? null,
      vph: k.throughput_vph ?? null,
      target: k.target_rate_vph ?? null,
      produced: k.vehicles_produced ?? null,
      lostEur: k.lost_value_eur ?? null,
      stations: (s?.stations ?? []).map((st: Record<string, unknown>) => ({ id: st.id, name: st.name, andon: st.andon, status: st.status, load: st.load_pct })),
      buffers: (s?.buffers ?? []).map((b: Record<string, unknown>) => ({ level: b.level_veh ?? null, max: b.max_veh ?? null })),
      agent: lastAgent?.text ? String(lastAgent.text).slice(0, 220) : null,
    });
  } catch {
    return Response.json({ live: false });
  }
}
