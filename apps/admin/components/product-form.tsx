"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { CatalogStatus } from "@bd/contracts";
import {
  buildProductPayload,
  type AdminOptionDraft,
  type AdminProductFormState,
  type AdminVariantDraft,
} from "@bd/validation";

import { ApiError, apiRequest } from "../lib/api";
import { Alert, Button, Card, Field, Input } from "./ui";

export interface CategoryChoice {
  id: string;
  name: string;
  status: CatalogStatus;
}

export interface BrandChoice {
  id: string;
  name: string;
}

interface ProductFormProps {
  mode: "create" | "edit";
  productId?: string;
  initial: AdminProductFormState;
  categories: CategoryChoice[];
  brands: BrandChoice[];
}

const textareaClass =
  "w-full rounded-[var(--radius-control)] border border-line bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted/70 focus:border-primary focus:outline-none";

/** Comprehension help for the whole form; 3–48 characters, upper-cased on submit. */
function ErrorList({ errors }: { errors: Record<string, string[]> }) {
  const entries = Object.entries(errors);
  if (entries.length === 0) return null;
  return (
    <Alert tone="error" title="Check the highlighted fields">
      <ul className="list-disc space-y-1 pl-5">
        {entries.flatMap(([field, messages]) =>
          messages.map((message) => (
            <li key={`${field}:${message}`}>
              {field}: {message}
            </li>
          )),
        )}
      </ul>
    </Alert>
  );
}

function FieldError({ errors, name }: { errors: Record<string, string[]>; name: string }) {
  const message = errors[name]?.[0];
  if (!message) return null;
  return (
    <p role="alert" className="text-xs font-medium text-danger">
      {message}
    </p>
  );
}

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <Card title={title} description={description}>
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </Card>
  );
}

