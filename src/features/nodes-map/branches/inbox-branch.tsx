"use client";

import { ClipboardList, Inbox, ListChecks, Search } from "lucide-react";
import { useEffect, useMemo } from "react";
import { authApi } from "@/features/auth";
import { canTrackRequests, canUseCeoInbox, CeoAnswer, monitoringApi, NoteCard, type NoteKind } from "@/features/monitoring";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { useLoad } from "@/shared/lib/use-load";
import { MapWindow, NearNode, type MapLevel, type MapNode } from "@/shared/ui";
import { nameOf } from "../faces";
import { FindDialog, FIND_FROM } from "../find-dialog";
import { useAsked, useLevels, useMap, type BranchProps } from "../map-context";
import { Missing } from "../missing";
import { NotMine } from "../not-mine";
import { INBOX, inboxNode, inboxOrder, isHandled, isNew, KIND_GROUP, kindFace, noteHref, noteWords, REQUESTS } from "../notes";
import { GROUP_FROM } from "../people";
import { withQuery } from "../place";
import { unopenedNote } from "../words";

const DONE = `${INBOX}?show=done`;
const KIND_KEYS: NoteKind[] = ["problem", "request", "report", "feedback"];

/** The CEO's: what monitoring sent, and the requests the monitoring officer passed on. */
export function InboxBranch({ node }: BranchProps) {
  const { tr } = useFmt();
  const user = useUser();
  const named = useMemo<MapNode>(() => ({ ...node, label: node.label || tr("ملاحظات المتابعة", "Monitoring notes"), face: node.face ?? <Inbox />, href: INBOX }), [node, tr]);
  const tracks = canTrackRequests(user);
  const requests = useMemo<MapNode | undefined>(() => (tracks ? { key: "requests", label: tr("طلبات الموظفين", "Employee requests"), href: REQUESTS, weight: 0.5, face: <ClipboardList /> } : undefined), [tracks, tr]);
  if (canUseCeoInbox(user)) return <CeoInbox node={named} />;
  return (
    <NotMine node={named} to={requests}>
      {tracks ? tr("هذه الملاحظات يقرؤها المدير التنفيذي. وكل الطلبات عندك في «طلبات الموظفين».", "The CEO reads these notes. All the requests are in your “Employee requests”.") : tr("هذه الملاحظات يقرؤها المدير التنفيذي.", "The CEO reads these notes.")}
    </NotMine>
  );
}

/**
 * Each note is a node: the ones not opened yet first and big, a problem among them with a red point. An open one is read and
 * answered in its window; done, it moves behind "Done". `?kind=` shows one kind.
 */
