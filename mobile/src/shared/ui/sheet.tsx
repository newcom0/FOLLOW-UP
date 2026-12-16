// A sheet that slides up from the bottom (choose where a task goes, write a reason). The dark backdrop closes it, and so
// does the phone's back button. The sheet rides on the keyboard, so it never covers what you type.
import type { ReactNode } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFmt } from "../lib/i18n";
import { useBottomCover } from "../lib/keyboard";
import { useTheme } from "../lib/theme";
import { Txt } from "./txt";

interface Props {
  open: boolean;
  onClose: () => void;
  title: string;
  /** A line under the title. */
  sub?: string;
  children: ReactNode;
}

export function Sheet({ open, onClose, title, sub, children }: Props) {
  const { c } = useTheme();
  const { tr, rtl } = useFmt();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const lift = useBottomCover().bottom;
  // The sheet sits on the keyboard when it is open, and is never taller than the space above it.
  const room = height - lift - insets.top - 24;
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View style={[styles.fill, { direction: rtl ? "rtl" : "ltr", paddingBottom: lift }]}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityRole="button" accessibilityLabel={tr("إغلاق", "Close")} />
        <View style={[styles.sheet, { backgroundColor: c.card, maxHeight: room, paddingBottom: 16 }]}>
          <View style={[styles.grip, { backgroundColor: c.line }]} />
          <View style={styles.head}>
            <Txt size={18} weight="semibold" accessibilityRole="header">
              {title}
            </Txt>
            {!!sub && (
              <Txt size={13} tone="muted">
                {sub}
              </Txt>
            )}
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" style={styles.scroll} contentContainerStyle={styles.body}>
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: "flex-end" },
  backdrop: { position: "absolute", top: 0, bottom: 0, left: 0, right: 0, backgroundColor: "rgba(0,0,0,0.45)" },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 8 },
  grip: { alignSelf: "center", width: 40, height: 4, borderRadius: 2, marginBottom: 8 },
  head: { paddingHorizontal: 20, paddingBottom: 12, gap: 2 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  body: { paddingHorizontal: 16, gap: 8 },
});

