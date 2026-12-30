// The head of a phone's page in the Nodes design. On the first page of a section: its circle, its name, and the search, the
// bell and the account. Further in: a hollow circle that goes back, whose page this is under, and its name.
import { ChevronLeft, ChevronRight, Search, Star } from "lucide-react";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import type { MapNode } from "@web/shared/ui/nodes/node-map";
import { useFmt } from "@/shared/lib/i18n";
import { tap } from "@/shared/phone/haptics";
import { Text } from "@/shared/theme/text";
import { useTheme } from "@/shared/theme/theme";
import { FONT } from "@/shared/theme/tw";
import { halo } from "../circle";
import { Ball, OnLine, Piece } from "./line";
import { LARGEST } from "./row";
import { useTablet } from "./size";

const HEAD = 62, DISC = 38;

/** `line`: something hangs under it. */
export function Head({ title, over, node, tone, line, onBack, children }: { title: string; /** The small line over its name. */ over?: string; /** The circle it stands for, on the first page of a section. */ node?: MapNode; tone?: number; line?: boolean; onBack?: () => void; children?: ReactNode }) {
  const theme = useTheme(), { c } = theme, tablet = useTablet();
  return (
    <View style={[s.head, tablet && s.wide]}>
      {line && (onBack || node) && <Piece top="50%" />}
      {onBack ? (
        <OnLine>
          <BackCircle onPress={onBack} />
        </OnLine>
      ) : node ? (
        <OnLine>
          <Ball node={node} size={DISC} tone={tone} down={line} />
        </OnLine>
      ) : (
        <View style={{ width: 18 }} />
      )}
      <View style={s.words}>
        {!!over && (
          <Text maxFontSizeMultiplier={LARGEST} numberOfLines={1} style={[s.over, tablet && s.overBig, halo(theme), { color: c.muted }]}>
            {over}
          </Text>
        )}
        <Text accessibilityRole="header" maxFontSizeMultiplier={LARGEST} numberOfLines={onBack ? 2 : 1} style={[onBack ? s.name : s.title, tablet && (onBack ? s.nameBig : s.titleBig), halo(theme), { color: c.text }]}>
          {title}
        </Text>
      </View>
      {children}
    </View>
  );
}

/** Back, on the line where the circle it goes back to would be. */
export function BackCircle({ onPress }: { onPress: () => void }) {
  const { c } = useTheme(), { tr, lang } = useFmt(), Way = lang === "ar" ? ChevronRight : ChevronLeft;
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={tr("رجوع", "Back")}
      testID="back"
      style={({ pressed }) => [s.back, { borderColor: c.ndInk, backgroundColor: pressed ? c.chip : c.bg }]}
    >
      <Way size={20} color={c.text} strokeWidth={2.4} />
    </Pressable>
  );
}

export function HeadButton({ kind, on, label, onPress }: { kind: "find" | "star"; on?: boolean; label: string; onPress: () => void }) {
  const { c } = useTheme(), Icon = kind === "find" ? Search : Star;
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: on }}
      style={({ pressed }) => [s.button, pressed && { backgroundColor: c.chip }]}
    >
      <Icon size={20} color={c.text} fill={on ? c.text : "none"} strokeWidth={2} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  head: { minHeight: HEAD, flexDirection: "row", alignItems: "center", paddingEnd: 10, zIndex: 5 },
  wide: { minHeight: 72, paddingEnd: 16 },
  overBig: { fontSize: 13.5, lineHeight: 19 },
  nameBig: { fontSize: 19, lineHeight: 26 },
  titleBig: { fontSize: 23, lineHeight: 31 },
  words: { flex: 1, minWidth: 0, paddingEnd: 6 },
  over: { fontFamily: FONT, fontWeight: "400", fontSize: 12, lineHeight: 17 },
  name: { fontFamily: FONT, fontWeight: "700", fontSize: 16, lineHeight: 22 },
  title: { fontFamily: FONT, fontWeight: "700", fontSize: 19, lineHeight: 26 },
  back: { width: DISC, height: DISC, borderRadius: DISC / 2, borderWidth: 2.5, alignItems: "center", justifyContent: "center" },
  button: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
});
