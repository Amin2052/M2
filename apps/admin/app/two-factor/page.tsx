"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { TwoFactorEnrolmentResponse } from "@bd/contracts";

import { Alert, Button, Card, Field, Input, Spinner } from "../../components/ui";
import { ApiError } from "../../lib/api";
import {
  clearPendingChallenge,
  confirmEnrolment,
  readPendingChallenge,
  startEnrolment,
} from "../../lib/auth";

type Stage = "starting" | "scan" | "recovery" | "expired";

/**
 * Mandatory enrolment for a privileged account that has no second factor yet.
 * The secret is shown once, and the recovery codes are shown once; neither is
 * retrievable afterwards, so the screen says so plainly.
 */
export default function TwoFactorPage() {
  const router = useRouter();

  const [stage, setStage] = useState<Stage>("starting");
  const [enrolment, setEnrolment] = useState<TwoFactorEnrolmentResponse | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const begin = useCallback(async () => {
    const challengeToken = readPendingChallenge();
    if (!challengeToken) {
      setStage("expired");
      return;
    }

    try {
      setEnrolment(await startEnrolment(challengeToken));
      setStage("scan");
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Could not start enrolment.");
      setStage("expired");
    }
  }, []);

  useEffect(() => {
    void begin();
  }, [begin]);

  async function onConfirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const challengeToken = readPendingChallenge();
    if (!challengeToken) {
      setStage("expired");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const confirmed = await confirmEnrolment(challengeToken, code);
      setRecoveryCodes(confirmed.recoveryCodes);
      clearPendingChallenge();
      setStage("recovery");
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "That code was not accepted.");
      setCode("");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center px-4 py-10">
      <div className="w-full max-w-md">
        <Card title="Set up two-step verification" description="Required for accounts with administrative access.">
          {stage === "starting" ? (
            <div className="flex items-center gap-3 text-sm text-muted">
              <Spinner className="size-4" /> Preparing your secret…
            </div>
          ) : null}

          {stage === "expired" ? (
            <div className="flex flex-col gap-4">
              <Alert tone="error">
                {error ?? "This enrolment step has expired. Sign in again to restart."}
              </Alert>
              <Button onClick={() => router.replace("/login")}>Back to sign in</Button>
            </div>
          ) : null}

          {stage === "scan" && enrolment ? (
            <form className="flex flex-col gap-4" onSubmit={onConfirm} noValidate>
              <ol className="flex flex-col gap-3 text-sm text-ink">
                <li>
                  1. Open your authenticator app and add an account with the key below.
                </li>
                <li>
                  2. Enter the 6-digit code it shows to finish.
                </li>
              </ol>

              <div className="rounded-[var(--radius-control)] border border-line bg-surface-soft p-3">
                <p className="text-xs font-medium text-muted">Setup key</p>
                <p className="mt-1 break-all font-mono text-sm text-ink">{enrolment.secret}</p>
                <p className="mt-2 text-xs text-muted">
                  Issuer: BD Commerce · {enrolment.digits} digits · refreshes every {enrolment.period}s
                </p>
              </div>

              <Field label="Code from your app" htmlFor="code">
                <Input
                  id="code"
                  name="code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoFocus
                  required
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                />
              </Field>

              {error ? <Alert tone="error">{error}</Alert> : null}

              <Button type="submit" loading={submitting}>
                Turn on two-step verification
              </Button>
            </form>
          ) : null}

          {stage === "recovery" ? (
            <div className="flex flex-col gap-4">
              <Alert tone="success" title="Two-step verification is on">
                Store these recovery codes somewhere safe. They are shown once and each one works
                one time.
              </Alert>

              <ul className="grid grid-cols-2 gap-2 rounded-[var(--radius-control)] border border-line bg-surface-soft p-3 font-mono text-sm text-ink">
                {recoveryCodes.map((recoveryCode) => (
                  <li key={recoveryCode}>{recoveryCode}</li>
                ))}
              </ul>

              <Button onClick={() => router.replace("/dashboard")}>Continue to the panel</Button>
            </div>
          ) : null}
        </Card>
      </div>
    </main>
  );
}
