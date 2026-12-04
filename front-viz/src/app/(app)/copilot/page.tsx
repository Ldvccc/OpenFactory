import { redirect } from "next/navigation";

// The Copilot became the Chat page (agents + web search).
export default function CopilotPage() {
  redirect("/chat");
}
