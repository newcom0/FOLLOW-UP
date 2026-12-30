// A branch of the page's line: smaller circles side by side, moved with the finger. What is always there beside the page's
// own things (a project's chat, its tools, what is finished), and at the top of a window the circles of what it is about.
import { memo, useRef } from "react";
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View, type ScrollViewInstance } from "react-native";
import type { MapNode } from "@web/shared/ui/nodes/node-map";
import { useFmt } from "@/shared/lib/i18n";
import { pick, tap } from "@/shared/phone/haptics";
import { Text } from "@/shared/theme/text";
import { useTheme } from "@/shared/theme/theme";
import { FONT } from "@/shared/theme/tw";
import { halo } from "../circle";
import { Ball, LINE_X, Piece, THICK } from "./line";
import { LARGEST, type RowProps } from "./row";
import { useTablet } from "./size";

const RIGHT = { x: 1e6, y: 0 };
const TOP = 8;
/** A phone's circles and a tablet's: how big, how far from each other, and how high with their names. */
const SMALL = { disc: 46, item: 80, high: 92 }, BIG = { disc: 54, item: 104, high: 104 };

/** `from`: where the line to them begins (0: it stands alone, on no line of a page). `on`: the line goes on under it. */
export const Branch = memo(function Branch({ nodes, from = LINE_X, on, onOpen, onHold }: { nodes: MapNode[]; from?: number; on?: boolean } & Pick<RowProps, "onOpen"> & Partial<Pick<RowProps, "onHold">>) {
  const tablet = useTablet(), { disc: DISC, item: ITEM, high: least } = tablet ? BIG : SMALL;
  const theme = useTheme(), { c } = theme, side = from ? 22 : 8, rtl = useFmt().lang === "ar", view = useRef<ScrollViewInstance>(null), all = useRef(0);
  // Two lines of a name, also when the phone's letters are large.
  const high = least + (Math.min(LARGEST, Math.max(1, useWindowDimensions().fontScale)) - 1) * 60;
  if (!nodes.length) return null;
  return (
    <View>
      {!!from && <Piece bottom={on ? 0 : `${100 - (100 * (TOP + DISC / 2)) / high}%`} />}
      <ScrollView
        ref={view}
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ marginStart: from }}
        // In Arabic the first one is at the right end of the row.
        contentOffset={rtl ? RIGHT : undefined}
        onContentSizeChange={(w) => {
          if (rtl && w !== all.current) view.current?.scrollToEnd({ animated: false });
          all.current = w;
        }}
      >
        {/* As wide as it says: with a padding of the list itself, Arabic began a little past its first circle. */}
        <View style={{ flexDirection: "row", paddingStart: side, width: side + nodes.length * ITEM + 12, height: high }}>
          <View pointerEvents="none" style={[s.line, { top: TOP + DISC / 2 - THICK / 2, start: from ? 0 : side + ITEM / 2, width: (nodes.length - (from ? 0.5 : 1)) * ITEM + (from ? side : 0), backgroundColor: c.ndInk }]} />
          {nodes.map((node, i) => (
            <Pressable
              key={node.key}
              onPress={() => {
                tap();
                onOpen(node, i);
              }}
              onLongPress={
                onHold &&
                (() => {
                  pick();
                  onHold(node, null);
                })
              }
              delayLongPress={320}
              accessibilityRole={node.href ? "link" : "button"}
              accessibilityLabel={[node.label, node.note, node.hint].filter(Boolean).join("، ")}
              testID={`node:${node.key}`}
              style={[s.item, { width: ITEM }]}
            >
              {({ pressed }) => (
                <>
                  <View style={{ transform: [{ scale: pressed ? 0.94 : 1 }] }}>
                    <Ball node={node} size={DISC} tone={node.tone ?? i} />
                  </View>
                  <Text maxFontSizeMultiplier={LARGEST} numberOfLines={2} style={[s.name, tablet && s.big, halo(theme), { color: c.text }]}>
                    {node.label}
                  </Text>
                </>
              )}
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </View>
  );
});

const s = StyleSheet.create({
  line: { position: "absolute", height: THICK },
  item: { alignItems: "center", paddingTop: TOP, gap: 4, paddingHorizontal: 3 },
  name: { fontFamily: FONT, fontWeight: "500", fontSize: 11.5, lineHeight: 15.5, textAlign: "center" },
  big: { fontSize: 13, lineHeight: 17.5 },
});
