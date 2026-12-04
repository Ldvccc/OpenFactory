import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { ProductPreview } from "@/components/product-preview";

// One screen, no scroll (team Figma): header, eyebrow, two-line headline, subline, product preview, footer.
export default function Home() {
  return (
    <main className="flex h-dvh flex-col overflow-hidden bg-brand text-white">
      <SiteHeader page="home" />

      <section className="mx-auto flex w-full max-w-[1240px] flex-1 flex-col items-center justify-center px-6 text-center">
        <p className="font-mono text-[0.72rem] tracking-[0.22em] text-white/85 uppercase">
          L&apos;usine ouverte à l&apos;intelligence collective
        </p>
        <h1 className="display mt-6 text-[clamp(2.6rem,6.4vw,5.6rem)] leading-[0.95]">
          Votre usine, connectée.
          <br />
          Vos agents, aux commandes.
        </h1>
        <p className="mt-6 max-w-[52ch] text-[clamp(1rem,1.35vw,1.2rem)] leading-relaxed text-white/85">
          Un jumeau numérique pour simuler. Des agents OpenClaw pour agir.
          <br className="hidden sm:block" /> Une plateforme open source pour garder la main.
        </p>

        <div className="mt-[clamp(1.5rem,5vh,3.5rem)] w-full max-w-[1000px]">
          <ProductPreview />
        </div>

        <p className="mt-6 flex gap-6 font-mono text-[0.66rem] tracking-[0.12em] text-white/80 uppercase">
          <span>Simuler</span>
          <span className="text-white/40">/</span>
          <span>Orchestrer</span>
          <span className="text-white/40">/</span>
          <span>Agir</span>
        </p>
      </section>

      <SiteFooter />
    </main>
  );
}
