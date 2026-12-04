import { VISUAL_COLOR, VISUAL_LEGEND } from "@/lib/status";

export default function StatusLegend() {
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-1 rounded-lg border border-slate-200 bg-white/95 px-3 py-1.5 text-[11px] text-slate-700 shadow-sm">
      {VISUAL_LEGEND.map((l) => (
        <li key={l.status} className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: VISUAL_COLOR[l.status] }} />
          {l.label}
        </li>
      ))}
    </ul>
  );
}
