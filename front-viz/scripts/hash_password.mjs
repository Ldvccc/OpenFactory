// Hash a password for OF_ACCOUNTS (front-viz/.env.local). Usage: node scripts/hash_password.mjs <password>
import { randomBytes, scryptSync } from "node:crypto";

const pwd = process.argv[2];
if (!pwd || pwd.length < 8) {
  console.error("Usage: node scripts/hash_password.mjs <password of at least 8 characters>");
  process.exit(1);
}
const salt = randomBytes(16);
console.log(`scrypt$${salt.toString("hex")}$${scryptSync(pwd, salt, 32).toString("hex")}`);
