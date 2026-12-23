"use client";

import { Calculator, ClipboardList, FileText, ListChecks, Printer, Search, Target, Zap } from "lucide-react";
import { useMemo, useRef } from "react";
import { adminApi } from "@/features/admin";
import { authApi } from "@/features/auth";
import { canReturnAnswer, canTrackRequests, canWriteNotes, monitoringApi, NoteActions, NoteCard, NoteDialog, REQUEST_STAGES, requestStage, type MonitorNote, type RequestStage } from "@/features/monitoring";
import { projectsApi } from "@/features/projects";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { hiddenNavKeys, useSiteLive } from "@/shared/lib/site";
import { useLoad } from "@/shared/lib/use-load";
import { MapWindow, NearNode, PrintButton, type MapLevel, type MapNode } from "@/shared/ui";
import { FindDialog, FIND_FROM } from "../find-dialog";
import { useAsked, useLevels, useMap, type BranchProps } from "../map-context";
import { Missing } from "../missing";
import { NotMine } from "../not-mine";
import { asksMonitor, isOfKind, KIND_GROUP, kindFace, MY_REQUESTS, noteHref, noteMatches, noteWords, NOTES, ownNoteNode, ownOrder, requestNode, requestOrder, REQUESTS, type NoteFilter } from "../notes";
import { GROUP_FROM } from "../people";
import { withQuery } from "../place";
import { howMany, unsentNote } from "../words";
import { NumbersReport, QuickActions, QUICK, REPORT } from "./monitoring-tools";

const HOME = "/monitoring";
const FILTERS: NoteFilter[] = ["all", "unsent", "problem", "report", "feedback"];

/** The monitoring officer's work, all under one node; it is nobody else's (the CEO may do it too). */
export function MonitoringBranch({ node }: BranchProps) {
  const { tr } = useFmt();
  const user = useUser();
  const named = useMemo<MapNode>(() => ({ ...node, label: node.label || tr("المتابعة", "Monitoring"), face: node.face ?? <Target />, href: HOME }), [node, tr]);
  const mine = useMemo<MapNode>(() => ({ key: "requests", label: tr("طلباتي", "My requests"), href: MY_REQUESTS, weight: 0.5, face: kindFace("request") }), [tr]);
  if (canWriteNotes(user)) return <Monitoring node={named} />;
  return (
    <NotMine node={named} to={mine}>
      {tr("هذا عمل مسؤول المتابعة والتقييم. ما أرسله إليك تجده في «طلباتي».", "This is the monitoring officer's work. What was sent to you is in “My requests”.")}
    </NotMine>
  );
}

type Part = "requests" | "notes" | "report" | "quick";

/**
 * What waits for the monitoring officer, each part a node: everyone's requests, what they wrote, the report that counts
 * its own numbers, and the bugs' quick actions. Something new is written in a small window beside its "+".
 */
