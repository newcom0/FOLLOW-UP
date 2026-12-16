// The page control under a long list, the website's Pager on the phone: "11–20 of 43", then Previous, the page
// numbers and Next. It shows nothing when everything fits on one page. The counting is the website's own
// (shared/lib/paging.ts); only the look is the phone's: arrows instead of words, so all of it fits on a small screen.
import { ChevronLeft, ChevronRight } from "lucide-react-native";
import { memo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { pageButtons, pageCount } from "@/shared/lib/paging";
import { useFmt } from "../lib/i18n";
import { useTheme } from "../lib/theme";
import { Txt } from "./txt";

interface Props {
  /** Counted from 1. */
  page: number;
  total: number;
  size: number;
  onPage: (page: number) => void;
  /** Names the list for screen readers ("Notification pages"). */
  label: string;
}

export const Pager = memo(function Pager({ page, total, size, onPage, label }: Props) {
  const { c } = useTheme();
  const { tr, rtl } = useFmt();
  const count = pageCount(total, size);
  if (count <= 1) return null;
  const from = (page - 1) * size + 1;
  const to = Math.min(total, page * size);
  // Previous points to the start of the line: right in Arabic, left in English.
  const Back = rtl ? ChevronRight : ChevronLeft;
  const On = rtl ? ChevronLeft : ChevronRight;

  const step = (to: number, enabled: boolean, name: string, Icon: typeof Back) => (
    <Pressable
      onPress={() => onPage(to)}
      disabled={!enabled}
      accessibilityRole="button"
      accessibilityLabel={name}
      accessibilityState={{ disabled: !enabled }}
      hitSlop={4}
      style={({ pressed }) => [styles.box, { backgroundColor: pressed ? c.chip : "transparent", opacity: enabled ? 1 : 0.35 }]}
    >
      <Icon size={18} color={c.text} strokeWidth={1.8} />
    </Pressable>
  );

  return (
    <View style={styles.wrap} accessibilityLabel={label}>
      <Txt size={13} tone="muted" style={styles.count}>
        {`⁦${from}–${to}⁩ ${tr("من", "of")} ${total}`}
      </Txt>
      <View style={styles.row}>
        {step(page - 1, page > 1, tr("السابق", "Previous"), Back)}
        {pageButtons(page, count).map((p, i) =>
          p === "gap" ? (
            <Txt key={`gap${i}`} tone="muted" style={styles.gap}>
              …
            </Txt>
          ) : (
            <Pressable
              key={p}
              onPress={() => onPage(p)}
              accessibilityRole="button"
              accessibilityLabel={tr(`الصفحة ${p}`, `Page ${p}`)}
              accessibilityState={{ selected: p === page }}
              hitSlop={2}
              style={({ pressed }) => [styles.box, { backgroundColor: p === page ? c.accent : pressed ? c.chip : "transparent" }]}
            >
              <Txt size={14} weight={p === page ? "semibold" : "regular"} style={{ color: p === page ? c.onAccent : c.muted }}>
                {String(p)}
              </Txt>
            </Pressable>
          ),
        )}
        {step(page + 1, page < count, tr("التالي", "Next"), On)}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: { gap: 8, paddingTop: 16, alignItems: "center" },
  count: { fontVariant: ["tabular-nums"] },
  row: { flexDirection: "row", alignItems: "center", gap: 2 },
  box: { minWidth: 36, height: 36, paddingHorizontal: 6, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  gap: { paddingHorizontal: 4 },
});
