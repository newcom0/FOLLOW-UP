// What the finger feels. Four kinds, so the whole app speaks one language; nothing at all when the person turned the
// presses' sound and touch off (shared/music/press-choice.ts), or when the phone cannot or may not.
import * as Haptics from "expo-haptics";
import { Platform, Vibration } from "react-native";
import { pressNow } from "@/shared/music/press-choice";

const { AndroidHaptics: Kind, ImpactFeedbackStyle: Hit, NotificationFeedbackType: Told } = Haptics;

/** Android has its own names for these, and then follows the phone's setting for touch. An iPhone has others, and an older
    Android that doesn't know the name takes those too. */
const feel = (android: Haptics.AndroidHaptics, plain: () => Promise<void>) => () => {
  if (!pressNow()) return;
  (Platform.OS === "android" ? Haptics.performAndroidHapticsAsync(android).catch(plain) : plain()).catch(() => {});
};

/** Something was pressed: a circle, a page of the bar. */
export const tap = feel(Kind.Virtual_Key, () => Haptics.impactAsync(Hit.Light));
/** One of several was reached or chosen: a step of a slider, a row held, a pull far enough. */
export const pick = feel(Kind.Clock_Tick, () => Haptics.selectionAsync());
/** It worked. */
export const done = feel(Kind.Confirm, () => Haptics.notificationAsync(Told.Success));
/** It did not, or: careful. */
export const warn = feel(Kind.Reject, () => Haptics.notificationAsync(Told.Warning));

/** navigator.vibrate. The website asks for a short one when a hand's move takes hold: here that is `pick`. */
export function vibrate(pattern: number | number[]): boolean {
  if (!pressNow()) return false;
  const all = [pattern].flat();
  if (all.length === 1 && all[0] > 0 && all[0] <= 40) pick();
  // The phone's list begins with a wait, the browser's with the first shake.
  else if (Math.max(0, ...all) === 0) Vibration.cancel();
  else Vibration.vibrate(Platform.OS === "android" ? [0, ...all] : all.reduce((n, ms) => n + ms, 0));
  return true;
}
