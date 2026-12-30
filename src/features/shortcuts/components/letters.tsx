import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { comboOf } from "@/shared/keys";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { lettersFor, pressIt, targetsInSight, type Target } from "../letters";

/**
 * A letter on everything that can be pressed on this page or window; its letter presses it (the CEO, 30 December 2026,
 * TSK-1557: "I want the user to reach everything in this system with the keyboard only"). Escape, a scroll or the mouse
 * takes them away.
 */
export function Letters({ onDone }: { onDone: () => void }) {
  const { tr } = useFmt();
  const layer = useRef<HTMLDivElement>(null);
  const [all] = useState<(Target & { word: string })[]>(() => {
    const seen = targetsInSight(), words = lettersFor(seen.length);
    return seen.slice(0, words.length).map((t, i) => ({ ...t, word: words[i] }));
  });
  const [typed, setTyped] = useState("");

  // Over an open window too: that is in the browser's top layer, and so are these.
  useLayoutEffect(() => layer.current?.showPopover?.(), []);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  useEffect(() => {
    if (!all.length) return done.current();
    let so = "";
    const onKey = (e: KeyboardEvent) => {
      if (["Shift", "Control", "Alt", "Meta"].includes(e.key)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      const letter = e.key === "Backspace" ? "" : comboOf({ ...pick(e), shiftKey: false });
      if (letter === null || e.key === "Escape") return done.current();
      so = letter ? so + letter : so.slice(0, -1);
      const hit = all.find((t) => t.word === so);
      if (hit) {
        done.current();
        return pressIt(hit.el);
      }
      if (!all.some((t) => t.word.startsWith(so))) return done.current();
      setTyped(so);
    };
    const away = () => done.current();
    window.addEventListener("keydown", onKey, true);
    for (const what of ["pointerdown", "wheel", "resize", "blur"]) window.addEventListener(what, away, { capture: true, passive: true });
    return () => {
      window.removeEventListener("keydown", onKey, true);
      for (const what of ["pointerdown", "wheel", "resize", "blur"]) window.removeEventListener(what, away, { capture: true });
    };
  }, [all]);

  return createPortal(
    <div ref={layer} popover="manual" className="key-letters">
      <span role="status" className="sr-only">
        {tr("على كل زر حرف. اكتبه لتضغط الزر، وEsc للإلغاء.", "Every button has a letter. Type it to press the button, Esc to cancel.")}
      </span>
      {all.map((t) => (
        <b key={t.word} aria-hidden="true" dir="ltr" className={cn(!t.word.startsWith(typed) && "is-out")} style={{ left: t.x, top: t.y }}>
          {typed && t.word.startsWith(typed) && <i>{typed}</i>}
          {t.word.slice(t.word.startsWith(typed) ? typed.length : 0)}
        </b>
      ))}
    </div>,
    document.body,
  );
}
const pick = ({ key, code, ctrlKey, metaKey, altKey, shiftKey }: KeyboardEvent) => ({ key, code, ctrlKey, metaKey, altKey, shiftKey });
