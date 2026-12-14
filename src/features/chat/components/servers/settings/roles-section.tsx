import { ChevronLeft, Plus, Shield, Trash2, Users } from "lucide-react";
import { useId, useState } from "react";
import { ApiError } from "@/shared/api";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { Button, Field, Input, errorText, useToast } from "@/shared/ui";
import { chatApi } from "../../../api";
import { PERMISSIONS, ROLE_COLORS, SERVER_LIMITS as S } from "../../../rules";
import type { RoleColor, Server, ServerPermission, ServerRole } from "../../../types";
import { SaveBar, SectionHead, SwitchRow } from "./parts";

/** The colours' names, for people who don't see them. */
const COLOR_NAMES: Record<RoleColor, [string, string]> = {
  gray: ["رمادي", "Gray"],
  red: ["أحمر", "Red"],
  orange: ["برتقالي", "Orange"],
  yellow: ["أصفر", "Yellow"],
  green: ["أخضر", "Green"],
  teal: ["فيروزي", "Teal"],
  blue: ["أزرق", "Blue"],
  violet: ["بنفسجي", "Violet"],
  pink: ["وردي", "Pink"],
};

type Editing = { kind: "everyone" } | { kind: "role"; role: ServerRole } | { kind: "new" };

/**
 * Roles, like Discord's: "Default permissions" (@everyone) on top, then the server's roles with how many have each, and
 * "Create role". Opening one shows its name, its colour and its permissions, each a switch with what it allows.
 */
