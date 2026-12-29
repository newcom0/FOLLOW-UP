// What the website's board uses of `@dnd-kit/core`, made for a finger: a card is lifted by holding it for a moment (a
// swipe still scrolls), a copy of it follows the finger, the board moves along when the finger comes near its edge, and the
// column under it is told. The board itself (features/tasks/components/kanban.tsx) is the website's own file.
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { unstable_NativeView as NativeView } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, type SharedValue } from "react-native-reanimated";
import { holdScroll } from "@/shared/phone/touches";
import { pick, tap } from "@/shared/phone/haptics";

type Id = string | number;
interface Active {
  id: Id;
}
export interface DragEndEvent {
  active: Active;
  over: Active | null;
}
type Said = (e: DragEndEvent) => string | undefined | void;
export type Announcements = Partial<Record<"onDragStart" | "onDragOver" | "onDragEnd" | "onDragCancel" | "onDragMove", Said>>;
interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}
/** Only for the keyboard, which moves nothing here. */
export type KeyboardCoordinateGetter = (e: { code: string }, o: { currentCoordinates: { x: number; y: number }; context: { collisionRect: Box | null; droppableRects: Map<Id, Box> } }) => { x: number; y: number } | undefined;

interface Board {
  lifted: Id | null;
  over: Id | null;
  drops: Map<Id, HTMLElement>;
  /** A finger on something that can be lifted. */
  press(id: Id, el: HTMLElement, x: number, y: number): void;
  move(x: number, y: number): void;
  leave(): void;
  /** Where the copy stands: its corner on the screen. */
  x: SharedValue<number>;
  y: SharedValue<number>;
}
const BoardCtx = createContext<Board | null>(null);
/** Held for so long without moving further than this, it is lifted (the website's own numbers). */
const HOLD = 250, STILL = 8;
/** This near the edge of the board it moves along. */
const EDGE = 56;

const inside = (r: DOMRect, x: number, y: number) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
interface Props {
  sensors?: unknown;
  collisionDetection?: CollisionDetection;
  accessibility?: unknown;
  onDragStart?: (e: { active: Active }) => void;
  onDragEnd?: (e: DragEndEvent) => void;
  onDragCancel?: () => void;
  children: ReactNode;
}
export function DndContext({ children, ...props }: Props) {
  const [lifted, setLifted] = useState<Id | null>(null), [over, setOver] = useState<Id | null>(null);
  const x = useSharedValue(0), y = useSharedValue(0);
  const told = useRef(props);
  useEffect(() => void (told.current = props));
  const me = useMemo(() => {
    const drops = new Map<Id, HTMLElement>();
    let id: Id | null = null, el: HTMLElement | null = null, wait: ReturnType<typeof setTimeout> | null = null;
    let from = { x: 0, y: 0 }, corner = { x: 0, y: 0 }, at = { x: 0, y: 0 }, up = false, on: Id | null = null, along = 0, release: (() => void) | null = null;
    const find = () => {
      let now: Id | null = null;
      for (const [key, drop] of drops) if (inside(drop.getBoundingClientRect(), at.x, at.y)) now = key;
      if (now === on) return;
      on = now;
      setOver(now);
      if (now !== null) tap();
    };
    /** The boards and lists round the card move while the finger stays at their edge. */
    const drift = () => {
      along = 0;
      if (!up || !el) return;
      for (const box of scrollers) {
        const r = box.getBoundingClientRect();
        if (!inside(r, Math.min(r.right, Math.max(r.left, at.x)), at.y)) continue;
        const push = (p: number, a: number, b: number) => (p < a + EDGE ? -(a + EDGE - p) : p > b - EDGE ? p - (b - EDGE) : 0) * 0.28;
        if (box.scrollWidth > box.clientWidth + 1) {
          const by = push(at.x, Math.max(0, r.left), Math.min(window.innerWidth, r.right));
          if (by) box.scrollLeft += by;
        }
      }
      find();
      along = requestAnimationFrame(drift);
    };
    let scrollers: HTMLElement[] = [];
    const lift = () => {
      wait = null;
      if (!el || id === null) return;
      up = true;
      const r = el.getBoundingClientRect();
      corner = { x: r.left, y: r.top };
      x.value = corner.x;
      y.value = corner.y;
      release = holdScroll();
      pick();
      const first = drops.values().next().value;
      scrollers = [];
      for (let p = first?.parentElement ?? null; p; p = p.parentElement) if (p.scrollWidth > p.clientWidth + 1) scrollers.push(p);
      setLifted(id);
      told.current.onDragStart?.({ active: { id } });
      find();
      along = requestAnimationFrame(drift);
    };
    const end = (drop: boolean) => {
      if (wait) clearTimeout(wait);
      wait = null;
      if (along) cancelAnimationFrame(along);
      release?.();
      release = null;
      if (up && id !== null) {
        const last = on;
        setLifted(null);
        setOver(null);
        if (drop) {
          told.current.onDragEnd?.({ active: { id }, over: last === null ? null : { id: last } });
        } else told.current.onDragCancel?.();
      }
      up = false;
      on = null;
      id = null;
      el = null;
    };
    return {
      drops,
      press(key: Id, on_: HTMLElement, px: number, py: number) {
        end(false);
        id = key;
        el = on_;
        from = at = { x: px, y: py };
        wait = setTimeout(lift, HOLD);
      },
      move(px: number, py: number) {
        at = { x: px, y: py };
        if (up) {
          x.value = corner.x + px - from.x;
          y.value = corner.y + py - from.y;
        } else if (wait && Math.hypot(px - from.x, py - from.y) > STILL) end(false);
      },
      leave: () => end(true),
      cancel: () => end(false),
      isUp: () => up,
    };
  }, [x, y]);
  useEffect(() => () => me.cancel(), [me]);
  const board = useMemo<Board>(() => ({ lifted, over, drops: me.drops, press: me.press, move: me.move, leave: me.leave, x, y }), [lifted, over, me, x, y]);
  return (
    <BoardCtx value={board}>
      <NativeView
        style={{ flexGrow: 1, flexShrink: 1 }}
        onTouchMove={(e) => me.move(e.nativeEvent.pageX, e.nativeEvent.pageY)}
        onTouchEnd={() => me.leave()}
        // The phone took the touch away (a call, a pull from the edge): no more of it comes, so a card in the air goes back.
        onTouchCancel={() => me.cancel()}
        onResponderTerminate={() => me.cancel()}
        // Once it is lifted the finger is ours: no list under it scrolls and nothing is pressed when it goes up.
        onMoveShouldSetResponderCapture={() => me.isUp()}
        onResponderTerminationRequest={() => false}
        onResponderMove={(e) => me.move(e.nativeEvent.pageX, e.nativeEvent.pageY)}
        onResponderRelease={() => me.leave()}
      >
        {children}
      </NativeView>
    </BoardCtx>
  );
}

