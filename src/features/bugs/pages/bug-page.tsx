import { Pencil } from "lucide-react";
import { useState } from "react";
import Link from "next/link";
import { AttachmentsPanel } from "@/features/attachments";
import { GithubPanel } from "@/features/github";
import { authApi } from "@/features/auth";
import { projectsApi, type Project } from "@/features/projects";
import { tasksApi, type Task } from "@/features/tasks";
import { ApiError } from "@/shared/api";
import type { User } from "@/shared/api/types";
import { useFmt, type Fmt } from "@/shared/lib/i18n";
import { usePageTitle } from "@/shared/lib/page-title";
import { useUser } from "@/shared/lib/session";
import { useLoad } from "@/shared/lib/use-load";
import { today as todayIso } from "@/shared/lib/utils";
import { useRouteParam } from "@/shared/lib/route-param";
import { Avatar, Button, CopyText, Dialog, ErrorBox, Field, LinkedText, LoadingBlock, Pill, PriorityPill, Skeleton, Textarea, errorText, usePaged, useToast, PersonName, type Fact, Facts, tabPanel, WindowFoot, WindowLead, WindowPart, WindowTabs } from "@/shared/ui";
import { bugsApi } from "../api";
import { BugEditDialog } from "../components/bug-edit-dialog";
import { BUG_STATUS, MOVE_LABEL, SEVERITY } from "../labels";
import { BUG_LIMITS as L, bugLateDays, canManageBugs, canReportBug, movesFor } from "../rules";
import type { Bug, BugEvent, BugStatus } from "../types";
import { boardHref } from "@/shared/lib/board-link";

interface Loaded {
  bug: Bug;
  project: Project;
  task?: Task;
  people: User[];
  history: BugEvent[];
}

/** History lines a page: a log, so more than the rows' 20. */
const HISTORY_PAGE = 25;

/** One bug: what happened, where it is in the flow (with the moves this person may make), its files and history. */
export function BugPage() {
  return <BugDetails id={Number(useRouteParam("bugs"))} />;
}

/** The same without the page's own path and title (`inWindow`): the window of the bug's node on the Nodes map says them. */
export function BugDetails({ id, inWindow }: { id: number; inWindow?: boolean }) {
  const load = useLoad<Loaded>(async () => {
    const bug = await bugsApi.bug(id);
    const [project, people, history, task] = await Promise.all([
      projectsApi.project(bug.project_id),
      authApi.users(),
      bugsApi.history(id),
      bug.task_id ? tasksApi.task(bug.task_id) : Promise.resolve(undefined),
    ]);
    return { bug, project, people, history, task };
  }, [id]);

  if (load.state.status === "loading") {
    return (
      <LoadingBlock className="page-col flex flex-col gap-4">
        <Skeleton className="h-6 w-60" />
        <Skeleton className="h-10 w-full max-w-xl" />
        <Skeleton className="h-64" />
      </LoadingBlock>
    );
  }
  if (load.state.status === "error") return <ErrorBox error={load.state.error} backHref="/" onRetry={load.reload} />;
  return <BugView {...load.state.data} inWindow={inWindow} />;
}

/** One history line in words. */
export function bugEventText(e: BugEvent, fmt: Fmt, people: Map<number, User>) {
  const { tr, lang, day } = fmt;
  const person = (id?: string) => {
    const u = id ? people.get(Number(id)) : undefined;
    return u ? (lang === "en" && u.name_en ? u.name_en : u.name) : tr("لا أحد", "nobody");
  };
  const status = (s?: string) => (s && s in BUG_STATUS ? tr(BUG_STATUS[s as BugStatus].ar, BUG_STATUS[s as BugStatus].en) : "-");
  switch (e.kind) {
    case "created":
      return tr("سجّل المشكلة", "reported the bug");
    case "status":
      return tr(`نقلها من «${status(e.from)}» إلى «${status(e.to)}»`, `moved it from "${status(e.from)}" to "${status(e.to)}"`);
    case "assignee":
      return e.to ? tr(`حوّلها إلى ${person(e.to)}`, `gave it to ${person(e.to)}`) : tr("ألغى إسنادها", "unassigned it");
    case "severity":
      return tr("غيّر درجة الخطورة", "changed the severity");
    case "priority":
      return tr("غيّر الأولوية", "changed the priority");
    case "due":
      return tr(`غيّر الموعد المتوقع إلى ${e.to ? day(e.to) : "-"}`, `set the expected day to ${e.to ? day(e.to) : "-"}`);
    case "edited":
      return tr("عدّل العنوان أو الوصف", "edited the title or description");
    case "attachment_added":
      return tr(`أرفق الملف «${e.to ?? "-"}»`, `attached "${e.to ?? "-"}"`);
    case "attachment_removed":
      return tr(`حذف الملف «${e.from ?? "-"}»`, `removed the file "${e.from ?? "-"}"`);
  }
}

