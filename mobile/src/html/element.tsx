// Draws the website's elements with the phone's own parts. A screen of the website says `<div className="…">`; the app's
// code is compiled so that this comes here (./jsx-runtime.ts), the look comes from the website's own styles
// (./css/compute.ts), and what is put on the screen is a native view or a native line of text. There is no web page inside.
//
// Three things the browser does and React Native doesn't are done here: words among boxes are gathered into lines of text,
// `display: grid` becomes rows with widths, and what scrolls becomes a ScrollView.
import { Children, Component, Fragment, cloneElement, createContext, isValidElement, use, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentRef, type Context, type ReactElement, type ReactNode, type Ref } from "react";
import { AccessibilityInfo, PixelRatio, Pressable, ScrollView, Text, unstable_NativeText as NativeText, unstable_NativeView as NativeView, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import TextAncestor from "react-native/Libraries/Text/TextAncestorContext";
import Animated, { useAnimatedRef } from "react-native-reanimated";
import type { Style, Track } from "./css/compute";
import { theSheet } from "./css/compute";
import { useAtEnd } from "./at-end";
import { Beside } from "./beside";
import { lift, whileMoving } from "./dom";
import { click, elementAt, longPress, makeEvent, movedSince, send, touchAt } from "./events";
import { footed } from "./css/feet";
import { sideOrKept } from "./css/side";
import { asksPlace, kindOf, wordsOf, type Extra, type Kind, type Props } from "./kinds";
import { motionOf } from "./motion";
import { Under } from "./skin";
import { Follow, ScrollsCtx, useScrolls, useSticky } from "./sticky";
import { asWide, isNamed, isPlace, isWide, slopOf, wideIn } from "./wide";
import { RestingHand } from "@/shared/phone/resting-hand";
import { onScrollHeld, scrollIsHeld } from "@/shared/phone/touches";

export interface Cell {
  /** The width of one column, all of them, and the gap between. */
  w?: number;
  all?: number;
  gap?: number;
  /** A column that takes what is left, or that is as wide as what is in it. */
  grow?: number;
  auto?: boolean;
  least?: number;
  /** No other column takes what is left. */
  only?: boolean;
}
/** What an element knows of where it stands. */
export interface Here {
  kind: Kind;
  /** Inside a line of text. */
  text: boolean;
  cell?: Cell;
  /** Asked of what a component draws in a grid: how it wants to stand there (only its look knows). */
  tell?: (own: Kind) => void;
}
export const HereCtx = createContext<Here>(null as unknown as Here);
const InText = TextAncestor as unknown as Context<boolean>;

type Memo = Kind & { asBox?: Here; asText?: Here; asks?: Map<string, number>; line?: Style; both?: Style; anon?: Style; outer?: Style; inner?: Style; cells?: Map<string, Style>; rooms?: Map<number, Kind>; inText?: Style; inWords?: Style; free?: boolean; parts?: Map<unknown, Kind>; wide?: object };
export const boxHere = (k: Kind): Here => ((k as Memo).asBox ??= { kind: k, text: false });
const textHere = (k: Kind): Here => ((k as Memo).asText ??= { kind: k, text: true });

export type Tagged = ((props: Props) => ReactNode) & { tag: string };
type El = ReactElement<Props, Tagged | typeof Fragment | string>;

/* ── States that the look asks about ── */
const askedStates = new Map<string, readonly string[]>();
const NOTHING: readonly string[] = [];
export function statesAsked(tag: string, className: unknown): readonly string[] {
  const key = `${tag}.${(className as string) ?? ""}`;
  let list = askedStates.get(key);
  if (!list) {
    const words = wordsOf(className);
    list = Object.entries(theSheet().states).filter(([, who]) => who[tag] || words.some((w) => who[w])).map(([s]) => s);
    askedStates.set(key, list.length ? list : (list = NOTHING));
  }
  return list;
}
/** Is there one like this among the elements written inside? (Those that a component draws are not seen.) */
function holds(node: unknown, is: (el: El) => boolean, depth = 0): boolean {
  if (Array.isArray(node)) return node.some((n) => holds(n, is, depth));
  if (!isValidElement(node)) return false;
  const el = node as El;
  return is(el) || (depth < 7 && holds(el.props.children, is, depth + 1));
}
const IS: Record<string, (el: El) => boolean> = {
  "has(:checked)": (el) => !!(el.props.checked ?? el.props.defaultChecked),
  "has(:disabled)": (el) => !!el.props.disabled,
  "has(.me-top)": (el) => wordsOf(el.props.className).includes("me-top"),
  "has(.door-wrong)": (el) => wordsOf(el.props.className).includes("door-wrong"),
  "has(> kbd)": (el) => (el.type as Tagged).tag === "kbd",
};
/** Components whose own box has a class that a `:has(> …)` asks for: said at the app's start (their inside is not seen here). */
const drawnBy = new WeakMap<object, string>();
export const drawsClass = (component: object, name: string) => void drawnBy.set(component, name);
/** `:has(> .name)`: among the elements right in it. */
function hasChild(node: unknown, name: string): boolean {
  if (Array.isArray(node)) return node.some((n) => hasChild(n, name));
  if (!isValidElement(node)) return false;
  const el = node as El;
  if (el.type === Fragment) return hasChild(el.props.children, name);
  return drawnBy.get(el.type as unknown as object) === name || ((el.type as Tagged).tag !== undefined && wordsOf(el.props.className).includes(name));
}
export function statesOf(tag: string, props: Props, live?: readonly string[]): readonly string[] {
  const asked = statesAsked(tag, props.className);
  let out: string[] | null = null;
  if (props.disabled) (out ??= []).push("disabled");
  for (const s of asked) {
    if (s === "disabled") continue;
    if (s === "empty" ? !someone(props.children) : s === "open" ? !!props.open : s in IS ? holds(props.children, IS[s]) : s.startsWith("has(> .") ? hasChild(props.children, s.slice("has(> .".length, -1)) : !!live?.includes(s)) (out ??= []).push(s);
  }
  return out ?? NOTHING;
}
const someone = (n: unknown): boolean => (Array.isArray(n) ? n.some(someone) : n !== null && n !== undefined && n !== false && n !== true && n !== "");

/* ── Its place among its brothers ── */
interface Fiber {
  type: unknown;
  elementType: unknown;
  index: number;
  return: Fiber | null;
  child: Fiber | null;
  sibling: Fiber | null;
  alternate: Fiber | null;
  pendingProps: unknown;
  memoizedProps: unknown;
}
const tagOfFiber = (f: Fiber) => (typeof f.type === "function" ? (f.type as Partial<Tagged>).tag : undefined);
/** The elements that this part of the tree draws at its top: itself, or the first ones its component drew. */
function tops(f: Fiber, out: { tag: string; props: Props }[]) {
  const tag = tagOfFiber(f);
  if (tag) return void out.push({ tag, props: (f.pendingProps ?? f.memoizedProps) as Props });
  for (let c = f.child; c; c = c.sibling) tops(c, out);
}
/** An element or a component that may draw one; not a box or a line that this file added. */
const isElement = (c: Fiber): boolean => (typeof c.type === "function" && c.type !== GridRow ? c.type !== NativeView && c.type !== Text : c.child !== null && isElement(c.child));
/** 1–12 as it is; further on only what counting by two, three or six can tell, so a long list has few kinds. */
const round = (at: number) => (at <= 12 ? at : 7 + ((at - 7) % 6));

/** Finds the place of an element whose look asks for it, by walking React's own tree. */
class Placed extends Component<{ tag: string; props: Props; here: Here; need: number; more?: readonly string[]; drawn?: (k: Kind) => ReactNode }> {
  render() {
    const { tag, props, here, need, more, drawn } = this.props;
    let f = (this as unknown as { _reactInternals: Fiber })._reactInternals;
    if (f.pendingProps !== this.props && f.alternate?.pendingProps === this.props) f = f.alternate;
    const before: { tag: string; props: Props }[] = [];
    let at = 1, last = true;
    // The element itself (the function that asked for this), then up to the one it stands in: at each step, through
    // components, lists and contexts, the brothers before and after.
    let me: Fiber | null = f.return;
    while (me && !tagOfFiber(me)) me = me.return;
    for (let up = me; up; up = up.return) {
      const parent = up.return;
      if (!parent) break;
      let seen = false;
      const mine: { tag: string; props: Props }[] = [];
      for (let c = parent.child; c; c = c.sibling) {
        if (c === up || c === up.alternate) {
          seen = true;
          continue;
        }
        if (seen) {
          if (last && isElement(c)) last = false;
        } else tops(c, mine);
      }
      at += mine.length;
      before.unshift(...mine);
      if (tagOfFiber(parent)) break;
    }
    const extra: Extra = { states: statesOf(tag, props, more), at: round(at), last, before: need & 2 ? before.slice(-4).map((b) => kindOf(here.kind, b.tag, b.props, { states: checkedOf(b) })) : undefined, dir: ownDir(props) };
    const k = kindOf(here.kind, tag, props, extra);
    return drawn ? drawn(k) : paint(tag, props, k, here);
  }
}
const checkedOf = (b: { tag: string; props: Props }) => (b.tag === "input" ? [...(b.props.checked ? ["checked"] : []), ...(b.props.disabled ? ["disabled"] : []), ...(b.props.value ? [] : ["placeholder-shown"])] : undefined);

/** For a shape in a drawing (./svg.tsx): draws it with its kind, after finding its place where its look asks for that. */
export function drawPlaced(tag: string, props: Props, drawn: (k: Kind) => ReactNode): ReactNode {
  const here = use(HereCtx), need = needOf(tag, props, here.kind as Memo) & 3;
  return need ? <Placed tag={tag} props={props} here={here} need={need} drawn={drawn} /> : drawn(kindOf(here.kind, tag, props));
}
/** What the look of an element asks about it: its place (1), the brothers before it (2), a field inside it (4). */
function needOf(tag: string, props: Props, parent: Memo): number {
  const key = props.className ? `${tag}.${props.className}` : tag;
  let need = (parent.asks ??= new Map()).get(key);
  if (need === undefined) {
    need = asksPlace(tag, props, parent);
    if (statesAsked(tag, props.className).includes("focus-within")) need |= 4;
    parent.asks.set(key, need);
  }
  return need;
}

/** A plain element. It has no state of its own: whatever needs some is drawn by a component further down. */
export function draw(tag: string, props: Props): ReactNode {
  const here = use(HereCtx), parent = here.kind as Memo, need = needOf(tag, props, parent);
  if (need & 4) return <FocusBox tag={tag} props={props} here={here} />;
  if (need) return <Placed tag={tag} props={props} here={here} need={need} />;
  const states = props.disabled || statesAsked(tag, props.className).length ? statesOf(tag, props) : NOTHING;
  const dir = ownDir(props);
  return paint(tag, props, kindOf(parent, tag, props, states.length || dir ? { states, dir } : undefined), here);
}

const WITHIN = ["focus-within"];
/** A box that looks different while a field inside it is being written in. */
export const FocusWithin = createContext<((on: boolean) => void) | null>(null);
function FocusBox({ tag, props, here }: { tag: string; props: Props; here: Here }) {
  const [on, setOn] = useState(false), up = use(FocusWithin);
  const tell = useMemo(() => (now: boolean) => (setOn(now), up?.(now)), [up]);
  const need = asksPlace(tag, props, here.kind), more = on ? WITHIN : NOTHING;
  const inner = need ? <Placed tag={tag} props={props} here={here} need={need} more={more} /> : paint(tag, props, kindOf(here.kind, tag, props, { states: statesOf(tag, props, more), dir: ownDir(props) }), here);
  return <FocusWithin value={tell}>{inner}</FocusWithin>;
}

/** `dir="auto"`: the words say it. */
const ownDir = (props: Props) => (props.dir === "auto" ? firstDir(props.children) : undefined);
/** The direction of the first letter that has one. */
export function firstDir(node: unknown): "rtl" | "ltr" | undefined {
  if (typeof node === "string") {
    const m = /[A-Za-z\u00c0-\u024f]|[\u0590-\u08ff\ufb1d-\ufefc]/.exec(node);
    return m ? (m[0] >= "\u0590" ? "rtl" : "ltr") : undefined;
  }
  if (Array.isArray(node)) {
    for (const n of node) {
      const d = firstDir(n);
      if (d) return d;
    }
  } else if (isValidElement(node)) {
    return firstDir(wordsOfOne(node as El));
  }
  return undefined;
}
/** What it says. (<EmojiText text="…"> and <MessageText m={…}>: their words are not their children.) */
function wordsOfOne({ type, props }: El): unknown {
  const said = (type as Partial<Tagged>).tag === undefined ? (props.text ?? (props.m as { body?: unknown } | undefined)?.body) : undefined;
  return typeof said === "string" ? said : props.children;
}

/* ── What is inside: words, boxes, or both ── */
const INLINE_TAGS = new Set("a abbr b bdi bdo cite code data dfn em i kbd label mark q s samp small span strong sub sup time u var output button input select textarea svg img".split(" "));
const LINES = new Set("p h1 h2 h3 h4 h5 h6".split(" "));
interface Inside {
  /** Words; only spaces; boxes that stand in the line; boxes that take a line; drawn by a component, so not known. */
  words: boolean;
  blank: boolean;
  atoms: number;
  boxes: number;
  parts: number;
  /** All the components, known or not. */
  own: number;
}
/* What a component draws is known once it has drawn: bare words (<EmojiText>), a name in a line (<PersonName>), a small
   box in a line (<Avatar>), or a box of its own. Remembered by the component and the class it was given, as the same link
   is a word here and a whole card there. */
type DrawsAs = "bare" | "words" | "atom" | "block";
const seenAs = new WeakMap<object, Map<string, DrawsAs>>();
const isPart = (n: unknown): n is El => isValidElement(n) && typeof (n as El).type !== "string" && (n as El).type !== Fragment && !((n as El).type as Partial<Tagged>).tag;
// (In a row each thing is a box, a link too: kept apart from what it is in a line of words.)
const nameOf = (props: Props | null | undefined, flex: boolean) => `${flex ? "|" : ""}${String(props?.className ?? "")}`;
/** Known before they draw for the first time: components that are only words, wherever they stand (../app/root.tsx). */
const wordy = new WeakSet<object>();
export const drawsWords = (part: object) => void wordy.add(part);
const drawsAs = (n: unknown, flex: boolean): DrawsAs | undefined => (!isPart(n) ? undefined : wordy.has(n.type as unknown as object) ? "bare" : seenAs.get(n.type as unknown as object)?.get(nameOf(n.props, flex)));
/** Looks once at what its components drew; where they belong in one line, it is drawn again as a line. (It stays around
 *  them when they are known: without it they would all be made anew, and lose what they hold.) */
class Learn extends Component<{ kind: Kind; flex: boolean; mixed: boolean; known?: boolean; children: ReactNode }, { seen: boolean }> {
  state = { seen: false };
  componentDidMount() {
    const { kind, flex, mixed, known } = this.props;
    if (known) return;
    let bare = false, inLine = mixed ? 1 : 0;
    const say = (top: Fiber | null, as: DrawsAs) => {
      if (as === "bare") bare = true;
      else if (as !== "block") inLine++;
      if (!top) return;
      const type = top.elementType as object, name = nameOf(top.memoizedProps as Props | null, flex);
      let of = seenAs.get(type);
      if (!of) seenAs.set(type, (of = new Map()));
      // Once a box of its own, always one.
      if (of.get(name) !== "block") of.set(name, as);
    };
    const go = (f: Fiber | null, top: Fiber | null) => {
      for (; f; f = f.sibling) {
        const what = (f as unknown as { tag: number }).tag, tag = tagOfFiber(f);
        if (what === 6) say(top, "bare");
        else if (tag) {
          const props = (f.memoizedProps ?? {}) as Props, k = kindOf(kind, tag, props);
          if (k.layout !== "none") say(top, k.box.position === "absolute" || k.flow === "block" ? "block" : k.flow === "inline" && hasWords(props.children) ? "words" : "atom");
        } else if (what !== 5) go(f.child, top ?? (f.elementType !== null && (typeof f.elementType === "function" || (typeof f.elementType === "object" && "$$typeof" in f.elementType && what !== 10 && what !== 9)) ? f : null));
      }
    };
    go((this as unknown as { _reactInternals: Fiber })._reactInternals.child, null);
    if (bare || (!flex && inLine > 1)) this.setState({ seen: true });
  }
  render() {
    return this.state.seen ? regather(this.props.children, this.props.kind, this.props.flex) : this.props.children;
  }
}
/** In a grid, and where things have an order, each stands in a place of its own. */
const learnt = (n: ReactNode, kind: Kind) => (isPart(n) ? <Learn key={n.key} kind={kind} flex mixed={false} known={drawsAs(n, true) !== undefined}>{n}</Learn> : n);
function look(node: unknown, kind: Kind, out: Inside, flex: boolean) {
  if (node === null || node === undefined || typeof node === "boolean" || node === "") return;
  if (typeof node === "string" || typeof node === "number") {
    if (typeof node === "string" && !node.trim()) out.blank = true;
    else out.words = true;
    return;
  }
  if (Array.isArray(node)) {
    for (const n of node) look(n, kind, out, flex);
    return;
  }
  const { type, props } = node as El;
  if (type === Fragment) return look(props.children, kind, out, flex);
  const tag = (type as Tagged | undefined)?.tag;
  if (tag === undefined) {
    out.own++;
    const as = drawsAs(node, flex);
    if (as === "bare" || (!flex && as === "words")) out.words = true;
    else if (!flex && as === "atom") out.atoms++;
    else if (as === "block") out.boxes++;
    else out.parts++;
    return;
  }
  if (tag === "br") return void (out.words = true);
  if (flex) return void out.boxes++;
  if (!INLINE_TAGS.has(tag) && !(typeof props.className === "string" && props.className.includes("inline"))) return void out.boxes++;
  const k = kindOf(kind, tag, props);
  if (k.layout === "none") return;
  if (k.box.position === "absolute") out.boxes++;
  else if (k.flow === "inline") hasWords(props.children) ? (out.words = true) : out.atoms++;
  else if (k.flow === "atom") out.atoms++;
  else out.boxes++;
}
function hasWords(node: unknown): boolean {
  if (typeof node === "string" || typeof node === "number") return true;
  if (Array.isArray(node)) return node.some(hasWords);
  if (!isValidElement(node)) return false;
  const { type, props } = node as El, tag = (type as Tagged).tag;
  // A component inside <b> or <bdi> draws a name or a number.
  return tag === undefined && type !== Fragment ? true : tag !== "svg" && tag !== "img" && hasWords(props.children);
}

/** Spaces and line ends in the code are one space on the screen, unless the look keeps them. */
function clean(node: ReactNode, kind: Kind): ReactNode {
  const ws = kind.down.whiteSpace;
  if (ws === "pre-wrap" || ws === "pre" || ws === "pre-line" || ws === "break-spaces") return node;
  if (typeof node === "string") return node.includes("\n") || node.includes("  ") ? node.replace(/\s+/g, " ") : node;
  if (Array.isArray(node) && node.some((n) => typeof n === "string" && (n.includes("\n") || n.includes("  ")))) return node.map((n) => clean(n, kind));
  return node;
}
const onlyStrings = (n: unknown): boolean => typeof n !== "object" || n === null || (Array.isArray(n) && n.length < 6 && n.every((x) => typeof x !== "object" || x === null));

const lineStyle = (k: Kind): Style => ((k as Memo).line ??= { ...k.text, writingDirection: k.dir });
const SCALE = 1.15;
/** Each look with room for the feet of its letters (./css/feet.ts). */
const feet = new WeakMap<Style, Style>();

/** A line (or more) of text. */
/** Joined letters are never spaced, as in Chrome (and the phone measures them wrong when they are). */
const JOINED = /[\u0600-\u06ff\u0750-\u077f\ufb50-\ufdff\ufe70-\ufeff]/;
const hasJoined = (n: unknown): boolean => (typeof n === "string" ? JOINED.test(n) : Array.isArray(n) ? n.some(hasJoined) : isValidElement(n) && hasJoined(wordsOfOne(n as El)));
/* Android turns a line by its first letter, whatever the page says. Where that would be the wrong way, a sign that nobody
   sees goes first. (`dir="auto"` asks for the first letter itself.) */
const RTL = "\u200f", LTR = "\u200e";
/** Which way the first letter goes: "" when it is not known here (a component, a name kept whole). */
function firstWay(n: unknown): "rtl" | "ltr" | "" | undefined {
  if (typeof n === "string") return sideOrKept(n);
  if (Array.isArray(n)) {
    for (const x of n) {
      const way = firstWay(x);
      if (way !== undefined) return way;
    }
    return undefined;
  }
  return typeof n === "object" && n !== null ? "" : undefined;
}
/** `dir="auto"`, its own or of the box it is in. */
function byItself(k: Kind): boolean {
  for (let p: Kind | null = k; p; p = p.parent) if (p.attrs?.dir) return p.attrs.dir === "auto";
  return false;
}
function turned(body: ReactNode, k: Kind): ReactNode {
  if (((k as Memo).free ??= byItself(k))) return body;
  const way = firstWay(body);
  // (A line without letters is drawn from the left by Android too.)
  if (way === k.dir || (way === undefined && k.dir === "ltr")) return body;
  const sign = k.dir === "rtl" ? RTL : LTR;
  return typeof body === "string" ? sign + body : typeof body === "number" ? sign + String(body) : [sign, <Fragment key="in">{body}</Fragment>];
}
function lines(k: Kind, look: Style, children: ReactNode, more?: Record<string, unknown>, key?: string, within = k.parent) {
  const said = clean(children, k), body = turned(said, k), spaced = look.letterSpacing as number | undefined;
  // (And letters drawn closer are measured a hair too narrow: a number that may not break would lose its end.)
  let stands = feet.get(look);
  if (!stands) feet.set(look, (stands = footed(look, PixelRatio.get(), within?.layout === "row" && within.box.flexWrap === "wrap" && (look.alignSelf ?? within.box.alignItems) === "center")));
  const style = spaced && (hasJoined(said) || (spaced < 0 && k.lines === 1)) ? { ...stands, letterSpacing: 0 } : stands;
  const { userSelect, ...rest } = style;
  const el = (
    <NativeText key={key} {...more} style={userSelect ? rest : style} selectable={userSelect ? true : undefined} accessible={false} allowFontScaling maxFontSizeMultiplier={SCALE} numberOfLines={k.lines || undefined} ellipsizeMode="tail">
      {body}
    </NativeText>
  );
  if (onlyStrings(body)) return el;
  return (
    <InText key={key} value={true}>
      <HereCtx value={textHere(k)}>{el}</HereCtx>
    </InText>
  );
}
/** Words that stand beside boxes: a line of their own. */
function anon(k: Kind, children: ReactNode, key?: string) {
  const row = k.layout === "row", nowrap = k.down.whiteSpace === "nowrap" && k.raw.textOverflow !== "ellipsis" && k.box.overflow !== "hidden";
  const style = ((k as Memo).anon ??= row ? { ...lineStyle(k), flexShrink: nowrap ? 0 : 1 } : lineStyle(k));
  return lines(k, style, children, undefined, key, k);
}

/** Gathers the words between the boxes into lines. */
/** The same, now that it is known what its components draw. */
function regather(children: ReactNode, k: Kind, flex: boolean): ReactNode {
  const own: Inside = { words: false, blank: false, atoms: 0, boxes: 0, parts: 0, own: 0 };
  look(children, k, own, flex);
  if (flex || own.words || own.boxes || own.atoms < 2) return gather(children, k, flex);
  return <NativeView pointerEvents="box-none" style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: own.blank ? k.em * 0.28 : 0 }}>{Children.toArray(children).filter((c) => typeof c !== "string")}</NativeView>;
}
function gather(children: ReactNode, k: Kind, flex: boolean): ReactNode[] {
  const out: ReactNode[] = [];
  let run: ReactNode[] = [], words = false;
  const flush = () => {
    if (words) out.push(anon(k, run.length === 1 ? run[0] : run, `t${out.length}`));
    else if (!flex) out.push(...run.filter((n) => typeof n === "object"));
    run = [];
    words = false;
  };
  const each = (list: ReactNode, from: string) => {
    for (const n of Children.toArray(list)) {
      if (typeof n === "string" || typeof n === "number") {
        run.push(n);
        if (String(n).trim()) words = true;
        continue;
      }
      const el = n as El;
      if (el.type === Fragment) {
        each(el.props.children as ReactNode, `${from}${el.key}`);
        continue;
      }
      const own: Inside = { words: false, blank: false, atoms: 0, boxes: 0, parts: 0, own: 0 };
      const bare = drawsAs(el, flex) === "bare";
      if (bare) own.words = true;
      else if (!flex) look(el, k, own, false);
      const node = from ? <Fragment key={`${from}${el.key}`}>{el}</Fragment> : el;
      if ((!flex || bare) && (own.words || own.atoms)) {
        run.push(node);
        if (own.words) words = true;
      } else {
        flush();
        out.push(node);
      }
    }
  };
  each(children, "");
  flush();
  return out;
}

