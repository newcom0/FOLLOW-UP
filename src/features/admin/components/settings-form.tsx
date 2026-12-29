import { useState } from "react";
import { useFmt } from "@/shared/lib/i18n";
import { Button, errorText, Field, Input, useToast, WindowFoot } from "@/shared/ui";
import { adminApi } from "../api";
import { SETTING_RANGE } from "../rules";
import type { Settings } from "../types";

/** The three numbers the site runs on: when a due date is reminded of, and when and how long an account locks. */
export function SettingsForm({ settings, onSaved }: { settings: Settings; onSaved?: () => void }) {
  const { tr } = useFmt();
  const toast = useToast();
  const [draft, setDraft] = useState<Settings | null>(null);
  const [error, setError] = useState<string>();
  const v = draft ?? settings;
  const fields: { key: keyof Settings; ar: string; en: string }[] = [
    { key: "due_soon_days", ar: "التذكير قبل موعد التسليم بـ (أيام)", en: "Due-soon reminder, days before" },
    { key: "lock_after", ar: "قفل الحساب بعد محاولات دخول خاطئة", en: "Lock an account after wrong passwords" },
    { key: "lock_minutes", ar: "مدة القفل (دقائق)", en: "Lock time (minutes)" },
  ];
  const save = async () => {
    setError(undefined);
    try {
      await adminApi.saveSettings(v);
      toast(tr("حُفظت الإعدادات.", "Settings saved."));
      setDraft(null);
      onSaved?.();
    } catch (e) {
      setError(errorText(e, tr));
    }
  };
  return (
    <>
      {fields.map((f) => (
        <Field key={f.key} label={`${tr(f.ar, f.en)} (${SETTING_RANGE[f.key][0]}–${SETTING_RANGE[f.key][1]})`} htmlFor={`s-${f.key}`}>
          <Input
            id={`s-${f.key}`}
            type="number"
            min={SETTING_RANGE[f.key][0]}
            max={SETTING_RANGE[f.key][1]}
            value={v[f.key]}
            onChange={(e) => setDraft({ ...v, [f.key]: Number(e.target.value) })}
          />
        </Field>
      ))}
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <WindowFoot>
        <Button onClick={save} disabled={!draft}>
          {tr("احفظ الإعدادات", "Save settings")}
        </Button>
      </WindowFoot>
    </>
  );
}
