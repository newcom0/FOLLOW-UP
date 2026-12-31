// The Nodes design as a phone wants it (Yasser, 29 December 2026: "make it like a real mobile app"). It draws the same open
// path as the map (node-map.tsx) and opens the same circles, but as pages: a head, the circles one under another on one
// line with their names beside them, and a bar at the bottom. Nothing can lie on anything else, however many there are.
import { Plus } from "lucide-react";
import { memo, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AccessibilityInfo, FlatList, Pressable, StyleSheet, useWindowDimensions, View, type FlatListInstance, type HostInstance } from "react-native";
import Animated, { Easing, FadeIn, ReduceMotion, useAnimatedRef, withTiming } from "react-native-reanimated";
import type { MapLevel, MapNode } from "@web/shared/ui/nodes/node-map";
import { useFmt } from "@/shared/lib/i18n";
import { canGoBack, go, here as placeNow, hrefOf, onBack, root, usePlace } from "@/shared/phone/address";
import { useCalm } from "@/shared/phone/calm";
import { useEdges } from "@/shared/phone/edges";
import { tap } from "@/shared/phone/haptics";
import { menu } from "@/shared/phone/pickers";
import { RestingHand } from "@/shared/phone/resting-hand";
import { Text } from "@/shared/theme/text";
import { fade, useTheme } from "@/shared/theme/theme";
import { FONT } from "@/shared/theme/tw";
import { Face, halo } from "../circle";
import { Details, inCard } from "../details";
import type { MapEngine } from "../engine";
import { circleTouched } from "../heard";
import type { Rect } from "../layout";
import { MapContext, stepUp } from "../map-window";
import { useAgain } from "./again";
import { AllPagesContext } from "./all-pages";
import { Branch } from "./branch";
import { EdgeBack } from "./edge-back";
import { Head, HeadButton } from "./head";
import { Groups, Sections } from "./home";
import { Ball, LINE_X, OnLine, Piece, THICK, WORDS_X } from "./line";
import { OpenLevelContext, PhoneBitsContext, type OpenLevel, type PhoneBits } from "./open-level";
import { levelUnder, PAGE, partsOf, pathOf, tabsOf } from "./parts";
import { LARGEST, Row } from "./row";
import { columnsOf, READ, useTablet } from "./size";
import { barOf, TabBar } from "./tab-bar";

/** The first page of the map: the person with all sections (features/nodes-map/place.ts). */
const HOME = "/?at=home";
const address = () => hrefOf(placeNow());
/** The chats open on the list of all of them: from there one is a single press away (features/nodes-map/whole.tsx). */
const TAB_HREF: Record<string, string> = { chat: "/chat?full=1" };
const COME = { duration: 230, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.Never } as const;
/** A page comes a little from the side it lies on. */
const comeFrom = (by: number) => () => {
  "worklet";
  return { initialValues: { opacity: 0, transform: [{ translateX: by }] }, animations: { opacity: withTiming(1, { ...COME, duration: 170 }), transform: [{ translateX: withTiming(0, COME) }] } };
};

