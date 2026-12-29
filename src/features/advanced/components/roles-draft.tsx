// The roles while they are being changed: ONE draft for all of them, saved or undone together. The page (/permissions)
// and the Nodes map (a node for each role) both work on it.
import { useEffect, useMemo, useState } from "react";
import { adminApi } from "@/features/admin";
import { useFmt } from "@/shared/lib/i18n";
import { useLoad } from "@/shared/lib/use-load";
import { Button, Dialog, errorText, useToast } from "@/shared/ui";
import { advancedApi } from "../api";
import { checkRoles, LIMITS, peopleWithRole, rolesDiff, rolesOnTop } from "../rules";
import type { CustomRole } from "../types";
import { useKeptDraft } from "./kept-draft";

/** `keep`: as in useSettingsDraft. */
export function useRolesDraft({ keep = false }: { keep?: boolean } = {}) {
  const { tr } = useFmt();
  const toast = useToast();
  const load = useLoad(() => advancedApi.roles());
  const users = useLoad(() => adminApi.users());
  const [draft, setDraft] = useKeptDraft<CustomRole[]>("roles", keep);
  const [saving, setSaving] = useState(false);
  const [serverErr, setServerErr] = useState<Record<string, string>>({});

  const data = load.data;
  const saved = data?.roles;
  const roles = useMemo(() => (saved && draft ? (keep ? rolesOnTop(saved, draft.from, draft.to) : draft.to) : saved), [saved, draft, keep]);
  const over = keep && !!draft && !!saved && !!roles && !rolesDiff(saved, roles).count;
  useEffect(() => {
    if (over) setDraft(null);
  }, [over, setDraft]);
  if (!data || !saved || !roles) return { ready: false as const, load };
  const diff = rolesDiff(saved, roles);
  const problems = checkRoles(roles);

  const put = (next: CustomRole[] | null) => {
    setDraft(next && { from: saved, to: next });
    setServerErr({});
  };
  const save = async () => {
    setSaving(true);
    try {
      // Names are kept without spaces at the ends; an empty description is no description.
      await advancedApi.saveRoles(roles.map((r) => ({ ...r, name: r.name.trim(), name_en: r.name_en.trim(), description: r.description?.trim() || undefined })));
      setDraft(null);
      setServerErr({});
      load.reload();
      toast(tr("حُفظت الصلاحيات. تسري على أصحابها الآن.", "Permissions saved. They apply to their people now."));
    } catch (e) {
      const fields = (e as { errors?: Record<string, string> }).errors;
      if (fields) setServerErr(fields);
      toast(errorText(e, tr), "danger");
    } finally {
      setSaving(false);
    }
  };

  return {
    ready: true as const,
    load,
    users,
    data,
    saved,
    /** The roles with what was changed and not saved yet. */
    roles,
    diff,
    dirty: draft !== null && diff.count > 0,
    errors: { ...Object.fromEntries(Object.entries(problems).map(([k, p]) => [k, tr(p.ar, p.en)])), ...serverErr } as Record<string, string>,
    hasErrors: Object.keys(problems).length > 0,
    /** Does this role have a field to fix? */
    isBad: (key: string) => Object.keys(problems).some((k) => k.startsWith(`roles.${key}.`)),
    full: roles.length >= LIMITS.roles,
    peopleOf: (key: string) => peopleWithRole(users.data ?? [], key),
    change: (r: CustomRole) => put(roles.map((x) => (x.key === r.key ? r : x))),
    add: (r: CustomRole) => put([...roles, r]),
    remove: (key: string) => put(roles.filter((x) => x.key !== key)),
    undo: () => put(null),
    saving,
    save,
  };
}

export type RolesDraft = Extract<ReturnType<typeof useRolesDraft>, { ready: true }>;

/** "Delete the role?": not while someone has it. */
export function RemoveRoleDialog({ role, people, onClose, onRemove }: { role: CustomRole; /** How many active accounts have it. */ people: number; onClose: () => void; onRemove: () => void }) {
  const { tr, num } = useFmt();
  return (
    <Dialog
      open
      onClose={onClose}
      title={tr(`حذف الدور «${role.name}»`, `Delete the role "${role.name_en || role.name}"`)}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {tr("إلغاء", "Cancel")}
          </Button>
          <Button disabled={people > 0} className="bg-danger text-card hover:bg-danger/90" onClick={onRemove}>
            {tr("احذف الدور", "Delete the role")}
          </Button>
        </>
      }
    >
      <p className="text-sm">
        {people
          ? tr(`لا يُحذف: لهذا الدور ${num(people)} من الحسابات النشطة. أطفئ مفاتيحهم في «من في هذا الدور» أولاً.`, `It can't go yet: ${num(people)} active accounts have it. Turn their switches off in "Who has this role" first.`)
          : tr("لا حساب نشطاً له هذا الدور. يُحذف عند الحفظ، ويُكتب في السجل.", "No active account has this role. It goes when you save, and the history keeps it.")}
      </p>
    </Dialog>
  );
}
