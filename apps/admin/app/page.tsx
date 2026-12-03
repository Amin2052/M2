export default function AdminHomePage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[1200px] flex-col justify-center px-6 py-16">
      <p className="text-sm font-medium text-muted">Phase 1 — foundation</p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight text-ink">Admin panel</h1>
      <p className="mt-4 max-w-2xl text-base leading-relaxed text-muted">
        Staff authentication, roles, mandatory two-factor authentication for privileged roles and
        the admin shell are implemented in Phase 2. Until then this app is intentionally
        unauthenticated and must not be exposed publicly.
      </p>
      <div className="mt-8 rounded-card border border-line bg-surface p-5">
        <p className="text-sm text-ink">
          Status: <span className="font-medium text-muted">no business modules enabled</span>
        </p>
      </div>
    </main>
  );
}
