import { ArrowLeftRight, UserMinus, UserX } from "lucide-react";
import { useId, useState } from "react";
import { authApi } from "@/features/auth";
import { ApiError } from "@/shared/api";
import type { Team, User } from "@/shared/api/types";
import { canMarkTrial } from "@/shared/lib/access";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { useLoad } from "@/shared/lib/use-load";
import { Button, Dialog, ErrorBox, errorText, Field, Input, PeoplePicker, Select, Skeleton, useShowFirstError, useToast } from "@/shared/ui";
import { adminApi } from "../api";
import { TEAM_JOBS } from "../health";
import { ADMIN_LIMITS as L } from "../rules";
import { teamMoves } from "../team-members";

/**
 * Making a team or changing one: its name (Arabic, and English), its leader (a person with the team leader job) and its
 * people. Before saving it says who moves: who comes from another team, who leaves this one, and which team is left
 * with no leader. Shown to those who canManageTeams (the monitor, the CEO, the admin) on /teams, /teams/:id and /admin.
 */
export function TeamDialog({ team, onClose, onSaved }: { team?: Team; onClose: () => void; onSaved: (team: Team) => void }) {
  const { tr } = useFmt();
  const load = useLoad(() => Promise.all([authApi.users(), adminApi.teams()]));
  const [busy, setBusy] = useState(false);
  const formId = useId();

  return (
    <Dialog
      open
      onClose={onClose}
      title={team ? tr("تعديل الفريق", "Edit the team") : tr("فريق جديد", "New team")}
      className="max-w-lg"
      footer={
        <>
          <Button variant="secondary" disabled={busy} onClick={onClose}>
            {tr("إلغاء", "Cancel")}
          </Button>
          {/* Outside the form (the footer stays in sight while the list of people scrolls), tied to it by form=. */}
          <Button type="submit" form={formId} disabled={busy || !load.data}>
            {team ? tr("احفظ", "Save") : tr("أنشئ الفريق", "Make the team")}
          </Button>
        </>
      }
    >
      {load.state.status === "error" ? (
        <ErrorBox error={load.state.error} onRetry={load.reload} />
      ) : !load.data ? (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-10" />
          <Skeleton className="h-10" />
          <Skeleton className="h-48" />
        </div>
      ) : (
        <TeamForm id={formId} team={team} users={load.data[0]} teams={load.data[1]} onClose={onClose} onSaved={onSaved} setBusy={setBusy} />
      )}
    </Dialog>
  );
}

interface FormProps {
  id: string;
  team?: Team;
  users: User[];
  teams: Team[];
  onClose: () => void;
  onSaved: (team: Team) => void;
  setBusy: (busy: boolean) => void;
}

