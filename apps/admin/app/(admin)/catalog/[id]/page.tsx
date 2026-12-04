"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import type { CatalogStatus } from "@bd/contracts";
import {
  emptyProductFormState,
  productToFormState,
  type AdminProductFormState,
  type EditableProduct,
} from "@bd/validation";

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

export default function EditProductPage() {
  const { can } = useAuth();
  const params = useParams<{ id: string }>();
  const productId = params.id;
  const [form, setForm] = useState<AdminProductFormState | null>(null);
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [brands, setBrands] = useState<BrandRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    setNotFound(false);
    try {
      const [product, categoryResponse, brandResponse] = await Promise.all([
        apiRequest<EditableProduct>(`/admin/catalog/products/${productId}`),
        apiRequest<{ items: CategoryRow[] }>("/admin/catalog/categories"),
        apiRequest<{ items: BrandRow[] }>("/admin/catalog/brands"),
      ]);
      setForm(productToFormState(product));
      setCategories(categoryResponse.items);
      setBrands(brandResponse.items);
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 404) {
        setNotFound(true);
        return;
      }
      setError(caught instanceof ApiError ? caught.message : "Could not load the product.");
    }
  }, [productId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!can("catalog.edit")) {
    return <EmptyState title="You cannot edit products" description="Ask a Product Manager." />;
  }

  if (notFound) {
    return <EmptyState title="Product not found" description="It may have been deleted." />;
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

  if (!form) {
    return (
      <div className="flex items-center gap-3 text-sm text-muted">
        <Spinner className="size-4" /> Loading product…
      </div>
    );
  }

  return (
    <ProductForm
      mode="edit"
      productId={productId}
      initial={form ?? emptyProductFormState}
      categories={categories}
      brands={brands}
    />
  );
}
