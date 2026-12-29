// The phone's <Text>, with room for the feet of its letters (html/css/feet.ts says why).
import { PixelRatio, StyleSheet, Text as PhoneText, type TextProps, type TextStyle } from "react-native";
import { footed } from "@/html/css/feet";

const kept = new WeakMap<object, TextStyle>();
export function Text({ style, ...rest }: TextProps) {
  let look = style && !Array.isArray(style) && typeof style === "object" ? kept.get(style) : undefined;
  if (!look) {
    const flat = StyleSheet.flatten(style) ?? {};
    look = footed(flat as Record<string, unknown>, PixelRatio.get()) as TextStyle;
    if (flat === style) kept.set(flat, look);
  }
  return <PhoneText {...rest} style={look} />;
}
