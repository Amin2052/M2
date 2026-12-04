"use client";

import { useCallback, useEffect, useState } from "react";
import type { PaginatedResponse } from "@bd/contracts";

import { Alert, Badge, Button, EmptyState, Input, Spinner } from "../../../components/ui";
import { ApiError, apiRequest } from "../../../lib/api";
import { useAuth } from "../../../lib/auth";

interface AuditEntry {
  id: string;
  occurredAt: string;
  actorType: "STAFF" | "SYSTEM";
  actorLabel: string;
  action: string;
  entityType: string;
  entityId: string | null;
  summary: string;
  ipAddress: string | null;
}

export default function AuditPage() {
  const { can } = useAuth();
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [actionFilter, setActionFilter] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  const load = useCallback(async (filter: string) => {
    setLoading(true);
    setError(null);
    try {
      const query = new URLSearchParams({ limit: "50" });
      if (filter.trim()) query.set("action", filter.trim());

      const page = await apiRequest<PaginatedResponse<AuditEntry>>(
        `/audit-events?${query.toString()}`,
      );
      setEntries(page.items);
      setCursor(page.nextCursor);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Could not load the audit log.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (can("audit.view")) void load("");
  }, [can, load]);

  async function loadMore() {
    if (!cursor) return;
    setLoadingMore(true);
    try {
      const query = new URLSearchParams({ limit: "50", cursor });
      if (actionFilter.trim()) query.set("action", actionFilter.trim());

      const page = await apiRequest<PaginatedResponse<AuditEntry>>(
        `/audit-events?${query.toString()}`,
      );
      setEntries((current) => [...current, ...page.items]);
      setCursor(page.nextCursor);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Could not load more entries.");
    } finally {
      setLoadingMore(false);
    }
  }

  if (!can("audit.view")) {
    return (
      <EmptyState
        title="You do not have access to the audit log"
        description="Ask a Super Admin."
      />
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <header>
        <h1 className="text-xl font-semibold tracking-tight text-ink">Audit log</h1>
        <p className="mt-1 text-sm text-muted">
          Append-only. Entries cannot be edited or deleted, including by an administrator.
        </p>
      </header>

      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void load(actionFilter);
        }}
      >
        <Input
          aria-label="Filter by action"
          placeholder="Filter by action, e.g. auth.login.succeeded"
          value={actionFilter}
          onChange={(event) => setActionFilter(event.target.value)}
        />
        <Button type="submit" variant="secondary">
          Filter
        </Button>
      </form>

      {error ? <Alert tone="error">{error}</Alert> : null}

      {loading ? (
        <div className="flex items-center gap-3 text-sm text-muted">
          <Spinner className="size-4" /> Loading…
        </div>
      ) : entries.length === 0 ? (
        <EmptyState
          title="No entries yet"
          description="Sign-ins and settings changes appear here."
        />
      ) : (
        <div className="overflow-x-auto rounded-[var(--radius-card)] border border-line bg-surface">
          <table className="w-full min-w-3xl text-left text-sm">
            <thead className="bg-surface-soft text-xs uppercase tracking-wide text-muted">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">
                  When
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Action
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Actor
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Summary
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  IP
                </th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => (
                <tr key={entry.id} className="border-t border-line align-top">
                  <td className="whitespace-nowrap px-3 py-2 text-muted">
                    {new Date(entry.occurredAt).toLocaleString()}
                  </td>
                  <td className="px-3 py-2 font-mono text-xs text-ink">{entry.action}</td>
                  <td className="px-3 py-2">
                    <span className="flex flex-col gap-1">
                      <span className="text-ink">{entry.actorLabel}</span>
                      <Badge tone={entry.actorType === "SYSTEM" ? "neutral" : "success"}>
                        {entry.actorType}
                      </Badge>
                    </span>
                  </td>
                  <td className="px-3 py-2 text-muted">{entry.summary}</td>
                  <td className="px-3 py-2 font-mono text-xs text-muted">
                    {entry.ipAddress ?? "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {cursor ? (
        <div className="flex justify-center">
          <Button variant="secondary" loading={loadingMore} onClick={() => void loadMore()}>
            Load more
          </Button>
        </div>
      ) : null}
    </div>
  );
}
