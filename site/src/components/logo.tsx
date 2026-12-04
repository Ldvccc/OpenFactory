import Link from "next/link";
import { Pixel } from "./pixel";

export function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2.5" aria-label="OpenFactory">
      <span className="grid size-7 place-items-center bg-acid text-canvas">
        <Pixel name="factory" size={16} />
      </span>
      <span className="text-[1.15rem] font-semibold tracking-[-0.03em] text-ink">OpenFactory</span>
      <span className="hidden border border-line px-1.5 py-0.5 font-mono text-[0.58rem] tracking-[0.1em] text-muted uppercase sm:inline">
        Open source
      </span>
    </Link>
  );
}
