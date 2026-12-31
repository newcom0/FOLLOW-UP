"use client";

import { Check, Plus, Star } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { arCountWords } from "@/shared/lib/format";
import { useFmt } from "@/shared/lib/i18n";
import { useMedia } from "@/shared/lib/use-media";
import { cn } from "@/shared/lib/utils";
import { PresenceMark } from "../presence-mark";
import { Details } from "./details";
import { MapEngine, TONES, type Role, type Twig } from "./engine";
import { MAP_WIDE } from "./layout";

/** One node: a page, a project, a track, a task, a person… */
export interface MapNode {
  /** Unlike the others beside it. */
  key: string;
  label: string;
  /** Its address: a press opens it there, on this same map. */
  href?: string;
  /** Or what a press does here (tick a step, open a form). */
  press?: () => void;
  /** A short line under the name. */
  note?: string;
  /** How much it matters beside the others (0–1): the bigger, the more. */
  weight?: number;
  /** What its circle holds: an icon, a number, or (`photo`) a person's round picture. */
  face?: React.ReactNode;
  photo?: boolean;
  /** Who answers for it, one person or two: their small round pictures on its edge. */
  leads?: React.ReactNode[];
  /** Its own of a theme's six colours (0–5); else they are given in turn. */
  tone?: number;
  /** Whose circle it is: whether they are online stands on its edge. */
  person?: number;
  /** A ring inside its edge, filled this far (0–1). */
  ring?: number;
  /** Something in it is late or stopped: a red point on its edge. */
  alert?: boolean;
  badge?: number;
  /** Its details, beside it with the mouse on it (details.tsx): what is behind it, in a sentence; */
  about?: string;
  /** a few facts; */
  more?: { label: string; value: string; bad?: boolean }[];
  /** and the last things about it, the newest first. */
  lines?: { text: string; note?: string }[];
  /** add: a dashed circle that makes something new. done: finished, grey. todo: a box to tick, still empty. */
  look?: "add" | "done" | "todo";
  /** A box to tick: is it ticked? */
  checked?: boolean;
  /** Always in sight, however many others there are (the "+" nodes, a project's own things). */
  keep?: boolean;
  /** Extra words for screen readers. */
  hint?: string;
  /** At home, where there is room: a main circle of its own beside the ring, with these round it. Else one like the others. */
  second?: MapNode[];
  /** That circle stands at the left of the ring, not at the right. */
  left?: boolean;
  /** Small circles beside it while it stands round the open one: who works on a project. A press opens one like any other. */
  kids?: MapNode[];
  /** The person may make it a priority of theirs: a star on its edge, which comes with the mouse and stays while it is on. */
  mark?: { on: boolean; /** Whose it is, for the right-click menu. */ project: number; label: string; tip: string; press: () => void };
  /** Let go on the one of these with `takes` (its "Completed" circle), it asks to go there; `back` when it may not. */
  finish?: (back: () => void, /** The key of the one it was let go on. */ on: string) => void;
  takes?: boolean;
  /** Takes them too, beside the "Completed" one: a folder. Not in space, where only one can be in front. */
  holds?: boolean;
}

/** An open node and what it holds. */
export interface MapLevel {
  node: MapNode;
  nodes: MapNode[];
  /** Most of them show a few small circles or none, so more of them fit: who is online, each with their projects. */
  loose?: boolean;
  state: "loading" | "ready" | "error";
  /** What to say when it holds nothing. */
  empty?: string;
  retry?: () => void;
  /** Its open node pressed again (its window comes back); without it the press goes one node back. */
  again?: () => void;
}

/** How many nodes stand round one hub at a time, with the ones always there; the rest are behind "more". */
const FULL = { wide: 13, small: 7 };
/** Fewer when they show small circles beside them; and how many of those one shows, the rest behind "+3". */
const FULL_KIN = 6, FULL_LOOSE = 8;
const KIN = { most: 7, least: 4, rows: 20, small: 4 };
const NODES = { one: "دائرة واحدة", two: "دائرتان", few: "دوائر", many: "دائرة" };
/** A window stands beside its node: on a computer, and on a phone that lies on its side (engine.ts, sheet()). */
const BESIDE = `${MAP_WIDE}, (max-height: 543px)`;
/** Room for the other main circles beside the ring of the home. */
const TWO = "(min-width: 1180px) and (min-height: 480px)";

