import { startTransition, useEffect, useState, useSyncExternalStore } from "react";

const noop = () => () => {};

/** false on the server and while React takes over the server's HTML; true from then on. */
export function useStarted() {
  return useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
}

/**
 * Shows a page the start-up script held back (`data-hold`, shared/lib/boot.ts) once it is drawn right for this visit:
 * call it in the page that is drawn (the sign-in page, the signed-in frame). It runs after this part has taken over the
 * first HTML and redrawn with the browser's values (the language, the person), never before.
 */
export function useReleaseHold() {
  const started = useStarted();
  useEffect(() => {
    if (started) document.documentElement.removeAttribute("data-hold");
  }, [started]);
}

/**
 * Draws its children only in the browser, once the app has started. For everything that needs the browser's storage to
 * be drawn right (the signed-in person, their language, the demo data): on the server, and for the moment React takes
 * over the first HTML, those are unknown, and drawing with a guess would show the wrong thing for a moment (or send a
 * signed-in person to the sign-in page). Until then there is `first`, the same for everyone; the start-up script has
 * already set the colours. `after`: what it needs first (its code), so that it is drawn whole.
 */
export function BrowserOnly({ first, after, children }: { first?: React.ReactNode; after?: Promise<unknown>; children: React.ReactNode }) {
  const [drawn, setDrawn] = useState(running);
  // As a transition React draws the site in small pieces, and the browser can answer the person between them.
  useEffect(() => {
    let gone = false;
    void Promise.resolve(after).then(() => {
      running = true;
      if (!gone) startTransition(() => setDrawn(true));
    });
    return () => void (gone = true);
  }, [after]);
  useEffect(() => {
    if (drawn) document.documentElement.removeAttribute("data-hold");
  }, [drawn]);
  return drawn ? children : first;
}
/** The first HTML has been taken over: what comes later (after signing in) is drawn at once. */
let running = false;

/**
 * Draws its children a moment after the page has shown (when the browser is idle, at most `wait` ms later). For parts
 * nobody sees on arrival (alerts listening in the background, a celebration that may pop up, the install hint): drawn
 * with the page, they made its first drawing longer and a slow phone waited for them (Lighthouse "blocking time").
 */
export function Later({ children, wait = 1500 }: { children: React.ReactNode; wait?: number }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(() => setReady(true), { timeout: wait });
      return () => window.cancelIdleCallback(id);
    }
    const id = window.setTimeout(() => setReady(true), 200);
    return () => window.clearTimeout(id);
  }, [wait]);
  return ready ? children : null;
}
