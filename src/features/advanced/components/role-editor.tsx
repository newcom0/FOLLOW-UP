// One role on the permissions page (TSK-1181, like Al-Nahrain's permission profiles): its name and colour, each page of
// its menu as hidden, read only, or read and write, each action it may do, and the people who have it. A line changed
// and not saved yet shows a clock; while it saves, a turning circle (BUG-2: "the pending icons must appear").
import { Clock, Copy, Eye, EyeOff, LoaderCircle, Lock, PencilLine, Trash2 } from "lucide-react";
import { useId, useState } from "react";
import { adminApi, type AdminUser } from "@/features/admin";
import { NAV, ROLES } from "@/shared/lib/access";
import { useFmt } from "@/shared/lib/i18n";
import { BASE_JOBS, ENFORCED_ACTIONS, ROLE_COLORS, type BaseJob } from "@/shared/lib/site";
import { cn } from "@/shared/lib/utils";
import { Avatar, Button, Field, Input, Pill, Select, Textarea, TONE_CLASS, errorText, usePaged, useToast } from "@/shared/ui";
import { ACTION_GROUPS, ACTIONS, baseChanges, baseDoes, basePages, LIMITS, newRole, pageAccess, roleChanges, withPageAccess, type ActionGroup, type PageAccess } from "../rules";
import type { AdvancedRules, CustomRole } from "../types";
import { Switch } from "./controls";
import { RoleBadge } from "./part-roles";

type Tr = (ar: string, en: string) => string;
const jobName = (j: BaseJob, tr: Tr) => tr(ROLES[j].ar, ROLES[j].en);

/** «Not saved yet» beside a changed line, or a turning circle while the page saves. */
export function PendingMark({ saving, className }: { saving: boolean; className?: string }) {
  const { tr } = useFmt();
  const label = saving ? tr("يُحفظ الآن…", "Saving…") : tr("لم يُحفظ بعد", "Not saved yet");
  return (
    <span role="img" aria-label={label} title={label} className={cn("inline-flex size-5 shrink-0 items-center justify-center rounded-full", saving ? "text-accent" : "bg-(--st-review) text-(--st-review-ink)", className)}>
      {saving ? <LoaderCircle size={14} aria-hidden="true" className="animate-spin motion-reduce:animate-none" /> : <Clock size={12} aria-hidden="true" />}
    </span>
  );
}

const ACCESS: { key: PageAccess; ar: string; en: string; icon: typeof Eye }[] = [
  { key: "hidden", ar: "مخفية", en: "Hidden", icon: EyeOff },
  { key: "read", ar: "قراءة فقط", en: "Read only", icon: Eye },
  { key: "write", ar: "قراءة وتعديل", en: "Read and change", icon: PencilLine },
];