export function PhoneMap({ levels, panel, label, onOpen, onAgain, onEngine, touched, children }: { levels: MapLevel[]; panel: "side" | "page" | null; label: string; onOpen: (href: string) => void; onAgain: () => void; onEngine?: (engine: MapEngine | null) => void; touched: { current: (() => void) | null }; children?: ReactNode }) {
  const { tr, lang } = useFmt(), rtl = lang === "ar", theme = useTheme(), { c } = theme, calm = useCalm(), edges = useEdges();
  const map = useContext(MapContext), bits = useContext(PhoneBitsContext), here = hrefOf(usePlace());
  const box = useRef<HostInstance>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  // Nothing of it is drawn by the engine of the map.
  useEffect(() => onEngine?.(null), [onEngine]);

  const sections = levels[0].nodes, tabs = useMemo(() => tabsOf(sections), [sections]);
  const last = levels[levels.length - 1], section = levels[1]?.node.key ?? "home";
  // The first page of a section of the bar; and one of these that is a window itself (the chats).
  const tab = tabs.find((t) => (TAB_HREF[t.key] ?? t.href) === here) ?? null, wide = tab && TAB_HREF[tab.key] ? tab : null;

  /* ── Which page is in sight ── */
  // Under a window lies the page it was opened from. A circle may open with its window: the next page waits a moment for that.
  const want = levelUnder(levels, !!panel && !tab), wanted = pathOf(levels, want);
  const [shown, setShown] = useState({ path: wanted, depth: want, from: 0 });
  const kept = levels.findIndex((_, i) => pathOf(levels, i) === shown.path);
  if (kept < 0) setShown({ path: wanted, depth: want, from: Math.sign(want - shown.depth) });
  const waits = panel ? 360 : levels[want].state === "loading" ? 0 : 60;
  useEffect(() => {
    if (kept < 0 || shown.path === wanted) return;
    const t = setTimeout(() => setShown({ path: wanted, depth: want, from: panel ? 0 : Math.sign(want - shown.depth) }), waits);
    return () => clearTimeout(t);
  }, [kept, shown, wanted, want, panel, waits]);
  const at = kept < 0 ? want : kept, level = levels[at];
  // Open, it says as much of itself as it did among the others.
  const among = at > 0 ? levels[at - 1].nodes.find((n) => n.key === level.node.key) : undefined;

  /* ── What a press does ── */
  const [held, setHeld] = useState<{ node: MapNode; me: Rect } | null>(null);
  useEffect(() => (held ? onBack(() => setHeld(null)) : undefined), [held]);
  useEffect(() => {
    touched.current = () => {
      if (!inCard()) setHeld(null);
    };
    return () => void (touched.current = null);
  }, [touched]);
  // The same functions at every drawing (a window hands its way out to the map, which draws again when it is another one).
  const above = levels.length > 1 ? levels[levels.length - 2].node.href : undefined, leave = map?.leave;
  const now = useRef({ onOpen, onAgain, leave, above });
  useLayoutEffect(() => void (now.current = { onOpen, onAgain, leave, above }));
  const openHref = useCallback((href: string) => now.current.onOpen(href), []);
  const open = useCallback(
    (node: MapNode, tone: number) => {
      circleTouched(node.key, tone, false);
      if (node.press) node.press();
      else if (node.href) openHref(node.href);
    },
    [openHref],
  );
  // A section that is in the bar at the bottom too opens as it does there.
  const openSection = useCallback((node: MapNode, tone: number) => open(TAB_HREF[node.key] ? { ...node, href: TAB_HREF[node.key] } : node, tone), [open]);
  const hold = useCallback((node: MapNode, disc: HostInstance | null) => {
    if (!disc) return setHeld({ node, me: { l: 0, r: 0, t: 0, b: 0 } });
    box.current?.measureInWindow((bx, by) => disc.measureInWindow((x, y, w, h) => setHeld({ node, me: { l: x - bx, r: x - bx + w, t: y - by, b: y - by + h } })));
  }, []);
  const up = useCallback(
    () =>
      stepUp(() => {
        const { above, leave, onOpen, onAgain } = now.current;
        if (!above) onAgain();
        else if (leave) leave(() => onOpen(above));
        else onOpen(above);
      }, true),
    [],
  );
  // The phone's Back, where no window hears it: a page back, and from the first page of a section to the home.
  const hears = levels.length > 1 && (!panel || !!wide), first = !!tab;
  useEffect(() => {
    if (!hears) return;
    return onBack(() => {
      if (!first) up();
      else if (canGoBack()) go(-1);
      else root(HOME, HOME);
    });
  }, [hears, first, up]);
  // The one that is open already, pressed again: up to the top of its page.
  const top = useRef<(() => void) | null>(null);
  const goTab = useCallback((t: MapNode | null) => {
    const to = t ? (TAB_HREF[t.key] ?? t.href!) : HOME;
    if (address() === to) top.current?.();
    else root(to, HOME);
  }, []);

  // The way back of the page in sight; the first page of a section of the bar has none.
  const back = at > 1 || (at > 0 && !tabs.some((t) => t.key === section)) ? up : undefined;

  const inside = useMemo<OpenLevel>(() => ({ level: last, over: levels.length > 2 ? levels[levels.length - 2].node.label : undefined, tab: wide, up, open: openHref }), [last, levels, wide, up, openHref]);
  const said = level.state === "loading" ? tr("يُحمَّل…", "Loading…") : level.node.label;
  useEffect(() => AccessibilityInfo.announceForAccessibility(said), [said]);

  return (
    <OpenLevelContext value={inside}>
      <View ref={box} collapsable={false} accessibilityLabel={label} style={StyleSheet.absoluteFill} onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
        <View style={[s.pages, { paddingTop: edges.top }]}>
          <Animated.View key={shown.path} style={s.page} entering={calm ? undefined : shown.from ? comeFrom(shown.from * (rtl ? -34 : 34)) : FadeIn.duration(140)}>
            <EdgeBack onBack={back}>
              {at === 0 ? <Home me={level} top={top} bits={bits} onOpen={openSection} onHold={hold} /> : <Level path={shown.path} top={top} level={level} facts={level.node.more ?? among?.more} over={at > 1 ? levels[at - 1].node.label : undefined} tone={sections.findIndex((n) => n.key === section)} onUp={back} bits={bits} onOpen={open} onHold={hold} />}
            </EdgeBack>
          </Animated.View>
        </View>
        <TabBar tabs={tabs} at={section} inset={edges.bottom} onPress={goTab} />
        {held && size.w > 0 && (
          <>
            <Pressable accessibilityLabel={tr("إغلاق", "Close")} style={[StyleSheet.absoluteFill, { backgroundColor: fade(c.bg, 0.72) }]} onPress={() => setHeld(null)} />
            <Details node={held.node} look={theme.look} me={held.me.r ? held.me : { l: size.w / 2 - 1, r: size.w / 2 + 1, t: size.h / 2 - 1, b: size.h / 2 + 1 }} others={[]} field={{ w: size.w, h: size.h, top: edges.top + 8, bottom: barOf(edges.bottom) + 8 }} calm={calm} onPlace={nowhere} onDone={() => setHeld(null)} />
          </>
        )}
      </View>
      {children}
    </OpenLevelContext>
  );
}
const nowhere = () => {};

