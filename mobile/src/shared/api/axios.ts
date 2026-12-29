// The twin of the website's shared/api/axios.ts: the same rules, on the phone's client (../phone/http.ts) instead of axios.
// Every api.ts of the website calls the server through here. `withRules` is apart so that the test page can point the same
// rules at a server of its own.
import { API_URL } from "../lib/config";
import { currentLocale } from "../lib/boot";
import { isViewer, viewerMay } from "../lib/access";
import { clearSession, getSessionUser, getToken } from "../lib/session";
import { isOwnBookkeeping, readOnlyPage, siteLiveNow } from "../lib/site";
import { dataChanged } from "../lib/live";
import axios, { type AxiosError, type AxiosResponse } from "../phone/http";
import { ApiError, NETWORK_ERROR, readOnlyPageError, viewOnlyError, type ErrorCode } from "./errors";

// Calls to these paths never get the login token.
const PUBLIC_PATHS = ["/auth/login", "/auth/refresh", "/auth/reset-password"];

interface Envelope {
  success: boolean;
  data?: unknown;
  message?: string;
  code?: ErrorCode;
  errors?: Record<string, string>;
}

export function withRules(http: ReturnType<typeof axios.create>) {
  // Before each request: add the token (except on public paths) and the language for the server's messages.
  http.interceptors.request.use((config) => {
    const isPublic = PUBLIC_PATHS.some((p) => config.url?.startsWith(p));
    const token = getToken();
    if (!isPublic && token) config.headers.Authorization = `Bearer ${token}`;
    config.headers["Accept-Language"] = currentLocale();
    const method = (config.method ?? "get").toLowerCase();
    const user = getSessionUser();
    if (!isPublic && user && method !== "get" && method !== "head") {
      // The view-only «موظف»: a change other than chat is refused here, with the server's answer (403 VIEW_ONLY).
      if (isViewer(user) && !viewerMay(config.url ?? "")) throw viewOnlyError();
      // And a change made from a page the person's role may only read (TSK-1181), except their own bookkeeping.
      if (!isOwnBookkeeping(config.url ?? "") && readOnlyPage(siteLiveNow(), user, window.location.pathname)) throw readOnlyPageError();
    }
    return config;
  });

  // After each response: unwrap { success, data }, and turn every failure into an ApiError.
  // A change that worked (not a read, not signing in) tells the open screens to show the new data.
  http.interceptors.response.use(
    (res: AxiosResponse<Envelope>) => {
      const body = res.data;
      if (body && body.success === false) throw new ApiError(res.status, body.message ?? "", body.errors, body.code);
      const method = (res.config.method ?? "get").toLowerCase();
      // (Nor saying that the app is still open: who is online has its own news, shared/lib/presence.ts.)
      if (method !== "get" && !/^\/(auth|presence)\//.test(res.config.url ?? "")) dataChanged();
      return { ...res, data: body?.success ? body.data : body };
    },
    (err: AxiosError<Envelope> | ApiError | Error) => {
      // Refused before it left (the view-only and read-only page guards above), or by the demo, which has no server.
      if (err instanceof ApiError || !("config" in err)) throw err;
      if (!err.response) throw new ApiError(NETWORK_ERROR, "", undefined, "NETWORK");
      const { status, data } = err.response;
      // The token is wrong or expired: sign out (the app sends the person to the login page).
      if (status === 401) clearSession();
      throw new ApiError(status, data?.message ?? "", data?.errors, data?.code);
    },
  );
  return http;
}

export const http = withRules(axios.create({ baseURL: `${API_URL}/api/v1`, timeout: 20_000 }));
