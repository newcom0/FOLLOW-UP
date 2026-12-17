"use client";

// A page's own things as small planets round its planet (Yasser, 17 December 2026: "every page that I enter, make the
// things in it smaller planets connected to the page's planet", like the projects round Projects and the chats round
// Chat). The page says which (useGalaxyMoons); the galaxy draws them, joined to the page's planet, and puts a link on
// each one (GalaxySky). Only one page's moons at a time: the page on screen.

import { useEffect, useSyncExternalStore } from "react";

export interface GalaxyMoon {
  key: string;
  /** The name under the moon. */
  label: string;
  href: string;
  /** Its colour, from the galaxy's planet colours (0–5), e.g. by state or kind. */
  tone?: number;
  /** A small count beside the name (new messages). */
  badge?: number;
  /** The one open now: a ring round it. */
  active?: boolean;
  /** A short line under the name (its state and progress, "2 days late"...). */
  note?: string;
  /** More about it, on a small card while the mouse is on it (one line each). Screen readers get `hint` instead. */
  lines?: string[];
  /** Extra words for screen readers (the kind, "muted"...). */
  hint?: string;
}

export interface GalaxyMoons {
  /** The moons' list, for screen readers (e.g. "Chat list"). */
  label: string;
  moons: GalaxyMoon[];
  /**
   * The page lists the same things itself (the projects' cards): the moons are then for the mouse only, hidden from
   * screen readers and the keyboard so nothing is said twice.
   */
  quiet?: boolean;
  /**
   * The moons are the page itself (Yasser, 17 December 2026, on the projects' cards: "those should go away, the smaller
   * planets are the projects"): on a wide screen the galaxy takes the whole screen ("free" stage) and the page keeps
   * only its few buttons, at the bottom.
   */
  fill?: boolean;
  /** On a "free" stage: the room the page keeps for itself (CSS px from its start side, its end side, the top and the bottom). */
  reserve?: { start: number; end: number; top: number; bottom?: number };
}

let current: GalaxyMoons | null = null;
let currentKey = "";
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** The moons now (the galaxy reads them). */
export function useMoons(): GalaxyMoons | null {
  return useSyncExternalStore(
    subscribe,
    () => current,
    () => null,
  );
}

/** A page puts its things round its planet while it is open (null: none, e.g. on a phone). */
export function useGalaxyMoons(value: GalaxyMoons | null) {
  const key = value ? JSON.stringify(value) : "";
  useEffect(() => {
    if (key === currentKey) return;
    currentKey = key;
    current = key ? (JSON.parse(key) as GalaxyMoons) : null;
    emit();
  }, [key]);
  useEffect(
    () => () => {
      currentKey = "";
      current = null;
      emit();
    },
    [],
  );
}
