// The finger, told to the window as the browser tells it: the ink of the sign-in page and the scenes listen there, for they
// are behind everything and never get a touch themselves. On the root of the app: <View {...touches} style={{ flex: 1 }}>.
import type { GestureResponderEvent } from "react-native";

const tell = (type: string) => (e: GestureResponderEvent) => {
  const { pageX, pageY, identifier } = e.nativeEvent;
  window.dispatchEvent({ type, pointerType: "touch", pointerId: Number(identifier) || 0, clientX: pageX, clientY: pageY, timeStamp: e.timeStamp } as unknown as Event);
};
export const touches = { onTouchStart: tell("pointerdown"), onTouchMove: tell("pointermove"), onTouchEnd: tell("pointerup"), onTouchCancel: tell("pointercancel") };

/* While something is carried by the finger, nothing under it may scroll by itself. */
let held = 0;
const holders = new Set<() => void>();
export const scrollIsHeld = () => held > 0;
export function onScrollHeld(l: () => void) {
  holders.add(l);
  return () => void holders.delete(l);
}
/** Returns the way to let go. */
export function holdScroll() {
  held++;
  holders.forEach((l) => l());
  let done = false;
  return () => {
    if (done) return;
    done = true;
    held--;
    holders.forEach((l) => l());
  };
}
