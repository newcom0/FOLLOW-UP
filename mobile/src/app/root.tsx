// The app: the website's own start (its language, its music, its messages), then the sign-in page or the signed-in site.
import { StatusBar } from "expo-status-bar";
import * as SplashScreen from "expo-splash-screen";
import { Suspense, useEffect } from "react";
import { experimental_LayoutConformance as LayoutConformance, ScrollView } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { initialWindowMetrics, SafeAreaProvider } from "react-native-safe-area-context";
import { Site } from "@web/app/(signed-in)/site";
import { Providers } from "@web/app/providers";
import { LoginPage } from "@/features/auth";
import { Body, colorOf, drawsClass, drawsWords, giveHost, giveLinks, givePickers, givePictures, useBody } from "@/html";
import { readColor } from "@/html/css/color";
import { currentLocale } from "@/shared/lib/boot";
import { designNow } from "@/shared/lib/design";
import { wearLook } from "@/shared/lib/look";
import { getSessionUser } from "@/shared/lib/session";
import { circlePressed } from "@/shared/music";
import { homeNow } from "@/shared/shell/app-frame";
import { follow, restart, root, usePlace } from "@/shared/phone/address";
import { AudioElement } from "@/shared/phone/audio-element";
import "@/shared/phone/back";
import { useCalm } from "@/shared/phone/calm";
import { CanvasHost } from "@/shared/phone/canvas/host";
import { FullWindow } from "@/shared/phone/full-window";
import { EmojiText } from "@/shared/ui/emoji-text";
import { onCircleTouch } from "@/shared/ui/nodes/node-map";
import { Stat } from "@/shared/ui/stat";
import { installFiles } from "@/shared/phone/install-files";
import { fieldPickers, Pickers } from "@/shared/phone/pickers";
import { publicFile } from "@/shared/phone/public";
import { touches } from "@/shared/phone/touches";
import { hearLinks } from "./links";
import { PageHere } from "./pages";

void SplashScreen.preventAutoHideAsync();
installFiles();
// The website's own pictures are in the app; the others come from where their address says.
givePictures((src) => (src.startsWith("/") ? publicFile(src) : { uri: src }));
givePickers(fieldPickers);
giveHost("dialog", FullWindow);
giveHost("audio", (props) => <AudioElement {...props} />);
giveHost("canvas", (props) => <CanvasHost {...props} />);
// A touched circle of the map has the sound of its theme.
onCircleTouch(circlePressed);
// A grid that holds these lays them side by side as circles (`:has(> .gx-stat)` in the styles).
drawsClass(Stat, "gx-stat");
// Words with small pictures in them: part of the line they stand in, from the first time they are drawn.
drawsWords(EmojiText);
// A page of the bar at the bottom is another part of the app, not a step on: Back goes to the first page from there.
giveLinks((href, props) => (/(^| )nb-tab( |$)/.test(String(props.className)) ? root(href, homeNow()) : follow(href)));
// What the website's first script does before anything is drawn: the language, the design and the theme.
const html = document.documentElement, lang = currentLocale();
html.lang = lang;
html.dir = lang === "ar" ? "rtl" : "ltr";
html.dataset.design = designNow() ?? "nodes";
wearLook();
if (!getSessionUser()) restart("/login");
hearLinks();

function Page() {
  const { path } = usePlace();
  if (path === "/login")
    return (
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
        <LoginPage />
      </ScrollView>
    );
  return (
    <Site>
      <PageHere />
    </Site>
  );
}
/** The phone's clock and battery, readable on the theme's paper. */
function Bar({ calm }: { calm: boolean }) {
  const [r, g, b] = readColor(colorOf(useBody(calm), "var(--bg)") ?? "") ?? [255, 255, 255];
  return <StatusBar style={r * 0.3 + g * 0.6 + b * 0.1 < 128 ? "light" : "dark"} />;
}
export function Root() {
  const calm = useCalm();
  useEffect(() => void SplashScreen.hideAsync(), []);
  return (
    <GestureHandlerRootView style={{ flex: 1 }} {...touches}>
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <Bar calm={calm} />
        {/* Boxes are laid out by the web's own rules, not by React Native's older ones. */}
        <LayoutConformance mode="strict">
          <Body calm={calm}>
            <Providers>
              <Suspense>
                <Page />
              </Suspense>
            </Providers>
          </Body>
        </LayoutConformance>
        <Pickers />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
