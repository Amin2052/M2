"use client";

import { useCallback, useEffect, useState } from "react";
import type { CatalogStatus } from "@bd/contracts";

import { Alert, Badge, Button, Card, EmptyState, Spinner } from "../../../components/ui";
import { ApiError, apiRequest } from "../../../lib/api";
import { useAuth } from "../../../lib/auth";

interface AdminProductRow {
  id: string;
  code: string;
  name: string;
  status: CatalogStatus;
  priceFromPoisha: number | null;
  variantCount: number;
  updatedAt: string;
}

interface AdminCategoryRow {
  id: string;
  name: string;
  status: CatalogStatus;
  updatedAt: string;
}

const STATUS_TONE: Record<CatalogStatus, "neutral" | "success" | "danger"> = {
  DRAFT: "neutral",
  IN_REVIEW: "neutral",
  PUBLISHED: "success",
  ARCHIVED: "danger",
};

/** The transition the list offers next, or `null` when it is a dead end. */
function nextStep(status: CatalogStatus): { to: CatalogStatus; label: string } | null {
  switch (status) {
    case "DRAFT":
      return { to: "IN_REVIEW", label: "Submit for review" };
    case "IN_REVIEW":
      return { to: "PUBLISHED", label: "Publish" };
    case "PUBLISHED":
      return { to: "DRAFT", label: "Unpublish" };
    default:
      return null;
  }
}

function formatTaka(poisha: number | null): string {
  if (poisha === null) return "—";
  return `৳${(poisha / 100).toLocaleString("en-BD", { maximumFractionDigits: 2 })}`;
}

export default function CatalogPage() {
  const { can } = useAuth();
  const [products, setProducts] = useState<AdminProductRow[] | null>(null);
  const [categories, setCategories] = useState<AdminCategoryRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [productResponse, categoryResponse] = await Promise.all([
        apiRequest<{ items: AdminProductRow[] }>("/admin/catalog/products?limit=50&locale=en"),
        apiRequest<{ items: AdminCategoryRow[] }>("/admin/catalog/categories"),
      ]);
      setProducts(productResponse.items);
      setCategories(categoryResponse.items);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Could not load the catalog.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function changeStatus(kind: "products" | "categories", id: string, status: CatalogStatus) {
    setBusyId(id);
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/admin/catalog/${kind}/${id}/status`, {
        method: "POST",
        body: { status },
      });
      setNotice(`Moved to ${status.toLowerCase().replace("_", " ")}.`);
      await load();
    } catch (caught) {
      setError(
        caught instanceof ApiError
          ? (caught.fieldErrors?.product?.join(" ") ?? caught.message)
          : "Could not change the status.",
      );
    } finally {
      setBusyId(null);
    }
  }

  if (!can("catalog.view")) {
    return (
      <EmptyState title="You do not have access to the catalog" description="Ask a Super Admin." />
    );
  }

  if (loading && !products) {
    return (
      <div className="flex items-center gap-3 text-sm text-muted">
        <Spinner className="size-4" /> Loading the catalog…
      </div>
    );
  }

  const canPublish = can("catalog.publish");
  const canEdit = can("catalog.edit");

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-ink">Catalog</h1>
          <p className="mt-1 text-sm text-muted">
            Publishing follows draft → review → published. Each publish records a revision.
          </p>
        </div>
        {can("catalog.create") ? (
          <a
            href="/catalog/new"
            className="inline-flex items-center justify-center rounded-[var(--radius-control)] bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-brand"
          >
            New product
          </a>
        ) : null}
      </header>

      {error ? <Alert tone="error">{error}</Alert> : null}
      {notice ? <Alert tone="success">{notice}</Alert> : null}

      <Card title="Products" description="Every product, including drafts and archived rows.">
        {!products || products.length === 0 ? (
          <EmptyState title="No products yet" description="Products appear here once created." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-muted">
                  <th className="py-2 pr-3 font-medium">Name</th>
                  <th className="py-2 pr-3 font-medium">Code</th>
                  <th className="py-2 pr-3 font-medium">Status</th>
                  <th className="py-2 pr-3 font-medium">From</th>
                  <th className="py-2 pr-3 font-medium">Variants</th>
                  <th className="py-2 pr-3 font-medium">Updated</th>
                  <th className="py-2 pr-3 font-medium">Action</th>
                  <th className="py-2 font-medium">Edit</th>
                </tr>
              </thead>
              <tbody>
                {products.map((product) => {
                  const step = nextStep(product.status);
                  return (
                    <tr key={product.id} className="border-b border-line/70 last:border-0">
                      <td className="py-2.5 pr-3 font-medium text-ink">{product.name || "—"}</td>
                      <td className="py-2.5 pr-3 font-mono text-xs text-muted">{product.code}</td>
                      <td className="py-2.5 pr-3">
                        <Badge tone={STATUS_TONE[product.status]}>{product.status}</Badge>
                      </td>
                      <td className="py-2.5 pr-3 text-ink">
                        {formatTaka(product.priceFromPoisha)}
                      </td>
                      <td className="py-2.5 pr-3 text-muted">{product.variantCount}</td>
                      <td className="py-2.5 pr-3 text-xs text-muted">
                        {new Date(product.updatedAt).toLocaleDateString("en-BD")}
                      </td>
                      <td className="py-2.5 pr-3">
                        {step && canPublish ? (
                          <Button
                            variant="secondary"
                            loading={busyId === product.id}
                            onClick={() => void changeStatus("products", product.id, step.to)}
                          >
                            {step.label}
                          </Button>
                        ) : (
                          <span className="text-xs text-muted">—</span>
                        )}
                      </td>
                      <td className="py-2.5">
                        {canEdit ? (
                          <a
                            href={`/catalog/${product.id}`}
                            className="text-sm font-medium text-brand hover:underline"
                          >
                            Edit
                          </a>
                        ) : (
                          <span className="text-xs text-muted">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card
        title="Categories"
        description="Only published categories appear in storefront navigation."
      >
        {!categories || categories.length === 0 ? (
          <EmptyState title="No categories yet" />
        ) : (
          <ul className="divide-y divide-line">
            {categories.map((category) => {
              const step = nextStep(category.status);
              return (
                <li key={category.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-ink">{category.name || "—"}</p>
                    <p className="text-xs text-muted">
                      {new Date(category.updatedAt).toLocaleDateString("en-BD")}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={STATUS_TONE[category.status]}>{category.status}</Badge>
                    {step && canPublish ? (
                      <Button
                        variant="secondary"
                        loading={busyId === category.id}
                        onClick={() => void changeStatus("categories", category.id, step.to)}
                      >
                        {step.label}
                      </Button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
