"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";

import { Alert, Button, Card, Field, Input } from "../../components/ui";
import { ApiError, apiRequest } from "../../lib/api";

type Mode = "request" | "confirm";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("request");
  const [token, setToken] = useState<string | null>(null);
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get("token");
    if (fromUrl) {
      setToken(fromUrl);
      setMode("confirm");
    }
  }, []);

  async function onRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    setFieldErrors({});

    try {
      await apiRequest("/auth/password-reset/request", {
        method: "POST",
        body: { identifier },
      });
      setMessage(
        "If that account exists, a reset link has been sent. The link expires shortly and can be used once.",
      );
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

  async function onConfirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (password !== confirmPassword) {
      setFieldErrors({ confirmPassword: ["The two passwords do not match."] });
      return;
    }

    setSubmitting(true);
    setFieldErrors({});

    try {
      await apiRequest("/auth/password-reset/confirm", {
        method: "POST",
        body: { token, password },
      });
      setMessage("Your password has been changed. Sign in with the new one.");
      setMode("request");
      setToken(null);
      setTimeout(() => router.replace("/login"), 1_200);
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

  return (
    <main className="grid min-h-dvh place-items-center px-4 py-10">
      <div className="w-full max-w-sm">
        <Card
          title={mode === "request" ? "Reset your password" : "Choose a new password"}
          description={
            mode === "request"
              ? "We will email a single-use link to the address on your staff account."
              : "Signing in everywhere else will be ended."
          }
        >
          {mode === "request" ? (
            <form className="flex flex-col gap-4" onSubmit={onRequest} noValidate>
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

              {error ? <Alert tone="error">{error}</Alert> : null}
              {message ? <Alert tone="success">{message}</Alert> : null}

              <Button type="submit" loading={submitting}>
                Send reset link
              </Button>
            </form>
          ) : (
            <form className="flex flex-col gap-4" onSubmit={onConfirm} noValidate>
              <Field label="New password" htmlFor="password" error={fieldErrors.password?.[0]}>
                <Input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  autoFocus
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
              </Field>

              <Field
                label="Repeat new password"
                htmlFor="confirmPassword"
                error={fieldErrors.confirmPassword?.[0]}
              >
                <Input
                  id="confirmPassword"
                  name="confirmPassword"
                  type="password"
                  autoComplete="new-password"
                  required
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                />
              </Field>

              {error ? <Alert tone="error">{error}</Alert> : null}
              {message ? <Alert tone="success">{message}</Alert> : null}

              <Button type="submit" loading={submitting}>
                Change password
              </Button>
            </form>
          )}

          <Link
            href="/login"
            className="mt-4 block text-center text-sm text-muted hover:text-ink"
          >
            Back to sign in
          </Link>
        </Card>
      </div>
    </main>
  );
}
