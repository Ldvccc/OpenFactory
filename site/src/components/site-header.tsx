import Link from "next/link";
import { Logo } from "./logo";
import { ArrowLeft, ArrowUpRight } from "./icons";

type Page = "home" | "contact" | "signin";

// Two actions only. On the home page: Sign in and Contact sales.
// On inner pages: back to the site, plus the other action.
export function SiteHeader({ page }: { page: Page }) {
  const onBlue = page === "home";
  const outline = onBlue
    ? "border border-white/60 text-white hover:bg-white/10"
    : "border border-line bg-white text-brand hover:border-brand";

  return (
    <header>
      <nav className="mx-auto flex h-20 max-w-[1240px] items-center justify-between px-6 md:h-24">
        <Logo tone={onBlue ? "light" : "dark"} />
        <div className="flex items-center gap-3 text-[0.95rem]">
          {onBlue ? (
            <Link
              href="/signin"
              className="flex items-center gap-2 bg-white px-5 py-3 text-brand transition-colors hover:bg-white/90"
            >
              Sign in <ArrowUpRight />
            </Link>
          ) : (
            <Link href="/" className="hidden items-center gap-2 px-3 py-3 text-ink hover:text-brand sm:flex">
              <ArrowLeft /> Retour au site
            </Link>
          )}
          {page === "contact" ? (
            <Link href="/signin" className={`px-5 py-3 transition-colors ${outline}`}>
              Sign in
            </Link>
          ) : (
            <Link href="/contact" className={`px-5 py-3 transition-colors ${outline}`}>
              Contact sales
            </Link>
          )}
        </div>
      </nav>
    </header>
  );
}