function Monitoring({ node }: BranchProps) {
  const { here, go } = useMap();
  const f = useFmt();
  const { tr } = f;
  const user = useUser();
  const hidden = hiddenNavKeys(useSiteLive(), user);
  const seesQuick = !hidden.includes("quick-actions");
  const tracks = canTrackRequests(user) && !hidden.includes("monitoring");
  const load = useLoad(async () => {
    const [notes, users] = await Promise.all([monitoringApi.notes(), authApi.users()]);
    return {
      // Their own requests go straight to the CEO: they are under "My requests".
      requests: requestOrder(notes.filter((n) => n.kind === "request" && n.author_id !== user.id)),
      own: ownOrder(notes.filter((n) => n.kind !== "request")),
      users,
      people: new Map(users.map((u) => [u.id, u])),
    };
  }, [user.id]);
  const data = load.data;
  const [asked, setAsked] = useAsked<"write">();

  const { path, query } = here;
  const show = query.get("show");
  const returning = Number(query.get("return")) || null;
  const part: Part | null =
    path === QUICK ? "quick" : path === REPORT ? "report" : path === REQUESTS || show === "requests" || returning ? "requests" : show ? "notes" : null;

  const parts = useMemo(() => {
    const waiting = (data?.requests ?? []).filter(asksMonitor).length;
    const unsent = (data?.own ?? []).filter((n) => isOfKind(n, "unsent")).length;
    const all: Record<Part, MapNode> = {
      requests: { key: "requests", label: tr("طلبات الموظفين", "Employee requests"), href: REQUESTS, note: waiting ? tr(`${waiting} تنتظرك`, `${waiting} waiting`) : tr("لا شيء ينتظرك", "Nothing waits"), weight: waiting ? 1 : 0.6, face: <ClipboardList />, badge: waiting || undefined },
      notes: { key: "notes", label: tr("ما كتبته", "What I wrote"), href: NOTES, note: unsent ? unsentNote(unsent, f) : undefined, weight: 0.65, face: <FileText /> },
      report: { key: "report", label: tr("تقرير بالأرقام", "Report with numbers"), href: REPORT, note: tr("تُحسب لك", "Counted for you"), weight: 0.55, face: <Calculator /> },
      quick: { key: "quick", label: tr("إجراءات سريعة", "Quick actions"), href: QUICK, note: tr("للأخطاء البرمجية", "For the bugs"), weight: 0.5, face: <Zap /> },
    };
    return all;
  }, [data, f, tr]);
  const write = useMemo<MapNode>(() => ({ key: "write", label: tr("كتابة جديدة", "Write something"), note: tr("تقرير أو ملاحظة", "Report or feedback"), weight: 0.35, look: "add", keep: true, press: () => setAsked("write") }), [setAsked, tr]);
  const levels = useMemo<MapLevel[]>(() => {
    const nodes: MapNode[] = [...(tracks ? [parts.requests] : []), parts.notes, parts.report, ...(seesQuick ? [parts.quick] : []), write];
    return [{ node, nodes, state: load.state.status, retry: load.reload }];
  }, [node, parts, write, tracks, seesQuick, load.state.status, load.reload]);
  useLevels(1, levels);

  if (part === "quick") return <QuickActions node={parts.quick} />;
  if (part === "report") return <NumbersReport node={parts.report} />;
  return (
    <>
      {part === "requests" && data && <Requests node={parts.requests} list={data.requests} users={data.users} people={data.people} returning={returning} />}
      {part === "notes" && data && <Notes node={parts.notes} list={data.own} users={data.users} people={data.people} write={write} />}
      <NearNode node="write">{asked === "write" && <WriteNote users={data?.users ?? []} onClose={() => setAsked(null)} onSaved={(n) => go(noteHref(NOTES, n.id))} />}</NearNode>
    </>
  );
}

/** The form to write a report, feedback or a problem: it asks which team, person or project it is about. */
function WriteNote({ users, onClose, onSaved }: { users: User[]; onClose: () => void; onSaved: (n: MonitorNote) => void }) {
  const me = useUser();
  const load = useLoad(() => Promise.all([adminApi.teams(), projectsApi.projects()]));
  const [teams, projects] = load.data ?? [[], []];
  return <NoteDialog open onClose={onClose} onSaved={onSaved} people={users} teams={teams} projects={projects} me={me.id} />;
}

interface ListProps extends BranchProps {
  list: MonitorNote[];
  users: User[];
  people: Map<number, User>;
}

/**
 * Everyone's requests: what waits for an answer first, then those with the CEO; the finished ones are behind "Done".
 * `?stage=` and `?q=` show some of them, `?return=` opens one to send the CEO's answer on (from a notification).
 */
