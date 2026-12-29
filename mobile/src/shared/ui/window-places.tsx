// The places of a window: what it is, its parts, the open part, its foot. Here and only here a sheet of the phone meets the
// website's styles: what is put in it stands in the same elements as there (`.dlg > .dlg-body`, `.nd-win > .win-foot`), so
// it gets the same look, sizes and lines (src/html/stand.tsx). "dlg" is a form or a list over the page (dialog.tsx),
// "nd-win" the window of a node of the map (nodes/map-window.tsx).
import { useMemo, useState, type ReactNode } from "react";
import { PixelRatio, StyleSheet, View } from "react-native";
import { hostOf, Stand, type As } from "@/html";
import { useStyles, useTheme, type Theme } from "@/shared/theme/theme";
import { edgeOf } from "./window-frame";

export type WindowKind = "dlg" | "nd-win";
/**
 * The space at the sides of each kind, and round what is in it (app/windows.css .dlg-body, app/nodes.css .nd-win-body).
 * The sides are whole pixels: a box is told its width in whole pixels, and two columns that share a width that is a hair
 * less than that do not fit beside each other.
 */
const whole = PixelRatio.roundToNearestPixel;
export const PAD = {
  dlg: { side: whole(21.6), top: 5.6, bottom: 21.6 },
  "nd-win": { side: whole(18.4), top: 4, bottom: 18.4 },
} as const;

const Div = hostOf("div"), H2 = hostOf("h2");
/** In a dialog all of them begin where its title does (the website's lead and foot stand 3 points further out). */
const SIDES = { paddingInline: PAD.dlg.side };
/** The elements that a window is on the website. `width`: how wide it is, for what follows its size (`sm:`). */
export function useWindowAs(kind: WindowKind, width: number, more?: { className?: string; size?: string; bare?: boolean }): As[] {
  const { className, size, bare } = more ?? {};
  return useMemo(
    () =>
      kind === "dlg"
        ? [{ tag: "dialog", open: true, className, style: { width } }, { tag: "div", className: "dlg" }]
        : [{ tag: "section", className: ["nd-win", className].filter(Boolean).join(" "), "data-map-window": size, "data-bare": bare || undefined, style: { width } }],
    [kind, width, className, size, bare],
  );
}

/**
 * What was put in a place may draw nothing: a closed form that waits in the foot, a button that this person may not press.
 * Then the place is not there either. `rim`: how high it is with nothing in it (its space and its line).
 */
function Filled({ rim, children }: { rim: number; children: ReactNode }) {
  const [full, setFull] = useState(true);
  return (
    <View style={!full && styles.empty} pointerEvents={full ? "auto" : "none"} onLayout={(e) => setFull(e.nativeEvent.layout.height > rim + 1)}>
      {children}
    </View>
  );
}

const HEADS: Record<WindowKind, As[]> = {
  dlg: [{ tag: "dialog", open: true }, { tag: "div", className: "dlg" }, { tag: "div", className: "dlg-head" }],
  "nd-win": [{ tag: "section", className: "nd-win" }, { tag: "header", className: "nd-win-head" }],
};
/** The title, on the plate that every theme of the website gives it (app/window-names.css). */
export const TitlePlace = ({ of, children }: { of: WindowKind; children: ReactNode }) => (
  <Stand as={HEADS[of]}>
    <H2 dir="auto">{children}</H2>
  </Stand>
);

/** Under the title. */
export const LeadPlace = ({ as, children }: { as: As[]; children: ReactNode }) => (
  <Filled rim={11.2}>
    <Stand as={as}>
      <Div className="win-lead" style={as.length > 1 ? SIDES : undefined}>{children}</Div>
    </Stand>
  </Filled>
);
/** What can be done, the main thing first. `turned`: the older way (`footer`), with the main thing last. */
export const SiteFoot = ({ as, turned, children }: { as: As[]; turned?: boolean; children: ReactNode }) => (
  <Filled rim={turned ? 28.2 : 25}>
    <Stand as={as}>
      <Div className={turned ? "dlg-foot" : "win-foot"} style={as.length > 1 ? SIDES : undefined} data-full="">
        {children}
      </Div>
    </Stand>
  </Filled>
);
/** What is in the open part. The sheet scrolls it and keeps the space round it. */
const PLAIN = { padding: 0, overflow: "visible", flex: "none" }, WHOLE = { flex: 1, minHeight: 0 };
export function BodyPlace({ as, kind, bare, children }: { as: As[]; kind: WindowKind; bare?: boolean; children: ReactNode }) {
  // How wide it is, said before it is measured: its columns are right from the first moment.
  const side = PAD[kind].side + edgeOf(useTheme()).side, { width } = as[0].style as { width: number };
  const style = useMemo(() => (bare ? WHOLE : { ...PLAIN, maxWidth: width - 2 * side }), [bare, width, side]);
  return (
    <Stand as={as}>
      <Div className={kind === "dlg" ? "dlg-body" : bare ? "nd-win-body is-bare" : "nd-win-body"} style={style}>
        {children}
      </Div>
    </Stand>
  );
}

/** The foot of the app's own windows (the pickers), whose buttons are not the website's. */
export function FootPlace({ of, children }: { of: WindowKind; children: ReactNode }) {
  const s = useStyles(make);
  return <View style={[s.foot, { paddingHorizontal: PAD[of].side }]}>{children}</View>;
}
// It is still drawn, as wide as before, so that it says when there is something in it.
const styles = StyleSheet.create({ empty: { position: "absolute", start: 0, end: 0, opacity: 0 } });
const make = ({ c }: Theme) => StyleSheet.create({ foot: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8, borderTopWidth: 1, borderColor: c.line, paddingVertical: 12 } });
