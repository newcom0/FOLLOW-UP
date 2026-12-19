"use client";

import { ArrowLeft, ArrowRight, CircleHelp, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { createPortal } from "react-dom";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { placeOf, tourFor, type Place, type Step, type Tour } from "./tours";

/** The tours a person has seen, so each starts by itself only the first time (then from the "?" button). */
const SEEN_KEY = "p3.guide.seen";
const seenList = (user: number): string[] => {
  try {
    return JSON.parse(localStorage.getItem(`${SEEN_KEY}.${user}`) ?? "[]");
  } catch {
    return [];
  }
};
const markSeen = (user: number, key: string) => {
  try {
    const list = seenList(user);
    if (!list.includes(key)) localStorage.setItem(`${SEEN_KEY}.${user}`, JSON.stringify([...list, key]));
  } catch {
    // Storage off: the tour may start again next time, nothing worse.
  }
};

/** The first part matching the selector that is really on screen (not hidden, not zero-sized). */
function findPart(selector: string): HTMLElement | null {
  for (const el of document.querySelectorAll<HTMLElement>(selector)) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden") return el;
  }
  return null;
}

/** Waits (up to `ms`) for a part to appear: after moving to another place, the page needs a moment to draw it. */
function waitForPart(selector: string, ms: number): Promise<HTMLElement | null> {
  return new Promise((done) => {
    const until = Date.now() + ms;
    const look = () => {
      const el = findPart(selector);
      if (el || Date.now() > until) return done(el);
      window.setTimeout(look, 120);
    };
    look();
  });
}

/** The address of a place of the projects tour, from where we are now (the first project and track found). */
function addressOf(place: Place): string | null {
  const q = new URLSearchParams(window.location.search);
  const projectFromBoard = window.location.pathname.match(/^\/projects\/(\d+)/)?.[1];
  // The projects galaxy's planets link to their full page (/projects/3); a press opens them here instead.
  const firstMoon = document.querySelector<HTMLAnchorElement>("a.galaxy-planet.is-moon[href^='/projects/'], main ul li a[href^='/projects/']");
  const project = q.get("project") ?? projectFromBoard ?? firstMoon?.getAttribute("href")?.match(/^\/projects\/(\d+)/)?.[1] ?? null;
  if (place === "galaxy") return "/";
  if (!project) return null;
  if (place === "project") return `/?project=${project}`;
  if (place === "track") {
    const track = q.get("track") ?? document.querySelector<HTMLElement>(".ep-planet[data-track]:not([data-track='0'])")?.dataset.track;
    return track ? `/?project=${project}&track=${track}` : null;
  }
  if (place === "board") return `/projects/${project}?view=all`;
  return null;
}

const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * The "?" button in the top bar: plays the tour of the page you are on (the projects tour from where you are in it).
 * Each tour also starts by itself the first time a person opens its page (not in automated browsers: the tests).
 */
export function GuideButton() {
  const { tr } = useFmt();
  const user = useUser();
  const path = usePathname();
  const search = useSearchParams().toString();
  const place = placeOf(path, search ? `?${search}` : "");
  const found = place ? tourFor(place) : null;
  const [run, setRun] = useState<{ tour: Tour; at: number } | null>(null);

  // First visit of a tour's page: it starts by itself once the page has settled (and no window is open).
  const key = found?.tour.key;
  useEffect(() => {
    if (!key || run || navigator.webdriver) return;
    if (seenList(user.id).includes(key)) return;
    // Checked every moment until the page is free: no window open, the galaxy map closed (it opens after signing in).
    const t = window.setInterval(() => {
      if (document.querySelector("[role=dialog][aria-modal=true], dialog[open]")) return;
      if (document.documentElement.dataset.galaxyMap === "open") return;
      window.clearInterval(t);
      const now = tourFor(placeOf(window.location.pathname, window.location.search) ?? "");
      if (now && now.tour.key === key) setRun({ tour: now.tour, at: now.start });
    }, 1600);
    return () => window.clearInterval(t);
  }, [key, run, user.id]);

  const close = useCallback(() => {
    setRun((r) => {
      if (r) markSeen(user.id, r.tour.key);
      return null;
    });
  }, [user.id]);

  return (
    <>
      <button
        type="button"
        data-guide="help"
        disabled={!found}
        onClick={() => found && setRun({ tour: found.tour, at: found.start })}
        aria-label={found ? tr(`شرح الصفحة: ${found.tour.title[0]}`, `Page tour: ${found.tour.title[1]}`) : tr("لا شرح لهذه الصفحة", "No tour for this page")}
        title={tr("شرح الصفحة", "Page tour")}
        className="relative flex size-10 items-center justify-center rounded-full text-muted transition-colors hover:bg-chip hover:text-text disabled:opacity-40"
      >
        <CircleHelp size={20} aria-hidden="true" />
      </button>
      {/* On the page itself, above everything: inside the top bar it would sit in the bar's own layer. */}
      {run && createPortal(<TourRun key={run.tour.key} tour={run.tour} start={run.at} onClose={close} />, document.body)}
    </>
  );
}

interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}

/** One tour playing: the lit part, the card beside it, and moving between the projects tour's places. */
function TourRun({ tour, start, onClose }: { tour: Tour; start: number; onClose: () => void }) {
  const { tr, num, lang } = useFmt();
  const router = useRouter();
  const titleId = useId();
  const [at, setAt] = useState(start);
  // The step on screen (moving to the next one may take a moment: a click, another page).
  const [shown, setShown] = useState<{ index: number; part: HTMLElement | null } | null>(null);
  const [measured, setBox] = useState<Box | null>(null);
  // Only a step with a part has a lit box (the last measure of a step without one is ignored).
  const box = shown?.part ? measured : null;
  const card = useRef<HTMLDivElement>(null);
  const [cardPos, setCardPos] = useState<{ top: number; left: number } | null>(null);
  const forward = useRef(true);

  // Bring step `at` on screen: go to its place, click what it opens, wait for its part; skip an optional one not there.
  useEffect(() => {
    let off = false;
    const step: Step | undefined = tour.steps[at];
    if (!step) {
      onClose();
      return;
    }
    (async () => {
      const here = placeOf(window.location.pathname, window.location.search);
      if (tour.key === "projects" && step.place !== here) {
        const to = addressOf(step.place);
        if (!to) {
          // Nowhere to go (no project yet, no track): skip what lives there.
          setAt((i) => (forward.current ? i + 1 : Math.max(0, i - 1)));
          return;
        }
        router.push(to);
      }
      if (step.click) (await waitForPart(step.click, 4000))?.click();
      const part = step.target ? await waitForPart(step.target, step.place !== here || step.click ? 5000 : 900) : null;
      if (off) return;
      if (step.target && !part && step.optional) {
        setAt((i) => (forward.current ? i + 1 : Math.max(0, i - 1)));
        return;
      }
      part?.scrollIntoView({ block: "center", inline: "nearest", behavior: reduced() ? "auto" : "smooth" });
      setShown({ index: at, part });
    })();
    return () => {
      off = true;
    };
  }, [at, tour, router, onClose]);

  // Follow the lit part as the page scrolls, resizes or animates.
  useEffect(() => {
    let part = shown?.part;
    if (!part || !shown) return;
    const selector = tour.steps[shown.index]?.target;
    let frame = 0;
    const measure = () => {
      // The page may draw the part again (a panel opening a task): find it anew.
      if (!part!.isConnected && selector) part = findPart(selector) ?? part;
      const r = part!.getBoundingClientRect();
      const pad = 8;
      setBox((b) => {
        const next = { top: r.top - pad, left: r.left - pad, width: r.width + pad * 2, height: r.height + pad * 2 };
        return b && Math.abs(b.top - next.top) < 0.5 && Math.abs(b.left - next.left) < 0.5 && Math.abs(b.width - next.width) < 0.5 && Math.abs(b.height - next.height) < 0.5 ? b : next;
      });
      frame = requestAnimationFrame(measure);
    };
    measure();
    return () => cancelAnimationFrame(frame);
  }, [shown, tour]);

  // The card sits under the part, or above it, or (no room, or no part) in the middle; on a phone at the bottom.
  useLayoutEffect(() => {
    const el = card.current;
    if (!el || !shown) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const gap = 14;
    if (!box) {
      setCardPos({ top: Math.max(12, (vh - h) / 2), left: (vw - w) / 2 });
      return;
    }
    if (vw < 640) {
      const top = box.top + box.height / 2 > vh / 2 ? 12 : vh - h - 12;
      setCardPos({ top, left: (vw - w) / 2 });
      return;
    }
    const below = box.top + box.height + gap;
    const above = box.top - gap - h;
    const top = below + h <= vh - 12 ? below : above >= 12 ? above : Math.max(12, vh - h - 12);
    const centre = box.left + box.width / 2 - w / 2;
    setCardPos({ top, left: Math.min(Math.max(12, centre), vw - w - 12) });
  }, [box, shown]);

  // Focus the card on each step, so a keyboard or a screen reader follows.
  useEffect(() => {
    if (shown) card.current?.focus({ preventScroll: true });
  }, [shown]);

  const next = useCallback(() => {
    forward.current = true;
    setShown(null);
    setAt((i) => i + 1);
  }, []);
  const back = useCallback(() => {
    forward.current = false;
    setShown(null);
    setAt((i) => Math.max(0, i - 1));
  }, []);

  // Esc ends the tour (and nothing else: the project under it stays open); the arrows move, in reading order.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        onClose();
      } else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        if ((e.target as HTMLElement | null)?.closest("input, textarea, select, [contenteditable=true]")) return;
        e.preventDefault();
        const toNext = (e.key === "ArrowLeft") === (lang === "ar");
        if (toNext) next();
        else back();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose, next, back, lang]);

  const step = shown ? tour.steps[shown.index] : null;
  const last = shown?.index === tour.steps.length - 1;
  const Prev = lang === "ar" ? ArrowRight : ArrowLeft;
  const Next = lang === "ar" ? ArrowLeft : ArrowRight;

  return (
    <div className="gd" data-on={step ? "" : undefined}>
      {box ? <div className="gd-spot" aria-hidden="true" style={{ top: box.top, left: box.left, width: box.width, height: box.height }} /> : <div className="gd-dim" aria-hidden="true" />}
      {step && (
        <div
          ref={card}
          role="dialog"
          aria-modal="false"
          aria-labelledby={titleId}
          tabIndex={-1}
          className="gd-card"
          style={cardPos ? { top: cardPos.top, left: cardPos.left } : { visibility: "hidden" }}
        >
          <div className="gd-head">
            <span className="gd-kicker">{tr(tour.title[0], tour.title[1])}</span>
            <button type="button" className="gd-x" onClick={onClose} aria-label={tr("أغلق الشرح", "Close the tour")}>
              <X size={16} aria-hidden="true" />
            </button>
          </div>
          <h2 id={titleId} className="gd-title">
            {tr(step.title[0], step.title[1])}
          </h2>
          <p className="gd-body">{tr(step.body[0], step.body[1])}</p>
          <div className="gd-bar" aria-hidden="true">
            <i style={{ inlineSize: `${((shown!.index + 1) / tour.steps.length) * 100}%` }} />
          </div>
          <div className="gd-foot">
            <span className="gd-count num">{tr(`${num(shown!.index + 1)} من ${num(tour.steps.length)}`, `${shown!.index + 1} of ${tour.steps.length}`)}</span>
            <div className="gd-btns">
              {shown!.index > 0 && (
                <button type="button" className="gd-btn" onClick={back}>
                  <Prev size={15} aria-hidden="true" />
                  {tr("السابق", "Back")}
                </button>
              )}
              <button type="button" className="gd-btn is-main" onClick={last ? onClose : next}>
                {last ? tr("تم", "Done") : tr("التالي", "Next")}
                {!last && <Next size={15} aria-hidden="true" />}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
