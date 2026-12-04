import type { Route } from "next";
import { redirect } from "next/navigation";

/** `/` has no content of its own; English is the default locale. */
export default function IndexPage() {
  redirect("/en" as Route);
}
