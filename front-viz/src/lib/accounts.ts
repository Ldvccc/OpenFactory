// Server only (node:crypto, secrets from env).
import { scryptSync, timingSafeEqual } from "node:crypto";

// Named accounts (firstname.hack@bid.com), read from OF_ACCOUNTS in front-viz/.env.local (never committed):
//   OF_ACCOUNTS="ludovic.hack@bid.com|Ludovic|scrypt$<salt>$<hash>;sacha.hack@bid.com|Sacha|scrypt$<salt>$<hash>"
// Generate a hash with: node scripts/hash_password.mjs

export type Account = { email: string; name: string };

function parse(): (Account & { hash: string })[] {
  return (process.env.OF_ACCOUNTS ?? "")
    .split(";")
    .map((row) => row.trim())
    .filter(Boolean)
    .map((row) => {
      const [email, name, hash] = row.split("|").map((x) => x.trim());
      return { email: (email ?? "").toLowerCase(), name: name ?? "", hash: hash ?? "" };
    })
    .filter((a) => a.email && a.name && a.hash.startsWith("scrypt$"));
}

export function accountsConfigured(): boolean {
  return parse().length > 0 && (process.env.AUTH_SECRET ?? "").length >= 32;
}

export function checkPassword(email: string, password: string): Account | null {
  const acc = parse().find((a) => a.email === email.trim().toLowerCase());
  // Same work whether the account exists or not (no timing hint).
  const [, saltHex, hashHex] = (acc?.hash ?? "scrypt$00$00").split("$");
  const expected = Buffer.from(hashHex ?? "", "hex");
  const got = scryptSync(password, Buffer.from(saltHex ?? "", "hex"), Math.max(32, expected.length));
  if (!acc || expected.length !== got.length || !timingSafeEqual(expected, got)) return null;
  return { email: acc.email, name: acc.name };
}
