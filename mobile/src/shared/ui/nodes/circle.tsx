// One circle of the map, as views: its body with what it holds, and its words beside it. React draws it once for what it
// is; where it stands and how large it is this moment comes from the thread that draws (stage.ts), and only moves and
// scales it. Fingers are not taken here but on the map (hand.ts); a screen reader finds each circle as a link or a button.
import { Check, Plus } from "lucide-react";
import { isValidElement, memo, use, useMemo, type ReactElement, type ReactNode } from "react";
import { Image, StyleSheet, View, type AccessibilityActionEvent, type TextStyle } from "react-native";
import Animated, { useAnimatedStyle, type SharedValue } from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import { boxHere, HereCtx, kindOf, pictureOf } from "@/html";
import type { Look } from "@/shared/lib/look";
import { useStatusOf, type PresenceStatus } from "@/shared/lib/presence";
import { blur } from "@/shared/theme/blur";
import { Text } from "@/shared/theme/text";
import { mix, themeOf, type Theme } from "@/shared/theme/theme";
import { FONT } from "@/shared/theme/tw";
import type { MapNode } from "@web/shared/ui/nodes/node-map";
import { NAME, NOTE } from "./arrange";
import { Disc, MOON, R } from "./disc";
import { Line, LOWER, plateOf, Star } from "./priority";
import type { Role } from "./engine";
import type { Spot } from "./stage";
import { inCircle, widthOf } from "./words";

/** The map's own view reaches so far on each side of its middle: a screen reader leaves out what stands beyond a view. */
export const SPAN = 2400;

export interface CircleProps {
  node: MapNode;
  role: Role;
  kid: boolean;
  root: boolean;
  tone: number | undefined;
  at: SharedValue<Spot>;
  /** Its size at rest, and the room of its words. */
  r: number;
  w: number;
  lines: number;
  /** Its name with the break between its lines (words.ts). */
  text?: string;
  up: boolean;
  look: Look;
  mirror: boolean;
  /** A window stands over the map: the open circle is small and only shows its face. */
  over: boolean;
  /** It is in the hand: before all the others. */
  lifted: boolean;
  /** A screen reader can come to it. */
  reach: boolean;
  details: string;
  onPress: (path: string) => void;
  onDetails: (path: string) => void;
  path: string;
}

