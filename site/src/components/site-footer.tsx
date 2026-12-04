export function SiteFooter({ tone = "light" }: { tone?: "light" | "dark" }) {
  const onBlue = tone === "light";
  return (
    <footer
      className={`mx-auto grid w-full max-w-[1240px] grid-cols-3 items-center px-6 py-6 text-[0.82rem] ${
        onBlue ? "text-white/80" : "text-muted"
      }`}
    >
      <span>© 2026 OpenFactory</span>
      <span className="text-center font-mono text-[0.66rem] tracking-[0.1em] uppercase">
        Jumeau numérique × agents OpenClaw
      </span>
      <span className="text-right">Ouvert par nature.</span>
    </footer>
  );
}
