"use client";

import { HandHelping, Inbox, Mail, Search } from "lucide-react";
import { useEffect, useMemo } from "react";
import { canSendRequests, monitoringApi, NewRequestDialog, NoteCard, RequestActions } from "@/features/monitoring";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { useLoad } from "@/shared/lib/use-load";
import { MapWindow, NearNode, type MapLevel, type MapNode } from "@/shared/ui";
import { FindDialog, FIND_FROM } from "../find-dialog";
import { useAsked, useLevels, useMap, type BranchProps } from "../map-context";
import { Missing } from "../missing";
import { NotMine } from "../not-mine";
import { INBOX, isUnread, MY_REQUESTS, myRequestNode, myRequestOrder, noteHref, receivedNode, receivedOrder } from "../notes";
import { unreadNote } from "../words";

const RECEIVED = `${MY_REQUESTS}?tab=received`;

/** Everyone asks the CEO here, through the monitoring officer; the CEO herself has nobody to ask. */
export function RequestsBranch({ node }: BranchProps) {
  const { tr } = useFmt();
  const user = useUser();
  const named = useMemo<MapNode>(() => ({ ...node, label: node.label || tr("طلباتي", "My requests"), face: node.face ?? <HandHelping />, href: MY_REQUESTS }), [node, tr]);
  const inbox = useMemo<MapNode>(() => ({ key: "inbox", label: tr("ملاحظات المتابعة", "Monitoring notes"), href: INBOX, weight: 0.5, face: <Inbox /> }), [tr]);
  if (canSendRequests(user)) return <Requests node={named} />;
  return (
    <NotMine node={named} to={inbox}>
      {tr("طلبات الموظفين تصل إليك في «ملاحظات المتابعة».", "The staff's requests reach you in your monitoring notes.")}
    </NotMine>
  );
}

/**
 * My requests: those still waiting, then the answered ones (this week's answers are the big black ones). What monitoring
 * sent me is behind a node of its own; opening one tells its writer that I read it.
 */
function Requests({ node }: BranchProps) {
  const { here, go } = useMap();
  const f = useFmt();
  const { tr } = f;
  const me = useUser();
  const load = useLoad(async () => {
    const [notes, received] = await Promise.all([monitoringApi.notes(), monitoringApi.received()]);
    return { mine: myRequestOrder(notes.filter((n) => n.kind === "request" && n.author_id === me.id)), received: receivedOrder(received, me.id) };
  }, [me.id]);
  const data = load.data;
  const inReceived = here.query.get("tab") === "received";
  const id = Number(here.query.get("note")) || null;
  const open = id ? (inReceived ? data?.received : data?.mine)?.find((n) => n.id === id) : undefined;
  const [asked, setAsked] = useAsked<"new" | "find">();
  const back = inReceived ? RECEIVED : MY_REQUESTS;

  const nodes = useMemo(() => {
    const now = new Date();
    return {
      mine: (data?.mine ?? []).map((n) => myRequestNode(n, noteHref(MY_REQUESTS, n.id), now, f)),
      received: (data?.received ?? []).map((n) => receivedNode(n, me.id, noteHref(RECEIVED, n.id), f)),
    };
  }, [data, me.id, f]);
  const levels = useMemo<MapLevel[]>(() => {
    const unread = (data?.received ?? []).filter((n) => isUnread(n, me.id)).length;
    const box: MapNode = { key: "received", label: tr("وصلني من المتابعة", "From monitoring"), href: RECEIVED, note: unread ? unreadNote(unread, f) : tr("قرأتها كلها", "All read"), weight: unread ? 0.6 : 0.35, face: <Mail />, badge: unread || undefined, keep: true };
    const tools: MapNode[] = [];
    if (data?.received.length || inReceived) tools.push(data?.received.length ? box : { ...box, note: undefined });
    if (nodes.mine.length >= FIND_FROM) tools.push({ key: "find", label: tr("ابحث", "Search"), weight: 0.2, face: <Search />, keep: true, press: () => setAsked("find") });
    tools.push({ key: "new-request", label: tr("طلب جديد", "New request"), note: tr("في أي موضوع", "About anything"), weight: 0.35, look: "add", keep: true, press: () => setAsked("new") });
    const path: MapLevel[] = [
      { node, nodes: [...nodes.mine, ...tools], state: load.state.status, retry: load.reload, empty: tr("لا طلبات لك بعد. اكتب طلبك من «طلب جديد»، وتابع هنا أين وصل.", "You have no requests yet. Write one with “New request”, and follow here where it is.") },
    ];
    if (inReceived) path.push({ node: box, nodes: nodes.received, state: load.state.status, retry: load.reload, empty: tr("لم يصلك شيء من المتابعة بعد.", "Nothing from monitoring yet.") });
    const at = open && nodes[inReceived ? "received" : "mine"].find((n) => n.key === `n${open.id}`);
    if (at) path.push({ node: { ...at, look: undefined }, nodes: [], state: "ready" });
    return path;
  }, [node, nodes, data, me.id, inReceived, open, load.state.status, load.reload, setAsked, f, tr]);
  useLevels(1, levels);

  return (
    <>
      {open && (
        <MapWindow key={open.id} title={open.title} onClose={() => go(back)}>
          {inReceived && <Read id={open.id} unread={isUnread(open, me.id)} />}
          <NoteCard note={open} inWindow actions={inReceived ? undefined : <RequestActions note={open} onChanged={() => {}} onDeleted={() => go(back)} />} />
        </MapWindow>
      )}
      {id && data && !open && (
        <Missing depth={inReceived ? 3 : 2} key={id} id={`n${id}`} label={tr("الطلب", "The request")} check={() => Promise.all([monitoringApi.notes(), monitoringApi.received()])}>
          {tr("لم يُعثر على هذا الطلب. ربما حُذف.", "This request was not found. It may have been deleted.")}
        </Missing>
      )}
      <NearNode node="new-request">{asked === "new" && !open && <NewRequestDialog onClose={() => setAsked(null)} onCreated={(n) => go(noteHref(MY_REQUESTS, n.id))} />}</NearNode>
      <NearNode node="find">
        {asked === "find" && (
          <FindDialog
            label={tr("ابحث في طلباتك", "Search your requests")}
            placeholder={tr("العنوان أو الموضوع", "Title or subject")}
            list={(data?.mine ?? []).map((n, i) => ({ node: nodes.mine[i], words: [n.subject, n.body] }))}
            onClose={() => setAsked(null)}
          />
        )}
      </NearNode>
    </>
  );
}

/** The window of something sent to me is open: its writer is told, once. */
function Read({ id, unread }: { id: number; unread: boolean }) {
  useEffect(() => {
    if (unread) monitoringApi.markSeen(id).catch(() => {});
  }, [id, unread]);
  return null;
}
