// What a priority of this person looks like on the map (the website's app/marked.css): a second line round its circle, its
// name on a filled plate, and a star on its edge. In the colours black and white; a world has its own.
import { StyleSheet, View, type TextStyle, type ViewStyle } from "react-native";
import Svg, { Path } from "react-native-svg";
import type { Look } from "@/shared/lib/look";
import type { Theme } from "@/shared/theme/theme";
import { PLATE_W } from "./arrange";
import { R } from "./disc";
import { STAR } from "./hand";

const LINE: Partial<Record<Look, string>> = { babylon: "#e3b457", iraq: "#e3b457", christmas: "#f2cf74", halloween: "#ff9a37", cyberpunk: "#fcee0a", noir: "#f5b915", baghdad: "#e2ba7c" };
interface Paint {
  ink: string;
  color: string;
  image?: string;
  round?: number;
  side?: number;
}
/** The plate of a window's title (app/window-names.css). */
const PLATE: Partial<Record<Look, Paint>> = {
  onyx: { ink: "#1a1303", color: "#e3bd5e", image: "linear-gradient(135deg, #b98c37, #f6dc94 45%, #c99c42 62%, #f0d288)" },
  aurora: { ink: "#04221c", color: "#63c3ea", image: "linear-gradient(100deg, #6fe3c6, #63c3ea 55%, #b3a0f8)" },
  babylon: { ink: "#f8e3b0", color: "#143265", image: "linear-gradient(#1d4688, #143265)", round: 6 },
  christmas: { ink: "#ffffff", color: "#b5203a", image: "radial-gradient(ellipse at 30% 0, #cc3550, #b5203a 70%)" },
  halloween: { ink: "#1c0d22", color: "#ff9a37", image: "linear-gradient(#ff9a37, #e8780f)", round: 0, side: 18.4 },
  iraq: { ink: "#ffffff", color: "#0d7d45", image: "linear-gradient(#0d7d45, #0b5f36)", round: 8 },
  cyberpunk: { ink: "#07060f", color: "#fcee0a", round: 0, side: 19.2 },
  noir: { ink: "#100d06", color: "#fbf5e6", image: "linear-gradient(#f5b915 0, #f5b915 2.5px, #fbf5e6 2.5px)", round: 0, side: 14 },
  baghdad: { ink: "#ffffff", color: "#0f767d", image: "linear-gradient(#3a9096, #0f767d 45%)", round: 6 },
};
/** So much lower a name stands on its plate: the line round the circle is over it. */
export const LOWER = 7;

/** The name's plate, and the words on it. */
export function plateOf({ look, c }: Theme): { box: ViewStyle; words: TextStyle } {
  const { ink, color, image, round = 9, side = 9.6 } = PLATE[look] ?? { ink: c.card, color: c.text };
  return { box: { backgroundColor: color, backgroundImage: image, borderRadius: round, paddingHorizontal: Math.min(side, PLATE_W / 2), paddingTop: 1.6, paddingBottom: 3.2 } as ViewStyle, words: { color: ink, fontWeight: "700" } };
}

/** The second line. `k`: one point in the size the circle is drawn in. */
export function Line({ k, past, theme }: { k: number; past: boolean; theme: Theme }) {
  const off = (past ? 6 : 8) * k, all = R * 2 + off * 2;
  return <View pointerEvents="none" style={{ position: "absolute", left: -off, top: -off, width: all, height: all, borderRadius: all / 2, borderWidth: (past ? 2 : 3) * k, borderColor: LINE[theme.look] ?? theme.c.text }} />;
}

/** The star on the circle's upper edge, on the side where one begins to read. hand.ts hears the finger on it. */
export function Star({ on, k, mirror, theme }: { on: boolean; k: number; mirror: boolean; theme: Theme }) {
  const { c } = theme, plate = PLATE[theme.look], ink = on ? (plate?.ink ?? c.card) : c.text, size = 28 * k, x = R + (mirror ? 1 : -1) * STAR * R;
  return (
    <View pointerEvents="none" style={[s.star, { left: x - size / 2, top: R - STAR * R - size / 2, width: size, height: size, borderRadius: size / 2, padding: 2 * k, backgroundColor: c.bg }]}>
      <View style={[s.star, s.fill, { borderRadius: size / 2, backgroundColor: on ? (plate?.color ?? c.text) : c.card, borderWidth: on ? 0 : 1.5 * k, borderColor: c.text }]}>
        <Svg width={13 * k} height={13 * k} viewBox="0 0 24 24">
          <Path d={STAR_PATH} fill={on ? ink : "none"} stroke={ink} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      </View>
    </View>
  );
}
/** The website's icon (lucide's "star"). */
export const STAR_PATH =
  "M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z";

const s = StyleSheet.create({ star: { position: "absolute", alignItems: "center", justifyContent: "center" }, fill: { position: "relative", alignSelf: "stretch", flex: 1 } });
