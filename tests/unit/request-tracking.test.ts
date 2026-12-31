// Following every request (Yasser, 21 December 2026): where a request stands, and its way step by step.
import { describe, expect, it } from "vitest";
import { answerWaits, canReturnAnswer, canTrackRequests, requestStage, requestSteps, waitsForCeo } from "@/features/monitoring/rules";
import { activeNavKey, inAccountMenu, navFor, pageOfPath } from "@/shared/lib/access";
import { ALL_FEATURES_ON, hiddenNavKeys, readOnlyPage, type CustomRole } from "@/shared/lib/site";

const base = { kind: "request" as const, created_at: "2026-12-20T08:00:00.000Z" };

describe("where a request stands", () => {
  it("with her, with the CEO, answered but not sent on, done", () => {
    expect(requestStage({ ...base, triage: "pending" })).toBe("waiting");
    expect(requestStage({ ...base, triage: "answered" })).toBe("done");
    expect(requestStage({ ...base, triage: "forwarded", ceo_state: "seen" })).toBe("with_ceo");
    expect(requestStage({ ...base, triage: "forwarded", ceo_reply: "موافقة", replied_at: "2026-12-21T09:00:00.000Z" })).toBe("to_send");
    expect(requestStage({ ...base, triage: "forwarded", ceo_reply: "موافقة", replied_at: "2026-12-21T09:00:00.000Z", returned_at: "2026-12-21T10:00:00.000Z" })).toBe("done");
    // The CEO changed the answer after she sent it: it waits for her again.
    expect(requestStage({ ...base, triage: "forwarded", ceo_reply: "لا", replied_at: "2026-12-21T11:00:00.000Z", returned_at: "2026-12-21T10:00:00.000Z" })).toBe("to_send");
    // Straight to the CEO (no monitoring officer then): done once answered or marked done.
    expect(requestStage({ ...base, ceo_state: "new" })).toBe("with_ceo");
    expect(requestStage({ ...base, ceo_reply: "تم" })).toBe("done");
  });
});

describe("the number on the CEO's circle (31 December 2026)", () => {
  it("counts the requests that reached the CEO and have no answer, read or not", () => {
    const at = "2026-12-21T09:00:00.000Z";
    expect(waitsForCeo({ ...base, ceo_state: "new" })).toBe(true);
    expect(waitsForCeo({ ...base, triage: "forwarded", ceo_state: "seen" })).toBe(true);
    // Not hers to answer yet, answered, marked done, or no request at all.
    expect(waitsForCeo({ ...base, triage: "pending" })).toBe(false);
    expect(waitsForCeo({ ...base, triage: "answered" })).toBe(false);
    expect(waitsForCeo({ ...base, triage: "forwarded", ceo_reply: "نعم", replied_at: at })).toBe(false);
    expect(waitsForCeo({ ...base, ceo_state: "done" })).toBe(false);
    expect(waitsForCeo({ ...base, kind: "problem", ceo_state: "new" })).toBe(false);
  });
});

describe("an answer only in the comments (23 December 2026)", () => {
  const says = (id: number, from_ceo?: boolean, sent_on_at?: string) => ({ id, author_id: from_ceo ? 1 : 3, label: "", body: "نعم", created_at: `2026-12-21T0${id}:00:00.000Z`, from_ceo, sent_on_at });
  const her = { role: "monitor" as const };
  const at = "2026-12-21T09:00:00.000Z";

  it("waits for her to send it, then the request is done; a comment left out can still be sent", () => {
    const answered = { ...base, triage: "forwarded" as const, ceo_state: "seen" as const, comments: [says(1, false), says(2, true), says(3, true)] };
    expect([requestStage(answered), canReturnAnswer(her, answered), answerWaits(answered)]).toEqual(["to_send", true, true]);
    expect(requestSteps(answered).find((s) => s.key === "ceo_answered")).toMatchObject({ done: true, at: "2026-12-21T02:00:00.000Z" });
    const sent = { ...answered, returned_at: at, comments: [says(1, false), says(2, true), says(3, true, at)] };
    expect([requestStage(sent), canReturnAnswer(her, sent), answerWaits(sent)]).toEqual(["done", true, false]);
    const all = { ...sent, comments: [says(1, false), says(3, true, at)] };
    expect([requestStage(all), canReturnAnswer(her, all)]).toEqual(["done", false]);
    // Marked done by the CEO with only a comment: it still waits for her.
    expect(requestStage({ ...answered, ceo_state: "done" })).toBe("to_send");
  });

  it("nobody but her (and the CEO) sends it, and only on a request she forwarded", () => {
    const answered = { ...base, triage: "forwarded" as const, comments: [says(2, true)] };
    expect(canReturnAnswer({ role: "pm" }, answered)).toBe(false);
    expect(canReturnAnswer({ role: "ceo" }, answered)).toBe(true);
    expect(canReturnAnswer(her, { ...answered, triage: undefined })).toBe(false);
  });

  it("only her own comments, or a server that doesn't mark the CEO's: as before", () => {
    for (const comments of [[says(1, false)], [says(1), says(2)]]) {
      const n = { ...base, triage: "forwarded" as const, ceo_state: "seen" as const, comments };
      expect([requestStage(n), canReturnAnswer(her, n)]).toEqual(["with_ceo", false]);
      expect(requestSteps(n).find((s) => s.key === "ceo_answered")!.done).toBe(false);
    }
  });
});

