// Who may write monitoring notes, send them to the CEO, and use the CEO's inbox. Pure functions: the pages use them to
// show only what a person may do; the demo backend uses the SAME functions to refuse the rest (docs/backend.md, 16).
import type { User } from "@/shared/api/types";
import { isCeo } from "@/shared/lib/access";
import type { MonitorNote } from "./types";

/** Write reports about teams and people, feedback on anyone, and problems: the monitoring officer (and the CEO). */
export const canWriteNotes = (user: Pick<User, "role">) => isCeo(user) || user.role === "monitor";

/**
 * Send the CEO a request about anything: every job (the client, 21 November 2026: "all the roles should be able to send
 * a request to the CEO"), since nobody messages the CEO directly. The one exception to THE CEO RULE: the CEO doesn't
 * send requests (the client: "who will he request?"); tests/unit/ceo-rule.test.ts lists it as the exception.
 */
export const canSendRequests = (user: Pick<User, "role">) => !isCeo(user);

/** Who may see a note, and attach files to it: in shared/lib/access.ts (the files' demo backend checks them too). */
export { canAddNoteFiles, canSeeNote } from "@/shared/lib/access";

/** Handle the requests waiting for the monitoring officer: send them on to the CEO, or answer them herself. */
export const canTriageRequests = (user: Pick<User, "role">) => isCeo(user) || user.role === "monitor";

/** Send a note to more people (not requests): its writer, and the CEO. */
export const canShareNote = (user: Pick<User, "id" | "role">, note: Pick<MonitorNote, "author_id" | "kind">) => note.kind !== "request" && (isCeo(user) || note.author_id === user.id);

/** Send a note to the CEO, whenever she wants: its writer (and the CEO). */
export const canSendToCeo = (user: Pick<User, "id" | "role">, note: Pick<MonitorNote, "author_id">) => isCeo(user) || note.author_id === user.id;

/** The CEO's inbox of what monitoring sent: read, answer, mark done. */
export const canUseCeoInbox = (user: Pick<User, "role">) => isCeo(user);

/**
 * Comment on a request (15 December 2026): the monitoring officer and the CEO talk it over on the request itself, once
 * it has reached the CEO (forwarded, or sent straight to her). Only they see the comments; the person who asked doesn't
 * (they get the answer, as before).
 */
export const canDiscussRequest = (user: Pick<User, "role">, note: Pick<MonitorNote, "kind" | "sent_at">) =>
  note.kind === "request" && !!note.sent_at && (isCeo(user) || user.role === "monitor");

/** A request she forwarded: the CEO's answer comes back to her first, and she sends it on (19 December 2026). */
export const answerGoesThroughMonitor = (note: Pick<MonitorNote, "kind" | "triage">) => note.kind === "request" && note.triage === "forwarded";

/**
 * The monitoring officer sends the CEO's answer on to the person who asked: once the CEO answered a request she
 * forwarded, and again when the CEO changed the answer after she sent it.
 */
export const canReturnAnswer = (user: Pick<User, "role">, note: Pick<MonitorNote, "kind" | "triage" | "ceo_reply" | "replied_at" | "returned_at">) =>
  canTriageRequests(user) && answerGoesThroughMonitor(note) && !!note.ceo_reply && (!note.returned_at || (note.replied_at ?? "") > note.returned_at);

/**
 * The monitoring officer changes or deletes a request she sent the CEO (Yasser, 15 December 2026). She changes it until
 * the CEO answers it or marks it done; she may delete it at any time.
 */
export const canEditRequest = (user: Pick<User, "id" | "role">, note: Pick<MonitorNote, "kind" | "author_id" | "ceo_reply" | "ceo_state">) =>
  note.kind === "request" && note.author_id === user.id && user.role === "monitor" && !note.ceo_reply && note.ceo_state !== "done";
export const canDeleteRequest = (user: Pick<User, "id" | "role">, note: Pick<MonitorNote, "kind" | "author_id">) =>
  note.kind === "request" && note.author_id === user.id && user.role === "monitor";

