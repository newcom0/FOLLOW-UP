// Which notifications this person wants, like the website's PrefsForm: three quick choices, a switch for each group, and
// each group opens to its kinds (a tick each). The required ones are shown on, with a lock. The website's own rules
// (pref-groups.ts) decide what a group's switch shows and what a quick choice turns on.
import { Check, ChevronDown, Lock } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { KIND_WORDS, notificationsApi, type NotificationPrefs } from "@/features/notifications";
import { ALL_PREF_KEYS, groupState, isRequired, PREF_GROUPS, preset, prefOn, setGroup, type Preset } from "@/features/notifications/pref-groups";
import type { PrefKey } from "@/shared/api/notification-kinds";
import { errorText } from "~/shared/api/error-text";
import { useFmt } from "~/shared/lib/i18n";
import { useTheme } from "~/shared/lib/theme";
import { Button, toast, Toggle, Txt } from "~/shared/ui";

/** The words of "chat_message", which isn't a stored notification kind (the website's own words). */
const CHAT_MESSAGE_WORDS = {
  ar: "الرسائل الجديدة",
  en: "New messages",
  hint_ar: "صوت وتنبيه وإشعار على الهاتف لكل رسالة جديدة. المحادثات المكتومة لا تنبّه أبداً.",
  hint_en: "A sound, an alert and a phone notification for each new message. Muted chats never alert.",
};
const wordsOf = (k: PrefKey) => (k === "chat_message" ? CHAT_MESSAGE_WORDS : KIND_WORDS[k]);

