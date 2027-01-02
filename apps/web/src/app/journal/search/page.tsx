import { redirect } from "next/navigation";

export default function LegacySearchPage() {
  redirect("/search?kind=journal");
}
