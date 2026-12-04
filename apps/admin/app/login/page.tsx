"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { Alert, Button, Card, Field, Input } from "../../components/ui";
import { ApiError } from "../../lib/api";
import { storePendingChallenge, useAuth } from "../../lib/auth";

type Step = "credentials" | "code";

export default function LoginPage() {
  const { login, completeTwoFactor } = useAuth();
  const router = useRouter();

  const [step, setStep] = useState<Step>("credentials");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [challengeToken, setChallengeToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [submitting, setSubmitting] = useState(false);

  async function onCredentials(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    setFieldErrors({});

    try {
      const outcome = await login(identifier, password);

      // A session response carries no `status`; a challenge response always does.
      if (!("status" in outcome)) {
        router.replace("/dashboard");
        return;
      }

      if (outcome.status === "TWO_FACTOR_ENROLLMENT_REQUIRED") {
        storePendingChallenge(outcome.challengeToken);
        router.replace("/two-factor");
        return;
      }

      setChallengeToken(outcome.challengeToken);
      setStep("code");
      setPassword("");
    } catch (caught) {
      if (caught instanceof ApiError) {
        setError(caught.message);
        setFieldErrors(caught.fieldErrors ?? {});
      } else {
        setError("Something went wrong. Try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function onCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!challengeToken) return;

    setSubmitting(true);
    setError(null);

    try {
      await completeTwoFactor(challengeToken, code);
      router.replace("/dashboard");
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Something went wrong. Try again.");
      setCode("");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <p className="text-lg font-semibold tracking-tight text-ink">BD Commerce</p>
          <p className="text-sm text-muted">Staff panel</p>
        </div>

        <Card>
          {step === "credentials" ? (
            <form className="flex flex-col gap-4" onSubmit={onCredentials} noValidate>
              <Field
                label="Employee ID or email"
                htmlFor="identifier"
                error={fieldErrors.identifier?.[0]}
              >
                <Input
                  id="identifier"
                  name="identifier"
                  autoComplete="username"
                  autoFocus
                  required
                  value={identifier}
                  onChange={(event) => setIdentifier(event.target.value)}
                />
              </Field>

              <Field label="Password" htmlFor="password" error={fieldErrors.password?.[0]}>
                <Input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
              </Field>

              {error ? <Alert tone="error">{error}</Alert> : null}

              <Button type="submit" loading={submitting} className="w-full">
                Sign in
              </Button>

              <Link
                href="/reset-password"
                className="text-center text-sm text-muted hover:text-ink"
              >
                Forgot your password?
              </Link>
            </form>
          ) : (
            <form className="flex flex-col gap-4" onSubmit={onCode} noValidate>
              <div>
                <p className="text-sm font-medium text-ink">Two-step verification</p>
                <p className="mt-1 text-sm text-muted">
                  Enter the 6-digit code from your authenticator app, or one of your recovery codes.
                </p>
              </div>

              <Field label="Verification code" htmlFor="code">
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

              <Button type="submit" loading={submitting} className="w-full">
                Verify and sign in
              </Button>

              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setStep("credentials");
                  setChallengeToken(null);
                  setError(null);
                }}
              >
                Use a different account
              </Button>
            </form>
          )}
        </Card>

        <p className="mt-6 text-center text-xs text-muted">
          Access is for authorised staff only. Every sign-in is recorded.
        </p>
      </div>
    </main>
  );
}
