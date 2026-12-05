"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { ProductChangeRequestSummary } from "@bd/contracts";

import { Alert, Badge, Button, Card, EmptyState, Spinner } from "../../../../components/ui";
import { ApiError, apiRequest } from "../../../../lib/api";
import { useAuth } from "../../../../lib/auth";

type Status = ProductChangeRequestSummary["status"];

const STATUS_TONE: Record<Status, "neutral" | "success" | "danger"> = {
  PENDING: "neutral",
  APPROVED: "success",
  REJECTED: "danger",
};

/**
 * The approval queue (P3-15). A pending request has *not* touched the live
 * product: approving applies it and snapshots a revision, rejecting keeps the
 * current version and records the reason for the editor.
 */
export default function ChangeRequestsPage() {
  const { can } = useAuth();
  const [requests, setRequests] = useState<ProductChangeRequestSummary[] | null>(null);
  const [status, setStatus] = useState<Status | "">("PENDING");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectNote, setRejectNote] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const query = status ? `?status=${status}&limit=50` : "?limit=50";
      const response = await apiRequest<{ items: ProductChangeRequestSummary[] }>(
        `/admin/catalog/change-requests${query}`,
      );
      setRequests(response.items);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Could not load the queue.");
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => {
    void load();
  }, [load]);

  async function approve(id: string): Promise<void> {
    setBusyId(id);
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/admin/catalog/change-requests/${id}/approve`, {
        method: "POST",
        body: {},
      });
      setNotice("Approved. The change is now live and a revision was recorded.");
      await load();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Could not approve the change.");
    } finally {
      setBusyId(null);
    }
  }

  async function reject(id: string): Promise<void> {
    if (rejectNote.trim().length < 3) {
      setError("Say what needs changing before rejecting.");
      return;
    }
    setBusyId(id);
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/admin/catalog/change-requests/${id}/reject`, {
        method: "POST",
        body: { note: rejectNote.trim() },
      });
      setNotice("Rejected. The live product is unchanged.");
      setRejectingId(null);
      setRejectNote("");
      await load();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Could not reject the change.");
    } finally {
      setBusyId(null);
    }
  }

  if (!can("catalog.publish")) {
    return (
      <EmptyState
        title="You cannot review product changes"
        description="Approving needs the catalog.publish permission. Ask a Product Manager."
      />
    );
  }

  if (loading && !requests) {
    return (
      <div className="flex items-center gap-3 text-sm text-muted">
        <Spinner className="size-4" /> Loading the approval queue…
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-ink">Change approvals</h1>
          <p className="mt-1 text-sm text-muted">
            Edits to a published product wait here. The storefront keeps showing the approved
            version until you decide.
          </p>
        </div>
        <Link href="/catalog" className="text-sm font-medium text-brand hover:underline">
          Back to catalog
        </Link>
      </header>

      <div className="flex flex-wrap items-center gap-2">
        {(["PENDING", "APPROVED", "REJECTED", ""] as const).map((option) => (
          <Button
            key={option || "all"}
            variant={status === option ? "primary" : "secondary"}
            onClick={() => setStatus(option)}
          >
            {option === "" ? "All" : option.charAt(0) + option.slice(1).toLowerCase()}
          </Button>
        ))}
      </div>

      {error ? <Alert tone="error">{error}</Alert> : null}
      {notice ? <Alert tone="success">{notice}</Alert> : null}

      {!requests || requests.length === 0 ? (
        <EmptyState
          title={status === "PENDING" ? "Nothing waiting" : "No requests"}
          description="When an editor saves changes to a published product, the request appears here."
        />
      ) : (
        <div className="flex flex-col gap-3">
          {requests.map((request) => (
            <Card key={request.id}>
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-ink">
                      {request.productName || request.productCode}
                    </p>
                    <p className="text-xs text-muted">
                      {request.productCode} · {request.summary} ·{" "}
                      {new Date(request.requestedAt).toLocaleString("en-BD")}
                      {request.requestedByCode ? ` · by ${request.requestedByCode}` : ""}
                    </p>
                  </div>
                  <Badge tone={STATUS_TONE[request.status]}>{request.status}</Badge>
                </div>

                {request.reviewNote ? (
                  <p className="rounded-[var(--radius-control)] bg-surface-soft px-3 py-2 text-xs text-muted">
                    Reviewer note: {request.reviewNote}
                  </p>
                ) : null}

                {request.status === "PENDING" ? (
                  rejectingId === request.id ? (
                    <div className="flex flex-col gap-2">
                      <label
                        htmlFor={`reject-${request.id}`}
                        className="text-sm font-medium text-ink"
                      >
                        Why does this need changing?
                      </label>
                      <textarea
                        id={`reject-${request.id}`}
                        rows={2}
                        value={rejectNote}
                        onChange={(event) => setRejectNote(event.target.value)}
                        className="w-full rounded-[var(--radius-control)] border border-line bg-surface px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none"
                      />
                      <div className="flex gap-2">
                        <Button
                          variant="danger"
                          loading={busyId === request.id}
                          onClick={() => void reject(request.id)}
                        >
                          Confirm rejection
                        </Button>
                        <Button
                          variant="ghost"
                          onClick={() => {
                            setRejectingId(null);
                            setRejectNote("");
                          }}
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        loading={busyId === request.id}
                        onClick={() => void approve(request.id)}
                      >
                        Approve and publish
                      </Button>
                      <Button
                        variant="secondary"
                        onClick={() => {
                          setRejectingId(request.id);
                          setRejectNote("");
                        }}
                      >
                        Reject
                      </Button>
                      <Link
                        href={`/catalog/${request.productId}`}
                        className="inline-flex items-center px-2 text-sm font-medium text-brand hover:underline"
                      >
                        Open product
                      </Link>
                    </div>
                  )
                ) : request.reviewedAt ? (
                  <p className="text-xs text-muted">
                    Reviewed {new Date(request.reviewedAt).toLocaleString("en-BD")}
                    {request.reviewedByCode ? ` by ${request.reviewedByCode}` : ""}
                  </p>
                ) : null}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
