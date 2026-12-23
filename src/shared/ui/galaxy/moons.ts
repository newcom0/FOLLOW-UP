"use client";

// A page's own things as small planets round its planet (Yasser, 17 December 2026: "every page that I enter, make the
// things in it smaller planets connected to the page's planet", like the projects round Projects and the chats round
// Chat). The page says which (useGalaxyMoons); the galaxy draws them, joined to the page's planet, and puts a link on
// each one (GalaxySky). Only one page's moons at a time: the page on screen.

import { useEffect, useRef, useSyncExternalStore } from "react";

export interface GalaxyMoon {
  key: string;
  /** The name under the moon. */
  label: string;
  href: string;
  /** Its colour, from the galaxy's planet colours (0–5), e.g. by state or kind. */
  tone?: number;
  /** A small count beside the name (new messages). */
  badge?: number;
  /** How much it matters beside the others (0–1): the Nodes design draws it that much bigger. */
  weight?: number;
  /** The one open now: a ring round it. */
  active?: boolean;
  /** A short line under the name (its state and progress, "2 days late"...). */
  note?: string;
  /** More about it, on a small card while the mouse is on it (one line each). Screen readers get `hint` instead. */
  lines?: string[];
  /** A richer card for the mouse (Yasser: "I want more information here, it's so cool"); `lines` when there is none. */
  card?: MoonCard;
  /** Extra words for screen readers (the kind, "muted"...). */
  hint?: string;
  /** How it is drawn: a small planet (the default), or the person's round picture. */
  look?: MoonLook;
  /** For the picture look: the person's photo, or their first letter on their colour. */
  face?: { src?: string; letter: string; id: number };
  /** For the picture look: a ring round it, filled this far (0–1), e.g. how much of their work is done; red when `late`. */
  ring?: { value: number; late?: boolean };
}

export type MoonLook = "planet" | "avatar";

/** How a word on a moon's card reads: good, a warning, bad, or plain. */
export type MoonTone = "ok" | "warn" | "bad" | "info";

/**
 * A moon's card: a small line above the name (its code, its kind), chips (state, priority, "new"), a bar with its
 * progress, a few numbers side by side, labelled rows (manager, dates) and the first words of what it is about.
 */
export interface MoonCard {
  kicker?: string;
  chips?: { text: string; tone?: MoonTone }[];
  progress?: { value: number; label: string; planned?: number };
  stats?: { label: string; value: string; tone?: MoonTone }[];
  rows?: { label: string; value: string; tone?: MoonTone }[];
  text?: string;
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
  /**
   * The planet and its moons on a tall band above the page, the camera zoomed in on them (Yasser, on Ratings: "make it
   * as it zooms to the planet"); the page starts under the band.
   */
  hero?: boolean;
  /** On a "free" stage: the room the page keeps for itself (CSS px from its start side, its end side, the top and the bottom). */
  reserve?: { start: number; end: number; top: number; bottom?: number };
  /**
   * A press on a moon opens it on the page itself (useMoonPick) instead of going to its address: the projects, whose
   * press zooms into the project and opens its orbit there (Yasser, 19 December 2026: "don't open it up, make it like I
   * pressed on a planet, but open this orb and tasks"). Its address still opens in a new tab (Ctrl or the middle button).
   */
  pick?: boolean;
}

/** Where a pressed moon was on the screen (CSS px): the zoom goes into it. */
export interface MoonSpot {
  x: number;
  y: number;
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

/**
 * The page on screen has no planet on this person's map (an admin, a team leader or an employee who opens Teams from a
 * link): its moons have nowhere to hang, so the page shows its own list as on a phone. The galaxy says so.
 */
let homeless = false;
export function setMoonsHomeless(value: boolean) {
  if (value === homeless) return;
  homeless = value;
  emit();
}
/** True when the page's moons can't show (no planet of its own on this person's map): show the list instead. */
export function useMoonsHomeless(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => homeless,
    () => false,
  );
}

let picker: ((key: string, at: MoonSpot) => void) | null = null;

/** The galaxy says which moon was pressed (only for moons with `pick`). */
export function pickMoon(key: string, at: MoonSpot): boolean {
  if (!picker) return false;
  picker(key, at);
  return true;
}

/** The page on screen hears which of its moons was pressed. */
export function useMoonPick(onPick: ((key: string, at: MoonSpot) => void) | null) {
  const ref = useRef(onPick);
  useEffect(() => {
    ref.current = onPick;
  });
  const on = !!onPick;
  useEffect(() => {
    if (!on) return;
    const mine = (key: string, at: MoonSpot) => ref.current?.(key, at);
    picker = mine;
    return () => {
      if (picker === mine) picker = null;
    };
  }, [on]);
}
