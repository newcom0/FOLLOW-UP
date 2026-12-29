// What monitoring writes, and everyone's requests, as nodes of the map: the monitoring officer's, the CEO's and the
// person's who asked. Plain functions (tests/unit/nodes-map-notes.test.ts).
import { FileText, HandHelping, MessageSquareHeart, TriangleAlert } from "lucide-react";
import { NOTE_KIND, requestStage, type MonitorNote, type NoteKind, type RequestStage } from "@/features/monitoring";
import type { User } from "@/shared/api/types";
import type { Fmt } from "@/shared/lib/format";
import { matches } from "@/shared/lib/utils";
import type { MapNode } from "@/shared/ui";
import { nameOf, personFace } from "./faces";

export const REQUESTS = "/monitoring/requests";
export const NOTES = "/monitoring?show=all";
export const INBOX = "/inbox";
export const MY_REQUESTS = "/requests";

type People = Map<number, User>;
export type NoteFilter = "all" | "unsent" | Exclude<NoteKind, "request">;

const KIND_FACE: Record<NoteKind, React.ReactNode> = { report: <FileText />, feedback: <MessageSquareHeart />, problem: <TriangleAlert />, request: <HandHelping /> };
export const kindFace = (kind: NoteKind) => KIND_FACE[kind];

/** The notes of one kind together. */
export const KIND_GROUP: Record<NoteKind | "unsent", { ar: string; en: string }> = {
  unsent: { ar: "لم تُرسل بعد", en: "Not sent yet" },
  problem: { ar: "المشكلات", en: "Problems" },
  request: { ar: "الطلبات", en: "Requests" },
  report: { ar: "التقارير", en: "Reports" },
  feedback: { ar: "ملاحظات عن أشخاص", en: "Feedback" },
};

const aboutOf = (n: MonitorNote, f: Fmt) => (n.about.type === "general" ? undefined : (f.lang === "en" && n.about.label_en) || n.about.label);
const lines = (...all: (false | undefined | { label: string; value?: string })[]) => all.filter((l): l is { label: string; value: string } => !!l && !!l.value);

/** The words it can be found by: its own, and who wrote it. */
export const noteWords = (n: MonitorNote, people: People) => {
  const who = people.get(n.author_id);
  return [n.title, n.body, n.subject, n.about.label, n.about.label_en, who?.name, who?.name_en];
};
export const noteMatches = (n: MonitorNote, people: People, q: string) => matches(q, ...noteWords(n, people));

// ---------- the requests that reach the monitoring officer ----------

const STAGE: Record<RequestStage, { ar: string; en: string; weight: number; rank: number }> = {
  waiting: { ar: "ينتظر جوابك", en: "Waits for you", weight: 0.9, rank: 0 },
  to_send: { ar: "أرسل له الرد", en: "Send the answer on", weight: 0.8, rank: 1 },
  with_ceo: { ar: "عند المدير التنفيذي", en: "With the CEO", weight: 0.4, rank: 2 },
  done: { ar: "انتهى", en: "Done", weight: 0.25, rank: 3 },
};

/** Hers to do now: answer it or send it on, or send the CEO's answer to the person who asked. */
export const asksMonitor = (n: MonitorNote) => ["waiting", "to_send"].includes(requestStage(n));

/** What waits for her first (the longest waiting on top), then those with the CEO, then the finished ones from the last. */
export const requestOrder = (list: MonitorNote[]) =>
  [...list].sort((a, b) => {
    const [x, y] = [requestStage(a), requestStage(b)];
    return STAGE[x].rank - STAGE[y].rank || (x === "done" ? b.created_at.localeCompare(a.created_at) : a.created_at.localeCompare(b.created_at));
  });

