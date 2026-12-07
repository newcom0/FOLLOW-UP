import { Plus, Trash2, UserPlus, Users, X } from "lucide-react";
import { useState } from "react";
import { authApi } from "@/features/auth";
import { ApiError } from "@/shared/api";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { useLoad } from "@/shared/lib/use-load";
import { cn, today } from "@/shared/lib/utils";
import { Button, Dialog, errorText, Field, Input, PeoplePicker, Skeleton, Textarea, useToast } from "@/shared/ui";
import { trialsApi } from "../api";
import { pickableForTrial, TRIAL_LIMITS as L } from "../rules";
import type { TrialMember, TrialTeam } from "../types";

/** A new person typed in (not an account): their name and what they do. */
type NewPerson = { name: string; specialty: string };

/** The employees she may put on the team (from the accounts), or a skeleton while they load. */
function useEmployees(taken: number[]) {
  const me = useUser();
  const load = useLoad(() => authApi.users());
  return load.data ? pickableForTrial(load.data, me, taken) : undefined;
}

/**
 * New people typed in, a row each (name, what they do), with "+ another person". Empty rows are left out on saving.
 */
function NewPeople({ value, onChange }: { value: NewPerson[]; onChange: (v: NewPerson[]) => void }) {
  const { tr } = useFmt();
  const set = (i: number, p: Partial<NewPerson>) => onChange(value.map((x, j) => (j === i ? { ...x, ...p } : x)));
  return (
    <div className="flex flex-col gap-2">
      {value.map((p, i) => (
        <div key={i} className="flex items-center gap-2">
          <Input aria-label={tr(`اسم الشخص الجديد ${i + 1}`, `New person ${i + 1}'s name`)} placeholder={tr("الاسم", "Name")} maxLength={L.member} value={p.name} onChange={(e) => set(i, { name: e.target.value })} className="h-10" />
          <Input aria-label={tr(`عمل الشخص الجديد ${i + 1}`, `What new person ${i + 1} does`)} placeholder={tr("التخصص أو العمل", "What they do")} maxLength={L.specialty} value={p.specialty} onChange={(e) => set(i, { specialty: e.target.value })} className="h-10" />
          <button type="button" onClick={() => onChange(value.filter((_, j) => j !== i))} aria-label={tr("أزل هذا الشخص", "Remove this person")} className="inline-flex size-9 shrink-0 items-center justify-center rounded-full text-muted hover:bg-chip hover:text-danger">
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      ))}
      <button type="button" onClick={() => onChange([...value, { name: "", specialty: "" }])} className="inline-flex items-center gap-1.5 self-start rounded-lg px-2 py-1.5 text-[13px] font-medium text-accent-ink hover:bg-chip">
        <Plus size={15} aria-hidden="true" />
        {value.length ? tr("شخص جديد آخر", "Another new person") : tr("أضف شخصاً جديداً", "Add a new person")}
      </button>
    </div>
  );
}

/** "From our employees" or "A new person": two tabs over the two ways to add someone. */
function WhoTabs({ value, onChange }: { value: "employees" | "new"; onChange: (v: "employees" | "new") => void }) {
  const { tr } = useFmt();
  const tabs = [
    { key: "employees" as const, label: tr("من الموظفين", "From our employees"), Icon: Users },
    { key: "new" as const, label: tr("شخص جديد", "A new person"), Icon: UserPlus },
  ];
  return (
    <div role="tablist" aria-label={tr("من تضيف؟", "Who do you add?")} className="grid grid-cols-2 gap-1 rounded-xl bg-chip p-1">
      {tabs.map((t) => (
        <button
          key={t.key}
          type="button"
          role="tab"
          aria-selected={value === t.key}
          onClick={() => onChange(t.key)}
          className={cn("inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm", value === t.key ? "bg-card font-semibold shadow-card" : "text-muted hover:text-text")}
        >
          <t.Icon size={16} aria-hidden="true" />
          {t.label}
        </button>
      ))}
    </div>
  );
}

/**
 * Adds the chosen employees and the new people to a team, one by one; says who couldn't be added. An employee goes with
 * their account (user_id) and also their name, job and email, so a server that doesn't know user_id yet still adds them.
 */
async function addPeople(teamId: number, employees: User[], people: NewPerson[]) {
  const failed: string[] = [];
  for (const u of employees)
    await trialsApi.addMember(teamId, { user_id: u.id, name: u.name, specialty: u.title || "-", ...(u.email ? { email: u.email } : {}), ...(u.phone ? { phone: u.phone } : {}) }).catch(() => failed.push(u.name));
  for (const p of people.filter((x) => x.name.trim() || x.specialty.trim())) await trialsApi.addMember(teamId, p).catch(() => failed.push(p.name));
  return failed;
}

