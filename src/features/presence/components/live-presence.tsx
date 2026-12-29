import { useEffect } from "react";
import { ApiError } from "@/shared/api";
import { onPresenceChange, setPresence } from "@/shared/lib/presence";
import { useUser } from "@/shared/lib/session";
import { onSocketEvent } from "@/shared/lib/socket";
import { presenceApi } from "../api";
import { BEAT_MS, IDLE_MS } from "../rules";

/** This page load: a tab is one line of the person's on the server. */
const TAB = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
const ACTS = ["pointermove", "pointerdown", "keydown", "wheel", "touchstart"] as const;

/**
 * Says that this tab is open, every half minute, and hears who else is here in the same answer; says it when nothing was
 * done in it for five minutes, and when something is done again; and when the tab closes, the page is left or the person
 * signs out, it says goodbye, so nobody stays online with the site closed (Yasser, 27 December 2026). A tab that can't
 * say goodbye (the computer slept) is dropped by the server after a minute and a half. Draws nothing.
 */
export function LivePresence() {
  const me = useUser().id;
  useEffect(() => {
    let alive = true;
    let gone = false;
    let acted = Date.now();
    let idle = false;
    let turn = 0;

    const beat = async () => {
      if (!alive || gone) return;
      idle = Date.now() - acted >= IDLE_MS;
      const mine = ++turn;
      try {
        const now = await presenceApi.beat({ tab: TAB, idle });
        if (alive && !gone && mine === turn) setPresence(now);
      } catch (e) {
        // A server that doesn't know this yet: nobody's status is shown, and it isn't asked again.
        if (e instanceof ApiError && e.status === 404) stop();
      }
    };
    const act = () => {
      acted = Date.now();
      if (idle) void beat();
    };
    const seen = () => {
      if (document.visibilityState !== "visible") return;
      acted = Date.now();
      void beat();
    };
    const leave = () => {
      if (gone) return;
      gone = true;
      void presenceApi.leave(TAB).catch(() => {});
    };
    // Shown again from the browser's memory (Back): here again.
    const back = (e: PageTransitionEvent) => {
      if (!e.persisted) return;
      gone = false;
      seen();
    };

    const timer = setInterval(() => void beat(), BEAT_MS);
    const offNews = onPresenceChange(() => void beat());
    const offSocket = onSocketEvent((e) => e.type === "presence" && void beat());
    ACTS.forEach((a) => window.addEventListener(a, act, { passive: true, capture: true }));
    document.addEventListener("visibilitychange", seen);
    window.addEventListener("pagehide", leave);
    window.addEventListener("pageshow", back);
    function stop() {
      clearInterval(timer);
      offNews();
      offSocket();
      ACTS.forEach((a) => window.removeEventListener(a, act, { capture: true }));
      document.removeEventListener("visibilitychange", seen);
      window.removeEventListener("pagehide", leave);
      window.removeEventListener("pageshow", back);
    }
    void beat();
    return () => {
      alive = false;
      stop();
      leave();
      setPresence(null);
    };
  }, [me]);
  return null;
}
