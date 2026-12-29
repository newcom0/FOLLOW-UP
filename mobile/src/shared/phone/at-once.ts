// `import("./page")` in the browser waits for a download. Here the page is already on the phone, so the answer is ready
// at once: this is what the compiler makes of it (babel.config.js). `.then()` goes on in the same moment, so a page is
// drawn with the press that opens it, without the empty moment that a promise costs.
export interface AtOnce<T> extends PromiseLike<T> {
  readonly now: T;
  catch(no?: (e: unknown) => unknown): AtOnce<T>;
  finally(fn?: () => void): AtOnce<T>;
}
export function atOnce<T>(load: () => T): AtOnce<T> | Promise<T> {
  let now: T;
  try {
    now = load();
  } catch (e) {
    return Promise.reject(e);
  }
  return ready(now);
}
function ready<T>(now: T): AtOnce<T> {
  const me: AtOnce<T> = {
    now,
    then(yes) {
      if (!yes) return me as never;
      try {
        const next = yes(now);
        return (typeof (next as PromiseLike<unknown> | null)?.then === "function" ? next : ready(next)) as never;
      } catch (e) {
        return Promise.reject(e) as never;
      }
    },
    catch: () => me,
    finally: (fn) => (fn?.(), me),
  };
  return me;
}
