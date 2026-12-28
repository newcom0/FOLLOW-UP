// The app and the windows over it are layers. What must be over everything (a message, a list to choose from) is drawn by
// the layer that is on top at that moment: a window of the phone's own covers all that the app draws under it.
import { useId, useLayoutEffect, useSyncExternalStore, type ReactNode } from "react";
import { Paper } from "@/shared/theme/theme";

/** The app itself. Its <Pickers /> and its messages belong to this one. */
export const GROUND = "ground";

let layers: string[] = [];
interface Asked {
  id: number;
  layer: string;
  draw: () => ReactNode;
  /** Its layer went away under it. */
  lost: () => void;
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

/** A window that is there now, over what was there before it. One on its way down (`open` false) takes nothing new. */
export function useLayer(open: boolean): string {
  const id = useId();
  useLayoutEffect(() => {
    if (!open) return;
    layers = [...layers, id];
    tell();
    return () => {
      layers = layers.filter((l) => l !== id);
      tell();
    };
  }, [id, open]);
  useLayoutEffect(
    () => () => {
      const lost = asked.filter((a) => a.layer === id);
      asked = asked.filter((a) => a.layer !== id);
      lost.forEach((a) => a.lost());
    },
    [id],
  );
  return id;
}

/** Draws something over what is on top now, until the answer's `done` is called. Null: nobody is there to draw it. */
export function drawOver(draw: (done: () => void) => ReactNode, lost: () => void): (() => void) | null {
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
  return here.filter((a) => a.layer === layer).map((a) => (
    <Paper key={a.id} on="window">
      {a.draw()}
    </Paper>
  ));
}
