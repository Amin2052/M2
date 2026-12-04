import type { Metadata } from "next";
import { SUPPORTED_LOCALES, resolveLocale, type Locale } from "@bd/contracts";

import "../../globals.css";
import { getCategories } from "../../../lib/catalog";
import { localePath, otherLocale, t } from "../../../lib/i18n";
import { storeName } from "../../../lib/store-config";

// The catalog is live data and the API may be down at build time; rendering at
// request time keeps a stale "unavailable" page from being served from the cache.
export const dynamic = "force-dynamic";

export function generateStaticParams() {
  return SUPPORTED_LOCALES.map((locale) => ({ locale }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const locale = resolveLocale((await params).locale);
  const title = locale === "bn" ? `${storeName} — অনলাইন স্টোর` : `${storeName} — Online store`;
  return {
    title: { default: title, template: `%s | ${storeName}` },
    description: t(locale, "home.heroBody"),
    alternates: {
      canonical: localePath(locale),
      languages: { en: localePath("en"), bn: localePath("bn") },
    },
  };
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const locale: Locale = resolveLocale((await params).locale);
  const categories = await getCategories(locale);
  const navCategories = categories.ok ? categories.data.items.slice(0, 6) : [];

  return (
    <html lang={locale}>
      <body>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-[var(--radius-control)] focus:bg-surface focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-brand"
        >
          {locale === "bn" ? "মূল কন্টেন্টে যান" : "Skip to content"}
        </a>

        <header className="border-b border-line bg-surface">
          <div className="mx-auto flex h-[68px] w-full max-w-[1200px] items-center gap-4 px-4">
            <a
              href={localePath(locale)}
              className="text-lg font-semibold tracking-tight text-brand"
            >
              {storeName}
            </a>

            <nav aria-label={t(locale, "nav.categories")} className="hidden flex-1 md:block">
              <ul className="flex items-center gap-5">
                {navCategories.map((category) => (
                  <li key={category.id}>
                    <a
                      href={localePath(locale, `category/${category.slug}`)}
                      className="text-sm font-medium text-muted hover:text-ink"
                    >
                      {category.name}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>

            <div className="ml-auto flex items-center gap-3">
              <form
                action={localePath(locale, "search")}
                method="get"
                role="search"
                className="flex"
              >
                <label htmlFor="header-search" className="sr-only">
                  {t(locale, "search.placeholder")}
                </label>
                <input
                  id="header-search"
                  type="search"
                  name="q"
                  placeholder={t(locale, "search.placeholder")}
                  className="w-32 rounded-l-[var(--radius-control)] border border-r-0 border-line bg-canvas px-3 py-1.5 text-sm text-ink placeholder:text-muted/70 focus:border-primary focus:outline-none sm:w-48"
                />
                <button
                  type="submit"
                  className="rounded-r-[var(--radius-control)] bg-primary px-3 py-1.5 text-sm font-medium text-white hover:bg-brand"
                >
                  {t(locale, "search.submit")}
                </button>
              </form>

              <a
                href={localePath(otherLocale(locale))}
                hrefLang={otherLocale(locale)}
                className="rounded-badge border border-line px-2 py-1 text-xs font-medium text-muted hover:text-ink"
              >
                {t(locale, "lang.switch")}
              </a>
            </div>
          </div>
        </header>

        <main id="main" className="min-h-[60dvh]">
          {children}
        </main>

        <footer className="border-t border-line bg-surface">
          <div className="mx-auto w-full max-w-[1200px] px-4 py-6 text-sm text-muted">
            {t(locale, "footer.note")}
          </div>
        </footer>
      </body>
    </html>
  );
}
