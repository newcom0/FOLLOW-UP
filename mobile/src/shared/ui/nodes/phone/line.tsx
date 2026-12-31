// The line that the circles of a phone's page hang on. Where it meets a circle it grows wide, as the arms of the map do.
import { memo, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import type { MapNode } from "@web/shared/ui/nodes/node-map";
import { useFmt } from "@/shared/lib/i18n";
import { useTheme } from "@/shared/theme/theme";
import { Body } from "../circle";
import { R } from "../disc";

/** The middle of the line from the side where one begins to read, and where the words beside it begin. */
export const LINE_X = 42, WORDS_X = 80;
export const THICK = 3.2;

/** One wide end of a line on a circle's edge, as a path. `angle`: from the circle's middle to where the line goes. */
export function flare(cx: number, cy: number, r: number, angle: number, far = 10): string {
  const at = (a: number, d: number) => [cx + Math.cos(a) * d, cy + Math.sin(a) * d] as const, w = THICK / 2;
  const [nx, ny] = [-Math.sin(angle), Math.cos(angle)], tip = at(angle, r + far), mid = at(angle, r + far * 0.25);
  const side = (s: 1 | -1) => ({ edge: at(angle + s * 0.44, r - 0.6), bend: [mid[0] + nx * s * w * 1.5, mid[1] + ny * s * w * 1.5], end: [tip[0] + nx * s * w, tip[1] + ny * s * w] });
  const [a, b] = [side(1), side(-1)], p = (v: readonly number[]) => `${v[0].toFixed(2)} ${v[1].toFixed(2)}`;
  return `M${p(a.edge)}Q${p(a.bend)} ${p(a.end)}L${p(b.end)}Q${p(b.bend)} ${p(b.edge)}Z`;
}

/** A circle that stays where it is put. `up`, `down`: the line goes on from it there. */
export const Ball = memo(function Ball({ node, size, tone, up, down }: { node: MapNode; size: number; tone?: number; up?: boolean; down?: boolean }) {
  const { look, c } = useTheme(), mirror = useFmt().lang === "ar", r = size / 2, out = 12, far = 7, all = size + out * 2;
  return (
    <View pointerEvents="none" style={{ width: size, height: size }}>
      {(up || down) && (
        <Svg width={all} height={all} style={{ position: "absolute", left: -out, top: -out }}>
          {up && <Path d={flare(all / 2, all / 2, r, -Math.PI / 2, far)} fill={c.ndInk} />}
          {down && <Path d={flare(all / 2, all / 2, r, Math.PI / 2, far)} fill={c.ndInk} />}
        </Svg>
      )}
      <View style={[s.body, { left: r - R, top: r - R, transform: [{ scale: r / R }] }]}>
        <Body node={node} hub={false} tone={tone} r={r} look={look} mirror={mirror} line />
      </View>
    </View>
  );
});

/** A piece of the line, from `top` to `bottom` of the box it is in. */
export const Piece = ({ top = 0, bottom = 0 }: { top?: number | `${number}%`; bottom?: number | `${number}%` }) => <View pointerEvents="none" style={[s.piece, { top, bottom, backgroundColor: useTheme().c.ndInk }]} />;

/** What stands on the line beside its middle: as wide as the column of the circles. */
export const OnLine = ({ children }: { children: ReactNode }) => <View style={s.column}>{children}</View>;

const s = StyleSheet.create({
  body: { position: "absolute", width: R * 2, height: R * 2, alignItems: "center", justifyContent: "center" },
  piece: { position: "absolute", start: LINE_X - THICK / 2, width: THICK },
  column: { width: WORDS_X, paddingStart: LINE_X - 38, paddingEnd: WORDS_X - LINE_X - 38, alignItems: "center" },
});