function CeoInbox({ node }: BranchProps) {
  const { here, go } = useMap();
  const f = useFmt();
  const { tr, lang } = f;
  const load = useLoad(async () => {
    const [list, users] = await Promise.all([monitoringApi.inbox(), authApi.users()]);
    return { list: inboxOrder(list), people: new Map(users.map((u) => [u.id, u])) };
  });
  const data = load.data;
  const [asked, setAsked] = useAsked<"find">();
  const id = Number(here.query.get("note")) || null;
  const open = id ? data?.list.find((n) => n.id === id) : undefined;
  const inDone = open ? isHandled(open) : here.query.get("show") === "done";
  const kind = KIND_KEYS.find((k) => k === here.query.get("kind"));
  // Where the open note hangs: closing it goes back there.
  const back = withQuery({ path: INBOX, query: new URLSearchParams() }, { show: inDone ? "done" : null, kind: kind ?? null });

  const nodes = useMemo(() => new Map((data?.list ?? []).map((n) => [n.id, inboxNode(n, data!.people, noteHref(back, n.id), f)])), [data, back, f]);
  const levels = useMemo<MapLevel[]>(() => {
    const state = load.state.status;
    const list = data?.list ?? [];
    const waiting = list.filter((n) => !isHandled(n));
    const done = list.filter(isHandled);
    const of = (some: typeof list) => some.map((n) => nodes.get(n.id)!);
    const kindNode = (k: NoteKind, some: typeof list): MapNode => {
      const fresh = some.filter(isNew).length;
      return { key: `kind-${k}`, label: tr(KIND_GROUP[k].ar, KIND_GROUP[k].en), href: `${INBOX}?kind=${k}`, note: fresh ? unopenedNote(fresh, f) : tr("قرأتها كلها", "All read"), weight: 0.45 + Math.min(some.length, 20) / 40, face: kindFace(k), badge: fresh || undefined };
    };
    // Too many to look through: by their kind.
    const groups = waiting.length > GROUP_FROM ? KIND_KEYS.map((k) => ({ k, some: waiting.filter((n) => n.kind === k) })).filter((g) => g.some.length) : [];
    const old: MapNode = { key: "done", label: tr("المنجزة", "Done"), href: DONE, note: tr("تقرؤها متى شئت", "Read them any time"), weight: 0.25, face: <ListChecks />, keep: true };
    const tools: MapNode[] = [];
    if (done.length || inDone) tools.push(old);
    if (list.length >= FIND_FROM) tools.push({ key: "find", label: tr("ابحث", "Search"), weight: 0.2, face: <Search />, keep: true, press: () => setAsked("find") });
    const path: MapLevel[] = [
      {
        node,
        nodes: [...(groups.length ? groups.map((g) => kindNode(g.k, g.some)) : of(waiting)), ...tools],
        state,
        retry: load.reload,
        empty: list.length ? tr("لا شيء ينتظرك. قرأت كل ما وصل وأنجزته.", "Nothing waits for you. Everything that arrived is done.") : tr("لم يصلك شيء بعد. هنا تظهر تقارير المتابعة وطلبات الموظفين.", "Nothing has arrived yet. Monitoring's reports and the staff's requests show here."),
      },
    ];
    if (inDone) path.push({ node: old, nodes: of(done.filter((n) => !kind || n.kind === kind)), state, empty: tr("لا شيء منجز بعد.", "Nothing done yet.") });
    else if (kind) path.push({ node: kindNode(kind, waiting.filter((n) => n.kind === kind)), nodes: of(waiting.filter((n) => n.kind === kind)), state, empty: tr("لا شيء من هذا النوع ينتظرك.", "Nothing of this kind waits for you.") });
    const at = open && nodes.get(open.id);
    if (at) path.push({ node: { ...at, look: undefined }, nodes: [], state: "ready" });
    return path;
  }, [node, nodes, data, inDone, kind, open, load.state.status, load.reload, setAsked, f, tr]);
  useLevels(1, levels);

  const people = data?.people;
  const passedOn = open?.triage === "forwarded" && open.triaged_by !== open.author_id ? people?.get(open.triaged_by ?? 0) : undefined;
  const author = open && people?.get(open.author_id);
  return (
    <>
      {open && (
        <MapWindow key={open.id} title={open.title} onClose={() => go(back)}>
          <Opened id={open.id} fresh={isNew(open)} />
          <NoteCard note={open} author={author && nameOf(author, lang)} writer={author} forwardedBy={passedOn && nameOf(passedOn, lang)} inWindow>
            <CeoAnswer note={open} onDone={() => go(kind ? `${INBOX}?kind=${kind}` : INBOX)} />
          </NoteCard>
        </MapWindow>
      )}
      {id && data && !open && (
        <Missing key={id} id={`n${id}`} label={tr("الملاحظة", "The note")} check={() => monitoringApi.inbox()}>
          {tr("لم يُعثر على هذه الملاحظة. ربما حذفها كاتبها.", "This note was not found. Its writer may have deleted it.")}
        </Missing>
      )}
      <NearNode node="find">
        {asked === "find" && data && (
          <FindDialog
            label={tr("ابحث في الملاحظات", "Search the notes")}
            placeholder={tr("العنوان أو الاسم", "Title or name")}
            list={data.list.map((n) => ({ node: { ...nodes.get(n.id)!, href: noteHref(INBOX, n.id) }, words: noteWords(n, data.people) }))}
            onClose={() => setAsked(null)}
          />
        )}
      </NearNode>
    </>
  );
}

/** Its window is open: it is read (the writer sees when). */
function Opened({ id, fresh }: { id: number; fresh: boolean }) {
  useEffect(() => {
    if (fresh) monitoringApi.answer(id, { state: "seen" }).catch(() => {});
  }, [id, fresh]);
  return null;
}
