import "~/shared/web-bridge/browser";
// The root of the app: the font, the frame (colours, direction), and which screens may open. Signed in: the app's
// screens; signed out: only the sign-in screen (Stack.Protected switches as soon as the session changes). The splash
// screen stays up until the font is ready, so nothing jumps.
import { ReadexPro_400Regular } from "@expo-google-fonts/readex-pro/400Regular";
import { ReadexPro_500Medium } from "@expo-google-fonts/readex-pro/500Medium";
import { ReadexPro_600SemiBold } from "@expo-google-fonts/readex-pro/600SemiBold";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import "~/features/auth";
import { useSession } from "~/shared/lib/session";
import { useTheme } from "~/shared/lib/theme";
import { RootView } from "~/shared/shell";
import { Toasts } from "~/shared/ui";

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsReady, fontError] = useFonts({ ReadexPro_400Regular, ReadexPro_500Medium, ReadexPro_600SemiBold });
  const session = useSession();
  const { c } = useTheme();
  const ready = fontsReady || !!fontError;

  useEffect(() => {
    if (ready) SplashScreen.hide();
  }, [ready]);

  if (!ready) return null;

  return (
    <SafeAreaProvider>
      <RootView>
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg }, animation: "slide_from_right" }}>
          <Stack.Protected guard={!!session}>
            <Stack.Screen name="(signed-in)" />
          </Stack.Protected>
          <Stack.Protected guard={!session}>
            <Stack.Screen name="login" />
          </Stack.Protected>
        </Stack>
        <Toasts />
      </RootView>
    </SafeAreaProvider>
  );
}