/** Runs a save: the field errors under their fields, anything else at the bottom. */
function useSave(onDone: () => void) {
  const { tr } = useFmt();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const run = async (job: () => Promise<unknown>) => {
    setBusy(true);
    setErrors({});
    try {
      await job();
      onDone();
    } catch (e) {
      setErrors(e instanceof ApiError && e.errors ? e.errors : { form: errorText(e, tr) });
    } finally {
      setBusy(false);
    }
  };
  return { errors, busy, run };
}

function FormError({ text }: { text?: string }) {
  if (!text) return null;
  return (
    <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
      {text}
    </p>
  );
}

/**
 * A new trial team, or changing one: its name, what it is for, and the day it started. A new one also takes its people
 * at once (the client, 3 December 2026): employees already on the platform, and/or new people typed in.
 */
export function TrialTeamDialog({ team, onClose, onSaved }: { team?: TrialTeam; onClose: () => void; onSaved: (team: TrialTeam) => void }) {
  const { tr, num } = useFmt();
  const toast = useToast();
  const [v, setV] = useState({ name: team?.name ?? "", goal: team?.goal ?? "", started_on: team?.started_on ?? today() });
  const [chosen, setChosen] = useState<number[]>([]);
  const [people, setPeople] = useState<NewPerson[]>([]);
  const [who, setWho] = useState<"employees" | "new">("employees");
  const employees = useEmployees([]);
  const { errors, busy, run } = useSave(onClose);
  const save = () =>
    run(async () => {
      if (team) {
        const saved = await trialsApi.updateTeam(team.id, v);
        toast(tr("حُفظ الفريق التجريبي.", "Trial team saved."));
        return onSaved(saved);
      }
      const saved = await trialsApi.createTeam(v);
      const failed = await addPeople(saved.id, (employees ?? []).filter((u) => chosen.includes(u.id)), people);
      const added = chosen.length + people.filter((p) => p.name.trim() || p.specialty.trim()).length - failed.length;
      toast(
        failed.length
          ? tr(`أُنشئ الفريق، ولم يُضف ${num(failed.length)} من الأعضاء: أكمل بياناتهم من «عضو جديد».`, `Team made; ${failed.length} couldn't be added: complete them from "New member".`)
          : added
            ? tr(`أُنشئ الفريق التجريبي مع ${num(added)} من الأعضاء.`, `Trial team made with ${added} people.`)
            : tr("أُنشئ الفريق التجريبي. أضف أعضاءه الآن.", "Trial team made. Add its people now."),
        failed.length ? "info" : "success",
      );
      onSaved(saved);
    });
  return (
    <Dialog
      open
      onClose={onClose}
      title={team ? tr("تعديل الفريق التجريبي", "Edit the trial team") : tr("فريق تجريبي جديد", "New trial team")}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {tr("إلغاء", "Cancel")}
          </Button>
          <Button onClick={save} disabled={busy}>
            {team ? tr("احفظ", "Save") : tr("أنشئ الفريق", "Make the team")}
          </Button>
        </>
      }
    >
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <Field label={tr("اسم الفريق", "Team name")} htmlFor="tr-name" error={errors.name}>
          <Input id="tr-name" maxLength={L.name} value={v.name} invalid={!!errors.name} onChange={(e) => setV({ ...v, name: e.target.value })} placeholder={tr("مثلاً: فريق تطبيق الجوال", "For example: the mobile app team")} />
        </Field>
        <Field label={tr("الهدف من التجربة (اختياري)", "What the trial is for (optional)")} htmlFor="tr-goal" error={errors.goal}>
          <Textarea id="tr-goal" rows={3} maxLength={L.goal} value={v.goal} onChange={(e) => setV({ ...v, goal: e.target.value })} />
        </Field>
        <Field label={tr("يوم بدء التجربة", "First day of the trial")} htmlFor="tr-start" error={errors.started_on}>
          <Input id="tr-start" type="date" dir="ltr" max={today()} value={v.started_on} invalid={!!errors.started_on} onChange={(e) => setV({ ...v, started_on: e.target.value })} />
        </Field>
        {!team && (
          <section aria-labelledby="tr-people" className="flex flex-col gap-3 rounded-xl border border-line p-3">
            <h3 id="tr-people" className="flex items-center justify-between text-sm font-semibold">
              {tr("أعضاء الفريق", "The team's people")}
              <span className="text-xs font-normal text-muted">{tr("اختياري، ويمكن إضافتهم لاحقاً", "Optional; you can add them later")}</span>
            </h3>
            <WhoTabs value={who} onChange={setWho} />
            {who === "employees" ? (
              employees ? (
                <PeoplePicker people={employees} value={chosen} onChange={setChosen} legend={{ ar: "موظفون من المنصة", en: "Employees on the platform" }} />
              ) : (
                <Skeleton className="h-40" />
              )
            ) : (
              <NewPeople value={people} onChange={setPeople} />
            )}
            {(chosen.length > 0 || people.length > 0) && (
              <p className="text-xs text-muted">
                {tr(`سيُضاف: ${num(chosen.length)} من الموظفين، و${num(people.filter((p) => p.name.trim()).length)} من الأشخاص الجدد.`, `To add: ${chosen.length} employees and ${people.filter((p) => p.name.trim()).length} new people.`)}
              </p>
            )}
          </section>
        )}
        <FormError text={errors.form} />
      </form>
    </Dialog>
  );
}

