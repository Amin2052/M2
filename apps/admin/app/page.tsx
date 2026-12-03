import { redirect } from "next/navigation";

/** The panel has no public landing page: staff go straight to the dashboard. */
export default function HomePage() {
  redirect("/dashboard");
}
