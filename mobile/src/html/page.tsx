// The phone's <html> and <body>: the design, the theme, the language and the size that every element's look starts from.
import { use, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { unstable_NativeView as NativeView, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { learn, ready } from "./dom";
import { boxHere, HereCtx } from "./element";
import { makeEvent, touchAt, touchStarts } from "./events";
import { bodyKind, markedKind, type Kind, type Page } from "./kinds";
import { Over } from "./portal";

interface Root {
  dir: "rtl" | "ltr";
  lang: string;
  /** Changes with everything that is written on it (shared/phone/browser.ts). */
  now(): { attrs: Record<string, string>; classes: string[]; vars: Record<string, string> };
  watch(l: () => void): () => void;
}
const root = () => document.documentElement as unknown as Root;
let last = "", page: Page | null = null;
function read(): Page {
  const r = root(), { attrs, classes, vars } = r.now(), key = JSON.stringify([attrs, classes, vars, r.dir, r.lang]);
  if (key !== last || !page) {
    last = key;
    page = { attrs, classes, vars, dir: r.dir, lang: r.lang };
  }
  return page;
}
export const usePage = () => useSyncExternalStore((l) => root().watch(l), read);

/** Every press, told to who closes when it is somewhere else (`document.addEventListener("pointerdown")`). */
const pressed = (e: { target: unknown; nativeEvent: object }) => {
  touchStarts(e);
  void document.dispatchEvent(makeEvent("pointerdown", e.target, { ...touchAt(e), nativeEvent: e.nativeEvent }) as unknown as Event);
};

/** The kind of <body> now. */
export function useBody(calm: boolean): Kind {
  const p = usePage(), { width, height, scale } = useWindowDimensions(), safe = useSafeAreaInsets();
  return useMemo(() => bodyKind(p, { vw: Math.round(width * 10) / 10, vh: Math.round(height * 10) / 10, safe: { top: safe.top, bottom: safe.bottom, left: safe.left, right: safe.right }, calm, dots: scale }), [p, width, height, scale, safe.top, safe.bottom, safe.left, safe.right, calm]);
}

/** What stands in this is drawn as if <html> had these marks: one screen may look different while the others stay. */
export function Marked({ attrs, children }: { attrs: Record<string, string>; children: ReactNode }) {
  const here = use(HereCtx), kind = markedKind(here.kind, attrs);
  return <HereCtx value={useMemo(() => ({ ...here, kind }), [here, kind])}>{children}</HereCtx>;
}

const teach = (el: unknown) => void (el && learn(el));
const NOTHING = { position: "absolute", width: 0, height: 0 } as const;

/** Everything that the website draws stands in this. A window over the page takes it again: a new page in the same look. */
// (The page's colour is <html>'s, behind a see-through <body>.)
export function Body({ children, calm = false, clear, style }: { children: ReactNode; calm?: boolean; /** Without its own paper (a window over the page). */ clear?: boolean; style?: object }) {
  const body = useBody(calm);
  const [first] = useState(() => (el: unknown) => void (el && ready(el)));
  return (
    <NativeView style={[{ flex: 1, direction: body.dir as "rtl", backgroundColor: clear ? undefined : ((body.box.backgroundColor ?? body.parent?.box.backgroundColor) as string) }, style]}>
      {/* Before the page: its parts measure themselves before their own page is there. */}
      <NativeView ref={teach} collapsable={false} style={NOTHING} />
      <NativeView ref={first} collapsable={false} style={{ flex: 1 }} onTouchStart={pressed}>
        <HereCtx value={boxHere(body)}>
          <Over>{children}</Over>
        </HereCtx>
      </NativeView>
    </NativeView>
  );
}
