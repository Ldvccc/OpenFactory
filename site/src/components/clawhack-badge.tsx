// "Built at ClawHack" badge, links to the event page. Icon: public/site-static/brand/clawhack.svg (swap the file to change it).
export const CLAWHACK_URL = "https://clawexplorer.ai/event/luma-evt-1yi8hmha7h33eyb/";
export function ClawHackBadge({ className = "" }: { className?: string }) {
  return (
    <a
      href={CLAWHACK_URL}
      target="_blank"
      rel="noreferrer"
      className={`group inline-flex items-center gap-2.5 border border-line bg-paper/80 py-1.5 pl-1.5 pr-3 backdrop-blur transition-colors hover:border-acid ${className}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/site-static/brand/clawhack.svg" alt="" width={22} height={22} className="size-[22px]" />
      <span className="font-mono text-[0.66rem] uppercase tracking-[0.12em] text-ink-soft">
        Built at <span className="text-ink">ClawHack</span> · OpenClaw Shenzhen
      </span>
      <span className="text-muted transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5">↗</span>
    </a>
  );
}
