import { readdirSync } from "node:fs";
import path from "node:path";
import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { TeamView } from "./team-view";

export const metadata: Metadata = { title: "Team · OpenFactory" };

// Hackathon photos: drop any .jpg/.png/.webp in public/site-static/hackathon/ and they join the wall.
const PHOTO_DIR = path.join(process.cwd(), "public", "site-static", "hackathon");

function listPhotos(): string[] {
  try {
    return readdirSync(PHOTO_DIR)
      .filter((f) => /\.(jpe?g|png|webp|avif)$/i.test(f))
      .sort()
      .map((f) => `/site-static/hackathon/${encodeURIComponent(f)}`);
  } catch {
    return [];
  }
}

// One screen, no scroll.
export default function TeamPage() {
  return (
    <main className="flex h-dvh flex-col overflow-hidden">
      <SiteHeader />
      <TeamView photos={listPhotos()} />
    </main>
  );
}
