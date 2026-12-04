import Link from "next/link";
import { Logo } from "./logo";
import { ArrowRight } from "./icons";

// Only two actions, on purpose: Sign in and Contact sales.
export function SiteHeader({ tone = "light", active }: { tone?: "light" | "dark"; active?: "contact" }) {
  const onBlue = tone === "light";
  return (
    <header className={onBlue ? "" : "border-b border-line bg-white"}>
      <nav className="mx-auto flex h-16 max-w-[1200px] items-center justify-between px-6 md:h-20">
        <Logo tone={tone} />
        <div className="flex items-center gap-2 text-[0.95rem]">
          <Link
            href="/signin"
            className={`px-4 py-2.5 transition-opacity hover:opacity-70 ${onBlue ? "text-white" : "text-ink"}`}
          >
            Sign in
          </Link>
          <Link
            href="/contact"
            aria-current={active === "contact" ? "page" : undefined}
            className={
              onBlue
                ? "flex items-center gap-2 bg-white px-4 py-2.5 text-ink transition-colors hover:bg-white/90"
                : active === "contact"
                  ? "bg-field px-4 py-2.5 text-ink"
                  : "flex items-center gap-2 bg-ink px-4 py-2.5 text-white hover:bg-ink/85"
            }
          >
            Contact sales
            {onBlue && <ArrowRight />}
          </Link>
        </div>
      </nav>
    </header>
  );
}