/** The copy that follows the finger. */
export function DragOverlay({ children }: { children?: ReactNode; dropAnimation?: null }) {
  const board = use(BoardCtx);
  if (!board || board.lifted === null || !children) return null;
  return <Copy x={board.x} y={board.y}>{children}</Copy>;
}
function Copy({ x, y, children }: { x: SharedValue<number>; y: SharedValue<number>; children: ReactNode }) {
  const at = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { translateY: y.value }] }));
  return (
    <Animated.View pointerEvents="none" style={[{ position: "absolute", top: 0, left: 0 }, at]}>
      {children}
    </Animated.View>
  );
}

export function useDroppable({ id }: { id: Id }) {
  const board = use(BoardCtx), drops = board?.drops;
  const setNodeRef = useCallback(
    (el: HTMLElement | null) => {
      if (el) drops?.set(id, el);
      else drops?.delete(id);
    },
    [drops, id],
  );
  return { setNodeRef, isOver: board?.over === id };
}
export function useDraggable({ id, disabled }: { id: Id; disabled?: boolean }) {
  const board = use(BoardCtx), el = useRef<HTMLElement | null>(null), press = board?.press;
  const setNodeRef = useCallback((to: HTMLElement | null) => void (el.current = to), []);
  const listeners = useMemo(
    () => ({
      onTouchStart: (e: { clientX: number; clientY: number }) => {
        if (el.current) press?.(id, el.current, e.clientX, e.clientY);
      },
    }),
    [press, id],
  );
  const attributes = { role: "button", tabIndex: 0, "aria-disabled": !!disabled };
  return { attributes, listeners: (disabled ? undefined : listeners) as unknown as React.HTMLAttributes<HTMLElement> | undefined, setNodeRef, isDragging: board?.lifted === id };
}

/* The website says with these when a drag begins; here it is always a held finger. */
export const MouseSensor = "mouse", TouchSensor = "touch", KeyboardSensor = "keyboard";
export const useSensor = (kind: string, options?: unknown) => ({ kind, options });
export const useSensors = (...all: unknown[]) => all;
/* Which column is meant: here always the one under the finger, found by the board itself (find()). */
export type CollisionDetection = (args: unknown) => { id: Id }[];
export const pointerWithin: CollisionDetection = () => [], rectIntersection: CollisionDetection = () => [];
