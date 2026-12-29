// How soft a text's shadow is. The website (and an iPhone) counts it in the page's own pixels; Android counts in the dots
// of the screen, two or three to a pixel, and its number means a little less than a browser's.
import { PixelRatio, Platform } from "react-native";

export const BLUR = Platform.OS === "android" ? PixelRatio.get() * 0.87 : 1;
/** The website's blur as the phone wants it: `textShadowRadius: blur(7)`. */
export const blur = (pixels: number) => pixels * BLUR;
