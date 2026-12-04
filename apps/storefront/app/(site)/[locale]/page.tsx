import { resolveLocale } from "@bd/contracts";

import {
  CategoryTiles,
  Page,
  ProductGrid,
  SectionHeading,
  StateBlock,
} from "../../../components/catalog-ui";
import { getCategories, getProducts } from "../../../lib/catalog";
import { localePath, t } from "../../../lib/i18n";

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = resolveLocale((await params).locale);
  const [categories, products] = await Promise.all([
    getCategories(locale),
    getProducts(locale, { limit: 8 }),
  ]);

  return (
    <Page>
      <section className="rounded-[var(--radius-card)] border border-line bg-surface px-6 py-10 sm:px-10 sm:py-14">
        <p className="text-xs font-semibold uppercase tracking-wide text-brand">
          {locale === "bn" ? "বাংলাদেশ" : "Bangladesh"}
        </p>
        <h1 className="mt-3 max-w-3xl text-3xl font-semibold leading-tight tracking-tight text-ink sm:text-4xl">
          {t(locale, "home.heroTitle")}
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-muted">
          {t(locale, "home.heroBody")}
        </p>
      </section>

      <section className="mt-10" aria-labelledby="categories-heading">
        <h2 id="categories-heading" className="sr-only">
          {t(locale, "home.browseCategories")}
        </h2>
        <SectionHeading title={t(locale, "home.browseCategories")} />
        {!categories.ok ? (
          <StateBlock tone="error" title={t(locale, "catalog.error")} />
        ) : categories.data.items.length === 0 ? (
          <StateBlock title={t(locale, "home.noProducts")} />
        ) : (
          <CategoryTiles categories={categories.data.items} locale={locale} />
        )}
      </section>

      <section className="mt-12" aria-labelledby="arrivals-heading">
        <h2 id="arrivals-heading" className="sr-only">
          {t(locale, "home.newArrivals")}
        </h2>
        <SectionHeading
          title={t(locale, "home.newArrivals")}
          action={{ href: localePath(locale, "search"), label: t(locale, "nav.search") }}
        />
        {!products.ok ? (
          <StateBlock tone="error" title={t(locale, "catalog.error")} />
        ) : products.data.items.length === 0 ? (
          <StateBlock title={t(locale, "home.noProducts")} />
        ) : (
          <ProductGrid products={products.data.items} locale={locale} />
        )}
      </section>
    </Page>
  );
}
