// The map in the galaxy theme (the website's node-map.tsx with engine.ts and dress/galaxy.ts there): the open node and what
// it holds are planets along one way through space, one before us at a time. A swipe or a name at the foot flies to the
// next one, a press on a planet dives into it. The same props as NodeMap. It draws space itself, behind the whole screen:
// where it stands, <LookScene> is not needed.
import { Check, Plus } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, AppState, StyleSheet, useWindowDimensions, View, type HostInstance } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { useSharedValue } from "react-native-reanimated";
import { arCountWords } from "@/shared/lib/format";
import { useFmt } from "@/shared/lib/i18n";
import { useStill } from "@/shared/lib/look";
import { pick } from "@/shared/phone/haptics";
import { GlassPane } from "@/shared/scenes/glass";
import type { MapNode, NodeMap } from "@web/shared/ui/nodes/node-map";
import { useEdges } from "../sheet";
import type { MapEngine } from "./engine";
import type { Tale as Place } from "./free";
import { makeVoyager } from "./galaxy/card";
import { Ball, Moon, Planet } from "./galaxy/planet";
import { LOW, roomOf, stepsOf, twigsOf } from "./galaxy/steps";
import { Journey, type Places, type Told } from "./galaxy/trip";
import { WayRow } from "./galaxy/way";
import { Say, Tale } from "./galaxy/words";
import { useMapCovered } from "./map-window";

const NODES = { one: "دائرة واحدة", two: "دائرتان", few: "دوائر", many: "دائرة" };
/** As many points for each point of the layout as the website has on a phone; the card gets fewer when it is slow (glass.tsx). */
const POINTS = 1.5;
/** So many points of a finger's way are still a press. */
const HAND = 7;
/** A finger over so much of the map's height goes from one planet to the next. */
const SWIPE = 0.5;

const faceOf = (n: MapNode) => (n.look === "add" && n.face === undefined ? <Plus /> : (n.look === "todo" || n.look === "done") && n.checked !== undefined ? n.checked && <Check /> : n.face);
const saidOf = (n: MapNode) => [n.label, n.note, n.hint].filter(Boolean).join(", ");
interface Laid {
  tales: Record<string, Place>;
  sizes: Record<string, number>;
}
const calmly = () => window.matchMedia("(prefers-reduced-motion: reduce)");