export function RolesSection({ server, onChanged }: { server: Server; onChanged: () => void }) {
  const { tr } = useFmt();
  const id = useId();
  const [editing, setEditing] = useState<Editing | null>(null);
  const count = (roleId: number) => Object.values(server.member_roles).filter((ids) => ids.includes(roleId)).length;

  if (editing) {
    // The role as it is now (it may have changed since it was opened).
    const role = editing.kind === "role" ? server.roles.find((r) => r.id === editing.role.id) : undefined;
    if (editing.kind === "role" && !role) return <RolesSection server={server} onChanged={onChanged} />;
    return <RoleEditor key={editing.kind === "role" ? role!.id : editing.kind} server={server} editing={editing.kind === "role" ? { kind: "role", role: role! } : editing} onBack={() => setEditing(null)} onChanged={onChanged} />;
  }

  return (
    <section aria-labelledby={`${id}-h`} className="flex flex-col gap-6">
      <SectionHead id={`${id}-h`} title={tr("الأدوار", "Roles")} body={tr("استخدم الأدوار لتجميع أعضاء خادمك ومنحهم صلاحيات. اسم العضو يظهر بلون أعلى أدواره.", "Use roles to group your server members and give them permissions. A member's name shows in the colour of their top role.")} />
      <button
        type="button"
        onClick={() => setEditing({ kind: "everyone" })}
        className="flex items-center gap-4 rounded-xl border border-line bg-card-2 px-4 py-3.5 text-start transition-colors hover:bg-chip/60"
      >
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-chip text-muted">
          <Users size={20} aria-hidden="true" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-semibold">{tr("الصلاحيات الافتراضية", "Default permissions")}</span>
          <span className="text-xs text-muted">{tr("@الجميع · تنطبق على كل أعضاء الخادم", "@everyone · applies to all server members")}</span>
        </span>
        <ChevronLeft size={18} aria-hidden="true" className="text-faint ltr:rotate-180" />
      </button>
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted">{tr(`الأدوار — ${server.roles.length}`, `Roles — ${server.roles.length}`)}</p>
        <Button onClick={() => setEditing({ kind: "new" })}>
          <Plus size={16} aria-hidden="true" />
          {tr("أنشئ دوراً", "Create role")}
        </Button>
      </div>
      {server.roles.length > 0 ? (
        <ul className="flex flex-col divide-y divide-line rounded-xl border border-line">
          {server.roles.map((r) => (
            <li key={r.id}>
              <button type="button" onClick={() => setEditing({ kind: "role", role: r })} className="flex w-full items-center gap-3 px-4 py-3 text-start transition-colors hover:bg-card-2">
                <Shield size={18} aria-hidden="true" style={{ color: ROLE_COLORS[r.color] }} />
                <span dir="auto" className="min-w-0 flex-1 truncate font-medium" style={{ color: ROLE_COLORS[r.color] }}>
                  {r.name}
                </span>
                <span className="flex items-center gap-1 text-sm text-muted">
                  {count(r.id)}
                  <Users size={14} aria-hidden="true" />
                  <span className="sr-only">{tr("عضو", "members")}</span>
                </span>
                <ChevronLeft size={16} aria-hidden="true" className="text-faint ltr:rotate-180" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-muted">{tr("لا أدوار بعد. أنشئ دوراً لمنح بعض الأعضاء صلاحيات أكثر.", "No roles yet. Create one to give some members more permissions.")}</p>
      )}
    </section>
  );
}

function RoleEditor({ server, editing, onBack, onChanged }: { server: Server; editing: Editing; onBack: () => void; onChanged: () => void }) {
  const { tr } = useFmt();
  const toast = useToast();
  const id = useId();
  const start = editing.kind === "role" ? editing.role : editing.kind === "everyone" ? { name: "", color: "gray" as RoleColor, permissions: server.everyone } : { name: tr("دور جديد", "new role"), color: "blue" as RoleColor, permissions: [] };
  const [name, setName] = useState(start.name);
  const [color, setColor] = useState<RoleColor>(start.color);
  const [perms, setPerms] = useState<ServerPermission[]>(start.permissions);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const same = (a: ServerPermission[], b: ServerPermission[]) => a.length === b.length && a.every((p) => b.includes(p));
  const dirty = editing.kind === "new" || name !== start.name || color !== start.color || !same(perms, start.permissions);

  const save = async () => {
    setBusy(true);
    setError(undefined);
    try {
      if (editing.kind === "everyone") await chatApi.updateServer(server.id, { everyone: perms });
      else if (editing.kind === "role") await chatApi.updateRole(editing.role.id, { name, color, permissions: perms });
      else await chatApi.createRole(server.id, { name, color, permissions: perms });
      toast(tr("حُفظ الدور.", "The role is saved."));
      onChanged();
      if (editing.kind === "new") onBack();
    } catch (e) {
      setError(e instanceof ApiError && e.errors?.name ? e.errors.name : errorText(e, tr));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (editing.kind !== "role") return;
    setBusy(true);
    try {
      await chatApi.deleteRole(editing.role.id);
      toast(tr(`حُذف الدور ${editing.role.name}.`, `The role ${editing.role.name} is deleted.`));
      onChanged();
      onBack();
    } catch (e) {
      setError(errorText(e, tr));
      setBusy(false);
    }
  };

  const title = editing.kind === "everyone" ? tr("الصلاحيات الافتراضية", "Default permissions") : editing.kind === "new" ? tr("دور جديد", "New role") : tr(`تعديل الدور — ${start.name}`, `Edit role — ${start.name}`);

  return (
    <section aria-labelledby={`${id}-h`} className="flex flex-col gap-6">
      <button type="button" onClick={onBack} className="flex items-center gap-1 self-start text-sm font-medium text-muted hover:text-text">
        <ChevronLeft size={16} aria-hidden="true" className="rtl:rotate-180" />
        {tr("رجوع إلى الأدوار", "Back to roles")}
      </button>
      <SectionHead
        id={`${id}-h`}
        title={title}
        body={editing.kind === "everyone" ? tr("ما يستطيعه كل أعضاء الخادم. الأدوار تضيف إليه ولا تنقص منه.", "What every member of the server may do. Roles add to it, never take away.") : undefined}
      />
      {editing.kind !== "everyone" && (
        <div className="flex flex-col gap-5 border-b border-line pb-6">
          <Field label={tr("اسم الدور", "Role name")} htmlFor={`${id}-name`} error={error}>
            <Input id={`${id}-name`} dir="auto" maxLength={S.role} value={name} invalid={!!error} onChange={(e) => setName(e.target.value)} />
          </Field>
          <fieldset>
            <legend className="mb-2 text-sm font-medium">{tr("لون الدور", "Role colour")}</legend>
            <div role="radiogroup" aria-label={tr("لون الدور", "Role colour")} className="flex flex-wrap gap-2">
              {(Object.keys(ROLE_COLORS) as RoleColor[]).map((c) => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={color === c}
                  aria-label={tr(...COLOR_NAMES[c])}
                  onClick={() => setColor(c)}
                  style={{ background: ROLE_COLORS[c] }}
                  className={cn("size-9 rounded-lg ring-offset-2 ring-offset-card transition-shadow", color === c ? "ring-2 ring-text" : "hover:ring-2 hover:ring-line-strong")}
                />
              ))}
            </div>
          </fieldset>
        </div>
      )}
      {editing.kind === "everyone" && error && (
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}
      <fieldset>
        <legend className="mb-1 text-xs font-bold tracking-wide text-muted uppercase">{tr("الصلاحيات", "Permissions")}</legend>
        <div className="flex flex-col divide-y divide-line">
          {PERMISSIONS.map((p) => (
            <SwitchRow key={p.key} label={tr(p.ar, p.en)} body={tr(p.body_ar, p.body_en)} on={perms.includes(p.key)} onChange={(on) => setPerms(on ? [...perms, p.key] : perms.filter((x) => x !== p.key))} />
          ))}
        </div>
      </fieldset>
      {editing.kind === "role" &&
        (deleting ? (
          <div className="flex flex-wrap items-center gap-3 rounded-xl bg-danger-soft p-4 text-sm text-danger">
            <span className="flex-1">{tr(`سيُحذف «${start.name}» ويُنزع من كل من يحمله.`, `'${start.name}' will be deleted and taken from everyone who has it.`)}</span>
            <Button variant="secondary" onClick={() => setDeleting(false)}>
              {tr("تراجع", "Keep it")}
            </Button>
            <Button onClick={remove} disabled={busy} className="bg-danger text-white hover:bg-danger/90">
              {tr("احذف الدور", "Delete role")}
            </Button>
          </div>
        ) : (
          <button type="button" onClick={() => setDeleting(true)} className="flex items-center gap-1.5 self-start rounded-lg px-2 py-1.5 text-sm font-medium text-danger hover:bg-danger-soft">
            <Trash2 size={15} aria-hidden="true" />
            {tr("احذف الدور", "Delete role")}
          </button>
        ))}
      {dirty && (
        <SaveBar
          label={editing.kind === "new" ? tr("دور جديد لم يُحفظ بعد.", "A new role, not saved yet.") : tr("انتبه، لديك تغييرات لم تُحفظ!", "Careful, you have unsaved changes!")}
          resetLabel={editing.kind === "new" ? tr("إلغاء", "Cancel") : tr("تراجع", "Reset")}
          saveLabel={editing.kind === "new" ? tr("أنشئ الدور", "Create role") : tr("احفظ التغييرات", "Save changes")}
          busy={busy}
          onReset={() => {
            if (editing.kind === "new") return onBack();
            setName(start.name);
            setColor(start.color);
            setPerms(start.permissions);
          }}
          onSave={save}
        />
      )}
    </section>
  );
}
