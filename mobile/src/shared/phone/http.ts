// The part of axios that the website uses, over the phone's own network: create(), get/post/…, interceptors, `params`,
// upload progress, a signal to stop, a time limit, JSON and forms. shared/api/axios.ts is written against it with the
// website's own words. In the demo build no call ever leaves the phone: it is refused, as the website's demo refuses it.
import { USE_MOCK } from "@/shared/lib/config";
import { dropCopy, multipart, PhoneBlob, PhoneFormData, uriOf } from "./files";

export interface Progress {
  loaded: number;
  total?: number;
  progress?: number;
}
export interface RequestConfig {
  url?: string;
  method?: string;
  baseURL?: string;
  params?: object;
  headers?: Record<string, string | undefined>;
  data?: unknown;
  /**
   * How long nothing may happen, in milliseconds (0: no limit). A browser counts from the start, which would stop a video
   * that is still going up well over a slow phone connection; here each step forward starts the count again.
   */
  timeout?: number;
  signal?: AbortSignal;
  responseType?: "json" | "text" | "blob" | "arraybuffer";
  onUploadProgress?: (e: Progress) => void;
  onDownloadProgress?: (e: Progress) => void;
}
export type Ready = RequestConfig & { headers: Record<string, string | undefined> };
export interface AxiosResponse<T = unknown> {
  data: T;
  status: number;
  headers: Record<string, string>;
  config: Ready;
}
/** No answer came (`response` is missing), or the answer was not a 2xx. */
export class AxiosError<T = unknown> extends Error {
  readonly isAxiosError = true;
  constructor(
    message: string,
    public code: string,
    public config: Ready,
    public response?: AxiosResponse<T>,
  ) {
    super(message);
    this.name = "AxiosError";
  }
}

