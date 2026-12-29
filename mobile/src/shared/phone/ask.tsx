// Questions and news from plain code, in the app's own windows and messages:
//     const how = await ask({ title: "…", choices: [{ key: "camera", icon: Camera, label: "…" }] })
// It stands over whatever is open (./layers.tsx, by the <Pickers/> at the root of the app).
import type { LucideIcon } from "lucide-react-native";
import { useRef, useState, useSyncExternalStore } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { currentLocale } from "@/shared/lib/boot";
import { Text } from "@/shared/theme/text";
import { fade, useStyles, useTheme, type Theme } from "@/shared/theme/theme";
import { Sheet } from "@/shared/ui/sheet";
import { showToast } from "@/shared/ui/toast";
import { WindowHead, WORDS } from "@/shared/ui/window-bits";
import { PAD } from "@/shared/ui/window-places";
import { pick } from "./haptics";
import { drawOver, useLeft } from "./layers";

export interface Choice {
  key: string;
  icon: LucideIcon;
  label: string;
  note?: string;
}
interface Question {
  title: string;
  /** A line under the title: a file's name and size, or why it asks. */
  note?: string;
  choices: Choice[];
}

/** Words outside React, in the chosen language. */
export const said = (ar: string, en: string) => (currentLocale() === "ar" ? ar : en);

/** The key of what was pressed, once the window is gone (another may come up then); null: closed; undefined: there is no place to ask in. */
export function ask(question: Question): Promise<string | null | undefined> {
  return new Promise((resolve) => {
    let answer: string | null = null;
    const gone = (done: () => void) => () => {
      done();
      setTimeout(() => resolve(answer), 30);
    };
    if (!drawOver((done) => <Asked {...question} onPick={(key) => (answer = key)} onGone={gone(done)} />, () => resolve(null))) resolve(undefined);
  });
}
function Asked({ title, note, choices, onPick, onGone }: Question & { onPick: (key: string) => void; onGone: () => void }) {
  const s = useStyles(make), { c } = useTheme();
  const [open, setOpen] = useState(true), left = useLeft();
  const sheet = useRef<{ leave: () => void }>(null);
  return (
    <Sheet
      own
      open={open && !left}
      onClose={() => setOpen(false)}
      onGone={onGone}
      handle={sheet}
      widest={480}
      label={title}
      hasFoot={false}
      pad={{ side: 10, top: 0, bottom: 12 }}
      head={<WindowHead title={title} side={PAD.dlg.side} onClose={() => sheet.current?.leave()} />}
      top={note ? <Text style={s.lead}>{note}</Text> : undefined}
    >
      {choices.map(({ key, icon: Icon, label, note: more }, i) => (
        <View key={key} style={i > 0 && s.between}>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              pick();
              onPick(key);
              setOpen(false);
            }}
            style={({ pressed }) => [s.row, pressed && { backgroundColor: c.chip }]}
          >
            <Icon size={20} color={c.muted} />
            <View style={s.words}>
              <Text style={s.label}>{label}</Text>
              {!!more && <Text style={s.note}>{more}</Text>}
            </View>
          </Pressable>
        </View>
      ))}
    </Sheet>
  );
}

/**
 * A window while something is being done, for what takes more than a moment. `stop`: the person closed it.
 * `at` takes how far it is, 0 to 1.
 */
export function working(title: string, note: string | undefined, stop?: () => void) {
  let far: number | null = null, over = false;
  const listeners = new Set<() => void>();
  const tell = () => listeners.forEach((l) => l());
  const store = {
    subscribe: (l: () => void) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    far: () => far,
    over: () => over,
  };
  const close = () => {
    over = true;
    tell();
  };
  const leave = () => {
    if (over) return;
    close();
    stop?.();
  };
  // Quick things are done before anybody could read it. (With its page out of sight, the work goes on without a window.)
  const later = setTimeout(() => !over && drawOver((done) => <Working title={title} note={note} store={store} onLeave={leave} onGone={done} />, (gone) => gone && leave()), 350);
  return {
    at: (part: number) => {
      far = part;
      tell();
    },
    close: () => {
      clearTimeout(later);
      close();
    },
  };
}
function Working({ title, note, store, onLeave, onGone }: { title: string; note?: string; store: { subscribe: (l: () => void) => () => void; far: () => number | null; over: () => boolean }; onLeave: () => void; onGone: () => void }) {
  const s = useStyles(make);
  const far = useSyncExternalStore(store.subscribe, store.far), over = useSyncExternalStore(store.subscribe, store.over);
  const sheet = useRef<{ leave: () => void }>(null);
  return (
    <Sheet own open={!over} onClose={onLeave} onGone={onGone} handle={sheet} widest={480} label={title} hasFoot={false} pad={PAD.dlg} head={<WindowHead title={title} side={PAD.dlg.side} onClose={() => sheet.current?.leave()} />}>
      {!!note && (
        <Text numberOfLines={2} style={s.note}>
          {note}
        </Text>
      )}
      <View style={s.track} accessibilityRole="progressbar" accessibilityValue={far === null ? undefined : { min: 0, max: 100, now: Math.round(far * 100) }}>
        <View style={[s.bar, { width: `${Math.round((far ?? 0.08) * 100)}%` }]} />
      </View>
    </Sheet>
  );
}

/** It is done (or not): the website's short message near the bottom of the screen. */
export const done = (text: string, tone: "success" | "danger" = "success") => showToast(text, tone);

const make = ({ c }: Theme) =>
  StyleSheet.create({
    lead: { ...WORDS, paddingHorizontal: PAD.dlg.side, paddingBottom: 9, fontSize: 13, lineHeight: 20, color: c.muted },
    row: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 54, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 12 },
    between: { borderTopWidth: 1, borderColor: c.line },
    words: { flex: 1, minWidth: 0 },
    label: { ...WORDS, fontWeight: "500", fontSize: 15, lineHeight: 23, color: c.text },
    note: { ...WORDS, fontSize: 12.5, lineHeight: 19, color: c.muted },
    track: { height: 4, borderRadius: 2, backgroundColor: fade(c.text, 0.12), marginTop: 14, marginBottom: 6, overflow: "hidden" },
    bar: { height: 4, borderRadius: 2, backgroundColor: c.accent },
  });
