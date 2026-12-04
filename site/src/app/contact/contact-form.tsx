"use client";

import { useActionState } from "react";
import { submitLead, type LeadState } from "./actions";
import { Check } from "@/components/icons";

const initialState: LeadState = { ok: false, message: "" };

function Label({ htmlFor, children, required }: { htmlFor: string; children: React.ReactNode; required?: boolean }) {
  return (
    <label htmlFor={htmlFor} className="mb-2 block text-[0.92rem] text-ink">
      {children}
      {required && " *"}
    </label>
  );
}

export function ContactForm() {
  const [state, formAction, pending] = useActionState(submitLead, initialState);

  if (state.ok) {
    return (
      <div className="flex h-full flex-col items-start justify-center gap-4 py-10">
        <span className="flex size-10 items-center justify-center bg-brand text-white">
          <Check />
        </span>
        <h2 className="display text-4xl">
          {state.message} {state.firstName ? `Thank you, ${state.firstName}.` : ""}
        </h2>
        <p className="max-w-[40ch] text-muted">We&apos;ll reach out shortly to set up a demo for your plant.</p>
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-5" noValidate={false}>
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <Label htmlFor="firstName" required>First name</Label>
          <input id="firstName" name="firstName" required autoComplete="given-name" placeholder="First name" className="field" />
        </div>
        <div>
          <Label htmlFor="lastName" required>Last name</Label>
          <input id="lastName" name="lastName" required autoComplete="family-name" placeholder="Last name" className="field" />
        </div>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <Label htmlFor="email" required>Work email</Label>
          <input id="email" name="email" type="email" required autoComplete="email" placeholder="name@company.com" className="field" />
        </div>
        <div>
          <Label htmlFor="company">Company</Label>
          <input id="company" name="company" autoComplete="organization" placeholder="Company" className="field" />
        </div>
      </div>

      <div>
        <Label htmlFor="source">How did you hear about us?</Label>
        <select id="source" name="source" defaultValue="" className="field appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 16 16%22 fill=%22none%22 stroke=%22%230c0c10%22 stroke-width=%221.5%22><path d=%22m4 6 4 4 4-4%22/></svg>')] bg-[length:16px] bg-[right_1rem_center] bg-no-repeat">
          <option value="" disabled>Select an option</option>
          <option value="event">Event or hackathon</option>
          <option value="linkedin">LinkedIn</option>
          <option value="word_of_mouth">Word of mouth</option>
          <option value="search">Search engine</option>
          <option value="other">Other</option>
        </select>
      </div>

      <div>
        <Label htmlFor="message">How can we help?</Label>
        <textarea id="message" name="message" rows={3} placeholder="Tell us about your plant (optional)" className="field resize-none" />
      </div>

      {/* Honeypot: hidden from humans, bots fill it */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />

      {state.message && <p role="alert" className="text-sm text-red-600">{state.message}</p>}

      <button
        type="submit"
        disabled={pending}
        className="w-full bg-ink py-3.5 text-[0.95rem] text-white transition-colors hover:bg-ink/85 disabled:opacity-60"
      >
        {pending ? "Sending…" : "Talk to OpenFactory"}
      </button>
    </form>
  );
}
