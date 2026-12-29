// Monitoring notes and the CEO's inbox: the rules, and the demo backend's answers as different people.
import { beforeEach, describe, expect, it } from "vitest";
import type { ApiError } from "@/shared/api/errors";

// The demo backend reads the session from localStorage: a small in-memory one for Node.
const store = new Map<string, string>();
globalThis.localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  key: () => null,
  length: 0,
} as Storage;

const { monitoringMock: api } = await import("@/features/monitoring/mock");
const rules = await import("@/features/monitoring/rules");
const { setDbForTests, getDb } = await import("@/mock/db");
const { seed } = await import("@/mock/seed");

// The demo people: 1 CEO, 2 PM, 3 monitoring officer, 4 team leader, 5 employee, 8 admin.
const as = (id: number) => {
  const user = getDb().users.find((u) => u.id === id)!;
  store.set("p3.session", JSON.stringify({ token: `demo-${id}`, user }));
};
const fails = (p: Promise<unknown>) => p.then(() => null, (e: ApiError) => e);

beforeEach(() => {
  store.clear();
  setDbForTests(seed());
});

describe("the rules", () => {
  it("the monitoring officer and the CEO write notes; other jobs don't", () => {
    expect(rules.canWriteNotes({ role: "monitor" })).toBe(true);
    expect(rules.canWriteNotes({ role: "ceo" })).toBe(true);
    for (const role of ["pm", "lead", "employee", "admin"] as const) expect(rules.canWriteNotes({ role })).toBe(false);
  });

  it("a note is seen and sent by its writer and the CEO; only the CEO has the inbox", () => {
    expect(rules.canSeeNote({ id: 3, role: "monitor" }, { author_id: 3, kind: "report" })).toBe(true);
    expect(rules.canSeeNote({ id: 2, role: "pm" }, { author_id: 3, kind: "report" })).toBe(false);
    expect(rules.canSendToCeo({ id: 3, role: "monitor" }, { author_id: 3 })).toBe(true);
    expect(rules.canUseCeoInbox({ role: "monitor" })).toBe(false);
  });
});