/** The nodes of a level that are in sight: a page of them, "more" for the next page, and the ones always there. */
function inSight(level: MapLevel, openKey: string | undefined, page: number, most: number, open: MapNode | undefined): { nodes: MapNode[]; from: number; to: number; all: number; page: number; pages: number } {
  const all = level.nodes.filter((n) => !n.keep);
  const kept = level.nodes.filter((n) => n.keep);
  const full = Math.max(3, most - Math.max(1, kept.length));
  // One more than a page is shown too: "more" would take its place.
  const cut = all.length > full + 1;
  const pages = cut ? Math.ceil(all.length / full) : 1;
  const at = openKey ? all.findIndex((n) => n.key === openKey) : -1;
  const p = at >= 0 && cut ? Math.floor(at / full) : Math.min(page, pages - 1);
  const nodes = cut ? all.slice(p * full, p * full + full) : all;
  // Opened from its address before the list is here, or not one of the list: it still stands on its arm.
  const lost = open && at < 0 && !kept.some((n) => n.key === openKey);
  return { nodes: [...nodes, ...(lost ? [open] : []), ...kept], from: p * full + 1, to: p * full + nodes.length, all: all.length, page: p, pages };
}

/** As many small circles as there is height for: the more nodes show some, the fewer each. */
function kinOf(nodes: MapNode[], wide: boolean) {
  const rows = (most: number) => nodes.reduce((sum, n) => sum + Math.max(KIN.least, Math.min(most, n.kids?.length ?? 0)), 0);
  let most = wide ? KIN.most : KIN.small;
  while (wide && most > KIN.least && rows(most) > KIN.rows) most--;
  return most;
}

/**
 * The map (the Nodes design; Yasser, 23 December 2026: "no pages or dashboard in this design… if I press the projects
 * node it should create a line to new nodes, the projects… all nodes here, when I press one it creates the nodes
 * connected to it"). `levels` is the open path: the first is the person, each next one a node of the one before it. The
 * last is the big circle in the middle with what it holds round it; the ones behind it stay on the same map, small, with
 * their other nodes as dots. A press goes on from there, and pressing an earlier one goes back. Every node is a real
 * link or button in nested lists, so the keyboard and screen readers follow the same tree. engine.ts moves it all.
 */
