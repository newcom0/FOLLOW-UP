// What a screen shows while it loads, when it failed, and when there is nothing to show.
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { errorText } from "../api/error-text";
import { useFmt } from "../lib/i18n";
import { useTheme } from "../lib/theme";
import { Button } from "./button";
import { Txt } from "./txt";

export function Loading() {
  const { c } = useTheme();
  const { tr } = useFmt();
  return (
    <View style={styles.box} accessibilityLabel={tr("جارٍ التحميل", "Loading")}>
      <ActivityIndicator color={c.accent} />
    </View>
  );
}

export function Failed({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const { tr } = useFmt();
  return (
    <View style={styles.box}>
      <Txt tone="danger" style={{ textAlign: "center" }}>
        {errorText(error, tr)}
      </Txt>
      <Button kind="quiet" label={tr("حاول مرة أخرى", "Try again")} onPress={onRetry} />
    </View>
  );
}

export function Empty({ title, body }: { title: string; body?: string }) {
  return (
    <View style={styles.box}>
      <Txt size={16} weight="medium" style={{ textAlign: "center" }}>
        {title}
      </Txt>
      {!!body && (
        <Txt size={13} tone="muted" style={{ textAlign: "center" }}>
          {body}
        </Txt>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { paddingVertical: 48, paddingHorizontal: 24, alignItems: "center", justifyContent: "center", gap: 12 },
});
