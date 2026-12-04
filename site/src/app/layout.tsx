import type { Metadata } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import { LangProvider } from "@/lib/i18n";
import "./globals.css";

export const metadata: Metadata = {
  title: "OpenFactory · L'usine que vos agents IA savent lire",
  description:
    "Un jumeau numérique interrogeable, des agents OpenClaw qui simulent et chiffrent chaque option, une validation humaine. Open source.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className={`${GeistSans.variable} ${GeistMono.variable} antialiased`}>
      <body className="min-h-dvh bg-canvas font-sans text-ink">
        <LangProvider>{children}</LangProvider>
      </body>
    </html>
  );
}