/* ── Drawing ── */

/** What the phone is told besides the look: a name for the screen reader, fingers, sizes. */
export function nativeProps(tag: string, props: Props): Record<string, unknown> {
  // `testID`: Android leaves out boxes that draw nothing and gives their children to the next box up. When such a box begins
  // or ends to move, they change places again, it loses count of them, and the app stops. A box with a name is always kept.
  // (`collapsable={false}` keeps it too, but then what is in it can no longer stand over or under what is beside it.)
  const n: Record<string, unknown> = { __t: tag, __p: props, testID: "b" };
  if (props.id) n.nativeID = props.id;
  const label = props["aria-label"] ?? props.alt ?? (pressable(tag, props) ? named(props) : undefined);
  if (label) n.accessibilityLabel = label;
  if (props.role) n.role = props.role === "alert" ? "alert" : props.role === "presentation" ? "none" : props.role;
  if (props["aria-hidden"] === true || props["aria-hidden"] === "true") {
    n.importantForAccessibility = "no-hide-descendants";
    n.accessibilityElementsHidden = true;
  }
  if (props["aria-live"] || props.role === "alert" || props.role === "status") n.accessibilityLiveRegion = "polite";
  if (props.onPointerDown || props.onTouchStart) n.onTouchStart = finger("onPointerDown", "onTouchStart", props);
  if (props.onPointerMove || props.onTouchMove) n.onTouchMove = finger("onPointerMove", "onTouchMove", props);
  if (props.onPointerUp || props.onTouchEnd) n.onTouchEnd = finger("onPointerUp", "onTouchEnd", props);
  if (props.onPointerCancel || props.onTouchCancel) n.onTouchCancel = finger("onPointerCancel", "onTouchCancel", props);
  if (props.onLayout) n.onLayout = props.onLayout;
  if (props.__v) n.__v = props.__v;
  return n;
}
let last = { x: 0, y: 0 };
function finger(pointer: string, touch: string, props: Props) {
  return (native: { currentTarget: unknown; target: unknown; nativeEvent: object }) => {
    const at = touchAt(native), x = at.clientX as number, y = at.clientY as number, down = pointer === "onPointerDown";
    const e = makeEvent(pointer.slice(2).toLowerCase(), elementAt(native.target), { ...at, movementX: down ? 0 : x - last.x, movementY: down ? 0 : y - last.y, currentTarget: native.currentTarget, nativeEvent: native.nativeEvent });
    last = { x, y };
    for (const h of [props[pointer], props[touch]]) if (typeof h === "function") h(e);
  };
}
/** Words that only a screen reader reads (`sr-only`): they are not drawn, so what they name says them itself. */
const isSaid = (n: unknown) => isValidElement(n) && wordsOf((n as El).props.className).includes("sr-only");
function wordsIn(node: unknown): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(wordsIn).filter(Boolean).join(" ");
  return isValidElement(node) ? wordsIn((node as El).props.children) : "";
}
const named = (props: Props) => (holds(props.children, isSaid) ? wordsIn(props.children).replace(/\s+/g, " ").trim() : "") || (props.title as string | undefined);
/** Words that are only said, when they change ("Recording started"). */
function Said({ words }: { words: string }) {
  const was = useRef("");
  useEffect(() => {
    if (words && words !== was.current) AccessibilityInfo.announceForAccessibility(words);
    was.current = words;
  }, [words]);
  return null;
}

