"use client";

import { useActionState } from "react";
import { Check } from "@/components/icons";
import { useT } from "@/lib/i18n";
import { submitLead, type LeadState } from "./actions";

const initialState: LeadState = { ok: false, message: "" };

function Label({ htmlFor, children, required }: { htmlFor: string; children: React.ReactNode; required?: boolean }) {
  return (
    <label htmlFor={htmlFor} className="mb-2 block font-mono text-[0.68rem] tracking-wider text-muted uppercase">
      {children}
      {required && " *"}
    </label>
  );
}

export function ContactForm() {
  const t = useT();
  const [state, formAction, pending] = useActionState(submitLead, initialState);

  const errors: Record<string, string> = {
    name: t({ fr: "Indiquez votre prénom et votre nom.", en: "Please give your first and last name.", zh: "请填写您的姓名。" }),
    email: t({ fr: "Indiquez un e-mail professionnel valide.", en: "Please give a valid work e-mail.", zh: "请填写有效的工作邮箱。" }),
    server: t({ fr: "Un problème est survenu de notre côté. Réessayez.", en: "Something went wrong on our side. Please retry.", zh: "我们这边出了点问题，请重试。" }),
  };

  if (state.ok) {
    return (
      <div className="flex h-full flex-col items-start justify-center gap-4 py-10">
        <span className="grid size-10 place-items-center bg-acid text-canvas">
          <Check />
        </span>
        <h2 className="display text-4xl">
          {t({ fr: "Merci", en: "Thank you", zh: "谢谢" })}
          {state.firstName ? `, ${state.firstName}.` : "."}
        </h2>
        <p className="max-w-[42ch] text-muted">
          {t({
            fr: "Un ingénieur revient vers vous pour regarder votre ligne et vos données.",
            en: "An engineer will get back to you to look at your line and your data.",
            zh: "工程师会尽快联系您，一起查看您的产线和数据。",
          })}
        </p>
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <Label htmlFor="firstName" required>{t({ fr: "Prénom", en: "First name", zh: "名" })}</Label>
          <input id="firstName" name="firstName" required autoComplete="given-name" className="field" />
        </div>
        <div>
          <Label htmlFor="lastName" required>{t({ fr: "Nom", en: "Last name", zh: "姓" })}</Label>
          <input id="lastName" name="lastName" required autoComplete="family-name" className="field" />
        </div>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <Label htmlFor="email" required>{t({ fr: "E-mail professionnel", en: "Work e-mail", zh: "工作邮箱" })}</Label>
          <input id="email" name="email" type="email" required autoComplete="email" placeholder="you@company.com" className="field" />
        </div>
        <div>
          <Label htmlFor="company">{t({ fr: "Usine ou entreprise", en: "Plant or company", zh: "工厂或公司" })}</Label>
          <input id="company" name="company" autoComplete="organization" className="field" />
        </div>
      </div>
      <div>
        <Label htmlFor="source">{t({ fr: "Comment nous avez-vous connus ?", en: "How did you hear about us?", zh: "您是如何了解我们的？" })}</Label>
        <select id="source" name="source" defaultValue="" className="field">
          <option value="" disabled>{t({ fr: "Choisir", en: "Choose", zh: "请选择" })}</option>
          <option value="event">{t({ fr: "Événement ou hackathon", en: "Event or hackathon", zh: "活动或黑客松" })}</option>
          <option value="linkedin">LinkedIn</option>
          <option value="word_of_mouth">{t({ fr: "Bouche-à-oreille", en: "Word of mouth", zh: "口碑" })}</option>
          <option value="search">{t({ fr: "Moteur de recherche", en: "Search engine", zh: "搜索引擎" })}</option>
          <option value="other">{t({ fr: "Autre", en: "Other", zh: "其他" })}</option>
        </select>
      </div>
      <div>
        <Label htmlFor="message">{t({ fr: "Que voulez-vous améliorer ?", en: "What do you want to improve?", zh: "您想改进什么？" })}</Label>
        <textarea
          id="message"
          name="message"
          rows={4}
          placeholder={t({ fr: "Ex. TRS d'une ligne, arrêts au ferrage, temps de réaction de l'astreinte…", en: "E.g. line OEE, body-shop stops, on-call reaction time…", zh: "例如：产线 OEE、焊装停机、值班响应时间…" })}
          className="field resize-none"
        />
      </div>
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
      {state.message && <p role="alert" className="text-sm text-ember">{errors[state.message] ?? errors.server}</p>}
      <button type="submit" disabled={pending} className="w-full bg-acid py-3.5 font-medium text-canvas transition-colors hover:bg-acid/85 disabled:opacity-60">
        {pending ? t({ fr: "Envoi…", en: "Sending…", zh: "发送中…" }) : t({ fr: "Parler à un ingénieur", en: "Talk to an engineer", zh: "联系工程师" })}
      </button>
    </form>
  );
}
