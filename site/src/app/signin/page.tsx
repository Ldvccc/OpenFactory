import type { Metadata } from "next";
import { Logo } from "@/components/logo";
import { SignInForm } from "./signin-form";

export const metadata: Metadata = { title: "Sign in · OpenFactory" };

// Sample exchange with the twin API (output of the hackathon starter simulator, demo values).
const request = `curl -X POST $TWIN_URL/simulate \\
  -d '{"incident_id": "inc-1",
       "action": "repair_robot",
       "horizon_ticks": 60}'`;

const response = `{
  "action": "repair_robot",
  "horizon_ticks": 60,
  "cars_ok_gained": 47,
  "cost_added": 35000,
  "kpis_after": { … }
}`;

export default function SignInPage() {
  return (
    <main className="grid h-dvh lg:grid-cols-2">
      <section className="relative flex flex-col items-center justify-center px-6">
        <div className="absolute top-6 left-6">
          <Logo tone="dark" />
        </div>
        <h1 className="display text-center text-[clamp(2.4rem,4vw,3.6rem)]">Sign in to OpenFactory</h1>
        <p className="mt-3 mb-10 text-center text-muted">Access your plant, your agents and their decisions.</p>
        <SignInForm />
      </section>

      <section className="brand-field relative hidden items-center justify-center overflow-hidden lg:flex" aria-hidden>
        <div className="perspective-floor" />
        <div className="relative z-10 w-[min(560px,82%)] space-y-4 font-mono text-[0.82rem] leading-relaxed">
          <div className="bg-white">
            <div className="border-b border-line px-5 py-3 text-ink">bash</div>
            <pre className="overflow-hidden px-5 py-4 text-ink">{request}</pre>
          </div>
          <div className="bg-white">
            <pre className="overflow-hidden px-5 py-4 text-ink">{response}</pre>
          </div>
        </div>
      </section>
    </main>
  );
}