const pressable = (tag: string, props: Props) => !!(props.onClick || props.onContextMenu || props.onDoubleClick || tag === "button" || tag === "summary" || (tag === "a" && props.href) || (tag === "label" && !props["data-still"]));

/** The style of a box that stands in a column of a grid. */
function inCell(k: Kind, cell: Cell): Style {
  if (k.box.position === "absolute") return k.box;
  const m = k as Memo, key = `${cell.w}|${cell.all}|${cell.gap}|${cell.grow}|${cell.auto}|${cell.only}`;
  let s = (m.cells ??= new Map()).get(key);
  if (s) return s;
  s = { ...k.box };
  const own = s.width as number | string | undefined, self = k.cell?.self;
  if (cell.w !== undefined) {
    const span = k.cell?.span ?? 1, many = Math.min(span, Math.max(1, Math.round((cell.all! + cell.gap!) / (cell.w + cell.gap!))));
    const w = span < 0 ? cell.all! : cell.w * many + cell.gap! * (many - 1), margins = ((s.marginLeft as number) || 0) + ((s.marginRight as number) || 0) + ((s.margin as number) || 0) * 2;
    if (own === undefined || own === "auto") s.width = w - margins;
    else if (typeof own === "string") s.width = (w * parseFloat(own)) / 100;
    // Its own most and least are known here, and its shape (aspect-ratio) follows from what comes out.
    if (typeof s.maxWidth === "number") s.width = Math.min(s.width as number, s.maxWidth);
    if (typeof s.minWidth === "number") s.width = Math.max(s.width as number, s.minWidth);
    if (typeof s.aspectRatio === "number" && s.height === undefined) s.height = (s.width as number) / s.aspectRatio;
    if ((s.width as number) < w - margins - 0.5 && !(own === undefined && s.maxWidth === undefined)) {
      const left = w - (s.width as number);
      if (self === "center") s.marginLeft = s.marginRight = left / 2;
      else s[(self === "flex-end") === (k.dir === "rtl") ? "marginRight" : "marginLeft"] = 0;
      if (self !== "center") s[(self === "flex-end") !== (k.dir === "rtl") ? "marginLeft" : "marginRight"] = left;
    }
  } else if (cell.grow) {
    s.flexGrow = cell.grow;
    s.flexShrink = 1;
    // The only one that takes what is left asks for its own width first: a box as wide as its content gives it that.
    s.flexBasis = cell.only ? "auto" : 0;
    s.minWidth ??= cell.least ?? 0;
    if (typeof own === "string") delete s.width;
  } else if (cell.auto) s.flexShrink ??= 0;
  if (k.cell && self && self !== "stretch" && cell.w === undefined && (k.parent?.grid?.tracks.length ?? 0) <= 1) s.alignSelf = self;
  m.cells.set(key, s);
  return s;
}