export function GalaxyMap({ levels, panel, low = false, form = false, label, onOpen, onAgain, onEngine, children, onPace }: Parameters<typeof NodeMap>[0] & { onPace?: Parameters<typeof GlassPane>[0]["onPace"] }) {
  const { tr, lang } = useFmt(), mirror = lang === "ar", still = useStill();
  const screen = useWindowDimensions(), edges = useEdges(), covered = useMapCovered();
  const places = useSharedValue<Places>({}), way = useSharedValue(0);
  const box = useRef<HostInstance>(null);
  const [at, setAt] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const [calm, setCalm] = useState(() => calmly().matches);
  const [pages, setPages] = useState<Record<string, number>>({});
  const [laid, setLaid] = useState<Laid>({ tales: {}, sizes: {} });
  // `was`: the one whose words are going out.
  const [told, setTold] = useState<Told & { was: string | null }>({ at: "", near: null, flies: true, was: null });
  const hand = useRef(false), stood = useRef("");
  const [journey] = useState(
    () =>
      new Journey(
        places,
        way,
        (now) => {
          if (hand.current && stood.current && now.at !== stood.current) pick();
          stood.current = now.at;
          setTold((old) => ({ ...now, was: now.near ? (old.near && old.near !== now.near ? old.near : null) : (old.near ?? old.was) }));
        },
        () => setFailed(true),
      ),
  );

  /* ── What is open ── */
  const wide = screen.width >= 860;
  const turn = useCallback((path: string, page: number) => setPages((p) => ({ ...p, [path]: page })), []);
  const steps = useMemo(() => stepsOf(levels, pages, wide, turn, tr), [levels, pages, wide, turn, tr]);
  const twigs = useMemo(() => twigsOf(steps, panel), [steps, panel]);
  const open = steps[steps.length - 1], last = steps.length - 1;
  const nodes = useMemo(() => new Map<string, MapNode>([...(open?.nodes ?? []).flatMap((n) => [[`${open.path}/${n.key}`, n] as const, ...(last && panel !== "page" ? (n.kids ?? []) : []).map((x) => [`${open.path}/${n.key}/${x.key}`, x] as const)]), ...(open ? [[open.path, open.level.node] as const] : [])]), [open, last, panel]);

  const loading = open?.level.state === "loading";
  // The phone's own bar at the bottom is not a place for words.
  const foot = at ? Math.max(0, edges.bottom - Math.max(0, screen.height - at.y - at.h)) : 0, w = at?.w ?? 0, h = at ? at.h - foot : 0;
  const x = at?.x ?? 0, y = at?.y ?? 0, floor = panel && low ? Math.max(0, (covered || LOW + foot) - foot) : 0;
  useLayoutEffect(() => {
    if (!w || !h || !twigs.length) return;
    journey.show({ twigs, panel, low, form, loading, mirror, plain: false }, roomOf(twigs, { w, h, screen: { w: screen.width, h: screen.height, left: x, top: y }, mirror, panel, low, floor }));
    const next: Laid = { tales: {}, sizes: {} };
    for (const t of twigs) {
      const tale = journey.tale(t.path), rest = journey.rest(t.path);
      if (tale) next.tales[t.path] = tale;
      if (rest) next.sizes[t.path] = rest.r;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the journey says where the words are only when it is laid out
    setLaid(next);
  }, [journey, twigs, panel, low, form, loading, mirror, w, h, x, y, screen.width, screen.height, floor, failed]);
  useLayoutEffect(() => {
    if (failed) journey.plain();
  }, [journey, failed]);

  /* ── Time ── */
  useEffect(() => {
    const quiet = calmly(), told = () => (setCalm(quiet.matches), journey.wake(300));
    quiet.addEventListener("change", told);
    const heard = AppState.addEventListener("change", (s) => journey.play(s === "active"));
    return () => {
      quiet.removeEventListener("change", told);
      heard.remove();
      journey.end();
    };
  }, [journey]);
  useEffect(() => journey.wake(300), [journey, still]);
  const make = useCallback(
    (canvas: HTMLCanvasElement) => {
      const card = makeVoyager(canvas);
      if (!card) return null;
      journey.card = card;
      return {
        fit(a: number, b: number, points: number) {
          card.fit(a, b, points);
          journey.wake(100);
        },
        free() {
          if (journey.card === card) journey.card = null;
          card.free();
        },
      };
    },
    [journey],
  );

  /* ── The hand ── */
  const now = useRef({ mirror, h, onAgain, onOpen, nodes, open });
  useEffect(() => {
    now.current = { mirror, h, onAgain, onOpen, nodes, open };
  });
  const press = useCallback((path: string) => {
    const { nodes, open, onAgain, onOpen } = now.current, node = nodes.get(path);
    if (path === open?.path) return onAgain();
    if (node?.press) return node.press();
    if (node?.href) onOpen(node.href);
  }, []);
  const go = useCallback((path: string) => journey.go(path), [journey]);
  const pan = useMemo(() => {
    let before = [0, 0];
    return Gesture.Pan()
      .runOnJS(true)
      .minDistance(HAND)
      .maxPointers(1)
      .onStart(() => {
        before = [0, 0];
        hand.current = true;
      })
      .onUpdate(({ translationX: a, translationY: b }) => {
        if (journey.stops < 2) return;
        // On along the way: up, or to the side that comes next, whichever the finger does more.
        journey.drag((Math.abs(a) > Math.abs(b) ? (a - before[0]) * (now.current.mirror ? 1 : -1) : before[1] - b) / ((now.current.h || 1) * SWIPE));
        before = [a, b];
      })
      .onFinalize(() => {
        if (!hand.current) return;
        journey.release();
        setTimeout(() => (hand.current = false), 60);
      });
  }, [journey]);

  /* ── What the page asks of its map ── */
  useEffect(() => {
    // Every window comes from the bottom, so there is no strip beside a planet, and nothing to tie to it.
    onEngine?.({ room: () => null, tie: () => {}, go: (path: string) => journey.go(path), centre: () => {}, grow: () => {}, zoom: () => {} } as unknown as MapEngine);
    return () => onEngine?.(null);
  }, [onEngine, journey]);
  const many = open?.level.nodes.filter((n) => n.look !== "add").length ?? 0, name = open?.level.node.label ?? "";
  const news = !open ? "" : loading ? tr("يُحمَّل…", "Loading…") : open.level.state === "error" ? "" : many ? tr(`${name}: ${arCountWords(many, NODES)}`, `${name}: ${many} ${many === 1 ? "circle" : "circles"}`) : (open.level.empty ?? name);
  useEffect(() => {
    if (news) AccessibilityInfo.announceForAccessibility(news);
  }, [news]);

  /* ── What stands on the planets ── */
  // The one before us, the one we go to, and the one whose words are going out. Not all of them: each is a picture to keep.
  const { near, was, at: here } = told;
  const shown = useMemo(() => [...new Set([here, near, was])].filter((p): p is string => !!p && nodes.has(p) && !!laid.sizes[p]), [here, near, was, nodes, laid]);
  const moons = useMemo(() => twigs.filter((t) => t.kid && shown.includes(t.parent!) && laid.sizes[t.path]).map((t) => t.path), [twigs, shown, laid]);
  useLayoutEffect(() => journey.ask([...shown, ...moons]), [journey, shown, moons]);
  const stops = useMemo(() => twigs.filter((t) => t.role === "hub" || (t.role === "leaf" && !t.kid && t.parent === open.path)).map((t) => ({ path: t.path, name: nodes.get(t.path)?.label ?? "" })), [twigs, nodes, open]);

  const hub = open?.path ?? "", level = open?.level;
  const nothing = !panel && !told.flies && here === hub && !!level && level.state !== "loading" && (level.state === "error" || (!!level.empty && !open.nodes.some((n) => !n.keep)));
  const say = !panel && loading ? <Say words={tr("يُحمَّل…", "Loading…")} /> : nothing ? <Say alert={level.state === "error"} words={level.state === "error" ? tr("تعذّر التحميل.", "It could not be loaded.") : level.empty!} press={level.state === "error" && level.retry ? tr("أعد المحاولة", "Try again") : undefined} onPress={level.retry} /> : undefined;
  return (
    <View ref={box} style={s.map} collapsable={false} accessibilityLabel={label} onLayout={() => box.current?.measureInWindow((x, y, w, h) => setAt((o) => (o && o.x === x && o.y === y && o.w === w && o.h === h ? o : { x, y, w, h })))}>
      {at && !failed && (
        <View pointerEvents="none" style={[s.space, { left: -x, top: -y, width: screen.width, height: screen.height }]}>
          <GlassPane style={StyleSheet.absoluteFill} points={POINTS} start={0.72} keep="galaxy" make={make} onFail={() => setFailed(true)} busy={() => journey.making} onPace={onPace} />
        </View>
      )}
      <GestureDetector gesture={pan}>
        <View style={s.front} collapsable={false}>
          {w > 0 && panel !== "page" && (
            <>
              {failed && shown.map((p) => <Ball key={p} path={p} r={laid.sizes[p]} places={places} seed={twigs.findIndex((t) => t.path === p)} />)}
              {shown.map((p) => {
                const node = nodes.get(p)!, on = p === near && !told.flies, seen = journey.seen(p), tale = laid.tales[p];
                return [
                  <Planet key={`${p} `} path={p} node={node} r={laid.sizes[p]} places={places} mirror={mirror} near={on} {...seen} onPress={() => press(p)} onHold={(v) => journey.hold(p, v)} />,
                  tale && <Tale key={p} node={node} face={faceOf(node)} root={!last && p === hub} brief={!!panel && p === hub} tale={tale} on={on} wide={w} high={h} mirror={mirror} still={calm} label={saidOf(node)} onPress={() => press(p)} onHold={(v) => journey.hold(p, v)} after={p === hub ? say : undefined} />,
                ];
              })}
              {moons.map((p) => {
                const node = nodes.get(p)!;
                return <Moon key={p} path={p} node={node} face={faceOf(node)} r={laid.sizes[p]} places={places} mirror={mirror} onPress={() => press(p)} onHold={(v) => journey.hold(p, v)} />;
              })}
              {stops.length > 1 && (!panel || low) && <WayRow stops={stops} at={here} part={way} mirror={mirror} wide={w} bottom={foot + floor + 14.4} onGo={go} />}
            </>
          )}
        </View>
      </GestureDetector>
      {children}
    </View>
  );
}

const s = StyleSheet.create({
  map: { flex: 1 },
  space: { position: "absolute", backgroundColor: "#070817" },
  // Places on it are the phone's own, from the left, in both languages.
  front: { ...StyleSheet.absoluteFill, direction: "ltr" },
});
