"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

import { Alert, Button, Card, EmptyState, Field, Input, Spinner } from "../../../components/ui";
import { ApiError, apiRequest } from "../../../lib/api";
import { useAuth } from "../../../lib/auth";

type SettingsValues = Record<string, unknown>;

/**
 * The API owns the settings schema, so the form is generated from the values it
 * returns: strings, numbers, booleans and small objects (rendered as JSON). Adding
 * a setting on the server needs no change here.
 */
export default function SettingsPage() {
  const { can } = useAuth();
  const [values, setValues] = useState<SettingsValues | null>(null);
  const [draft, setDraft] = useState<SettingsValues>({});
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await apiRequest<{ settings: SettingsValues }>("/settings");
      setValues(response.settings);
      setDraft(response.settings);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Could not load settings.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function update(key: string, next: unknown) {
    setDraft((current) => ({ ...current, [key]: next }));
    setNotice(null);
  }

  async function onSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!values) return;

    const changed: SettingsValues = {};
    for (const [key, value] of Object.entries(draft)) {
      if (JSON.stringify(value) !== JSON.stringify(values[key])) changed[key] = value;
    }

    if (Object.keys(changed).length === 0) {
      setNotice("Nothing to save.");
      return;
    }

    setSaving(true);
    setError(null);
    setNotice(null);

    try {
      const response = await apiRequest<{ settings: SettingsValues; changed: string[] }>(
        "/settings",
        { method: "PATCH", body: { settings: changed } },
      );
      setValues(response.settings);
      setDraft(response.settings);
      setNotice(
        response.changed.length > 0
          ? `Saved: ${response.changed.join(", ")}`
          : "Saved, with no effective change.",
      );
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Could not save settings.");
    } finally {
      setSaving(false);
    }
  }

  if (!can("settings.view")) {
    return (
      <EmptyState title="You do not have access to settings" description="Ask a Super Admin." />
    );
  }

  if (loading) {
    return (
      <div className="flex items-center gap-3 text-sm text-muted">
        <Spinner className="size-4" /> Loading settings…
      </div>
    );
  }

  if (!values) {
    return (
      <div className="flex flex-col gap-4">
        <Alert tone="error">{error ?? "Settings are unavailable."}</Alert>
        <Button variant="secondary" onClick={() => void load()}>
          Try again
        </Button>
      </div>
    );
  }

  const editable = can("settings.edit");

  return (
    <form className="flex flex-col gap-5" onSubmit={onSave} noValidate>
      <header>
        <h1 className="text-xl font-semibold tracking-tight text-ink">Store settings</h1>
        <p className="mt-1 text-sm text-muted">
          Changes are validated against the setting&apos;s own rule and recorded in the audit log.
        </p>
      </header>

      {error ? <Alert tone="error">{error}</Alert> : null}
      {notice ? <Alert tone="success">{notice}</Alert> : null}
      {!editable ? (
        <Alert tone="info">Your role can view settings but not change them.</Alert>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2">
        {Object.entries(values).map(([key, value]) => (
          <Card key={key}>
            <Field label={key} htmlFor={`setting-${key}`}>
              {renderControl(key, value, draft[key] ?? value, editable, update)}
            </Field>
          </Card>
        ))}
      </div>

      {editable ? (
        <div className="flex justify-end">
          <Button type="submit" loading={saving}>
            Save changes
          </Button>
        </div>
      ) : null}
    </form>
  );
}

function renderControl(
  key: string,
  original: unknown,
  current: unknown,
  editable: boolean,
  update: (key: string, next: unknown) => void,
) {
  const id = `setting-${key}`;

  if (typeof original === "boolean") {
    return (
      <label htmlFor={id} className="flex items-center gap-2 text-sm text-ink">
        <input
          id={id}
          type="checkbox"
          className="size-4 rounded border-line"
          checked={current === true}
          disabled={!editable}
          onChange={(event) => update(key, event.target.checked)}
        />
        {original ? "Enabled" : "Disabled"}
      </label>
    );
  }

  if (typeof original === "number") {
    return (
      <Input
        id={id}
        type="number"
        value={String(current ?? "")}
        disabled={!editable}
        onChange={(event) => update(key, Number(event.target.value))}
      />
    );
  }

  if (typeof original === "string") {
    return (
      <Input
        id={id}
        type="text"
        value={String(current ?? "")}
        disabled={!editable}
        onChange={(event) => update(key, event.target.value)}
      />
    );
  }

  return (
    <textarea
      id={id}
      rows={3}
      spellCheck={false}
      disabled={!editable}
      className="w-full rounded-[var(--radius-control)] border border-line bg-surface px-3 py-2 font-mono text-xs text-ink focus:border-primary focus:outline-none"
      value={typeof current === "string" ? current : JSON.stringify(current, null, 2)}
      onChange={(event) => {
        try {
          update(key, JSON.parse(event.target.value) as unknown);
        } catch {
          update(key, event.target.value);
        }
      }}
    />
  );
}
