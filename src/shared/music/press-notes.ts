// Which sound a circle has in each theme, and which note of it. No page and no sound card here: tests/unit/press.test.ts.
import type { Look } from "@/shared/lib/look";

export type Voice = "drop" | "bell" | "bones" | "brick" | "drum" | "synth" | "star" | "lighter" | "glass";

interface PressSound {
  voice: Voice;
  ar: string;
  en: string;
  /** Its notes, from low to high, in hertz: every one goes with every other, so quick presses never clash. */
  notes: number[];
}
const DROP: PressSound = { voice: "drop", ar: "قطرة ناعمة", en: "A soft drop", notes: [294, 330, 392, 440, 523] };
const WORLDS: Partial<Record<Look, PressSound>> = {
  christmas: { voice: "bell", ar: "جرس صغير", en: "A small bell", notes: [784, 880, 988, 1175, 1319] },
  halloween: { voice: "bones", ar: "عظام خشبية", en: "Hollow bones", notes: [220, 262, 311, 330, 392] },
  babylon: { voice: "brick", ar: "طرقة على الآجرّ المزجّج", en: "A knock on glazed brick", notes: [294, 311, 370, 392, 440] },
  iraq: { voice: "drum", ar: "دربكة", en: "A darbuka", notes: [148, 156, 165, 175, 185] },
  cyberpunk: { voice: "synth", ar: "نبضة إلكترونية", en: "An electric pulse", notes: [330, 392, 440, 523, 587] },
  mafia: { voice: "lighter", ar: "قدّاحة معدنية", en: "A steel lighter", notes: [440, 523, 587, 698, 880] },
  baghdad: { voice: "glass", ar: "ملعقة في استكان الشاي", en: "A spoon in a glass of tea", notes: [587, 698, 784, 1047, 1175] },
  galaxy: { voice: "star", ar: "رحلة إلى كوكب", en: "A flight to a planet", notes: [294, 349, 392, 440, 523] },
};
/** The colours all sound like the plain look. */
export const pressSoundOf = (look: Look): PressSound => WORLDS[look] ?? DROP;

export interface Press {
  /** Its note, 0 the lowest. */
  note: number;
  /** It closes what was open, and goes back. */
  back: boolean;
}
/** What can be pressed for a sound: the circles of the map, and the pages of the dashboard's menu and of a phone's bar. */
const CIRCLES = ".nd-node > .nd-circle, .nb-link, .nb-tab, .nb-brand, .nd-home";

/** Each circle has its own note: its place among those beside it, a little higher the deeper it is. */
export function pressOf(target: EventTarget | null): Press | null {
  const hit = target instanceof Element ? target.closest(CIRCLES) : null;
  if (!hit) return null;
  const node = hit.closest<HTMLElement>(".nd-node");
  if (node) {
    const place = node.parentElement ? [...node.parentElement.children].indexOf(node) : 0;
    const role = node.dataset.role;
    return { note: ((node.dataset.path ?? "").split("/").length + Math.max(0, place)) % 5, back: role === "hub" || role === "past" };
  }
  const all = [...(hit.closest("nav")?.querySelectorAll(".nb-link, .nb-tab") ?? [])];
  return { note: Math.max(0, all.indexOf(hit)) % 5, back: hit.matches(".nb-brand, .nd-home") };
}