describe("requests to the CEO go through the monitoring officer", () => {
  const ask = (title = "إجازة يومين") => api.create({ kind: "request", subject: "إجازة", title, body: "أحتاج إجازة يومي الأحد والإثنين.", about: { type: "general" } });

  it("an employee's request reaches the monitoring officer first, not the CEO's inbox", async () => {
    as(5);
    const r = await ask();
    expect(r).toMatchObject({ kind: "request", subject: "إجازة", triage: "pending" });
    expect(r.sent_at).toBeUndefined();
    expect(getDb().notifications.at(-1)).toMatchObject({ user_id: 3, kind: "note_sent", actor_id: 5, data: { queue: "monitor" } });
    as(1);
    expect((await api.inbox()).some((n) => n.id === r.id)).toBe(false);
    as(3);
    expect((await api.notes()).some((n) => n.id === r.id)).toBe(true);
  });

  it("she sends it on to the CEO with a note; the CEO's answer comes back to her first (19 December 2026)", async () => {
    as(5);
    const r = await ask();
    as(3);
    const fwd = await api.forwardRequest(r.id, "أنصح بالموافقة.");
    expect(fwd).toMatchObject({ triage: "forwarded", forward_note: "أنصح بالموافقة.", ceo_state: "new", triaged_by: 3 });
    expect(getDb().notifications.at(-1)).toMatchObject({ user_id: 1, kind: "note_sent" });
    expect((await fails(api.forwardRequest(r.id)))?.status).toBe(409);
    as(1);
    expect((await api.inbox()).some((n) => n.id === r.id)).toBe(true);
    await api.answer(r.id, { state: "done", reply: "موافقة." });
    // Back to the monitoring officer, not to the employee yet.
    expect(getDb().notifications.at(-1)).toMatchObject({ user_id: 3, kind: "note_answered", actor_id: 1, data: { note_kind: "request", queue: "monitor", note_id: r.id } });
    // Its button opens "send it on" for this request (21 December 2026); other notifications have none.
    const { notificationAction } = await import("@/features/notifications/words");
    expect(notificationAction(getDb().notifications.at(-1)! as never)).toEqual({ ar: "أرسل الرد إلى صاحب الطلب", en: "Send the answer to the person who asked", href: `/monitoring?show=requests&return=${r.id}` });
    expect(notificationAction({ kind: "note_answered", data: { queue: "monitor" } } as never)?.href).toBe("/monitoring?show=requests");
    expect(notificationAction({ kind: "note_answered", data: { note_kind: "request" } } as never)).toBeNull();
    expect(getDb().notifications.filter((n) => n.user_id === 5 && n.kind === "note_answered")).toHaveLength(0);
    // The employee sees that the CEO dealt with it, not the answer.
    as(5);
    const before = (await api.notes()).find((n) => n.id === r.id)!;
    expect(before.ceo_reply).toBeUndefined();
    expect(before.ceo_state).toBe("done");

    // She sends it on, with a word of her own: now the employee sees both, and is told.
    as(5);
    expect((await fails(api.returnAnswer(r.id)))?.status).toBe(403);
    as(3);
    const back = await api.returnAnswer(r.id, "تواصل مع الموارد البشرية لإكمال الإجراء.");
    expect(back).toMatchObject({ returned_by: 3, returned_reply: "موافقة.", return_note: "تواصل مع الموارد البشرية لإكمال الإجراء." });
    expect(getDb().notifications.at(-1)).toMatchObject({ user_id: 5, kind: "note_answered", actor_id: 3, data: { note: "موافقة.", note_kind: "request" } });
    // Once is enough, until the CEO changes the answer.
    expect((await fails(api.returnAnswer(r.id)))?.status).toBe(409);
    as(5);
    const after = (await api.notes()).find((n) => n.id === r.id)!;
    expect(after).toMatchObject({ ceo_reply: "موافقة.", return_note: "تواصل مع الموارد البشرية لإكمال الإجراء." });
    expect(after.returned_reply).toBeUndefined();

    // The CEO changes the answer: the employee keeps the one that was sent until she sends the new one.
    as(1);
    getDb().monitor_notes.find((n) => n.id === r.id)!.returned_at = "2026-12-01T08:00:00.000Z";
    await api.answer(r.id, { state: "done", reply: "موافقة، ابتداءً من الشهر القادم." });
    as(5);
    expect((await api.notes()).find((n) => n.id === r.id)!.ceo_reply).toBe("موافقة.");
    as(3);
    await api.returnAnswer(r.id);
    as(5);
    expect((await api.notes()).find((n) => n.id === r.id)!.ceo_reply).toBe("موافقة، ابتداءً من الشهر القادم.");
  });

  it("an answer the CEO wrote only in the comments: she sends the ones she chooses, and more later (23 December 2026)", async () => {
    as(5);
    const r = await ask();
    as(3);
    await api.forwardRequest(r.id);
    await api.comment(r.id, "الكلفة معقولة.");
    as(1);
    await api.comment(r.id, "من هو مديره؟");
    const answered = await api.comment(r.id, "موافقة، من الشهر القادم.");
    const [hers, question, yes] = answered.comments!;
    expect(answered.comments!.map((c) => c.from_ceo)).toEqual([false, true, true]);

    as(3);
    // Something of the CEO's must be chosen; her own comment, or one of another request, isn't the CEO's answer.
    expect((await fails(api.returnAnswer(r.id)))?.status).toBe(409);
    expect((await fails(api.returnAnswer(r.id, undefined, [hers.id])))?.errors?.comment_ids).toBeTruthy();
    expect((await fails(api.returnAnswer(r.id, undefined, [yes.id, 99999])))?.status).toBe(422);
    expect((await api.notes()).find((n) => n.id === r.id)!.returned_at).toBeUndefined();

    const back = await api.returnAnswer(r.id, "مبروك.", [yes.id]);
    expect(back).toMatchObject({ returned_by: 3, returned_reply: "موافقة، من الشهر القادم.", return_note: "مبروك." });
    expect(back.comments!.map((c) => !!c.sent_on_at)).toEqual([false, false, true]);
    expect(getDb().notifications.at(-1)).toMatchObject({ user_id: 5, kind: "note_answered", actor_id: 3, data: { note: "موافقة، من الشهر القادم.", note_kind: "request" } });
    // The person who asked reads it as the CEO's answer; the comments themselves stay hidden.
    as(5);
    const mine = (await api.notes()).find((n) => n.id === r.id)!;
    expect(mine).toMatchObject({ ceo_reply: "موافقة، من الشهر القادم.", return_note: "مبروك." });
    expect(mine.comments).toBeUndefined();
    expect((await fails(api.returnAnswer(r.id, undefined, [question.id])))?.status).toBe(403);

    // The CEO replies too: the reply goes first, and what was sent before stays with it.
    as(1);
    getDb().monitor_notes.find((n) => n.id === r.id)!.returned_at = "2026-12-01T08:00:00.000Z";
    await api.answer(r.id, { state: "done", reply: "تم الاعتماد." });
    as(3);
    expect((await api.returnAnswer(r.id)).returned_reply).toBe("تم الاعتماد.\n\nموافقة، من الشهر القادم.");
    // Nothing new: only another comment can go.
    expect((await fails(api.returnAnswer(r.id)))?.status).toBe(409);
    expect((await api.returnAnswer(r.id, undefined, [question.id])).returned_reply).toBe("تم الاعتماد.\n\nمن هو مديره؟\n\nموافقة، من الشهر القادم.");
  });

  it("a request still with her has no comments of the CEO's to send", async () => {
    as(5);
    const r = await ask();
    as(3);
    expect((await fails(api.returnAnswer(r.id, undefined, [1])))?.status).toBe(409);
  });

  it("with no monitoring officer left, the CEO's answer to a forwarded request goes straight to the person", async () => {
    as(5);
    const r = await ask();
    as(3);
    await api.forwardRequest(r.id);
    for (const u of getDb().users) if (u.role === "monitor") u.active = false;
    as(1);
    await api.answer(r.id, { state: "done", reply: "موافقة." });
    expect(getDb().notifications.at(-1)).toMatchObject({ user_id: 5, kind: "note_answered", data: { note_kind: "request" } });
    as(5);
    expect((await api.notes()).find((n) => n.id === r.id)!.ceo_reply).toBe("موافقة.");
  });

  it("the monitoring officer sees when the request reached the CEO and when the CEO first opened it", async () => {
    as(5);
    const r = await ask();
    as(3);
    const fwd = await api.forwardRequest(r.id);
    expect(fwd.sent_at).toBeTruthy();
    expect(fwd.ceo_seen_at).toBeUndefined();
    as(1);
    await api.answer(r.id, { state: "seen" });
    const opened = getDb().monitor_notes.find((n) => n.id === r.id)!.ceo_seen_at;
    expect(opened).toBeTruthy();
    expect(opened! >= fwd.sent_at!).toBe(true);
    // Opening it again, or marking it done later, keeps the first time.
    getDb().monitor_notes.find((n) => n.id === r.id)!.ceo_seen_at = "2026-12-01T08:00:00.000Z";
    await api.answer(r.id, { state: "done", reply: "تم." });
    expect(getDb().monitor_notes.find((n) => n.id === r.id)!.ceo_seen_at).toBe("2026-12-01T08:00:00.000Z");
  });

  it("a note sent to the CEO again waits to be opened again", async () => {
    as(3);
    const n = await api.create({ kind: "report", title: "تقرير", body: "نص التقرير.", about: { type: "general" }, send: true });
    as(1);
    await api.answer(n.id, { state: "seen" });
    expect(getDb().monitor_notes.find((x) => x.id === n.id)!.ceo_seen_at).toBeTruthy();
    as(3);
    await api.send(n.id);
    expect(getDb().monitor_notes.find((x) => x.id === n.id)!.ceo_seen_at).toBeUndefined();
  });

  it("or she answers it herself: the employee is told and it never reaches the CEO", async () => {
    as(5);
    const r = await ask();
    as(3);
    expect((await fails(api.answerRequest(r.id, " ")))?.status).toBe(422);
    const done = await api.answerRequest(r.id, "الإجازات تطلب من مدير القسم.");
    expect(done).toMatchObject({ triage: "answered", monitor_reply: "الإجازات تطلب من مدير القسم." });
    expect(done.sent_at).toBeUndefined();
    expect(getDb().notifications.at(-1)).toMatchObject({ user_id: 5, kind: "note_answered", actor_id: 3, data: { note_kind: "request" } });
    expect((await fails(api.forwardRequest(r.id)))?.status).toBe(409);
  });

  it("only the monitoring officer (and the CEO) handles requests; other jobs can't see them", async () => {
    as(5);
    const r = await ask();
    for (const id of [2, 4, 8]) {
      as(id);
      expect((await fails(api.forwardRequest(r.id)))?.status).toBe(403);
      expect((await api.notes()).some((n) => n.id === r.id)).toBe(false);
    }
    expect(rules.canTriageRequests({ role: "monitor" })).toBe(true);
    expect(rules.canTriageRequests({ role: "ceo" })).toBe(true);
    for (const role of ["pm", "lead", "employee", "admin"] as const) expect(rules.canTriageRequests({ role })).toBe(false);
  });

  it("the monitoring officer's own requests, and all requests when there is none, go straight to the CEO", async () => {
    as(3);
    expect((await ask("من المتابعة")).ceo_state).toBe("new");
    for (const u of getDb().users) if (u.role === "monitor") u.active = false;
    as(5);
    const r = await ask();
    expect(r.triage).toBeUndefined();
    expect(r.ceo_state).toBe("new");
  });

  it("a request needs a subject; every job sends requests except the CEO, who receives them", async () => {
    as(5);
    expect((await fails(api.create({ kind: "request", title: "x", body: "y", about: { type: "general" } })))?.status).toBe(422);
    for (const id of [2, 4, 8]) {
      as(id);
      expect((await api.create({ kind: "request", subject: "s", title: `from ${id}`, body: "y", about: { type: "general" } })).triage).toBe("pending");
    }
    as(1);
    expect((await fails(api.create({ kind: "request", subject: "s", title: "x", body: "y", about: { type: "general" } })))?.status).toBe(403);
    expect(rules.canSendRequests({ role: "ceo" })).toBe(false);
  });

  it("a done note stays done when opened again, and goes back to \"to handle\" only when reopened", async () => {
    as(5);
    const r = await ask();
    as(3);
    await api.forwardRequest(r.id);
    as(1);
    expect((await api.answer(r.id, { state: "done" })).ceo_state).toBe("done");
    expect((await api.answer(r.id, { state: "seen" })).ceo_state).toBe("done");
    expect((await api.answer(r.id, { state: "seen", reopen: true })).ceo_state).toBe("seen");
  });
});

