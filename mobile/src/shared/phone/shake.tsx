// The page shakes for a nudge (chat/components/nudge-pop.tsx). The website says so on <html> and its styles shake the page
// (app/chat.css, `nudge-shake`): here every look would be worked out again for that, twice, just as the nudge comes down.
// So that mark is not kept (./browser.ts), and the page is moved as it is.
import { useSyncExternalStore, type ReactNode } from "react";
import { StyleSheet } from "react-native";
import Animated from "react-native-reanimated";

/** The same places at the same moments as in the styles. */
const AT = [[0, 0], [-9, 2], [9, -2], [-7, -2], [7, 2], [-9, 2], [9, -2], [-7, -2], [7, 2], [-3, 0], [0, 0]], MS = 650;
const shake = () => ({
  animationName: Object.fromEntries(AT.map(([translateX, translateY], i) => [`${i * 10}%`, { transform: [{ translateX }, { translateY }] }])),
  animationDuration: MS,
  animationTimingFunction: "linear" as const,
});
/** Two of them, in turn: one that comes while the last one still shakes begins anew. */
const SHAKES = [shake(), shake()];

let count = 0, now = 0;
let still: ReturnType<typeof setTimeout>;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());
export function shakePage() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  now = ++count;
  tell();
  clearTimeout(still);
  still = setTimeout(() => {
    now = 0;
    tell();
  }, MS + 50);
}
/** Moved only while it shakes: at rest there is nothing on the page. */
export function Shaken({ children }: { children: ReactNode }) {
  const at = useSyncExternalStore((l) => (listeners.add(l), () => void listeners.delete(l)), () => now);
  return <Animated.View style={at ? [styles.fill, SHAKES[at % 2]] : styles.fill}>{children}</Animated.View>;
}
const styles = StyleSheet.create({ fill: { flex: 1 } });