export const Circle = memo(function Circle(p: CircleProps) {
  const { node, role, kid, root, tone, at, r, w, lines, text = p.node.label, up, look, mirror, over, lifted, reach, path } = p;
  const theme = themeOf(look, "page"), { c } = theme;
  const hub = role === "hub", dot = role === "dot", past = role === "past";
  // The cells of the city are drawn with their tracks: here only what is in them.
  const cell = look === "cyberpunk" && !hub && !past;
  const { mark } = node, marked = !!mark?.on && !dot, plate = marked ? plateOf(theme) : null;
  // Clear of what is drawn round the circle: its mark, or the ring of a button in Noir.
  const low = marked ? LOWER : look === "noir" ? 7 : 0;

  const disc = useAnimatedStyle(() => {
    const s = at.value;
    return { opacity: s.s > 0.4 ? s.f : 0, transform: [{ translateX: SPAN + s.x - R }, { translateY: SPAN + s.y - R }, { scale: Math.max(0.001, s.s / R) }] };
  });
  const words = useAnimatedStyle(() => {
    const s = at.value;
    return past
      ? { opacity: s.o * s.f, transform: [{ translateX: SPAN + s.x + s.s + 33 }, { translateY: SPAN + s.y - 20 }] }
      : { opacity: s.o * s.f, transform: [{ translateX: SPAN + s.x - BOX / 2 }, { translateY: SPAN + (up ? s.y - s.s - 5 - low - HIGH : s.y + s.s + 5 + low) }] };
  });

  const said = [node.label, root ? undefined : node.note, node.hint ?? (node.badge ? String(node.badge) : undefined)].filter(Boolean).join("، ");
  const act = (e: AccessibilityActionEvent) => (e.nativeEvent.actionName === "details" ? p.onDetails(path) : e.nativeEvent.actionName === "mark" ? mark?.press() : p.onPress(path));

  return (
    <>
      <Animated.View
        // New ones come out from behind the one they belong to.
        style={[s.disc, { zIndex: lifted ? 6 : hub ? 4 : past ? 3 : kid || dot ? 1 : 2 }, disc]}
        accessible={reach}
        importantForAccessibility={reach ? "yes" : "no-hide-descendants"}
        accessibilityElementsHidden={!reach}
        accessibilityRole={node.checked !== undefined ? "checkbox" : node.href ? "link" : "button"}
        accessibilityLabel={said}
        accessibilityState={{ checked: node.checked, expanded: hub || past ? true : undefined, selected: hub || undefined, disabled: !node.press && !node.href && !hub ? true : undefined }}
        accessibilityActions={[{ name: "activate" }, { name: "details", label: p.details }, ...(mark ? [{ name: "mark", label: mark.tip }] : [])]}
        onAccessibilityAction={act}
        testID={`node:${path}`}
      >
        {dot ? !cell && <View style={[s.dot, { backgroundColor: paintOf(node, theme, tone, hub).bg }]} /> : <Body node={node} hub={hub} past={past} kid={kid} root={root} tone={tone} r={r} look={look} mirror={mirror} over={over} cell={cell} />}
      </Animated.View>
      {!hub && !dot && !kid && (
        <Animated.View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={[past ? s.beside : up ? s.over : s.under, { zIndex: lifted ? 7 : 5 }, words]}>
          {/* One width for the name and its edge, with room to spare: the phone breaks neither of them. */}
          <View style={plate ? plate.box : !past && { width: w + 14 }}>
            {!plate && theme.world && EDGES.map((edge) => (
              <Text key={edge} maxFontSizeMultiplier={1.3} numberOfLines={past ? 2 : lines || 2} style={[s.name, s.edge, !past && { textAlign: "center" }, { color: c.bg, textShadowColor: c.bg, textShadowRadius: blur(edge) }]}>
                {text}
              </Text>
            ))}
            <Text maxFontSizeMultiplier={1.3} numberOfLines={past ? 2 : lines || 2} style={[s.name, past ? { width: 104 } : { maxWidth: marked ? w : undefined, textAlign: "center" }, plate ? plate.words : [halo(theme), { color: c.text }]]}>
              {text}
            </Text>
          </View>
          {!!node.note && !past && (
            <Text maxFontSizeMultiplier={1.3} numberOfLines={1} style={[s.note, { maxWidth: w + 8, color: c.muted }, halo(theme)]}>
              {node.note}
            </Text>
          )}
        </Animated.View>
      )}
    </>
  );
});

/** Its colour, and the colour of what is written in it. */
export function paintOf(node: Pick<MapNode, "look">, { c, look }: Theme, tone: number | undefined, big: boolean) {
  // The open one is the moon there, whatever its colour is.
  if (big && look === "noir") return { own: { bg: MOON, ink: "#14110a" }, bg: MOON, ink: "#14110a" };
  const own = tone === undefined || !c.tones.length ? { bg: c.accent, ink: c.onAccent } : c.tones[tone % c.tones.length];
  return { own, bg: big || !node.look ? own.bg : node.look === "add" ? c.bg : node.look === "todo" ? c.card : c.ndSoft, ink: big || !node.look ? own.ink : c.text };
}

