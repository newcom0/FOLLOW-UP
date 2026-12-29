// A card or a row that is one link: the website stretches the link's `::after` over the whole box it stands in. On the
// phone nothing can be pressed outside of its own box, so here the box takes the press for its link: it looks for one when
// a finger comes down. What can be pressed in the card (a button) is nearer to the finger, and comes first.
import type { Style } from "./css/compute";
import { click, elementAt, longPress, movedSince, propsOf, touchAt, under, type El } from "./events";
import type { Kind } from "./kinds";

interface Touch {
  currentTarget: unknown;
  target?: unknown;
  nativeEvent: object;
}
export const isPlace = (k: Kind | undefined) => !!k && /^(relative|absolute|fixed|sticky)$/.test(k.raw.position ?? "");
const edges = (b: Style) => [b.top, b.right ?? b.end, b.bottom, b.left ?? b.start];

/** Whether the element's `::before` or `::after` covers the box it stands in. */
export function isWide(k: Kind): boolean {
  if (isPlace(k)) return false;
  for (const q of [k.pseudo.before, k.pseudo.after]) if (q?.box.position === "absolute" && edges(q.box).every((v) => v === 0)) return true;
  return false;
}
/** A small button whose `::before` reaches further than it does: so much further it can be pressed. */
export function slopOf(k: Kind | undefined) {
  if (!k) return undefined;
  for (const q of [k.pseudo.before, k.pseudo.after]) {
    if (q?.box.position !== "absolute") continue;
    const at = edges(q.box);
    if (at.every((v) => typeof v === "number" && v <= 0) && at.some((v) => (v as number) < 0)) return { top: -(at[0] as number), right: -(at[1] as number), bottom: -(at[2] as number), left: -(at[3] as number) };
  }
  return undefined;
}
/** The stretched link in this box. (One in a box of its own inside it belongs to that one.) */
export function wideIn(el: unknown): El | null {
  for (const s of under(el, (n) => isPlace(n.__k))) if (s.native.__w && !s.props.disabled) return s.el();
  return null;
}

let lit: { el: unknown; timer?: ReturnType<typeof setTimeout>; on: boolean } | null = null;
const shine = (el: unknown, opacity: number) => (el as { setNativeProps?(p: object): void }).setNativeProps?.({ style: { opacity } });
function light(el: unknown, was: number) {
  // (A moment later: a finger that scrolls lights nothing.)
  const mine: typeof lit = { el, on: false };
  mine.timer = setTimeout(() => {
    mine.on = true;
    shine(el, was * 0.62);
  }, 60);
  lit = mine;
}
function dark(was: number) {
  if (!lit) return;
  clearTimeout(lit.timer);
  if (lit.on) shine(lit.el, was);
  lit = null;
}
/** A box that says which project, task or track it is: held, it has a menu, also where it isn't a link. */
export const isNamed = (p: Record<string, unknown>) => p["data-project"] !== undefined || p["data-task"] !== undefined || p["data-track"] !== undefined;

/** A finger that rests on it. */
const STAYS = 480;
let stay: { timer: ReturnType<typeof setTimeout>; done: boolean } | null = null;
const leave = () => {
  if (stay) clearTimeout(stay.timer);
  stay = null;
};

/** What such a box listens to. */
export function asWide(k: Kind) {
  const was = typeof k.box.opacity === "number" ? k.box.opacity : 1;
  return {
    onStartShouldSetResponder: (e: Touch) => !!wideIn(e.currentTarget) || isNamed(propsOf(e.currentTarget) ?? {}),
    onResponderGrant: (e: Touch) => {
      const { currentTarget: box, target } = e, link = wideIn(box), at = touchAt(e);
      if (link) light(box, was);
      leave();
      const mine = { done: false, timer: setTimeout(() => {
        mine.done = longPress(link ?? elementAt(target ?? box), at);
        if (mine.done) dark(was);
      }, STAYS) };
      stay = mine;
    },
    onResponderMove: (e: Touch) => {
      if (stay && movedSince(e)) leave();
    },
    onResponderTerminate: () => {
      leave();
      dark(was);
    },
    onResponderRelease: (e: Touch) => {
      const held = stay?.done;
      leave();
      dark(was);
      const link = held || movedSince(e) ? null : wideIn(e.currentTarget);
      if (link) click(link, touchAt(e));
    },
  };
}
