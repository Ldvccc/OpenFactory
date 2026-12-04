// Minimal markdown renderer for agent reports: headings, bullets, tables, bold, inline code.
import type { ReactNode } from "react";

function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) return <strong key={i} className="font-semibold text-ink">{part.slice(2, -2)}</strong>;
    if (part.startsWith("`") && part.endsWith("`")) return <code key={i} className="bg-slate-200 px-1 font-mono text-[12px]">{part.slice(1, -1)}</code>;
    return part;
  });
}

export default function Markdown({ text }: { text: string }) {
  const lines = text.split("\n");
  const out: ReactNode[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (/^\s*\|/.test(line)) {
      const rows: string[][] = [];
      while (i < lines.length && /^\s*\|/.test(lines[i])) {
        if (!/^\s*\|[\s:|-]+\|\s*$/.test(lines[i])) rows.push(lines[i].trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim()));
        i++;
      }
      const [head, ...body] = rows;
      out.push(
        <div key={`t${i}`} className="my-2 overflow-x-auto border border-line">
          <table className="w-full text-left text-[12.5px]">
            <thead><tr className="border-b border-line bg-slate-50">{head?.map((h, j) => <th key={j} className="px-3 py-1.5 font-mono text-[10.5px] font-normal uppercase tracking-wider text-muted">{inline(h)}</th>)}</tr></thead>
            <tbody>{body.map((r, k) => <tr key={k} className="border-b border-line/60 last:border-0">{r.map((c, j) => <td key={j} className="px-3 py-1.5 font-mono tabular-nums">{inline(c)}</td>)}</tr>)}</tbody>
          </table>
        </div>,
      );
      continue;
    }
    const h = line.match(/^(#{1,4})\s+(.*)/);
    if (h) out.push(<p key={i} className="eyebrow mb-1 mt-4 !text-[10.5px] !text-acid first:mt-0">{h[2]}</p>);
    else if (/^\s*[-*]\s+/.test(line)) out.push(<p key={i} className="flex gap-2 py-0.5 text-[13.5px] leading-relaxed"><span className="text-muted">▪</span><span>{inline(line.replace(/^\s*[-*]\s+/, ""))}</span></p>);
    else if (line.trim()) out.push(<p key={i} className="py-0.5 text-[13.5px] leading-relaxed">{inline(line)}</p>);
    i++;
  }
  return <div>{out}</div>;
}
