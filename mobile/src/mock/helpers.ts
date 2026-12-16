// What each feature's demo backend needs: a short wait like a real network, errors shaped like the real server's, and
// the signed-in person (the demo token is "demo-<id>", as on the web). The data lives in memory for now.
import { ApiError, type ErrorCode } from "@/shared/api/errors";
import type { User } from "@/shared/api/types";
import { getLang } from "~/shared/lib/i18n";
import { clearSession, getToken } from "~/shared/lib/session";
import { seedProjects, seedUsers } from "./seed";

export const db = { users: seedUsers(), projects: seedProjects() };

export const wait = <T>(value: T, ms = 250) => new Promise<T>((r) => setTimeout(() => r(value === undefined ? value : (JSON.parse(JSON.stringify(value)) as T)), ms));

export const fail = (status: number, code: ErrorCode, ar: string, en: string, errors?: Record<string, string>): never => {
  throw new ApiError(status, getLang() === "ar" ? ar : en, errors, code);
};

/** The person the demo token belongs to; a token for nobody signs out, like a 401 from the server. */
export function currentUser(): User {
  const id = Number(getToken()?.replace("demo-", ""));
  const user = db.users.find((u) => u.id === id && u.active);
  if (!user) {
    clearSession();
    return fail(401, "UNAUTHENTICATED", "انتهت الجلسة، سجّل الدخول مرة أخرى.", "Your session ended. Sign in again.");
  }
  return user;
}
