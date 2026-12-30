// The home of the Nodes design on a phone: every section of the site as a circle, all on one line that winds down the
// page, so each is in sight and under a thumb.
import { memo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import type { MapNode } from "@web/shared/ui/nodes/node-map";
import { useFmt } from "@/shared/lib/i18n";
import { pick, tap } from "@/shared/phone/haptics";
import { Text } from "@/shared/theme/text";
import { useTheme } from "@/shared/theme/theme";
import { FONT } from "@/shared/theme/tw";
import { halo } from "../circle";
import { Ball, flare, THICK } from "./line";
import { LARGEST, type RowProps } from "./row";

const ACROSS = 3, DISC = 62, HIGH = 112, TOP = 40;

/** The line through all circles: along a row, round at the edge of the page, and back along the next one. */
export function winding(count: number, wide: number, mirror: boolean): string[] {
  const col = wide / ACROSS, r = DISC / 2, out = Math.min(18, col / 2 - r - 4), parts: string[] = [];
  // Where the circle `i` stands: the rows go to and fro.
  const at = (i: number) => {
    const row = Math.floor(i / ACROSS), k = i % ACROSS, c = row % 2 ? ACROSS - 1 - k : k;
    return { x: (mirror ? ACROSS - 1 - c : c) * col + col / 2, y: row * HIGH + TOP };
  };
  for (let i = 0; i < count - 1; i++) {
    const a = at(i), b = at(i + 1);
    if (a.y === b.y) {
      const right = b.x > a.x, y = a.y, [l, e] = right ? [a.x, b.x] : [b.x, a.x];
      parts.push(`M${l + r} ${y - THICK / 2}H${e - r}V${y + THICK / 2}H${l + r}Z`, flare(l, y, r, 0), flare(e, y, r, Math.PI));
    } else {
      // Round the edge: out of the circle's side, down, and into the side of the one under it.
      const way = a.x > wide / 2 ? 1 : -1, x = a.x + way * r, far = x + way * out, q = 14, w = THICK / 2;
      const turn = (d: number) => `${x} ${a.y - d}H${far - way * q}Q${far + way * d} ${a.y - d} ${far + way * d} ${a.y + q}V${b.y - q}Q${far + way * d} ${b.y + d} ${far - way * q} ${b.y + d}H${x}`;
      const back = (d: number) => `L${x} ${b.y - d}H${far - way * q}Q${far - way * d} ${b.y - d} ${far - way * d} ${b.y - q}V${a.y + q}Q${far - way * d} ${a.y + d} ${far - way * q} ${a.y + d}H${x}Z`;
      const angle = way > 0 ? 0 : Math.PI;
      parts.push(`M${turn(w)}${back(w)}`, flare(a.x, a.y, r, angle, 8), flare(b.x, b.y, r, angle, 8));
    }
  }
  return parts;
}

export const Sections = memo(function Sections({ nodes, onOpen, onHold }: { nodes: MapNode[] } & Pick<RowProps, "onOpen" | "onHold">) {
  const { c } = useTheme(), mirror = useFmt().lang === "ar";
  const [wide, setWide] = useState(0);
  const rows = Array.from({ length: Math.ceil(nodes.length / ACROSS) }, (_, i) => nodes.slice(i * ACROSS, i * ACROSS + ACROSS).map((node, k) => ({ node, tone: node.tone ?? i * ACROSS + k })));
  return (
    <View onLayout={(e) => setWide(e.nativeEvent.layout.width)}>
      {wide > 0 && (
        <Svg pointerEvents="none" width={wide} height={rows.length * HIGH} style={StyleSheet.absoluteFill}>
          {winding(nodes.length, wide, mirror).map((d, i) => (
            <Path key={i} d={d} fill={c.ndInk} />
          ))}
        </Svg>
      )}
      {rows.map((row, i) => (
        <View key={i} style={[s.row, i % 2 === 1 && s.back]}>
          {row.map(({ node, tone }) => (
            <Section key={node.key} node={node} tone={tone} onOpen={onOpen} onHold={onHold} />
          ))}
        </View>
      ))}
    </View>
  );
});

function Section({ node, tone, onOpen, onHold }: { node: MapNode; tone: number } & Pick<RowProps, "onOpen" | "onHold">) {
  const theme = useTheme();
  // One long word is written smaller, or the phone breaks it in the middle.
  const long = node.label.split(" ").some((w) => w.length > 11);
  return (
    <Pressable
      onPress={() => {
        tap();
        onOpen(node, tone);
      }}
      onLongPress={() => {
        pick();
        onHold(node, null);
      }}
      delayLongPress={320}
      accessibilityRole="link"
      accessibilityLabel={[node.label, node.hint].filter(Boolean).join("، ")}
      testID={`node:${node.key}`}
      style={s.cell}
    >
      {({ pressed }) => (
        <>
          <View style={{ transform: [{ scale: pressed ? 0.94 : 1 }] }}>
            <Ball node={node} size={DISC} tone={tone} />
          </View>
          <Text maxFontSizeMultiplier={LARGEST} numberOfLines={2} style={[s.name, long && s.long, halo(theme), { color: theme.c.text }]}>
            {node.label}
          </Text>
        </>
      )}
    </Pressable>
  );
}

const s = StyleSheet.create({
  row: { height: HIGH, flexDirection: "row" },
  back: { flexDirection: "row-reverse" },
  cell: { width: `${100 / ACROSS}%`, height: HIGH, alignItems: "center", paddingTop: TOP - DISC / 2, gap: 5, paddingHorizontal: 15 },
  name: { fontFamily: FONT, fontWeight: "600", fontSize: 12.5, lineHeight: 17, textAlign: "center" },
  long: { fontSize: 11.2, marginHorizontal: -6 },
});
