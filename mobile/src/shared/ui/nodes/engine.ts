// The map's engine, seen from the app: it takes what is open and hands it to the thread that draws (stage.ts), where
// everything moves. The website's engine (src/shared/ui/nodes/engine.ts) has the same name and the same ways in.
import { makeMutable, type SharedValue } from "react-native-reanimated";
import { scheduleOnUI } from "react-native-worklets";
import { isStill, type Look } from "@/shared/lib/look";
import type { Body, Role, Scene, Twig as WebTwig } from "@web/shared/ui/nodes/engine";
import type { Theme } from "@/shared/theme/theme";
import { SHEET_W, type Laid } from "./arrange";
import { dressed } from "./lines";
import { back, centre, grow, zoom } from "./hand";
import type { Rect } from "./layout";
import { leave, makeStage, play, rests, wake, type Cast, type Plan, type Spot, type Stage, type Told, type View } from "./stage";

export { SHEET_W };

export type { Body, Role, Scene };
/** One circle of the map, as on the website; `look` is what is drawn in it. */
export interface Twig extends WebTwig {
  look?: "add" | "done" | "todo";
  /** A star stands on its edge, which a finger can press (a project: a priority of this person). */
  star?: boolean;
}
/** What is open, with the circles as the phone draws them. */
export interface Act extends Omit<Scene, "twigs"> {
  twigs: Twig[];
}
/** How many colours the circles of a world take in turn (app/worlds.css). */
export const TONES = 6;

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export class MapEngine {
  /** Where the camera is, for the view that holds the circles. */
  readonly camera = makeMutable<View>({ x: 0, y: 0, z: 1 });
  /** The thread that draws keeps everything that moves in here. */
  readonly stage: SharedValue<Stage | null> = makeMutable<Stage | null>(null);
  private spots = new Map<string, SharedValue<Spot>>();
  /** The open circle, which its window hangs from. */
  private windowed = "";
  private laid: Laid | null = null;
  private scene: Act | null = null;
  private size = { w: 0, h: 0 };

  /** From now on it draws on this view (its number) and tells the app what the hand did. */
  begin(view: number, told: Told) {
    const { stage, camera } = this;
    scheduleOnUI(() => {
      "worklet";
      stage.value = makeStage(view, camera, told);
    });
  }

  destroy() {
    const { stage } = this;
    scheduleOnUI(() => {
      "worklet";
      if (stage.value) leave(stage.value);
      stage.value = null;
    });
  }

  /** The app went to the background, or came back. */
  sleep(asleep: boolean) {
    this.on((s) => {
      "worklet";
      rests(s, asleep);
    });
  }

  /** Draws once more what is there. */
  again() {
    this.on((s) => {
      "worklet";
      if (s.plan) wake(s, 0.05);
    });
  }

  /** The place of a circle, for the views that draw it. */
  spot(path: string): SharedValue<Spot> {
    let at = this.spots.get(path);
    if (!at) this.spots.set(path, (at = makeMutable<Spot>({ x: 0, y: 0, s: 0, o: 0, f: 1 })));
    return at;
  }

  show(scene: Act, laid: Laid, frame: { w: number; h: number; top: number }, theme: Theme) {
    this.scene = scene;
    this.laid = laid;
    this.size = { w: frame.w, h: frame.h };
    const { look, c } = theme, world = dressed(look);
    const here = new Set(scene.twigs.map((t) => t.path));
    for (const path of this.spots.keys()) if (!here.has(path)) this.spots.delete(path);
    let late = 0;
    const casts: Cast[] = [];
    for (const t of scene.twigs) {
      const at = laid.places.get(t.path);
      if (!at) continue;
      const tone = t.tone === undefined || !c.tones.length ? c.ndInk : c.tones[t.tone % c.tones.length].bg;
      casts.push({ path: t.path, parent: t.parent, role: t.role, arm: t.arm, kid: !!t.kid, goes: !!t.goes, takes: !!t.takes, star: !t.star || t.role !== "hub" ? 0 : scene.mirror ? 1 : -1, x: at.x, y: at.y, r: at.r, up: at.up, w: at.w, h: at.h, crossed: at.crossed, fill: fillOf(t, look, tone, theme), tone, seed: t.tone ?? 0, late: t.role === "leaf" ? late++ : 0, at: this.spot(t.path) });
    }
    const open = scene.twigs.find((t) => t.role === "hub");
    const plan: Plan = {
      casts,
      base: laid.base,
      reach: laid.reach,
      w: frame.w,
      h: frame.h,
      top: frame.top,
      key: `${open?.path}|${scene.panel}|${scene.low}|${frame.w}x${frame.h}|${casts.filter((x) => x.role === "leaf").length}`,
      loading: scene.loading,
      calm: calm(),
      moves: world && !isStill() && scene.panel !== "page",
      look,
      ink: c.ndInk,
      soft: c.ndSoft,
      bg: c.bg,
      text: c.text,
    };
    this.on((s) => {
      "worklet";
      play(s, plan);
    });
    // The window that is open on the circle: a line goes down to it.
    const { panel, low } = scene;
    // The one that was open before has no window any more (a link opens the project first, then the task in it).
    if (this.windowed && this.windowed !== open?.path) this.pull(this.windowed, null);
    this.windowed = open?.path ?? "";
    if (open) this.pull(open.path, panel && !low && frame.w < SHEET_W ? { l: 0, r: frame.w, t: laid.window + 24, b: frame.h } : null);
  }

  /** Under the keyboard or a screen reader a circle grows. */
  grow(path: string, on: boolean) {
    this.on((s) => {
      "worklet";
      grow(s, path, on);
    });
  }

  /** Where a circle stands on the map's box once it is at rest, as the camera sees it now. */
  rectOf(path: string, eye: View | null = null, words = false): Rect | null {
    const { laid, scene, size } = this;
    return laid && scene && this.rectIn(laid, scene, size, path, eye, words);
  }
  /** The same for a map that is not on its way yet. */
  rectIn(laid: Laid, scene: Act, size: { w: number; h: number }, path: string, eye: View | null = null, words = false): Rect | null {
    let x = 0, y = 0;
    for (let at = scene.twigs.find((t) => t.path === path); at; ) {
      const p = laid.places.get(at.path);
      if (!p) return null;
      x += p.x;
      y += p.y;
      const { parent } = at;
      at = parent === null ? undefined : scene.twigs.find((t) => t.path === parent);
    }
    const to = eye ?? laid.base, own = laid.places.get(path)!, r = own.r * to.z;
    const cx = (x - to.x) * to.z + size.w / 2, cy = (y - to.y) * to.z + size.h / 2;
    // With its name: over it or under it, and beside one of the way back.
    const text = words && own.lines && scene.twigs.some((t) => t.path === path && t.role === "leaf"), wide = text ? Math.max(r, (own.w / 2) * to.z) : r, high = text ? (own.h + 6) * to.z : 0;
    return { l: cx - wide, r: cx + wide, t: cy - r - (own.up ? high : 0), b: cy + r + (own.up ? 0 : high) };
  }

  /** The window, form or card that belongs to a circle: an arm goes from it to there. A place, or something that knows its own. */
  tie(path: string, to: Element | Rect | null) {
    if (!to || "l" in to) return this.pull(path, to);
    const at = (to as Partial<Element>).getBoundingClientRect?.();
    this.pull(path, at?.width ? { l: at.left, r: at.right, t: at.top, b: at.bottom } : null);
  }
  private pull(path: string, to: Rect | null) {
    this.on((s) => {
      "worklet";
      if (to) s.ties[path] = to;
      else if (s.ties[path]) delete s.ties[path];
      else return;
      wake(s, 0.2);
    });
  }

  /** The strip that a form beside a circle stands in: none on a phone, where it is in the middle. */
  room(): { left: number; right: number } | null {
    return null;
  }
  /** Only in free space there are stops to go to. */
  go(_path: string) {}

  /** Back to where the map belongs. */
  centre() {
    this.on((s) => {
      "worklet";
      centre(s);
    });
  }
  /** Nearer or further, from the middle of the screen. */
  zoom(by: number) {
    this.on((s) => {
      "worklet";
      zoom(s, by);
    });
  }
  /** What was let go on another one comes back to its place. */
  back(path: string) {
    this.on((s) => {
      "worklet";
      back(s, path);
    });
  }

  private on(run: (stage: Stage) => void) {
    const { stage } = this;
    scheduleOnUI(() => {
      "worklet";
      if (stage.value) run(stage.value);
    });
  }
}

/** The plain circle under a drawn one: none where the drawn one can be seen through, or has an edge of its own. */
function fillOf(t: Twig, look: Look, tone: string, { c }: Theme): string | null {
  const big = t.role === "hub";
  if (look === "cyberpunk" && !big && t.role !== "past") return null;
  if (!big && (t.look === "add" || t.look === "todo")) return null;
  // The flag stands there.
  if (look === "iraq" && t.parent === null) return big ? null : c.accent;
  if (!big && t.look === "done") return c.ndSoft;
  return t.tone === undefined || !c.tones.length ? c.accent : tone;
}