function Requests({ node, list, users, people, returning }: ListProps & { returning: number | null }) {
  const { here, go } = useMap();
  const f = useFmt();
  const { tr } = f;
  const user = useUser();
  const [form, setForm] = useAsked<"find">();
  const id = returning ?? (Number(here.query.get("note")) || null);
  const open = id ? list.find((n) => n.id === id) : undefined;
  const q = here.query.get("q")?.trim() ?? "";
  const asked = REQUEST_STAGES.find((s) => s.key === here.query.get("stage"))?.key;
  const stage: RequestStage | undefined = open && !q && asked !== requestStage(open) ? (requestStage(open) === "done" ? "done" : undefined) : asked;
  const back = withQuery({ path: REQUESTS, query: new URLSearchParams() }, { stage: stage ?? null, q: q || null });

  const nodes = useMemo(() => new Map(list.map((n) => [n.id, requestNode(n, people, noteHref(back, n.id), f)])), [list, people, back, f]);
  const levels = useMemo<MapLevel[]>(() => {
    const of = (some: MonitorNote[]) => some.map((n) => nodes.get(n.id)!);
    const inStage = (k: RequestStage) => list.filter((n) => requestStage(n) === k);
    const done: MapNode = { key: "stage-done", label: tr("المنتهية", "Finished"), href: `${REQUESTS}?stage=done`, note: tr("أُجيب أصحابها", "Answered"), weight: 0.25, face: <ListChecks />, keep: true };
    const tools: MapNode[] = [];
    if (inStage("done").length || stage === "done") tools.push(done);
    if (list.length >= FIND_FROM) tools.push({ key: "find", label: tr("ابحث", "Search"), weight: 0.2, face: <Search />, keep: true, press: () => setForm("find") });
    const path: MapLevel[] = [
      {
        node,
        nodes: [...of(list.filter((n) => requestStage(n) !== "done")), ...tools],
        state: "ready",
        empty: list.length ? tr("لا طلب ينتظر. أُجيب عن كل ما وصل.", "No request waits. Everything that came was answered.") : tr("لم يصلك طلب بعد. طلبات الموظفين تصل إليك هنا أولاً.", "No request has reached you yet. The staff's requests come here first."),
      },
    ];
    if (q || stage) {
      const label = REQUEST_STAGES.find((s) => s.key === stage);
      const some = list.filter((n) => (!stage || requestStage(n) === stage) && (!q || noteMatches(n, people, q)));
      const group: MapNode = stage === "done" && !q ? done : { key: "some", label: q ? `«${q}»` : tr(label!.ar, label!.en), href: back, weight: 0.4, face: <Search /> };
      path.push({ node: group, nodes: of(some), state: "ready", empty: tr("لا طلبات هنا.", "No requests here.") });
    }
    if (open) path.push({ node: { ...nodes.get(open.id)!, look: undefined, ...(requestStage(open) === "done" ? { face: kindFace("request") } : {}) }, nodes: [], state: "ready" });
    return path;
  }, [node, list, nodes, people, stage, q, back, open, setForm, tr]);
  useLevels(2, levels);

  return (
    <>
      {open && (
        <MapWindow key={open.id} title={open.title} onClose={() => go(back)}>
          <NoteCard
            note={open}
            writer={people.get(open.author_id)}
            inWindow
            way
            actions={<NoteActions note={open} people={users} start={returning && canReturnAnswer(user, open) ? "return" : undefined} onClosed={() => returning && go(noteHref(REQUESTS, open.id))} />}
          />
        </MapWindow>
      )}
      {id && !open && (
        <Missing depth={3} key={id} id={`n${id}`} label={tr("الطلب", "The request")} check={() => monitoringApi.notes()}>
          {tr("لم يُعثر على هذا الطلب. ربما حُذف.", "This request was not found. It may have been deleted.")}
        </Missing>
      )}
      <NearNode node="find">
        {form === "find" && (
          <FindDialog
            label={tr("ابحث في الطلبات", "Search the requests")}
            placeholder={tr("الاسم أو العنوان", "Name or title")}
            list={list.map((n) => ({ node: { ...nodes.get(n.id)!, href: noteHref(REQUESTS, n.id) }, words: noteWords(n, people) }))}
            onClose={() => setForm(null)}
          />
        )}
      </NearNode>
    </>
  );
}

/**
 * What they wrote, those not sent yet first; by kind when there are many. An open one is read, and sent, in its window.
 * All of them one under the other, to read or to print, are a node too (`?open=list`).
 */
