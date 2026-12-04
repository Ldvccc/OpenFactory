"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { ArrowRight, Eye, EyeOff } from "@/components/icons";
import { signIn, type SignInState } from "./actions";

// Demo sign-in: the server action checks the single account from site/.env.local,
// then sends the visitor to the web app dashboard. SSO and password reset are not built yet.
export function SignInForm() {
  const [showPassword, setShowPassword] = useState(false);
  const [notice, setNotice] = useState(false);
  const [state, action, pending] = useActionState<SignInState, FormData>(signIn, { error: null });

  return (
    <div>
      <form action={action} className="space-y-6">
        <div>
          <label htmlFor="email" className="mb-2 block text-[0.92rem] font-medium">
            E-mail professionnel
          </label>
          <input
            id="email"
            name="email"
            type="email"
            required
            autoComplete="email"
            placeholder="vous@entreprise.com"
            className="w-full border border-line bg-white px-4 py-3.5 outline-none placeholder:text-[#9a9aa3] focus:border-brand"
          />
        </div>

        <div>
          <div className="mb-2 flex items-baseline justify-between">
            <label htmlFor="password" className="text-[0.92rem] font-medium">
              Mot de passe
            </label>
            <button type="button" onClick={() => setNotice(true)} className="text-[0.85rem] text-brand hover:underline">
              Mot de passe oublié ?
            </button>
          </div>
          <div className="flex items-center border border-line bg-white focus-within:border-brand">
            <input
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              required
              autoComplete="current-password"
              placeholder="Saisissez votre mot de passe"
              className="flex-1 bg-transparent px-4 py-3.5 outline-none placeholder:text-[#9a9aa3]"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
              className="px-4 text-muted hover:text-ink"
            >
              {showPassword ? <EyeOff /> : <Eye />}
            </button>
          </div>
        </div>

        {state.error && (
          <p role="alert" className="border-l-2 border-red-600 bg-white px-4 py-3 text-sm text-red-700">
            {state.error}
          </p>
        )}

        <button
          type="submit"
          disabled={pending}
          className="flex w-full items-center justify-between bg-brand px-6 py-4 text-[1rem] text-white transition-colors hover:bg-brand-deep disabled:opacity-60"
        >
          {pending ? "Connexion…" : "Se connecter"} <ArrowRight />
        </button>
      </form>

      <div className="my-6 flex items-center gap-4 text-sm text-muted">
        <span className="h-px flex-1 bg-line" /> ou <span className="h-px flex-1 bg-line" />
      </div>

      <button
        type="button"
        onClick={() => setNotice(true)}
        className="w-full border border-line bg-white py-4 text-[1rem] transition-colors hover:border-brand"
      >
        Continuer avec SSO
      </button>

      {notice ? (
        <p role="status" className="mt-6 border-l-2 border-brand bg-white px-4 py-3 text-sm">
          L&apos;accès est sur invitation pendant le pilote.{" "}
          <Link href="/contact" className="text-brand underline underline-offset-4">
            Demandez votre accès
          </Link>{" "}
          et nous configurons votre usine.
        </p>
      ) : (
        <p className="mt-8 text-center text-sm text-muted">
          Pas encore d&apos;espace de travail ?
          <br />
          <Link href="/contact" className="mt-1 inline-flex items-center gap-1 text-brand hover:underline">
            Contactez notre équipe <ArrowRight className="size-3.5" />
          </Link>
        </p>
      )}
    </div>
  );
}
