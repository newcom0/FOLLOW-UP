// Moves the mark of the menu from the page that was open to the one that was pressed: a copy of the mark (.nb-run in
// ./side-menu.tsx) travels over the menu while the real one waits, and what the theme does round it is drawn on a canvas.
// The copy moves without the page's own work (compositor), so a heavy page that opens at the same moment does not stop it.
import { paintFor, TAIL, type Shot } from "./menu-fx";
import { CLOSED, momentOf, OPENS, wayTime, type WayKey } from "./menu-way";

const STEPS = 40;
let stop: (() => void) | undefined;

const middle = (r: DOMRect) => r.top + r.height / 2;

/** `from` and `to`: the keys of two pages of this menu. */
export function runMenu(nav: HTMLElement, from: string, to: string, way: WayKey) {
  const link = (key: string) => nav.querySelector<HTMLElement>(`[data-page="${key}"] .nb-link`);
  const old = link(from), now = link(to), run = nav.querySelector<HTMLElement>(".nb-run"), sheet = document.querySelector<HTMLElement>(".nb-sheet");
  if (!old || !now || !run || !nav.offsetParent || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const box = nav.getBoundingClientRect(), top = box.top - nav.scrollTop;
  // Pressed again while it was still on its way: it goes on from there.
  const running = nav.dataset.running !== undefined ? new DOMMatrix(getComputedStyle(run).transform).m42 : undefined;
  stop?.();
  const node = (l: HTMLElement) => l.querySelector<HTMLElement>(".nb-node")!.getBoundingClientRect();
  const a = node(old), b = node(now), y0 = running ?? middle(a) - top, y1 = middle(b) - top;
  const rtl = getComputedStyle(nav).direction === "rtl";
  const r = b.height / 2, circle = link(to)!.querySelector(".page-node")!.getBoundingClientRect();
  const x = circle.left + circle.width / 2 - box.left;
  // Where the page comes out of the menu, for the page's own entrance (app/page-in.css).
  sheet?.style.setProperty("--joint", `${Math.round(y1 + top - sheet.offsetTop)}px`);

  const ms = wayTime(way, y1 - y0);
  // The old name's width is not known any more (it is a plain line of the menu again), but its words are.
  const words = old.querySelector(".nb-text")?.getBoundingClientRect().width ?? 0;
  const wide1 = b.width, wide0 = running !== undefined ? r * 2 : nav.closest(".is-small") ? r * 2 : words + 68;
  const pill = run.querySelector<HTMLElement>(".nb-run-pill")!, arm = run.querySelector<HTMLElement>(".nb-run-arm")!;
  const full = Math.max(wide0, wide1), round = getComputedStyle(now.querySelector(".nb-node")!).borderTopLeftRadius;
  pill.style.inlineSize = `${full}px`;
  nav.dataset.running = way;

  const frames = Array.from({ length: STEPS + 1 }, (_, i) => momentOf(way, y0, y1, i / STEPS));
  const time = { duration: ms, fill: "both" as const };
  const stretch = (i: number) => {
    const v = Math.abs((frames[Math.min(STEPS, i + 1)].y - frames[Math.max(0, i - 1)].y) / ((2 * ms) / STEPS));
    return way === "cyberpunk" ? 0 : Math.min(0.32, v * 0.16) * (1 - frames[i].open);
  };
  const cut = (m: (typeof frames)[number]) => {
    const off = full - (r * 2 + ((m.next ? wide1 : wide0) - r * 2) * m.open);
    return `inset(0 ${rtl ? 0 : off}px 0 ${rtl ? off : 0}px round ${round})`;
  };
  const moves = [
    run.animate(frames.map((m) => ({ transform: `translateY(${m.y}px)` })), time),
    pill.animate(frames.map((m, i) => ({ clipPath: cut(m), transform: `scale(${1 - stretch(i) * 0.45}, ${1 + stretch(i)})` })), time),
    arm.animate(frames.map((m) => ({ transform: `scaleX(${m.open})` })), time),
  ];
  // In a world every page of the menu has a colour of its own: the mark takes on the new one's on the way.
  const tone = (l: HTMLElement) => getComputedStyle(l.closest("li")!).getPropertyValue("--accent");
  moves.push(run.animate([{ color: running === undefined ? tone(old) : getComputedStyle(run).color }, { color: tone(now), offset: 0.75 }, { color: tone(now) }], time));
  const plain = getComputedStyle(old).color, lit = getComputedStyle(now).color;
  moves.push(now.animate([{ color: plain }, { color: plain, offset: OPENS }, { color: lit, offset: OPENS + (1 - OPENS) * 0.55 }, { color: lit }], time));
  if (running === undefined) moves.push(old.animate([{ color: lit }, { color: lit, offset: CLOSED * 0.35 }, { color: plain, offset: CLOSED }, { color: plain }], time));
  // Every circle on the way feels it pass.
  nav.querySelectorAll<HTMLElement>(".nb-link").forEach((l) => {
    const y = middle(l.getBoundingClientRect()) - top;
    if (l === old || (y - y0) * (y - y1) > 0) return;
    const at = l === now ? 0.8 : frames.findIndex((m) => (m.y - y) * (y1 - y0) >= 0) / STEPS;
    moves.push(l.querySelector(".page-node")!.animate([{ transform: "scale(1)" }, { transform: `scale(${l === now ? 1.2 : 1.12})`, offset: 0.35 }, { transform: "scale(1)" }], { duration: 300, delay: at * ms - 60, easing: "ease-out" }));
  });

  const canvas = nav.querySelector<HTMLCanvasElement>(".nb-run-fx"), g = canvas?.getContext("2d");
  let frame = 0;
  if (canvas && g) {
    const dots = Math.min(1.5, window.devicePixelRatio || 1), high = nav.clientHeight, across = nav.clientWidth, seen = nav.scrollTop;
    canvas.width = across * dots;
    canvas.height = high * dots;
    canvas.style.cssText = `inset-block-start:${seen}px;inline-size:${across}px;block-size:${high}px`;
    const icons = [...nav.querySelectorAll(".page-node")].map((c) => middle(c.getBoundingClientRect()) - top);
    const shot: Shot = { x, icons: { at: icons, r: circle.height / 2 }, from: y0, to: y1, r, side: rtl ? -1 : 1, ms, ink: getComputedStyle(pill).backgroundColor, at: (p) => momentOf(way, y0, y1, Math.min(1, Math.max(0, p))).y };
    const paint = paintFor(way, shot);
    let began = performance.now();
    const draw = () => {
      // The copy's own clock while it moves: when a heavy page opens, the two are held up together and stay together.
      const own = moves[0].currentTime, clock = performance.now();
      if (typeof own === "number" && own < ms) began = clock - own;
      const past = clock - began;
      g.setTransform(dots, 0, 0, dots, 0, -seen * dots);
      g.clearRect(0, seen, across, high);
      if (past >= ms + TAIL[way]) return;
      paint(g, past);
      frame = requestAnimationFrame(draw);
    };
    draw();
  }
  // The real mark is under the copy when the copy goes.
  const done = () => {
    delete nav.dataset.running;
    moves.slice(0, 4).forEach((m) => m.cancel());
  };
  moves[0].onfinish = done;
  stop = () => {
    cancelAnimationFrame(frame);
    moves.forEach((m) => m.cancel());
    canvas?.getContext("2d")?.reset?.();
    delete nav.dataset.running;
    stop = undefined;
  };
}