/** `?a=1&b[]=x&c[d]=y`, as axios writes it: nothing for null and undefined, dates as ISO text. */
export function query(params: object | undefined): string {
  const parts: string[] = [];
  const add = (key: string, v: unknown): void => {
    if (v === undefined || v === null) return;
    if (Array.isArray(v)) return v.forEach((one, i) => add(typeof one === "object" && one !== null ? `${key}[${i}]` : `${key}[]`, one));
    if (typeof v === "object" && !(v instanceof Date)) return Object.entries(v).forEach(([k, one]) => add(`${key}[${k}]`, one));
    parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(v instanceof Date ? v.toISOString() : String(v))}`);
  };
  for (const [key, value] of Object.entries(params ?? {})) add(key, value);
  return parts.join("&");
}
const addressOf = ({ baseURL = "", url = "", params }: Ready) => {
  const whole = /^[a-z][a-z\d+.-]*:/i.test(url) ? url : baseURL.replace(/\/+$/, "") + (url ? `/${url.replace(/^\/+/, "")}` : "");
  const asked = query(params);
  return asked ? `${whole}${whole.includes("?") ? "&" : "?"}${asked}` : whole;
};

/** What goes out: words as they are, and a file from the disk, so that a big one never passes through memory. */
async function bodyOf(data: unknown): Promise<{ send: string | { uri: string } | null; type?: string; size?: number; sent?: () => void }> {
  if (data === undefined || data === null) return { send: null };
  if (typeof data === "string") return { send: data, type: "application/x-www-form-urlencoded" };
  if (data instanceof URLSearchParams) return { send: String(data), type: "application/x-www-form-urlencoded;charset=utf-8" };
  const bytes = data instanceof PhoneFormData ? multipart(data) : data instanceof PhoneBlob ? data : data instanceof ArrayBuffer || ArrayBuffer.isView(data) ? new PhoneBlob([data]) : null;
  if (bytes) return { send: { uri: await uriOf(bytes) }, type: bytes.type || "application/octet-stream", size: bytes.size, sent: () => bytes !== data && dropCopy(bytes) };
  return { send: JSON.stringify(data), type: "application/json" };
}

const headersOf = (lines: string | null) =>
  Object.fromEntries(
    (lines ?? "")
      .split(/\r?\n/)
      .filter((l) => l.includes(":"))
      .map((l) => [l.slice(0, l.indexOf(":")).trim().toLowerCase(), l.slice(l.indexOf(":") + 1).trim()]),
  );

/** An answer that is JSON is read, whatever the server calls it; one that is not stays the words it is. */
function read(answer: unknown, kind: RequestConfig["responseType"], type: string) {
  if (kind === "arraybuffer") return answer;
  if (kind === "blob") return new PhoneBlob([answer as ArrayBuffer], { type });
  if (kind === "text" || typeof answer !== "string" || !answer) return answer;
  try {
    return JSON.parse(answer) as unknown;
  } catch {
    return answer;
  }
}

async function send(config: Ready): Promise<AxiosResponse> {
  const { signal, timeout = 0, responseType = "json" } = config;
  const stopped = () => new AxiosError("canceled", "ERR_CANCELED", config);
  if (signal?.aborted) throw stopped();
  const method = (config.method ?? "get").toUpperCase();
  const body = await bodyOf(config.data);
  if (signal?.aborted) throw stopped();

  return new Promise((ok, no) => {
    const call = new XMLHttpRequest();
    let clock: ReturnType<typeof setTimeout> | undefined;
    const end = () => {
      clearTimeout(clock);
      signal?.removeEventListener("abort", stop);
      body.sent?.();
    };
    const stop = () => {
      end();
      no(stopped());
      call.abort();
    };
    const wait = () => {
      clearTimeout(clock);
      if (timeout)
        clock = setTimeout(() => {
          end();
          no(new AxiosError(`timeout of ${timeout}ms exceeded`, "ECONNABORTED", config));
          call.abort();
        }, timeout);
    };
    call.open(method, addressOf(config));
    // The token says who is asking; cookies of the server have no place here.
    call.withCredentials = false;
    call.responseType = responseType === "blob" || responseType === "arraybuffer" ? "arraybuffer" : "text";
    const headers: Record<string, string | undefined> = { Accept: "application/json, text/plain, */*", ...(body.type && { "Content-Type": body.type }), ...config.headers };
    for (const [name, value] of Object.entries(headers)) if (value !== undefined) call.setRequestHeader(name, value);

    if (body.send)
      call.upload.onprogress = (e: { loaded: number; total: number }) => {
        wait();
        const total = body.size ?? e.total;
        config.onUploadProgress?.({ loaded: e.loaded, total, progress: total ? e.loaded / total : undefined });
      };
    call.onprogress = (e: { loaded: number; total: number }) => {
      wait();
      config.onDownloadProgress?.({ loaded: e.loaded, total: e.total > 0 ? e.total : undefined });
    };
    call.onerror = () => {
      end();
      no(new AxiosError("Network Error", "ERR_NETWORK", config));
    };
    call.onload = () => {
      end();
      const heads = headersOf(call.getAllResponseHeaders());
      const answer: AxiosResponse = { data: read(call.response, responseType, heads["content-type"] ?? ""), status: call.status, headers: heads, config };
      if (call.status >= 200 && call.status < 300) ok(answer);
      else no(new AxiosError(`Request failed with status code ${call.status}`, call.status >= 500 ? "ERR_BAD_RESPONSE" : "ERR_BAD_REQUEST", config, answer));
    };
    signal?.addEventListener("abort", stop);
    wait();
    // A file is given by its place: the phone reads it while it goes out.
    call.send(body.send as string | null);
  });
}
const refuse = () => Promise.reject(new Error("The demo build has no server: this call has no demo backend (mock.ts)."));

type Before = (config: Ready) => Ready | Promise<Ready>;
type After = (answer: AxiosResponse<never>) => AxiosResponse | Promise<AxiosResponse>;
type Failed = (error: never) => AxiosResponse | Promise<AxiosResponse>;

/** `demo`: refuse every call (only the test page says otherwise). */
function create(defaults: RequestConfig = {}, demo = USE_MOCK) {
  const before: Before[] = [], after: [After, Failed | undefined][] = [];
  async function request<T>(config: RequestConfig): Promise<AxiosResponse<T>> {
    let answer = (async () => {
      let ready: Ready = { ...defaults, ...config, headers: { ...defaults.headers, ...config.headers } };
      for (const step of before) ready = await step(ready);
      return demo ? refuse() : send(ready);
    })();
    for (const [ok, failed] of after) answer = answer.then(ok as (a: AxiosResponse) => AxiosResponse, failed as ((e: unknown) => AxiosResponse) | undefined);
    return (await answer) as AxiosResponse<T>;
  }
  const bare = (method: string) => <T>(url: string, config?: RequestConfig) => request<T>({ ...config, method, url });
  const full = (method: string) => <T>(url: string, data?: unknown, config?: RequestConfig) => request<T>({ ...config, method, url, data });
  return {
    interceptors: {
      request: { use: (step: Before) => before.push(step) },
      response: { use: (ok: After, failed?: Failed) => after.push([ok, failed]) },
    },
    request,
    get: bare("get"),
    delete: bare("delete"),
    head: bare("head"),
    post: full("post"),
    put: full("put"),
    patch: full("patch"),
  };
}
const axios = { create };
export default axios;
