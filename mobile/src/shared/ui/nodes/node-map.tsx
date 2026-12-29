// The map of the app: the website's node-map.tsx with the same props and the same rules of what is in sight, drawn for a
// phone. React says once what is open; where it all stands is found here (arrange.ts), and everything that moves moves on
// the thread that draws (stage.ts, hand.ts): the arms on one canvas, the circles as views over it. The galaxy has a map of
// its own (galaxy-map.tsx).
import { SkiaPictureView } from "@shopify/react-native-skia";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode, type RefObject } from "react";
import { AccessibilityInfo, AppState, Dimensions, PixelRatio, Pressable, StyleSheet, View, type HostInstance } from "react-native";
import { GestureDetector, GestureStateManager, useManualGesture } from "react-native-gesture-handler";
import Animated, { FadeIn, FadeOut, useAnimatedStyle } from "react-native-reanimated";
import { arCountWords } from "@/shared/lib/format";
import { useFmt } from "@/shared/lib/i18n";
import { useLook, useStill } from "@/shared/lib/look";
import { onBack } from "@/shared/phone/address";
import { done as felt, pick, tap } from "@/shared/phone/haptics";
import { giveBoxes } from "@/shared/scenes/boxes";
import { Text } from "@/shared/theme/text";
import { useTheme } from "@/shared/theme/theme";
import { FONT } from "@/shared/theme/tw";
import type { MapLevel, MapNode } from "@web/shared/ui/nodes/node-map";
import { useEdges } from "../sheet";
import { BAR, TRAIL, arrange, SHEET_W, type Frame } from "./arrange";
import { Circle, halo, SPAN } from "./circle";
import { Details, inCard } from "./details";
import { MapEngine, TONES, type Role, type Twig } from "./engine";
import { GalaxyMap } from "./galaxy-map";
import { down, moved, up } from "./hand";
import { circleTouched } from "./heard";
import type { Rect } from "./layout";
import { useMapCovered } from "./map-window";
import { PhoneMap } from "./phone/phone-map";
import { useWay } from "./phone/way";
import type { Told } from "./stage";

export { onCircleTouch } from "./heard";
export type { MapLevel, MapNode };

/** How many nodes stand round one hub at a time, by the free height, with the ones always there; the rest are behind "more". */
const FULL: [least: number, count: number][] = [[600, 10], [470, 8], [0, 7]];
/** Fewer when they show small circles round them (one more where many show none); and how many of those one shows, the rest behind "+3". */
const FULL_KIN = 6, FULL_LOOSE = 7, SMALL = 4;
const NODES = { one: "دائرة واحدة", two: "دائرتان", few: "دوائر", many: "دائرة" };
/** So much lower than its middle the words of that line end: under them the map begins to be seen. */
const FEET = 14;

/** The nodes of a level that are in sight: a page of them, "more" for the next page, and the ones always there. */
function inSight(level: MapLevel, openKey: string | undefined, page: number, most: number, open: MapNode | undefined) {
  const all = level.nodes.filter((n) => !n.keep), kept = level.nodes.filter((n) => n.keep);
  const full = Math.max(3, most - Math.max(1, kept.length));
  // One more than a page is shown too: "more" would take its place.
  const cut = all.length > full + 1, pages = cut ? Math.ceil(all.length / full) : 1;
  const at = openKey ? all.findIndex((n) => n.key === openKey) : -1, p = at >= 0 && cut ? Math.floor(at / full) : Math.min(page, pages - 1);
  const nodes = cut ? all.slice(p * full, p * full + full) : all;
  // Opened from its address before the list is here, or not one of the list: it still stands on its arm.
  const lost = open && at < 0 && !kept.some((n) => n.key === openKey);
  return { nodes: [...nodes, ...(lost ? [open] : []), ...kept], from: p * full + 1, to: p * full + nodes.length, all: all.length, page: p, pages };
}

