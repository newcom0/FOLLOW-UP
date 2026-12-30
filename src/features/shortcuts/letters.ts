// Which letter stands on which button. Plain functions (tests/unit/letters.test.ts).

/** The easiest keys first: under the fingers, then round them. By their place, so an Arabic keyboard has them too. */
const KEYS = [..."SDFGKLAEIOWRUPCMVNHTBYXQZ"];

/** One letter each while there are enough; then the last letters begin two-letter ones. No word is another's beginning. */
export function lettersFor(many: number): string[] {
  let doubled = 0;
  while (KEYS.length - doubled + doubled * KEYS.length < many && doubled < KEYS.length) doubled++;
  const one = KEYS.slice(0, KEYS.length - doubled);
  const two = KEYS.slice(KEYS.length - doubled).flatMap((a) => KEYS.map((b) => a + b));
  return [...one, ...two].slice(0, many);
}

const PRESSED = "a[href], button, summary, select, textarea, input:not([type='hidden']), [contenteditable='true'], [role='button'], [role='tab'], [role='menuitem'], [role='menuitemradio'], [role='menuitemcheckbox'], [role='option'], [role='radio'], [role='checkbox'], [role='switch'], [role='combobox']";

export interface Target {
  el: HTMLElement;
  /** Where its letter stands on the screen. */
  x: number;
  y: number;
}

/** Everything that can be pressed and is in sight: not behind a window, not under something else, not switched off. */
export function targetsInSight(): Target[] {
  const out: Target[] = [];
  for (const el of document.querySelectorAll<HTMLElement>(PRESSED)) {
    if (el.matches(":disabled, [aria-disabled='true']") || el.closest("[inert]")) continue;
    // A box that is drawn by its label (a switch, a coloured choice): the label is what is seen and pressed.
    const own = el.getBoundingClientRect();
    const label = own.width < 4 && el instanceof HTMLInputElement ? el.labels?.[0] : undefined;
    const box = label ? label.getBoundingClientRect() : own;
    const left = Math.max(box.left, 0), right = Math.min(box.right, innerWidth), top = Math.max(box.top, 0), bottom = Math.min(box.bottom, innerHeight);
    if (right - left < 6 || bottom - top < 6) continue;
    const y = (top + bottom) / 2, seen = label ?? el;
    const at = [0.5, 0.2, 0.8].map((part) => left + (right - left) * part).find((x) => {
      const hit = document.elementFromPoint(x, y);
      return !!hit && seen.contains(hit) && (label ? true : hit.closest(PRESSED) === el);
    });
    if (at === undefined) continue;
    // On a small thing in its middle; on a row or a line at the side where it begins.
    const wide = right - left > 90, rtl = getComputedStyle(el).direction === "rtl";
    out.push({ el, x: wide ? (rtl ? right - 16 : left + 16) : (left + right) / 2, y: bottom - top > 60 && wide ? top + 14 : y });
  }
  return out;
}

/** What a press with the mouse would do; a line to write in gets the cursor. */
export function pressIt(el: HTMLElement) {
  el.focus({ preventScroll: true });
  if (el.matches("textarea, [contenteditable='true'], input:not([type='checkbox'], [type='radio'], [type='button'], [type='submit'], [type='file'], [type='range'], [type='color'])")) return;
  if (el instanceof HTMLSelectElement) {
    try {
      return el.showPicker();
    } catch {
      return; // It has the keyboard: the arrows change it.
    }
  }
  el.click();
}
