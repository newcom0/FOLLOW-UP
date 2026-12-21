// The permissions page (/permissions, TSK-1181, 21 December 2026): the CEO, the system admin and the monitor make and
// change the roles without touching the database, like Al-Nahrain's permission profiles. The roles on one side, the
// chosen role on the other (?role= in the address), ONE draft for all roles with a bar at the bottom to save or undo
// it. Lines changed and not saved show a clock; while saving, a turning circle (BUG-2).
import { Lock, Plus, Save, ShieldCheck, Users } from "lucide-react";
import { Suspense, useState } from "react";
import { createPortal } from "react-dom";
import { adminApi } from "@/features/admin";
import { ROLES } from "@/shared/lib/access";
import { useFmt } from "@/shared/lib/i18n";
import { usePageTitle } from "@/shared/lib/page-title";
import { useQueryParam } from "@/shared/lib/query-param";
import { useUser } from "@/shared/lib/session";
import { BASE_JOBS } from "@/shared/lib/site";
import { useLoad } from "@/shared/lib/use-load";
import { cn } from "@/shared/lib/utils";
import { Button, Dialog, Empty, ErrorBox, errorText, LoadingBlock, Skeleton, useToast } from "@/shared/ui";
import { advancedApi } from "../api";
import { RoleBadge } from "../components/part-roles";
import { PendingMark, RoleEditor } from "../components/role-editor";
import { canEditRoles, checkRoles, duplicateRole, LIMITS, newRole, peopleWithRole, rolesDiff } from "../rules";
import type { CustomRole } from "../types";

export function PermissionsPage() {
  const { tr } = useFmt();
  usePageTitle(tr("الصلاحيات", "Permissions"));
  const me = useUser();
  if (!canEditRoles(me)) return <Empty title={tr("الصلاحيات للمدير التنفيذي ومسؤول النظام ومسؤول المتابعة", "Permissions are for the CEO, the system admin and the monitor")} />;
  // The chosen role comes from the address (?role=), which Next.js reads inside <Suspense>.
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Permissions />
    </Suspense>
  );
}

function PageSkeleton() {
  return (
    <LoadingBlock className="mx-auto grid w-full max-w-7xl gap-5 lg:grid-cols-[300px_minmax(0,1fr)]">
      <Skeleton className="h-96 rounded-2xl" />
      <Skeleton className="h-[32rem] rounded-2xl" />
    </LoadingBlock>
  );
}