interface PageProps {
  /** What takes the page to its top. */
  top: { current: (() => void) | null };
  bits: PhoneBits | null;
  onOpen: (node: MapNode, tone: number) => void;
  onHold: (node: MapNode, at: HostInstance | null) => void;
}

/* ── The home ── */
const Home = memo(function Home({ me, top, bits, onOpen, onHold }: { me: MapLevel } & PageProps) {
  const view = useAnimatedRef<Animated.ScrollView>();
  useEffect(() => void (top.current = () => view.current?.scrollTo({ y: 0, animated: true })), [top, view]);
  const groups = useContext(AllPagesContext);
  // What goes on now, in numbers: light circles, so that the sections under them stay the main thing.
  const again = useAgain(me.nodes), second = me.nodes.find((n) => n.second && !n.left)?.second, now = useMemo(() => (second ?? []).map((n): MapNode => ({ ...n, look: n.look ?? "todo" })), [second]);
  return (
    <>
      <Head title={me.node.label} over={me.node.note}>
        {bits?.controls}
      </Head>
      {bits?.notices}
      <RestingHand view={view}>
        <Animated.ScrollView ref={view} contentContainerStyle={s.home} showsVerticalScrollIndicator={false} refreshControl={again}>
          {bits?.invites && <View style={s.invites}>{bits.invites}</View>}
          {now.length > 0 && (
            <View style={s.now}>
              <Branch nodes={now} from={0} onOpen={onOpen} />
            </View>
          )}
          <Sections nodes={me.nodes} onOpen={onOpen} onHold={onHold} />
          <Groups groups={groups} onOpen={onOpen} onHold={onHold} />
        </Animated.ScrollView>
      </RestingHand>
    </>
  );
});

/* ── Any other page ── */
/** The room under a list for the button that makes a new one. */
const NEW = 84;
/** Where each page was left, so that Back finds it there; how many of its rows were in sight. */
const places = new Map<string, { y: number; count: number }>();

