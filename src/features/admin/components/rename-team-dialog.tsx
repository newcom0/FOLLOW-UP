import { useState } from "react";
import { ApiError } from "@/shared/api";
import type { Team } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { Button, Dialog, errorText, Field, Input, useToast } from "@/shared/ui";
import { adminApi } from "../api";
import { ADMIN_LIMITS as L } from "../rules";

/**
 * A team's name, in Arabic and English, and nothing else (the client, 7 December 2026: "the monitor can change a
 * team's name"). Sends only { name, name_en }: the leader stays as it is. Shown on the team's page to those who
 * canRenameTeams (the admin, the CEO, the monitor).
 */
export function RenameTeamDialog({ team, onClose, onSaved }: { team: Pick<Team, "id" | "name" | "name_en">; onClose: () => void; onSaved: () => void }) {
  const { tr } = useFmt();
  const toast = useToast();
  const [v, setV] = useState({ name: team.name, name_en: team.name_en ?? "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (!v.name.trim()) return setErrors({ name: tr("اكتب اسم الفريق.", "Enter the team's name.") });
    setBusy(true);
    setErrors({});
    try {
      await adminApi.updateTeam(team.id, { name: v.name, name_en: v.name_en });
      toast(tr("تغيّر اسم الفريق.", "The team's name changed."));
      onSaved();
      onClose();
    } catch (e) {
      if (e instanceof ApiError && e.errors) setErrors(e.errors);
      else setErrors({ form: errorText(e, tr) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={tr("اسم الفريق", "The team's name")}
      className="max-w-md"
      footer={
        <>
          <Button variant="secondary" disabled={busy} onClick={onClose}>
            {tr("إلغاء", "Cancel")}
          </Button>
          <Button disabled={busy} onClick={() => void save()}>
            {tr("احفظ", "Save")}
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
        className="flex flex-col gap-4"
      >
        <Field label={tr("الاسم", "Name")} htmlFor="rt-name" error={errors.name}>
          <Input id="rt-name" dir="auto" maxLength={L.teamName} value={v.name} invalid={!!errors.name} onChange={(e) => setV({ ...v, name: e.target.value })} />
        </Field>
        <Field label={tr("الاسم بالإنجليزية (اختياري)", "Name in English (optional)")} htmlFor="rt-name-en" error={errors.name_en}>
          <Input id="rt-name-en" dir="ltr" maxLength={L.teamName} value={v.name_en} onChange={(e) => setV({ ...v, name_en: e.target.value })} />
        </Field>
        <p className="text-xs text-muted">{tr("يتغيّر الاسم في كل مكان في المنصة، ويُسجَّل في سجل العمليات. القائد والأعضاء كما هم.", "The name changes everywhere on the platform and the audit log records it. The leader and the people stay.")}</p>
        <button type="submit" hidden />
      </form>
      {errors.form && (
        <p role="alert" className="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {errors.form}
        </p>
      )}
    </Dialog>
  );
}
