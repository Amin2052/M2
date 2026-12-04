"use client";

import Link from "next/link";

import { Card } from "../../../components/ui";
import { useAuth } from "../../../lib/auth";

export default function DashboardPage() {
  const { staff, can } = useAuth();

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-xl font-semibold tracking-tight text-ink">
          Welcome, {staff?.fullName.split(" ")[0] ?? "there"}
        </h1>
        <p className="mt-1 text-sm text-muted">
          Signed in as {staff?.roleName} ({staff?.employeeCode}).
        </p>
      </header>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card
          title="Your access"
          description="Granted by your role; a change takes effect at your next sign-in."
        >
          {staff && staff.permissions.length > 0 ? (
            <ul className="flex flex-wrap gap-2">
              {staff.permissions.map((permission) => (
                <li
                  key={permission}
                  className="rounded-full bg-surface-soft px-2 py-0.5 font-mono text-xs text-muted"
                >
                  {permission}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">This role has no individual permissions.</p>
          )}
        </Card>

        <Card title="Next" description="Sections appear here as each phase of the build lands.">
          <ul className="flex flex-col gap-2 text-sm">
            {can("settings.view") ? (
              <li>
                <Link href="/settings" className="text-primary hover:underline">
                  Store settings
                </Link>
              </li>
            ) : null}
            {can("audit.view") ? (
              <li>
                <Link href="/audit" className="text-primary hover:underline">
                  Audit log
                </Link>
              </li>
            ) : null}
            <li className="text-muted">
              Catalog, orders and inventory arrive in later phases and are not shown as placeholders
              here.
            </li>
          </ul>
        </Card>
      </div>
    </div>
  );
}