export interface NodeMapProps {
  levels: MapLevel[];
  /** The window open on the last level. */
  panel: "side" | "page" | null;
  /** That window is let down to its title. */
  low?: boolean;
  /** A form is open beside one of the nodes. */
  form?: boolean;
  /** The map's name for screen readers. */
  label: string;
  /** A node with an address was pressed. */
  onOpen: (href: string) => void;
  /** The open node was pressed again. */
  onAgain: () => void;
  onEngine?: (engine: MapEngine | null) => void;
  /** The windows: they stand on the screen, not on the map. */
  children?: ReactNode;
  /** What of the map lies under the app's bars, when it isn't the usual one (the bar, and the open path under it). */
  bars?: { top: number; bottom: number };
}

/** Where the map says what it does when the finger touches it, or a window over it. */
export interface Touched {
  touched: RefObject<(() => void) | null>;
}
/** On a phone the open path as pages (phone/phone-map.tsx); or, for who wants it, the map of the theme that is on: planets along a way through space in the galaxy, circles on their arms in all others. */
export function NodeMap({ children, ...props }: NodeMapProps) {
  const galaxy = useLook() === "galaxy", mirror = useFmt().lang === "ar", touched = useRef<(() => void) | null>(null), line = useWay() === "line";
  // The windows stand beside the map and not in it: with a theme that brings the other map, an open window stays open.
  return (
    // Also a touch on the open window, which the map's own hand never sees, puts a card away.
    <View pointerEvents="box-none" collapsable={false} onTouchStart={() => touched.current?.()} style={[StyleSheet.absoluteFill, { direction: mirror ? "rtl" : "ltr" }, galaxy ? s.behind : s.cut]}>
      {line ? (
        <PhoneMap {...props} touched={touched}>
          {children}
        </PhoneMap>
      ) : (
        <>
          {galaxy ? <GalaxyMap {...props} touched={touched} /> : <CircleMap {...props} touched={touched} />}
          {children}
        </>
      )}
    </View>
  );
}

