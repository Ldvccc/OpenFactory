import { cookies } from "next/headers";
import { ORG } from "@/lib/accounts";
import { SESSION_COOKIE, authConfigured, readSession } from "@/lib/session";

export async function GET() {
  const user = await readSession((await cookies()).get(SESSION_COOKIE)?.value);
  return Response.json({ authRequired: authConfigured(), user, org: ORG });
}
