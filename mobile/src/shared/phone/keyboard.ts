// How much of the window the phone's keyboard covers. The app is drawn under the keyboard too, so whatever has a field low
// on the screen makes the room itself.
import { useEffect, useRef, useState } from "react";
import { Dimensions, Keyboard, Platform } from "react-native";
import { useEdges } from "./edges";

const ios = Platform.OS === "ios";

/** How much the keyboard covers, from the bottom. `mine` says whether it is this window's keyboard. */
export function useKeyboard(mine: () => boolean): number {
  // On Android this is how far it stands over the buttons at the foot. (Where it begins is told in the screen's measure, which
  // is another than the app's where that floats, or stands under a second app.)
  const [high, setHigh] = useState<number | null>(null), foot = useEdges().bottom;
  const ours = useRef(mine);
  useEffect(() => {
    ours.current = mine;
  });
  useEffect(() => {
    const up = Keyboard.addListener(ios ? "keyboardWillChangeFrame" : "keyboardDidShow", (e) => {
      if (ours.current()) setHigh(ios ? Dimensions.get("window").height - e.endCoordinates.screenY : e.endCoordinates.height);
    });
    const down = Keyboard.addListener(ios ? "keyboardWillHide" : "keyboardDidHide", () => setHigh(null));
    return () => {
      up.remove();
      down.remove();
    };
  }, []);
  return high === null ? 0 : Math.max(0, ios ? high : high + foot);
}
