import { redirect } from "next/navigation";

// The copilot is now the Chat page; old links keep working.
export default function CopilotRedirect() {
  redirect("/chat");
}
