// The one door to the Go server: the same contract as the web app's shared/api/axios.ts, written with the phone's own
// fetch (no extra library). Every answer is { success, data } or { success: false, message, code, errors }; this
// unwraps the data and turns every failure into the web's ApiError, so screens show the same clear messages.
import { ApiError, NETWORK_ERROR, type ErrorCode } from "@/shared/api/errors";
import { API_URL } from "../lib/config";
import { getLang } from "../lib/i18n";
import { clearSession, getToken } from "../lib/session";

// Calls to these paths never get the sign-in token.
const PUBLIC_PATHS = ["/auth/login", "/auth/refresh", "/auth/reset-password"];
const TIMEOUT_MS = 20_000;

interface Envelope {
  success?: boolean;
  data?: unknown;
  message?: string;
  code?: ErrorCode;
  errors?: Record<string, string>;
}

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

async function request<T>(method: Method, path: string, body?: unknown, token = getToken()): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json", "Accept-Language": getLang() };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token && !PUBLIC_PATHS.some((p) => path.startsWith(p))) headers.Authorization = `Bearer ${token}`;

  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(`${API_URL}/api/v1${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: abort.signal,
    });
  } catch {
    // No answer at all: offline, the server is down, or it took too long.
    throw new ApiError(NETWORK_ERROR, "", undefined, "NETWORK");
  } finally {
    clearTimeout(timer);
  }

  const env = (await res.json().catch(() => null)) as Envelope | null;
  if (!res.ok || env?.success === false) {
    // The token is wrong or expired: sign out (the root layout then shows the sign-in screen).
    if (res.status === 401) clearSession();
    throw new ApiError(res.status, env?.message ?? "", env?.errors, env?.code);
  }
  return (env?.success ? env.data : env) as T;
}

export const http = {
  get: <T>(path: string) => request<T>("GET", path),
  post: <T>(path: string, body?: unknown, token?: string) => request<T>("POST", path, body ?? null, token),
  put: <T>(path: string, body?: unknown) => request<T>("PUT", path, body ?? null),
  patch: <T>(path: string, body: unknown) => request<T>("PATCH", path, body),
  delete: <T>(path: string) => request<T>("DELETE", path),
};