/**
 * Adding people to a trial team: employees already on the platform (several at once), or a new person typed in (not an
 * account: nothing is sent to them). Or changing one person's details.
 */
export function TrialMemberDialog({ teamId, member, taken = [], onClose, onSaved }: { teamId: number; member?: TrialMember; taken?: number[]; onClose: () => void; onSaved: () => void }) {
  const { tr, num } = useFmt();
  const toast = useToast();
  const [v, setV] = useState({ name: member?.name ?? "", specialty: member?.specialty ?? "", phone: member?.phone ?? "", email: member?.email ?? "", joined_on: member?.joined_on ?? today() });
  const [who, setWho] = useState<"employees" | "new">(member ? "new" : "employees");
  const [chosen, setChosen] = useState<number[]>([]);
  const employees = useEmployees(taken);
  const { errors, busy, run } = useSave(onClose);
  const save = () =>
    run(async () => {
      if (!member && who === "employees") {
        if (!chosen.length) throw new ApiError(422, tr("اختر موظفاً واحداً على الأقل.", "Choose at least one employee."), { user_id: tr("اختر موظفاً واحداً على الأقل.", "Choose at least one employee.") }, "VALIDATION");
        const failed = await addPeople(teamId, (employees ?? []).filter((u) => chosen.includes(u.id)), []);
        toast(tr(`أُضيف ${num(chosen.length - failed.length)} من الموظفين إلى الفريق.`, `${chosen.length - failed.length} employees added to the team.`));
        return onSaved();
      }
      if (member) await trialsApi.updateMember(member.id, v);
      else await trialsApi.addMember(teamId, v);
      toast(member ? tr("حُفظت البيانات.", "Saved.") : tr(`أُضيف ${v.name.trim()} إلى الفريق.`, `${v.name.trim()} was added to the team.`));
      onSaved();
    });
  return (
    <Dialog
      open
      onClose={onClose}
      title={member ? tr(`بيانات ${member.name}`, `${member.name}'s details`) : tr("عضو جديد", "New member")}
      className="max-w-xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {tr("إلغاء", "Cancel")}
          </Button>
          <Button onClick={save} disabled={busy}>
            {member ? tr("احفظ", "Save") : who === "employees" ? tr(`أضف ${chosen.length ? num(chosen.length) : ""} إلى الفريق`.replace("  ", " "), `Add ${chosen.length || ""} to the team`.replace("  ", " ")) : tr("أضف العضو", "Add the member")}
          </Button>
        </>
      }
    >
      {!member && (
        <div className="mb-4">
          <WhoTabs value={who} onChange={setWho} />
        </div>
      )}
      {!member && who === "employees" ? (
        <div className="flex flex-col gap-2">
          {employees ? (
            employees.length ? (
              <PeoplePicker people={employees} value={chosen} onChange={setChosen} error={errors.user_id} legend={{ ar: "موظفون من المنصة", en: "Employees on the platform" }} />
            ) : (
              <p className="rounded-lg bg-chip px-3 py-4 text-center text-sm text-muted">{tr("كل الموظفين في هذا الفريق من قبل.", "Every employee is already on this team.")}</p>
            )
          ) : (
            <Skeleton className="h-48" />
          )}
          {errors.user_id && (
            <p role="alert" className="text-sm text-danger">
              {errors.user_id}
            </p>
          )}
          <p className="text-xs text-muted">{tr("يُنسخ الاسم والوظيفة والبريد من حسابه. لا يُرسل إليه شيء، ولا يرى الفريق التجريبي.", "Their name, job and email are copied from the account. Nothing is sent to them, and they don't see the trial team.")}</p>
        </div>
      ) : (
      <form
        noValidate
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <Field label={tr("الاسم", "Name")} htmlFor="tm-name" error={errors.name}>
          <Input id="tm-name" maxLength={L.member} value={v.name} invalid={!!errors.name} onChange={(e) => setV({ ...v, name: e.target.value })} />
        </Field>
        <Field label={tr("التخصص أو العمل", "What they do")} htmlFor="tm-spec" error={errors.specialty}>
          <Input id="tm-spec" maxLength={L.specialty} value={v.specialty} invalid={!!errors.specialty} onChange={(e) => setV({ ...v, specialty: e.target.value })} placeholder={tr("مثلاً: مطوّر واجهات", "For example: front-end developer")} />
        </Field>
        <Field label={tr("الهاتف (اختياري)", "Phone (optional)")} htmlFor="tm-phone" error={errors.phone}>
          <Input id="tm-phone" type="tel" dir="ltr" value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value })} />
        </Field>
        <Field label={tr("البريد (اختياري)", "Email (optional)")} htmlFor="tm-email" error={errors.email}>
          <Input id="tm-email" type="email" dir="ltr" value={v.email} invalid={!!errors.email} onChange={(e) => setV({ ...v, email: e.target.value })} />
        </Field>
        <Field label={tr("انضم في", "Joined on")} htmlFor="tm-joined" error={errors.joined_on}>
          <Input id="tm-joined" type="date" dir="ltr" max={today()} value={v.joined_on} invalid={!!errors.joined_on} onChange={(e) => setV({ ...v, joined_on: e.target.value })} />
        </Field>
        <div className="sm:col-span-2">
          <FormError text={errors.form} />
        </div>
      </form>
      )}
    </Dialog>
  );
}