const hidden = (k: Kind) => k.layout === "none" || (k.raw.clipPath === "inset(50%)" && k.box.position === "absolute");

/** The element of this kind, in this place. */
export function paint(tag: string, props: Props, kind: Kind, here: Here): ReactNode {
  here.tell?.(kind);
  if (hidden(kind)) return kind.layout !== "none" && (props.role === "status" || props.role === "alert" || props["aria-live"]) ? <Said words={wordsIn(props.children).trim()} /> : null;
  const { children, ref } = props as { children?: ReactNode; ref?: unknown };
  if (kind.layout === "contents") return <HereCtx value={{ ...boxHere(kind), cell: here.cell, kind: { ...kind, layout: here.kind.layout } }}>{children}</HereCtx>;
  const { before, after } = kind.pseudo;
  const touch = !props.disabled && pressable(tag, props);

  /* In a line of text: words with their own look, or a small box that stands in the line. */
  if (here.text) {
    // (A few words on a plate of their own, with round corners, are a small box: the phone colours only the letters' place.)
    const plate = kind.layout === "inline" && !!kind.box.backgroundColor && !!(kind.box.paddingLeft || kind.box.padding || kind.box.paddingHorizontal) && ((n) => n > 0 && n < 25)(wordsIn(children).trim().length);
    const plain = (kind.layout === "inline" && !plate) || ((kind.layout === "block" || kind.layout === "row") && !kind.box.backgroundColor && !kind.skin && !kind.box.borderWidth && !kind.box.padding && !kind.box.paddingLeft && kind.box.width === undefined && !before && !after && hasWords(children) && kind.box.position !== "absolute");
    if (plain) {
      const word = before?.content || after?.content ? [before?.content, children, after?.content] : children;
      const body = tag === "bdi" || (props.dir && tag !== "p") ? [kind.dir === "ltr" && props.dir === "ltr" ? "\u2066" : "\u2068", word, "\u2069"].map((n, i) => <Fragment key={i}>{n as ReactNode}</Fragment>) : word;
      const own = Object.keys(kind.word).length > 0;
      if (touch)
        return apart(
          kind,
          here.kind,
          <HereCtx value={textHere(kind)}>
            <Text {...nativeProps(tag, props)} {...(isWide(kind) ? WIDE : null)} ref={ref as never} style={kind.word} onPress={(e) => void (movedSince(e) || click(elementAt(e.target), touchAt(e)))} onLongPress={props.onContextMenu ? (e) => void longPress(elementAt(e.target), touchAt(e)) : undefined}>
              {clean(body as ReactNode, kind)}
            </Text>
          </HereCtx>,
        );
      const inner = own || ref ? (
        <Text {...nativeProps(tag, props)} ref={ref as never} style={kind.word}>
          {clean(body as ReactNode, kind)}
        </Text>
      ) : clean(body as ReactNode, kind);
      return apart(kind, here.kind, onlyStrings(body) && !(own || ref) ? inner : <HereCtx value={textHere(kind)}>{inner}</HereCtx>);
    }
    return <InText value={false}>{box(tag, props, kind, inLine(kind, !!children && hasWords(children)), touch)}</InText>;
  }
  const cell = here.cell && kind.cell ? here.cell : undefined;
  // In a column whose width is not a number yet, one that does not fill it stands in a box that does.
  if (cell?.grow && cell.w === undefined && kind.box.position !== "absolute" && !cell.only && (kind.box.aspectRatio || kind.box.maxWidth !== undefined || (kind.cell!.self && kind.cell!.self !== "stretch"))) {
    const fills = kind.box.aspectRatio === undefined && kind.box.height === undefined ? { flexGrow: 1 } : undefined;
    return (
      <NativeView pointerEvents="box-none" style={{ flexGrow: cell.grow, flexShrink: 1, flexBasis: 0, minWidth: cell.least ?? 0, alignItems: (kind.cell!.self as "center") ?? "stretch" }}>
        {box(tag, props, kind, fills ? { ...kind.box, ...fills } : kind.box, touch)}
      </NativeView>
    );
  }
  return box(tag, props, kind, cell ? inCell(kind, cell) : kind.box, touch);
}
/** Words in a line that keep away from the words beside them (a margin): an empty letter as wide as that. */
export function apart(k: Kind, up: Kind, words: ReactNode): ReactNode {
  const [first, last] = up.dir === "rtl" ? [k.box.marginRight, k.box.marginLeft] : [k.box.marginLeft, k.box.marginRight];
  const room = (v: unknown) => (typeof v === "number" && v >= 1 ? <NativeText style={{ fontSize: v, letterSpacing: 0 }}>{"\u2003"}</NativeText> : null);
  // A line at one of their sides, and the room between it and the words.
  const edge = (at: "Left" | "Right") => {
    const w = k.box[`border${at}Width`];
    return typeof w === "number" && w > 0 ? <NativeView style={{ width: w, height: k.em, backgroundColor: k.box[`border${at}Color`] as string, transform: [{ translateY: k.em * 0.14 }] }} /> : null;
  };
  const [start, end] = up.dir === "rtl" ? (["Right", "Left"] as const) : (["Left", "Right"] as const), from = edge(start), to = edge(end);
  const a = room(first), b = room(last), c = from && room(k.box[`padding${start}`]), d = to && room(k.box[`padding${end}`]);
  return a || b || from || to ? <>{a}{from}{c}{words}{d}{to}{b}</> : words;
}
/** A box in a line of text stands with its own words on the line's words, not with its foot on them. */
function inLine(k: Kind, words: boolean): Style {
  const m = k as Memo, was = words ? m.inWords : m.inText;
  if (was) return was;
  const { alignSelf: _, ...s } = k.box, high = k.em * 1.25, n = (v: unknown) => (typeof v === "number" ? v : 0);
  const foot = typeof s.height === "number" ? (s.height - high) / 2 : n(s.paddingBottom ?? s.padding) + n(s.borderBottomWidth ?? s.borderWidth) + (n(k.text.lineHeight) ? (n(k.text.lineHeight) - high) / 2 : 0);
  const va = k.raw.verticalAlign, down = va === "middle" ? k.em * 0.18 : va && /em$/.test(va) ? -parseFloat(va) * k.em : words && (va === "baseline" || !va) ? foot + k.em * 0.25 : 0;
  if (down && !s.transform) s.transform = [{ translateY: Math.round(down * 10) / 10 }];
  return words ? (m.inWords = s) : (m.inText = s);
}

/** `order`: which parts stand before the others, whatever order they are written in. (Of a component only the class it
 *  was given is known here.) */
const saysOrder = (el: El) => wordsOf(el.props.className).some((w) => theSheet().ordered[w]);
function inOrder(list: { n: ReactNode; o: number }[]): ReactNode[] {
  return list.map((x, i) => ({ ...x, i })).sort((a, b) => a.o - b.o || a.i - b.i).map((x) => x.n);
}
const orderOf = (n: ReactNode, k: Kind) => (isValidElement(n) && saysOrder(n as El) ? kindOf(k, ((n as El).type as Tagged).tag ?? "div", (n as El).props).order : 0);

