"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { ArrowRight, Eye, EyeOff } from "@/components/icons";
import { useT } from "@/lib/i18n";
import { signIn, type SignInState } from "./actions";

// Demo sign-in: the server action checks the single account from site/.env.local,
// then sends the visitor to the web app dashboard. SSO and password reset are not built yet.
export function SignInForm() {
  const t = useT();
  const [showPassword, setShowPassword] = useState(false);
  const [notice, setNotice] = useState(false);
  const [state, action, pending] = useActionState<SignInState, FormData>(signIn, { error: null });

  const errors = {
    not_configured: t({ fr: "La connexion de démo n'est pas configurée (site/.env.local).", en: "Demo sign-in is not configured (site/.env.local).", zh: "演示登录未配置（site/.env.local）。" }),
    bad_credentials: t({ fr: "Identifiants incorrects.", en: "Wrong e-mail or password.", zh: "邮箱或密码错误。" }),
  };

  return (
    <div>
      <form action={action} className="space-y-5">
        <div>
          <label htmlFor="email" className="mb-2 block font-mono text-[0.7rem] tracking-wider text-muted uppercase">
            {t({ fr: "E-mail professionnel", en: "Work e-mail", zh: "工作邮箱" })}
          </label>
          <input id="email" name="email" type="email" required autoComplete="email" placeholder="you@company.com" className="field" />
        </div>

        <div>
          <div className="mb-2 flex items-baseline justify-between">
            <label htmlFor="password" className="font-mono text-[0.7rem] tracking-wider text-muted uppercase">
              {t({ fr: "Mot de passe", en: "Password", zh: "密码" })}
            </label>
            <button type="button" onClick={() => setNotice(true)} className="text-[0.8rem] text-ink-soft hover:text-ink">
              {t({ fr: "Mot de passe oublié ?", en: "Forgot password?", zh: "忘记密码？" })}
            </button>
          </div>
          <div className="flex items-center border border-line bg-field focus-within:border-ink/50">
            <input
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              required
              autoComplete="current-password"
              placeholder="••••••••"
              className="flex-1 bg-transparent px-4 py-3 outline-none placeholder:text-[#5d616a]"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? t({ fr: "Masquer", en: "Hide", zh: "隐藏" }) : t({ fr: "Afficher", en: "Show", zh: "显示" })}
              className="px-4 text-muted hover:text-ink"
            >
              {showPassword ? <EyeOff /> : <Eye />}
            </button>
          </div>
        </div>

        {state.error && (
          <p role="alert" className="border-l-2 border-ember bg-field px-4 py-3 text-sm text-ember">
            {errors[state.error]}
          </p>
        )}

        <button
          type="submit"
          disabled={pending}
          className="flex w-full items-center justify-between bg-acid px-5 py-3.5 font-medium text-canvas transition-colors hover:bg-acid/85 disabled:opacity-60"
        >
          {pending ? t({ fr: "Connexion…", en: "Signing in…", zh: "登录中…" }) : t({ fr: "Se connecter", en: "Sign in", zh: "登录" })} <ArrowRight />
        </button>
      </form>

      <div className="my-6 flex items-center gap-4 font-mono text-[0.7rem] text-muted">
        <span className="h-px flex-1 bg-line" /> {t({ fr: "ou", en: "or", zh: "或" })} <span className="h-px flex-1 bg-line" />
      </div>

      <button type="button" onClick={() => setNotice(true)} className="w-full border border-line py-3.5 text-ink-soft transition-colors hover:border-ink/40 hover:text-ink">
        {t({ fr: "Continuer avec SSO", en: "Continue with SSO", zh: "使用 SSO 继续" })}
      </button>

      {notice ? (
        <p role="status" className="mt-6 border-l-2 border-acid bg-field px-4 py-3 text-sm text-ink-soft">
          {t({ fr: "L'accès est sur invitation pendant le pilote.", en: "Access is by invitation during the pilot.", zh: "试点期间仅限受邀访问。" })}{" "}
          <Link href="/contact" className="text-acid underline underline-offset-4">
            {t({ fr: "Demandez votre accès", en: "Request access", zh: "申请访问" })}
          </Link>
        </p>
      ) : (
        <p className="mt-8 text-center text-sm text-muted">
          {t({ fr: "Pas encore d'espace ?", en: "No workspace yet?", zh: "还没有工作区？" })}{" "}
          <Link href="/contact" className="inline-flex items-center gap-1 text-ink hover:text-acid">
            {t({ fr: "Parler à un ingénieur", en: "Talk to an engineer", zh: "联系工程师" })} <ArrowRight className="size-3.5" />
          </Link>
        </p>
      )}
    </div>
  );
}
