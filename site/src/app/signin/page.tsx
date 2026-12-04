import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { SignInForm } from "./signin-form";

export const metadata: Metadata = { title: "Connexion · OpenFactory" };

const pillars = [
  { n: "01", title: "Un jumeau pour comprendre", body: "Représentez votre usine et ses événements." },
  { n: "02", title: "Des agents pour coordonner", body: "Orchestrez vos actions avec OpenClaw." },
  { n: "03", title: "Un socle ouvert pour construire", body: "Gardez la main sur votre plateforme." },
];

// Split screen from the team Figma: brand panel on the left, sign-in form on the right.
export default function SignInPage() {
  return (
    <main className="flex min-h-dvh flex-col bg-paper">
      <SiteHeader page="signin" />

      <section className="mx-auto grid w-full max-w-[1240px] flex-1 items-center gap-12 px-6 py-6 lg:grid-cols-[1fr_1fr] lg:gap-24">
        <div className="hidden h-full flex-col justify-between bg-brand p-10 text-white lg:flex">
          <div className="dashed-box p-1">
            <p className="font-mono text-[0.7rem] tracking-[0.14em] uppercase">Construire. Simuler. Agir.</p>
            <h1 className="display mt-6 text-[clamp(2.4rem,4.2vw,3.8rem)] leading-[0.95]">
              Le terrain de jeu
              <br />
              de votre usine.
            </h1>
            <p className="mt-6 max-w-[40ch] text-[1.05rem] text-white/90">
              Connectez le terrain, explorez les possibles et laissez vos agents coordonner la suite.
            </p>
          </div>

          <ul className="dashed-box my-8 space-y-3">
            {pillars.map((p) => (
              <li key={p.n} className="flex items-center gap-6 border border-white/15 bg-white/[0.07] px-6 py-4">
                <span className="font-mono text-[0.75rem] text-white/80">{p.n}</span>
                <span>
                  <span className="block text-[1.1rem]">{p.title}</span>
                  <span className="mt-1 block text-[0.88rem] text-white/80">{p.body}</span>
                </span>
              </li>
            ))}
          </ul>

          <div className="dashed-box">
            <p className="display text-[1.6rem]">Votre usine. Vos agents. Vos règles.</p>
            <p className="mt-2 font-mono text-[0.62rem] tracking-[0.1em] text-white/80 uppercase">
              Open source, par conviction.
            </p>
          </div>
        </div>

        <div className="mx-auto w-full max-w-[460px]">
          <p className="font-mono text-[0.7rem] tracking-[0.1em] text-brand uppercase">Votre espace OpenFactory</p>
          <h2 className="display mt-4 text-[clamp(2.4rem,3.6vw,3.2rem)]">Ravi de vous revoir.</h2>
          <p className="mt-3 mb-10 text-muted">Connectez-vous à votre espace de travail.</p>
          <SignInForm />
        </div>
      </section>

      <SiteFooter tone="dark" />
    </main>
  );
}
