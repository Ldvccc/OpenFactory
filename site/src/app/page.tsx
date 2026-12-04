import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { ProductPreview } from "@/components/product-preview";
import { ArrowRight } from "@/components/icons";

// One screen, no scroll: header, one-liner, one action, product preview clipped by the fold.
export default function Home() {
  return (
    <main className="brand-field flex h-dvh flex-col overflow-hidden text-white">
      <div className="bg-[#07085e] py-2 text-center font-mono text-[0.7rem] tracking-[0.14em] uppercase">
        Live demo at Claw Hack Shenzhen · Built on OpenClaw
      </div>

      <SiteHeader tone="light" />

      <section className="mx-auto flex w-full max-w-[1200px] flex-1 flex-col items-center px-6 pt-[clamp(1.5rem,7vh,5rem)] text-center">
        <h1 className="display max-w-[16ch] text-[clamp(2.6rem,6.2vw,5.4rem)]">
          AI agents for the factory floor
        </h1>
        <p className="mt-5 max-w-[56ch] text-[clamp(1rem,1.3vw,1.15rem)] text-white/85">
          OpenFactory connects agents to your plant&apos;s digital twin. They simulate every fix before acting, and call
          a human only when it matters.
        </p>
        <Link
          href="/contact"
          className="mt-8 flex items-center gap-2 bg-white px-5 py-3 text-[0.95rem] text-ink transition-colors hover:bg-white/90"
        >
          Contact sales <ArrowRight />
        </Link>

        <div className="mt-[clamp(1.5rem,6vh,4rem)] w-full max-w-[880px] flex-1">
          <ProductPreview />
        </div>
      </section>
    </main>
  );
}
