import { storeName } from "../lib/store-config";

export default function HomePage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex h-[68px] w-full max-w-[1200px] items-center justify-between px-4">
          <span className="text-lg font-semibold tracking-tight text-brand">{storeName}</span>
          <span className="rounded-badge bg-tint px-2 py-1 text-xs font-medium text-brand">
            Bangladesh
          </span>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-[1200px] flex-1 flex-col justify-center px-4 py-16">
        <p className="text-sm font-medium text-muted">Phase 1 — foundation</p>
        <h1 className="mt-3 max-w-2xl text-4xl font-semibold leading-tight tracking-tight text-ink sm:text-5xl">
          The storefront foundation is running.
        </h1>
        <p className="mt-5 max-w-2xl text-base leading-relaxed text-muted">
          This build establishes the monorepo, shared design tokens, the API health endpoint and the
          deployment baseline. Catalog browsing, cart and checkout arrive in the phases that own
          them; nothing here pretends to be a finished shop.
        </p>

        <dl className="mt-10 grid max-w-2xl gap-4 sm:grid-cols-2">
          <div className="rounded-card border border-line bg-surface p-5">
            <dt className="text-sm font-medium text-ink">Currency</dt>
            <dd className="mt-1 text-sm text-muted">BDT is the base and charge currency.</dd>
          </div>
          <div className="rounded-card border border-line bg-surface p-5">
            <dt className="text-sm font-medium text-ink">Languages</dt>
            <dd className="mt-1 text-sm text-muted">English default, Bangla from Phase 3.</dd>
          </div>
        </dl>
      </main>

      <footer className="border-t border-line bg-surface">
        <div className="mx-auto w-full max-w-[1200px] px-4 py-6 text-sm text-muted">
          Policies, contact details and business identity are published once supplied by the owner.
        </div>
      </footer>
    </div>
  );
}