/** All that is in a circle and on its edge, in the size it is drawn in (R). `r`: its size on the screen. `cell`: the city draws its body. `line`: on a phone's line. */
export function Body({ node, hub, past = false, kid = false, root = false, tone, r, look, mirror, over = false, cell = false, line = false }: { node: MapNode; hub: boolean; past?: boolean; kid?: boolean; root?: boolean; tone: number | undefined; r: number; look: Look; mirror: boolean; over?: boolean; cell?: boolean; line?: boolean }) {
  const theme = themeOf(look, "page"), { c } = theme, k = R / r, { own, bg, ink: plain } = paintOf(node, theme, tone, hub), { mark } = node, marked = !!mark?.on;
  const kind = root && look === "iraq" && hub ? "flag" : hub || (!node.look && !cell) ? "full" : cell && !node.photo ? "none" : node.look === "add" ? "add" : node.look === "todo" ? "todo" : node.look === "done" ? "plain" : "full";
  const ink = cell ? (node.look === "done" ? c.text : own.bg) : plain;
  const face = node.look === "add" && node.face === undefined ? <Plus /> : (node.look === "todo" || node.look === "done") && node.checked !== undefined ? node.checked && <Check /> : node.face;
  const faced = face !== undefined && face !== null && face !== false;
  return (
    <>
      {marked && <Line k={k} past={past} theme={theme} />}
      <Disc look={look} bg={bg} ink={ink} k={k} kind={kind} ring={past ? undefined : node.ring} thin={hub} mirror={mirror} />
      {hub ? <Open node={node} face={faced ? face : null} root={root} r={r} k={k} ink={ink} flag={kind === "flag"} over={over} theme={theme} /> : faced && <Face face={face} ink={ink} bold={node.look === "done"} icon={0.82 * R} text={(kid ? 10.5 : Math.min(18, Math.max(12, r * 0.46))) * k} person={(kid ? 1.8 : 1.62) * R} theme={theme} />}
      {node.alert && <View style={[s.alert, { width: 15.2 * k, height: 15.2 * k, borderRadius: 7.6 * k, borderWidth: 3 * k, borderColor: c.bg, backgroundColor: c.danger, top: 0.292 * R - 8.8 * k, [mirror ? "left" : "right"]: 0.292 * R - 8.8 * k }]} />}
      {/* The second one first: the one chosen first stands in front of them. */}
      {!past && node.leads?.map((face, i) => <Lead key={i} face={face} at={i ? (line ? "under" : "beside") : "edge"} size={Math.min(36, Math.max(24, r * 0.78)) * k} edge={3 * k} mirror={mirror} ink={ink} theme={theme} />).reverse()}
      {mark && (hub || (marked && !past)) && <Star on={mark.on} k={k} mirror={mirror} theme={theme} />}
      {node.person !== undefined && !hub && !kid && <Status id={node.person} size={Math.min(16, Math.max(9.9, r * 0.36)) * k} edge={c.bg} mirror={mirror} k={k} />}
      {!!node.badge && (
        <View style={[s.badge, { left: 1.35 * R, top: -0.15 * R, height: 27.6 * k, minWidth: 27.6 * k, borderRadius: 14 * k, borderWidth: 3 * k, borderColor: c.bg, backgroundColor: c.bg }]}>
          <View style={[s.count, { minWidth: 21.6 * k, height: 21.6 * k, borderRadius: 11 * k, borderWidth: 1.5 * k, borderColor: c.text, backgroundColor: c.card, paddingHorizontal: 4 * k }]}>
            <Text allowFontScaling={false} style={[s.number, { fontSize: 12 * k, lineHeight: 16 * k, color: c.text }]}>
              {node.badge > 99 ? "99+" : node.badge}
            </Text>
          </View>
        </View>
      )}
    </>
  );
}

/** The words' own box: wide enough for any of them, so that their middle is always the circle's. */
const BOX = 190, HIGH = 70;

/** On a picture the words have an edge in the page's colour; on a plain page, and on a window's paper, nothing is behind them. */
const halos = new Map<Theme, TextStyle>();
export function halo(theme: Theme): TextStyle {
  const { world, on, c } = theme;
  let own = halos.get(theme);
  if (!own) halos.set(theme, (own = world && on === "page" ? { textShadowColor: c.bg, textShadowRadius: blur(7), textShadowOffset: { width: 0, height: 0 } } : {}));
  return own;
}

/** A name can stand on a lion or on a lantern: the website gives it seven shadows on top of each other. The phone has one for
 *  each text, so the name is written once more under itself. */
const EDGES = [3];

const isPerson = (face: ReactNode) => isValidElement(face) && !!(face as ReactElement<Within>).props.className?.includes("nd-person");

