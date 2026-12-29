// The app and the windows over it are layers. What must be over everything (a message, a list to choose from) is drawn by
// the layer that is on top at that moment: a window of the phone's own covers all that the app draws under it.
import { use, useId, useLayoutEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { boxHere, HereCtx } from "@/html/element";
import { kindOf, type Kind } from "@/html/kinds";
import { makeRoom, RoomCtx, RoomView } from "@/html/portal";
import { Paper } from "@/shared/theme/theme";
import { usePlace } from "./address";

/** The app itself. Its <Pickers /> and its messages belong to this one. */
export const GROUND = "ground";

let layers: string[] = [];
interface Asked {
  id: number;
  layer: string;
  draw: () => ReactNode;
  /** Its layer went away under it: `gone` for good, or only out of sight with its page. */
  lost: (gone: boolean) => void;
}
let asked: Asked[] = [];
let count = 0;
let grounds = 0;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export const topLayer = () => layers[layers.length - 1] ?? GROUND;
export const useTopLayer = () => useSyncExternalStore(subscribe, topLayer);

function lose(layer: string, gone: boolean) {
  const lost = asked.filter((a) => a.layer === layer);
  asked = asked.filter((a) => a.layer !== layer);
  lost.forEach((a) => a.lost(gone));
}
/**
 * A window that is there now, over what was there before it. One on its way down (`open` false) takes nothing new.
 * `seen` false: its page is under another one. What was asked in it does not come back with it: the field that asked is a
 * new one then, and two windows that come up at once stand the wrong way round.
 */
export function useLayer(open: boolean, seen = true): string {
  const id = useId(), on = open && seen;
  useLayoutEffect(() => {
    if (!on) return;
    layers = [...layers, id];
    tell();
    return () => {
      layers = layers.filter((l) => l !== id);
      tell();
    };
  }, [id, on]);
  useLayoutEffect(() => {
    if (!seen) lose(id, false);
  }, [id, seen]);
  useLayoutEffect(() => () => lose(id, true), [id]);
  return id;
}

/** Draws something over what is on top now, until the answer's `done` is called. Null: nobody is there to draw it. */
export function drawOver(draw: (done: () => void) => ReactNode, lost: (gone: boolean) => void): (() => void) | null {
  const layer = topLayer();
  if (layer === GROUND && !grounds) return null;
  const id = ++count;
  const done = () => {
    asked = asked.filter((a) => a.id !== id);
    tell();
  };
  asked = [...asked, { id, layer, draw: () => draw(done), lost }];
  tell();
  return done;
}

/** For what was asked over a page: true once another page is open (an alert was pressed). Then nobody waits for the answer. */
export function useLeft(): boolean {
  const { path } = usePlace(), [first] = useState(path);
  return path !== first;
}

const all = () => asked;
/** Where a layer draws them. */
export function LayerHost({ layer }: { layer: string }) {
  const here = useSyncExternalStore(subscribe, all);
  useLayoutEffect(() => {
    if (layer !== GROUND) return;
    grounds++;
    return () => void grounds--;
  }, [layer]);
  // They are windows: at Christmas the page is dark and its windows are white.
  return (
    <>
      {here.filter((a) => a.layer === layer).map((a) => (
        <Paper key={a.id} on="window">
          {a.draw()}
        </Paper>
      ))}
      {layer !== GROUND && <WindowRoom layer={layer} />}
    </>
  );
}

/* ── What the page itself sends over everything ── */
const rooms = new Map<string, ReturnType<typeof makeRoom>>();
/** What stands in this and is sent to the page's body (`createPortal`) is drawn over the window that is on top, and goes along when that one closes. */
export function OnTop({ children }: { children: ReactNode }) {
  const page = use(RoomCtx), top = useSyncExternalStore(subscribe, () => rooms.get(topLayer()));
  return <RoomCtx value={top ?? page}>{children}</RoomCtx>;
}
/** The place for it in a window, in the window's own colours: a dark page may have light windows. */
function WindowRoom({ layer }: { layer: string }) {
  const [room] = useState(makeRoom), here = use(HereCtx);
  useLayoutEffect(() => {
    rooms.set(layer, room);
    tell();
    return () => {
      rooms.delete(layer);
      tell();
    };
  }, [layer, room]);
  const own = useMemo(() => {
    let body: Kind | null = here?.kind ?? null;
    while (body?.parent && body.tag !== "body") body = body.parent;
    return body && boxHere(kindOf(body, "dialog", { open: true }));
  }, [here]);
  // (An ordinary <View>: the bare one, as in html/portal.tsx, kept every finger from the window under it.)
  return own && (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      <HereCtx value={own}>
        <RoomCtx value={room}>
          <RoomView room={room} />
        </RoomCtx>
      </HereCtx>
    </View>
  );
}
