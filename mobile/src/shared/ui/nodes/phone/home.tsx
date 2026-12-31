// The home of the Nodes design in the app: every section of the site as a circle, all on one line that winds down the page,
// so each is in sight and under a thumb; and under them, in groups, every other page there is (./all-pages.ts).
import { memo, useMemo, useState } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import type { MapNode } from "@web/shared/ui/nodes/node-map";
import { useFmt } from "@/shared/lib/i18n";
import { pick, tap } from "@/shared/phone/haptics";
import { Text } from "@/shared/theme/text";
import { useTheme } from "@/shared/theme/theme";
import { FONT } from "@/shared/theme/tw";
import { halo } from "../circle";
import type { PageGroup } from "./all-pages";
import { Ball, flare, THICK } from "./line";
import { LARGEST, type RowProps } from "./row";
import { type HomeSize, homeSize, useTablet } from "./size";

/** The line through all circles: along a row, round at the edge of the page, and back along the next one. */
export function winding(count: number, wide: number, mirror: boolean, { across, disc, high, top }: HomeSize): string[] {
  const col = wide / across, r = disc / 2, out = Math.min(wide < 600 ? 18 : 34, col / 2 - r - 4), parts: string[] = [];
  // Where the circle `i` stands: the rows go to and fro.
  const at = (i: number) => {
    const row = Math.floor(i / across), k = i % across, c = row % 2 ? across - 1 - k : k;
    return { x: (mirror ? across - 1 - c : c) * col + col / 2, y: row * high + top };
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

/** `small`: the pages under the main sections. */
export const Sections = memo(function Sections({ nodes, small = false, onOpen, onHold }: { nodes: MapNode[]; small?: boolean } & Pick<RowProps, "onOpen" | "onHold">) {
  const { c } = useTheme(), mirror = useFmt().lang === "ar", screen = useWindowDimensions().width;
  // As wide as the screen, so that all of it is at its place from the first moment.
  const [wide, setWide] = useState(screen), size = useMemo(() => homeSize(wide, small), [wide, small]), { across, high } = size;
  const rows = Array.from({ length: Math.ceil(nodes.length / across) }, (_, i) => nodes.slice(i * across, i * across + across).map((node, k) => ({ node, tone: node.tone ?? i * across + k })));
  return (
    <View onLayout={(e) => setWide(e.nativeEvent.layout.width)}>
      <Svg pointerEvents="none" width={wide} height={rows.length * high} style={StyleSheet.absoluteFill}>
        {winding(nodes.length, wide, mirror, size).map((d, i) => (
          <Path key={i} d={d} fill={c.ndInk} />
        ))}
      </Svg>
      {rows.map((row, i) => (
        <View key={i} style={[{ height: high, flexDirection: i % 2 ? "row-reverse" : "row" }]}>
          {row.map(({ node, tone }) => (
            <Section key={node.key} node={node} tone={tone} size={size} small={small} onOpen={onOpen} onHold={onHold} />
          ))}
        </View>
      ))}
    </View>
  );
});

/** The other pages, each group under its name. */
export const Groups = memo(function Groups({ groups, onOpen, onHold }: { groups: PageGroup[] } & Pick<RowProps, "onOpen" | "onHold">) {
  const theme = useTheme(), tablet = useTablet();
  return groups.map((g) => (
    <View key={g.key} style={s.group}>
      <Text accessibilityRole="header" maxFontSizeMultiplier={LARGEST} style={[s.title, tablet && s.titleBig, halo(theme), { color: theme.c.text }]}>
        {g.label}
      </Text>
      <Sections nodes={g.nodes} small onOpen={onOpen} onHold={onHold} />
    </View>
  ));
});

function Section({ node, tone, size: { across, disc, high, top }, small, onOpen, onHold }: { node: MapNode; tone: number; size: HomeSize; small: boolean } & Pick<RowProps, "onOpen" | "onHold">) {
  const theme = useTheme(), tablet = useTablet();
  // One long word is written smaller, or the phone breaks it in the middle.
  const long = node.label.split(" ").some((w) => w.length > (small ? 9 : 11));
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
      style={[s.cell, { width: `${100 / across}%`, height: high, paddingTop: top - disc / 2 }, small && s.close]}
    >
      {({ pressed }) => (
        <>
          <View style={{ transform: [{ scale: pressed ? 0.94 : 1 }] }}>
            <Ball node={node} size={disc} tone={tone} />
          </View>
          <Text maxFontSizeMultiplier={LARGEST} numberOfLines={2} style={[s.name, small && s.less, tablet && (small ? s.lessBig : s.big), long && (tablet ? !small && s.bigLong : small ? s.lessLong : s.long), halo(theme), { color: theme.c.text }]}>
            {node.label}
          </Text>
        </>
      )}
    </Pressable>
  );
}

const s = StyleSheet.create({
  group: { marginTop: 14 },
  title: { fontFamily: FONT, fontWeight: "700", fontSize: 14.5, lineHeight: 21, paddingHorizontal: 18, marginBottom: 6 },
  titleBig: { fontSize: 17, lineHeight: 25, paddingHorizontal: 24, marginBottom: 8 },
  cell: { alignItems: "center", gap: 5, paddingHorizontal: 15 },
  close: { paddingHorizontal: 7 },
  name: { fontFamily: FONT, fontWeight: "600", fontSize: 12.5, lineHeight: 17, textAlign: "center" },
  long: { fontSize: 11.2, marginHorizontal: -6 },
  big: { fontSize: 15.5, lineHeight: 21 },
  bigLong: { fontSize: 14.5, marginHorizontal: -12 },
  less: { fontWeight: "500", fontSize: 11.5, lineHeight: 15.5 },
  lessBig: { fontSize: 13.5, lineHeight: 18 },
  lessLong: { fontSize: 10.4, marginHorizontal: -5 },
});