const Level = memo(function Level({ path, level, top, facts: more, over, tone, onUp, bits, onOpen, onHold }: { path: string; level: MapLevel; facts?: MapNode["more"]; over?: string; tone: number; onUp?: () => void } & PageProps) {
  const { tr } = useFmt(), theme = useTheme(), { c } = theme;
  const { node, state } = level, { rows, side, adds, find, takes } = useMemo(() => partsOf(level.nodes), [level.nodes]);
  const again = useAgain(level.nodes), [was] = useState(() => places.get(path) ?? { y: 0, count: PAGE });
  const [count, setCount] = useState(was.count), list = useAnimatedRef<FlatListInstance>();
  useEffect(() => void (top.current = () => list.current?.scrollToOffset({ offset: 0, animated: true })), [top, list]);
  // A list longer than the page goes on under the "+": there it is a circle without its words, and covers no name.
  const [tall, setTall] = useState({ list: 0, page: 1 });
  const keep = (y: number, n = count) => {
    if (places.size > 150) places.clear();
    places.set(path, { y, count: n });
  };
  const cut = rows.length > count + 1, seen = cut ? rows.slice(0, count) : rows;
  // On a tablet the rows stand in two or three columns, each on a line of its own.
  const wide = useWindowDimensions().width, columns = columnsOf(wide, rows.length), cell = { width: Math.floor(wide / columns) };
  // (A section's own page is its head already.)
  const facts = over && more?.length ? more : null, empty = state === "ready" && !!level.empty && !level.nodes.some((n) => !n.keep);
  const line = !!facts || side.length > 0 || rows.length > 0 || state === "loading";
  return (
    <>
      <Head title={node.label || "…"} over={over} node={node} tone={node.tone ?? Math.max(0, tone)} line={line} onBack={onUp}>
        {find && <HeadButton kind="find" label={find.label} onPress={() => find.press?.()} />}
        {onUp ? node.mark && <HeadButton kind="star" on={node.mark.on} label={node.mark.tip} onPress={node.mark.press} /> : bits?.controls}
      </Head>
      {!onUp && bits?.notices}
      <RestingHand key={columns} view={list} from={was.y}>
        <FlatList
          ref={list}
          numColumns={columns}
          data={seen}
          keyExtractor={(n) => n.key}
          renderItem={({ item, index }) => {
            // Its line goes on to the next one in its column, or (under the first) to "more".
            const last = index + columns >= seen.length && !(cut && index % columns === 0), row = <Row node={item} tone={item.tone ?? index} last={last} takes={takes} onOpen={onOpen} onHold={onHold} />;
            return columns > 1 ? <View style={cell}>{row}</View> : row;
          }}
          ListHeaderComponent={
            <>
              {facts && <Facts node={node} facts={facts} on={side.length + rows.length > 0} />}
              <Branch nodes={side} on={rows.length > 0} onOpen={onOpen} onHold={onHold} />
              {takes && rows.some((n) => n.finish) && <Hint />}
              {empty && (
                <View>
                  {rows.length > 0 && <Piece />}
                  <Text maxFontSizeMultiplier={LARGEST} style={[s.empty, halo(theme), { color: c.muted }]}>{level.empty}</Text>
                </View>
              )}
              {rows.length > 0 && columns > 1 && <Fork columns={columns} cell={cell.width} />}
              {state === "loading" && !rows.length && <Waiting />}
              {state === "error" && (
                <View style={s.failed}>
                  <Text accessibilityRole="alert" maxFontSizeMultiplier={LARGEST} style={[s.empty, { color: c.muted, paddingVertical: 0 }]}>{tr("تعذّر التحميل.", "It could not be loaded.")}</Text>
                  {level.retry && <Main label={tr("أعد المحاولة", "Try again")} onPress={level.retry} />}
                </View>
              )}
            </>
          }
          ListFooterComponent={
            !cut ? undefined : (
              <Row
                node={{ key: "~more", label: tr("أظهر المزيد", "Show more"), note: tr(`تراها ${count} من ${rows.length}`, `${count} of ${rows.length} shown`), look: "add", face: "…" }}
                tone={0}
                last
                onHold={nowhere}
                onOpen={() => {
                  setCount((n) => n + PAGE);
                  keep(places.get(path)?.y ?? 0, count + PAGE);
                }}
              />
            )
          }
          contentContainerStyle={{ paddingBottom: adds.length ? NEW : 24 }}
          onContentSizeChange={(_, h) => setTall((t) => (t.list === h ? t : { ...t, list: h }))}
          onLayout={(e) => {
            const h = e.nativeEvent.layout.height;
            setTall((t) => (t.page === h ? t : { ...t, page: h }));
          }}
          contentOffset={{ x: 0, y: was.y }}
          onScroll={(e) => keep(e.nativeEvent.contentOffset.y)}
          scrollEventThrottle={64}
          initialNumToRender={Math.max(11, Math.min(40, Math.ceil(was.y / 70) + 11))}
          windowSize={7}
          refreshControl={again}
          style={s.fill}
        />
      </RestingHand>
      {adds.length > 0 && <New adds={adds} small={tall.list > tall.page + 4} onOpen={onOpen} />}
    </>
  );
});

