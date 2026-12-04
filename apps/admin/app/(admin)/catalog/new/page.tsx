"use client";

import { useCallback, useEffect, useState } from "react";
import type { CatalogStatus } from "@bd/contracts";
import { emptyProductFormState } from "@bd/validation";

import { ProductForm } from "../../../../components/product-form";
import { Alert, Button, EmptyState, Spinner } from "../../../../components/ui";
import { ApiError, apiRequest } from "../../../../lib/api";
import { useAuth } from "../../../../lib/auth";

interface CategoryRow {
  id: string;
  name: string;
  status: CatalogStatus;
}

interface BrandRow {
  id: string;
  name: string;
}

export default function NewProductPage() {
  const { can } = useAuth();
  const [categories, setCategories] = useState<CategoryRow[] | null>(null);
  const [brands, setBrands] = useState<BrandRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [categoryResponse, brandResponse] = await Promise.all([
        apiRequest<{ items: CategoryRow[] }>("/admin/catalog/categories"),
        apiRequest<{ items: BrandRow[] }>("/admin/catalog/brands"),
      ]);
      setCategories(categoryResponse.items);
      setBrands(brandResponse.items);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Could not load the catalog.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (!can("catalog.create")) {
    return <EmptyState title="You cannot create products" description="Ask a Product Manager." />;
  }

  if (error) {
    return (
      <div className="flex flex-col gap-4">
        <Alert tone="error">{error}</Alert>
        <Button variant="secondary" onClick={() => void load()}>
          Try again
        </Button>
      </div>
    );
  }

  if (!categories) {
    return (
      <div className="flex items-center gap-3 text-sm text-muted">
        <Spinner className="size-4" /> Loading categories…
      </div>
    );
  }

  if (categories.length === 0) {
    return (
      <EmptyState
        title="Create a category first"
        description="A product must belong to at least one category."
      />
    );
  }

  return (
    <ProductForm
      mode="create"
      initial={emptyProductFormState}
      categories={categories}
      brands={brands}
    />
  );
}