export function ProductForm({ mode, productId, initial, categories, brands }: ProductFormProps) {
  const router = useRouter();
  const [form, setForm] = useState<AdminProductFormState>(initial);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function set<K extends keyof AdminProductFormState>(
    key: K,
    value: AdminProductFormState[K],
  ): void {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function setOption(index: number, patch: Partial<AdminOptionDraft>): void {
    setForm((current) => ({
      ...current,
      options: current.options.map((option, position) =>
        position === index ? { ...option, ...patch } : option,
      ),
    }));
  }

  function setVariant(index: number, patch: Partial<AdminVariantDraft>): void {
    setForm((current) => ({
      ...current,
      variants: current.variants.map((variant, position) =>
        position === index ? { ...variant, ...patch } : variant,
      ),
    }));
  }

  const optionChoices = form.options
    .filter((option) => option.code.trim().length > 0)
    .flatMap((option) =>
      option.values
        .filter((value) => value.code.trim().length > 0)
        .map((value) => ({
          key: `${option.code.trim()}:${value.code.trim()}`,
          label: `${option.nameEn || option.code} · ${value.nameEn || value.code}`,
        })),
    );

  async function onSubmit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setServerError(null);
    setNotice(null);

    const result = buildProductPayload(form);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    setSaving(true);

    try {
      if (mode === "create") {
        await apiRequest<{ id: string }>("/admin/catalog/products", {
          method: "POST",
          body: result.payload,
        });
      } else {
        const saved = await apiRequest<{ applied: boolean; changeRequestId: string | null }>(
          `/admin/catalog/products/${productId}`,
          {
            method: "PATCH",
            body: result.payload,
          },
        );
        if (!saved.applied) {
          // The live product is unchanged: a publisher has to approve this first.
          setNotice(
            "Submitted for approval. The live product keeps its current content until a publisher approves the change.",
          );
          setSaving(false);
          return;
        }
      }
      router.push("/catalog");
      router.refresh();
    } catch (caught) {
      if (caught instanceof ApiError) {
        setServerError(caught.message);
        if (caught.fieldErrors) setErrors(caught.fieldErrors);
      } else {
        setServerError("Could not save the product.");
      }
    } finally {
      setSaving(false);
    }
  }

  const selectedCategories = categories.filter((category) =>
    form.categoryIds.includes(category.id),
  );

  return (
    <form className="flex flex-col gap-5" onSubmit={onSubmit} noValidate>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-ink">
            {mode === "create" ? "New product" : "Edit product"}
          </h1>
          <p className="mt-1 text-sm text-muted">
            Prices are entered in taka and stored as integer poisha. Publishing happens from the
            catalog list.
          </p>
        </div>
        <Button type="submit" loading={saving}>
          {mode === "create" ? "Create product" : "Save changes"}
        </Button>
      </header>

      {serverError ? <Alert tone="error">{serverError}</Alert> : null}
      {notice ? <Alert tone="success">{notice}</Alert> : null}
      <ErrorList errors={errors} />

      <Section title="Basics" description="The code is internal; customers only see the names.">
        <Field label="Product code" htmlFor="product-code" error={errors.code?.[0]}>
          <Input
            id="product-code"
            value={form.code}
            onChange={(event) => set("code", event.target.value.toUpperCase())}
            placeholder="PANJABI-NAVY"
            autoComplete="off"
          />
        </Field>

        <Field label="Brand (optional)" htmlFor="product-brand">
          <select
            id="product-brand"
            value={form.brandId}
            onChange={(event) => set("brandId", event.target.value)}
            className={textareaClass}
          >
            <option value="">No brand</option>
            {brands.map((brand) => (
              <option key={brand.id} value={brand.id}>
                {brand.name}
              </option>
            ))}
          </select>
        </Field>

        <div className="sm:col-span-2">
          <p className="text-sm font-medium text-ink">Categories</p>
          <p className="mt-0.5 text-xs text-muted">
            A product can sit in several categories; one is primary.
          </p>
          <FieldError errors={errors} name="categoryIds" />
          <ul className="mt-2 grid gap-2 sm:grid-cols-2">
            {categories.map((category) => {
              const checked = form.categoryIds.includes(category.id);
              return (
                <li key={category.id}>
                  <label className="flex items-center gap-2 text-sm text-ink">
                    <input
                      type="checkbox"
                      className="size-4 rounded border-line"
                      checked={checked}
                      onChange={(event) => {
                        const next = event.target.checked
                          ? [...form.categoryIds, category.id]
                          : form.categoryIds.filter((id) => id !== category.id);
                        set("categoryIds", next);
                        if (!next.includes(form.primaryCategoryId)) {
                          set("primaryCategoryId", next[0] ?? "");
                        }
                      }}
                    />
                    {category.name || category.id}
                    {category.status !== "PUBLISHED" ? (
                      <span className="text-xs text-muted">({category.status})</span>
                    ) : null}
                  </label>
                </li>
              );
            })}
          </ul>
        </div>

        <Field
          label="Primary category"
          htmlFor="product-primary"
          error={errors.primaryCategoryId?.[0]}
        >
          <select
            id="product-primary"
            value={form.primaryCategoryId}
            onChange={(event) => set("primaryCategoryId", event.target.value)}
            className={textareaClass}
          >
            <option value="">Choose one</option>
            {selectedCategories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name || category.id}
              </option>
            ))}
          </select>
        </Field>
      </Section>

      <Section title="English" description="Required. Used as the fallback for Bangla pages.">
        <Field label="Name" htmlFor="name-en" error={errors.nameEn?.[0]}>
          <Input
            id="name-en"
            value={form.nameEn}
            onChange={(event) => set("nameEn", event.target.value)}
          />
        </Field>
        <Field
          label="Slug (optional)"
          htmlFor="slug-en"
          hint="Generated from the name when left empty."
          error={errors.slugEn?.[0]}
        >
          <Input
            id="slug-en"
            value={form.slugEn}
            onChange={(event) => set("slugEn", event.target.value)}
            placeholder="navy-panjabi"
          />
        </Field>
        <Field label="Meta title" htmlFor="meta-title-en">
          <Input
            id="meta-title-en"
            value={form.metaTitleEn}
            maxLength={70}
            onChange={(event) => set("metaTitleEn", event.target.value)}
          />
        </Field>
        <Field label="Meta description" htmlFor="meta-description-en">
          <Input
            id="meta-description-en"
            value={form.metaDescriptionEn}
            maxLength={200}
            onChange={(event) => set("metaDescriptionEn", event.target.value)}
          />
        </Field>
        <div className="sm:col-span-2 flex flex-col gap-1.5">
          <label htmlFor="description-en" className="text-sm font-medium text-ink">
            Description
          </label>
          <textarea
            id="description-en"
            rows={5}
            value={form.descriptionEn}
            onChange={(event) => set("descriptionEn", event.target.value)}
            className={textareaClass}
          />
        </div>
      </Section>

      <Section
        title="বাংলা"
        description="Optional. A Bangla page falls back to the English text when this is empty."
      >
        <Field label="নাম" htmlFor="name-bn" error={errors.nameBn?.[0]}>
          <Input
            id="name-bn"
            value={form.nameBn}
            onChange={(event) => set("nameBn", event.target.value)}
          />
        </Field>
        <Field label="স্লাগ (ঐচ্ছিক)" htmlFor="slug-bn" error={errors.slugBn?.[0]}>
          <Input
            id="slug-bn"
            value={form.slugBn}
            onChange={(event) => set("slugBn", event.target.value)}
          />
        </Field>
        <Field label="মেটা শিরোনাম" htmlFor="meta-title-bn">
          <Input
            id="meta-title-bn"
            value={form.metaTitleBn}
            maxLength={70}
            onChange={(event) => set("metaTitleBn", event.target.value)}
          />
        </Field>
        <Field label="মেটা বর্ণনা" htmlFor="meta-description-bn">
          <Input
            id="meta-description-bn"
            value={form.metaDescriptionBn}
            maxLength={200}
            onChange={(event) => set("metaDescriptionBn", event.target.value)}
          />
        </Field>
        <div className="sm:col-span-2 flex flex-col gap-1.5">
          <label htmlFor="description-bn" className="text-sm font-medium text-ink">
            বর্ণনা
          </label>
          <textarea
            id="description-bn"
            rows={4}
            value={form.descriptionBn}
            onChange={(event) => set("descriptionBn", event.target.value)}
            className={textareaClass}
          />
        </div>
      </Section>

      <Card
        title="Options"
        description="Size, colour and other choices. Codes are lowercase; customer-facing names are translated."
      >
        <div className="flex flex-col gap-4">
          {form.options.length === 0 ? (
            <p className="text-sm text-muted">No options. A single-variant product needs none.</p>
          ) : null}

          {form.options.map((option, index) => (
            <div
              key={`option-${index}`}
              className="rounded-[var(--radius-control)] border border-line bg-surface-soft/40 p-3"
            >
              <div className="grid gap-2 sm:grid-cols-3">
                <Input
                  aria-label={`Option ${index + 1} code`}
                  value={option.code}
                  placeholder="size"
                  onChange={(event) => setOption(index, { code: event.target.value.toLowerCase() })}
                />
                <Input
                  aria-label={`Option ${index + 1} English name`}
                  value={option.nameEn}
                  placeholder="Size"
                  onChange={(event) => setOption(index, { nameEn: event.target.value })}
                />
                <Input
                  aria-label={`Option ${index + 1} Bangla name`}
                  value={option.nameBn}
                  placeholder="সাইজ"
                  onChange={(event) => setOption(index, { nameBn: event.target.value })}
                />
              </div>
              <FieldError errors={errors} name={`option-${index}`} />

              <ul className="mt-2 flex flex-col gap-2">
                {option.values.map((value, valueIndex) => (
                  <li key={`value-${index}-${valueIndex}`} className="grid gap-2 sm:grid-cols-3">
                    <Input
                      aria-label={`Option ${index + 1} value ${valueIndex + 1} code`}
                      value={value.code}
                      placeholder="m"
                      onChange={(event) =>
                        setOption(index, {
                          values: option.values.map((entry, position) =>
                            position === valueIndex
                              ? { ...entry, code: event.target.value.toLowerCase() }
                              : entry,
                          ),
                        })
                      }
                    />
                    <Input
                      aria-label={`Option ${index + 1} value ${valueIndex + 1} English name`}
                      value={value.nameEn}
                      placeholder="Medium"
                      onChange={(event) =>
                        setOption(index, {
                          values: option.values.map((entry, position) =>
                            position === valueIndex
                              ? { ...entry, nameEn: event.target.value }
                              : entry,
                          ),
                        })
                      }
                    />
                    <div className="flex gap-2">
                      <Input
                        aria-label={`Option ${index + 1} value ${valueIndex + 1} Bangla name`}
                        value={value.nameBn}
                        placeholder="মাঝারি"
                        onChange={(event) =>
                          setOption(index, {
                            values: option.values.map((entry, position) =>
                              position === valueIndex
                                ? { ...entry, nameBn: event.target.value }
                                : entry,
                            ),
                          })
                        }
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() =>
                          setOption(index, {
                            values: option.values.filter((_, position) => position !== valueIndex),
                          })
                        }
                      >
                        Remove
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>

              <div className="mt-2 flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() =>
                    setOption(index, {
                      values: [...option.values, { code: "", nameEn: "", nameBn: "" }],
                    })
                  }
                >
                  Add value
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() =>
                    setForm((current) => ({
                      ...current,
                      options: current.options.filter((_, position) => position !== index),
                      // Keys that referenced this option are removed with it.
                      variants: current.variants.map((variant) => ({
                        ...variant,
                        optionKeys: variant.optionKeys.filter(
                          (key) => !key.startsWith(`${option.code.trim()}:`),
                        ),
                      })),
                    }))
                  }
                >
                  Remove option
                </Button>
              </div>
            </div>
          ))}

          <div>
            <Button
              type="button"
              variant="secondary"
              onClick={() =>
                set("options", [
                  ...form.options,
                  {
                    code: "",
                    nameEn: "",
                    nameBn: "",
                    values: [{ code: "", nameEn: "", nameBn: "" }],
                  },
                ])
              }
            >
              Add option
            </Button>
          </div>
        </div>
      </Card>

      <Card
        title="Variants"
        description="Each variant is a purchasable SKU with its own price. Option values identify it."
      >
        <div className="flex flex-col gap-4">
          <FieldError errors={errors} name="variants" />

          {form.variants.map((variant, index) => (
            <div
              key={`variant-${index}`}
              className="rounded-[var(--radius-control)] border border-line p-3"
            >
              <div className="grid gap-2 sm:grid-cols-3">
                <Input
                  aria-label={`Variant ${index + 1} SKU`}
                  value={variant.sku}
                  placeholder="PANJABI-NAVY-M"
                  onChange={(event) => setVariant(index, { sku: event.target.value.toUpperCase() })}
                />
                <Input
                  aria-label={`Variant ${index + 1} price in taka`}
                  value={variant.priceTaka}
                  inputMode="decimal"
                  placeholder="2490"
                  onChange={(event) => setVariant(index, { priceTaka: event.target.value })}
                />
                <Input
                  aria-label={`Variant ${index + 1} compare-at price in taka`}
                  value={variant.compareAtTaka}
                  inputMode="decimal"
                  placeholder="compare-at (optional)"
                  onChange={(event) => setVariant(index, { compareAtTaka: event.target.value })}
                />
                <Input
                  aria-label={`Variant ${index + 1} weight in grams`}
                  value={variant.weightGrams}
                  inputMode="numeric"
                  placeholder="weight in grams"
                  onChange={(event) => setVariant(index, { weightGrams: event.target.value })}
                />
                <label className="flex items-center gap-2 text-sm text-ink">
                  <input
                    type="checkbox"
                    className="size-4 rounded border-line"
                    checked={variant.status === "ACTIVE"}
                    onChange={(event) =>
                      setVariant(index, {
                        status: event.target.checked ? "ACTIVE" : "INACTIVE",
                      })
                    }
                  />
                  Active
                </label>
                <div className="flex justify-end">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() =>
                      set(
                        "variants",
                        form.variants.filter((_, position) => position !== index),
                      )
                    }
                  >
                    Remove variant
                  </Button>
                </div>
              </div>

              {optionChoices.length > 0 ? (
                <fieldset className="mt-3">
                  <legend className="text-xs font-medium uppercase tracking-wide text-muted">
                    Option values
                  </legend>
                  <div className="mt-1 flex flex-wrap gap-3">
                    {optionChoices.map((choice) => (
                      <label key={choice.key} className="flex items-center gap-2 text-sm text-ink">
                        <input
                          type="checkbox"
                          className="size-4 rounded border-line"
                          checked={variant.optionKeys.includes(choice.key)}
                          onChange={(event) =>
                            setVariant(index, {
                              optionKeys: event.target.checked
                                ? [...variant.optionKeys, choice.key]
                                : variant.optionKeys.filter((key) => key !== choice.key),
                            })
                          }
                        />
                        {choice.label}
                      </label>
                    ))}
                  </div>
                </fieldset>
              ) : null}

              <FieldError errors={errors} name={`variant-${index}`} />
            </div>
          ))}

          <div>
            <Button
              type="button"
              variant="secondary"
              onClick={() =>
                set("variants", [
                  ...form.variants,
                  {
                    sku: "",
                    priceTaka: "",
                    compareAtTaka: "",
                    weightGrams: "",
                    status: "ACTIVE",
                    optionKeys: [],
                  },
                ])
              }
            >
              Add variant
            </Button>
          </div>
        </div>
      </Card>

      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={() => router.push("/catalog")}>
          Cancel
        </Button>
        <Button type="submit" loading={saving}>
          {mode === "create" ? "Create product" : "Save changes"}
        </Button>
      </div>
    </form>
  );
}
