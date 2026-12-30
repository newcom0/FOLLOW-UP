// The movements themselves, adapted from Animate UI (MIT + Commons Clause, ./LICENSE-animate-ui.md): its animated icons, its
// Highlight, its Sliding Number and its Tooltip, with its own springs. Only ./moves.ts brings this file in, after the page.
// They play on what is already drawn: nothing here changes how a part looks when it stands still, and what they add while
// they play is gone when they end.
import { animate, type AnimationPlaybackControls, type DOMKeyframesDefinition } from "motion";
import { ICON_MOVES } from "./icon-moves";

const GLIDE = { type: "spring", stiffness: 350, damping: 35 } as const;
const ROLL = { type: "spring", stiffness: 200, damping: 24, mass: 0.5 } as const;

/** What is playing on an element, so that a new movement ends the old one. */
const playing = new WeakMap<Element, () => void>();

/** An icon plays once. Pressed or pointed at again while it still plays, it goes on. */
export function playIcon(svg: SVGElement | null | undefined, page: string) {
  const moves = ICON_MOVES[page];
  if (!svg || !moves || playing.has(svg)) return;
  const parts = [...svg.children] as SVGElement[];
  const drawn = [svg, ...parts].map((el) => [el, new Map([...el.attributes].map((a) => [a.name, a.value]))] as const);
  const runs: Promise<unknown>[] = [];
  for (const { part, way, seconds, delay = 0, origin, times } of moves) {
    const el = part === "all" ? svg : parts[part];
    if (!el) continue;
    const to = { ...way, ...(origin ? { transformOrigin: origin } : {}) } as DOMKeyframesDefinition;
    runs.push(animate(el, to, { duration: seconds, delay, ease: "easeInOut", ...(times ? { times } : {}) }).then(() => {}));
  }
  playing.set(svg, () => {});
  // Drawn as lucide draws it again, to the letter: two frames later, when the last movement has written its end.
  const settle = () => {
    for (const [el, before] of drawn) {
      for (const { name } of [...el.attributes]) if (!before.has(name)) el.removeAttribute(name);
      before.forEach((value, name) => el.setAttribute(name, value));
    }
    playing.delete(svg);
  };
  void Promise.all(runs).then(() => requestAnimationFrame(() => requestAnimationFrame(settle)));
}

/** From one chosen button of a row to the next: a copy of the mark glides, and the button shows its own again at the end. */
export function glide(row: HTMLElement, mark: HTMLElement, from: Element, to: Element) {
  // Said before anything is measured: measuring starts the buttons' own change of colour, which has to wait for the mark.
  row.dataset.gliding = "";
  const at = row.getBoundingClientRect();
  const place = (el: Element) => {
    const r = el.getBoundingClientRect();
    return { x: r.left - at.left - row.clientLeft + row.scrollLeft, y: r.top - at.top - row.clientTop + row.scrollTop, width: r.width, height: r.height };
  };
  // Chosen again before the mark arrived: it goes on from where it is.
  const a = playing.has(row) ? place(mark) : place(from), b = place(to);
  playing.get(row)?.();
  const run = animate(mark, { x: [a.x, b.x], width: [a.width, b.width] }, GLIDE);
  Object.assign(mark.style, { top: `${b.y}px`, height: `${b.height}px` });
  const end = () => {
    if (playing.get(row) !== stop) return;
    playing.delete(row);
    delete row.dataset.gliding;
  };
  const stop = () => run.stop();
  playing.set(row, stop);
  void run.then(end);
}

const DIGIT = /\d/;
/**
 * A number that changed: only the digits that are different roll, up when it grew and down when it shrank. The number
 * itself stays in the page, unseen for that moment; the rolling digits are not text, so nobody hears or finds them.
 */
export function roll(el: HTMLElement, from: string, to: string) {
  playing.get(el)?.();
  const value = (s: string) => Number(s.replace(/[^\d.-]/g, ""));
  const up = value(to) >= value(from) ? 1 : -1;
  const over = document.createElement("span");
  over.className = "roll-over";
  over.setAttribute("aria-hidden", "true");
  over.dir = "ltr";
  const runs: AnimationPlaybackControls[] = [];
  [...to].forEach((now, i) => {
    const was = from[from.length - (to.length - i)] ?? "";
    const box = over.appendChild(document.createElement("span"));
    box.className = "roll-digit";
    box.dataset.now = now;
    if (now === was || !DIGIT.test(now)) return;
    const [gone, come] = [box.appendChild(document.createElement("i")), box.appendChild(document.createElement("i"))];
    box.dataset.rolls = "";
    gone.dataset.digit = DIGIT.test(was) ? was : "";
    come.dataset.digit = now;
    runs.push(animate(gone, { y: ["0%", `${-100 * up}%`] }, ROLL), animate(come, { y: [`${100 * up}%`, "0%"] }, ROLL));
  });
  if (!runs.length) return;
  el.append(over);
  el.dataset.rolling = "";
  const end = () => {
    if (playing.get(el) !== end) return;
    playing.delete(el);
    runs.forEach((r) => r.stop());
    over.remove();
    delete el.dataset.rolling;
  };
  playing.set(el, end);
  void Promise.all(runs).then(end);
}

/** One name tag for a whole column of circles: it appears beside the first and glides to the next, never one tag each. */
export function showTip(tip: HTMLElement, name: string, y: number) {
  const seen = "seen" in tip.dataset;
  tip.textContent = name;
  tip.dataset.seen = "";
  if (seen) animate(tip, { y, opacity: 1, scale: 1 }, GLIDE);
  else animate(tip, { y: [y, y], opacity: [0, 1], scale: [0.85, 1] }, GLIDE);
}
export function hideTip(tip: HTMLElement) {
  delete tip.dataset.seen;
  animate(tip, { opacity: 0, scale: 0.9 }, { duration: 0.12 });
}
