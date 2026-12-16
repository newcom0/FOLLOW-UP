// Grouped lists like a phone's settings: a card (Section) of rows (Row). A whole row is one press target, with its
// icon, its label, an optional value or note, and an arrow when it opens another screen.
import { ChevronLeft, ChevronRight } from "lucide-react-native";
import { Children, Fragment, isValidElement, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useFmt } from "../lib/i18n";
import { useTheme } from "../lib/theme";
import { Txt } from "./txt";

export function Section({ title, children, note }: { title?: string; children: ReactNode; note?: string }) {
  const { c } = useTheme();
  const rows = Children.toArray(children).filter(isValidElement);
  return (
    <View style={styles.section}>
      {!!title && (
        <Txt size={13} weight="medium" tone="muted" style={styles.heading}>
          {title}
        </Txt>
      )}
      <View style={[styles.card, { backgroundColor: c.card, borderColor: c.line }]}>
        {rows.map((row, i) => (
          <Fragment key={row.key ?? i}>
            {i > 0 && <View style={[styles.rule, { backgroundColor: c.line }]} />}
            {row}
          </Fragment>
        ))}
      </View>
      {!!note && (
        <Txt size={12} tone="faint" style={styles.heading}>
          {note}
        </Txt>
      )}
    </View>
  );
}

interface RowProps {
  label: string;
  icon?: ReactNode;
  /** Text at the end (a choice, a count). */
  value?: string;
  /** A second line under the label. */
  hint?: string;
  /** Opens another screen: shows the arrow. */
  onPress?: () => void;
  /** Something at the end instead of the value (a switch, chips). */
  end?: ReactNode;
  tone?: "danger";
  disabled?: boolean;
  /** Something under the row, inside it (a row of choices). */
  below?: ReactNode;
}

export function Row({ label, icon, value, hint, onPress, end, tone, disabled, below }: RowProps) {
  const { c } = useTheme();
  const { rtl } = useFmt();
  const Arrow = rtl ? ChevronLeft : ChevronRight;
  const body = (
    <>
      {icon && <View style={styles.icon}>{icon}</View>}
      <View style={styles.text}>
        <Txt size={15} weight="medium" style={tone === "danger" ? { color: c.danger } : undefined}>
          {label}
        </Txt>
        {!!hint && (
          <Txt size={12} tone="muted">
            {hint}
          </Txt>
        )}
      </View>
      {end}
      {!!value && (
        <Txt size={13} tone="muted" numberOfLines={1} style={{ maxWidth: "45%" }}>
          {value}
        </Txt>
      )}
      {onPress && !end && <Arrow size={18} color={c.faint} />}
    </>
  );
  if (below)
    return (
      <View style={styles.tall}>
        <View style={[styles.row, styles.flat]}>{body}</View>
        {below}
      </View>
    );
  if (!onPress) return <View style={styles.row}>{body}</View>;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={value ? `${label}: ${value}` : label}
      style={({ pressed }) => [styles.row, { opacity: disabled ? 0.5 : 1, backgroundColor: pressed ? c.card2 : "transparent" }]}
    >
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: { gap: 6 },
  heading: { paddingHorizontal: 6 },
  card: { borderRadius: 16, borderWidth: 1, overflow: "hidden" },
  rule: { height: StyleSheet.hairlineWidth, marginStart: 52 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 54, paddingHorizontal: 14, paddingVertical: 10 },
  tall: { paddingHorizontal: 14, paddingBottom: 14 },
  flat: { paddingHorizontal: 0 },
  icon: { width: 26, alignItems: "center" },
  text: { flex: 1, gap: 2 },
});
