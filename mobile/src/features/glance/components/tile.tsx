// The tiles are the website's; only the bars are drawn in another way: a browser cuts the gaps out of one long bar, and a
// phone's box cannot be cut like that, so here they are ten.
import { StyleSheet, unstable_NativeView as NativeView } from "react-native";

export { Big, Ring, Tile } from "@web/features/glance/components/tile";

const TEN = Array.from({ length: 10 }, (_, i) => i);

/** A value from 0 to 1 as ten small bars that fill up; `plan`: where it should be by now. */
export function Bars({ value, plan }: { value: number; plan?: number }) {
  return (
    <span aria-hidden="true" className="gl-bars" style={{ "--plan": plan === undefined ? undefined : Math.min(1, plan) } as React.CSSProperties}>
      <NativeView style={styles.row}>
        {TEN.map((i) => (
          <NativeView key={i} style={styles.one}>
            <NativeView style={[styles.lit, { width: `${Math.min(1, Math.max(0, value * 10 - i)) * 100}%` }]} />
          </NativeView>
        ))}
      </NativeView>
      {plan !== undefined && <b />}
    </span>
  );
}
const styles = StyleSheet.create({
  row: { position: "absolute", inset: 0, flexDirection: "row", gap: 3 },
  one: { flex: 1, flexDirection: "row", backgroundColor: "rgba(255, 255, 255, 0.2)" },
  lit: { height: "100%", backgroundColor: "#f6fff7" },
});
