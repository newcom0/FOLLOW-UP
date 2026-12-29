// `createPortal(what, document.body)`: what stands over the whole page (a small menu, a panel at the edge). It is drawn by
// the nearest <Over>, the last thing in the page or in a window over it, with everything its own place knew: React
// Native has no portals of its own, so the contexts from there are carried along.
import { Component, createContext, Fragment, use, useId, useLayoutEffect, useState, useSyncExternalStore, type Context, type ReactNode } from "react";
import { unstable_NativeView as NativeView } from "react-native";
import { HereCtx } from "./element";

interface Room {
  put(id: string, body: ReactNode): void;
  take(id: string): void;
  watch(l: () => void): () => void;
  all(): readonly (readonly [string, ReactNode])[];
}
export function makeRoom(): Room {
  let all: (readonly [string, ReactNode])[] = [];
  const listeners = new Set<() => void>();
  const tell = () => listeners.forEach((l) => l());
  return {
    put(id, body) {
      const at = all.findIndex(([i]) => i === id);
      all = at < 0 ? [...all, [id, body]] : all.map((x, i) => (i === at ? [id, body] : x));
      tell();
    },
    take(id) {
      all = all.filter(([i]) => i !== id);
      tell();
    },
    watch(l) {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    all: () => all,
  };
}
export const RoomCtx = createContext<Room | null>(null);
/** Rooms of elements that were made for it (`createPortal(what, el)`, ./dom.ts keeps nothing of it). */
const rooms = new WeakMap<object, Room>();
export const giveRoom = (el: object, room: Room) => void rooms.set(el, room);

interface Fiber {
  type: unknown;
  return: Fiber | null;
}
const CONTEXT = Symbol.for("react.context");
/** Knows which contexts stand round it, and gives them to what is drawn somewhere else. */
class Portal extends Component<{ children: ReactNode; to: object | null }> {
  private list: Context<unknown>[] | null = null;
  render() {
    if (!this.list) {
      const seen = new Set<Context<unknown>>();
      for (let f = (this as unknown as { _reactInternals: Fiber })._reactInternals.return; f; f = f.return)
        if (typeof f.type === "object" && f.type !== null && (f.type as { $$typeof?: symbol }).$$typeof === CONTEXT) seen.add(f.type as Context<unknown>);
      seen.delete(HereCtx as unknown as Context<unknown>);
      seen.delete(RoomCtx as unknown as Context<unknown>);
      this.list = [...seen];
    }
    return <Carry list={this.list} to={this.props.to}>{this.props.children}</Carry>;
  }
}
function Carry({ list, to, children }: { list: Context<unknown>[]; to: object | null; children: ReactNode }) {
  const near = use(RoomCtx), room = (to && rooms.get(to)) || near, id = useId();
  let body = children;
  for (const Ctx of list) body = <Ctx value={use(Ctx)}>{body}</Ctx>;
  useLayoutEffect(() => room?.put(id, body));
  useLayoutEffect(() => () => room?.take(id), [room, id]);
  return null;
}
export const createPortal = (children: ReactNode, to?: object | null, key?: string | null) => (
  <Portal key={key} to={to ?? null}>
    {children}
  </Portal>
);

/** Draws what was sent to a room. A new thing there is told to whoever puts it beside its button (they listen to "resize"). */
export function RoomView({ room }: { room: Room }) {
  const all = useSyncExternalStore(room.watch, room.all);
  const ids = all.map(([id]) => id).join();
  useLayoutEffect(() => {
    if (ids) window.dispatchEvent({ type: "resize" } as Event);
  }, [ids]);
  return all.map(([id, body]) => <Fragment key={id}>{body}</Fragment>);
}
/** A page, and over it what its parts send to its body. */
export function Over({ children }: { children: ReactNode }) {
  const [room] = useState(makeRoom);
  return (
    <>
      <RoomCtx value={room}>{children}</RoomCtx>
      <NativeView pointerEvents="box-none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}>
        <RoomCtx value={room}>
          <RoomView room={room} />
        </RoomCtx>
      </NativeView>
    </>
  );
}