function TeamForm({ id, team, users, teams, onClose, onSaved, setBusy }: FormProps) {
  const { tr, lang } = useFmt();
  const toast = useToast();
  const me = useUser();
  const marksTrial = canMarkTrial(me);
  const [v, setV] = useState({ name: team?.name ?? "", name_en: team?.name_en ?? "", lead_id: team?.lead_id ? String(team.lead_id) : "", trial: !!team?.trial });
  const [members, setMembers] = useState(() => users.filter((u) => u.active && team && u.team_id === team.id).map((u) => u.id));
  const [errors, setErrors] = useState<Record<string, string>>({});
  useShowFirstError(errors);

  const nameOf = (x: { name: string; name_en?: string }) => (lang === "en" && x.name_en ? x.name_en : x.name);
  const teamName = (id?: number) => nameOf(teams.find((t) => t.id === id) ?? { name: "" });
  const person = (id: number) => nameOf(users.find((u) => u.id === id) ?? { name: "" });
  const leadId = v.lead_id ? Number(v.lead_id) : undefined;
  const leads = users.filter((u) => u.active && u.role === "lead");
  const pickable = users.filter((u) => u.active && (TEAM_JOBS as readonly string[]).includes(u.role));
  // The leader is always one of the people: picking them adds them, and unticking them does nothing.
  const picked = leadId && !members.includes(leadId) ? [...members, leadId] : members;
  const moves = teamMoves({ id: team?.id ?? 0, lead_id: leadId }, teams, users, picked);

  const save = async () => {
    if (!v.name.trim()) return setErrors({ name: tr("اكتب اسم الفريق.", "Enter the team's name.") });
    setBusy(true);
    setErrors({});
    // The trial mark is sent only by those who may set it (the server refuses it from anyone else).
    const input = { name: v.name, name_en: v.name_en, lead_id: leadId ?? null, member_ids: picked, ...(marksTrial ? { trial: v.trial } : {}) };
    try {
      const saved = team ? await adminApi.updateTeam(team.id, input) : await adminApi.createTeam(input);
      toast(team ? tr("حُفظ الفريق.", "The team is saved.") : tr(`أُنشئ ${saved.name}.`, `${saved.name_en || saved.name} is made.`));
      onSaved(saved);
      onClose();
    } catch (e) {
      setErrors(e instanceof ApiError && e.errors ? e.errors : { form: errorText(e, tr) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      id={id}
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
      className="flex flex-col gap-4"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={tr("اسم الفريق", "Team name")} htmlFor="team-name" error={errors.name}>
          <Input id="team-name" dir="auto" maxLength={L.teamName} value={v.name} invalid={!!errors.name} onChange={(e) => setV({ ...v, name: e.target.value })} />
        </Field>
        <Field label={tr("الاسم بالإنجليزية (اختياري)", "Name in English (optional)")} htmlFor="team-name-en" error={errors.name_en}>
          <Input id="team-name-en" dir="ltr" maxLength={L.teamName} value={v.name_en} invalid={!!errors.name_en} onChange={(e) => setV({ ...v, name_en: e.target.value })} />
        </Field>
      </div>
      {marksTrial && (
        <div className="flex flex-col gap-0.5 rounded-lg border border-line px-3 py-2.5 focus-within:border-accent hover:bg-card-2">
          <label htmlFor="team-trial" className="flex cursor-pointer items-center gap-3 text-sm font-medium">
            <input id="team-trial" type="checkbox" aria-describedby="team-trial-hint" className="size-4 shrink-0 accent-[var(--accent)]" checked={v.trial} onChange={(e) => setV({ ...v, trial: e.target.checked })} />
            {tr("فريق تجريبي", "Trial team")}
          </label>
          <p id="team-trial-hint" className="ms-7 text-xs text-muted">
            {tr("تظهر علامة «تجريبي» بجانب اسمه في كل مكان. تضعها أو ترفعها المتابِعة والمدير التنفيذي فقط.", "A «Trial» sign shows next to its name everywhere. Only the monitor and the CEO set it or take it off.")}
          </p>
        </div>
      )}
      <Field
        label={tr("قائد الفريق", "Team leader")}
        htmlFor="team-lead"
        error={errors.lead_id}
        hint={tr("من أصحاب دور «قائد الفريق». يتغيّر قائد الفريق فقط، لا دور الشخص.", "One of the people with the team leader job. Only the team's leader changes, not the person's job.")}
      >
        <Select id="team-lead" value={v.lead_id} invalid={!!errors.lead_id} onChange={(e) => setV({ ...v, lead_id: e.target.value })}>
          <option value="">{tr("بلا قائد", "No leader")}</option>
          {leads.map((u) => {
            const other = teams.find((t) => t.lead_id === u.id && t.id !== team?.id);
            return (
              <option key={u.id} value={u.id}>
                {other ? tr(`${nameOf(u)} (يقود ${nameOf(other)})`, `${nameOf(u)} (leads ${nameOf(other)})`) : nameOf(u)}
              </option>
            );
          })}
        </Select>
      </Field>
      <PeoplePicker
        people={pickable}
        value={picked}
        onChange={(ids) => setMembers(leadId && !ids.includes(leadId) ? [...ids, leadId] : ids)}
        error={errors.member_ids}
        legend={{ ar: "أعضاء الفريق", en: "The team's people" }}
      />

      {(moves.joining.some((j) => j.from) || moves.leaving.length > 0 || moves.leaderless.length > 0) && (
        <ul aria-label={tr("ما سيتغيّر", "What will change")} className="flex flex-col gap-1.5 rounded-lg border border-line bg-card-2 px-3 py-2.5 text-[13px]">
          {moves.joining
            .filter((j) => j.from)
            .map((j) => (
              <li key={`j${j.id}`} className="flex items-start gap-2">
                <ArrowLeftRight size={14} aria-hidden="true" className="mt-0.5 shrink-0 text-accent" />
                {tr(`${person(j.id)} ينتقل من ${teamName(j.from)} (للشخص فريق واحد).`, `${person(j.id)} moves from ${teamName(j.from)} (a person has one team).`)}
              </li>
            ))}
          {moves.leaving.map((id) => (
            <li key={`l${id}`} className="flex items-start gap-2">
              <UserMinus size={14} aria-hidden="true" className="mt-0.5 shrink-0 text-muted" />
              {tr(`${person(id)} يخرج من الفريق ويبقى بلا فريق.`, `${person(id)} leaves the team and is in no team.`)}
            </li>
          ))}
          {moves.leaderless.map((id) => (
            <li key={`t${id}`} className="flex items-start gap-2 text-danger">
              <UserX size={14} aria-hidden="true" className="mt-0.5 shrink-0" />
              {tr(`${teamName(id)} يبقى بلا قائد.`, `${teamName(id)} is left with no leader.`)}
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-muted">{tr("يُسجَّل التغيير في سجل العمليات، ويُبلَّغ من ينضم إلى الفريق.", "The change goes in the audit log, and whoever joins the team is told.")}</p>

      {errors.form && (
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {errors.form}
        </p>
      )}
    </form>
  );
}