describe("sending a report to other people", () => {
  it("she picks who gets a report; each is told, finds it under Received, and opening it tells her", async () => {
    as(3);
    const report = await api.create({ kind: "report", title: "تقرير الفريق", body: "نص", about: { type: "team", id: 1 }, share_ids: [2, 4, 1, 3] });
    // Not the CEO (who has the inbox) and not herself.
    expect(report.shared_with?.map((x) => x.id)).toEqual([2, 4]);
    expect(report.sent_at).toBeUndefined();
    expect(getDb().notifications.filter((n) => n.kind === "note_sent" && n.data?.queue === "received").map((n) => n.user_id).sort()).toEqual([2, 4]);
    as(2);
    expect((await api.received()).map((n) => n.id)).toEqual([report.id]);
    const seen = await api.markSeen(report.id);
    expect(seen.shared_with?.find((x) => x.id === 2)?.seen_at).toBeTruthy();
    as(5);
    expect(await api.received()).toEqual([]);
    expect((await fails(api.markSeen(report.id)))?.status).toBe(404);
  });

  it("she sends it to more people later; only its writer (or the CEO) may, and never a request", async () => {
    as(3);
    const report = await api.create({ kind: "report", title: "ت", body: "ن", about: { type: "general" } });
    const shared = await api.share(report.id, [5]);
    expect(shared.shared_with?.map((x) => x.id)).toEqual([5]);
    expect((await fails(api.share(report.id, [])))?.status).toBe(422);
    expect((await fails(api.share(report.id, [999])))?.status).toBe(422);
    as(5);
    expect((await fails(api.share(report.id, [6])))?.status).toBe(403);
    expect(rules.canShareNote({ id: 3, role: "monitor" }, { author_id: 3, kind: "request" })).toBe(false);
    expect(rules.canShareNote({ id: 1, role: "ceo" }, { author_id: 3, kind: "report" })).toBe(true);
  });
});