/**
 * Deleting a trial team for good (the client, 7 December 2026: "the monitor can delete trial teams"): it asks first and
 * says what goes with it (its people, their ratings and notes, its tasks) and what stays (a report already sent to the
 * CEO). To keep a team's history, "End the trial" is the other way, and the window says so.
 */
export function DeleteTrialTeamDialog({ team, people, entries, tasks, onClose, onDeleted }: { team: TrialTeam; people: number; entries: number; tasks: number; onClose: () => void; onDeleted: () => void }) {
  const { tr, num } = useFmt();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const remove = async () => {
    setBusy(true);
    setError("");
    try {
      await trialsApi.removeTeam(team.id);
      toast(tr(`حُذف الفريق التجريبي «${team.name}».`, `The trial team "${team.name}" was deleted.`));
      onDeleted();
    } catch (e) {
      setError(errorText(e, tr));
      setBusy(false);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={tr(`حذف «${team.name}»؟`, `Delete "${team.name}"?`)}
      className="max-w-md"
      footer={
        <>
          <Button variant="secondary" disabled={busy} onClick={onClose}>
            {tr("إلغاء", "Cancel")}
          </Button>
          <Button disabled={busy} className="bg-danger text-card hover:bg-danger hover:opacity-90" onClick={() => void remove()}>
            <Trash2 size={15} aria-hidden="true" />
            {tr("احذف الفريق نهائياً", "Delete for good")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3 text-sm">
        <p>{tr("يُحذف الفريق ومعه كل ما فيه، ولا يمكن استرجاعه:", "The team goes with everything in it, and it can't be brought back:")}</p>
        <ul className="grid grid-cols-3 gap-2 text-center">
          {[
            [people, tr("عضو", "people")],
            [entries, tr("تقييم وملاحظة", "ratings and notes")],
            [tasks, tr("مهمة", "tasks")],
          ].map(([n, label]) => (
            <li key={String(label)} className="flex flex-col rounded-xl border border-line px-2 py-2.5">
              <span className="text-lg font-semibold">{num(Number(n))}</span>
              <span className="text-xs text-muted">{label}</span>
            </li>
          ))}
        </ul>
        <p className="text-muted">
          {tr(
            "التقارير المرسلة إلى المدير التنفيذي تبقى في بريده. للاحتفاظ بسجل الفريق دون أن يبقى جارياً، استعمل «أنهِ التجربة» بدل الحذف.",
            "Reports you sent to the CEO stay in their inbox. To keep the team's history without it running, use \"End the trial\" instead.",
          )}
        </p>
        {error && (
          <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-danger">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  );
}
