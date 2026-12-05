import { redirect } from "next/navigation";

// The old Account page is now Settings (and Profile); kept so that existing links keep working.
export default function AccountPage() {
  redirect("/settings");
}