describe("the demo backend", () => {
  it("she writes a report about a team, a feedback on anyone, and a problem; each can go to the CEO, who is told", async () => {
    as(3);
    const report = await api.create({ kind: "report", title: "تقرير", body: "نص", about: { type: "team", id: 1 } });
    expect(report.about).toMatchObject({ type: "team", label: "فريق التطوير" });
    expect(report.sent_at).toBeUndefined();
    const feedback = await api.create({ kind: "feedback", tone: "improve", title: "ملاحظة", body: "نص", about: { type: "person", id: 2 }, send: true });
    expect(feedback).toMatchObject({ tone: "improve", ceo_state: "new" });
    expect(getDb().notifications.at(-1)).toMatchObject({ user_id: 1, kind: "note_sent", actor_id: 3 });
    const sent = await api.send(report.id);
    expect(sent.ceo_state).toBe("new");
  });

  it("a problem can be about anything, in her words, and involve any people", async () => {
    as(3);
    const p = await api.create({ kind: "problem", title: "تأخر الموافقات", body: "نص", about: { type: "general" }, subject: "الموافقات على الإجازات", people_ids: [5, 6, 2] });
    expect(p.subject).toBe("الموافقات على الإجازات");
    expect(p.people?.map((x) => x.id)).toEqual([5, 6, 2]);
    expect(p.people?.[0].label).toBe("سارة علي");
    expect((await fails(api.create({ kind: "problem", title: "x", body: "y", about: { type: "general" }, people_ids: [999] })))?.status).toBe(422);
  });

  it("feedback must be about a person other than herself; a title and a text are required", async () => {
    as(3);
    expect((await fails(api.create({ kind: "feedback", title: "x", body: "y", about: { type: "team", id: 1 } })))?.status).toBe(422);
    expect((await fails(api.create({ kind: "feedback", title: "x", body: "y", about: { type: "person", id: 3 } })))?.status).toBe(422);
    expect((await fails(api.create({ kind: "problem", title: " ", body: "y", about: { type: "general" } })))?.status).toBe(422);
  });

  it("the CEO reads her inbox, answers, and the writer is told; other jobs can't", async () => {
    as(1);
    const inbox = await api.inbox();
    expect(inbox.every((n) => n.sent_at)).toBe(true);
    const problem = inbox.find((n) => n.kind === "problem")!;
    const answered = await api.answer(problem.id, { state: "done", reply: "سأقرر اليوم." });
    expect(answered).toMatchObject({ ceo_state: "done", ceo_reply: "سأقرر اليوم." });
    expect(getDb().notifications.at(-1)).toMatchObject({ user_id: 3, kind: "note_answered" });
    as(3);
    expect((await fails(api.inbox()))?.status).toBe(403);
    as(2);
    expect((await fails(api.create({ kind: "problem", title: "x", body: "y", about: { type: "general" } })))?.status).toBe(403);
    expect((await fails(api.send(1)))?.status).toBe(404);
  });
});