/** What floats at the end of the words (`float`), and the words. */
const mayFloat = (n: unknown) => isValidElement(n) && wordsOf((n as El).props.className).some((w) => theSheet().floats[w]);
const wayOf = (k: Kind) => (k.dir === "rtl" ? "rtl" : "ltr");
const side = (k: Kind, name: string) => (typeof k.box[name] === "number" ? (k.box[name] as number) : 0);
function beside(children: ReactNode, kind: Kind): ReactNode {
  if (!Array.isArray(children) || !children.some(mayFloat)) return null;
  const list = Children.toArray(children), at = list.findIndex((n) => mayFloat(n) && /end|right/.test(kindOf(kind, ((n as El).type as Tagged).tag ?? "div", (n as El).props).raw.float ?? ""));
  if (at < 0) return null;
  const thing = list[at] as El, k = kindOf(kind, (thing.type as Tagged).tag, thing.props), rest = list.filter((_, i) => i !== at);
  return (
    <Beside dir={kind.attrs?.dir === "auto" ? "auto" : wayOf(kind)} own={wayOf(kind)} line={(kind.text.lineHeight as number) ?? kind.em * 1.5} before={side(k, "marginLeft")} after={side(k, "marginRight")} words={(gap) => anon(kind, [...rest, gap])}>
      <HereCtx value={boxHere(kind)}>{thing}</HereCtx>
    </Beside>
  );
}

/* `container-type`: what is in it asks how wide it is, and that is known once it stands there. */
const widths = new Map<string, number>();
const asksWidth = (k: Kind) => !!k.raw.containerType && k.raw.containerType !== "normal" && typeof k.box.width !== "number";
function Contained({ tag, props, kind, style, touch }: { tag: string; props: Props; kind: Kind; style: Style; touch: boolean }) {
  const name = `${tag}.${String(props.className ?? "")}|${kind.env.vw}`, [w, setW] = useState(() => widths.get(name));
  const mine = useMemo(() => (w === undefined || Math.abs(w - kind.room) < 1 ? kind : ({ ...kind, asBox: undefined, asText: undefined, parts: undefined, kids: new Map(), room: w, boxes: { name: kind.raw.containerName ?? "", width: w, up: kind.boxes?.up ?? null } } as Kind)), [kind, w]);
  const pads = num(style.padding) * 2 + num(style.paddingLeft) + num(style.paddingRight) + num(style.borderWidth) * 2 + num(style.borderLeftWidth) + num(style.borderRightWidth);
  const own = props.onLayout as ((e: LayoutChangeEvent) => void) | undefined;
  const onLayout = (e: LayoutChangeEvent) => {
    own?.(e);
    const now = e.nativeEvent.layout.width - pads;
    if (widths.size > 200) widths.clear();
    widths.set(name, now);
    setW((was) => (was !== undefined && Math.abs(was - now) < 1 ? was : now));
  };
  return box(tag, { ...props, onLayout }, mine, style, touch, true);
}

function box(tag: string, props: Props, kind: Kind, style: Style, touch: boolean, measured = false): ReactNode {
  if (!measured && asksWidth(kind)) return <Contained tag={tag} props={props} kind={kind} style={style} touch={touch} />;
  const { children, ref } = props as { children?: ReactNode; ref?: unknown };
  const { before, after } = kind.pseudo;
  const native = nativeProps(tag, props);
  native.__k = kind;
  if (touch && isWide(kind)) native.__w = true;
  if (!touch && !kind.scroll && (isPlace(kind) || isNamed(props)) && style.pointerEvents !== "none") Object.assign(native, ((kind as Memo).wide ??= asWide(kind)));
  if (ref) native.ref = ref;
  // One that is half see-through (a button that cannot be pressed now), or becomes so under a finger, fades as one picture:
  // Android would fade its colour and its words each by itself, and the colour would shine through the words.
  if (kind.box.backgroundColor && (touch || (Number(kind.box.opacity ?? 1) < 1 && !kind.scroll))) native.needsOffscreenAlphaCompositing = true;
  // A layer that lets the finger through, but not where its own buttons are.
  if (style.pointerEvents === "none" && holds(children, (el) => typeof (el.type as Tagged).tag === "string" && kindOf(kind, (el.type as Tagged).tag, el.props).raw.pointerEvents === "auto", 7)) style = { ...style, pointerEvents: "box-none" };
  const moving = motionOf(kind);
  const flex = kind.layout === "row" || kind.layout === "col" || kind.layout === "grid";

  const under = kind.skin ? <Under key="u" skin={kind.skin} /> : null;
  const floating = flex ? null : beside(children, kind);
  if (floating) return <NativeView {...native} style={style.position === "static" || !style.position ? { ...style, position: "relative" } : style}>{under}{floating}</NativeView>;

  let inner: ReactNode = children;
  // Most elements hold one string, or nothing.
  const simple = typeof children === "string" || typeof children === "number";
  let inside: Inside | null = null;
  let words = simple && String(children).trim() !== "";
  if (!simple && children !== undefined && children !== null) {
    inside = { words: false, blank: false, atoms: 0, boxes: 0, parts: 0, own: 0 };
    look(children, kind, inside, flex);
    words = inside.words;
  }
  const allWords = simple ? words : !!inside && (inside.words || (LINES.has(tag) && inside.parts > 0 && !flex)) && !inside.boxes && !(flex && inside.parts);

  // A line of text can be its own box: one part instead of two. (A text of the phone has a colour behind it, but no picture.)
  if (allWords && !flex && !before && !after && !under && !kind.box.backgroundImage && !kind.scroll && !kind.stick && !touch && !moving && kind.layout !== "grid") {
    const both = style === kind.box ? ((kind as Memo).both ??= { ...style, ...lineStyle(kind) }) : { ...style, ...lineStyle(kind) };
    return lines(kind, both, isolate(tag, props, children), native);
  }
  if (allWords) inner = anon(kind, isolate(tag, props, children));
  else if (words) inner = gather(children, kind, flex);
  else if (!flex && inside && inside.atoms + (inside.atoms ? inside.parts : 0) > 1 && !inside.boxes) {
    // Small boxes side by side in a line, over to the next line when there is no more room.
    const a = kind.down.textAlign, side = a === "center" ? "center" : a === "end" ? "flex-end" : "flex-start";
    style = { ...style, flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: side, columnGap: inside.blank ? kind.em * 0.28 : 0 };
  } else if (inside?.blank) inner = Children.toArray(children).filter((c) => typeof c !== "string");
  const moved = flex && !simple && holds(children, saysOrder, 7), ends = flex && kind.layout !== "grid" && !!(before?.order || after?.order);
  if (moved || ends) {
    const list: { n: ReactNode; o: number }[] = Children.toArray(inner).map((n) => ({ n, o: orderOf(n, kind) }));
    if (ends) {
      list.unshift({ n: pseudo(before, "b"), o: before?.order ?? 0 });
      list.push({ n: pseudo(after, "a"), o: after?.order ?? 0 });
    }
    inner = inOrder(list);
  }
  const grid = kind.layout === "grid" && !!kind.grid && someone(inner) && (!!kind.grid.many || kind.grid.tracks.length > 1 || !!kind.grid.areas);
  if (inside?.own && !allWords && !grid) inner = Array.isArray(inner) && (moved || ends) ? inner.map((n) => learnt(n, kind)) : <Learn kind={kind} flex={flex} mixed={inside.words || inside.atoms > 0} known={!inside.parts}>{inner}</Learn>;
  if (grid)
    return <GridBox kind={kind} style={style} native={native} touch={touch} before={under ? [under, pseudo(before, "b")] : pseudo(before, "b")} after={pseudo(after, "a")}>{inner}</GridBox>;
  if (kind.layout === "grid" && holds(children, (el) => typeof (el.type as Tagged).tag === "string" && kindOf(kind, (el.type as Tagged).tag, el.props).cell?.area === "*", 7)) inner = stacked(children, kind);

  const body = under || ((before || after) && !ends) ? [under, ends ? null : pseudo(before, "b"), <Fragment key="in">{inner}</Fragment>, ends ? null : pseudo(after, "a")] : inner;
  const needsHere = inner !== null && inner !== undefined && typeof inner !== "string" && !(allWords && onlyStrings(children));
  const drawn = kind.scroll ? <Scroll kind={kind} style={style} native={native} props={props}>{body}</Scroll> : kind.stick ? <Stuck kind={kind} style={style} native={native} touch={touch}>{body}</Stuck> : touch ? <Press style={style} native={native} moving={moving}>{body}</Press> : moving ? (
    <Animated.View {...native} style={[style, moving]}>{body}</Animated.View>
  ) : (
    <NativeView {...native} style={style}>{body}</NativeView>
  );
  const whole = needsHere ? <HereCtx value={boxHere(kind)}>{drawn}</HereCtx> : drawn;
  return kind.raw.position === "absolute" && Number(kind.box.zIndex) >= 20 ? <Lifted z={Number(kind.box.zIndex)}>{whole}</Lifted> : whole;
}
/** A small window over the page, while it is there (./dom.ts, lift). */
function Lifted({ z, children }: { z: number; children: ReactNode }) {
  const at = useRef<ComponentRef<typeof NativeView>>(null);
  useLayoutEffect(() => lift((at.current as unknown as Element | null)?.parentElement, z), [z]);
  return (
    <>
      <NativeView ref={at} collapsable={false} style={NOWHERE} />
      {children}
    </>
  );
}
const NOWHERE = { position: "absolute", width: 0, height: 0 } as const;
/** `<bdi>` keeps an English name whole inside an Arabic line. */
const isolate = (tag: string, props: Props, children: ReactNode): ReactNode => (tag === "bdi" && !props.dir && onlyStrings(children) && children !== undefined ? ["\u2068", ...(Array.isArray(children) ? children : [children]), "\u2069"].join("") : children);

