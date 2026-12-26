import type { Camera, Object3D, WebGLRenderer } from "three";

/** It never waits longer than this (ms): then the first picture is drawn as it is. */
const LONGEST = 2500;

/**
 * Has the graphics card prepare a scene's programs (its shaders) in the background, and calls `then` when the first
 * picture can be drawn at once. Drawn without it, the page stands still until every program is ready: 0.6 seconds
 * right after signing in, on a fast laptop (TSK-1219). `scenes` is asked a moment later, when the scene is complete.
 * Returns what gives it up (the scene is taken down).
 */
export function warmUp(renderer: Pick<WebGLRenderer, "compileAsync">, scenes: () => [Object3D, Camera][], then: () => void): () => void {
  let over = false;
  const go = () => {
    if (over) return;
    over = true;
    clearTimeout(limit);
    then();
  };
  const limit = setTimeout(go, LONGEST);
  const prepare = async () => {
    await Promise.resolve();
    if (!over) await Promise.all(scenes().map(([scene, camera]) => renderer.compileAsync(scene, camera)));
  };
  // A device that can't: the first drawing does it, as before.
  prepare().then(go, go);
  return () => {
    over = true;
    clearTimeout(limit);
  };
}
