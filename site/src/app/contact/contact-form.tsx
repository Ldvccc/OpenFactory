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
          {state.message} {state.firstName ? `Merci, ${state.firstName}.` : ""}
        </h2>
        <p className="max-w-[40ch] text-muted">Nous revenons vers vous très vite pour préparer une démo sur votre usine.</p>
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-5" noValidate={false}>
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <Label htmlFor="firstName" required>Prénom</Label>
          <input id="firstName" name="firstName" required autoComplete="given-name" placeholder="Prénom" className="field" />
        </div>
        <div>
          <Label htmlFor="lastName" required>Nom</Label>
          <input id="lastName" name="lastName" required autoComplete="family-name" placeholder="Nom" className="field" />
        </div>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <Label htmlFor="email" required>E-mail professionnel</Label>
          <input id="email" name="email" type="email" required autoComplete="email" placeholder="vous@entreprise.com" className="field" />
        </div>
        <div>
          <Label htmlFor="company">Entreprise</Label>
          <input id="company" name="company" autoComplete="organization" placeholder="Entreprise" className="field" />
        </div>
      </div>

      <div>
        <Label htmlFor="source">Comment nous avez-vous connus ?</Label>
        <select id="source" name="source" defaultValue="" className="field appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 16 16%22 fill=%22none%22 stroke=%22%230c0c10%22 stroke-width=%221.5%22><path d=%22m4 6 4 4 4-4%22/></svg>')] bg-[length:16px] bg-[right_1rem_center] bg-no-repeat">
          <option value="" disabled>Choisir une option</option>
          <option value="event">Événement ou hackathon</option>
          <option value="linkedin">LinkedIn</option>
          <option value="word_of_mouth">Bouche-à-oreille</option>
          <option value="search">Moteur de recherche</option>
          <option value="other">Autre</option>
        </select>
      </div>

      <div>
        <Label htmlFor="message">Comment pouvons-nous aider ?</Label>
        <textarea id="message" name="message" rows={3} placeholder="Parlez-nous de votre usine (facultatif)" className="field resize-none" />
      </div>

      {/* Honeypot: hidden from humans, bots fill it */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />

      {state.message && <p role="alert" className="text-sm text-red-600">{state.message}</p>}

      <button
        type="submit"
        disabled={pending}
        className="w-full bg-brand py-3.5 text-[0.95rem] text-white transition-colors hover:bg-brand-deep disabled:opacity-60"
      >
        {pending ? "Envoi…" : "Parler à OpenFactory"}
      </button>
    </form>
  );
}