/** The open one: what it is, written inside it. */
function Open({ node, face, root, r, k, ink, flag, over, theme }: { node: MapNode; face: ReactNode; root: boolean; r: number; k: number; ink: string; flag: boolean; over: boolean; theme: Theme }) {
  const most = root ? (flag ? Math.min(24, Math.max(14, r * 0.3)) : Math.min(30, Math.max(17, r * 0.36))) : Math.min(16, Math.max(12, r * 0.235));
  const head = root ? (node.note ? 20 : 0) : face === null ? 0 : (isPerson(face) ? 0.72 : 0.44) * r + 2;
  const { text, size } = useMemo(() => {
    const longest = Math.max(...node.label.split(/\s+/).map((x) => widthOf(x, 1)));
    // The flag has a white band for its name: one line.
    const plain = { text: node.label, size: Math.max(11, Math.min(most, (r * 1.56) / (flag ? widthOf(node.label, 1) : longest))) };
    return flag ? plain : (inCircle(node.label, r, head, most, root ? 12 : 11) ?? plain);
  }, [node.label, r, head, most, root, flag]);
  if (flag)
    return (
      <View style={[s.flag, { paddingTop: 0.2 * R, paddingBottom: 0.17 * R }]}>
        <Text allowFontScaling={false} numberOfLines={1} style={[s.hello, { fontSize: 11.5 * k, lineHeight: 16 * k, color: "#ffffff", opacity: 1 }]}>
          {node.note}
        </Text>
        <Text allowFontScaling={false} numberOfLines={1} style={[s.number, { fontSize: size * k, lineHeight: size * 1.35 * k, color: "#ffffff" }]}>
          {node.label}
        </Text>
      </View>
    );
  return (
    <View style={s.open}>
      {root ? !!node.note && <Text allowFontScaling={false} numberOfLines={1} style={[s.hello, { fontSize: Math.min(14, Math.max(11.5, r * 0.2)) * k, lineHeight: 18 * k, color: ink }]}>{node.note}</Text> : face !== null && <Face face={face} ink={ink} icon={(over ? 0.7 : 0.44) * R} text={(over ? 0.44 : 0.3) * R} person={(over ? 1.2 : 0.72) * R} theme={theme} />}
      {!(over && face !== null) && (
        <Text allowFontScaling={false} numberOfLines={3} style={[s.number, { width: r * 1.94 * k, fontSize: size * k, lineHeight: size * 1.3 * k, color: ink }]}>
          {text}
        </Text>
      )}
    </View>
  );
}

interface Within {
  className?: string;
  children?: ReactNode;
  src?: string;
}

/** What a circle holds: a number or a word, an icon, someone's picture, or whatever else it is given. */
export function Face({ face, ink, icon, text, person, bold, theme }: { face: ReactNode; ink: string; icon: number; text: number; person: number; bold?: boolean; theme: Theme }) {
  if (typeof face === "string" || typeof face === "number") {
    const room = 1.62 * R, long = widthOf(String(face), 1) * 1.05;
    return (
      <Text allowFontScaling={false} numberOfLines={1} style={[s.number, { fontSize: Math.min(text, room / Math.max(1, long)), lineHeight: text * 1.36, color: ink }]}>
        {face}
      </Text>
    );
  }
  return <Inside face={face} ink={ink} icon={icon} person={person} bold={bold} theme={theme} />;
}

function Inside({ face, ink, icon, person, bold, theme }: { face: ReactNode; ink: string; icon: number; person: number; bold?: boolean; theme: Theme }) {
  const page = use(HereCtx);
  const el = isValidElement(face) ? (face as ReactElement<Within>) : null, kind = el?.props.className ?? "";
  if (kind.includes("nd-person")) {
    // A person: their picture, or the first letter of their name on their own colour.
    const inner = el!.props.children, picture = isValidElement(inner) ? (inner as ReactElement<Within>).props.src : undefined;
    const pair = theme.c.av[Number(/--av-(\d)\)/.exec(kind)?.[1] ?? 1) - 1] ?? theme.c.av[0], round = { width: person, height: person, borderRadius: person / 2 };
    return (
      <View style={[s.person, round, { backgroundColor: pair.bg }]}>
        {picture ? (
          <Image source={pictureOf(picture) ?? undefined} style={round} />
        ) : (
          <Text allowFontScaling={false} style={[s.number, { fontSize: person * 0.43, lineHeight: person * 0.6, color: pair.ink }]}>
            {typeof inner === "string" ? inner : null}
          </Text>
        )}
      </View>
    );
  }
  // An icon, or anything else of the website: it stands in the page's own styles for a circle's face (app/nodes.css),
  // which give it the colour and the size.
  if (!page) return face;
  const disc = kindOf(page.kind, "span", { className: "nd-disc", "data-look": bold ? "done" : undefined, style: { color: ink, "--r": `${Math.round((icon / 0.82) * 10) / 10}px` } });
  return (
    <View style={{ minWidth: icon, minHeight: icon, alignItems: "center", justifyContent: "center" }}>
      <HereCtx value={boxHere(kindOf(disc, "span", { className: "nd-face" }))}>{face}</HereCtx>
    </View>
  );
}

/** Where a picture stands on the edge, from its top and its side in parts of the circle's radius (nodes.css). */
const EDGE = 0.292;
/** Who answers for it: their small round picture on its edge. The second one's is beside the first, outside the circle; on a
    phone's line there is no room outside (the screen ends there), so it has the lower corner of the same side. */