function Permissions() {
  const { tr, num } = useFmt();
  const toast = useToast();
  const load = useLoad(() => advancedApi.roles());
  const users = useLoad(() => adminApi.users());
  const [draft, setDraft] = useState<CustomRole[] | null>(null);
  const [chosen, choose] = useQueryParam<string>("role", "");
  const [saving, setSaving] = useState(false);
  const [serverErr, setServerErr] = useState<Record<string, string>>({});
  const [removing, setRemoving] = useState<CustomRole | null>(null);

  if (!load.data) {
    return load.state.status === "error" ? <ErrorBox error={load.state.error} onRetry={load.reload} /> : <PageSkeleton />;
  }
  const data = load.data;
  const saved = data.roles;
  const roles = draft ?? saved;
  const diff = rolesDiff(saved, roles);
  const dirty = draft !== null && diff.count > 0;
  const problems = checkRoles(roles);
  const errors = { ...Object.fromEntries(Object.entries(problems).map(([k, p]) => [k, tr(p.ar, p.en)])), ...serverErr };
  const hasErrors = Object.keys(problems).length > 0;
  const role = roles.find((r) => r.key === chosen) ?? roles[0];
  const full = roles.length >= LIMITS.roles;
  const peopleOf = (key: string) => peopleWithRole(users.data ?? [], key);

  const put = (next: CustomRole[]) => {
    setDraft(next);
    setServerErr({});
  };
  const change = (r: CustomRole) => put(roles.map((x) => (x.key === r.key ? r : x)));
  const add = (r: CustomRole) => {
    put([...roles, r]);
    choose(r.key);
  };

  async function save() {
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
  }

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-5 pb-28">
      <header className="flex flex-wrap items-end gap-3">
        <div className="me-auto flex flex-col gap-1">
          <h1 className="flex items-center gap-2 text-2xl font-semibold">
            <ShieldCheck size={22} aria-hidden="true" className="text-accent" />
            {tr("الصلاحيات", "Permissions")}
          </h1>
          <p className="text-sm text-muted">{tr("لكل دور: الصفحات التي يراها، وما يقرؤه فقط وما يغيّره، والأعمال التي يحق له القيام بها. دون الحاجة إلى مبرمج.", "For each role: the pages it sees, what it only reads and what it changes, and the actions it may do. No developer needed.")}</p>
          {data.updated_by && (
            <p className="text-xs text-faint">
              {tr(`آخر حفظ: ${data.updated_by.name}`, `Last saved by ${data.updated_by.name}`)}
              {data.updated_at && <span className="num"> · {new Date(data.updated_at).toLocaleString(tr("ar-IQ", "en-GB"), { dateStyle: "medium", timeStyle: "short" })}</span>}
            </p>
          )}
        </div>
        <Button pill disabled={full} onClick={() => add(newRole("employee", data))}>
          <Plus size={16} aria-hidden="true" />
          {tr("دور جديد", "New role")}
        </Button>
      </header>

      <div className="grid gap-5 lg:grid-cols-[300px_minmax(0,1fr)]">
        <aside className="flex flex-col gap-3 lg:sticky lg:top-24 lg:self-start">
          <nav aria-label={tr("الأدوار", "The roles")} className="rounded-2xl border border-line bg-card p-2">
            <p className="px-2 pt-1 pb-2 text-xs font-medium text-muted">{tr(`الأدوار: ${num(roles.length)} من ${LIMITS.roles}`, `Roles: ${num(roles.length)} of ${LIMITS.roles}`)}</p>
            {roles.length ? (
              <ul className="flex flex-col gap-1">
                {roles.map((r) => {
                  const on = r.key === role?.key;
                  const pending = diff.changed.includes(r.key);
                  const bad = Object.keys(problems).some((k) => k.startsWith(`roles.${r.key}.`));
                  return (
                    <li key={r.key}>
                      <button
                        type="button"
                        aria-current={on ? "true" : undefined}
                        onClick={() => choose(r.key)}
                        className={cn("flex w-full flex-col items-start gap-1 rounded-xl border px-3 py-2.5 text-start transition-colors", on ? "border-accent bg-accent-soft/50" : "border-transparent hover:bg-card-2", bad && "border-danger")}
                      >
                        <span className="flex w-full items-center gap-2">
                          <RoleBadge role={r} className="max-w-full whitespace-nowrap" />
                          <span className="ms-auto flex items-center gap-1">{pending && <PendingMark saving={saving} />}</span>
                        </span>
                        <span className="flex gap-3 text-xs text-muted">
                          <span>{tr(`مثل ${ROLES[r.base].ar}`, `like ${ROLES[r.base].en}`)}</span>
                          <span className="inline-flex items-center gap-1">
                            <Users size={11} aria-hidden="true" />
                            {users.data ? num(peopleOf(r.key).length) : "…"}
                          </span>
                          {(r.read_pages?.length ?? 0) > 0 && <span>{tr(`قراءة فقط: ${num(r.read_pages!.length)}`, `Read only: ${num(r.read_pages!.length)}`)}</span>}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="px-2 pb-2 text-[13px] text-muted">{tr("لا أدوار بعد. أنشئ أول دور.", "No roles yet. Make the first one.")}</p>
            )}
            {diff.removed.length > 0 && (
              <p className="mt-2 flex items-center gap-2 rounded-lg bg-(--st-review) px-3 py-2 text-xs text-(--st-review-ink)">
                <PendingMark saving={saving} className="bg-transparent" />
                {tr(`يُحذف عند الحفظ: ${num(diff.removed.length)}`, `Deleted when you save: ${num(diff.removed.length)}`)}
              </p>
            )}
          </nav>
          <div className="rounded-2xl border border-line bg-card px-4 py-3">
            <p className="mb-2 text-xs font-medium text-muted">{tr("الوظائف الأساسية (ثابتة، يبدأ منها كل دور)", "The base jobs (fixed; every role starts from one)")}</p>
            <ul className="flex flex-wrap gap-1.5">
              {(["ceo", ...BASE_JOBS, "admin"] as const).map((j) => (
                <li key={j} className="inline-flex h-7 items-center gap-1 rounded-full border border-line bg-card-2 px-2.5 text-xs text-muted">
                  <Lock size={10} aria-hidden="true" />
                  {tr(ROLES[j].ar, ROLES[j].en)}
                </li>
              ))}
            </ul>
          </div>
        </aside>

        <div className="min-w-0">
          {role ? (
            <RoleEditor
              key={role.key}
              role={role}
              saved={saved.find((s) => s.key === role.key)}
              isNew={!saved.some((s) => s.key === role.key)}
              permissions={data.permissions}
              errors={errors}
              saving={saving}
              people={users.data}
              onPeopleChanged={users.reload}
              onChange={change}
              full={full}
              onDuplicate={() => add(duplicateRole(role, roles))}
              onRemove={() => setRemoving(role)}
            />
          ) : (
            <Empty title={tr("اختر دوراً أو أنشئ دوراً جديداً", "Choose a role or make a new one")} />
          )}
        </div>
      </div>

      {removing && (
        <Dialog
          open
          onClose={() => setRemoving(null)}
          title={tr(`حذف الدور «${removing.name}»`, `Delete the role "${removing.name_en || removing.name}"`)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setRemoving(null)}>
                {tr("إلغاء", "Cancel")}
              </Button>
              <Button
                disabled={peopleOf(removing.key).length > 0}
                className="bg-danger text-card hover:bg-danger/90"
                onClick={() => {
                  put(roles.filter((x) => x.key !== removing.key));
                  choose("");
                  setRemoving(null);
                }}
              >
                {tr("احذف الدور", "Delete the role")}
              </Button>
            </>
          }
        >
          <p className="text-sm">
            {peopleOf(removing.key).length
              ? tr(`لا يُحذف: لهذا الدور ${num(peopleOf(removing.key).length)} من الحسابات النشطة. أطفئ مفاتيحهم في «من في هذا الدور» أولاً.`, `It can't go yet: ${num(peopleOf(removing.key).length)} active accounts have it. Turn their switches off in "Who has this role" first.`)
              : tr("لا حساب نشطاً له هذا الدور. يُحذف عند الحفظ، ويُكتب في السجل.", "No active account has this role. It goes when you save, and the history keeps it.")}
          </p>
        </Dialog>
      )}

      {/* The bar goes straight into <body>: the frame's settle-in effect would otherwise hold it inside the page. */}
      {dirty &&
        typeof document !== "undefined" &&
        createPortal(
          <div role="region" aria-label={tr("حفظ الصلاحيات", "Save the permissions")} className="fixed inset-x-0 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-40 border-t border-line bg-card/95 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-[0_-6px_24px_rgb(0_0_0/0.08)] backdrop-blur md:bottom-0 md:left-[5.25rem]">
            <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-3 gap-y-2">
              <p className="me-auto flex min-w-0 items-center gap-2 text-sm font-semibold">
                <PendingMark saving={saving} />
                {hasErrors ? tr("صحّح الحقول المعلَّمة بالأحمر قبل الحفظ", "Fix the fields marked in red before saving") : saving ? tr("تُحفظ الصلاحيات…", "Saving the permissions…") : tr("تغييرات لم تُحفظ بعد", "Changes not saved yet")}
                <span className="num font-normal text-muted">({num(diff.count)})</span>
              </p>
              <Button variant="secondary" disabled={saving} onClick={() => put(saved)}>
                {tr("تراجع", "Undo")}
              </Button>
              <Button onClick={save} disabled={saving || hasErrors}>
                <Save size={16} aria-hidden="true" />
                {saving ? tr("يحفظ…", "Saving…") : tr("حفظ", "Save")}
              </Button>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