export function requestNode(n: MonitorNote, people: People, href: string, f: Fmt): MapNode {
  const { tr } = f;
  const who = people.get(n.author_id);
  const stage = requestStage(n);
  const done = stage === "done";
  const name = who && nameOf(who, f.lang);
  return {
    key: `n${n.id}`,
    label: n.title,
    href,
    note: tr(STAGE[stage].ar, STAGE[stage].en),
    weight: STAGE[stage].weight,
    face: done ? undefined : who ? personFace(who, f.lang) : <HandHelping />,
    photo: !done && !!who,
    look: done ? "done" : undefined,
    more: lines({ label: tr("من", "From"), value: name }, { label: tr("وصل", "Received"), value: f.ago(n.created_at) }),
    hint: name ? tr(`من ${name}`, `From ${name}`) : undefined,
  };
}

// ---------- what the monitoring officer wrote ----------

const unsent = (n: MonitorNote) => !n.sent_at && !n.shared_with?.length;
export const isOfKind = (n: MonitorNote, filter: NoteFilter) => n.kind !== "request" && (filter === "all" || (filter === "unsent" ? unsent(n) : n.kind === filter));

/** Her own notes: those not sent yet first, then the newest. */
export const ownOrder = (list: MonitorNote[]) =>
  [...list].sort((a, b) => Number(unsent(b)) - Number(unsent(a)) || (b.sent_at ?? b.created_at).localeCompare(a.sent_at ?? a.created_at));

export function ownNoteNode(n: MonitorNote, href: string, f: Fmt): MapNode {
  const { tr } = f;
  const done = n.ceo_state === "done";
  const answered = !!n.ceo_reply && !done;
  return {
    key: `n${n.id}`,
    label: n.title,
    href,
    note: unsent(n)
      ? tr("لم تُرسل بعد", "Not sent yet")
      : done
        ? tr("أنجزها المدير", "Done by the CEO")
        : answered
          ? tr("ردّ المدير عليها", "The CEO answered")
          : !n.sent_at
            ? tr("أُرسلت إلى آخرين", "Sent to others")
            : n.ceo_state === "seen"
              ? tr("قرأها المدير", "The CEO read it")
              : tr("لم يفتحها المدير", "Not opened yet"),
    weight: done ? 0.25 : unsent(n) ? 0.75 : answered ? 0.65 : 0.45,
    face: KIND_FACE[n.kind],
    look: done ? "done" : undefined,
    more: lines({ label: tr("النوع", "Kind"), value: tr(NOTE_KIND[n.kind].ar, NOTE_KIND[n.kind].en) }, { label: tr("عن", "About"), value: aboutOf(n, f) }, { label: tr("كُتبت", "Written"), value: f.ago(n.created_at) }),
    hint: tr(NOTE_KIND[n.kind].ar, NOTE_KIND[n.kind].en),
  };
}

// ---------- what reached the CEO ----------

export const isNew = (n: MonitorNote) => n.ceo_state === "new" || !n.ceo_state;
export const isHandled = (n: MonitorNote) => n.ceo_state === "done";

/** Not opened yet first (a problem before the others), then the ones she read, then the finished; the newest first in each. */
export const inboxOrder = (list: MonitorNote[]) => {
  const rank = (n: MonitorNote) => (isHandled(n) ? 3 : !isNew(n) ? 2 : n.kind === "problem" ? 0 : 1);
  return [...list].sort((a, b) => rank(a) - rank(b) || (b.sent_at ?? "").localeCompare(a.sent_at ?? ""));
};

