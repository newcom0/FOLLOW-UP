// One error type for every failed API call, so pages can show a clear message.
// The server answers { success: false, message, code, errors } (the same contract as Project 2).
import { currentLocale } from "../lib/boot";

export type ErrorCode =
  | "VALIDATION"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "BAD_STATE"
  | "RATE_LIMITED"
  | "FEATURE_OFF"
  | "READ_ONLY"
  | "VIEW_ONLY"
  | "READ_ONLY_PAGE"
  | "GIFS_UNAVAILABLE"
  | "NETWORK";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    /** Messages per form field: { email: "…" }. */
    public errors?: Record<string, string>,
    public code?: ErrorCode,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** status 0 = no answer from the server (offline, or the server is down) */
export const NETWORK_ERROR = 0;

/** The answer to a change by the view-only «موظف» (the server's 403 VIEW_ONLY, 21 December 2026). */
export function viewOnlyError() {
  const ar = currentLocale() === "ar";
  return new ApiError(403, ar ? "حسابك للاطلاع فقط: تستطيع المحادثة، ولا يُحفظ أي تغيير آخر." : "Your account is view only: you can chat, and no other change is saved.", undefined, "VIEW_ONLY");
}

/** The answer to a change on a page the person's role may only read (TSK-1181; the server's 403 READ_ONLY_PAGE). */
export function readOnlyPageError() {
  const ar = currentLocale() === "ar";
  return new ApiError(403, ar ? "دورك يقرأ هذه الصفحة فقط، فلم يُحفظ التغيير." : "Your role can only read this page, so the change was not saved.", undefined, "READ_ONLY_PAGE");
}