/** The line goes aside to the other columns of a tablet. */
function Fork({ columns, cell }: { columns: number; cell: number }) {
  const color = useTheme().c.ndInk, rtl = useFmt().lang === "ar";
  return (
    <View pointerEvents="none" style={s.fork}>
      <Piece />
      <View style={[s.forkOut, rtl ? s.forkLeft : s.forkRight, { borderColor: color, width: (columns - 1) * cell + THICK }]} />
      {columns > 2 && <View style={[s.forkDown, { backgroundColor: color, start: LINE_X + cell - THICK / 2 }]} />}
    </View>
  );
}

/** What a finger can do with a row, said once: nothing on the page shows it. */
const HINT = "p3.app.hint.rows";
function Hint() {
  const { tr } = useFmt(), { c } = useTheme(), [on, setOn] = useState(() => !localStorage.getItem(HINT));
  if (!on) return null;
  return (
    <View>
      <Piece />
      <View style={[s.hint, { borderColor: c.lineStrong }]}>
        <Text maxFontSizeMultiplier={LARGEST} style={[s.hintWords, { color: c.text }]}>{tr("اسحب الصف جانباً لتكمله، واضغط عليه مطوّلاً لترى تفاصيله.", "Pull a row aside to complete it. Hold it to see its details.")}</Text>
        <Pressable
          accessibilityRole="button"
          hitSlop={8}
          onPress={() => {
            tap();
            localStorage.setItem(HINT, "1");
            setOn(false);
          }}
          style={({ pressed }) => [s.hintDone, pressed && { backgroundColor: c.chip }]}
        >
          <Text maxFontSizeMultiplier={LARGEST} style={[s.hintWords, { color: c.text, fontWeight: "600" }]}>{tr("فهمت", "Got it")}</Text>
        </Pressable>
      </View>
    </View>
  );
}

