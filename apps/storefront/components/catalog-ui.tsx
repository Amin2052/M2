import type { CategoryNode, ProductSummary } from "@bd/contracts";
import { formatBdt, type Locale } from "@bd/contracts";
import type { ReactNode } from "react";

import { localePath, t } from "../lib/i18n";

export function StateBlock({
  title,
  description,
  tone = "neutral",
}: {
  title: string;
  description?: string;
  tone?: "neutral" | "error";
}) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`rounded-[var(--radius-card)] border border-dashed px-6 py-12 text-center ${
        tone === "error" ? "border-danger/40 bg-danger/5" : "border-line bg-surface/70"
      }`}
    >
      <p className={`text-sm font-medium ${tone === "error" ? "text-danger" : "text-ink"}`}>
        {title}
      </p>
      {description ? <p className="mt-1 text-sm text-muted">{description}</p> : null}
    </div>
  );
}

function ProductImage({
  image,
  name,
  className,
}: {
  image: ProductSummary["image"];
  name: string;
  className: string;
}) {
  if (image?.url) {
    return (
      // The optimizer is deliberately not used yet: media is served from a
      // configured CDN base and the bucket rules are not set up (Phase 3 scope).
      <img
        src={image.url}
        alt={image.alt || name}
        width={image.width}
        height={image.height}
        loading="lazy"
        className={`${className} h-full w-full object-cover`}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`${className} flex h-full w-full items-center justify-center bg-surface-soft text-muted`}
    >
      <span className="text-xs font-medium uppercase tracking-wide">{name.slice(0, 2)}</span>
    </div>
  );
}

export function ProductCard({ product, locale }: { product: ProductSummary; locale: Locale }) {
  const href = localePath(locale, `product/${product.slug}`);
  const price = product.priceFromPoisha;

  return (
    <article className="group flex flex-col overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface transition hover:border-accent">
      <a href={href} className="block aspect-[4/5] overflow-hidden bg-surface-soft">
        <ProductImage
          image={product.image}
          name={product.name}
          className="transition duration-300 group-hover:scale-[1.02]"
        />
      </a>
      <div className="flex flex-1 flex-col gap-2 p-4">
        {product.brand ? (
          <p className="text-xs font-medium uppercase tracking-wide text-muted">
            {product.brand.name}
          </p>
        ) : null}
        <h3 className="text-sm font-semibold leading-snug text-ink">
          <a href={href} className="hover:text-brand">
            {product.name}
          </a>
        </h3>
        <div className="mt-auto flex flex-wrap items-baseline gap-2 pt-1">
          {price === null ? (
            <span className="text-sm text-muted">{t(locale, "product.variantUnavailable")}</span>
          ) : (
            <>
              <span className="text-base font-semibold text-ink">{formatBdt(price, locale)}</span>
              {product.compareAtPricePoisha && product.compareAtPricePoisha > price ? (
                <s className="text-sm text-muted">
                  {formatBdt(product.compareAtPricePoisha, locale)}
                </s>
              ) : null}
            </>
          )}
        </div>
      </div>
    </article>
  );
}

export function ProductGrid({ products, locale }: { products: ProductSummary[]; locale: Locale }) {
  return (
    <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
      {products.map((product) => (
        <li key={product.id}>
          <ProductCard product={product} locale={locale} />
        </li>
      ))}
    </ul>
  );
}

export function CategoryTiles({
  categories,
  locale,
}: {
  categories: CategoryNode[];
  locale: Locale;
}) {
  return (
    <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
      {categories.map((category) => (
        <li key={category.id}>
          <a
            href={localePath(locale, `category/${category.slug}`)}
            className="flex h-full flex-col justify-between rounded-[var(--radius-card)] border border-line bg-surface p-5 transition hover:border-accent hover:bg-surface-soft"
          >
            <span className="text-sm font-semibold text-ink">{category.name}</span>
            {category.description ? (
              <span className="mt-2 line-clamp-2 text-xs text-muted">{category.description}</span>
            ) : null}
          </a>
        </li>
      ))}
    </ul>
  );
}

export function SectionHeading({
  title,
  action,
}: {
  title: string;
  action?: { href: string; label: string };
}) {
  return (
    <div className="mb-4 flex items-end justify-between gap-4">
      <h2 className="text-lg font-semibold tracking-tight text-ink sm:text-xl">{title}</h2>
      {action ? (
        <a href={action.href} className="text-sm font-medium text-brand hover:underline">
          {action.label}
        </a>
      ) : null}
    </div>
  );
}

export function Page({ children }: { children: ReactNode }) {
  return <div className="mx-auto w-full max-w-[1200px] px-4 py-10">{children}</div>;
}
