import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { formatBdt, resolveLocale, type ProductDetail } from "@bd/contracts";

import { Page, StateBlock } from "../../../../../components/catalog-ui";
import { getProduct } from "../../../../../lib/catalog";
import { localePath, t } from "../../../../../lib/i18n";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale: raw, slug } = await params;
  const locale = resolveLocale(raw);
  const product = await getProduct(locale, slug);
  if (!product.ok) return { title: t(locale, "catalog.notFound") };

  return {
    title: product.data.metaTitle ?? product.data.name,
    description: product.data.metaDescription ?? (product.data.shortDescription || undefined),
    alternates: { canonical: localePath(locale, `product/${product.data.slug}`) },
  };
}

function optionLabels(product: ProductDetail): Map<string, string> {
  const labels = new Map<string, string>();
  for (const option of product.options) {
    for (const value of option.values) {
      labels.set(value.id, `${option.name}: ${value.name}`);
    }
  }
  return labels;
}

export default async function ProductPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale: raw, slug } = await params;
  const locale = resolveLocale(raw);
  const result = await getProduct(locale, slug);

  if (!result.ok && result.reason === "not_found") notFound();
  if (!result.ok) {
    return (
      <Page>
        <StateBlock tone="error" title={t(locale, "catalog.error")} />
      </Page>
    );
  }

  const product = result.data;
  const labels = optionLabels(product);
  const activeVariants = product.variants.filter((variant) => variant.status === "ACTIVE");
  const primaryVariant = [...activeVariants].sort((a, b) => a.pricePoisha - b.pricePoisha)[0];
  const primaryImage = product.media[0];

  return (
    <Page>
      <nav aria-label="Breadcrumb" className="mb-5 text-sm text-muted">
        <a href={localePath(locale)} className="hover:text-ink">
          {t(locale, "nav.home")}
        </a>
        {product.primaryCategory ? (
          <>
            <span aria-hidden="true"> / </span>
            <a
              href={localePath(locale, `category/${product.primaryCategory.slug}`)}
              className="hover:text-ink"
            >
              {product.primaryCategory.name}
            </a>
          </>
        ) : null}
        <span aria-hidden="true"> / </span>
        <span aria-current="page" className="text-ink">
          {product.name}
        </span>
      </nav>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-3">
          <div className="aspect-[4/5] overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface-soft">
            {primaryImage?.url ? (
              <img
                src={primaryImage.url}
                alt={primaryImage.alt || product.name}
                width={primaryImage.width}
                height={primaryImage.height}
                className="h-full w-full object-cover"
              />
            ) : (
              <div
                role="img"
                aria-label={product.name}
                className="flex h-full w-full items-center justify-center text-sm text-muted"
              >
                {product.name}
              </div>
            )}
          </div>
          {product.media.length > 1 ? (
            <ul className="grid grid-cols-5 gap-2">
              {product.media.slice(1, 6).map((asset) => (
                <li
                  key={asset.id}
                  className="aspect-square overflow-hidden rounded-[var(--radius-badge)] border border-line bg-surface-soft"
                >
                  {asset.url ? (
                    <img
                      src={asset.url}
                      alt={asset.alt || product.name}
                      width={asset.width}
                      height={asset.height}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <div>
          {product.brand ? (
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">
              {product.brand.name}
            </p>
          ) : null}
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
            {product.name}
          </h1>
          {product.shortDescription ? (
            <p className="mt-2 text-sm leading-relaxed text-muted">{product.shortDescription}</p>
          ) : null}

          <div className="mt-5 flex flex-wrap items-baseline gap-3">
            {primaryVariant ? (
              <>
                <span className="text-2xl font-semibold text-ink">
                  {formatBdt(primaryVariant.pricePoisha, locale)}
                </span>
                {primaryVariant.compareAtPricePoisha &&
                primaryVariant.compareAtPricePoisha > primaryVariant.pricePoisha ? (
                  <s className="text-sm text-muted">
                    {formatBdt(primaryVariant.compareAtPricePoisha, locale)}
                  </s>
                ) : null}
              </>
            ) : (
              <span className="text-sm text-muted">{t(locale, "product.variantUnavailable")}</span>
            )}
          </div>

          {product.options.length > 0 ? (
            <section className="mt-6" aria-labelledby="options-heading">
              <h2 id="options-heading" className="text-sm font-semibold text-ink">
                {t(locale, "product.variants")}
              </h2>
              <dl className="mt-2 space-y-2">
                {product.options.map((option) => (
                  <div key={option.id} className="flex flex-wrap items-center gap-2">
                    <dt className="text-sm text-muted">{option.name}</dt>
                    <dd className="flex flex-wrap gap-1.5">
                      {option.values.map((value) => (
                        <span
                          key={value.id}
                          className="inline-flex rounded-full border border-line bg-surface px-2.5 py-0.5 text-xs text-ink"
                        >
                          {value.name}
                        </span>
                      ))}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ) : null}

          <section className="mt-6" aria-labelledby="variants-heading">
            <h2 id="variants-heading" className="text-sm font-semibold text-ink">
              {product.variants.length} {locale === "bn" ? "টি ভ্যারিয়েন্ট" : "variant(s)"}
            </h2>
            <ul className="mt-2 divide-y divide-line rounded-[var(--radius-card)] border border-line bg-surface">
              {product.variants.map((variant) => (
                <li key={variant.id} className="flex items-center justify-between gap-3 px-3 py-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs text-muted">{variant.sku}</span>
                    {variant.optionValueIds.map((valueId) => {
                      const label = labels.get(valueId);
                      return label ? (
                        <span key={valueId} className="text-xs text-ink">
                          {label}
                        </span>
                      ) : null;
                    })}
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-medium text-ink">
                      {formatBdt(variant.pricePoisha, locale)}
                    </span>
                    <span
                      className={`text-xs font-medium ${
                        variant.status === "ACTIVE" ? "text-success" : "text-muted"
                      }`}
                    >
                      {variant.status === "ACTIVE"
                        ? locale === "bn"
                          ? "উপলব্ধ"
                          : "Available"
                        : t(locale, "product.variantUnavailable")}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          {product.description ? (
            <section className="mt-8" aria-labelledby="description-heading">
              <h2 id="description-heading" className="text-sm font-semibold text-ink">
                {t(locale, "product.description")}
              </h2>
              <div className="mt-2 whitespace-pre-line text-sm leading-relaxed text-muted">
                {product.description}
              </div>
            </section>
          ) : null}
        </div>
      </div>
    </Page>
  );
}
