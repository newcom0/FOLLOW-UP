// Words with something small that floats at the end of their last line (the time in a message): beside them where there is
// room, on a line of its own where there is none. The line of words keeps a gap at its end as wide as that thing, and the
// thing stands over the gap.
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { unstable_NativeView as NativeView } from "react-native";

const RTL = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/, LETTER = /[A-Za-z\u00c0-\u024f\u0370-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/;
interface El {
  offsetWidth: number;
  offsetHeight: number;
  textContent: string;
}
/** Most of them are as wide as the one before: then nothing has to be drawn twice. */
let last = { w: 0, h: 0 };

export function Beside({ dir, own, line, before, after, words, children }: {
  /** Which way the words run; "auto": as their first letter says. */
  dir: "rtl" | "ltr" | "auto";
  own: "rtl" | "ltr";
  /** How high a line is, and the gaps at the thing's sides. */
  line: number;
  before: number;
  after: number;
  words: (gap: ReactNode) => ReactNode;
  children: ReactNode;
}) {
  const text = useRef<El | null>(null), thing = useRef<El | null>(null);
  const [at, setAt] = useState(() => ({ ...last, way: dir === "auto" ? own : dir }));
  useLayoutEffect(() => {
    const t = thing.current, letter = dir === "auto" ? LETTER.exec(text.current?.textContent ?? "")?.[0] : undefined;
    if (!t?.offsetWidth) return;
    const w = t.offsetWidth + 1, h = t.offsetHeight, way = dir !== "auto" ? dir : letter ? (RTL.test(letter) ? "rtl" : "ltr") : own;
    // (Its height is a dot more or less by where it stands, and where it stands comes from its height: a dot is no change.)
    // eslint-disable-next-line react-hooks/set-state-in-effect -- its size is known only once it stands there
    setAt((was) => (was.way === way && Math.abs(was.h - h) < 2 && was.w >= w && was.w - w < 5 ? was : (last = { w, h }, { w, h, way })));
  });
  const end = at.way === "rtl" ? "left" : "right";
  return (
    <>
      <NativeView ref={text as never} pointerEvents="box-none">
        {words(<NativeView key="gap" style={{ width: at.w, height: 1 }} />)}
      </NativeView>
      <NativeView ref={thing as never} pointerEvents="box-none" style={{ position: "absolute", bottom: at.h ? line - at.h : 0, [end]: end === "left" ? -before : -after }}>
        {children}
      </NativeView>
    </>
  );
}