export function NodeMap({
  levels,
  panel,
  low = false,
  form = false,
  label,
  onOpen,
  onAgain,
  onEngine,
  children,
}: {
  levels: MapLevel[];
  /** The window open on the last level (its element carries data-map-window). */
  panel: "side" | "page" | null;
  /** That window is let down to its title (a phone). */
  low?: boolean;
  /** A form is open beside one of the nodes: the map makes room for it. */
  form?: boolean;
  /** The map's name for screen readers. */
  label: string;
  /** A node with an address was pressed. */
  onOpen: (href: string) => void;
  /** The open node was pressed again. */
  onAgain: () => void;
  onEngine?: (engine: MapEngine | null) => void;
  /** The windows: they stand on the screen, not on the map. */
  children?: React.ReactNode;
}) {
  const { tr, lang } = useFmt();
  const box = useRef<HTMLDivElement>(null);
  const world = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const els = useRef(new Map<string, HTMLLIElement>());
  const engine = useRef<MapEngine | null>(null);
  const [away, setAway] = useState(false);
  // In the galaxy the circles are planets on a journey: the path of the one we stand before.
  const [stop, setStop] = useState<string | null>(null);
  const free = stop !== null;
  const [pages, setPages] = useState<Record<string, number>>({});
  const wide = useMedia(MAP_WIDE);
  const beside = useMedia(BESIDE);
  const two = useMedia(TWO);

  // The open path, and what is in sight at each of its nodes.
  const steps = useMemo(() => {
    return levels.map((level, i) => {
      const next = levels[i + 1]?.node;
      const here = levels.slice(0, i + 1).map((l) => l.node.key).join("/");
      const kin = i > 0 && level.nodes.some((n) => n.kids?.length);
      const full = kin ? (!level.loose ? FULL_KIN : wide ? FULL_LOOSE : FULL.small) : wide ? FULL.wide : FULL.small;
      // At home all of them are in sight, and an open one that is not in the person's menu (their alerts, a link) too.
      const seen = i === 0 ? { nodes: !next || level.nodes.some((n) => n.key === next.key) ? level.nodes : [...level.nodes, next], from: 1, to: level.nodes.length, all: level.nodes.length, page: 0, pages: 1 } : inSight(level, next?.key, pages[here] ?? 0, full, next);
      const turn = (key: string, name: string, by: number, face: string): MapNode => ({ key, label: name, note: tr(`تراها ${seen.from}–${seen.to} من ${seen.all}`, `Showing ${seen.from}–${seen.to} of ${seen.all}`), weight: 0.3, look: "add", face: <span aria-hidden="true">{face}</span>, press: () => setPages((p) => ({ ...p, [here]: seen.page + by })) });
      const more: MapNode[] = next ? [] : [...(seen.page > 0 ? [turn("~before", tr("السابق", "Previous"), -1, "‹")] : []), ...(seen.page < seen.pages - 1 ? [turn("~more", tr("المزيد", "More"), 1, "…")] : [])];
      // Behind the open node only what is there: nothing to make.
      const nodes = next ? seen.nodes.filter((n) => n.look !== "add" || n.key === next.key) : seen.nodes;
      const most = kin && !next ? kinOf(nodes, wide) : 0;
      const few = (n: MapNode): MapNode => {
        if (!n.kids?.length) return n;
        const rest = n.kids.length - most + 1;
        return { ...n, kids: !most ? undefined : n.kids.length <= most ? n.kids : [...n.kids.slice(0, most - 1), { key: "~rest", label: tr("البقية", "The rest"), href: n.href, look: "done", face: `+${rest}` }] };
      };
      return { path: here, level, nodes: [...nodes.map(few), ...more] };
    });
  }, [levels, pages, wide, tr]);
  const last = steps.length - 1;

  const twigs = useMemo(() => {
    const all: Twig[] = [];
    steps.forEach((s, i) => {
      const parent = i ? steps[i - 1].path : null;
      const role: Role = i === last ? "hub" : "past";
      // The open node keeps its place among the others beside it, and its colour.
      const at = all.findIndex((t) => t.path === s.path);
      const own: Twig = { path: s.path, parent, role, weight: s.level.node.weight ?? 0.5, arm: "ink", done: s.level.node.look === "done", tone: at >= 0 ? all[at].tone : i ? (s.level.node.tone ?? 0) % TONES : undefined, second: !!s.level.node.second, left: s.level.node.left };
      if (at >= 0) all[at] = own;
      else all.push(own);
      s.nodes.forEach((n, k) => all.push({ tone: (n.tone ?? k) % TONES, path: `${s.path}/${n.key}`, parent: s.path, role: i === last ? "leaf" : "dot", weight: n.weight ?? 0.5, arm: n.look === "add" ? "dash" : n.look === "done" ? "soft" : "ink", done: n.look === "done", second: !!n.second, left: n.left, ...(n.mark?.on && { top: true }), ...(i === last && { goes: !!n.finish, takes: n.takes || n.holds, holds: n.holds }) }));
      if (i && i === last) for (const n of s.nodes) n.kids?.forEach((x, k) => all.push({ tone: k % TONES, path: `${s.path}/${n.key}/${x.key}`, parent: `${s.path}/${n.key}`, role: "leaf", weight: 0.2, arm: x.look === "done" ? "soft" : "ink", done: x.look === "done", kid: true }));
      // Alone at home: the other main circles have their own round them already.
      if (!last && two) for (const n of s.nodes) n.second?.forEach((x, k) => all.push({ tone: k % TONES, path: `${s.path}/${n.key}/${x.key}`, parent: `${s.path}/${n.key}`, role: "leaf", weight: x.weight ?? 0.5, arm: x.look === "add" ? "dash" : x.look === "done" ? "soft" : "ink", done: x.look === "done" }));
    });
    // A page's window hides what its node holds.
    return panel === "page" ? all.filter((t) => t.role !== "leaf") : all;
  }, [steps, last, panel, two]);

  // What a circle that was let go on another asks: the newest list, for an engine that is made once.
  const nodesAt = useRef(new Map<string, MapNode>());
  useLayoutEffect(() => {
    nodesAt.current = new Map(steps.flatMap((s) => [[s.path, s.level.node] as const, ...s.nodes.flatMap((n) => [[`${s.path}/${n.key}`, n] as const, ...[...(n.kids ?? []), ...(n.second ?? [])].map((x) => [`${s.path}/${n.key}/${x.key}`, x] as const)])]));
  }, [steps]);

  // The circle under the mouse, or under the keyboard: its details stand beside it.
  const tipId = useId();
  const [tip, setTip] = useState<string | null>(null);
  const wait = useRef(0);
  const point = useCallback((path: string | null, at = 180) => {
    window.clearTimeout(wait.current);
    wait.current = window.setTimeout(() => setTip(path), at);
  }, []);
  useEffect(() => () => window.clearTimeout(wait.current), []);
  // Another node was opened, or the map is moved: they belong to what was there.
  const [shown, setShown] = useState(steps);
  if (shown !== steps) {
    setShown(steps);
    if (tip && steps[last]?.path !== shown[shown.length - 1]?.path) setTip(null);
  }

  useLayoutEffect(() => {
    if (!box.current || !world.current || !canvas.current) return;
    const made = new MapEngine(box.current, world.current, canvas.current, (p) => els.current.get(p), setAway, (path, back, on) => (nodesAt.current.get(path)?.finish ?? ((no: () => void) => no()))(back, on.slice(on.lastIndexOf("/") + 1)), setStop);
    engine.current = made;
    onEngine?.(made);
    return () => {
      made.destroy();
      engine.current = null;
      onEngine?.(null);
    };
  }, [onEngine]);
  const loading = levels[last]?.state === "loading";
  const plain = steps[last]?.nodes.every((n) => n.face === undefined) ?? false;
  const loose = !!steps[last]?.level.loose;
  // With the next picture and not at once: when several answers of the server come together, the places are found once,
  // and it is not one long step with React's own work.
  useLayoutEffect(() => {
    const id = requestAnimationFrame(() => engine.current?.show({ twigs, panel, low, form, loading, mirror: lang === "ar", plain, loose }));
    return () => cancelAnimationFrame(id);
  }, [twigs, panel, low, form, loading, lang, plain, loose]);

  // The arrow keys go to the nearest node on that side.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const onKey = (e: KeyboardEvent) => {
      const way = ({ ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] } as Record<string, [number, number]>)[e.key];
      const from = way && e.target instanceof Element ? e.target.closest<HTMLElement>(".nd-circle")?.closest<HTMLElement>("[data-path]")?.dataset.path : undefined;
      if (!from) return;
      const to = engine.current?.towards(from, ...way);
      const next = to && els.current.get(to)?.querySelector<HTMLElement>(":scope > .nd-circle");
      if (!next) return;
      e.preventDefault();
      next.focus();
    };
    el.addEventListener("keydown", onKey);
    return () => el.removeEventListener("keydown", onKey);
  }, []);

  // The small ones that go round another circle, not round the open one.
  const kids = useMemo(() => new Set(twigs.filter((t) => t.role === "leaf" && t.parent !== steps[last]?.path).map((t) => t.path)), [twigs, steps, last]);
  const grow = (path: string, on: boolean) => {
    engine.current?.grow(path, on);
    // There what it is about stands beside it already.
    if (free && !kids.has(path)) return;
    if (!on) point(null, 90);
    else if (tip !== path) point(path, tip ? 60 : 180);
  };
  const tipNode = useMemo(() => {
    if (!tip) return undefined;
    for (const s of steps) {
      if (s.path === tip) return s.level.node;
      for (const n of s.nodes) {
        const own: string = `${s.path}/${n.key}`;
        if (own === tip) return n;
        const inner = [...(n.kids ?? []), ...(n.second ?? [])].find((x) => `${own}/${x.key}` === tip);
        if (inner) return inner;
      }
    }
    return undefined;
  }, [tip, steps]);
  const small = tip ? twigs.find((t) => t.path === tip) : undefined;

  const tones = useMemo(() => new Map(twigs.map((t) => [t.path, t.tone])), [twigs]);

  const twig = (path: string, node: MapNode, role: Role, depth: number, inner?: React.ReactNode, second = false) => (
    <li
      key={node.key}
      data-path={path}
      data-role={second ? "second" : role}
      data-tone={tones.get(path)}
      ref={(el) => {
        if (el) els.current.set(path, el);
        else els.current.delete(path);
      }}
      data-takes={node.takes || undefined}
      data-holds={node.holds || undefined}
      data-marked={(node.mark?.on && role !== "dot") || undefined}
      data-project={node.mark?.project}
      className="nd-node"
      aria-hidden={role === "dot" || undefined}
    >
      <Circle
        node={node}
        role={role}
        second={second}
        root={depth === 0}
        // Only the open node, what it holds and the way back are stops of the Tab key.
        reach={role === "hub" || role === "leaf" || (role === "past" && depth === last - 1)}
        free={free && !kids.has(path)}
        onReach={() => engine.current?.go(path)}
        onGrow={(on) => grow(path, on)}
        said={tip === path ? tipId : undefined}
        onPress={() => {
          if (role === "hub") return onAgain();
          if (node.press) return node.press();
          if (node.href) onOpen(node.href);
        }}
      />
      {node.mark && (role === "hub" || role === "leaf") && <MarkStar mark={node.mark} onGrow={(on) => grow(path, on)} />}
      {inner}
    </li>
  );

  /** A node with others round it while it stands round the open one itself: the second main circle, or who works on a project. */
  const withOwn = (at: string, node: MapNode, own: MapNode[], depth: number, second = false) =>
    twig(`${at}/${node.key}`, node, "leaf", depth, <ul aria-label={node.label}>{own.map((n) => twig(`${at}/${node.key}/${n.key}`, n, "leaf", depth + 1))}</ul>, second);

  const branch = (i: number): React.ReactNode => {
    const s = steps[i];
    const { level } = s;
    const next = steps[i + 1];
    const role: Role = i === last ? "hub" : "past";
    // A window from the bottom of a phone covers them: they can't be reached until it is let down.
    const covered = role === "hub" && !!panel && !low && !beside;
    const empty = role === "hub" && !panel && level.state === "ready" && level.empty && !s.nodes.some((n) => !n.keep);
    return twig(
      s.path,
      level.node,
      role,
      i,
      <>
        {role === "hub" && level.state === "loading" && !panel && <div className="nd-say nd-wait">{tr("يُحمَّل…", "Loading…")}</div>}
        {(empty || (role === "hub" && level.state === "error")) && (
          <div className="nd-say" role={level.state === "error" ? "alert" : undefined}>
            {level.state === "error" ? tr("تعذّر التحميل.", "It could not be loaded.") : level.empty}
            {level.state === "error" && level.retry && (
              <button type="button" onClick={level.retry}>
                {tr("أعد المحاولة", "Try again")}
              </button>
            )}
          </div>
        )}
        {s.nodes.length > 0 && !(role === "hub" && panel === "page") && (
          <ul aria-label={level.node.label} inert={covered}>{s.nodes.map((n) => (next && n.key === next.level.node.key ? branch(i + 1) : !last && two && n.second ? withOwn(s.path, n, n.second, 1, true) : i === last && i && n.kids?.length ? withOwn(s.path, n, n.kids, i + 1) : twig(`${s.path}/${n.key}`, n, role === "hub" ? "leaf" : "dot", i + 1)))}</ul>
        )}
      </>,
    );
  };

  // What a press brought, said once by screen readers (the circles only appear).
  const now = steps[last];
  const many = now?.level.nodes.filter((n) => n.look !== "add").length ?? 0;
  const told = !now ? "" : now.level.state === "loading" ? tr("يُحمَّل…", "Loading…") : now.level.state === "error" ? "" : many ? tr(`${now.level.node.label}: ${arCountWords(many, NODES)}`, `${now.level.node.label}: ${many} ${many === 1 ? "circle" : "circles"}`) : (now.level.empty ?? now.level.node.label);

  // In the galaxy: every planet by its name, at the foot of the map.
  const way = free && panel !== "page" ? twigs.filter((t) => t.role === "hub" || (t.role === "leaf" && !t.kid && t.parent === steps[last].path)).map((t) => {
        const node = t.role === "hub" ? steps[last].level.node : steps[last].nodes.find((n) => `${steps[last].path}/${n.key}` === t.path);
        return { path: t.path, name: node?.label ?? "", marked: !!node?.mark?.on };
      }) : [];

  return (
    <div ref={box} className="nd-map" data-panel={panel ?? undefined} data-way={way.length > 1 || undefined} onPointerDown={() => point(null, 0)} onWheel={() => point(null, 0)}>
      <p role="status" className="sr-only">
        {told}
      </p>
      <canvas ref={canvas} aria-hidden="true" className="nd-arms" />
      <nav aria-label={label}>
        <div ref={world} className="nd-world">
          <ul>{steps.length > 0 && branch(0)}</ul>
        </div>
      </nav>
      {way.length > 1 && <Way stops={way} at={stop ?? ""} onGo={(path) => engine.current?.go(path)} />}
      {away && (
        <button type="button" onClick={() => engine.current?.centre()} className="nd-centre">
          {tr("أعدها إلى الوسط", "Back to the middle")}
        </button>
      )}
      {tip && tipNode && <Details key={tip} id={tipId} node={tipNode} path={tip} box={box} engine={engine} tied={!small?.kid && small?.role !== "dot"} />}
      {children}
    </div>
  );
}

