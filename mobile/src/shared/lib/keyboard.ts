// How much of the bottom of the screen is covered: the keyboard when it is open, else the phone's own bottom bar.
// On Android the bottom safe-area inset already grows by the keyboard (keyboard + navigation bar); on iPhone it
// doesn't, and the keyboard's own height counts. Taking the larger of the two is right on both.
import { useEffect, useState } from "react";
import { Keyboard } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export function useKeyboardHeight() {
  const [h, setH] = useState(0);
  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", (e) => setH(e.endCoordinates.height));
    const hide = Keyboard.addListener("keyboardDidHide", () => setH(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return h;
}

/** `bottom`: what covers the screen's bottom now; `open`: the keyboard is up. */
export function useBottomCover() {
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardHeight();
  return { bottom: Math.max(insets.bottom, keyboard), open: keyboard > 0 };
}
