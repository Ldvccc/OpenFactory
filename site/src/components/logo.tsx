import Link from "next/link";

// Wordmark + "Open source" badge, as in the team Figma.
export function Logo({ tone = "light" }: { tone?: "light" | "dark" }) {
  const onBlue = tone === "light";
  return (
    <Link href="/" className="flex items-center gap-4" aria-label="OpenFactory, accueil">
      <span className={`text-[1.6rem] font-semibold tracking-[-0.03em] ${onBlue ? "text-white" : "text-brand"}`}>
        OpenFactory
      </span>
      <span
        className={`border px-2 py-1 font-mono text-[0.62rem] tracking-[0.08em] uppercase ${
          onBlue ? "border-white/45 text-white/85" : "border-line text-brand"
        }`}
      >
        Open source
      </span>
    </Link>
  );
}
