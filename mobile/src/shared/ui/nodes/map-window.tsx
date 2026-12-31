// The window of the open node of the map, a twin of the website's file with the same props. It stands on the map, not over
// the app, so the circles beside it still work: let down to its title it shows all of them, pulled up it takes the whole
// place. The map draws it as the last child of a box that is as big as the map (it fills it, and lets every touch that is
// not on the window through).
import { StatusBar } from "expo-status-bar";
import { ChevronDown, ChevronUp } from "lucide-react";
import { createContext, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Dimensions, StyleSheet, View, type HostInstance } from "react-native";
import { makeMutable } from "react-native-reanimated";
import { isDark } from "@/html/css/color";
import { canGoBack, go, here, hrefOf, onBack, replace } from "@/shared/phone/address";
import { GROUND, topLayer } from "@/shared/phone/layers";
import { useFmt } from "@/shared/lib/i18n";
import { coverScenes } from "@/shared/scenes/cover";
import { Paper, useTheme } from "@/shared/theme/theme";
import type { MapApi, MapPanel } from "@web/shared/ui/nodes/map-window";
import { useEdges } from "@/shared/phone/edges";
import { useKeyboard } from "@/shared/phone/keyboard";
import { elementOf, Panel, type PanelHandle, type Stop } from "../sheet";
import { RoundButton, WindowHead } from "../window-bits";
import { Branch } from "./phone/branch";
import { Head } from "./phone/head";
import { OpenLevelContext, PhoneBitsContext } from "./phone/open-level";
import { inWindow } from "./phone/parts";
import { READ } from "./phone/size";
import { barOf } from "./phone/tab-bar";
import { useWay } from "./phone/way";
import { useSlotFull, useWindowSlots, WindowSlot, WindowSlotsProvider } from "../window-parts";
import { BodyPlace, LeadPlace, PAD, SiteFoot, useWindowAs } from "../window-places";

export type { MapApi, MapPanel };
export const MapContext = createContext<MapApi | null>(null);

/* ── How much of the map it covers, for who draws the map ── */
let covered = 0;
const listeners = new Set<() => void>();
const cover = (h: number) => {
  if (h === covered) return;
  covered = h;
  listeners.forEach((l) => l());
};
/** The height that the window takes from the bottom of the map where it stands now (not while it moves); 0: there is none. */
export const useMapCovered = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    () => covered,
  );
/** What of the map is under the bar at the top and the line with the open path. */
const free = { current: Infinity };
/**
 * A window higher than that (a whole page, a chat with the keyboard) covers the bar, which else lies over the map: the bar
 * steps aside. (The window lifted over it would lose the keyboard: the phone takes out what changes its place.)
 */
export const useBarCovered = () => useMapCovered() > free.current + 1;
/** 0: the window is down, 1: open or higher. It changes on every frame of its way, for a worklet. */
export const mapWindowShown = makeMutable(0);

const address = () => hrefOf(here());
/**
 * The phone's Back closes the window. On the website closing one is a step on ("/projects/5" after "/projects/5?open=…"),
 * and there Back would open it again. Here it is the step back to where it was opened from, or that step in its place.
 * `anywhere`: a phone's pages go back to the page before this one, whichever that is (from a notice, a search, a list).
 */
export function stepUp(shut: () => void, anywhere = false) {
  const from = here().id;
  shut();
  const to = hrefOf(here());
  if (here().id === from || !go(-1)) return;
  if (here().id !== from) return void go(1);
  if (canGoBack()) {
    go(-1);
    if (anywhere || hrefOf(here()) === to) return;
    go(1);
  }
  replace(to);
}

