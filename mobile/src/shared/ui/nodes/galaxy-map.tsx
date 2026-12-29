// The map in the galaxy theme (the website's node-map.tsx with engine.ts and dress/galaxy.ts there): the open node and what
// it holds are planets along one way through space, one before us at a time. A swipe or a name at the foot flies to the
// next one, a press on a planet dives into it, and a finger that rests on one asks what it is and can then take it along,
// onto "Completed" too. The same props as NodeMap. It draws space itself, behind the whole screen: where it stands,
// <LookScene> is not needed.
import { Check, Plus } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, AppState, StyleSheet, useWindowDimensions, View, type GestureResponderEvent, type HostInstance } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { useSharedValue } from "react-native-reanimated";
import { arCountWords } from "@/shared/lib/format";
import { useFmt } from "@/shared/lib/i18n";
import { useStill } from "@/shared/lib/look";
import { onBack } from "@/shared/phone/address";
import { done as felt, pick, tap } from "@/shared/phone/haptics";
import { LookScene } from "@/shared/scenes";
import { GlassPane } from "@/shared/scenes/glass";
import type { MapNode } from "@web/shared/ui/nodes/node-map";
import { useEdges } from "../sheet";
import { BAR, TRAIL } from "./arrange";
import { Details, inCard } from "./details";
import type { MapEngine } from "./engine";
import type { Tale as Place } from "./free";
import { makeVoyager } from "./galaxy/card";
import { Ball, Moon, Planet, Waiting } from "./galaxy/planet";
import { spoken } from "./galaxy/spoken";
import { LOW, roomOf, stepsOf, twigsOf } from "./galaxy/steps";
import { Journey, type Carry, type Places, type Told } from "./galaxy/trip";
import { WayRow } from "./galaxy/way";
import { Say, Tale } from "./galaxy/words";
import { circleTouched } from "./heard";
import type { Rect } from "./layout";
import { useMapCovered } from "./map-window";
import type { NodeMapProps, Touched } from "./node-map";

const NODES = { one: "دائرة واحدة", two: "دائرتان", few: "دوائر", many: "دائرة" };
/** As many points for each point of the layout as the website has on a phone; the card gets fewer when it is slow (glass.tsx). */
const POINTS = 1.5;
/** So many points of a finger's way are still a press. */
const HAND = 7;
/** Lifted so far from where it came down it was a swipe, also when a slow phone told nothing of the way between. */
const AWAY = 24;
/** A finger over so much of the map's height goes from one planet to the next. */
const SWIPE = 0.5;

const faceOf = (n: MapNode) => (n.look === "add" && n.face === undefined ? <Plus /> : (n.look === "todo" || n.look === "done") && n.checked !== undefined ? n.checked && <Check /> : n.face);
interface Laid {
  tales: Record<string, Place>;
  sizes: Record<string, number>;
}
const calmly = () => window.matchMedia("(prefers-reduced-motion: reduce)");
/** What a card stands beside and what it leaves free: the finger that asked, the hand under it, and the words of the planet. */
const beside = (x: number, y: number): Rect => ({ l: x - 26, r: x + 26, t: y - 26, b: y + 26 });
const under = (x: number, y: number): Rect => ({ l: x - 60, r: x + 60, t: y + 26, b: y + 220 });
const wordsAt = ({ left, top, width, height = 150, way }: Place): Rect => (way === "left" || way === "right" ? { l: left, r: left + width, t: top - 120, b: top + 120 } : { l: left, r: left + width, t: top, b: top + height });
/** Nothing is tied to a planet: the card has no line. */
const untied = () => {};

