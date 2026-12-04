"use client";

import { useEffect, useState } from "react";
import { Button, Card, Chip } from "@/components/ui";
import { useT } from "@/lib/i18n";

// The user's own Anthropic key (see app/api/copilot/key). Used on the Chat page and in Settings.
type KeyStatus = { enabled: boolean; hint: string | null };

const listeners = new Set<(k: KeyStatus | null) => void>();
/** Lets the Chat page clear the chip when the server drops a rejected key. */
export const announceKeyCleared = () => listeners.forEach((l) => l({ enabled: true, hint: null }));

export default function ApiKeyCard() {
  const t = useT();
  const [key, setKey] = useState<KeyStatus | null>(null);
  const [input, setInput] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch("/api/copilot/key").then((r) => r.json()).then(setKey).catch(() => setKey(null));
    listeners.add(setKey);
    return () => {
      listeners.delete(setKey);
    };
  }, []);

  const save = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/copilot/key", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key: input.trim() }) });
      const json = await res.json();
      if (json.ok) {
        setKey({ enabled: true, hint: json.hint });
        setInput("");
      } else setMsg(json.error ?? "Could not save the key.");
    } catch {
      setMsg("Could not save the key.");
    } finally {
      setBusy(false);
    }
  };
  const forget = async () => {
    await fetch("/api/copilot/key", { method: "DELETE" }).catch(() => null);
    setKey((k) => (k ? { ...k, hint: null } : k));
  };

  return (
    <Card title={t({ en: "Your Anthropic API key", fr: "Votre clé API Anthropic", zh: "你的 Anthropic API 密钥" })}>
      {key?.hint ? (
        <div className="flex items-center justify-between gap-2">
          <Chip tone="ok">{key.hint}</Chip>
          <Button onClick={forget}>{t({ en: "Remove", fr: "Retirer", zh: "移除" })}</Button>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
          className="flex flex-col gap-2"
        >
          <input type="password" autoComplete="off" value={input} onChange={(e) => setInput(e.target.value)} placeholder="sk-ant-…" disabled={busy || key?.enabled === false} className="border border-line bg-transparent px-2.5 py-1.5 font-mono text-[12px] outline-none focus:border-acid" />
          <button type="submit" disabled={busy || !input.trim()} className="bg-acid px-3 py-1.5 text-[12.5px] font-medium text-on-acid disabled:opacity-40">
            {busy ? t({ en: "Checking…", fr: "Vérification…", zh: "验证中…" }) : t({ en: "Save key", fr: "Enregistrer", zh: "保存密钥" })}
          </button>
        </form>
      )}
      {msg && <p className="mt-2 text-[11.5px] text-red-700">{msg}</p>}
      <p className="mt-3 text-[11.5px] leading-relaxed text-muted">
        {key?.enabled === false
          ? t({ en: "Personal keys are not enabled on this server.", fr: "Les clés personnelles ne sont pas activées sur ce serveur.", zh: "此服务器未启用个人密钥。" })
          : t({
              en: "The agents run on your own key, so usage is billed to you. Checked, then kept encrypted in an httpOnly cookie for 12 h. Never stored on the server.",
              fr: "Les agents tournent sur votre clé : l'usage vous est facturé. Vérifiée, puis gardée chiffrée 12 h dans un cookie httpOnly. Jamais stockée sur le serveur.",
              zh: "智能体使用你自己的密钥运行，费用计入你的账户。验证后加密保存在 httpOnly Cookie 中 12 小时，不会存储在服务器上。",
            })}
      </p>
    </Card>
  );
}