function pseudo(q: (Kind & { content: string }) | undefined, key: string): ReactNode {
  if (!q) return null;
  const moving = motionOf(q), under = q.skin && <Under skin={q.skin} />;
  if (q.content.trim()) return <NativeText key={key} style={{ ...q.box, ...q.text }} importantForAccessibility="no">{q.content}</NativeText>;
  if (moving) return <Animated.View key={key} pointerEvents="none" style={[q.box, moving]}>{under}</Animated.View>;
  return <NativeView key={key} pointerEvents="none" style={q.box}>{under}</NativeView>;
}
/** Things in one place of a grid, over each other: the first gives the size. */
function stacked(children: ReactNode, k: Kind) {
  const alignItems = (k.box.alignItems as "center") ?? "stretch", place: ReactNode[] = [], others: ReactNode[] = [];
  Children.toArray(children).forEach((n, i) => {
    const el = n as El, tag = isValidElement(n) ? (el.type as Tagged).tag : undefined;
    if (i === 0) return void place.push(n);
    if (!tag || kindOf(k, tag, el.props).cell?.area !== "*") return void others.push(n);
    place.push(
      <NativeView key={el.key} pointerEvents="box-none" style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0, alignItems, justifyContent: (k.box.justifyContent as "center") ?? "center" }}>
        {el}
      </NativeView>,
    );
  });
  if (!others.length) return place;
  // What comes after them stands under that place, not in it.
  return [<NativeView key="place" pointerEvents="box-none" style={{ alignItems }}>{place}</NativeView>, ...others];
}

/* ── Pressing ── */
const PRESSED = { opacity: 0.62 };
const WIDE = { __w: true };
/** Tags that a screen reader calls a button when they only listen: not a whole window, or it would read nothing in it. */
const PLAIN = new Set(["dialog", "ul", "ol", "main", "section"]);
interface Pressed {
  currentTarget: unknown;
  target?: unknown;
  nativeEvent: object;
}
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
function Press({ style, native, moving, children }: { style: Style; native: Record<string, unknown>; moving: Style | null; children?: ReactNode }) {
  const held = useRef(false);
  const props = native.__p as Props, tag = native.__t as string, kind = native.__k as Kind | undefined;
  const press = (e: Pressed) => {
    if (movedSince(e)) return;
    // A screen reader presses the whole of a message: that is the way to its menu, for the small buttons are not drawn.
    const byHand = "touches" in e.nativeEvent;
    if (!byHand && tag !== "a" && tag !== "button" && props.onContextMenu) return void longPress(e.currentTarget);
    click((isPlace(kind) && wideIn(e.currentTarget)) || elementAt(e.target ?? e.currentTarget), touchAt(e));
  };
  const more = {
    ...native,
    hitSlop: slopOf(kind),
    accessible: PLAIN.has(tag) ? false : undefined,
    accessibilityRole: native.role || PLAIN.has(tag) ? undefined : tag === "a" ? ("link" as const) : tag === "button" || props.onClick ? ("button" as const) : undefined,
    accessibilityState: props["aria-pressed"] !== undefined || props["aria-selected"] !== undefined || props["aria-expanded"] !== undefined || props["aria-checked"] !== undefined ? { selected: !!(props["aria-pressed"] ?? props["aria-selected"]), expanded: props["aria-expanded"] as boolean, checked: props["aria-checked"] as boolean } : undefined,
    onPress: press,
    onLongPress: (e: Pressed) => {
      // Nobody wanted it: it was only a slow press.
      held.current = !longPress((isPlace(kind) && wideIn(e.currentTarget)) || elementAt(e.target ?? e.currentTarget), touchAt(e));
    },
    onPressOut: (e: Pressed) => {
      if (held.current) press(e);
      held.current = false;
    },
  };
  if (moving) return <AnimatedPressable {...(more as object)} style={[style, moving]}>{children}</AnimatedPressable>;
  return <Pressable {...(more as object)} style={({ pressed }) => (pressed ? [style, PRESSED] : style)}>{children}</Pressable>;
}

/** `position: sticky` (./sticky.tsx). */
function Stuck({ kind, style, native, touch, children }: { kind: Kind; style: Style; native: Record<string, unknown>; touch: boolean; children?: ReactNode }) {
  const { style: moved, me, measure } = useSticky(kind.stick!), given = native.ref as Ref<unknown>, own = native.onLayout as ((e: LayoutChangeEvent) => void) | undefined;
  useImperativeHandle(given, () => me.current, [me]);
  const more = { ...native, ref: me, onLayout: (e: LayoutChangeEvent) => (own?.(e), measure()) };
  return touch ? <Press style={style} native={more} moving={moved}>{children}</Press> : <Animated.View {...(more as object)} style={[style, moved]}>{children}</Animated.View>;
}

/* ── Scrolling ── */
const OUTER = /^(position|top|left|right|bottom|margin|width|height|min|max|flexGrow|flexShrink|flexBasis|alignSelf|background|border|opacity|boxShadow|outline|zIndex|transform|pointerEvents|direction|filter|overflow|aspectRatio)/;
/** How wide the nearest list that goes across is (0: there is none, or it is not known yet). */
export const RoomAcross = createContext(0);
/** Further than any list goes: the phone stops it at the end. */
const AT_RIGHT = { x: 1e6, y: 0 };
type ScrollBox = ComponentRef<typeof ScrollView>;
/** React Native puts a `scrollTo({ x, y })` of its own on every list. The website's code means the browser's (./dom.ts): `{ left, top }`. */
function asPage(el: ScrollBox): ScrollBox {
  delete (el as { scrollTo?: unknown }).scrollTo;
  return el;
}
const GROWS = { flexGrow: 1 };
/** Something in it is wider than its room: then what scrolls both ways has to go across too. (Else lines may break.) */
const isWider = (children: ReactNode, k: Kind) =>
  holds(children, (el) => {
    const w = typeof (el.type as Tagged).tag === "string" ? kindOf(k, (el.type as Tagged).tag, el.props).box.width : 0;
    return typeof w === "number" && w > k.room + 1;
  }, 6);
function Scroll({ kind, style, native, props, children }: { kind: Kind; style: Style; native: Record<string, unknown>; props: Props; children?: ReactNode }) {
  const across = kind.scroll === "x", both = kind.scroll === "xy" && isWider(props.children as ReactNode, kind);
  const [outer, inner] = useMemo(() => {
    const o: Style = { flexGrow: 0, flexShrink: 1 }, i: Style = across ? { flexDirection: kind.layout === "row" ? "row" : "column" } : { flexGrow: 1 };
    for (const n in style) (OUTER.test(n) ? o : i)[n] = style[n];
    // A list across the page gives its height, not its width.
    if (across) o.flexShrink = style.flexShrink ?? 1;
    // One that is as wide as what is in it must not be told to fill itself: that is its whole row.
    if (across && !(o.alignSelf && o.alignSelf !== "stretch" && o.width === undefined) && !(kind.parent?.layout === "row" && !style.flexGrow && o.width === undefined)) i.minWidth = "100%";
    return [o, i];
  }, [style, across, kind]);
  // Something is being carried over it: it moves only when it is told to.
  const held = useSyncExternalStore(onScrollHeld, scrollIsHeld);
  // In Arabic a list across the page starts at its right end, and keeps its place from there when it grows.
  const right = (across || both) && kind.dir === "rtl", me = useAnimatedRef<ScrollBox>(), side = useRef<ScrollBox>(null), at = useRef({ fromRight: 0, all: 0, room: 0, still: 0, x: -1, was: -1 });
  const [room, setRoom] = useState(0);
  useImperativeHandle(native.ref as Ref<ScrollBox>, () => asPage(me.current!), []);
  // (The phone scrolls one way at a time. What goes both ways is a list across the page in one that goes down.)
  const sideways = both ? side : me;
  const { scrolls, many } = useScrolls(() => sideways.current?.getInnerViewRef());
  const down = !across && !both, { end, watched } = useAtEnd(() => me.current);
  const laid = () => scrolls.laid.forEach((l) => l());
  /** The code sent it somewhere, so far from its right end: that is its place from now on, also when it is still growing. */
  const went = (fromRight: number) => {
    at.current.fromRight = Math.max(0, fromRight);
  };
  const keep = () => {
    const a = at.current, x = Math.max(0, a.all - a.room - a.fromRight);
    if (Math.abs(x - a.x) >= 1) [a.was, a.x] = [a.x, x];
    sideways.current?.getScrollResponder?.()?.scrollTo({ x, animated: false });
  };
  const fromRight = right
    ? {
        contentOffset: AT_RIGHT,
        onContentSizeChange: (all: number) => {
          at.current.all = all;
          at.current.still = performance.now() + 120;
          keep();
          laid();
        },
        onLayout: (e: { nativeEvent: { layout: { width: number } } }) => {
          setRoom((at.current.room = e.nativeEvent.layout.width));
          laid();
          if (at.current.all) keep();
        },
      }
    : across
      ? { onLayout: (e: { nativeEvent: { layout: { width: number } } }) => setRoom(e.nativeEvent.layout.width) }
      : {
          onContentSizeChange: (_: number, all: number) => {
            laid();
            end.sized(all, null);
          },
          onLayout: (e: { nativeEvent: { layout: { height: number } } }) => {
            laid();
            end.sized(null, e.nativeEvent.layout.height);
          },
          onTouchStartCapture: end.touched,
          __v: { ...(native.__v as object), sent: end.sent },
        };
  const onScroll = props.onScroll as ((e: unknown) => void) | undefined;
  const moved =
    right || onScroll || watched
      ? (e: NativeSyntheticEvent<NativeScrollEvent>) => {
          const a = at.current, { contentSize: all, layoutMeasurement: seen, contentOffset: to } = e.nativeEvent;
          // (While it is only growing, nobody moved it: it tells of the place it had, or of the one it was just given.)
          if (right && Math.abs(all.width - a.all) < 1 && performance.now() > a.still && Math.abs(to.x - a.x) >= 1 && Math.abs(to.x - a.was) >= 1) {
            a.fromRight = Math.max(0, all.width - seen.width - to.x);
            [a.was, a.x] = [-1, to.x];
          }
          if (down && !end.moved(e.nativeEvent)) return;
          if (!onScroll) return;
          const tell = () => onScroll(makeEvent("scroll", me.current, { currentTarget: me.current, nativeEvent: e.nativeEvent }));
          if (down) whileMoving({ el: me.current, scrollTop: to.y, scrollHeight: all.height, clientHeight: seen.height }, tell);
          else tell();
        }
      : undefined;
  const own = (
    <ScrollsCtx value={scrolls}>
      {across ? <RoomAcross value={room}>{children}</RoomAcross> : children}
      {many > 0 && <Follow of={() => me.current} scrolls={scrolls} way={across ? "x" : "y"} />}
      {many > 0 && both && <Follow of={() => side.current} scrolls={scrolls} way="x" />}
    </ScrollsCtx>
  );
  const list = (
    <ScrollView
      {...native}
      {...(both ? { onContentSizeChange: laid, onLayout: laid, __v: { ...(native.__v as object), across: () => side.current, went: right ? went : undefined } } : right ? { ...fromRight, __v: { ...(native.__v as object), went } } : fromRight)}
      ref={me}
      horizontal={across}
      scrollEnabled={!held}
      style={outer}
      contentContainerStyle={both ? GROWS : inner}
      nestedScrollEnabled
      keyboardShouldPersistTaps="handled"
      showsHorizontalScrollIndicator={false}
      showsVerticalScrollIndicator={!across && !/none/.test(kind.raw.scrollbarWidth ?? "")}
      scrollEventThrottle={16}
      onScroll={both ? onScroll && moved : moved}
    >
      {both ? (
        <ScrollView {...({ __k: kind } as object)} {...fromRight} ref={side} horizontal scrollEnabled={!held} contentContainerStyle={inner} nestedScrollEnabled keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} scrollEventThrottle={16} onScroll={moved}>
          {own}
        </ScrollView>
      ) : (
        own
      )}
    </ScrollView>
  );
  return down ? <RestingHand view={me}>{list}</RestingHand> : list;
}