const { performanceMock } = await import("@/features/performance/mock");
const { draftSummary, againstPlan } = await import("@/features/monitoring/report");
const { makeFmt } = await import("@/shared/lib/format");
const { today } = await import("@/shared/lib/utils");

describe("the report builder", () => {
  it("counts only a whole period: two real days, the first not after the last", async () => {
    const { periodProblem } = await import("@/features/monitoring/report");
    expect(periodProblem({ from: "2026-11-01", to: "2026-11-30" })).toBeNull();
    expect(periodProblem({ from: "2026-12-17", to: "2026-11-30" })).toBe("order");
    expect(periodProblem({ from: "0202-12-17", to: "2026-12-20" })).toBe("day"); // the year still being typed
    expect(periodProblem({ from: "", to: "2026-12-20" })).toBe("day");
  });
  const all = () => ({ from: "2000-01-01", to: today() });

  it("a team report counts like the performance page: one row per member, the totals add up", async () => {
    as(3);
    const f = await api.reportFacts({ type: "team", id: 1 }, all());
    expect(f.about).toMatchObject({ type: "team", id: 1, label: "فريق التطوير" });
    expect(f.rows.map((r) => r.id).sort()).toEqual([4, 5, 6, 7]);
    expect(f.assigned).toBe(f.rows.reduce((s, r) => s + r.assigned, 0));
    expect(f.left).toBe(f.assigned - f.done);
    expect(f.completion).toBeCloseTo(f.assigned ? f.done / f.assigned : 0);
    // The same numbers as the performance page's team line for the same period.
    const team = (await performanceMock.overview(all())).teams.find((t) => t.team_id === 1)!;
    expect({ assigned: f.assigned, done: f.done, late: f.late, blocked: f.blocked }).toEqual({ assigned: team.assigned, done: team.done, late: team.late, blocked: team.blocked });
  });

  it("a person report has one row per project; a project report one row per person and the project's bugs", async () => {
    as(3);
    const person = await api.reportFacts({ type: "person", id: 5 }, all());
    expect(person.rows.length).toBeGreaterThan(0);
    expect(person.rows.every((r) => r.type === "project" && r.assigned > 0)).toBe(true);
    const project = await api.reportFacts({ type: "project", id: 1 }, all());
    expect(project.rows.every((r) => r.type === "person")).toBe(true);
    const bugs = getDb().bugs.filter((b) => b.project_id === 1);
    expect(project.bugs_open).toBe(bugs.filter((b) => b.status !== "closed").length);
    expect(project.bugs_reported).toBe(bugs.length);
    expect(project.planned).not.toBeNull();
  });

  it("only the monitoring officer and the CEO use it; a bad period or an unknown team is refused", async () => {
    as(5);
    expect((await fails(api.reportFacts({ type: "team", id: 1 }, all())))?.status).toBe(403);
    as(1);
    expect((await api.reportFacts({ type: "team", id: 1 }, all())).rows.length).toBe(4);
    as(3);
    expect((await fails(api.reportFacts({ type: "team", id: 1 }, { from: "2026-02-01", to: "2026-01-01" })))?.status).toBe(422);
    expect((await fails(api.reportFacts({ type: "team", id: 99 }, all())))?.status).toBe(422);
  });

  it("a saved report keeps the numbers the server counted, and the CEO gets them with it", async () => {
    as(3);
    const r = await api.create({ kind: "report", title: "تقرير الفريق", body: "نص", about: { type: "team", id: 1 }, period: all(), send: true });
    expect(r.facts).toMatchObject({ about: { type: "team", id: 1 }, period: all() });
    as(1);
    expect((await api.inbox()).find((n) => n.id === r.id)?.facts?.rows.length).toBe(4);
    as(3);
    expect((await fails(api.create({ kind: "feedback", title: "x", body: "y", about: { type: "person", id: 5 }, period: all() })))?.status).toBe(422);
    expect((await fails(api.create({ kind: "report", title: "x", body: "y", about: { type: "general" }, period: all() })))?.status).toBe(422);
  });

  it("writes a first draft from the numbers, in Arabic or English", async () => {
    as(3);
    const f = await api.reportFacts({ type: "team", id: 1 }, all());
    const ar = draftSummary(f, makeFmt("ar"));
    expect(ar).toContain(`كان لدى فريق التطوير ${f.assigned} مهمة`);
    expect(ar).toContain("الأخطاء:");
    expect(draftSummary(f, makeFmt("en"))).toContain(`Development team had ${f.assigned} tasks`);
  });

  it("says where the work is against the plan: within 5 points is on plan", () => {
    expect(againstPlan({ completion: 0.5, planned: null })).toBeNull();
    expect(againstPlan({ completion: 0.52, planned: 0.5 })).toBe("on");
    expect(againstPlan({ completion: 0.7, planned: 0.5 })).toBe("ahead");
    expect(againstPlan({ completion: 0.3, planned: 0.5 })).toBe("behind");
  });
});

