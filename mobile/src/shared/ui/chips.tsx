// A row of choices that scrolls sideways (the board's columns, filters). One is picked; each may carry a count.
import { memo } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import type { StatusTone } from "@/shared/api/types";
import { useTheme } from "../lib/theme";
import { Txt } from "./txt";

export interface Chip<K extends string | number> {
  key: K;
  label: string;
  count?: number;
  /** A status colour for the dot. */
  tone?: StatusTone;
  danger?: boolean;
}

function ChipsInner<K extends string | number>({ items, value, onChange, label }: { items: Chip<K>[]; value: K; onChange: (k: K) => void; label: string }) {
  const { c } = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} accessibilityRole="tablist" accessibilityLabel={label}>
      {items.map((it) => {
        const on = it.key === value;
        return (
          <Pressable
            key={String(it.key)}
            onPress={() => onChange(it.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={it.count !== undefined ? `${it.label} ${it.count}` : it.label}
            style={[styles.chip, { borderColor: on ? c.accent : c.line, backgroundColor: on ? c.accent : c.card }]}
          >
            {it.tone && <View style={[styles.dot, { backgroundColor: on ? c.onAccent : c.st[it.tone].ink }]} />}
            <Txt size={13} weight="medium" style={{ color: on ? c.onAccent : it.danger ? c.danger : c.text }}>
              {it.label}
            </Txt>
            {it.count !== undefined && (
              <View style={[styles.count, { backgroundColor: on ? c.onAccent : c.chip }]}>
                <Txt size={11} weight="semibold" style={{ color: on ? c.accent : c.text, lineHeight: 16 }}>
                  {String(it.count)}
                </Txt>
              </View>
            )}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export const Chips = memo(ChipsInner) as typeof ChipsInner;

const styles = StyleSheet.create({
  row: { gap: 8, paddingHorizontal: 16, paddingVertical: 2 },
  chip: { flexDirection: "row", alignItems: "center", gap: 6, height: 36, paddingHorizontal: 12, borderRadius: 18, borderWidth: 1 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  count: { minWidth: 20, height: 18, borderRadius: 9, paddingHorizontal: 5, alignItems: "center", justifyContent: "center" },
});
