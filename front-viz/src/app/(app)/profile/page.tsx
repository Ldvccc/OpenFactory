"use client";

// Operator profile. There is no login (the team removed it): the name entered here signs your human
// actions in the twin's audit log (X-Twin-Actor, through the server relay). Kept in this browser.

import Link from "next/link";
import { useEffect, useState } from "react";
import { Card, Chip, PageHeader } from "@/components/ui";
import { API, PROFILE_KEY, readProfile, signOut, type Profile } from "@/lib/twinClient";

type AuditEvent = { seq: number; min: number; type: string; text: string; actor?: string };

export default function ProfilePage() {
  const [profile, setProfile] = useState<Profile>({ name: "", email: "" });
  const [saved, setSaved] = useState<Profile>({ name: "", email: "" });
  const [audit, setAudit] = useState<AuditEvent[] | null>(null);

  useEffect(() => {
    const p = readProfile();
    setTimeout(() => {
      setProfile(p);
      setSaved(p);
    }, 0);
  }, []);

  useEffect(() => {
    if (!saved.name) return;
    fetch(`${API}/audit?actor=${encodeURIComponent(saved.name)}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => setAudit(j.events ?? []))
      .catch(() => setAudit(null));
  }, [saved.name]);

  const dirty = profile.name !== saved.name || profile.email !== saved.email;
  const emailOk = !profile.email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email);
  const save = () => {
    const clean = { name: profile.name.trim().slice(0, 60), email: profile.email.trim().slice(0, 120) };
    try {
      localStorage.setItem(PROFILE_KEY, JSON.stringify(clean));
    } catch {}
    setProfile(clean);
    setSaved(clean);
    window.dispatchEvent(new Event("of-profile"));
  };

  return (
    <div className="pb-12">
      <PageHeader eyebrow="Workspace" title="Profile" />
      <div className="grid max-w-5xl grid-cols-1 gap-4 px-8 lg:grid-cols-2">
        <Card title="Your details">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (emailOk) save();
            }}
            className="flex flex-col gap-4 text-[13.5px]"
          >
            <label className="flex flex-col gap-1.5">
              <span className="text-ink">Name</span>
              <input value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} placeholder="e.g. Ludovic" className="border border-line bg-paper px-3 py-2 outline-none focus:border-acid" />
              <span className="text-[12px] text-muted">Signs your approvals, acknowledgements and other human actions in the twin&apos;s audit log.</span>
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-ink">Email</span>
              <input type="email" value={profile.email} onChange={(e) => setProfile({ ...profile, email: e.target.value })} placeholder="firstname.hack@bid.com" className={`border bg-paper px-3 py-2 outline-none focus:border-acid ${emailOk ? "border-line" : "border-red-500"}`} />
              <span className="text-[12px] text-muted">Kept in this browser only; not sent to the twin.</span>
            </label>
            <div className="flex items-center gap-3">
              <button type="submit" disabled={!dirty || !emailOk} className="bg-acid px-4 py-2 text-[13px] font-medium text-on-acid disabled:opacity-40">Save</button>
              {!dirty && saved.name && <span className="text-[12px] text-muted">Saved in this browser.</span>}
            </div>
          </form>
        </Card>

        <Card title="Password and sign-in">
          <div className="flex flex-col gap-3 text-[13px] leading-relaxed text-ink-soft">
            <p>
              <Chip>no login</Chip>
            </p>
            <p>
              OpenFactory has no user accounts, so there is no password to manage: the team removed sign-in to keep the demo
              simple. Protected actions need the twin&apos;s <b className="font-medium text-ink">human token</b>, held by the web server
              (see <Link href="/settings#security" className="text-acid hover:underline">Access &amp; Security</Link>).
            </p>
          </div>
        </Card>

        <Card title="Your recent signed actions" className="lg:col-span-2" bodyClassName="p-0">
          {!saved.name ? (
            <p className="px-5 py-6 text-[13px] text-muted">Set your name to see the actions signed with it.</p>
          ) : audit == null ? (
            <p className="px-5 py-6 text-[13px] text-muted">Audit log unavailable (twin unreachable).</p>
          ) : audit.length === 0 ? (
            <p className="px-5 py-6 text-[13px] text-muted">No action signed “{saved.name}” in the current run yet.</p>
          ) : (
            <ul className="max-h-[320px] divide-y divide-line overflow-y-auto">
              {[...audit].reverse().slice(0, 50).map((e) => (
                <li key={e.seq} className="flex gap-3 px-5 py-2.5 text-[13px]">
                  <span className="w-16 shrink-0 font-mono text-[11px] text-muted">t={e.min}</span>
                  <span className="min-w-0 flex-1">{e.text}</span>
                  <span className="font-mono text-[11px] text-muted">{e.type}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <div className="flex flex-wrap items-center justify-between gap-3 border border-line bg-paper px-5 py-4 lg:col-span-2">
          <p className="text-[13px] text-ink-soft">Sign out clears your name, email, token and chat history from this browser.</p>
          <button type="button" onClick={signOut} className="border border-red-600 px-4 py-2 text-[13px] font-medium text-red-600 hover:bg-red-600 hover:text-white">
            Sign out
          </button>
        </div>
      </div>
    </div>
  );
}