export function RoleEditor({
  role,
  saved,
  isNew,
  permissions,
  errors,
  saving,
  people,
  onPeopleChanged,
  onChange,
  onDuplicate,
  onRemove,
  full,
}: {
  role: CustomRole;
  saved?: CustomRole;
  isNew: boolean;
  permissions: AdvancedRules["permissions"];
  errors: Record<string, string>;
  saving: boolean;
  people: AdminUser[] | undefined;
  onPeopleChanged: () => void;
  onChange: (r: CustomRole) => void;
  onDuplicate: () => void;
  onRemove: () => void;
  full: boolean;
}) {
  const { tr } = useFmt();
  const id = useId();
  const changed = new Set(roleChanges(saved, role));
  // A new role is marked once, on its header; a saved one beside each changed line.
  const mark = (k: string) => (changed.has(k) ? <PendingMark saving={saving} /> : null);
  const err = (f: string) => errors[`roles.${role.key}.${f}`];
  const pages = NAV.filter((n) => basePages(role.base).includes(n.key));
  const shown = pages.filter((n) => role.pages.includes(n.key));
  const allRead = shown.length > 0 && shown.every((n) => pageAccess(role, n.key) === "read");
  const groups = Object.keys(ACTION_GROUPS) as ActionGroup[];
  const changeBase = (base: BaseJob) => onChange({ ...newRole(base, { permissions }), key: role.key, name: role.name, name_en: role.name_en, description: role.description, color: role.color });

  return (
    <div className="flex flex-col gap-4">
      <section aria-labelledby={`${id}-who`} className="rounded-2xl border border-line bg-card">
        <div className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-4">
          <h2 id={`${id}-who`} className="me-auto flex min-w-0 items-center gap-2 text-base font-semibold">
            <RoleBadge role={role} className="shrink-0 whitespace-nowrap" />
            <span className="text-xs font-normal text-muted">{tr(`يبدأ مثل: ${jobName(role.base, tr)}`, `Starts like: ${jobName(role.base, tr)}`)}</span>
            {changed.size > 0 && <PendingMark saving={saving} />}
          </h2>
          <Button size="sm" variant="secondary" disabled={full} onClick={onDuplicate}>
            <Copy size={14} aria-hidden="true" />
            {tr("نسخة", "Duplicate")}
          </Button>
          <Button size="sm" variant="secondary" onClick={onRemove} className="text-danger hover:bg-danger-soft">
            <Trash2 size={14} aria-hidden="true" />
            {tr("حذف", "Delete")}
          </Button>
        </div>
        <div className="grid gap-4 px-5 py-4 sm:grid-cols-2">
          <Field label={tr("الاسم بالعربية", "Name in Arabic")} htmlFor={`${id}-name`} error={err("name")}>
            <span className="flex items-center gap-2">
              <Input id={`${id}-name`} value={role.name} maxLength={LIMITS.roleName} onChange={(e) => onChange({ ...role, name: e.target.value })} invalid={!!err("name")} placeholder={tr("مثلاً: مدقق", "e.g. مدقق")} />
              {mark("name")}
            </span>
          </Field>
          <Field label={tr("الاسم بالإنجليزية", "Name in English")} htmlFor={`${id}-name-en`} error={err("name_en")}>
            <span className="flex items-center gap-2">
              <Input id={`${id}-name-en`} dir="ltr" value={role.name_en} maxLength={LIMITS.roleName} onChange={(e) => onChange({ ...role, name_en: e.target.value })} invalid={!!err("name_en")} placeholder="e.g. Auditor" />
              {mark("name_en")}
            </span>
          </Field>
          <Field label={tr("وصف قصير (اختياري)", "Short description (optional)")} htmlFor={`${id}-desc`} error={err("description")} className="sm:col-span-2">
            <Textarea id={`${id}-desc`} value={role.description ?? ""} maxLength={LIMITS.roleDescription} onChange={(e) => onChange({ ...role, description: e.target.value })} className="min-h-14" />
          </Field>
          <Field
            label={tr("يبدأ مثل", "Starts like")}
            htmlFor={`${id}-base`}
            hint={isNew ? tr("يأخذ صفحات هذه الوظيفة وأعمالها، ثم تغيّر ما تشاء", "It takes this job's pages and actions; then change what you like") : tr("لا تتغير بعد الحفظ", "It can't change once saved")}
          >
            <Select id={`${id}-base`} value={role.base} disabled={!isNew} onChange={(e) => changeBase(e.target.value as BaseJob)}>
              {BASE_JOBS.map((j) => (
                <option key={j} value={j}>
                  {jobName(j, tr)}
                </option>
              ))}
            </Select>
          </Field>
          <fieldset className="flex flex-col gap-1.5">
            <legend className="mb-1.5 flex items-center gap-2 text-sm font-medium">
              {tr("اللون", "Colour")} {mark("color")}
            </legend>
            <div role="radiogroup" aria-label={tr("لون الدور", "The role's colour")} className="flex flex-wrap gap-2">
              {ROLE_COLORS.map((col) => (
                <button
                  key={col}
                  type="button"
                  role="radio"
                  aria-checked={role.color === col}
                  aria-label={tr(`اللون ${col}`, `Colour ${col}`)}
                  onClick={() => onChange({ ...role, color: col })}
                  className={cn("size-8 rounded-full border-2 transition-transform", TONE_CLASS[col].pill, role.color === col ? "scale-110 border-accent" : "border-transparent hover:scale-105")}
                />
              ))}
            </div>
          </fieldset>
        </div>
      </section>

      <section aria-labelledby={`${id}-pages`} className="rounded-2xl border border-line bg-card">
        <div className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-3.5">
          <div className="me-auto">
            <h2 id={`${id}-pages`} className="text-sm font-semibold">
              {tr("الصفحات: ما يراه وما يغيّره", "Pages: what it sees and what it changes")}
            </h2>
            <p className="text-xs text-muted">
              {role.base === "viewer"
                ? tr("هذه الوظيفة للاطلاع: تقرأ الصفحات، وتكتب في المحادثات فقط.", "This job is view only: it reads the pages, and writes only in the chats.")
                : tr("«قراءة فقط»: تفتح الصفحة ولا يُحفظ فيها أي تغيير.", "«Read only»: the page opens, and no change on it is saved.")}
            </p>
          </div>
          {role.base !== "viewer" && (
            <Switch
              checked={allRead}
              disabled={!shown.length}
              label={tr("كل صفحاته للقراءة فقط", "All its pages read only")}
              text={tr("الكل للقراءة فقط", "All read only")}
              onChange={(on) => onChange(shown.reduce((r, n) => withPageAccess(r, n.key, on ? "read" : "write"), role))}
            />
          )}
        </div>
        <ul className="divide-y divide-line">
          {pages.map((n) => {
            const changes = baseChanges(role.base, n.key);
            const access = pageAccess(role, n.key);
            // A page its job only reads anyway shows as read only, with no third choice.
            const now = access === "write" && !changes ? "read" : access;
            return (
              <li key={n.key} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-5 py-2.5">
                <span className="flex min-w-36 flex-1 items-center gap-2 text-sm">
                  {tr(n.ar, n.en)}
                  {mark(`page:${n.key}`)}
                </span>
                <div role="radiogroup" aria-label={tr(`صفحة ${n.ar}`, `The ${n.en} page`)} className="inline-flex rounded-full border border-line bg-card-2 p-0.5">
                  {ACCESS.filter((a) => changes || a.key !== "write").map((a) => (
                    <button
                      key={a.key}
                      type="button"
                      role="radio"
                      aria-checked={now === a.key}
                      onClick={() => onChange(withPageAccess(role, n.key, a.key === "read" && !changes ? "write" : a.key))}
                      className={cn(
                        "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors",
                        now === a.key ? (a.key === "hidden" ? "bg-line-strong/50 text-text" : a.key === "read" ? "bg-(--st-testing) text-(--st-testing-ink)" : "bg-accent text-card") : "text-muted hover:text-text",
                      )}
                    >
                      <a.icon size={13} aria-hidden="true" />
                      {tr(a.ar, a.en)}
                    </button>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
        {err("pages") || err("read_pages") ? <p className="px-5 pb-3 text-xs font-medium text-danger">{err("pages") || err("read_pages")}</p> : null}
      </section>

      <section aria-labelledby={`${id}-acts`} className="rounded-2xl border border-line bg-card">
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-5 py-3.5">
          <h2 id={`${id}-acts`} className="me-auto text-sm font-semibold">
            {tr("الأعمال: ما يحق له", "Actions: what it may do")}
          </h2>
          <span className="text-xs text-muted">{tr("«يسري الآن» = يرفضه الخادم فوراً حين تطفئه", "«Now» = the server refuses it as soon as you turn it off")}</span>
        </div>
        <div className="grid gap-x-6 gap-y-4 px-5 py-4 md:grid-cols-2">
          {groups.map((g) => (
            <div key={g} className="flex flex-col gap-1">
              <p className="text-xs font-medium text-faint">{tr(ACTION_GROUPS[g].ar, ACTION_GROUPS[g].en)}</p>
              {ACTIONS.filter((a) => a.group === g).map((a) => {
                const able = baseDoes(role.base, a.key);
                const on = able && role.actions.includes(a.key);
                return (
                  <div key={a.key} className={cn("flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm", !able && "text-faint")} title={able ? undefined : tr("وظيفته الأساسية لا تقوم بهذا", "Its base job doesn't do this")}>
                    <span className="min-w-0 flex-1">{tr(a.ar, a.en)}</span>
                    {mark(`action:${a.key}`)}
                    {able && ENFORCED_ACTIONS.includes(a.key) && <Pill tone="done">{tr("يسري الآن", "Now")}</Pill>}
                    {able ? (
                      <Switch checked={on} label={tr(a.ar, a.en)} onChange={(v) => onChange({ ...role, actions: v ? [...role.actions, a.key] : role.actions.filter((x) => x !== a.key) })} />
                    ) : (
                      <Lock size={13} aria-hidden="true" />
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
        {err("actions") && <p className="px-5 pb-3 text-xs font-medium text-danger">{err("actions")}</p>}
      </section>

      <PeopleOfRole role={role} isNew={isNew} people={people} onChanged={onPeopleChanged} />
    </div>
  );
}

/**
 * The people of the role's job, with a switch each: in this role or not. Each switch saves at once, with its own
 * turning circle while it does (BUG-2), and a role not saved yet can't take people.
 */
function PeopleOfRole({ role, isNew, people, onChanged }: { role: CustomRole; isNew: boolean; people: AdminUser[] | undefined; onChanged: () => void }) {
  const { tr, lang } = useFmt();
  const toast = useToast();
  const id = useId();
  const [busy, setBusy] = useState<number[]>([]);
  const list = (people ?? []).filter((u) => u.active && !u.deleted_at && u.role === role.base).sort((a, b) => Number(b.custom_role === role.key) - Number(a.custom_role === role.key));
  const inIt = list.filter((u) => u.custom_role === role.key).length;
  const { items, pager, top } = usePaged(list, { param: null, label: tr("صفحات الأشخاص", "Pages of people") });

  async function move(u: AdminUser, on: boolean) {
    setBusy((b) => [...b, u.id]);
    try {
      await adminApi.updateUser(u.id, { custom_role: on ? role.key : null });
      toast(on ? tr(`صار ${u.name} في «${role.name}».`, `${u.name_en || u.name} is now in "${role.name_en || role.name}".`) : tr(`خرج ${u.name} من «${role.name}».`, `${u.name_en || u.name} left "${role.name_en || role.name}".`));
      onChanged();
    } catch (e) {
      toast(errorText(e, tr), "danger");
    } finally {
      setBusy((b) => b.filter((x) => x !== u.id));
    }
  }

  return (
    <section aria-labelledby={`${id}-ppl`} className="rounded-2xl border border-line bg-card">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-5 py-3.5">
        <h2 id={`${id}-ppl`} className="me-auto text-sm font-semibold">
          {tr("من في هذا الدور", "Who has this role")}
        </h2>
        <span className="num text-xs text-muted">{people ? tr(`${inIt} من ${list.length} ${ROLES[role.base].ar}`, `${inIt} of ${list.length}`) : "…"}</span>
      </div>
      {isNew ? (
        <p className="px-5 py-4 text-[13px] text-muted">{tr("احفظ الدور أولاً، ثم أضف إليه الأشخاص من هنا.", "Save the role first, then add people to it here.")}</p>
      ) : !people ? (
        <p className="flex items-center gap-2 px-5 py-4 text-[13px] text-muted">
          <LoaderCircle size={14} aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
          {tr("يحمّل الأشخاص…", "Loading the people…")}
        </p>
      ) : list.length ? (
        <>
          <ul ref={top} className="divide-y divide-line">
            {items.map((u) => {
              const on = u.custom_role === role.key;
              const wait = busy.includes(u.id);
              return (
                <li key={u.id} className="flex items-center gap-3 px-5 py-2.5">
                  <Avatar user={u} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span dir="auto" className="block truncate text-sm font-medium">
                      {lang === "en" && u.name_en ? u.name_en : u.name}
                    </span>
                    {u.custom_role && !on && <span className="text-xs text-muted">{tr("في دور آخر الآن", "In another role now")}</span>}
                  </span>
                  {wait && <PendingMark saving />}
                  <Switch checked={on} disabled={wait} label={tr(`${u.name} في هذا الدور`, `${u.name_en || u.name} has this role`)} onChange={(v) => move(u, v)} />
                </li>
              );
            })}
          </ul>
          <div className="px-5 pb-3">{pager}</div>
        </>
      ) : (
        <p className="px-5 py-4 text-[13px] text-muted">{tr(`لا حساب نشطاً بوظيفة «${ROLES[role.base].ar}».`, `No active account has the job "${ROLES[role.base].en}".`)}</p>
      )}
    </section>
  );
}
