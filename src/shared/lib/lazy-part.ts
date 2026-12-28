// Parts of the site that are downloaded when they are needed, not with the first page. `import()` alone waits until the
// part is drawn; `warm()` lets whoever knows it is about to be needed (the start of the page, a pointer over its link)
// ask for it before that, so nobody waits for it. Once it is here it is drawn at once: React's own lazy() waits a
// moment even then, and shows what stands in its place for that moment.
import { createElement, use } from "react";

export type LazyPart<P> = ((props: P) => React.ReactNode) & {
  /** Downloads it now, once. It never fails: drawing the part does, as with any part that could not be downloaded. */
  warm: () => Promise<void>;
};

export function lazyPart<P extends object = object>(load: () => Promise<React.ComponentType<P>>): LazyPart<P> {
  let part: React.ComponentType<P> | null = null;
  let asked: Promise<React.ComponentType<P>> | null = null;
  const ask = () =>
    (asked ??= load().then((loaded) => {
      part = loaded;
      return loaded;
    }));
  const Part = (props: P) => createElement(part ?? use(ask()), props);
  const warm = () =>
    ask().then(
      () => {},
      () => {
        // No connection just now: the next one who asks tries again.
        asked = null;
      },
    );
  return Object.assign(Part, { warm });
}