describe("comments on requests (15 December 2026)", () => {
  const ask = () => api.create({ kind: "request", subject: "إجازة", title: "إجازة يومين", body: "أحتاج إجازة يومي الأحد والإثنين.", about: { type: "general" } });

  it("the monitoring officer and the CEO comment on a request; each hears the other; the employee never sees them", async () => {
    as(5);
    const r = await ask();
    as(3);
    // Not while it waits with her: the CEO can't open it yet.
    expect((await fails(api.comment(r.id, "مبكر")))?.status).toBe(403);
    await api.forwardRequest(r.id);
    const c1 = await api.comment(r.id, "  ما رأيك؟ أنصح بالموافقة.  ");
    expect(c1.comments).toMatchObject([{ author_id: 3, label: "هدى ناصر", body: "ما رأيك؟ أنصح بالموافقة." }]);
    expect(getDb().notifications.at(-1)).toMatchObject({ user_id: 1, kind: "note_comment", actor_id: 3 });
    as(1);
    const c2 = await api.comment(r.id, "موافقة، أخبريها.");
    expect(c2.comments?.map((c) => c.author_id)).toEqual([3, 1]);
    expect(getDb().notifications.at(-1)).toMatchObject({ user_id: 3, kind: "note_comment", actor_id: 1, data: { queue: "monitor" } });
    expect((await fails(api.comment(r.id, "   ")))?.errors?.body).toBeTruthy();
    // The employee still sees the request, without the comments, and can't comment.
    as(5);
    expect((await fails(api.comment(r.id, "متى؟")))?.status).toBe(403);
    const mine = (await api.notes()).find((n) => n.id === r.id)!;
    expect(mine.comments).toBeUndefined();
  });

  it("only on requests: not on reports or feedback", async () => {
    as(3);
    const report = await api.create({ kind: "report", title: "تقرير الأسبوع", body: "كل شيء على ما يرام.", about: { type: "general" } });
    expect(rules.canDiscussRequest({ role: "monitor" }, report)).toBe(false);
    expect((await fails(api.comment(report.id, "x")))?.status).toBe(403);
  });
});

