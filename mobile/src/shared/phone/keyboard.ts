// How much of the window the phone's keyboard covers. The app is drawn under the keyboard too, so whatever has a field low
// on the screen makes the room itself.
import { useEffect, useRef, useState } from "react";
import { Dimensions, Keyboard, Platform } from "react-native";

/** How much the keyboard covers, from the bottom. `mine` says whether it is this window's keyboard. */
export function useKeyboard(mine: () => boolean): number {
  const [high, setHigh] = useState(0);
  const ours = useRef(mine);
  useEffect(() => {
    ours.current = mine;
  });
  useEffect(() => {
    const ios = Platform.OS === "ios";
    const up = Keyboard.addListener(ios ? "keyboardWillChangeFrame" : "keyboardDidShow", (e) => {
      if (ours.current()) setHigh(Math.max(0, Dimensions.get("window").height - e.endCoordinates.screenY));
    });
    const down = Keyboard.addListener(ios ? "keyboardWillHide" : "keyboardDidHide", () => setHigh(0));
    return () => {
      up.remove();
      down.remove();
    };
  }, []);
  return high;
}
