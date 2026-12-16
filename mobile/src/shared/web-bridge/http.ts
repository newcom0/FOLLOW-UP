// The website's HTTP client (src/shared/api/axios.ts) for the phone, with the same shape and rules, written with the
// phone's own fetch (no axios). metro.config.js gives this file to every website file that imports the original, so
// all of the website's API calls (features/*/api.ts) run here unchanged:
//   - the sign-in token on every call except the public ones, and the language for the server's messages;
//   - { success, data } unwrapped, every failure turned into the website's ApiError (401 signs out);
//   - a change that worked (not a read, not signing in) tells the open screens to load again.
// Like axios, a call answers { data }, and takes { params, headers, onUploadProgress } as its last argument.
import { ApiError, NETWORK_ERROR, type ErrorCode } from "@/shared/api/errors";
import { currentLocale } from "@/shared/lib/boot";
import { dataChanged } from "@/shared/lib/live";
import { clearSession, getToken } from "@/shared/lib/session";
import { API_URL } from "@/shared/lib/config";

const PUBLIC_PATHS = ["/auth/login", "/auth/refresh", "/auth/reset-password"];
const TIMEOUT_MS = 20_000;

interface Envelope {
  success?: boolean;
  data?: unknown;
  message?: string;
  code?: ErrorCode;
  errors?: Record<string, string>;
}

export interface RequestConfig {
  params?: Record<string, unknown>;
  headers?: Record<string, string>;
  timeout?: number;
  /** fetch can't report upload progress: it is told 100% when the upload is done. */
  onUploadProgress?: (e: { loaded: number; total?: number }) => void;
}

type Method = "get" | "post" | "put" | "patch" | "delete";

/** `?a=1&b=x`, the way axios writes it (lists as `key[]=…`, dates as ISO text, empty values left out). */
function query(params: Record<string, unknown> | undefined) {
  if (!params) return "";
  const parts: string[] = [];
  const add = (key: string, v: unknown) => {
    if (v === undefined || v === null) return;
    const text = v instanceof Date ? v.toISOString() : typeof v === "object" ? JSON.stringify(v) : String(v);
    parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(text)}`);
  };
  for (const [key, value] of Object.entries(params)) {
    if (Array.isArray(value)) value.forEach((v) => add(`${key}[]`, v));
    else add(key, value);
  }
  return parts.length ? `?${parts.join("&")}` : "";
}

async function request<T>(method: Method, url: string, body: unknown, config: RequestConfig = {}): Promise<{ data: T }> {
  const isForm = typeof FormData !== "undefined" && body instanceof FormData;
  const headers: Record<string, string> = { Accept: "application/json", "Accept-Language": currentLocale() };
  if (body !== undefined && !isForm) headers["Content-Type"] = "application/json";
  const token = getToken();
  if (token && !PUBLIC_PATHS.some((p) => url.startsWith(p))) headers.Authorization = `Bearer ${token}`;
  Object.assign(headers, config.headers);

  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), config.timeout ?? TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(`${API_URL}/api/v1${url}${query(config.params)}`, {
      method: method.toUpperCase(),
      headers,
      body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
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
  config.onUploadProgress?.({ loaded: 1, total: 1 });
  if (method !== "get" && !url.startsWith("/auth/")) dataChanged();
  return { data: (env?.success ? env.data : env) as T };
}

export const http = {
  get: <T>(url: string, config?: RequestConfig) => request<T>("get", url, undefined, config),
  delete: <T>(url: string, config?: RequestConfig) => request<T>("delete", url, undefined, config),
  post: <T>(url: string, body?: unknown, config?: RequestConfig) => request<T>("post", url, body ?? null, config),
  put: <T>(url: string, body?: unknown, config?: RequestConfig) => request<T>("put", url, body ?? null, config),
  patch: <T>(url: string, body?: unknown, config?: RequestConfig) => request<T>("patch", url, body ?? null, config),
};
