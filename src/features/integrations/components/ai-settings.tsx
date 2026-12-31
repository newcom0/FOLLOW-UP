import { useState } from "react";
import type { Role } from "@/shared/api/types";
import { ROLES } from "@/shared/lib/access";
import { useFmt } from "@/shared/lib/i18n";
import { errorText, SwitchMark, useToast } from "@/shared/ui";
import { aiLinkApi } from "../api";
import { AI_ROLES } from "../rules";
import type { AiSettings as Settings } from "../types";

/** The switch of the whole link, and the jobs that may use it. Each press is saved at once. */
export function AiSettings({ settings, onSaved }: { settings: Settings; onSaved: () => void }) {
  const { tr } = useFmt();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const save = async (change: Partial<Pick<Settings, "enabled" | "roles">>) => {
    setBusy(true);
    try {
      await aiLinkApi.saveSettings(change);
      toast(tr("حُفظ.", "Saved."), "success");
      onSaved();
    } catch (e) {
      toast(errorText(e, tr), "danger");
    } finally {
      setBusy(false);
    }
  };
  const turn = (role: Role) => save({ roles: settings.roles.includes(role) ? settings.roles.filter((r) => r !== role) : [...settings.roles, role] });

  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-card">
      <button
        type="button"
        role="switch"
        aria-checked={settings.enabled}
        aria-label={tr("ربط المساعدين بالمنصة", "Assistants may connect")}
        disabled={busy}
        onClick={() => void save({ enabled: !settings.enabled })}
        className="group flex w-full items-center justify-between gap-4 border-b border-line px-4 py-4 text-start hover:bg-chip/40 sm:px-5"
      >
        <span className="flex flex-col">
          <span className="font-semibold">{tr("ربط المساعدين بالمنصة", "Assistants may connect")}</span>
          <span className="text-[13px] text-muted">
            {settings.enabled ? tr("المفاتيح تعمل للوظائف المختارة.", "Keys work for the jobs chosen below.") : tr("متوقف: لا يعمل أي مفتاح لأحد. المفاتيح باقية وتعود معه.", "Off: no key works for anyone. The keys stay, and come back with it.")}
          </span>
        </span>
        <SwitchMark on={settings.enabled} />
      </button>
      <fieldset disabled={busy || !settings.enabled} className="disabled:opacity-60">
        <legend className="sr-only">{tr("الوظائف التي تستعمله", "The jobs that may use it")}</legend>
        {AI_ROLES.map((r) => (
          <label key={r} className="flex cursor-pointer items-center justify-between gap-4 border-b border-line px-4 py-3 last:border-b-0 hover:bg-chip/40 sm:px-5">
            <span className="text-sm">{tr(ROLES[r].ar, ROLES[r].en)}</span>
            <input type="checkbox" className="size-4 shrink-0 accent-(--accent)" checked={settings.roles.includes(r)} onChange={() => void turn(r)} />
          </label>
        ))}
      </fieldset>
    </div>
  );
}