type BugTab = "details" | "files" | "log";

function BugView({ bug, project, task, people, history, inWindow }: Loaded & { inWindow?: boolean }) {
  const fmt = useFmt();
  const { tr, lang, day, due, dateTime } = fmt;
  const user = useUser();
  const toast = useToast();
  usePageTitle(bug.title);
  const [editing, setEditing] = useState(false);
  const [sendingBack, setSendingBack] = useState(false);
  const [note, setNote] = useState("");
  const [noteError, setNoteError] = useState<string>();
  const peopleById = new Map(people.map((u) => [u.id, u]));
  const nameOf = (id?: number) => {
    const u = id ? peopleById.get(id) : undefined;
    return u ? (lang === "en" && u.name_en ? u.name_en : u.name) : tr("غير مُسندة", "Unassigned");
  };
  const projectName = lang === "en" && project.name_en ? project.name_en : project.name;
  const moves = movesFor(user, project, bug);
  const lateBy = bugLateDays(bug, todayIso());
  const phase = project.phases.find((p) => p.id === bug.phase_id);
  // The history is a log, newest first: 25 lines a page, with its own address key (other parts of the page may page too).
  const { items: events, pager: eventsPager, top: eventsTop } = usePaged([...history].reverse(), { label: tr("صفحات سجل المشكلة", "Bug history pages"), param: "history-page", size: HISTORY_PAGE });

  const [tab, setTab] = useState<BugTab>("details");
  const move = async (to: BugStatus, why?: string) => {
    try {
      await bugsApi.move(bug.id, to, why);
      toast(tr(`أصبحت حالتها «${BUG_STATUS[to].ar}».`, `Now "${BUG_STATUS[to].en}".`));
      return true;
    } catch (e) {
      if (e instanceof ApiError && e.errors?.note) setNoteError(e.errors.note);
      else toast(errorText(e, tr), "danger");
      return false;
    }
  };

  const edit = canManageBugs(user, project) && (
    <Button variant="secondary" onClick={() => setEditing(true)}>
      <Pencil size={15} aria-hidden="true" />
      {tr("تعديل", "Edit")}
    </Button>
  );

  // The history, the next step and the forms: the page and the window show the same ones.
  const log = (
    <>
      <ol className="flex flex-col">
        {events.map((e) => {
          const actor = peopleById.get(e.actor_id);
          return (
            <li key={e.id} className="flex gap-3 border-b border-line py-2.5 last:border-b-0">
              {actor && <Avatar user={actor} size="sm" />}
              <div className="flex flex-col gap-0.5">
                <p className="text-sm">
                  <b className="font-semibold">{actor ? <PersonName person={actor} /> : nameOf(e.actor_id)}</b> {bugEventText(e, fmt, peopleById)}
                </p>
                {e.note && (
                  <p className="text-[13px] text-muted">
                    {tr("السبب: ", "Reason: ")}
                    <bdi>
                      <LinkedText text={e.note} />
                    </bdi>
                  </p>
                )}
                <time dateTime={e.at} className="text-xs text-faint">
                  {dateTime(e.at)}
                </time>
              </div>
            </li>
          );
        })}
      </ol>
      {history.length > HISTORY_PAGE && <div className="mt-3">{eventsPager}</div>}
    </>
  );
  const steps = (
    <>
      {moves.map((to) =>
        to === "reopened" ? (
          <Button key={to} variant="secondary" onClick={() => setSendingBack(true)}>
            {tr(MOVE_LABEL[to].ar, MOVE_LABEL[to].en)}
          </Button>
        ) : (
          <Button key={to} onClick={() => move(to)} disabled={to === "assigned" && !bug.assignee_id} title={to === "assigned" && !bug.assignee_id ? tr("اختر المطور من «تعديل» أولاً", "Choose the developer in Edit first") : undefined}>
            {tr(MOVE_LABEL[to].ar, MOVE_LABEL[to].en)}
          </Button>
        ),
      )}
    </>
  );
  const forms = (
    <>
      {canManageBugs(user, project) && (
        <BugEditDialog key={JSON.stringify(bug)} open={editing} onClose={() => setEditing(false)} bug={bug} project={project} people={people} />
      )}

      <Dialog
        open={sendingBack}
        onClose={() => setSendingBack(false)}
        title={tr(`إعادة ${bug.code} للمطور`, `Send ${bug.code} back`)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setSendingBack(false)}>
              {tr("إلغاء", "Cancel")}
            </Button>
            <Button
              onClick={async () => {
                if (!note.trim()) return setNoteError(tr("اكتب لماذا لم تُحل المشكلة.", "Write why it isn't fixed."));
                if (await move("reopened", note)) {
                  setSendingBack(false);
                  setNote("");
                }
              }}
            >
              {tr("أعدها للمطور", "Send back")}
            </Button>
          </>
        }
      >
        <Field label={tr("ما الذي لم يُحل؟", "What isn't fixed?")} htmlFor="reopen-note" error={noteError} hint={tr("يصل إلى المطور ويُحفظ في السجل.", "The developer gets it; it stays in the history.")}>
          {/* eslint-disable-next-line jsx-a11y/no-autofocus -- a dialog moves focus into itself when it opens (WAI-ARIA dialog pattern) */}
          <Textarea id="reopen-note" autoFocus maxLength={L.note} value={note} invalid={!!noteError} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </Dialog>
    </>
  );
  const person = (id?: number) => {
    const u = id ? peopleById.get(id) : undefined;
    return u ? (
      <>
        <Avatar user={u} size="sm" /> <PersonName person={u} />
      </>
    ) : (
      nameOf(id)
    );
  };
  const facts: Fact[] = [
    { label: tr("المطور", "Developer"), value: person(bug.assignee_id) },
    { label: tr("سجّلها", "Reported by"), value: person(bug.reported_by) },
    { label: tr("الإصلاح المتوقع", "Expected fix"), value: day(bug.due), bad: lateBy > 0 },
    { label: tr("سُجّلت", "Reported"), value: fmt.ago(bug.created_at) },
    {
      label: tr("المشروع", "Project"),
      value: (
        <Link href={`/projects/${project.id}`} className="hover:underline">
          {projectName}
        </Link>
      ),
    },
    ...(phase
      ? [
          {
            label: tr("المرحلة", "Phase"),
            value: (
              <Link href={boardHref(project.id, { phase: phase.id })} className="hover:underline">
                {phase.name}
              </Link>
            ),
          },
        ]
      : []),
    ...(task
      ? [
          {
            label: tr("المهمة", "Task"),
            wide: true,
            value: (
              <Link href={`/tasks/${task.id}`} className="hover:underline">
                <span dir="ltr">{task.code}</span> · {task.title}
              </Link>
            ),
          },
        ]
      : []),
  ];
  const state = (
    <>
      <Pill tone={BUG_STATUS[bug.status].tone}>{tr(BUG_STATUS[bug.status].ar, BUG_STATUS[bug.status].en)}</Pill>
      <Pill tone={SEVERITY[bug.severity].tone}>{tr(`الخطورة: ${SEVERITY[bug.severity].ar}`, `Severity: ${SEVERITY[bug.severity].en}`)}</Pill>
      <PriorityPill priority={bug.priority} />
      {lateBy > 0 && <span className="text-[13px] font-medium text-danger">{due(-lateBy)}</span>}
    </>
  );
  const files = <AttachmentsPanel owner={{ type: "bug", id: bug.id }} canAdd={canReportBug(user, project)} canManage={canManageBugs(user, project)} />;
  const needsDeveloper = moves.includes("assigned") && !bug.assignee_id;

  // In the window of its node (the Nodes map): its code and state under the title, its parts as tabs, the next step at the foot.
  if (inWindow) {
    const id = `bug-${bug.id}`;
    return (
      <>
        <WindowLead>
          <CopyText value={bug.code} dir="ltr" className="rtl:flex-row-reverse" />
          {state}
        </WindowLead>
        <WindowTabs
          id={id}
          label={tr("أجزاء المشكلة", "The bug's parts")}
          value={tab}
          onChange={setTab}
          tabs={[
            { key: "details", label: tr("التفاصيل", "Details") },
            { key: "files", label: tr("الملفات", "Files") },
            { key: "log", label: tr("السجل", "History"), count: history.length || undefined },
          ]}
        />
        <div {...tabPanel(id, tab)} className="win-stack">
          {tab === "details" && (
            <>
              <WindowPart title={tr("ماذا حدث", "What happened")}>
                {bug.description ? (
                  <p dir="auto" className="leading-relaxed whitespace-pre-wrap">
                    <LinkedText text={bug.description} />
                  </p>
                ) : (
                  <p className="text-sm text-faint">{tr("لا يوجد وصف.", "No description.")}</p>
                )}
              </WindowPart>
              <WindowPart title={tr("المعلومات", "Information")}>
                <Facts items={facts} />
              </WindowPart>
            </>
          )}
          {tab === "files" && (
            <>
              {files}
              <GithubPanel owner={{ type: "bug", id: bug.id }} />
            </>
          )}
          {tab === "log" && <section ref={eventsTop}>{log}</section>}
        </div>
        {(moves.length > 0 || edit) && (
          <WindowFoot>
            {steps}
            {edit}
            {/* A phone and a small window have no tooltip to say why the button is off. */}
            {needsDeveloper && <p className="basis-full text-xs text-muted">{tr("اختر المطور من «تعديل» أولاً.", "Choose the developer in Edit first.")}</p>}
          </WindowFoot>
        )}
        {forms}
      </>
    );
  }

  return (
    <div className="page-col flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        {/* A bug lives inside its project (Yasser, 14 December 2026): Projects / the project / Bugs / the bug. */}
        <nav aria-label={tr("مسار الصفحة", "Breadcrumb")} className="text-[13px] text-muted">
          <Link href="/" className="hover:text-text hover:underline">
            {tr("المشاريع", "Projects")}
          </Link>
          <span aria-hidden="true"> / </span>
          <Link href={`/projects/${project.id}`} className="hover:text-text hover:underline">
            {projectName}
          </Link>
          <span aria-hidden="true"> / </span>
          <Link href={`/projects/${project.id}/bugs`} className="hover:text-text hover:underline">
            {tr("الأخطاء البرمجية", "Bugs")}
          </Link>
          <span aria-hidden="true"> / </span>
          <span dir="ltr">{bug.code}</span>
        </nav>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h1 dir="auto" className="max-w-3xl text-2xl leading-snug font-semibold">
            <LinkedText text={bug.title} />
          </h1>
          {edit}
        </div>
        <div className="flex flex-wrap items-center gap-2">{state}</div>
      </div>

      {moves.length > 0 && (
        <section aria-label={tr("الخطوة التالية", "Next step")} className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-card p-3">
          <span className="text-sm text-muted">{tr("الخطوة التالية:", "Next step:")}</span>
          {steps}
        </section>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-5">
          <section aria-labelledby="bug-desc" className="rounded-xl border border-line bg-card p-4">
            <h2 id="bug-desc" className="mb-2 text-sm font-semibold text-muted">
              {tr("ماذا حدث", "What happened")}
            </h2>
            {bug.description ? (
              <p dir="auto" className="leading-relaxed whitespace-pre-wrap">
                <LinkedText text={bug.description} />
              </p>
            ) : (
              <p className="text-sm text-faint">{tr("لا يوجد وصف.", "No description.")}</p>
            )}
          </section>
          <section aria-labelledby="bug-files" className="rounded-xl border border-line bg-card p-4">
            <h2 id="bug-files" className="mb-3 text-sm font-semibold text-muted">
              {tr("الصور والملفات", "Screenshots and files")}
            </h2>
            {files}
          </section>
          <GithubPanel owner={{ type: "bug", id: bug.id }} />
          <section ref={eventsTop} aria-labelledby="bug-history" className="rounded-xl border border-line bg-card p-4">
            <h2 id="bug-history" className="mb-2 text-sm font-semibold text-muted">
              {tr("السجل", "History")}
            </h2>
            {log}
          </section>
        </div>

        <aside className="order-first rounded-xl border border-line bg-card p-4 lg:order-none">
          <Facts items={facts} />
        </aside>
      </div>

      {forms}
    </div>
  );
}
