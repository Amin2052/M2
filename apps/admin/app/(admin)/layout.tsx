"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";

import { Button, Spinner } from "../../components/ui";
import { useAuth } from "../../lib/auth";

interface NavItem {
  href: string;
  label: string;
  /** `null` means every signed-in staff member sees the entry. */
  permission: string | null;
}

/** Navigation is filtered by permission, and the API enforces it again. */
const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Overview", permission: null },
  { href: "/catalog", label: "Catalog", permission: "catalog.view" },
  { href: "/catalog/change-requests", label: "Change approvals", permission: "catalog.publish" },
  { href: "/settings", label: "Settings", permission: "settings.view" },
  { href: "/audit", label: "Audit log", permission: "audit.view" },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { status, staff, can, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (status === "anonymous") router.replace("/login");
  }, [status, router]);

  if (status === "loading") {
    return (
      <main className="grid min-h-dvh place-items-center">
        <Spinner className="size-6 text-primary" />
      </main>
    );
  }

  if (status === "anonymous" || !staff) return null;

  return (
    <div className="flex min-h-dvh">
      <aside className="hidden w-60 shrink-0 flex-col border-r border-line bg-surface px-3 py-5 md:flex">
        <p className="px-2 text-sm font-semibold tracking-tight text-ink">BD Commerce</p>
        <p className="px-2 text-xs text-muted">Staff panel</p>

        <nav className="mt-6 flex flex-col gap-1">
          {NAV_ITEMS.filter((item) => item.permission === null || can(item.permission)).map(
            (item) => {
              const active = pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`rounded-[var(--radius-control)] px-3 py-2 text-sm ${
                    active
                      ? "bg-primary/10 font-medium text-primary"
                      : "text-muted hover:bg-surface-soft hover:text-ink"
                  }`}
                >
                  {item.label}
                </Link>
              );
            },
          )}
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-4 border-b border-line bg-surface px-5 py-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-ink">{staff.fullName}</p>
            <p className="truncate text-xs text-muted">
              {staff.employeeCode} · {staff.roleName}
            </p>
          </div>
          <Button variant="ghost" onClick={() => void logout()}>
            Sign out
          </Button>
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 px-5 py-6">{children}</main>
      </div>
    </div>
  );
}