export const NOTE_LIMITS = { title: 160, body: 5000, reply: 2000, subject: 120, people: 30 };

// ── Following every request (Yasser, 21 December 2026: "the monitor does not have a page to see who sent a request and
// what is happening with that request") ─────────────────────────────────────────────────────────────────────────────

/** The request-tracking page: the monitoring officer (and the CEO, by THE CEO RULE). */
export const canTrackRequests = (user: Pick<User, "role">) => canTriageRequests(user);

/**
 * Where a request stands, in one word: "waiting" (with the monitoring officer), "with_ceo" (sent to the CEO, no answer
 * yet), "to_send" (the CEO answered a request she forwarded; she has not sent the answer on), "done" (answered: by her,
 * or the CEO's answer reached the person who asked).
 */
export type RequestStage = "waiting" | "with_ceo" | "to_send" | "done";

type Tracked = Pick<MonitorNote, "kind" | "triage" | "ceo_reply" | "replied_at" | "returned_at" | "ceo_state">;

export function requestStage(note: Tracked): RequestStage {
  if (note.triage === "pending") return "waiting";
  if (note.triage === "answered") return "done";
  if (!note.ceo_reply) return note.ceo_state === "done" ? "done" : "with_ceo";
  if (note.triage === "forwarded" && (!note.returned_at || (note.replied_at ?? "") > note.returned_at)) return "to_send";
  return "done";
}

export const REQUEST_STAGES: { key: RequestStage; ar: string; en: string }[] = [
  { key: "waiting", ar: "تنتظرك", en: "Waiting for you" },
  { key: "with_ceo", ar: "عند المدير التنفيذي، لم يردّ بعد", en: "With the CEO, no answer yet" },
  { key: "to_send", ar: "ردّ ولم يُرسل لصاحبه", en: "Answered, not sent on" },
  { key: "done", ar: "انتهت", en: "Done" },
];

/** One step of a request's way, with when it happened (missing `at`: not yet). */
export interface RequestStep {
  key: "received" | "answered_by_monitor" | "forwarded" | "ceo_seen" | "ceo_answered" | "returned";
  ar: string;
  en: string;
  at?: string;
  done: boolean;
}

/**
 * The steps of a request, in order. It reaches the monitoring officer; she answers it herself (the end), or sends it to
 * the CEO, who opens it and answers; then she sends the answer to the person who asked. A request that went straight to
 * the CEO (no `triage`: no monitoring officer then) has no "sent on" steps: the person sees the answer at once.
 */
export function requestSteps(note: Tracked & Pick<MonitorNote, "created_at" | "sent_at" | "ceo_seen_at" | "triaged_at">): RequestStep[] {
  const steps: RequestStep[] = [{ key: "received", ar: "وصل", en: "Received", at: note.created_at, done: true }];
  if (note.triage === "answered") {
    steps.push({ key: "answered_by_monitor", ar: "أُجيب عليه", en: "Answered", at: note.triaged_at, done: true });
    return steps;
  }
  const viaMonitor = note.triage === "pending" || note.triage === "forwarded";
  if (viaMonitor) steps.push({ key: "forwarded", ar: "أُرسل إلى المدير التنفيذي", en: "Sent to the CEO", at: note.triage === "forwarded" ? (note.sent_at ?? note.triaged_at) : undefined, done: note.triage === "forwarded" });
  const atCeo = note.triage !== "pending";
  const seen = atCeo && (!!note.ceo_seen_at || !!note.ceo_reply || (!!note.ceo_state && note.ceo_state !== "new"));
  steps.push({ key: "ceo_seen", ar: "قرأه المدير التنفيذي", en: "The CEO read it", at: note.ceo_seen_at, done: seen });
  steps.push({ key: "ceo_answered", ar: "ردّ المدير التنفيذي", en: "The CEO answered", at: note.replied_at, done: atCeo && !!note.ceo_reply });
  if (viaMonitor) steps.push({ key: "returned", ar: "وصل الرد إلى صاحبه", en: "The answer reached them", at: note.returned_at, done: !!note.returned_at });
  return steps;
}