function Lead({ face, at, size, edge, mirror, ink, theme }: { face: ReactNode; at: "edge" | "beside" | "under"; size: number; edge: number; mirror: boolean; ink: string; theme: Theme }) {
  const all = size + edge * 2;
  return (
    <View style={{ position: "absolute", top: (at === "under" ? 2 - EDGE : EDGE) * R - all / 2, [mirror ? "right" : "left"]: EDGE * R - all / 2 - (at === "beside" ? size * 0.9 : 0), width: all, height: all, borderRadius: all / 2, backgroundColor: theme.c.bg, alignItems: "center", justifyContent: "center" }}>
      <Inside face={face} ink={ink} icon={size * 0.5} person={size} theme={theme} />
    </View>
  );
}

// The four shapes of presence-mark.tsx: a full circle, a crescent, a circle with a line cut out, a ring.
const SHAPE: Record<PresenceStatus, [color: string, path: string]> = {
  online: ["#23a55a", "M5 0a5 5 0 1 1 0 10a5 5 0 1 1 0-10z"],
  idle: ["#e0a020", "M5.49.02a5 5 0 1 1-5.47 5.47A3.9 3.9 0 0 0 5.49.02z"],
  dnd: ["#e5383f", "M5 0a5 5 0 1 1 0 10a5 5 0 1 1 0-10zM3 3.9a1.1 1.1 0 0 0 0 2.2h4a1.1 1.1 0 0 0 0-2.2z"],
  offline: ["#80848e", "M5 0a5 5 0 1 1 0 10a5 5 0 1 1 0-10zM5 2.4a2.6 2.6 0 1 0 0 5.2a2.6 2.6 0 1 0 0-5.2z"],
};
/** Whether they are online, on the lower edge of their circle. Nothing while it isn't known. */
function Status({ id, size, edge, mirror, k }: { id: number; size: number; edge: string; mirror: boolean; k: number }) {
  const status = useStatusOf(id);
  if (!status) return null;
  const [color, path] = SHAPE[status], all = size * 1.48, off = 0.292 * R - 9.6 * k;
  return (
    <View style={{ position: "absolute", bottom: off, [mirror ? "left" : "right"]: off, width: all, height: all, borderRadius: all / 2, backgroundColor: edge, alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size} viewBox="0 0 10 10">
        <Path d={path} fillRule="evenodd" fill={color} />
      </Svg>
    </View>
  );
}

/** The colour behind what stands over the map (a note of it, a button). */
export const paperOf = ({ c, world }: Theme) => (world ? mix(c.card, c.bg, 0.5) : c.bg);

const s = StyleSheet.create({
  disc: { position: "absolute", left: 0, top: 0, width: R * 2, height: R * 2, alignItems: "center", justifyContent: "center" },
  dot: { position: "absolute", left: 0, top: 0, width: R * 2, height: R * 2, borderRadius: R },
  open: { alignItems: "center", justifyContent: "center", gap: 2 },
  flag: { position: "absolute", left: 0, top: 0, width: R * 2, height: R * 2, alignItems: "center", justifyContent: "space-between" },
  hello: { fontFamily: FONT, fontWeight: "400", opacity: 0.8, includeFontPadding: false },
  number: { fontFamily: FONT, fontWeight: "600", textAlign: "center", includeFontPadding: false, fontVariant: ["tabular-nums"] },
  person: { alignItems: "center", justifyContent: "center", overflow: "hidden" },
  alert: { position: "absolute" },
  badge: { position: "absolute", alignItems: "center", justifyContent: "center" },
  count: { alignItems: "center", justifyContent: "center" },
  under: { position: "absolute", left: 0, top: 0, width: BOX, alignItems: "center" },
  over: { position: "absolute", left: 0, top: 0, width: BOX, height: HIGH, alignItems: "center", justifyContent: "flex-end" },
  beside: { position: "absolute", left: 0, top: 0, width: 104, height: 40, justifyContent: "center", alignItems: "flex-start" },
  name: { fontFamily: FONT, fontWeight: "600", fontSize: NAME, lineHeight: NAME * 1.32, includeFontPadding: false },
  edge: { position: "absolute", top: 0, left: 0, right: 0, textShadowOffset: { width: 0, height: 0 } },
  note: { fontFamily: FONT, fontWeight: "400", fontSize: NOTE, lineHeight: NOTE * 1.4, includeFontPadding: false, textAlign: "center" },
});
