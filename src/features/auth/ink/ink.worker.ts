// The worker that draws the sign-in page's ink (./beside.ts says why it is one). It may wait for the graphics card as
// long as it takes: nobody else stands still meanwhile.
import type { FromInk, ToInk } from "./beside";
import { createFluid, type Fluid } from "./fluid";

// (TypeScript knows `self` as a page's window here.)
const page = self as unknown as { postMessage(m: FromInk): void; onmessage: ((e: MessageEvent<ToInk>) => void) | null };
let fluid: Fluid | null = null;

/** Says so once the card is through with the picture, which is how the page knows that it can keep up. */
const whenDrawn = () => {
  if (fluid!.settled()) page.postMessage("drawn");
  else setTimeout(whenDrawn, 2);
};

page.onmessage = ({ data }) => {
  if (Array.isArray(data)) {
    for (const [what, ...rest] of data) (fluid![what] as (...a: unknown[]) => void)(...rest);
    return whenDrawn();
  }
  data.canvas.addEventListener("webglcontextlost", () => page.postMessage("lost"));
  fluid = createFluid(data.canvas, data.quality);
  page.postMessage(fluid ? "ready" : "none");
};