function CircleMap({ levels, panel, low = false, form = false, label, onOpen, onAgain, onEngine, bars, touched }: Omit<NodeMapProps, "children"> & Touched) {
  const { tr, lang } = useFmt(), mirror = lang === "ar", theme = useTheme(), still = useStill(), { c, look } = theme;
  const edges = useEdges(), covered = useMapCovered();
  const box = useRef<HostInstance>(null), canvas = useRef<SkiaPictureView>(null);
  const [place, setPlace] = useState({ w: 0, h: 0, y: 0, below: 0 });
  const [engine] = useState(() => new MapEngine());
  const { stage, camera } = engine;
  const [away, setAway] = useState(false);
  const [pages, setPages] = useState<Record<string, number>>({});
  const [calm, setCalm] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const m = window.matchMedia("(prefers-reduced-motion: reduce)"), on = () => setCalm(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);

  const deep = levels.length > 1;
  const top = bars?.top ?? Math.max(0, edges.top + BAR + (deep ? TRAIL : 0) - place.y), bottom = bars?.bottom ?? Math.max(0, edges.bottom - place.below);
  const clear = top + (deep && !bars ? FEET : 0);
  const tall = place.h - top - bottom, text = Math.min(1.3, Math.max(1, PixelRatio.getFontScale()));
  const most = FULL.find(([least]) => tall >= least)?.[1] ?? 7;

  // The open path, and what is in sight at each of its nodes.
  const steps = useMemo(
    () =>
      levels.map((level, i) => {
        const next = levels[i + 1]?.node, here = levels.slice(0, i + 1).map((l) => l.node.key).join("/");
        const kin = i > 0 && level.nodes.some((n) => n.kids?.length);
        // At home all of them are in sight, and an open one that is not in the person's menu (their alerts, a link) too.
        const seen = i === 0 ? { nodes: !next || level.nodes.some((n) => n.key === next.key) ? level.nodes : [...level.nodes, next], from: 1, to: level.nodes.length, all: level.nodes.length, page: 0, pages: 1 } : inSight(level, next?.key, pages[here] ?? 0, !kin ? most : level.loose ? FULL_LOOSE : FULL_KIN, next);
        const turn = (key: string, name: string, by: number, face: string): MapNode => ({ key, label: name, note: tr(`تراها ${seen.from}–${seen.to} من ${seen.all}`, `Showing ${seen.from}–${seen.to} of ${seen.all}`), weight: 0.3, look: "add", face, press: () => setPages((p) => ({ ...p, [here]: seen.page + by })) });
        const more: MapNode[] = next ? [] : [...(seen.page > 0 ? [turn("~before", tr("السابق", "Previous"), -1, "‹")] : []), ...(seen.page < seen.pages - 1 ? [turn("~more", tr("المزيد", "More"), 1, "…")] : [])];
        // Behind the open node only what is there: nothing to make.
        const nodes = next ? seen.nodes.filter((n) => n.look !== "add" || n.key === next.key) : seen.nodes;
        const few = (n: MapNode): MapNode => {
          if (!n.kids?.length) return n;
          if (!kin || next) return { ...n, kids: undefined };
          return n.kids.length <= SMALL ? n : { ...n, kids: [...n.kids.slice(0, SMALL - 1), { key: "~rest", label: tr("البقية", "The rest"), href: n.href, look: "done", face: `+${n.kids.length - SMALL + 1}` }] };
        };
        return { path: here, level, nodes: [...nodes.map(few), ...more] };
      }),
    [levels, pages, most, tr],
  );
  const last = steps.length - 1, hub = steps[last];

  const twigs = useMemo(() => {
    const all: Twig[] = [];
    steps.forEach((s, i) => {
      const parent = i ? steps[i - 1].path : null, role: Role = i === last ? "hub" : "past", { node } = s.level;
      // The open node keeps its place among the others beside it, and its colour.
      const at = all.findIndex((t) => t.path === s.path);
      const own: Twig = { path: s.path, parent, role, weight: node.weight ?? 0.5, arm: "ink", done: node.look === "done", look: node.look, tone: at >= 0 ? all[at].tone : i ? (node.tone ?? 0) % TONES : undefined, star: !!node.mark };
      if (at >= 0) all[at] = own;
      else all.push(own);
      s.nodes.forEach((n, k) => all.push({ tone: (n.tone ?? k) % TONES, path: `${s.path}/${n.key}`, parent: s.path, role: i === last ? "leaf" : "dot", weight: n.weight ?? 0.5, arm: n.look === "add" ? "dash" : n.look === "done" ? "soft" : "ink", done: n.look === "done", look: n.look, ...(i === last && { goes: !!n.finish, takes: n.takes || n.holds }) }));
      if (i && i === last) for (const n of s.nodes) n.kids?.forEach((x, k) => all.push({ tone: k % TONES, path: `${s.path}/${n.key}/${x.key}`, parent: `${s.path}/${n.key}`, role: "leaf", weight: 0.2, arm: x.look === "done" ? "soft" : "ink", done: x.look === "done", look: x.look, kid: true }));
    });
    // A page's window hides what its node holds.
    return panel === "page" ? all.filter((t) => t.role !== "leaf") : all;
  }, [steps, last, panel]);
  const nodes = useMemo(() => new Map(steps.flatMap((s) => [[s.path, s.level.node] as const, ...s.nodes.filter((n) => !steps.some((o) => o.path === `${s.path}/${n.key}`)).flatMap((n) => [[`${s.path}/${n.key}`, n] as const, ...(n.kids ?? []).map((x) => [`${s.path}/${n.key}/${x.key}`, x] as const)])])), [steps]);

  /* ── Where it all stands ── */
  const loading = hub?.level.state === "loading", plain = hub?.nodes.every((n) => n.face === undefined) ?? false;
  const act = useMemo(() => ({ twigs, panel, low, form, loading, mirror, plain }), [twigs, panel, low, form, loading, mirror, plain]);
  const frame: Frame = useMemo(() => ({ w: place.w, h: place.h, top, bottom, covered: panel && !low ? covered : 0, text }), [place.w, place.h, top, bottom, covered, panel, low, text]);
  // Only what changes a place counts: a new number in a badge finds none again.
  const sums = `${frame.w} ${frame.h} ${top} ${bottom} ${frame.covered} ${text} ${panel} ${low} ${mirror}|${twigs.map((t) => `${t.path} ${t.role} ${t.weight} ${t.arm} ${t.kid ? "" : `${nodes.get(t.path)?.label}${nodes.get(t.path)?.note ?? ""}${nodes.get(t.path)?.mark?.on ? "*" : ""}`}`).join("|")}`;
  const known = useRef<{ sums: string; laid: ReturnType<typeof arrange> } | null>(null);
  const laid = useMemo(() => {
    if (!frame.w || !frame.h) return null;
    if (known.current?.sums !== sums) known.current = { sums, laid: arrange(act, (path) => nodes.get(path) ?? { label: "" }, frame) };
    return known.current.laid;
  }, [sums, act, nodes, frame]);

  /* ── The hand, and what it asks ── */
  const [held, setTip] = useState<{ path: string; eye: { x: number; y: number; z: number } } | null>(null), tip = held?.path;
  // Back closes the card before it moves the map.
  useEffect(() => (tip ? onBack(() => setTip(null)) : undefined), [tip]);
  useEffect(() => {
    touched.current = () => {
      if (!inCard()) setTip(null);
    };
    return () => void (touched.current = null);
  }, [touched]);
  const [lifted, setLifted] = useState<string | null>(null);
  const press = (path: string) => {
    const node = nodes.get(path);
    if (path === hub?.path) return onAgain();
    if (node?.press) return node.press();
    if (node?.href) onOpen(node.href);
  };
  const told: Told = (what, path, on) => {
    if (what === "touch") {
      setTip(null);
      setLifted(null);
      tap();
      circleTouched(path, twigs.findIndex((t) => t.path === path), !twigs.some((t) => t.path === path && t.role === "leaf"));
    } else if (what === "empty") setTip(null);
    else if (what === "open") press(path);
    else if (what === "mark") nodes.get(path)?.mark?.press();
    else if (what === "hold") {
      pick();
      setTip({ path, eye: camera.value });
    } else if (what === "lift") {
      setTip(null);
      setLifted(path);
    } else if (what === "over") pick();
    else if (what === "drop") {
      felt();
      const no = () => engine.back(path), finish = nodes.get(path)?.finish;
      if (finish) finish(no, on.slice(on.lastIndexOf("/") + 1));
      else no();
    } else setAway(what === "away");
  };
  /** The circles with their name under them, where they are in the window: Christmas lays snow on them. */
  const snowed = () => {
    if (!laid) return [];
    const eye = camera.value;
    return twigs.flatMap((t) => {
      const r = t.role === "leaf" && !t.kid && t.path !== lifted && !laid.places.get(t.path)?.up ? engine.rectOf(t.path, eye) : null;
      return r && r.t > top ? [{ x: r.l, y: r.t + place.y, w: r.r - r.l, h: r.b - r.t }] : [];
    });
  };
  const now = useRef({ told, press, snowed });
  useLayoutEffect(() => {
    now.current = { told, press, snowed };
  });
  useEffect(() => giveBoxes(".nd-disc", () => now.current.snowed()), []);
  const onPress = useCallback((path: string) => now.current.press(path), []);
  const onDetails = useCallback((path: string) => setTip({ path, eye: engine.camera.value }), [engine]);
  // Another node was opened: the card belongs to what was there.
  const [shown, setShown] = useState(hub?.path);
  if (shown !== hub?.path) {
    setShown(hub?.path);
    if (tip) setTip(null);
  }

  useLayoutEffect(() => {
    engine.begin(Number(canvas.current?.nativeId), (what, path, on) => now.current.told(what, path, on));
    const state = AppState.addEventListener("change", (s) => engine.sleep(s !== "active"));
    return () => {
      state.remove();
      engine.destroy();
    };
  }, [engine]);
  // By itself: whoever gives another function each time must not start the map from the beginning.
  useLayoutEffect(() => {
    onEngine?.(engine);
    return () => onEngine?.(null);
  }, [engine, onEngine]);
  useLayoutEffect(() => {
    if (laid) engine.show(act, laid, { ...frame, top: clear }, theme);
  }, [engine, act, laid, frame, clear, theme, still, calm]);
  // Android may give the canvas its size only after the last picture: that one would stay cut off until the map moves.
  useEffect(() => {
    const later = [300, 1200].map((ms) => setTimeout(() => engine.again(), ms));
    return () => later.forEach(clearTimeout);
  }, [engine, place.w, place.h]);

  const hand = useManualGesture({
    onTouchesDown: (e) => {
      "worklet";
      if (stage.value) down(stage.value, e.allTouches, performance.now());
      if (e.numberOfTouches > 1) GestureStateManager.activate(e.handlerTag);
    },
    onTouchesMove: (e) => {
      "worklet";
      if (stage.value && moved(stage.value, e.allTouches, performance.now())) GestureStateManager.activate(e.handlerTag);
    },
    onTouchesUp: (e) => {
      "worklet";
      const gone = e.changedTouches.map((t) => t.id), left = e.allTouches.filter((t) => !gone.includes(t.id));
      if (stage.value) up(stage.value, left, performance.now(), false);
      if (!left.length) GestureStateManager.deactivate(e.handlerTag);
    },
    onTouchesCancel: (e) => {
      "worklet";
      if (stage.value) up(stage.value, [], performance.now(), true);
      GestureStateManager.fail(e.handlerTag);
    },
  });
  const world = useAnimatedStyle(() => {
    const { x, y, z } = camera.value;
    return { transform: [{ translateX: place.w / 2 - x * z - SPAN * z }, { translateY: place.h / 2 - y * z - SPAN * z }, { scale: z }] };
  });

  const cut = Math.max(0, clear - 6);

  /* ── What is said ── */
  const many = hub?.level.nodes.filter((n) => n.look !== "add").length ?? 0;
  const said = !hub ? "" : loading ? tr("يُحمَّل…", "Loading…") : hub.level.state === "error" ? "" : many ? tr(`${hub.level.node.label}: ${arCountWords(many, NODES)}`, `${hub.level.node.label}: ${many} ${many === 1 ? "circle" : "circles"}`) : (hub.level.empty ?? hub.level.node.label);
  const saidOnce = useRef(said);
  useEffect(() => {
    if (saidOnce.current === said || !said) return;
    saidOnce.current = said;
    AccessibilityInfo.announceForAccessibility(said);
  }, [said]);

  const over = !!panel && !low && place.w < SHEET_W;
  const failed = hub?.level.state === "error", empty = !panel && hub?.level.state === "ready" && !!hub.level.empty && !hub.nodes.some((n) => !n.keep);
  // While it loads dots fall into the circle; who asked for no movement reads it.
  const waits = calm && loading && !panel;
  const tipNode = tip ? nodes.get(tip) : undefined, tipTwig = tip ? twigs.find((t) => t.path === tip) : undefined;
  const eye = held?.eye ?? null, me = tip ? engine.rectOf(tip, eye, true) : null;
  const tied = tip && tipTwig && !tipTwig.kid && tipTwig.role !== "dot" ? tip : null;
  const onPlace = useCallback((at: Rect | null) => void (tied && engine.tie(tied, at)), [engine, tied]);
  const hubAt = laid && hub ? engine.rectIn(laid, act, frame, hub.path) : null;

  return (
    <View
      ref={box}
      collapsable={false}
      style={[StyleSheet.absoluteFill, { overflow: "hidden", direction: mirror ? "rtl" : "ltr" }]}
      onLayout={(e) => {
        const { width: w, height: h } = e.nativeEvent.layout;
        setPlace((p) => (p.w === w && p.h === h ? p : { ...p, w, h }));
        // Where it is on the screen says how much of it the bars cover.
        box.current?.measureInWindow((_x, y, _w, high) => {
          const below = Math.max(0, Math.round(Dimensions.get("window").height - y - high));
          setPlace((p) => (p.y === y && p.below === below ? p : { ...p, y, below }));
        });
      }}
    >
      <GestureDetector gesture={hand}>
        <View style={StyleSheet.absoluteFill} collapsable={false} accessibilityLabel={label} accessible={false}>
          {/* Nothing of it stands behind the app's bar, however large it is made. */}
          <View pointerEvents="box-none" style={[s.under, { top: cut }]}>
            <SkiaPictureView ref={canvas} style={{ position: "absolute", left: 0, top: -cut, width: place.w, height: place.h }} pointerEvents="none" />
            <Animated.View style={[s.world, { top: -cut }, world]}>
            {laid &&
              twigs.map((t) => {
                const node = nodes.get(t.path), at = laid.places.get(t.path);
                if (!node || !at) return null;
                return <Circle key={t.path} path={t.path} node={node} role={t.role} kid={!!t.kid} root={t.parent === null} tone={t.tone} at={engine.spot(t.path)} r={at.r} w={at.w} lines={at.lines} text={at.text} up={at.up} look={look} mirror={mirror} over={over} lifted={lifted === t.path} reach={t.role === "hub" || t.role === "past" || (t.role === "leaf" && !over)} details={tr("التفاصيل", "Details")} onPress={onPress} onDetails={onDetails} />;
              })}
            </Animated.View>
          </View>
        </View>
      </GestureDetector>
      {(empty || failed || waits) && hubAt && (
        <Animated.View entering={calm ? undefined : FadeIn.delay(260).duration(220)} pointerEvents="box-none" style={[s.say, { top: hubAt.b + 13, backgroundColor: c.bg }]}>
          <Text accessibilityRole={failed ? "alert" : undefined} style={[s.saying, { color: c.muted }, halo(theme)]}>
            {failed ? tr("تعذّر التحميل.", "It could not be loaded.") : waits ? tr("يُحمَّل…", "Loading…") : hub.level.empty}
          </Text>
          {failed && hub.level.retry && <Pill label={tr("أعد المحاولة", "Try again")} onPress={hub.level.retry} />}
        </Animated.View>
      )}
      {away && !tip && (
        <Animated.View entering={calm ? undefined : FadeIn.duration(180)} exiting={calm ? undefined : FadeOut.duration(140)} pointerEvents="box-none" style={[s.centre, { bottom: bottom + (panel && low ? 76 : 0) + 16 }]}>
          <Pill label={tr("أعدها إلى الوسط", "Back to the middle")} onPress={() => engine.centre()} />
        </Animated.View>
      )}
      {tip && tipNode && me && <Details key={tip} node={tipNode} look={look} me={me} others={twigs.flatMap((t) => (t.path === tip || t.role === "dot" ? [] : (engine.rectOf(t.path, eye, true) ?? [])))} field={{ w: place.w, h: place.h, top, bottom }} calm={calm} onPlace={onPlace} onDone={() => setTip(null)} />}
    </View>
  );
}