/** The way through space at the foot of the galaxy: every planet by its name, a light that goes along with the camera, and how far we are. */
function Way({ stops, at, onGo }: { stops: { path: string; name: string; marked: boolean }[]; at: string; onGo: (path: string) => void }) {
  const now = stops.findIndex((s) => s.path === at);
  // Only for the mouse and the finger: the planets themselves are the links that the keyboard and screen readers follow.
  return (
    <div className="nd-way" aria-hidden="true">
      <span className="nd-way-now num">
        <b>{now + 1}</b> / {stops.length}
      </span>
      <div className="nd-way-row">
        {stops.map((s) => (
          <button key={s.path} type="button" tabIndex={-1} data-here={s.path === at || undefined} data-marked={s.marked || undefined} onClick={() => onGo(s.path)}>
            <span dir="auto">{s.name}</span>
          </button>
        ))}
        <i className="nd-way-light" />
      </div>
    </div>
  );
}

/** The star on a circle's edge. It stands beside the circle's link and not in it: pressing it never opens the circle. */
function MarkStar({ mark, onGrow }: { mark: NonNullable<MapNode["mark"]>; onGrow: (on: boolean) => void }) {
  return (
    <button
      type="button"
      className="nd-star"
      aria-pressed={mark.on}
      aria-label={mark.label}
      title={mark.tip}
      onClick={mark.press}
      // On its way from the circle to the star the mouse has not left it.
      onPointerMove={(e) => e.pointerType === "mouse" && onGrow(true)}
      onPointerLeave={() => onGrow(false)}
    >
      <Star aria-hidden="true" />
    </button>
  );
}

