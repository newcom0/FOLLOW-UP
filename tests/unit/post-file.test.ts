// A file may take as long as it needs while it moves; it is given up when nothing of it moves for QUIET_MS.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const post = vi.hoisted(() => vi.fn());
vi.mock("@/shared/api/axios", () => ({ http: { post, put: post } }));
import { QUIET_MS, sendFile } from "@/shared/api/post-file";

interface Config {
  timeout: number;
  signal: AbortSignal;
  onUploadProgress(e: { loaded: number; total?: number }): void;
}
/** A call that never answers by itself: it ends with its signal, as axios does. */
let config: Config;
let answer: (data: unknown) => void;

beforeEach(() => {
  vi.useFakeTimers();
  post.mockImplementation((_url: string, _form: FormData, c: Config) => {
    config = c;
    return new Promise((done, stop) => {
      answer = (data) => done({ data });
      c.signal.addEventListener("abort", () => stop(new Error("stopped")));
    });
  });
});
afterEach(() => vi.useRealTimers());

describe("sending a file", () => {
  it("goes on for minutes while it moves, and tells how far it is", async () => {
    const seen: number[] = [];
    const sent = sendFile("post", "/messages/1/attachments", new FormData(), (r) => seen.push(r));
    expect(config.timeout).toBe(0);
    for (let i = 1; i <= 10; i++) {
      vi.advanceTimersByTime(QUIET_MS - 1000);
      config.onUploadProgress({ loaded: i, total: 10 });
    }
    expect(config.signal.aborted).toBe(false);
    answer({ id: 3 });
    await expect(sent).resolves.toEqual({ id: 3 });
    expect(seen.at(-1)).toBe(1);
    // Nothing is left that could run out later.
    expect(vi.getTimerCount()).toBe(0);
  });

  it("stops when nothing moves any more", async () => {
    const sent = sendFile("put", "/projects/1/video", new FormData());
    const failed = expect(sent).rejects.toThrow("stopped");
    config.onUploadProgress({ loaded: 1, total: 10 });
    vi.advanceTimersByTime(QUIET_MS);
    await failed;
    expect(vi.getTimerCount()).toBe(0);
  });
});