function Notes({ node, list, users, people, write }: ListProps & { write: MapNode }) {
  const { here, go } = useMap();
  const f = useFmt();
  const { tr } = f;
  const [form, setForm] = useAsked<"find">();
  const filter = FILTERS.find((k) => k === here.query.get("show")) ?? "all";
  const id = Number(here.query.get("note")) || null;
  const open = id ? list.find((n) => n.id === id) : undefined;
  const back = `${HOME}?show=${filter}`;
  const printing = !id && here.query.get("open") === "list";
  const paper = useRef<HTMLUListElement>(null);

  const nodes = useMemo(() => new Map(list.map((n) => [n.id, ownNoteNode(n, noteHref(back, n.id), f)])), [list, back, f]);
  const levels = useMemo<MapLevel[]>(() => {
    const some = (k: NoteFilter) => list.filter((n) => isOfKind(n, k));
    const group = (k: Exclude<NoteFilter, "all">): MapNode => ({ key: `kind-${k}`, label: tr(KIND_GROUP[k].ar, KIND_GROUP[k].en), href: `${HOME}?show=${k}`, weight: 0.4 + Math.min(some(k).length, 20) / 40, face: String(some(k).length), hint: howMany(some(k).length, f) });
    const groups = list.length > GROUP_FROM ? FILTERS.flatMap((k) => (k !== "all" && some(k).length ? [group(k)] : [])) : [];
    const tools: MapNode[] = list.length >= FIND_FROM ? [{ key: "find", label: tr("ابحث", "Search"), weight: 0.2, face: <Search />, keep: true, press: () => setForm("find") }] : [];
    const print: MapNode = { key: "print", label: tr("اطبع القائمة", "Print the list"), href: `${back}&open=list`, note: tr("أو احفظها PDF", "Or save it as PDF"), weight: 0.2, face: <Printer />, keep: true };
    const toPrint = printing || some(filter).length ? [print] : [];
    // Of one kind: beside that kind's notes.
    if (filter === "all") tools.push(...toPrint);
    tools.push(write);
    const path: MapLevel[] = [
      { node, nodes: [...(groups.length ? groups : list.map((n) => nodes.get(n.id)!)), ...tools], state: "ready", empty: tr("لم تكتب شيئاً بعد. ابدأ بتقرير أو ملاحظة أو مشكلة.", "You wrote nothing yet. Start with a report, feedback or a problem.") },
    ];
    if (filter !== "all") path.push({ node: group(filter), nodes: [...some(filter).map((n) => nodes.get(n.id)!), ...toPrint], state: "ready", empty: tr("لا شيء هنا.", "Nothing here.") });
    if (printing) path.push({ node: print, nodes: [], state: "ready" });
    if (open) path.push({ node: { ...nodes.get(open.id)!, look: undefined }, nodes: [], state: "ready" });
    return path;
  }, [node, list, nodes, filter, back, open, printing, write, setForm, f, tr]);
  useLevels(2, levels);

  return (
    <>
      {open && (
        <MapWindow key={open.id} title={open.title} onClose={() => go(back)}>
          <NoteCard note={open} inWindow actions={<NoteActions note={open} people={users} />} />
        </MapWindow>
      )}
      {printing && (
        <MapWindow title={filter === "all" ? tr("ما كتبته", "What I wrote") : tr(KIND_GROUP[filter].ar, KIND_GROUP[filter].en)} onClose={() => go(back)}>
          <div className="flex flex-col gap-4">
            <PrintButton target={() => paper.current} className="self-start" />
            <ul ref={paper} className="flex flex-col gap-3">
              {list
                .filter((n) => isOfKind(n, filter))
                .map((n) => (
                  <li key={n.id}>
                    <NoteCard note={n} />
                  </li>
                ))}
            </ul>
          </div>
        </MapWindow>
      )}
      {id && !open && (
        <Missing depth={3} key={id} id={`n${id}`} label={tr("ما كتبته", "What I wrote")} check={() => monitoringApi.notes()}>
          {tr("لم يُعثر على هذه الكتابة.", "This was not found.")}
        </Missing>
      )}
      <NearNode node="find">
        {form === "find" && (
          <FindDialog
            label={tr("ابحث فيما كتبته", "Search what you wrote")}
            placeholder={tr("العنوان أو الاسم", "Title or name")}
            list={list.map((n) => ({ node: { ...nodes.get(n.id)!, href: noteHref(NOTES, n.id) }, words: noteWords(n, people) }))}
            onClose={() => setForm(null)}
          />
        )}
      </NearNode>
    </>
  );
}