function Pill({ label, onPress }: { label: string; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      hitSlop={6}
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => [s.pill, { backgroundColor: c.accent, transform: [{ scale: pressed ? 0.96 : 1 }] }]}
    >
      <Text style={[s.pillText, { color: c.onAccent }]}>{label}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  cut: { overflow: "hidden" },
  // The galaxy's space goes up behind the app's bar and the notices over the map: they come first in the page, and still
  // stand before it.
  behind: { zIndex: -1 },
  under: { position: "absolute", left: 0, right: 0, bottom: 0, overflow: "hidden" },
  world: { position: "absolute", left: 0, top: 0, width: SPAN * 2, height: SPAN * 2, transformOrigin: "0% 0%", direction: "ltr" } satisfies ComponentProps<typeof View>["style"],
  // On the page's colour: a line to what is always there passes behind it.
  say: { position: "absolute", alignSelf: "center", width: 260, alignItems: "center", gap: 10, paddingVertical: 5, borderRadius: 16 },
  saying: { fontFamily: FONT, fontSize: 13.5, lineHeight: 21, textAlign: "center" },
  centre: { position: "absolute", alignSelf: "center" },
  pill: { height: 40, paddingHorizontal: 18, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  pillText: { fontFamily: FONT, fontWeight: "600", fontSize: 13, lineHeight: 20 },
});