export function PrefsCard({ saved, onSaved }: { saved: NotificationPrefs; onSaved: () => void }) {
  const { c } = useTheme();
  const { tr, lang, num } = useFmt();
  const [prefs, setPrefs] = useState<NotificationPrefs>(saved);
  const [open, setOpen] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const changed = JSON.stringify(prefs) !== JSON.stringify(saved);

  const save = async () => {
    setBusy(true);
    try {
      await notificationsApi.savePrefs(prefs);
      toast(tr("حُفظت التفضيلات.", "Preferences saved."));
      onSaved();
    } catch (e) {
      toast(errorText(e, tr), "danger");
    } finally {
      setBusy(false);
    }
  };

  const PRESETS: { name: Preset; label: string; hint: string }[] = [
    { name: "all", label: tr("كل شيء", "Everything"), hint: tr("كل الإشعارات", "Every notification") },
    { name: "no_chats", label: tr("بلا المحادثات", "No chats"), hint: tr("كل شيء ما عدا المحادثات", "All but the chats") },
    { name: "important", label: tr("المهم فقط", "Important only"), hint: tr("الإلزامي، وذكر اسمك، والتعليقات", "Required, mentions and comments") },
  ];
  // The quick choice that matches the switches now, if one does.
  const picked = PRESETS.find((p) => ALL_PREF_KEYS.every((k) => prefOn(prefs, k) === prefOn(preset(p.name), k)))?.name;

  return (
    <View style={styles.wrap}>
      <View style={styles.presets} accessibilityRole="radiogroup" accessibilityLabel={tr("اختيار سريع", "Quick choice")}>
        {PRESETS.map((p) => {
          const on = p.name === picked;
          return (
            <Pressable
              key={p.name}
              onPress={() => setPrefs(preset(p.name))}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityHint={p.hint}
              style={({ pressed }) => [styles.preset, { borderColor: on ? c.accent : c.line, backgroundColor: on ? c.accentSoft : pressed ? c.card2 : c.card }]}
            >
              <Txt size={13} weight="semibold" style={{ color: on ? c.accentInk : c.text, textAlign: "center" }}>
                {p.label}
              </Txt>
              <Txt size={11} tone="muted" numberOfLines={3} style={{ textAlign: "center" }}>
                {p.hint}
              </Txt>
            </Pressable>
          );
        })}
      </View>

      <View style={[styles.card, { backgroundColor: c.card, borderColor: c.line }]}>
        {PREF_GROUPS.map((g, i) => {
          const state = groupState(prefs, g);
          const expanded = open.includes(g.id);
          const onCount = g.keys.filter((k) => prefOn(prefs, k)).length;
          const label = lang === "en" ? g.en : g.ar;
          return (
            <View key={g.id} style={i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.line }}>
              <View style={styles.group}>
                <Pressable
                  onPress={() => setOpen((o) => (expanded ? o.filter((x) => x !== g.id) : [...o, g.id]))}
                  accessibilityRole="button"
                  accessibilityState={{ expanded }}
                  accessibilityLabel={`${label}. ${lang === "en" ? g.hint_en : g.hint_ar}`}
                  style={styles.groupText}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <Txt size={15} weight="semibold">
                      {label}
                    </Txt>
                    <Txt size={12} tone="muted">
                      {lang === "en" ? g.hint_en : g.hint_ar}
                    </Txt>
                  </View>
                  <Txt size={12} tone="muted">
                    {state === "locked" ? tr("إلزامي", "Required") : tr(`${num(onCount)} من ${num(g.keys.length)}`, `${onCount} of ${g.keys.length}`)}
                  </Txt>
                  <ChevronDown size={16} color={c.faint} style={expanded && { transform: [{ rotate: "180deg" }] }} />
                </Pressable>
                <Toggle
                  value={state === "on" || state === "locked" ? true : state === "off" ? false : "mixed"}
                  disabled={state === "locked"}
                  onChange={() => setPrefs(setGroup(prefs, g, state !== "on"))}
                  label={tr(`كل إشعارات ${label}`, `All ${label} notifications`)}
                />
              </View>
              {expanded && (
                <View style={[styles.kinds, { backgroundColor: c.card2, borderColor: c.line }]}>
                  {g.keys.map((k) => {
                    const required = isRequired(k);
                    const on = prefOn(prefs, k);
                    const w = wordsOf(k);
                    return (
                      <Pressable
                        key={k}
                        disabled={required}
                        onPress={() => setPrefs((p) => ({ ...p, [k]: !on }))}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: on, disabled: required }}
                        style={({ pressed }) => [styles.kind, pressed && { backgroundColor: c.chip }]}
                      >
                        <View style={[styles.box, { borderColor: on ? c.accent : c.lineStrong, backgroundColor: on ? c.accent : "transparent", opacity: required ? 0.55 : 1 }]}>
                          {on && <Check size={14} color={c.onAccent} strokeWidth={3} />}
                        </View>
                        <View style={{ flex: 1, gap: 2 }}>
                          <Txt size={14} weight="medium">
                            {lang === "en" ? w.en : w.ar}
                          </Txt>
                          <Txt size={12} tone="muted">
                            {lang === "en" ? w.hint_en : w.hint_ar}
                          </Txt>
                        </View>
                        {required && (
                          <View style={styles.lock}>
                            <Lock size={12} color={c.muted} />
                            <Txt size={11} tone="muted">
                              {tr("إلزامي", "Required")}
                            </Txt>
                          </View>
                        )}
                      </Pressable>
                    );
                  })}
                </View>
              )}
            </View>
          );
        })}
      </View>

      <View style={{ gap: 6 }}>
        <Button label={busy ? tr("جارٍ الحفظ…", "Saving…") : tr("احفظ التفضيلات", "Save preferences")} onPress={save} busy={busy} disabled={busy || !changed} />
        {changed && (
          <Txt size={12} tone="muted" style={{ textAlign: "center" }}>
            {tr("تغييرات لم تُحفظ بعد", "Unsaved changes")}
          </Txt>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  presets: { flexDirection: "row", gap: 8 },
  preset: { flex: 1, borderWidth: 1, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 8, gap: 3, alignItems: "center" },
  card: { borderWidth: 1, borderRadius: 16, overflow: "hidden" },
  group: { flexDirection: "row", alignItems: "center", gap: 12, paddingEnd: 14 },
  groupText: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10, paddingStart: 14, paddingVertical: 12 },
  kinds: { borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: 4 },
  kind: { flexDirection: "row", alignItems: "flex-start", gap: 12, paddingVertical: 10, paddingStart: 20, paddingEnd: 14 },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, alignItems: "center", justifyContent: "center", marginTop: 1 },
  lock: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 2 },
});
