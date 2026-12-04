"use server";

import { appendFile, mkdir } from "node:fs/promises";
import path from "node:path";

export type LeadState = { ok: boolean; message: string; firstName?: string };

const SOURCES = ["event", "linkedin", "word_of_mouth", "search", "other"] as const;
const LEADS_FILE = path.join(process.cwd(), ".data", "leads.jsonl");

function text(form: FormData, key: string, max: number): string {
  return String(form.get(key) ?? "").trim().slice(0, max);
}

// Stores a demo request locally (site/.data/leads.jsonl, gitignored).
// TODO(backend): send to the team API / CRM once docs/10_API_SPECIFICATIONS.md defines it.
export async function submitLead(_prev: LeadState, form: FormData): Promise<LeadState> {
  if (text(form, "website", 200)) {
    return { ok: true, message: "Merci." }; // honeypot filled: silently ignore bots
  }

  const lead = {
    firstName: text(form, "firstName", 80),
    lastName: text(form, "lastName", 80),
    email: text(form, "email", 160).toLowerCase(),
    company: text(form, "company", 120),
    source: text(form, "source", 40),
    message: text(form, "message", 2000),
  };

  if (!lead.firstName || !lead.lastName) {
    return { ok: false, message: "Indiquez votre prénom et votre nom." };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(lead.email)) {
    return { ok: false, message: "Indiquez un e-mail professionnel valide." };
  }
  if (lead.source && !SOURCES.includes(lead.source as (typeof SOURCES)[number])) {
    lead.source = "other";
  }

  try {
    await mkdir(path.dirname(LEADS_FILE), { recursive: true });
    await appendFile(LEADS_FILE, JSON.stringify({ ...lead, receivedAt: new Date().toISOString() }) + "\n", "utf8");
  } catch {
    return { ok: false, message: "Un problème est survenu de notre côté. Réessayez." };
  }

  return { ok: true, message: "Vous êtes sur la liste.", firstName: lead.firstName };
}