describe("its steps", () => {
  it("through her to the CEO and back: five steps, done in order", () => {
    const steps = requestSteps({ ...base, triage: "forwarded", sent_at: "2026-12-20T09:00:00.000Z", ceo_seen_at: "2026-12-20T10:00:00.000Z", ceo_state: "seen" });
    expect(steps.map((s) => [s.key, s.done])).toEqual([
      ["received", true],
      ["forwarded", true],
      ["ceo_seen", true],
      ["ceo_answered", false],
      ["returned", false],
    ]);
    expect(steps[1].at).toBe("2026-12-20T09:00:00.000Z");
  });

  it("waiting with her: nothing at the CEO yet; answered by her: two steps", () => {
    expect(requestSteps({ ...base, triage: "pending" }).filter((s) => s.done).map((s) => s.key)).toEqual(["received"]);
    expect(requestSteps({ ...base, triage: "answered", triaged_at: "2026-12-20T09:00:00.000Z" }).map((s) => s.key)).toEqual(["received", "answered_by_monitor"]);
  });

  it("straight to the CEO: no 'sent on' steps", () => {
    expect(requestSteps({ ...base, ceo_reply: "تم", replied_at: "2026-12-20T12:00:00.000Z" }).map((s) => s.key)).toEqual(["received", "ceo_seen", "ceo_answered"]);
  });
});

describe("who has the page", () => {
  it("the monitoring officer, in her side menu; the CEO may open it too", () => {
    expect(canTrackRequests({ role: "monitor" })).toBe(true);
    expect(canTrackRequests({ role: "ceo" })).toBe(true);
    expect(canTrackRequests({ role: "pm" })).toBe(false);
    const item = navFor("monitor").find((n) => n.key === "request-tracking")!;
    expect(item).toMatchObject({ ar: "طلبات الموظفين", href: "/monitoring/requests" });
    expect(inAccountMenu(item, "monitor")).toBe(false);
  });

  it("its own place in the menu: the monitoring page isn't lit while she is on it", () => {
    expect(activeNavKey("/monitoring/requests")).toBe("request-tracking");
    expect(activeNavKey("/monitoring")).toBe("monitoring");
    expect(activeNavKey("/monitoring/report")).toBe("monitoring");
  });

  it("a custom role sees it with the monitoring page, also a role saved before this page existed", () => {
    const her = { role: "monitor" as const, custom_role: "r1" };
    const role = (pages: string[], read_pages?: string[]): CustomRole => ({ key: "r1", name: "متابعة", name_en: "Follow", color: "todo", base: "monitor", actions: [], pages, read_pages });
    const hidden = (r: CustomRole) => hiddenNavKeys({ features: ALL_FEATURES_ON, roles: [r] }, her);
    expect(hidden(role(["projects", "monitoring"]))).not.toContain("request-tracking");
    expect(hidden(role(["projects", "request-tracking"]))).toContain("request-tracking");
    // Read only together too.
    expect(pageOfPath("/monitoring/requests")).toBe("monitoring");
    expect(readOnlyPage({ roles: [role(["monitoring"], ["monitoring"])] }, her, "/monitoring/requests")).toBe("monitoring");
  });
});