describe("the monitoring officer edits or deletes a request she sent the CEO (15 December 2026)", () => {
  const ask = () => api.create({ kind: "request", subject: "ميزانية", title: "طلب ميزانية", body: "نحتاج ميزانية للتدريب.", about: { type: "general" }, send: true });

  it("she changes it until the CEO answers; the CEO sees the new text marked as edited", async () => {
    as(3);
    const sent = await ask();
    const changed = await api.editRequest(sent.id, { subject: "ميزانية", title: "طلب ميزانية التدريب", body: "نحتاج ميزانية لتدريب الفريق." });
    expect(changed).toMatchObject({ title: "طلب ميزانية التدريب", body: "نحتاج ميزانية لتدريب الفريق." });
    expect(changed.edited_at).toBeTruthy();
    expect((await fails(api.editRequest(sent.id, { subject: "ميزانية", title: " ", body: "x" })))?.status).toBe(422);
    as(1);
    expect((await api.inbox()).find((n) => n.id === sent.id)).toMatchObject({ title: "طلب ميزانية التدريب", edited_at: changed.edited_at });
    await api.answer(sent.id, { reply: "موافق.", state: "seen" });
    as(3);
    expect(rules.canEditRequest(getDb().users.find((u) => u.id === 3)!, getDb().monitor_notes.find((n) => n.id === sent.id)!)).toBe(false);
    expect((await fails(api.editRequest(sent.id, { subject: "ميزانية", title: "أخرى", body: "أخرى" })))?.status).toBe(409);
  });

  it("she deletes it, even after an answer: it leaves the CEO's inbox", async () => {
    as(3);
    const sent = await ask();
    as(1);
    await api.answer(sent.id, { reply: "سننظر فيه.", state: "seen" });
    as(3);
    await api.remove(sent.id);
    expect(getDb().monitor_notes.some((n) => n.id === sent.id)).toBe(false);
    as(1);
    expect((await api.inbox()).some((n) => n.id === sent.id)).toBe(false);
  });

  it("nobody else: not the CEO, and not an employee's request", async () => {
    as(3);
    const sent = await ask();
    as(1);
    expect((await fails(api.editRequest(sent.id, { subject: "س", title: "ع", body: "ن" })))?.status).toBe(403);
    expect((await fails(api.remove(sent.id)))?.status).toBe(403);
    as(5);
    const theirs = await ask();
    expect((await fails(api.remove(theirs.id)))?.status).toBe(403);
    expect(rules.canEditRequest({ id: 5, role: "employee" }, theirs)).toBe(false);
  });
});
