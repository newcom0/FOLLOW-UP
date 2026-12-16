import { useState, type ComponentRef, type Ref } from "react";
import { StyleSheet, TextInput, View, type TextInputProps } from "react-native";
import { useFmt } from "../lib/i18n";
import { FONT, useTheme } from "../lib/theme";
import { Txt } from "./txt";

interface Props extends TextInputProps {
  label: string;
  error?: string;
  /** Emails, phone numbers and passwords read left to right even in Arabic. */
  ltr?: boolean;
  ref?: Ref<ComponentRef<typeof TextInput>>;
}

/** A labelled text box with its error under it (read out by screen readers with the label). */
export function Field({ label, error, ltr, style, ref, ...rest }: Props) {
  const { c } = useTheme();
  const { rtl } = useFmt();
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.wrap}>
      <Txt size={13} weight="medium" tone="muted">
        {label}
      </Txt>
      <TextInput
        ref={ref}
        accessibilityLabel={label}
        accessibilityHint={error}
        placeholderTextColor={c.faint}
        selectionColor={c.accent}
        onFocus={(e) => {
          setFocused(true);
          rest.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          rest.onBlur?.(e);
        }}
        style={[
          styles.input,
          {
            color: c.text,
            backgroundColor: c.card,
            borderColor: error ? c.danger : focused ? c.accent : c.line,
            fontFamily: FONT.regular,
            writingDirection: ltr || !rtl ? "ltr" : "rtl",
            // An email or password box reads left to right even in Arabic (as on the web, dir="ltr").
            ...(ltr && { direction: "ltr" as const }),
          },
          style,
        ]}
        {...rest}
      />
      {error ? (
        <Txt size={13} tone="danger">
          {error}
        </Txt>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  input: { height: 48, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, fontSize: 15 },
});