export function MapWindow({
  title,
  onClose,
  size = "side",
  actions,
  children,
  className,
  bare,
  low: startsLow = false,
  ownTitle = false,
}: {
  title: ReactNode;
  onClose: () => void;
  size?: "side" | "page";
  /** Buttons beside its title. */
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  /** The content fills the window and scrolls itself (a chat). */
  bare?: boolean;
  /** It starts let down: the nodes of this one matter more than what the window says. */
  low?: boolean;
  /** The content has a main title of its own (a page of the site). */
  ownTitle?: boolean;
}) {
  const { tr, lang } = useFmt();
  const map = useContext(MapContext);
  // On a phone's pages (phone/phone-map.tsx) a window is a page too: over the one it was opened from, with a way back to it.
  const line = useWay() === "line", level = useContext(OpenLevelContext), bits = useContext(PhoneBitsContext), tab = line ? level?.tab : null;
  const [stop, setStop] = useState<Stop>(startsLow && !line ? "low" : "open");
  const low = stop === "low";

  /* ── Closing ── */
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  const leave = map?.leave;
  const panel = useRef<PanelHandle>(null);
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => void (here.current = false);
  }, []);
  const up = line ? level?.up : undefined;
  const [shut, down, byBack] = useMemo(() => {
    const say = () => (leave ? leave(() => close.current()) : close.current());
    // Down first, then its owner hears of it. Still there after that, it comes up again.
    const after = (told: () => void) => () => {
      told();
      setTimeout(() => here.current && panel.current?.rise(), 160);
    };
    const go = (told: () => void) => () => (panel.current ? panel.current.close(after(told)) : told());
    // Closed, a page leaves its circle too: only the window went, and the address stayed.
    const step = () => {
      const from = address();
      stepUp(say, !!up);
      if (up && address() === from) up();
    };
    return [go(up ? step : say), after(say), go(step)];
  }, [leave, up]);
  const behind = !!map?.behind;
  useEffect(() => {
    if (behind || tab) return;
    return onBack(() => {
      byBack();
      return true;
    });
  }, [behind, tab, byBack]);

  const setPanel = map?.setPanel;
  useEffect(() => {
    setPanel?.({ size, close: shut, low, ownTitle });
    return () => setPanel?.(null);
  }, [setPanel, size, shut, low, ownTitle]);

  /* ── Its place ── */
  const box = useRef<HostInstance>(null);
  const [place, setPlace] = useState({ w: 0, h: 0, top: 0, below: 0 });
  const measure = () =>
    box.current?.measureInWindow((_x, top, w, h) => {
      const below = Math.max(0, Dimensions.get("window").height - top - h);
      setPlace((p) => (p.w === w && p.h === h && p.top === top && p.below === below ? p : { w, h, top, below }));
    });
  const edges = useEdges();
  // What of the phone's edge is not already under another part of the app (its bar at the bottom).
  const inset = Math.max(0, edges.bottom - place.below);
  const keys = Math.max(0, useKeyboard(() => topLayer() === GROUND) - place.below);
  // On a tablet every window is a page, also over the free map: a small one in the middle is hard to use there.
  const wide = place.w >= 680, page = size === "page" || line || wide;
  const gap = line ? 0 : Math.max(0, edges.top - place.top) + (page ? 0 : 8);
  // A page takes the whole screen, on a tablet too (Yasser, 30 December 2026: "make them a full page"). What is read in it
  // stands in the middle, no wider than one can follow; a table, a board and a chat have all of it.
  const width = place.w, read = (line || wide) && size === "side" && !bare ? Math.min(width, READ) : width, beside = Math.floor((width - read) / 2);
  // Its height is a part of what is under the app's bar (56) and the line with the open path (28): the map goes on under them.
  const bars = Math.max(0, edges.top + 84 - place.top);
  useEffect(() => () => cover(0), []);
  useEffect(() => {
    free.current = place.h - bars;
  }, [place.h, bars]);
  // Then nothing of the map is seen round it.
  const whole = page && !tab && !low && !behind && place.w > 0;
  useEffect(() => {
    if (!whole) return;
    coverScenes(true);
    return () => coverScenes(false);
  }, [whole]);

  const as = useWindowAs("nd-win", read, { className, size, bare });
  const slots = useWindowSlots("nd-win");
  const hasLead = useSlotFull(slots, "lead"), hasTabs = useSlotFull(slots, "tabs"), hasFoot = useSlotFull(slots, "foot");
  const pad = PAD["nd-win"];
  const circles = useMemo(() => (line && size === "side" && !bare && level ? inWindow(level.level.nodes) : []), [line, size, bare, level]);
  if (behind) return null;
  return (
    <View ref={box} pointerEvents="box-none" style={[StyleSheet.absoluteFill, tab && { bottom: barOf(edges.bottom) }]} onLayout={measure} collapsable={false}>
      {place.h > 0 && (
        <Paper on="window">
          {line && <Clock />}
          <View {...elementOf("section", { className: "nd-win", "data-map-window": size, "data-low": low || undefined, "data-bare": bare || undefined })} pointerEvents="box-none" style={[s.column, { width }]} accessibilityLabel={typeof title === "string" ? title : undefined} onAccessibilityEscape={shut}>
            <Panel
              ref={panel}
              room={place.h}
              width={width}
              gap={gap}
              inset={inset}
              keys={keys}
              stop={stop}
              onStop={setStop}
              low={!line}
              from={!line ? undefined : tab ? 0 : lang === "ar" ? -1 : 1}
              full={!page}
              most={page ? 1 : (bare ? 0.8 : 0.74) * (1 - bars / place.h)}
              tall={page}
              bare={bare}
              onDown={down}
              onAside={shut}
              shown={mapWindowShown}
              onRest={cover}
              pad={{ ...pad, side: pad.side + beside, top: hasTabs ? 16 : line ? 8 : pad.top }}
              hasFoot={hasFoot}
              head={
                line ? (
                  <View style={{ paddingTop: Math.max(0, edges.top - place.top) }}>
                    <Head title={tab ? tab.label : typeof title === "string" ? title : (level?.level.node.label ?? "")} over={tab ? undefined : level?.over} node={tab ?? undefined} onBack={tab ? undefined : shut}>
                      {actions}
                      {tab && bits?.controls}
                    </Head>
                  </View>
                ) : (
                <WindowHead title={title} of="nd-win" onClose={shut}>
                  {actions}
                  <RoundButton
                    icon={low ? ChevronUp : ChevronDown}
                    size={20}
                    expanded={!low}
                    label={low ? tr("ارفع النافذة", "Pull the window up") : tr("أنزل النافذة لترى الدوائر", "Let the window down to see the circles")}
                    onPress={() => setStop(low ? "open" : "low")}
                  />
                </WindowHead>
                )
              }
              top={
                <View style={{ marginHorizontal: beside }}>
                  {circles.length > 0 && <Branch nodes={circles} from={0} onOpen={(n) => (n.press ? n.press() : n.href && level?.open(n.href))} />}
                  {hasLead && (
                    <LeadPlace as={as}>
                      <WindowSlot slots={slots} place="lead" />
                    </LeadPlace>
                  )}
                  <WindowSlot slots={slots} place="tabs" />
                </View>
              }
              foot={
                hasFoot && (
                  <View style={{ marginHorizontal: beside }}>
                    <SiteFoot as={as}>
                      <WindowSlot slots={slots} place="foot" />
                    </SiteFoot>
                  </View>
                )
              }
            >
              <WindowSlotsProvider value={slots}>
                <BodyPlace as={as} kind="nd-win" bare={bare}>
                  {children}
                </BodyPlace>
              </WindowSlotsProvider>
            </Panel>
          </View>
        </Paper>
      )}
    </View>
  );
}

/** The phone's clock and battery, readable on the page's paper: in some themes it is light where the picture behind the map is dark. */
function Clock() {
  return <StatusBar style={isDark(useTheme().c.bg) ? "light" : "dark"} />;
}

/** On the website a window opened inside stands beside this node. A phone's windows all come from the bottom. */
export function NearNode({ children }: { node?: string; children: ReactNode }) {
  return children;
}

const s = StyleSheet.create({ column: { position: "absolute", top: 0, bottom: 0, alignSelf: "center" } });
