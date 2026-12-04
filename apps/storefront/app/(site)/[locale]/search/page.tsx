import type { Metadata } from "next";
import { resolveLocale } from "@bd/contracts";

import { Page, ProductGrid, StateBlock } from "../../../../components/catalog-ui";
import { getProducts } from "../../../../lib/catalog";
import { localePath, t } from "../../../../lib/i18n";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const locale = resolveLocale((await params).locale);
  return { title: t(locale, "nav.search") };
}

export default async function SearchPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ q?: string; cursor?: string }>;
}) {
  const locale = resolveLocale((await params).locale);
  const { q, cursor } = await searchParams;
  const query = q?.trim() ?? "";
  const results = query ? await getProducts(locale, { q: query, cursor, limit: 24 }) : null;

  return (
    <Page>
      <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
        {t(locale, "nav.search")}
      </h1>

      <form
        action={localePath(locale, "search")}
        method="get"
        role="search"
        className="mt-4 flex max-w-xl"
      >
        <label htmlFor="search-input" className="sr-only">
          {t(locale, "search.placeholder")}
        </label>
        <input
          id="search-input"
          type="search"
          name="q"
          defaultValue={query}
          placeholder={t(locale, "search.placeholder")}
          className="w-full rounded-l-[var(--radius-control)] border border-r-0 border-line bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted/70 focus:border-primary focus:outline-none"
        />
        <button
          type="submit"
          className="rounded-r-[var(--radius-control)] bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-brand"
        >
          {t(locale, "search.submit")}
        </button>
      </form>

      <div className="mt-8">
        {!query ? (
          <StateBlock
            title={t(locale, "search.placeholder")}
            description={t(locale, "home.heroBody")}
          />
        ) : !results || !results.ok ? (
          <StateBlock tone="error" title={t(locale, "catalog.error")} />
        ) : results.data.items.length === 0 ? (
          <StateBlock
            title={`${t(locale, "search.results")} “${query}”`}
            description={t(locale, "category.empty")}
          />
        ) : (
          <>
            <p className="mb-4 text-sm text-muted">
              {t(locale, "search.results")} “<span className="text-ink">{query}</span>”
            </p>
            <ProductGrid products={results.data.items} locale={locale} />
            {results.data.nextCursor ? (
              <div className="mt-8 flex justify-center">
                <a
                  href={`${localePath(locale, "search")}?q=${encodeURIComponent(query)}&cursor=${encodeURIComponent(results.data.nextCursor)}`}
                  className="rounded-[var(--radius-control)] border border-line bg-surface px-4 py-2 text-sm font-medium text-ink hover:border-accent"
                >
                  {t(locale, "catalog.nextPage")}
                </a>
              </div>
            ) : null}
          </>
        )}
      </div>
    </Page>
  );
}
