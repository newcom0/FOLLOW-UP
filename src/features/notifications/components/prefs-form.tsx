import { ChevronDown, Lock } from "lucide-react";
import { useState } from "react";
import { ApiError } from "@/shared/api";
import type { PrefKey } from "@/shared/api/notification-kinds";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { Button, errorText, useToast } from "@/shared/ui";
import { notificationsApi } from "../api";
import { groupState, isRequired, PREF_GROUPS, preset, prefOn, setGroup, type Preset } from "../pref-groups";
import type { NotificationPrefs } from "../types";
import { KIND_WORDS } from "../words";

/** The words of "chat_message", which isn't a stored notification kind. */
const CHAT_MESSAGE_WORDS = { ar: "الرسائل الجديدة", en: "New messages", hint_ar: "صوت وتنبيه وإشعار على الهاتف لكل رسالة جديدة. المحادثات المكتومة لا تنبّه أبداً.", hint_en: "A sound, an alert and a phone notification for each new message. Muted chats never alert." };
const wordsOf = (k: PrefKey) => (k === "chat_message" ? CHAT_MESSAGE_WORDS : KIND_WORDS[k]);

/**
 * Which notifications this person wants, in groups (the client, 29 November 2026: "disable all chats and leave only
 * announcements and comments"): three quick choices, a switch for each group, and each group opens to its kinds. The
 * required ones are shown on and locked (the brief: preferences are for the ones that aren't required).
 */
export function PrefsForm({ saved }: { saved: NotificationPrefs }) {
  const { tr, lang } = useFmt();
  const toast = useToast();
  const [prefs, setPrefs] = useState<NotificationPrefs>(saved);
  const [openGroups, setOpenGroups] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const changed = JSON.stringify(prefs) !== JSON.stringify(saved);

  const save = async () => {
    setBusy(true);
    setError(undefined);
    try {
      await notificationsApi.savePrefs(prefs);
      toast(tr("حُفظت التفضيلات.", "Preferences saved."));
    } catch (e) {
      setError(e instanceof ApiError && e.errors?.prefs ? e.errors.prefs : errorText(e, tr));
    } finally {
      setBusy(false);
    }
  };

  const PRESETS: { name: Preset; label: string; hint: string }[] = [
    { name: "all", label: tr("كل شيء", "Everything"), hint: tr("كل الإشعارات", "Every notification") },
    { name: "no_chats", label: tr("بلا المحادثات", "No chats"), hint: tr("كل شيء ما عدا المحادثات", "All but the chats") },
    { name: "important", label: tr("المهم فقط", "Important only"), hint: tr("الإلزامي، وذكر اسمك، والتعليقات", "Required, mentions and comments") },
  ];

  return (
    <div className="flex flex-col gap-3">
      <div role="group" aria-label={tr("اختيار سريع", "Quick choice")} className="flex flex-wrap gap-2">
        {PRESETS.map((p) => (
          <button
            key={p.name}
            type="button"
            onClick={() => setPrefs(preset(p.name))}
            title={p.hint}
            className="rounded-lg border border-line bg-card px-3 py-1.5 text-sm font-medium transition-colors hover:border-accent hover:text-accent-ink"
          >
            {p.label}
          </button>
        ))}
      </div>

      <ul className="flex flex-col overflow-hidden rounded-xl border border-line bg-card">
        {PREF_GROUPS.map((g) => {
          const state = groupState(prefs, g);
          const expanded = openGroups.includes(g.id);
          const onCount = g.keys.filter((k) => prefOn(prefs, k)).length;
          const label = lang === "en" ? g.en : g.ar;
          return (
            <li key={g.id} className="border-b border-line last:border-b-0">
              <div className="flex items-center gap-3 px-4 py-3">
                {/* The group's switch: on, off, or "some" (a dash) when only part of it is on. */}
                <button
                  type="button"
                  role="switch"
                  aria-checked={state === "on" || state === "locked" ? true : state === "off" ? false : "mixed"}
                  aria-label={tr(`كل إشعارات ${label}`, `All ${label} notifications`)}
                  disabled={state === "locked"}
                  onClick={() => setPrefs(setGroup(prefs, g, state !== "on"))}
                  className={cn(
                    "relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-60",
                    state === "off" ? "bg-line" : state === "some" ? "bg-accent/50" : "bg-accent",
                  )}
                >
                  <span className={cn("absolute top-0.5 size-5 rounded-full bg-white shadow transition-[inset-inline-start]", state === "off" ? "start-0.5" : state === "some" ? "start-3" : "start-[1.375rem]")} />
                </button>
                <button
                  type="button"
                  onClick={() => setOpenGroups((o) => (expanded ? o.filter((x) => x !== g.id) : [...o, g.id]))}
                  aria-expanded={expanded}
                  aria-controls={`prefs-${g.id}`}
                  className="flex flex-1 items-center gap-3 text-start"
                >
                  <span className="flex flex-1 flex-col gap-0.5">
                    <span className="text-sm font-semibold">{label}</span>
                    <span className="text-[13px] text-muted">{lang === "en" ? g.hint_en : g.hint_ar}</span>
                  </span>
                  <span className="shrink-0 text-xs text-muted tabular-nums">{state === "locked" ? tr("إلزامي", "Required") : tr(`${onCount} من ${g.keys.length}`, `${onCount} of ${g.keys.length}`)}</span>
                  <ChevronDown size={16} aria-hidden="true" className={cn("shrink-0 text-muted transition-transform", expanded && "rotate-180")} />
                </button>
              </div>
              {expanded && (
                <ul id={`prefs-${g.id}`} className="border-t border-line bg-card-2/60">
                  {g.keys.map((k) => {
                    const required = isRequired(k);
                    const w = wordsOf(k);
                    return (
                      <li key={k}>
                        {/* The whole row is the checkbox's label (click anywhere). */}
                        <label className="flex cursor-pointer items-start gap-3 py-2.5 ps-12 pe-4 hover:bg-card-2 has-[:disabled]:cursor-default">
                          <input type="checkbox" className="mt-0.5 size-4 accent-[var(--accent)]" checked={prefOn(prefs, k)} disabled={required} onChange={(e) => setPrefs((p) => ({ ...p, [k]: e.target.checked }))} />
                          <span className="flex flex-1 flex-col gap-0.5 text-sm font-medium">
                            {lang === "en" ? w.en : w.ar}
                            <span className="text-[13px] font-normal text-muted">{lang === "en" ? w.hint_en : w.hint_ar}</span>
                          </span>
                          {required && (
                            <span className="flex items-center gap-1 text-xs text-muted">
                              <Lock size={12} aria-hidden="true" />
                              {tr("إلزامي", "Required")}
                            </span>
                          )}
                        </label>
                      </li>
                    );
                  })}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
      {error && (
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}
      <div className="flex items-center gap-3">
        <Button onClick={save} disabled={busy}>
          {busy ? tr("جارٍ الحفظ…", "Saving…") : tr("احفظ التفضيلات", "Save preferences")}
        </Button>
        {changed && <span className="text-xs text-muted">{tr("تغييرات لم تُحفظ بعد", "Unsaved changes")}</span>}
      </div>
    </div>
  );
}
