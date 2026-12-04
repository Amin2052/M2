import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { resolveLocale } from "@bd/contracts";

import { Page, ProductGrid, StateBlock } from "../../../../../components/catalog-ui";
import { getCategory, getProducts } from "../../../../../lib/catalog";
import { localePath, t } from "../../../../../lib/i18n";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale: raw, slug } = await params;
  const category = await getCategory(resolveLocale(raw), slug);
  if (!category.ok) return { title: t(resolveLocale(raw), "catalog.notFound") };
  return {
    title: category.data.category.metaTitle ?? category.data.category.name,
    description: category.data.category.metaDescription ?? category.data.category.description,
  };
}

export default async function CategoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; slug: string }>;
  searchParams: Promise<{ cursor?: string }>;
}) {
  const { locale: raw, slug } = await params;
  const { cursor } = await searchParams;
  const locale = resolveLocale(raw);

  const [category, products] = await Promise.all([
    getCategory(locale, slug),
    getProducts(locale, { category: slug, cursor, limit: 24 }),
  ]);

  if (!category.ok && category.reason === "not_found") notFound();
  if (!category.ok) {
    return (
      <Page>
        <StateBlock tone="error" title={t(locale, "catalog.error")} />
      </Page>
    );
  }

  return (
    <Page>
      <nav aria-label="Breadcrumb" className="mb-4 text-sm text-muted">
        <ol className="flex flex-wrap items-center gap-2">
          <li>
            <a href={localePath(locale)} className="hover:text-ink">
              {t(locale, "nav.home")}
            </a>
            <span aria-hidden="true"> / </span>
          </li>
          {category.data.breadcrumb.map((entry, index) => (
            <li key={`${entry.slug}-${index}`}>
              {index === category.data.breadcrumb.length - 1 ? (
                <span aria-current="page" className="text-ink">
                  {entry.name}
                </span>
              ) : (
                <>
                  <a href={localePath(locale, `category/${entry.slug}`)} className="hover:text-ink">
                    {entry.name}
                  </a>
                  <span aria-hidden="true"> / </span>
                </>
              )}
            </li>
          ))}
        </ol>
      </nav>

      <header className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
          {category.data.category.name}
        </h1>
        {category.data.category.description ? (
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
            {category.data.category.description}
          </p>
        ) : null}
      </header>

      {category.data.category.children.length > 0 ? (
        <ul className="mb-8 flex flex-wrap gap-2">
          {category.data.category.children.map((child) => (
            <li key={child.id}>
              <a
                href={localePath(locale, `category/${child.slug}`)}
                className="inline-flex rounded-full border border-line bg-surface px-3 py-1 text-sm text-muted hover:border-accent hover:text-ink"
              >
                {child.name}
              </a>
            </li>
          ))}
        </ul>
      ) : null}

      {!products.ok ? (
        <StateBlock tone="error" title={t(locale, "catalog.error")} />
      ) : products.data.items.length === 0 ? (
        <StateBlock title={t(locale, "category.empty")} />
      ) : (
        <>
          <ProductGrid products={products.data.items} locale={locale} />
          {products.data.nextCursor ? (
            <div className="mt-8 flex justify-center">
              <a
                href={`${localePath(locale, `category/${slug}`)}?cursor=${encodeURIComponent(products.data.nextCursor)}`}
                className="rounded-[var(--radius-control)] border border-line bg-surface px-4 py-2 text-sm font-medium text-ink hover:border-accent"
              >
                {t(locale, "catalog.nextPage")}
              </a>
            </div>
          ) : null}
        </>
      )}
    </Page>
  );
}
