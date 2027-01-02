// Sending a file. An ordinary call gives up after 20 seconds (axios.ts), which is right for a few words and wrong for a
// file: 50 MB on a slow line takes minutes. A file may take as long as it needs while it moves, and it is given up when
// nothing of it has moved for a while.
import { http } from "./axios";

/** Nothing moved for this long: the line is gone. */
export const QUIET_MS = 30_000;

/** Runs out when `again` isn't called for `QUIET_MS`. */
export function quietClock() {
  const stop = new AbortController();
  let clock: ReturnType<typeof setTimeout> | undefined;
  const end = () => clearTimeout(clock);
  const again = () => {
    end();
    clock = setTimeout(() => stop.abort(), QUIET_MS);
  };
  again();
  return { signal: stop.signal, again, end, stop: () => stop.abort() };
}

/** Sends a form with a file in it. `onProgress` gets 0–1 while it goes up; `stop`: the person no longer wants it sent. */
export async function sendFile<T>(method: "post" | "put", url: string, form: FormData, onProgress?: (ratio: number) => void, stop?: AbortSignal): Promise<T> {
  const clock = quietClock();
  stop?.addEventListener("abort", clock.stop);
  try {
    const answer = await http[method]<T>(url, form, {
      timeout: 0,
      signal: clock.signal,
      onUploadProgress: (e) => {
        clock.again();
        onProgress?.(e.total ? e.loaded / e.total : 0);
      },
    });
    return answer.data;
  } finally {
    stop?.removeEventListener("abort", clock.stop);
    clock.end();
  }
}
