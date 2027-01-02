// The ink beside the page: the fluid (./fluid.ts) runs in a worker, and the page only tells it what to do.
//
// Why: whoever asks the graphics card for a drawing surface stands still until it answers. On the page that was about a
// quarter of a second at every first visit, and on a busy computer once 27 seconds in which nobody could sign in
// (measured, 2 January 2027). Here only the ink is late; the form never waits for it.
import type { Fluid, Quality } from "./fluid";

/** What the page may tell the ink; none of it is answered. */
type Told = "resize" | "setQuality" | "setColors" | "drop" | "push" | "step" | "draw";
export type Order = { [K in Told]: [what: K, ...Parameters<Fluid[K]>] }[Told];
/** The first message hands over the canvas, each one after it is a picture's orders. */
export type ToInk = { canvas: OffscreenCanvas; quality: Quality } | Order[];
/** "none": it cannot be drawn well here. "drawn": the card is through with the last picture. "lost": the card is gone. */
export type FromInk = "ready" | "none" | "drawn" | "lost";

export interface FluidBeside extends Pick<Fluid, Told | "destroy"> {
  /** The card is still at the last picture: another one now would only wait behind it. */
  busy(): boolean;
}

/** The ink on this canvas, when it is ready; null when it cannot be drawn well here (then there is a still picture). */
export async function fluidBeside(canvas: HTMLCanvasElement, quality: Quality): Promise<FluidBeside | null> {
  // A browser from before 2023 has no such worker: the ink is on the page, as it was.
  if (typeof Worker === "undefined" || !("transferControlToOffscreen" in canvas)) {
    const fluid = (await import("./fluid")).createFluid(canvas, quality);
    return fluid && { ...fluid, busy: () => false };
  }

  const worker = new Worker(new URL("./ink.worker.ts", import.meta.url), { type: "module" });
  const tell = (m: ToInk, hand: Transferable[] = []) => worker.postMessage(m, hand);
  let drawing = false;
  const ready = await new Promise<boolean>((answer) => {
    worker.onmessage = ({ data }: MessageEvent<FromInk>) => {
      if (data === "drawn") drawing = false;
      else if (data === "lost") canvas.dispatchEvent(new Event("webglcontextlost", { cancelable: true }));
      else answer(data === "ready");
    };
    // Its file did not load, or it broke: the same as a card that is gone.
    worker.onerror = () => {
      answer(false);
      canvas.dispatchEvent(new Event("webglcontextlost", { cancelable: true }));
    };
    const sheet = canvas.transferControlToOffscreen();
    tell({ canvas: sheet, quality }, [sheet]);
  });
  if (!ready) {
    worker.terminate();
    return null;
  }

  // One message a picture: everything up to its `draw`.
  let orders: Order[] = [];
  const order = (o: Order) => void orders.push(o);
  return {
    resize: (...a) => order(["resize", ...a]),
    setQuality: (...a) => order(["setQuality", ...a]),
    setColors: (...a) => order(["setColors", ...a]),
    drop: (...a) => order(["drop", ...a]),
    push: (...a) => order(["push", ...a]),
    step: (...a) => order(["step", ...a]),
    draw: (...a) => {
      order(["draw", ...a]);
      tell(orders);
      orders = [];
      drawing = true;
    },
    busy: () => drawing,
    destroy: () => worker.terminate(),
  };
}
