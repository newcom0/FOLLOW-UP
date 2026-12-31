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
import { isDark } from "@/html/css/color";
import { currentLocale } from "@/shared/lib/boot";
import { designNow } from "@/shared/lib/design";
import { wearLook } from "@/shared/lib/look";
import { onlyLooksHere } from "@/shared/lib/looks-here";
import { MAP_HOME } from "@/shared/lib/main-page";
import { openMapFirst } from "@/shared/lib/map-first";
import { getSessionUser } from "@/shared/lib/session";
import { circlePressed } from "@/shared/music";
import { homeNow } from "@/shared/shell/app-frame";
import { follow, restart, root, usePlace, wasHere } from "@/shared/phone/address";
import { AudioElement } from "@/shared/phone/audio-element";
import "@/shared/phone/back";
import { useCalm } from "@/shared/phone/calm";
import { useKeyboard } from "@/shared/phone/keyboard";
import { GROUND, topLayer } from "@/shared/phone/layers";
import { CanvasHost } from "@/shared/phone/canvas/host";
import { FullWindow } from "@/shared/phone/full-window";
import { Rolling } from "@/shared/ui/animate";
import { EmojiText } from "@/shared/ui/emoji-text";
import { onCircleTouch } from "@/shared/ui/nodes/node-map";
import { Stat } from "@/shared/ui/stat";
import { installFiles } from "@/shared/phone/install-files";
import { fieldPickers, Pickers } from "@/shared/phone/pickers";
import { publicFile } from "@/shared/phone/public";
import { Shaken } from "@/shared/phone/shake";
import { touches } from "@/shared/phone/touches";
import { WithBehind } from "@/shared/scenes/behind";
import { hearLinks } from "./links";
import { isPage, PageHere } from "./pages";
import { Safe } from "@/shared/shell/safe";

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
// Words with small pictures in them, and a number that would roll: part of the line they stand in, from the first time
// they are drawn.
drawsWords(EmojiText);
drawsWords(Rolling);
// A page of the bar at the bottom is another part of the app, not a step on: Back goes to the first page from there.
giveLinks((href, props) => (/(^| )nb-tab( |$)/.test(String(props.className)) ? root(href, homeNow()) : follow(href)));
// What the website's first script does before anything is drawn: the language, the design and the theme.
const html = document.documentElement, lang = currentLocale();
html.lang = lang;
html.dir = lang === "ar" ? "rtl" : "ltr";
html.dataset.design = designNow() ?? "nodes";
onlyLooksHere();
wearLook();
const again = wasHere();
if (!getSessionUser()) restart("/login");
else if (again) restart(again);
// The app opens on its home, as every app does ("/" alone is the projects). A link that started it opens over that.
else if (html.dataset.design === "nodes") restart(MAP_HOME);
else openMapFirst();
hearLinks();

/** The page moved in its list: the ink and the scene behind it look again where its words are. */
const scrolled = () => void window.dispatchEvent({ type: "scroll" } as Event);
function Page() {
  const { path } = usePlace(), keys = useKeyboard(() => topLayer() === GROUND);
  // These two stand alone, without the bars of the signed-in site.
  if (path === "/login" || !isPage(path))
    return (
      <WithBehind>
        <ScrollView style={{ flex: 1, marginBottom: keys }} contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled" onScroll={scrolled} scrollEventThrottle={16}>
          {path === "/login" ? <LoginPage /> : <PageHere />}
        </ScrollView>
      </WithBehind>
    );
  return (
    <Shaken>
      <Site>
        <PageHere />
      </Site>
    </Shaken>
  );
}
/** The phone's clock and battery, readable on the theme's paper. */
function Bar({ calm }: { calm: boolean }) {
  return <StatusBar style={isDark(colorOf(useBody(calm), "var(--bg)")) ? "light" : "dark"} />;
}
export function Root() {
  const calm = useCalm();
  useEffect(() => {
    void SplashScreen.hideAsync();
    // From now on a mistake in a press or a timer is written down and the page goes on, as in a browser. (React Native
    // closes the finished app for it.) What goes wrong while drawing is for <Safe>.
    if (!__DEV__) ErrorUtils.setGlobalHandler((wrong) => console.warn(wrong));
  }, []);
  return (
    <GestureHandlerRootView style={{ flex: 1 }} {...touches}>
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <Bar calm={calm} />
        {/* Boxes are laid out by the web's own rules, not by React Native's older ones. */}
        <LayoutConformance mode="strict">
          <Body calm={calm}>
            <Providers>
              <Suspense>
                <Safe>
                  <Page />
                </Safe>
              </Suspense>
            </Providers>
          </Body>
        </LayoutConformance>
        <Pickers />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