/* ── Grids ── */
const num = (v: unknown) => (typeof v === "number" ? v : 0);
/** One row of a grid whose columns are as wide as what is in them. */
function GridRow({ gap, align, children }: { gap: number; align?: string; children: ReactNode }) {
  return <NativeView style={{ flexDirection: "row", columnGap: gap, alignItems: (align as "center") ?? "stretch" }}>{children}</NativeView>;
}
/** What stands in a grid, also what is given together in a `<>`. */
function kidsOf(children: ReactNode, from = ""): ReactNode[] {
  return Children.toArray(children).flatMap((n): ReactNode[] => {
    if (!isValidElement(n)) return typeof n !== "string" || n.trim() ? [n] : [];
    if (n.type === Fragment) return kidsOf((n as El).props.children as ReactNode, `${from}${n.key}`);
    return [from ? cloneElement(n, { key: `${from}${n.key}` }) : n];
  });
}
function GridBox({ kind, style, native, touch, before, after, children }: { kind: Kind; style: Style; native: Record<string, unknown>; touch: boolean; before: ReactNode; after: ReactNode; children: ReactNode }) {
  const g = kind.grid!, pads = num(style.padding) * 2 + num(style.paddingLeft) + num(style.paddingRight) + num(style.borderWidth) * 2 + num(style.borderLeftWidth) + num(style.borderRightWidth);
  const guess = typeof style.width === "number" ? style.width - pads : kind.room;
  const [seen, setSeen] = useState<number | null>(null);
  const room = seen ?? guess;
  const list = kidsOf(children);
  // What a component in it draws is known once it has drawn: when that wants a place of its own, the grid is laid again.
  const [, again] = useState(0), late = useRef(false);
  useLayoutEffect(() => {
    if (!late.current) return;
    late.current = false;
    again((n) => n + 1);
  });
  // A list of names and what they are (<dl>): its first column is as wide as its widest name.
  const [names, setNames] = useState({ lang: kind.lang, wide: 0 }), wide = names.lang === kind.lang ? names.wide : 0;
  const measure = (e: LayoutChangeEvent) => {
    const w = Math.ceil(e.nativeEvent.layout.width * 10) / 10;
    setNames((was) => (was.lang === kind.lang && w < was.wide + 0.2 ? was : { lang: kind.lang, wide: w }));
  };
  const ask = (n: ReactNode) => {
    if (!isValidElement(n) || (n.type as Tagged).tag) return undefined;
    const parts = ((kind as Memo).parts ??= new Map());
    // One whose marks change (./room.tsx) says it each time, the others once.
    const moves = !!(n.type as { moves?: boolean }).moves;
    if (parts.has(n.type) && !moves) return undefined;
    return (own: Kind) => {
      const was = parts.get(n.type);
      if (was && (!moves || was === own)) return;
      parts.set(n.type, own);
      const c = own.cell;
      if (was || (c && ((c.row ?? 1) > 1 || c.at || (c.span ?? 1) !== 1 || c.from > 0)) || own.box.position === "absolute") late.current = true;
    };
  };
  let tracks: Track[] = g.tracks;
  if (g.many) {
    let n = Math.max(1, Math.floor((room + g.col + 0.5) / (g.many.least + g.col)));
    if (g.many.fit) n = Math.max(1, Math.min(n, list.length));
    tracks = Array.from({ length: n }, () => ({ fr: 1 }));
  }
  const known = tracks.every((t) => !t.auto);
  const widths = useMemo(() => {
    if (!known) return null;
    const free = room - g.col * (tracks.length - 1) - tracks.reduce((s, t) => s + (t.px ?? (t.pct ? (room * t.pct) / 100 : 0)), 0), all = tracks.reduce((s, t) => s + (t.fr ?? 0), 0) || 1;
    return tracks.map((t) => t.px ?? (t.pct ? (room * t.pct) / 100 : Math.floor(((free * t.fr!) / all) * 100) / 100 - 0.01));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [known, room, g, tracks.length]);
  const equal = !!widths && widths.every((w) => Math.abs(w - widths[0]) < 0.5);
  const onLayout = known
    ? (e: LayoutChangeEvent) => {
        const w = e.nativeEvent.layout.width - pads;
        if (Math.abs(w - room) > 0.6) setSeen(w);
      }
    : undefined;

  let inner: ReactNode, look: Style;
  const { columnGap: _c, rowGap: _r, gap: _g, ...rest } = style;
  if (g.rows && widths && list.every((n) => ((c) => c && c.from > 0 && c.at)(cellKind(n, kind)?.cell))) {
    look = rest;
    return finish(<>{setOut(list, kind, widths)}</>);
  }
  if (g.areas) {
    // "label bars" / "value bars": columns side by side, each with its own things one under the other.
    const cols: ReactNode[][] = tracks.map(() => []);
    for (const n of list) {
      const el = n as El, tag = isValidElement(n) ? (el.type as Tagged).tag : undefined, area = tag ? kindOf(kind, tag, el.props).cell?.area : undefined;
      cols[Math.min(cols.length - 1, g.areas[area ?? ""]?.col ?? 0)].push(n);
    }
    look = { ...rest, flexDirection: "row", columnGap: g.col };
    inner = cols.map((c, i) => <NativeView key={i} style={{ rowGap: g.row, justifyContent: i ? "center" : "flex-start", ...(tracks[i]?.fr ? { flexGrow: tracks[i].fr, flexShrink: 1, flexBasis: 0, minWidth: 0 } : { flexShrink: 0 }) }}>{c.map((n) => learnt(n, kind))}</NativeView>);
  } else if (widths && !list.some((n) => rowsOf(n, kind) > 1) && !strays(list, kind, widths.length)) {
    look = { ...rest, flexDirection: "row", flexWrap: "wrap", columnGap: g.col, rowGap: g.row, alignContent: (style.alignContent as "center") ?? "stretch" };
    if (equal && !list.some((n) => ask(n))) return finish(<HereCtx value={{ kind, text: false, cell: cellOf(kind, widths[0], room, g.col) }}>{list.map((n) => learnt(n, kind))}</HereCtx>);
    let at = 0;
    inner = list.map((n, i) => {
      const own = cellKind(n, kind)?.cell;
      const span = own?.span === -1 ? widths.length : Math.min(own?.span ?? 1, widths.length);
      if (at + span > widths.length) at = 0;
      const w = widths.slice(at, at + span).reduce((s, x) => s + x, 0) + g.col * (span - 1);
      at = (at + span) % widths.length;
      return <HereCtx key={isValidElement(n) ? n.key : i} value={{ kind, text: false, cell: cellOf(kind, span > 1 ? (w - g.col * (span - 1)) / span : w, room, g.col), tell: ask(n) }}>{learnt(n, kind)}</HereCtx>;
    });
  } else {
    // Columns as wide as what is in them, or things over more than one row: each has its row and its column first.
    const items = placeIn(list, kind, tracks.length), only = tracks.filter((t) => t.fr).length === 1;
    const cell = (it: Item) => {
      const t = tracks[it.col], span = Math.min(it.cols, tracks.length - it.col), w = widths ? widths.slice(it.col, it.col + span).reduce((s, x) => s + x, 0) + g.col * (span - 1) : t.px;
      const c: Cell = w !== undefined && (span === 1 || widths) ? { w: span > 1 ? (w - g.col * (span - 1)) / span : w, all: room, gap: g.col } : span > 1 || t.fr ? { grow: span > 1 ? 1 : t.fr, least: t.least, only } : { auto: true };
      const thing = (
        <HereCtx key={it.key} value={{ kind, text: false, cell: c, tell: ask(it.node) }}>
          {learnt(it.node, kind)}
        </HereCtx>
      );
      return kind.tag === "dl" && c.auto ? <NativeView key={it.key} onLayout={measure} style={{ flexShrink: 0, minWidth: wide }}>{thing}</NativeView> : thing;
    };
    const many = Math.max(0, ...items.map((i) => i.row + i.rows)), align = style.alignItems as string | undefined;
    /** The things of one row; a column that is empty in it still takes what it takes. */
    const spread = (row: Item[], left: number) => {
      const out: ReactNode[] = [];
      let at = left;
      for (const it of [...row].sort((a, b) => a.col - b.col)) {
        const grow = tracks.slice(at, it.col).reduce((s, t) => s + (t.fr ?? 0), 0);
        const kept = it.col > at ? (widths ?? tracks.map((t) => t.px ?? 0)).slice(at, it.col).reduce((s, w) => s + w, 0) : 0;
        if (kept && (widths || !grow)) out.push(<NativeView key={`f${at}`} style={{ width: kept + g.col * (it.col - at - 1) }} />);
        else if (grow) out.push(<NativeView key={`f${at}`} style={{ flexGrow: grow, flexBasis: 0 }} />);
        out.push(cell(it));
        at = it.col + it.cols;
      }
      return out;
    };
    // Rows without a height of their own share what a taller one beside them needs more.
    const shares = align === "center" && !kind.box.alignContent && /^(auto\s*)*$/.test(kind.raw.gridTemplateRows ?? "");
    const rows = (from: number, to: number, left: number, right: number): ReactNode[] => {
      const out: ReactNode[] = [];
      for (let r = from; r < to; ) {
        const here = items.filter((i) => i.row === r && i.col >= left && i.col < right), tall = here.find((i) => i.rows > 1 && i.rows < to - from + 1 && !(i.rows === to - from && right - left === 1));
        if (!tall) {
          if (here.length === 1 && right - left === 1) out.push(cell(here[0]));
          else if (here.length) out.push(<GridRow key={`r${r}`} gap={g.col} align={align}>{spread(here, left)}</GridRow>);
          r++;
          continue;
        }
        // It stands beside the rows it covers.
        const end = r + tall.rows, side = (x: number, y: number) => {
          const part = rows(r, end, x, y);
          const grow = tracks.slice(x, y).reduce((s, t) => s + (t.fr ?? 0), 0);
          return part.length ? <NativeView key={`s${x}`} style={{ rowGap: g.row, ...(shares ? { justifyContent: "space-around", alignSelf: "stretch" } : { justifyContent: (kind.box.alignContent as "center") ?? "center" }), ...(widths ? { width: widths.slice(x, y).reduce((s, w) => s + w, 0) + g.col * (y - x - 1) } : grow ? { flexGrow: grow, flexShrink: 1, flexBasis: only ? "auto" : 0, minWidth: 0 } : { flexShrink: 0 }), alignItems: (kind.raw.justifyItems === "start" ? "flex-start" : kind.raw.justifyItems === "center" ? "center" : "stretch") as "stretch" }}>{part}</NativeView> : null;
        };
        out.push(
          <GridRow key={`b${r}`} gap={g.col} align={align ?? "stretch"}>
            {[tall.col > left ? side(left, tall.col) : null, cell(tall), tall.col + tall.cols < right ? side(tall.col + tall.cols, right) : null]}
          </GridRow>,
        );
        r = end;
      }
      return out;
    };
    const drawn = rows(0, many, 0, tracks.length), free = list.filter((n) => isFree(n, kind));
    if (many === 1 && !items.some((i) => i.rows > 1)) {
      look = { ...rest, flexDirection: "row", columnGap: g.col, alignItems: style.alignItems ?? "stretch" };
      inner = [...items.map(cell), ...free];
    } else {
      look = { ...rest, rowGap: g.row, alignItems: "stretch", justifyContent: style.alignContent ?? style.justifyContent };
      inner = [...drawn, ...free];
    }
  }
  return finish(<HereCtx value={boxHere(kind)}>{inner}</HereCtx>);

  function finish(body: ReactNode) {
    const all = before || after ? [before, <Fragment key="in">{body}</Fragment>, after] : body;
    if (touch) return <Press style={look} native={{ ...native, onLayout }} moving={null}>{all}</Press>;
    return <NativeView {...native} onLayout={onLayout} style={look}>{all}</NativeView>;
  }
}
/** A grid where everything says its own row and column (a calendar): row after row, and under them what goes all the way down. */
function setOut(list: ReactNode[], kind: Kind, widths: number[]): ReactNode[] {
  const { rows = [], col, row } = kind.grid!, from = (c: number) => widths.slice(0, c).reduce((s, w) => s + w + col, 0);
  const all = list.map((node, i) => {
    const { cell } = cellKind(node, kind)!, c = cell!.from - 1, span = cell!.span === -1 ? widths.length - c : Math.min(cell!.span, widths.length - c);
    return { node, i, c, w: from(c + span) - from(c) - col, r: cell!.at! - 1, down: cell!.toEnd, self: cell!.self };
  });
  type One = (typeof all)[number];
  const put = ({ node, i, w, self }: One, style: Style) => {
    const free = !!self && self !== "stretch", rooms = ((kind as Memo).rooms ??= new Map<number, Kind>());
    let own = rooms.get(w);
    if (!own) rooms.set(w, (own = { ...kind, asBox: undefined, asText: undefined, parts: undefined, kids: new Map(), room: w } as Kind));
    return (
      <NativeView key={isValidElement(node) ? (node.key ?? i) : i} pointerEvents="box-none" style={{ flexDirection: "row", width: w, justifyContent: free ? (self as "center") : "flex-start", ...style }}>
        <HereCtx value={{ kind: own, text: false, cell: free ? undefined : { grow: 1 } }}>{learnt(node, own)}</HereCtx>
      </NativeView>
    );
  };
  const many = Math.max(rows.length, ...all.map((x) => x.r + 1));
  return [
    ...all.filter((x) => x.down).map((x) => put(x, { position: "absolute", start: from(x.c), top: 0, bottom: 0 })),
    ...Array.from({ length: many }, (_, r) => {
      let at = 0;
      const here = all.filter((x) => x.r === r && !x.down).sort((a, b) => a.c - b.c);
      return (
        <NativeView key={`r${r}`} pointerEvents="box-none" style={{ flexDirection: "row", height: rows[r], marginTop: r ? row : 0 }}>
          {here.map((x) => {
            const left = from(x.c) - at;
            at = from(x.c) + x.w;
            return put(x, left ? { marginStart: left } : {});
          })}
        </NativeView>
      );
    }),
  ];
}
interface Item {
  node: ReactNode;
  key: string | number;
  row: number;
  col: number;
  rows: number;
  cols: number;
}
const cellKind = (n: ReactNode, k: Kind): Kind | undefined => {
  if (!isValidElement(n)) return undefined;
  const el = n as El, tag = (el.type as Tagged).tag, own = el.props.style as Record<string, unknown> | undefined;
  // (<Link style={{ gridColumn }}>: what it is given says its place.)
  if (!tag && (own?.gridColumn !== undefined || own?.gridRow !== undefined)) return kindOf(k, "div", { className: el.props.className, style: own });
  return tag ? kindOf(k, tag, tag === "svg" ? {} : el.props) : (k as Memo).parts?.get(el.type);
};
const rowsOf = (n: ReactNode, k: Kind) => (cellKind(n, k)?.cell?.at ? 2 : (cellKind(n, k)?.cell?.row ?? 1));
/** Something in it says a column that it would not come to by itself. */
const strays = (list: ReactNode[], k: Kind, many: number) => {
  let at = 0;
  return list.some((n) => {
    const c = cellKind(n, k)?.cell, span = c?.span === -1 ? many : Math.min(c?.span ?? 1, many);
    if (at + span > many) at = 0;
    const off = !!c && c.from > 0 && c.from <= many && c.from - 1 !== at;
    at = (at + span) % many;
    return off;
  });
};
const isFree = (n: ReactNode, k: Kind) => cellKind(n, k)?.box.position === "absolute";
/** Gives each thing its row and column, as the browser fills a grid: one after the other, over the places taken. */
function placeIn(list: ReactNode[], k: Kind, many: number): Item[] {
  const taken = new Set<number>(), out: Item[] = [];
  let row = 0, col = 0;
  // Those that say their row have it before the others look for a place.
  const all = list.map((node, i) => ({ node, i, own: cellKind(node, k) }));
  for (const { node, i, own } of [...all.filter((x) => x.own?.cell?.at), ...all.filter((x) => !x.own?.cell?.at)]) {
    if (own && (own.layout === "none" || own.box.position === "absolute")) continue;
    const said = own?.cell?.at, was = [row, col];
    if (said) [row, col] = [said - 1, 0];
    const c = own?.cell, cols = c?.span === -1 ? many : Math.min(c?.span ?? 1, many), rows = c?.row ?? 1;
    const fits = (r: number, x: number) => {
      if (x + cols > many) return false;
      for (let a = r; a < r + rows; a++) for (let b = x; b < x + cols; b++) if (taken.has(a * 64 + b)) return false;
      return true;
    };
    const want = c && c.from > 0 && c.from <= many ? c.from - 1 : -1;
    for (;;) {
      // (In a row of its own it stands also where another one is.)
      if (said && col >= many - cols) break;
      if (want >= 0 ? col <= want && fits(row, want) : fits(row, col)) break;
      if (want < 0 && col + 1 < many) col++;
      else (row++, (col = 0));
    }
    const at = want >= 0 ? want : col;
    for (let a = row; a < row + rows; a++) for (let b = at; b < at + cols; b++) taken.add(a * 64 + b);
    out.push({ node, key: isValidElement(node) ? (node.key ?? i) : i, row, col: at, rows, cols });
    if (said) {
      [row, col] = was;
      continue;
    }
    col = at + cols;
    if (col >= many) (row++, (col = 0));
  }
  return out;
}
const cells = new Map<string, Cell>();
function cellOf(_: Kind, w: number, all: number, gap: number): Cell {
  const key = `${w}|${all}|${gap}`;
  let c = cells.get(key);
  if (!c) {
    if (cells.size > 500) cells.clear();
    cells.set(key, (c = { w, all, gap }));
  }
  return c;
}

export { send };