/** What the planet we stand before is, in large words beside it: its name, a line about it, and a few facts. */
function Tale({ node, root }: { node: MapNode; root: boolean }) {
  const { note, about, more = [], face, photo } = node;
  return (
    <span className="nd-tale" data-photo={photo || undefined} data-long={node.label.length > 46 ? "very" : node.label.length > 20 ? "" : undefined}>
      {!root && face !== undefined && face !== false && (
        <span aria-hidden="true" className="nd-tale-face num">
          {face}
        </span>
      )}
      {root && <span className="nd-tale-note">{note}</span>}
      <span dir="auto" className="nd-tale-name">
        {node.label}
      </span>
      {!root && note && (
        <span dir="auto" className="nd-tale-note">
          {note}
        </span>
      )}
      {!root && about && about !== note && (
        <span dir="auto" className="nd-tale-about">
          {about}
        </span>
      )}
      {!root && more.length > 0 && (
        <span className="nd-tale-facts">
          {more.slice(0, 4).map((m) => (
            <span key={m.label} data-bad={m.bad || undefined}>
              <span>{m.label}</span> <b dir="auto">{m.value}</b>
            </span>
          ))}
        </span>
      )}
    </span>
  );
}

function Circle({ node, role, second, root, free, reach, said, onGrow, onReach, onPress }: { node: MapNode; role: Role; second: boolean; root: boolean; /** A planet of the galaxy: its words stand beside it. */ free: boolean; /** The keyboard came to it. */ onReach: () => void; reach: boolean; /** The id of its details, while they show. */ said?: string; onGrow: (on: boolean) => void; onPress: () => void }) {
  const open = role === "hub";
  const big = open || second;
  const face = node.look === "add" && node.face === undefined ? <Plus /> : (node.look === "todo" || node.look === "done") && node.checked !== undefined ? node.checked && <Check /> : node.face;
  const faced = face !== undefined && face !== false;
  const inside = (
    <>
      <span className="nd-disc" data-photo={(node.photo && !big) || undefined} data-look={big ? undefined : node.look} data-faced={(!free && !big && faced) || undefined} data-root={(!free && big && root) || undefined}>
        {node.ring !== undefined && (
          <svg aria-hidden="true" viewBox="0 0 100 100" className="nd-ring">
            <circle cx="50" cy="50" r="46" />
            {node.ring > 0 && <circle cx="50" cy="50" r="46" pathLength={100} strokeDasharray={`${Math.min(100, Math.round(node.ring * 100))} 100`} className="is-done" />}
          </svg>
        )}
        {free ? null : big ? (
          <span className={cn("nd-hub", root && "is-root")} data-faced={(!root && faced) || undefined}>
            {root ? <span className="nd-hub-hello">{node.note}</span> : faced && <span aria-hidden="true" className="nd-face num">{face}</span>}
            <span dir="auto" className="nd-hub-name">
              {node.label}
            </span>
          </span>
        ) : (
          faced && (
            <span aria-hidden="true" className="nd-face num">
              {face}
            </span>
          )
        )}
        {node.alert && role !== "dot" && <i aria-hidden="true" className="nd-alert" />}
        {role !== "dot" &&
          node.leads?.map((face, i, all) => (
            <span key={i} aria-hidden="true" className="nd-lead" data-of={all.length > 1 ? `${i + 1}/2` : undefined}>
              {face}
            </span>
          ))}
        {node.person !== undefined && !big && role !== "dot" && <PresenceMark id={node.person} className="nd-presence" />}
      </span>
      {free && (role === "hub" || role === "leaf") && <Tale node={{ ...node, face }} root={root} />}
      {(!big || free) && (
        <span className="nd-words">
          <span dir="auto" className="nd-name">
            {node.label}
          </span>
          {node.note && role === "leaf" && (
            <span dir="auto" className="nd-note">
              {node.note}
            </span>
          )}
        </span>
      )}
      {!!node.badge && role !== "dot" && <span aria-hidden={!!node.hint || undefined} className="nd-badge num">{node.badge > 99 ? "99+" : node.badge}</span>}
      {node.hint && <span className="sr-only">{node.hint}</span>}
    </>
  );
  const shared = {
    className: "nd-circle",
    "data-node": node.key,
    draggable: false,
    "aria-describedby": said,
    tabIndex: reach ? undefined : -1,
    // A real move of the mouse: a circle that arrives under a mouse at rest does not grow over the others.
    onPointerMove: (e: React.PointerEvent) => e.pointerType === "mouse" && (e.movementX || e.movementY) && onGrow(true),
    onPointerLeave: () => onGrow(false),
    onFocus: (e: React.FocusEvent) => {
      if (!e.currentTarget.matches(":focus-visible")) return;
      onReach();
      onGrow(true);
    },
    onBlur: () => onGrow(false),
  };
  // An open node with an address stays the same link it was, so the keyboard's place is not lost.
  if (node.href)
    return (
      <Link
        {...shared}
        href={node.href}
        prefetch={false}
        aria-current={open ? "page" : undefined}
        aria-expanded={big || role === "past"}
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
          e.preventDefault();
          onPress();
        }}
      >
        {inside}
      </Link>
    );
  return (
    <button {...shared} type="button" role={node.checked !== undefined ? "checkbox" : undefined} aria-checked={node.checked} aria-disabled={!node.press && !big ? true : undefined} onClick={onPress}>
      {inside}
    </button>
  );
}
