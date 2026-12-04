import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Open Factory — Jumeau numérique",
  description: "Hackathon OpenClaw — visualisation du jumeau numérique de l'usine",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
