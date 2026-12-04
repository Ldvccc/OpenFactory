import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { Bolt, Phone } from "@/components/icons";
import { ContactForm } from "./contact-form";

export const metadata: Metadata = { title: "Contact sales · OpenFactory" };

const points = [
  {
    icon: Phone,
    title: "Une démo sur votre usine.",
    body: "Voyez les agents lire vos lignes, simuler les options et classer les pannes selon ce qu’elles vous coûtent.",
  },
  {
    icon: Bolt,
    title: "Pensé pour votre existant.",
    body: "Conçu pour se brancher sur votre jumeau numérique et votre supervision (SCADA), avec un humain qui valide chaque action à risque.",
  },
];

export default function ContactPage() {
  return (
    <main className="flex min-h-dvh flex-col bg-white">
      <SiteHeader page="contact" />

      <section className="mx-auto grid w-full max-w-[1200px] flex-1 gap-12 px-6 py-[clamp(2rem,7vh,5rem)] lg:grid-cols-[1fr_1fr] lg:gap-20">
        <div className="flex flex-col">
          <h1 className="display max-w-[13ch] text-[clamp(2.6rem,5vw,4.4rem)]">Parlons de votre usine</h1>

          <ul className="mt-10 space-y-6">
            {points.map(({ icon: Icon, title, body }) => (
              <li key={title} className="flex gap-4">
                <Icon className="mt-1 size-5 shrink-0 text-brand" />
                <p className="font-serif text-[1.2rem] leading-snug text-muted">
                  <span className="text-ink">{title}</span> {body}
                </p>
              </li>
            ))}
          </ul>

          <div className="mt-10 border-t border-line pt-10">
            <p className="display text-[clamp(2rem,3.4vw,2.8rem)]">Be the first to join us.</p>
            <p className="mt-3 max-w-[46ch] text-muted">
              Nous ouvrons OpenFactory à quelques usines pilotes. Laissez vos coordonnées, nous revenons vers vous.
            </p>
          </div>
        </div>

        <div className="border border-line p-6 sm:p-10">
          <ContactForm />
        </div>
      </section>

      <div className="brand-field h-[clamp(3rem,9vh,6rem)]" aria-hidden />
    </main>
  );
}