export function GalaxyMap({ levels, panel, low = false, form = false, label, onOpen, onAgain, onEngine, bars, touched, onPace }: Omit<NodeMapProps, "children"> & Touched & { onPace?: Parameters<typeof GlassPane>[0]["onPace"] }) {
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
  /** The planet in the hand. */
  const [carry, setCarry] = useState<Carry | null>(null);
  /** The one whose card is open, and where the finger asked for it. */
  const [card, setCard] = useState<{ path: string; x: number; y: number } | null>(null);
  // Back closes it before it goes up the way.
  const shows = !!card;
  useEffect(() => (shows ? onBack(() => setCard(null)) : undefined), [shows]);
  const hand = useRef(false), stood = useRef("");
  /** The finger rests on this one: from now on it takes it along. */
  const rested = useRef<string | null>(null);
  useEffect(() => {
    touched.current = () => {
      if (inCard()) return;
      rested.current = null;
      setCard(null);
    };
    return () => void (touched.current = null);
  }, [touched]);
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
        (now) => {
          if (now?.onto) pick();
          setCarry(now);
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

  // Another one was opened: the card belongs to what was there.
  const [asked, setAsked] = useState(open?.path);
  if (asked !== open?.path) {
    setAsked(open?.path);
    if (card) setCard(null);
  }

  const loading = open?.level.state === "loading";
  // The phone's own bar at the bottom is not a place for words.
  const foot = at ? Math.max(0, edges.bottom - Math.max(0, screen.height - at.y - at.h)) : 0, w = at?.w ?? 0, h = at ? at.h - foot : 0;
  const x = at?.x ?? 0, y = at?.y ?? 0, floor = panel && low ? Math.max(0, (covered || LOW + foot) - foot) : 0;
  // Before the next one: without the card there is no ground to stand on, and the words have other places.
  useLayoutEffect(() => {
    if (failed) journey.plain();
  }, [journey, failed]);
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
  const now = useRef({ mirror, x, y, w, h, onAgain, onOpen, nodes, twigs, open });
  useEffect(() => {
    now.current = { mirror, x, y, w, h, onAgain, onOpen, nodes, twigs, open };
  });
  const from = useRef<[number, number] | null>(null);
  const press = useCallback((path: string, e: GestureResponderEvent) => {
    const down = from.current, { pageX: x, pageY: y } = e.nativeEvent;
    if (down && Math.hypot(x - down[0], y - down[1]) > AWAY) return;
    const { nodes, twigs, open, onAgain, onOpen } = now.current, node = nodes.get(path);
    tap();
    circleTouched(path, twigs.findIndex((t) => t.path === path), path === open?.path);
    if (path === open?.path) return onAgain();
    if (node?.press) return node.press();
    if (node?.href) onOpen(node.href);
  }, []);
  const mark = useCallback((path: string) => {
    pick();
    now.current.nodes.get(path)?.mark?.press();
  }, []);
  /** What it is about, in a card beside the finger; without one (a screen reader asked) beside the planet. */
  const stay = useCallback((path: string, e?: GestureResponderEvent) => {
    const { x, y } = now.current, rest = journey.rest(path);
    pick();
    if (e) rested.current = path;
    setCard({ path, x: e ? e.nativeEvent.pageX - x : (rest?.x ?? 0), y: e ? e.nativeEvent.pageY - y : (rest?.y ?? 0) });
  }, [journey]);
  const go = useCallback((path: string) => {
    setCard(null);
    journey.go(path);
  }, [journey]);
  /** On along the way: up, or to the side that comes next, whichever the finger does more. */
  const turnBy = useCallback((a: number, b: number, da: number, db: number) => {
    if (journey.stops > 1) journey.drag((Math.abs(a) > Math.abs(b) ? da * (now.current.mirror ? 1 : -1) : -db) / ((now.current.h || 1) * SWIPE));
  }, [journey]);
  /** A swipe takes the touches from the page as soon as it is one. When the end comes here all the same, the phone was too slow to see it. */
  const lifted = (e: GestureResponderEvent) => {
    const down = from.current, a = down ? e.nativeEvent.pageX - down[0] : 0, b = down ? e.nativeEvent.pageY - down[1] : 0;
    from.current = null;
    if (hand.current || rested.current || Math.hypot(a, b) <= AWAY) return;
    turnBy(a, b, a, b);
    journey.release();
  };
  const pan = useMemo(() => {
    let before = [0, 0], taken: string | null = null, after: ReturnType<typeof setTimeout> | undefined;
    const middle = () => [now.current.w / 2, now.current.h / 2];
    return Gesture.Pan()
      .runOnJS(true)
      .minDistance(HAND)
      .maxPointers(1)
      .onStart(({ x, y }) => {
        const path = rested.current, [a, b] = middle();
        before = [0, 0];
        // The last one may have ended just now: its end must not count for this one.
        clearTimeout(after);
        hand.current = true;
        rested.current = null;
        setCard(null);
        taken = path && journey.lift(path, x - a, y - b) ? path : null;
      })
      .onUpdate(({ x, y, translationX: a, translationY: b }) => {
        if (taken) return journey.pull(x - middle()[0], y - middle()[1]);
        turnBy(a, b, a - before[0], b - before[1]);
        before = [a, b];
      })
      .onFinalize((_, ended) => {
        if (!hand.current) return;
        const path = taken;
        taken = null;
        if (!path) journey.release();
        // A second finger, or the phone, may have ended it: then nothing is asked.
        else if (journey.letGo() && ended) {
          felt();
          const on = now.current.twigs.find((t) => t.takes)?.path ?? "";
          now.current.nodes.get(path)?.finish?.(() => {}, on.slice(on.lastIndexOf("/") + 1));
        }
        after = setTimeout(() => (hand.current = false), 60);
      });
  }, [journey, turnBy]);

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
  const taker = carry?.taker && nodes.has(carry.taker) && laid.sizes[carry.taker] ? carry.taker : null;
  useLayoutEffect(() => journey.ask([...shown, ...moons, ...(taker ? [taker] : [])]), [journey, shown, moons, taker]);
  const stops = useMemo(() => twigs.filter((t) => t.role === "hub" || (t.role === "leaf" && !t.kid && t.parent === open.path)).map((t) => ({ path: t.path, name: nodes.get(t.path)?.label ?? "", marked: !!nodes.get(t.path)?.mark?.on })), [twigs, nodes, open]);

  const hub = open?.path ?? "", level = open?.level;
  const nothing = !panel && !told.flies && here === hub && !!level && level.state !== "loading" && (level.state === "error" || (!!level.empty && !open.nodes.some((n) => !n.keep)));
  const say = !panel && loading ? <Say words={tr("يُحمَّل…", "Loading…")} /> : nothing ? <Say alert={level.state === "error"} words={level.state === "error" ? tr("تعذّر التحميل.", "It could not be loaded.") : level.empty!} press={level.state === "error" && level.retry ? tr("أعد المحاولة", "Try again") : undefined} onPress={level.retry} /> : undefined;
  const tip = card && !carry && !told.flies && panel !== "page" ? nodes.get(card.path) : undefined, words = near ? laid.tales[near] : undefined;
  const said = (path: string, node: MapNode) => spoken(node, path === hub, !last && path === hub, tr("التفاصيل", "Details"), () => stay(path));
  return (
    <View
      ref={box}
      style={[s.map, bars && { marginTop: bars.top, marginBottom: bars.bottom }]}
      collapsable={false}
      accessibilityLabel={label}
      onLayout={() => box.current?.measureInWindow((x, y, w, h) => setAt((o) => (o && o.x === x && o.y === y && o.w === w && o.h === h ? o : { x, y, w, h })))}
    >
      {at && (
        <View pointerEvents="none" style={[s.space, { left: -x, top: -y, width: screen.width, height: screen.height }]}>
          {failed ? <LookScene place="map" /> : <GlassPane style={StyleSheet.absoluteFill} points={POINTS} start={0.72} keep="galaxy" make={make} onFail={() => setFailed(true)} busy={() => journey.making} onPace={onPace} />}
        </View>
      )}
      <GestureDetector gesture={pan}>
        <View style={s.front} collapsable={false} onTouchStart={(e) => (from.current = [e.nativeEvent.pageX, e.nativeEvent.pageY])} onTouchEnd={lifted}>
          {w > 0 && panel !== "page" && (
            <>
              {failed && [...(taker ? [taker] : []), ...shown].map((p) => <Ball key={p} path={p} r={laid.sizes[p]} places={places} seed={twigs.findIndex((t) => t.path === p)} />)}
              {shown.map((p) => {
                const node = nodes.get(p)!, on = p === near && !told.flies, seen = journey.seen(p), tale = laid.tales[p];
                return [
                  <Planet key={`${p} `} path={p} node={node} r={laid.sizes[p]} places={places} mirror={mirror} near={on} {...seen} onPress={(e) => press(p, e)} onStay={(e) => stay(p, e)} onHold={(v) => journey.hold(p, v)} />,
                  tale && <Tale key={p} node={node} face={faceOf(node)} root={!last && p === hub} brief={!!panel && p === hub} tale={tale} on={on && !carry} wide={w} high={h} mirror={mirror} still={calm} spoken={said(p, node)} onPress={(e) => press(p, e)} onStay={(e) => stay(p, e)} onHold={(v) => journey.hold(p, v)} onMark={() => mark(p)} after={p === hub ? say : undefined} />,
                ];
              })}
              {moons.map((p) => {
                const node = nodes.get(p)!;
                return <Moon key={p} path={p} node={node} face={faceOf(node)} r={laid.sizes[p]} places={places} mirror={mirror} spoken={said(p, node)} onPress={(e) => press(p, e)} onStay={(e) => stay(p, e)} onHold={(v) => journey.hold(p, v)} />;
              })}
              {taker && <Waiting key={taker} path={taker} name={nodes.get(taker)!.label} places={places} />}
              {stops.length > 1 && (!panel || low) && <WayRow stops={stops} at={here} part={way} mirror={mirror} wide={w} bottom={foot + floor + 14.4} onGo={go} />}
            </>
          )}
        </View>
      </GestureDetector>
      {card && tip && <Details key={card.path} node={tip} look="galaxy" me={beside(card.x, card.y)} others={[under(card.x, card.y), ...(words ? [wordsAt(words)] : [])]} field={{ w, h, top: bars ? 0 : Math.max(0, edges.top + BAR + TRAIL - y), bottom: floor }} calm={calm} onPlace={untied} onDone={() => setCard(null)} />}
    </View>
  );
}

const s = StyleSheet.create({
  map: { flex: 1 },
  space: { position: "absolute", backgroundColor: "#070817" },
  // Places on it are the phone's own, from the left, in both languages.
  front: { ...StyleSheet.absoluteFill, direction: "ltr" },
});
