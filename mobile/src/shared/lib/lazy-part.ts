// The website downloads a part of itself when it is needed (lazy-part.ts there). The phone has it already: it is read from
// the app when it is first drawn, and drawn at once.
import { createElement, use } from "react";

export type LazyPart<P> = ((props: P) => React.ReactNode) & { warm: () => Promise<void> };

export function lazyPart<P extends object = object>(load: () => Promise<React.ComponentType<P>>): LazyPart<P> {
  let part: React.ComponentType<P> | null = null;
  let asked: Promise<React.ComponentType<P>> | null = null;
  const ask = () =>
    (asked ??= load().then((loaded) => {
      part = loaded;
      return loaded;
    }));
  const Part = (props: P) => {
    if (!part) ask();
    // Made of two parts of the app: together they are ready a moment later.
    return createElement(part ?? use(asked!), props);
  };
  const warm = async () => void (await ask());
  return Object.assign(Part, { warm });
}
