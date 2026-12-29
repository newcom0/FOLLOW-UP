// The browser's `<dialog>`, where the website writes one itself (the picture viewer, a celebration, a server's
// settings): a window over the whole screen. `showModal()` and `close()` are the browser's; the phone's Back is Escape.
import { StatusBar } from "expo-status-bar";
import { use, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type Ref } from "react";
import { Modal, StyleSheet, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { boxHere, draw, HereCtx, Over } from "@/html";
import { isDark } from "@/html/css/color";
import { lookOf, makeEvent } from "@/html/events";
import type { Props } from "@/html/kinds";
import { ToastHost } from "@/shared/ui/toast";
import { useOnTop } from "./address";
import { backIn } from "./back";
import { useKeyboard } from "./keyboard";
import { LayerHost, topLayer, useLayer } from "./layers";

type Told = ((e: unknown) => void) | undefined;

export function FullWindow(props: Props) {
  const { ref, children, ...rest } = props as Props & { ref?: Ref<unknown>; children?: ReactNode };
  const here = use(HereCtx), [open, setOpen] = useState(false), [dark, setDark] = useState(true);
  const state = useRef({ open: false, el: null as object | null, now: props });
  useLayoutEffect(() => {
    state.current.now = props;
  });
  // The element that the website holds is there also while the window is closed: it opens itself.
  const own = useMemo(() => {
    const s = state;
    const turn = (to: boolean) => {
      if (s.current.open === to) return;
      s.current.open = to;
      setOpen(to);
      if (!to) (s.current.now.onClose as Told)?.(makeEvent("close", element));
    };
    const parts: Record<string, unknown> = { showModal: () => turn(true), show: () => turn(true), close: () => turn(false), returnValue: "" };
    const element: object = new Proxy({}, {
      get(_, name) {
        if (name === "open") return s.current.open;
        if (typeof name === "string" && name in parts) return parts[name];
        const el = s.current.el as Record<PropertyKey, unknown> | null, v = el?.[name];
        if (typeof v === "function") return (v as (...a: unknown[]) => unknown).bind(el);
        // Asked while it is closed: nothing is in it.
        return el ? v : name === "querySelector" ? () => null : name === "querySelectorAll" ? () => [] : name === "contains" ? () => false : /^(focus|blur|addEventListener|removeEventListener)$/.test(String(name)) ? () => {} : undefined;
      },
      set: () => true,
    });
    return element;
  }, []);
  useImperativeHandle(ref, () => own, [own]);
  // Under another page it is not there, like every window of a page (ui/sheet.tsx).
  const seen = useOnTop(), layer = useLayer(open, seen);
  const keys = useKeyboard(() => topLayer() === layer);
  if (!open || !seen) return null;
  // The phone's clock is readable on it. One without a colour of its own (a celebration) lies on the dimmed page.
  const shown = () => setDark(isDark((lookOf(state.current.el)?.box.backgroundColor as string | undefined) ?? "transparent"));
  const leave = () => {
    const e = makeEvent("cancel", own);
    (props.onCancel as Told)?.(e);
    if (!e.defaultPrevented) (own as { close: () => void }).close();
  };
  return (
    <Modal visible onShow={shown} transparent statusBarTranslucent navigationBarTranslucent animationType={window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "none" : "fade"} onRequestClose={backIn(leave)}>
      <GestureHandlerRootView style={styles.fill}>
        <StatusBar style={dark ? "light" : "dark"} />
        <View style={[StyleSheet.absoluteFill, styles.behind]} />
        {/* It stands in the room over the keyboard. */}
        <View style={[styles.fill, styles.middle, { marginBottom: keys, direction: here.kind.dir as "rtl" | "ltr" }]}>
          <HereCtx value={boxHere(here.kind)}>
            <Over>
              <Inside {...rest} open ref={(el: object | null) => void (state.current.el = el)}>
                {children}
              </Inside>
            </Over>
          </HereCtx>
        </View>
        <LayerHost layer={layer} />
        <ToastHost layer={layer} keys={keys} />
      </GestureHandlerRootView>
    </Modal>
  );
}
const Inside = (props: Props) => draw("dialog", props);

const styles = StyleSheet.create({ fill: { flex: 1 }, middle: { alignItems: "center", justifyContent: "center" }, behind: { backgroundColor: "rgba(0, 0, 0, 0.4)" } });
