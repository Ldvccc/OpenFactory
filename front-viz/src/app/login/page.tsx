"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import LangSwitch from "@/components/shell/LangSwitch";
import { LogoMark } from "@/components/shell/Pixel";
import ThemeToggle from "@/components/shell/ThemeToggle";
import { useT } from "@/lib/i18n";

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}

function LoginForm() {
  const t = useT();
  const router = useRouter();
  const next = useSearchParams().get("next");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<"bad_credentials" | "not_configured" | "network" | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
      const json = await res.json();
      if (!json.ok) return setError(json.error === "not_configured" ? "not_configured" : "bad_credentials");
      // Only same-site paths, never an absolute URL from the query string.
      router.replace(next && next.startsWith("/") && !next.startsWith("//") ? next : "/supervision");
    } catch {
      setError("network");
    } finally {
      setBusy(false);
    }
  };

  const messages = {
    bad_credentials: t({ en: "Wrong email or password.", fr: "Email ou mot de passe incorrect.", zh: "邮箱或密码错误。" }),
    not_configured: t({ en: "Sign-in is not configured on this server (AUTH_SECRET, BID_PASSWORD_SHA256).", fr: "La connexion n'est pas configurée sur ce serveur (AUTH_SECRET, BID_PASSWORD_SHA256).", zh: "服务器未配置登录（AUTH_SECRET、BID_PASSWORD_SHA256）。" }),
    network: t({ en: "Server unreachable.", fr: "Serveur injoignable.", zh: "无法连接服务器。" }),
  };

  return (
    <main className="site-grid flex min-h-full flex-col bg-canvas text-ink">
      <div className="flex items-center justify-end gap-2 p-4">
        <LangSwitch />
        <ThemeToggle />
      </div>
      <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-6 pb-24">
        <LogoMark size={34} />
        <p className="eyebrow mt-8">BID · OpenFactory</p>
        <h1 className="mt-2 text-[28px] font-light tracking-tight">{t({ en: "Sign in to the plant", fr: "Connexion à l'usine", zh: "登录工厂" })}</h1>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          className="mt-8 flex flex-col gap-3"
        >
          <label className="flex flex-col gap-1.5 text-[12px] text-muted">
            {t({ en: "Work email", fr: "Email professionnel", zh: "工作邮箱" })}
            <input type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="firstname.hack@bid.com" className="border border-line bg-paper px-3 py-2.5 text-[14px] text-ink outline-none focus:border-acid" />
          </label>
          <label className="flex flex-col gap-1.5 text-[12px] text-muted">
            {t({ en: "Password", fr: "Mot de passe", zh: "密码" })}
            <input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className="border border-line bg-paper px-3 py-2.5 text-[14px] text-ink outline-none focus:border-acid" />
          </label>
          {error && <p className="text-[12.5px] text-red-700">{messages[error]}</p>}
          <button type="submit" disabled={busy} className="mt-2 bg-acid px-4 py-2.5 text-[14px] font-medium text-on-acid disabled:opacity-50">
            {busy ? "…" : t({ en: "Sign in", fr: "Se connecter", zh: "登录" })}
          </button>
        </form>
        <p className="mt-6 font-mono text-[10.5px] leading-relaxed text-muted">
          {t({ en: "BID is a fictional company. Test accounts only.", fr: "BID est une entreprise fictive. Comptes de test uniquement.", zh: "BID 为虚构公司，仅限测试账号。" })}
        </p>
      </div>
    </main>
  );
}