export function inboxNode(n: MonitorNote, people: People, href: string, f: Fmt): MapNode {
  const { tr } = f;
  const who = people.get(n.author_id);
  const done = isHandled(n);
  const name = who && nameOf(who, f.lang);
  const kind = tr(NOTE_KIND[n.kind].ar, NOTE_KIND[n.kind].en);
  const asked = n.kind === "request" && !!who && !done;
  return {
    key: `n${n.id}`,
    label: n.title,
    href,
    note: isNew(n) ? tr("لم تفتحها بعد", "Not opened yet") : n.ceo_reply ? tr("رددت عليها", "You answered") : tr("قرأتها", "You read it"),
    weight: done ? 0.25 : (isNew(n) ? 0.8 : 0.4) + (n.kind === "problem" ? 0.15 : 0),
    // A request is somebody's: their picture. The others are known by their kind.
    face: asked ? personFace(who, f.lang) : KIND_FACE[n.kind],
    photo: asked,
    look: done ? "done" : undefined,
    // Red until it is read: then it is only big, it is not late.
    alert: n.kind === "problem" && isNew(n),
    more: lines({ label: tr("النوع", "Kind"), value: kind }, { label: tr("من", "From"), value: name }, { label: tr("عن", "About"), value: aboutOf(n, f) }, { label: tr("وصلت", "Arrived"), value: n.sent_at && f.ago(n.sent_at) }),
    hint: [kind, name].filter(Boolean).join(". "),
  };
}

// ---------- my requests, and what monitoring sent me ----------

/** When my request was answered: by the monitoring officer, or the CEO's answer once it reached me. */
const answeredAt = (n: MonitorNote) => (n.monitor_reply ? n.triaged_at : n.ceo_reply ? (n.returned_at ?? n.replied_at) : undefined);
export const isAnswered = (n: MonitorNote) => !!n.monitor_reply || !!n.ceo_reply || n.ceo_state === "done";

/** Still waiting first (the newest on top), then the answered ones from the last answer. */
export const myRequestOrder = (list: MonitorNote[]) =>
  [...list].sort((a, b) => Number(isAnswered(a)) - Number(isAnswered(b)) || (answeredAt(b) ?? b.created_at).localeCompare(answeredAt(a) ?? a.created_at));

const FRESH_DAYS = 7;

/** An answer of this week is black and big; an older one is grey. */
export function myRequestNode(n: MonitorNote, href: string, now: Date, f: Fmt): MapNode {
  const { tr } = f;
  const answered = isAnswered(n);
  const at = answeredAt(n);
  const fresh = answered && !!at && now.getTime() - new Date(at).getTime() < FRESH_DAYS * 86_400_000;
  return {
    key: `n${n.id}`,
    label: n.title,
    href,
    note: at ? tr("وصلك الرد", "Answered") : answered ? tr("أُنجز", "Done") : n.triage === "pending" ? tr("عند مسؤول المتابعة", "With monitoring") : tr("عند المدير التنفيذي", "With the CEO"),
    weight: fresh ? 0.8 : answered ? 0.3 : 0.6,
    face: <HandHelping />,
    look: answered && !fresh ? "done" : undefined,
    more: lines({ label: tr("الموضوع", "Subject"), value: n.subject }, { label: tr("أرسلته", "Sent"), value: f.ago(n.created_at) }, { label: tr("الرد", "Answer"), value: at && f.ago(at) }),
  };
}

export const isUnread = (n: MonitorNote, me: number) => !n.shared_with?.find((s) => s.id === me)?.seen_at;
export const receivedOrder = (list: MonitorNote[], me: number) => [...list].sort((a, b) => Number(isUnread(b, me)) - Number(isUnread(a, me)) || b.created_at.localeCompare(a.created_at));

export function receivedNode(n: MonitorNote, me: number, href: string, f: Fmt): MapNode {
  const { tr } = f;
  const unread = isUnread(n, me);
  const kind = tr(NOTE_KIND[n.kind].ar, NOTE_KIND[n.kind].en);
  return {
    key: `n${n.id}`,
    label: n.title,
    href,
    note: unread ? tr("لم تقرأها بعد", "Not read yet") : f.ago(n.created_at),
    weight: unread ? 0.8 : 0.3,
    face: KIND_FACE[n.kind],
    look: unread ? undefined : "done",
    more: lines({ label: tr("النوع", "Kind"), value: kind }, { label: tr("عن", "About"), value: aboutOf(n, f) }),
    hint: kind,
  };
}

/** An open note keeps where it hangs: the group or the list the address was on. */
export const noteHref = (base: string, id: number) => `${base}${base.includes("?") ? "&" : "?"}note=${id}`;
