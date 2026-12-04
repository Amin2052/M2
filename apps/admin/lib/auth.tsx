"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type {
  StaffActor,
  StaffLoginOutcome,
  StaffLoginResponse,
  TwoFactorConfirmationResponse,
  TwoFactorEnrolmentResponse,
} from "@bd/contracts";

import { ApiError, apiRequest } from "./api";

export const PENDING_CHALLENGE_KEY = "bd.pendingChallenge";

type Status = "loading" | "authenticated" | "anonymous";

/** The session id never leaves the API process; `/auth/me` omits it. */
type StaffSession = Omit<StaffActor, "sessionId">;

interface AuthState {
  status: Status;
  staff: StaffSession | null;
  can: (permission: string) => boolean;
  refresh: () => Promise<void>;
  login: (identifier: string, password: string) => Promise<StaffLoginOutcome>;
  completeTwoFactor: (challengeToken: string, code: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

/**
 * Staff session state. The session cookie is HttpOnly, so the browser cannot read
 * it: identity comes from `GET /auth/me`, and a 401 anywhere means "signed out".
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>("loading");
  const [staff, setStaff] = useState<StaffSession | null>(null);

  const refresh = useCallback(async () => {
    try {
      const me = await apiRequest<StaffLoginResponse>("/auth/me");
      setStaff(me.employee);
      setStatus("authenticated");
    } catch {
      setStaff(null);
      setStatus("anonymous");
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const login = useCallback(
    async (identifier: string, password: string) => {
      const outcome = await apiRequest<StaffLoginOutcome>("/auth/login", {
        method: "POST",
        body: { identifier, password },
      });
      // `StaffLoginResponse` carries no discriminator, so the challenge shape is
      // detected by the field it adds rather than by a missing status.
      if (!("status" in outcome)) {
        await refresh();
      }
      return outcome;
    },
    [refresh],
  );

  const completeTwoFactor = useCallback(
    async (challengeToken: string, code: string) => {
      await apiRequest<StaffLoginResponse>("/auth/2fa/login", {
        method: "POST",
        body: { challengeToken, code },
      });
      await refresh();
    },
    [refresh],
  );

  const logout = useCallback(async () => {
    try {
      await apiRequest<void>("/auth/logout", { method: "POST" });
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
    } finally {
      setStaff(null);
      setStatus("anonymous");
    }
  }, []);

  const value = useMemo<AuthState>(
    () => ({
      status,
      staff,
      can: (permission: string) =>
        staff?.isSuperAdmin === true || (staff?.permissions.includes(permission as never) ?? false),
      refresh,
      login,
      completeTwoFactor,
      logout,
    }),
    [status, staff, refresh, login, completeTwoFactor, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside <AuthProvider>");
  return context;
}

/** Enrolment for an account that signed in with a password but has no factor. */
export function storePendingChallenge(token: string): void {
  sessionStorage.setItem(PENDING_CHALLENGE_KEY, token);
}

export function readPendingChallenge(): string | null {
  return sessionStorage.getItem(PENDING_CHALLENGE_KEY);
}

export function clearPendingChallenge(): void {
  sessionStorage.removeItem(PENDING_CHALLENGE_KEY);
}

export async function startEnrolment(challengeToken: string): Promise<TwoFactorEnrolmentResponse> {
  return apiRequest<TwoFactorEnrolmentResponse>("/auth/2fa/enrol", {
    method: "POST",
    body: { challengeToken },
  });
}

export async function confirmEnrolment(
  challengeToken: string,
  code: string,
): Promise<TwoFactorConfirmationResponse> {
  return apiRequest<TwoFactorConfirmationResponse>("/auth/2fa/enrol/confirm", {
    method: "POST",
    body: { challengeToken, code },
  });
}
