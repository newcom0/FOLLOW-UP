// The browser's 2D canvas on the phone: the website's drawings run on it unchanged. `installCanvas` (called once at the
// start) gives them the browser's names; the views show what they draw.
export { installCanvas } from "./install";
export { Canvas2D, CanvasView, SurfaceView, type Canvas2DProps } from "./view";
export { CanvasTag, type CanvasTagProps } from "./tag";
export { play } from "./loop";
export { fontsReady } from "./text";
