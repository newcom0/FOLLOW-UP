import { ArrowDown, ArrowUp, ChevronLeft, Crown, Plus, Shield, ShieldCheck, Trash2, Users } from "lucide-react";
import { useId, useState } from "react";
import { ApiError } from "@/shared/api";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { Button, ColorWheel, Field, HEX_COLOR, Input, errorText, useToast } from "@/shared/ui";
import { chatApi } from "../../../api";
import { canAppointAdmins, isAdminRole, ROLE_COLORS, roleColor, SERVER_LIMITS as S } from "../../../rules";
import type { PresetRoleColor, RoleColor, RolePower, Server, ServerRole } from "../../../types";
import { SaveBar, SectionHead, SwitchRow } from "./parts";

/** The colours' names, for people who don't see them. */
const COLOR_NAMES: Record<PresetRoleColor, [string, string]> = {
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

type Editing = { kind: "role"; role: ServerRole } | { kind: "new" };

/**
 * Roles (Yasser, 14 December 2026: "if not admin, can't remove or add people or change things about the server"). A
 * role is either an **admin** role, whose people run the server (they add and remove people and change its settings,
 * channels and roles), or a **label** such as "Frontend" or "Backend": a name and a colour that group people in the
 * member list, with no powers. Only the owner and the CEO make admin roles and give them (canAppointAdmins); an admin
 * manages the labels. The list shows each role with how many have it, and "Create role".
 */
export function RolesSection({ server, me, onChanged }: { server: Server; me: User; onChanged: () => void }) {
  const { tr } = useFmt();
  const id = useId();
  const [editing, setEditing] = useState<Editing | null>(null);
  const count = (roleId: number) => Object.values(server.member_roles).filter((ids) => ids.includes(roleId)).length;
  const appoint = canAppointAdmins(me, server);
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  /** Moves the role at `i` one place up (-1) or down (+1). */
  const move = async (i: number, by: -1 | 1) => {
    const ids = server.roles.map((r) => r.id);
    [ids[i], ids[i + by]] = [ids[i + by], ids[i]];
    setBusy(true);
    try {
      await chatApi.orderRoles(server.id, ids);
      onChanged();
    } catch (e) {
      toast(errorText(e, tr), "danger");
    } finally {
      setBusy(false);
    }
  };

  if (editing) {
    // The role as it is now (it may have changed since it was opened).
    const role = editing.kind === "role" ? server.roles.find((r) => r.id === editing.role.id) : undefined;
    if (editing.kind === "role" && !role) return <RolesSection server={server} me={me} onChanged={onChanged} />;
    return <RoleEditor key={editing.kind === "role" ? role!.id : editing.kind} server={server} appoint={appoint} editing={editing.kind === "role" ? { kind: "role", role: role! } : editing} onBack={() => setEditing(null)} onChanged={onChanged} />;
  }

  return (
    <section aria-labelledby={`${id}-h`} className="flex flex-col gap-6">
      <SectionHead
        id={`${id}-h`}
        title={tr("الأدوار", "Roles")}
        body={tr(
          "المشرفون يديرون الخادم: يضيفون الأعضاء ويزيلونهم ويغيّرون إعداداته وقنواته وأدواره. باقي الأدوار أسماء وألوان تجمع الأعضاء، مثل «واجهات» و«خلفية»، بلا صلاحيات. اسم العضو يظهر بلون أعلى أدواره.",
          "Admins run the server: they add and remove people and change its settings, channels and roles. Other roles are names and colours that group people, such as 'Frontend' and 'Backend', with no powers. A member's name shows in the colour of their top role.",
        )}
      />
      <p className="flex items-center gap-2.5 rounded-xl border border-line bg-card-2 px-4 py-3 text-sm text-muted">
        <Crown size={16} aria-hidden="true" className="shrink-0 text-[#c99a06]" />
        {appoint
          ? tr("أنت تعيّن المشرفين: اجعل دوراً «مشرفاً»، ثم امنحه لمن تريد من صفحة الأعضاء.", "You appoint the admins: make a role an admin role, then give it to people on the Members page.")
          : tr("صاحب الخادم والمدير التنفيذي فقط يعيّنان المشرفين.", "Only the server's owner and the CEO appoint admins.")}
      </p>
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted">{tr(`الأدوار — ${server.roles.length}`, `Roles — ${server.roles.length}`)}</p>
        <Button onClick={() => setEditing({ kind: "new" })}>
          <Plus size={16} aria-hidden="true" />
          {tr("أنشئ دوراً", "Create role")}
        </Button>
      </div>
      {server.roles.length > 1 && (
        <p className="-mt-3 text-xs text-muted">
          {tr("الترتيب مهم: أعلى دور يحمله العضو يحدد لون اسمه ومكانه في قائمة الأعضاء. حرّك الأدوار بالسهمين.", "The order matters: a member's highest role gives their name's colour and their place in the member list. Move roles with the arrows.")}
        </p>
      )}
      {server.roles.length > 0 ? (
        <ul className="flex flex-col divide-y divide-line rounded-xl border border-line">
          {server.roles.map((r, i) => (
            <li key={r.id} className="flex items-center">
              {server.roles.length > 1 && (
                <span className="flex shrink-0 flex-col ps-2">
                  <button type="button" disabled={busy || i === 0} onClick={() => void move(i, -1)} aria-label={tr(`ارفع ${r.name}`, `Move ${r.name} up`)} className="rounded p-0.5 text-muted hover:bg-chip hover:text-text disabled:opacity-30">
                    <ArrowUp size={14} aria-hidden="true" />
                  </button>
                  <button type="button" disabled={busy || i === server.roles.length - 1} onClick={() => void move(i, 1)} aria-label={tr(`أنزل ${r.name}`, `Move ${r.name} down`)} className="rounded p-0.5 text-muted hover:bg-chip hover:text-text disabled:opacity-30">
                    <ArrowDown size={14} aria-hidden="true" />
                  </button>
                </span>
              )}
              <button type="button" onClick={() => setEditing({ kind: "role", role: r })} className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3 text-start transition-colors hover:bg-card-2">
                <Shield size={18} aria-hidden="true" style={{ color: roleColor(r.color) }} />
                <span dir="auto" className="min-w-0 flex-1 truncate font-medium" style={{ color: roleColor(r.color) }}>
                  {r.name}
                </span>
                {isAdminRole(r) && (
                  <span className="flex items-center gap-1 rounded-md bg-chip px-1.5 py-0.5 text-[11px] font-semibold text-muted">
                    <ShieldCheck size={12} aria-hidden="true" />
                    {tr("مشرف", "Admin")}
                  </span>
                )}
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
        <p className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-muted">{tr("لا أدوار بعد. أنشئ دوراً مثل «واجهات» أو «مشرف».", "No roles yet. Create one, such as 'Frontend' or 'Admin'.")}</p>
      )}
    </section>
  );
}

function RoleEditor({ server, appoint, editing, onBack, onChanged }: { server: Server; appoint: boolean; editing: Editing; onBack: () => void; onChanged: () => void }) {
  const { tr } = useFmt();
  const toast = useToast();
  const id = useId();
  const start: { name: string; color: RoleColor; permissions: RolePower[] } = editing.kind === "role" ? editing.role : { name: tr("دور جديد", "new role"), color: "blue", permissions: [] };
  const [name, setName] = useState(start.name);
  const [color, setColor] = useState<RoleColor>(start.color);
  const [admin, setAdmin] = useState(isAdminRole(start));
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  // An admin role is the owner's and the CEO's to change: an admin sees it but can't change or delete it.
  const locked = isAdminRole(start) && !appoint;
  const dirty = !locked && (editing.kind === "new" || name !== start.name || color !== start.color || admin !== isAdminRole(start));
  const permissions: RolePower[] = admin ? ["administrator"] : [];

  const save = async () => {
    setBusy(true);
    setError(undefined);
    try {
      if (editing.kind === "role") await chatApi.updateRole(editing.role.id, { name, color, permissions });
      else await chatApi.createRole(server.id, { name, color, permissions });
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

  const title = editing.kind === "new" ? tr("دور جديد", "New role") : tr(`تعديل الدور — ${start.name}`, `Edit role — ${start.name}`);

  return (
    <section aria-labelledby={`${id}-h`} className="flex flex-col gap-6">
      <button type="button" onClick={onBack} className="flex items-center gap-1 self-start text-sm font-medium text-muted hover:text-text">
        <ChevronLeft size={16} aria-hidden="true" className="rtl:rotate-180" />
        {tr("رجوع إلى الأدوار", "Back to roles")}
      </button>
      <SectionHead id={`${id}-h`} title={title} />
      {locked && <p className="rounded-lg bg-chip px-3 py-2 text-sm text-muted">{tr("دور مشرف: يغيّره صاحب الخادم والمدير التنفيذي فقط.", "An admin role: only the server's owner and the CEO change it.")}</p>}
      <div className="flex flex-col gap-5 border-b border-line pb-6">
        <Field label={tr("اسم الدور", "Role name")} htmlFor={`${id}-name`} error={error}>
          <Input id={`${id}-name`} dir="auto" maxLength={S.role} value={name} invalid={!!error} disabled={locked} onChange={(e) => setName(e.target.value)} />
        </Field>
        <fieldset disabled={locked}>
          <legend className="mb-3 text-sm font-medium">{tr("لون الدور", "Role colour")}</legend>
          <div className="flex flex-wrap items-start gap-6">
          <ColorWheel value={roleColor(color)} onChange={(hex) => setColor(hex as RoleColor)} disabled={locked} label={tr("عجلة الألوان", "Colour wheel")} />
          <div className="flex min-w-52 flex-1 flex-col gap-4">
          {/* How a member's name will look, on a light and on a dark background. */}
          <div className="grid grid-cols-2 overflow-hidden rounded-xl border border-line text-sm font-semibold">
            <span dir="auto" className="truncate bg-white px-3 py-2.5" style={{ color: roleColor(color) }}>{name.trim() || tr("اسم العضو", "Member name")}</span>
            <span dir="auto" className="truncate bg-[#1e1f22] px-3 py-2.5" style={{ color: roleColor(color) }}>{name.trim() || tr("اسم العضو", "Member name")}</span>
          </div>
          <HexField value={roleColor(color)} onChange={(hex) => setColor(hex as RoleColor)} disabled={locked} />
          <div>
          <p className="mb-2 text-xs text-muted">{tr("ألوان جاهزة", "Quick picks")}</p>
          <div role="radiogroup" aria-label={tr("لون الدور", "Role colour")} className="flex flex-wrap gap-2">
            {(Object.keys(ROLE_COLORS) as PresetRoleColor[]).map((c) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={color === c}
                aria-label={tr(...COLOR_NAMES[c])}
                onClick={() => setColor(c)}
                style={{ background: ROLE_COLORS[c] }}
                className={cn("size-8 rounded-lg ring-offset-2 ring-offset-card transition-shadow disabled:cursor-not-allowed", color === c ? "ring-2 ring-text" : "hover:ring-2 hover:ring-line-strong")}
              />
            ))}
          </div>
          </div>
          </div>
          </div>
        </fieldset>
      </div>
      <fieldset>
        <legend className="mb-1 text-xs font-bold tracking-wide text-muted uppercase">{tr("الصلاحيات", "Permissions")}</legend>
        <SwitchRow
          label={tr("مشرف", "Admin")}
          body={
            appoint
              ? tr(
                  "من يحمل هذا الدور يدير الخادم: يضيف الأعضاء ويطردهم ويحظرهم، ويغيّر الإعدادات والقنوات والأدوار. بدونه يبقى الدور اسماً ولوناً فقط.",
                  "People with this role run the server: they add, kick and ban people, and change the settings, channels and roles. Without it the role is only a name and a colour.",
                )
              : tr("صاحب الخادم والمدير التنفيذي فقط يجعلان الدور مشرفاً.", "Only the server's owner and the CEO make a role an admin role.")
          }
          on={admin}
          disabled={!appoint}
          onChange={setAdmin}
        />
      </fieldset>
      {editing.kind === "role" &&
        !locked &&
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
            setAdmin(isAdminRole(start));
          }}
          onSave={save}
        />
      )}
    </section>
  );
}

/** The colour as "#rrggbb", to read or type: it takes the value once it is a whole colour. */
function HexField({ value, onChange, disabled }: { value: string; onChange: (hex: string) => void; disabled?: boolean }) {
  const { tr } = useFmt();
  const id = useId();
  const [text, setText] = useState(value);
  const [seen, setSeen] = useState(value);
  // The wheel or a quick pick changed it: show the new value.
  if (value !== seen) {
    setSeen(value);
    setText(value);
  }
  return (
    <label htmlFor={id} className="flex items-center gap-2 text-sm">
      <span className="text-muted">{tr("الرمز", "Hex")}</span>
      <span aria-hidden="true" className="size-6 shrink-0 rounded-md border border-line" style={{ background: value }} />
      <Input
        id={id}
        dir="ltr"
        maxLength={7}
        spellCheck={false}
        disabled={disabled}
        value={text}
        invalid={!HEX_COLOR.test(text)}
        onChange={(e) => {
          const t = e.target.value.startsWith("#") ? e.target.value : `#${e.target.value}`;
          setText(t);
          if (HEX_COLOR.test(t)) onChange(t.toLowerCase());
        }}
        className="w-28 font-mono"
      />
    </label>
  );
}
