import { memo } from "react";
import { Text, type TextProps } from "react-native";
import { useFmt } from "../lib/i18n";
import { FONT, useTheme } from "../lib/theme";

type Tone = "text" | "muted" | "faint" | "accent" | "danger";
type Weight = keyof typeof FONT;

export interface TxtProps extends TextProps {
  size?: number;
  tone?: Tone;
  weight?: Weight;
}

/**
 * Every piece of text in the app: the app's font, a colour from the theme, and lined up from the start of the reading
 * direction (right in Arabic, left in English). Arabic needs more line height than Latin, so lines get 1.55×.
 * No textAlign here on purpose: left to "auto", text follows the direction of the view it is in (RootView), while an
 * explicit "right" is turned into "end" on Android inside a right-to-left view, and would land on the left.
 */
export const Txt = memo(function Txt({ size = 15, tone = "text", weight = "regular", style, ...rest }: TxtProps) {
  const { c } = useTheme();
  const { rtl } = useFmt();
  return (
    <Text
      {...rest}
      style={[
        {
          fontFamily: FONT[weight],
          fontSize: size,
          lineHeight: Math.round(size * 1.55),
          color: c[tone],
          writingDirection: rtl ? "rtl" : "ltr",
        },
        style,
      ]}
    />
  );
});