/** What the open one is, in a few facts beside its circle. */
function Facts({ node, facts, on }: { node: MapNode; facts: NonNullable<MapNode["more"]>; on: boolean }) {
  const { c } = useTheme(), tablet = useTablet(), plain: MapNode = { ...node, mark: undefined, badge: undefined, leads: undefined };
  return (
    <View style={[s.facts, { maxWidth: READ }]}>
      <Piece bottom={on ? 0 : "50%"} />
      <OnLine>
        <Ball node={plain} size={62} tone={node.tone ?? 0} up down={on} />
      </OnLine>
      <View style={s.factList}>
        {facts.map((m) => (
          <View key={m.label} style={s.fact}>
            <Text maxFontSizeMultiplier={LARGEST} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[s.factName, tablet && s.factNameBig, { color: c.muted }]}>{m.label}</Text>
            <Text maxFontSizeMultiplier={LARGEST} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78} style={[s.factValue, tablet && s.factValueBig, { color: m.bad ? c.danger : c.text }]}>{m.value}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/** What makes something new, in the corner under the thumb: its name when it is one, a list when there are several. */
function New({ adds, small, onOpen }: { adds: MapNode[]; small: boolean; onOpen: PageProps["onOpen"] }) {
  const { tr } = useFmt(), one = adds.length === 1 ? adds[0] : null;
  return (
    <View pointerEvents="box-none" style={s.new}>
      <Main
        small={small}
        icon={one?.face ?? <Plus />}
        label={one ? one.label : tr("جديد", "New")}
        onPress={() => (one ? onOpen(one, 0) : void menu({ title: tr("جديد", "New"), items: adds.map((n) => ({ label: n.label, icon: Plus as never, onPress: () => onOpen(n, 0) })) }))}
      />
    </View>
  );
}

function Main({ label, icon, small, onPress }: { label: string; icon?: ReactNode; small?: boolean; onPress: () => void }) {
  const theme = useTheme(), { c } = theme;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => [s.main, small && s.small, { backgroundColor: pressed ? c.accentHover : c.accent, borderColor: c.bg }]}
    >
      {icon && <Face face={icon} ink={c.onAccent} icon={small ? 23 : 19} text={14} person={22} theme={theme} />}
      {!small && <Text maxFontSizeMultiplier={LARGEST} numberOfLines={1} style={[s.mainWords, { color: c.onAccent }]}>{label}</Text>}
    </Pressable>
  );
}

/** The rows that are on their way. */
function Waiting() {
  const { c } = useTheme();
  return (
    <View importantForAccessibility="no-hide-descendants">
      {[0.62, 0.44, 0.7, 0.5, 0.58].map((w, i, all) => (
        <View key={i} style={s.waits}>
          <Piece bottom={i === all.length - 1 ? "50%" : 0} />
          <OnLine>
            <View style={[s.waitDisc, { backgroundColor: c.ndSoft }]} />
          </OnLine>
          <View style={{ flex: 1, gap: 7 }}>
            <View style={{ width: `${w * 100}%`, height: 12, borderRadius: 6, backgroundColor: c.chip }} />
            <View style={{ width: `${w * 60}%`, height: 9, borderRadius: 5, backgroundColor: c.chip }} />
          </View>
        </View>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1 },
  pages: { flex: 1, overflow: "hidden" },
  page: { flex: 1 },
  home: { paddingTop: 2, paddingBottom: 24 },
  now: { marginBottom: 6 },
  invites: { paddingHorizontal: 16, paddingBottom: 10 },
  empty: { fontFamily: FONT, fontWeight: "400", fontSize: 14, lineHeight: 22, paddingStart: WORDS_X, paddingEnd: 24, paddingVertical: 14 },
  failed: { alignItems: "flex-start", gap: 12, paddingVertical: 18, paddingStart: 0 },
  facts: { flexDirection: "row", alignItems: "center", paddingVertical: 10 },
  factList: { flex: 1, flexDirection: "row", flexWrap: "wrap", rowGap: 8, paddingEnd: 8 },
  fact: { width: "33.3%", paddingEnd: 8 },
  factName: { fontFamily: FONT, fontWeight: "400", fontSize: 11.5, lineHeight: 16 },
  factValue: { fontFamily: FONT, fontWeight: "600", fontSize: 13.5, lineHeight: 20 },
  fork: { height: 22 },
  forkOut: { position: "absolute", start: LINE_X - THICK / 2, top: 6, bottom: 0, borderTopWidth: THICK },
  // (By their real sides: a border's "end" is at the right in Arabic too, and the last column had no line.)
  forkRight: { borderRightWidth: THICK, borderTopRightRadius: 14 },
  forkLeft: { borderLeftWidth: THICK, borderTopLeftRadius: 14 },
  forkDown: { position: "absolute", top: 6, bottom: 0, width: THICK },
  hint: { flexDirection: "row", alignItems: "center", marginStart: WORDS_X - 4, marginEnd: 16, marginTop: 8, marginBottom: 8, borderWidth: 1, borderRadius: 16, paddingStart: 14, paddingEnd: 4 },
  factNameBig: { fontSize: 13, lineHeight: 18 },
  factValueBig: { fontSize: 15.5, lineHeight: 22 },
  hintWords: { fontFamily: FONT, fontWeight: "400", fontSize: 12.5, lineHeight: 19, flexShrink: 1, paddingVertical: 8 },
  hintDone: { minHeight: 44, paddingHorizontal: 12, borderRadius: 14, justifyContent: "center" },
  new: { position: "absolute", bottom: 14, end: 14 },
  main: { minHeight: 50, borderRadius: 25, paddingHorizontal: 18, flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 3 },
  small: { width: 58, height: 58, borderRadius: 29, paddingHorizontal: 0, justifyContent: "center" },
  mainWords: { fontFamily: FONT, fontWeight: "600", fontSize: 14, lineHeight: 20 },
  waits: { minHeight: 70, flexDirection: "row", alignItems: "center", paddingEnd: 16 },
  waitDisc: { width: 50, height: 50, borderRadius: 25, marginVertical: 10 },
});
