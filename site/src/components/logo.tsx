import Link from "next/link";

// Mark: a production line seen from above, three stations and a flow.
export function Logo({ tone = "light" }: { tone?: "light" | "dark" }) {
  const text = tone === "light" ? "text-white" : "text-ink";
  const mark = tone === "light" ? "text-white" : "text-brand";
  return (
    <Link href="/" className={`flex items-center gap-2 ${text}`} aria-label="OpenFactory home">
      <svg viewBox="0 0 24 24" className={`size-6 ${mark}`} fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
        <rect x="2.5" y="9" width="5" height="6" />
        <rect x="9.5" y="5" width="5" height="14" />
        <rect x="16.5" y="9" width="5" height="6" fill="currentColor" />
      </svg>
      <span className="text-[1.35rem] font-medium tracking-[-0.02em]">OpenFactory</span>
    </Link>
  );
}
