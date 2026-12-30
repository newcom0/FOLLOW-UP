// One listener for the whole site: it hears the keys, finds the command they stand for, and tells the part of the page
// that answers it. A page says what it answers with `useCommand`.
import { useEffect, useRef, useSyncExternalStore } from "react";
import { comboOf, type Combo } from "./combo";
import { COMMANDS } from "./commands";
import { chosenNow, keysOf } from "./store";

/** Answers a command; `false` when there is nothing to do here, so the key does what it always did. */
type Answer = () => void | false;
const answers = new Map<string, Answer[]>();

/** The first of two keys, waiting for the second. */
let first: Combo | null = null;
let forget = 0;
const watching = new Set<() => void>();
/** How long the first key waits: long enough to read what may follow it. */
const WAIT = 4000;
function wait(for_: Combo | null) {
  clearTimeout(forget);
  if (for_) forget = window.setTimeout(() => wait(null), WAIT);
  if (first === for_) return;
  first = for_;
  if (for_) window.addEventListener("keydown", takeBack, true);
  else window.removeEventListener("keydown", takeBack, true);
  watching.forEach((tell) => tell());
}
/** Escape takes back the first key only: not the window or the circle behind. */
function takeBack(e: KeyboardEvent) {
  if (e.key !== "Escape") return;
  e.preventDefault();
  e.stopImmediatePropagation();
  wait(null);
}
export const stopWaiting = () => wait(null);
export const useWaiting = () =>
  useSyncExternalStore(
    (tell) => {
      watching.add(tell);
      return () => void watching.delete(tell);
    },
    () => first,
    () => null,
  );

export const isTyping = (at: EventTarget | null) => at instanceof HTMLElement && (at.isContentEditable || at.matches("textarea, select, input:not([type='checkbox'], [type='radio'], [type='button'], [type='range'], [type='file'])"));
/** What these do in a line of text, or with words that are selected, comes first. */
const WRITING = new Set(["Ctrl+B", "Ctrl+C", "Ctrl+I", "Ctrl+U"]);
const picked = () => !!window.getSelection()?.toString();

export function onPress(e: KeyboardEvent) {
  if (e.defaultPrevented || e.isComposing || e.repeat || e.getModifierState?.("AltGraph")) return;
  if (["Shift", "Control", "Alt", "Meta"].includes(e.key)) return;
  const combo = comboOf(e);
  if (!combo) return wait(null);
  const alone = !e.ctrlKey && !e.metaKey && !e.altKey;
  if (isTyping(e.target) && (alone || WRITING.has(combo))) return wait(null);
  if (WRITING.has(combo) && picked()) return;
  // A letter in an open menu or list goes to what begins with it.
  if (alone && e.target instanceof Element && e.target.closest("[role='menu'], [role='listbox']")) return;

  const keys = keysOf(chosenNow());
  const find = (c: Combo) => COMMANDS.find((x) => keys[x.key].includes(c) && answers.get(x.key)?.length);
  const command = (first && find(`${first} ${combo}`)) || find(combo);
  if (!command) {
    const begins = alone && Object.values(keys).some((all) => all.some((k) => k.startsWith(`${combo} `)));
    if (begins && !document.querySelector("dialog[open], [aria-modal='true']")) e.preventDefault();
    return wait(begins ? combo : null);
  }
  wait(null);
  if (!command.over && document.querySelector("dialog[open]")) return;
  const all = answers.get(command.key)!;
  if (all[all.length - 1]() !== false) e.preventDefault();
}

/** This part of the page answers a command while it is here; the newest part that does is asked. */
export function useCommand(command: string, answer: Answer | undefined) {
  const now = useRef(answer), on = !!answer;
  useEffect(() => {
    now.current = answer;
  });
  useEffect(() => {
    if (!on) return;
    const mine: Answer = () => now.current?.();
    if (![...answers.values()].some((a) => a.length)) window.addEventListener("keydown", onPress);
    answers.set(command, [...(answers.get(command) ?? []), mine]);
    return () => {
      answers.set(command, answers.get(command)!.filter((a) => a !== mine));
      if (![...answers.values()].some((a) => a.length)) window.removeEventListener("keydown", onPress);
    };
  }, [command, on]);
}
