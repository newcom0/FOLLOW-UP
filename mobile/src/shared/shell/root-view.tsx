import { StatusBar } from "expo-status-bar";
import { LocaleProvider } from "expo-router";
import type { PropsWithChildren } from "react";
import { View } from "react-native";
import { useFmt } from "../lib/i18n";
import { useTheme } from "../lib/theme";

/**
 * The frame of every screen: the page colour, the status bar to match day or night, and the reading direction.
 * `direction` flips every row under it (right-to-left in Arabic); LocaleProvider tells the navigator the same, so
 * screens slide in from the correct side. No restart is needed to switch (see shared/lib/i18n.ts).
 */
export function RootView({ children }: PropsWithChildren) {
  const { c, dark } = useTheme();
  const { rtl } = useFmt();
  return (
    <LocaleProvider direction={rtl ? "rtl" : "ltr"}>
      <View style={{ flex: 1, backgroundColor: c.bg, direction: rtl ? "rtl" : "ltr" }}>
        <StatusBar style={dark ? "light" : "dark"} />
        {children}
      </View>
    </LocaleProvider>
  );
}
