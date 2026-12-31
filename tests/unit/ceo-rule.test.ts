// THE CEO RULE (the client, 21 November 2026): the CEO may see and do everything any other job can, today and for
// everything added later (shared/lib/access.ts). This test keeps it true:
// 1. every permission rule (an exported function whose name starts with "can") in a feature's rules.ts or in
//    shared/lib/access.ts must be checked below. A NEW rule fails this test until it is added here, with the CEO
//    allowed, so nobody can add a permission and forget the CEO.
// 2. each rule says yes to the CEO, even in a project the CEO is not a member of.
// 3. the menu shows the CEO every item.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import * as admin from "@/features/admin/rules";
import * as advanced from "@/features/advanced/rules";
import * as announcements from "@/features/announcements/rules";
import * as bugs from "@/features/bugs/rules";
import * as celebrations from "@/features/celebrations/rules";
import * as chat from "@/features/chat/rules";
import * as integrations from "@/features/integrations/rules";
import * as monitoring from "@/features/monitoring/rules";
import * as overview from "@/features/overview/rules";
import * as performance from "@/features/performance/rules";
import * as profile from "@/features/profile/rules";
import * as projects from "@/features/projects/rules";
import * as ratings from "@/features/ratings/rules";
import * as reports from "@/features/reports/rules";
import * as tasks from "@/features/tasks/rules";
import type { User } from "@/shared/api/types";
import * as access from "@/shared/lib/access";
import { DEFAULT_STATUSES } from "@/shared/lib/statuses";

const ceo: User = { id: 1, name: "CEO", email: "ceo@x.test", role: "ceo", title: "", active: true };
const someone: User = { id: 7, name: "Someone", email: "s@x.test", role: "employee", title: "", team_id: 3, active: true };
// A project the CEO is NOT in, run by someone else.
const project = { id: 9, pm_id: 2, member_ids: [2, 7], statuses: DEFAULT_STATUSES };

/** Every rule, and how to ask it about the CEO. */
const CHECKS: Record<string, () => boolean> = {
  // shared/lib/access.ts
  canSeeProject: () => access.canSeeProject(ceo, project),
  canManageProjectSetup: () => access.canManageProjectSetup(ceo, project),
  canTakePart: () => access.canTakePart(ceo, project),
  canSeeBirthDate: () => access.canSeeBirthDate(ceo, someone),
  canSeePhone: () => access.canSeePhone(ceo, someone),
  canMarkTrial: () => access.canMarkTrial(ceo),
  // admin
  canAdminister: () => admin.canAdminister(ceo),
  canAddUsers: () => admin.canAddUsers(ceo),
  canSeeAudit: () => admin.canSeeAudit(ceo),
  canManageSessions: () => admin.canManageSessions(ceo),
  canStopUser: () => admin.canStopUser(ceo, { id: 8, role: "admin" }),
  canDeleteUser: () => admin.canDeleteUser(ceo, { id: 8, role: "admin", active: false }),
  canManageTeams: () => admin.canManageTeams(ceo),
  canChangeMemberJob: () => admin.canChangeMemberJob(ceo, someone),
  canChangeAccount: () => admin.canChangeAccount(ceo, { role: "ceo" }),
  // advanced settings (the CEO only)
  canUseAdvancedSettings: () => advanced.canUseAdvancedSettings(ceo),
  canEditRoles: () => advanced.canEditRoles(ceo),
  // announcements
  canPostAnnouncements: () => announcements.canPostAnnouncements(ceo),
  canManageAnnouncement: () => announcements.canManageAnnouncement(ceo, { author_id: 7 }),
  // bugs
  canReportBug: () => bugs.canReportBug(ceo, project),
  canManageBugs: () => bugs.canManageBugs(ceo, project),
  // celebrations
  canCelebrateTeams: () => celebrations.canCelebrateTeams(ceo),
  // chat
  canCreateGroupChat: () => chat.canCreateGroupChat(ceo),
  canStartDirect: () => chat.canStartDirect(ceo, someone),
  canWriteInDirect: () => chat.canWriteInDirect(ceo, someone, false),
  canManageGroupChat: () => chat.canManageGroupChat(ceo, { created_by: 7 }),
  canForwardTo: () => chat.canForwardTo(ceo, { key: "d-9", kind: "direct", title: "", member_ids: [ceo.id, someone.id], unread: 0 }, new Map([[someone.id, someone]])),
  canCreateServer: () => chat.canCreateServer(ceo),
  canManageServer: () => chat.canManageServer(ceo, { owner_id: 7 }),
  canAppointAdmins: () => chat.canAppointAdmins(ceo, { owner_id: 7 }),
  canOpenServerSettings: () => chat.canOpenServerSettings({ my_permissions: chat.permissionsOf(ceo, { owner_id: 7, roles: [], member_roles: {} }) }),
  serverCan: () => chat.serverCan({ my_permissions: chat.permissionsOf(ceo, { owner_id: 7, roles: [], member_roles: {} }) }, "manage_server"),
  canDeleteForEveryone: () => chat.canDeleteForEveryone(ceo, { kind: "group", created_by: 7 }),
  canPinMessages: () => (["project", "team", "direct", "group", "channel", "broadcast"] as const).every((kind) => chat.canPinMessages(ceo, { kind, created_by: 7 })),
  canUseBroadcasts: () => chat.canUseBroadcasts(ceo),
  canCreateBroadcast: () => chat.canCreateBroadcast(ceo),
  canPostInBroadcast: () => chat.canPostInBroadcast(ceo, { created_by: 7, admin_ids: [] }),
  canManageBroadcast: () => chat.canManageBroadcast(ceo, { created_by: 7 }),
  // the AI link (its switch, and everyone's keys)
  canManageAi: () => integrations.canManageAi(ceo),
  // monitoring
  canWriteNotes: () => monitoring.canWriteNotes(ceo),
  // The one exception (the client: requests go TO the CEO, "who will he request?"): checked below, not here.
  canSeeNote: () => monitoring.canSeeNote(ceo, { author_id: 3, kind: "report" }),
  canAddNoteFiles: () => monitoring.canAddNoteFiles(ceo, { author_id: 3, kind: "request" }),
  canSendToCeo: () => monitoring.canSendToCeo(ceo, { author_id: 3 }),
  canTriageRequests: () => monitoring.canTriageRequests(ceo),
  canTrackRequests: () => monitoring.canTrackRequests(ceo),
  canDiscussRequest: () => monitoring.canDiscussRequest(ceo, { kind: "request", sent_at: "2026-12-15T08:00:00Z" }),
  canReturnAnswer: () => monitoring.canReturnAnswer(ceo, { kind: "request", triage: "forwarded", ceo_reply: "موافقة.", replied_at: "2026-12-19T08:00:00Z" }),
  canShareNote: () => monitoring.canShareNote(ceo, { author_id: 3, kind: "report" }),
  canUseCeoInbox: () => monitoring.canUseCeoInbox(ceo),
  // performance
  canSeeOverview: () => overview.canSeeOverview(ceo),
  canSeePeoplePerf: () => performance.canSeePeoplePerf(ceo),
  canManageCriteria: () => performance.canManageCriteria(ceo),
  canReview: () => performance.canReview(ceo, someone, []),
  canSeePerson: () => performance.canSeePerson(ceo, someone, []),
  canSeeReview: () => performance.canSeeReview(ceo, { user_id: 7, reviewer_id: 4, state: "draft" }, someone, []),
  // profile pictures (removing someone else's)
  canRemovePicture: () => profile.canRemovePicture(ceo, someone),
  // projects
  canCreateProject: () => projects.canCreateProject(ceo),
  canManageProject: () => projects.canManageProject(ceo, project),
  canMakeActive: () => projects.canMakeActive(ceo, { pm_id: 7, still_planned: true }),
  canSetProjectVideo: () => projects.canSetProjectVideo(ceo, project),
  canChangePm: () => projects.canChangePm(ceo),
  canChangeLeader: () => projects.canChangeLeader(ceo),
  canEndProject: () => projects.canEndProject(ceo, { pm_id: 7 }),
  canRenameProject: () => projects.canRenameProject(ceo, { pm_id: 7 }),
  canChangeMembers: () => projects.canChangeMembers(ceo, { pm_id: 7 }),
  canReopenProject: () => projects.canReopenProject(ceo, { pm_id: 7, state: "done" }),
  canAddClosingNotes: () => projects.canAddClosingNotes(ceo, { state: "done" }),
  canDeleteClosingNote: () => projects.canDeleteClosingNote(ceo, { author_id: 3 }),
  // quick ratings (teams and people) and the team pages: a team the CEO is not in, a rating someone else wrote long ago
  canSeeTeam: () => ratings.canSeeTeam(ceo, { id: 3 }),
  canGiveRatings: () => ratings.canGiveRatings(ceo),
  canSeeRatingsLog: () => ratings.canSeeRatingsLog(ceo),
  canRateTeam: () => ratings.canRateTeam(ceo, { id: 3 }, [someone], []),
  canSeeTeamRatings: () => ratings.canSeeTeamRatings(ceo, { id: 3 }, [someone], []),
  canRatePerson: () => ratings.canRatePerson(ceo, someone, []),
  canSeePersonRatings: () => ratings.canSeePersonRatings(ceo, someone, []),
  canSeeRating: () => ratings.canSeeRating(ceo, { private: true, rater_id: 3 }),
  canChangeRating: () => ratings.canChangeRating(ceo, { rater_id: 3, created_at: "2020-01-01T00:00:00.000Z" }, new Date()),
  // reports
  canSeeReports: () => reports.canSeeReports(ceo),
  canAddArchivedReport: () => reports.canAddArchivedReport(ceo),
  canRemoveArchivedReport: () => reports.canRemoveArchivedReport(ceo, { uploaded_by: 3 }),
  canRestoreArchivedReport: () => reports.canRestoreArchivedReport(ceo, { uploaded_by: 3 }),
  // tasks
  canManageTasks: () => tasks.canManageTasks(ceo, project),
  canAddTasks: () => tasks.canAddTasks(ceo, project),
  canBringIntoProject: () => tasks.canBringIntoProject(ceo, project),
  canApprove: () => tasks.canApprove(ceo, project),
  canCancelTask: () => tasks.canCancelTask(ceo, project),
  canEditTask: () => tasks.canEditTask(ceo, project, { created_by: 7 }),
  canManageEpics: () => tasks.canManageEpics(ceo, project),
  canEditSubtasks: () => tasks.canEditSubtasks(ceo, project, { created_by: 7, assignee_id: 6 }),
  canMoveTask: () => tasks.canMoveTask(ceo, project, { assignee_id: 7 }),
  canComment: () => tasks.canComment(ceo, project),
};

/** Rules the CEO is meant to fail, each with the client's reason. Nothing else may be added here. */
const EXCEPTIONS: Record<string, () => boolean> = {
  canSendRequests: () => monitoring.canSendRequests(ceo),
  // The CEO sends no requests, so there is none of his to change or delete (the monitoring officer's own, 15 December 2026).
  canEditRequest: () => monitoring.canEditRequest(ceo, { kind: "request", author_id: ceo.id }),
  canDeleteRequest: () => monitoring.canDeleteRequest(ceo, { kind: "request", author_id: ceo.id }),
};

/** The names of every exported `can…` rule in the features' rules.ts and in shared/lib/access.ts. */
function allRuleNames() {
  const files = [
    "src/shared/lib/access.ts",
    ...readdirSync("src/features").map((f) => join("src/features", f, "rules.ts")).filter((f) => {
      try {
        readFileSync(f);
        return true;
      } catch {
        return false;
      }
    }),
  ];
  const names = new Set<string>();
  for (const f of files) {
    for (const m of readFileSync(f, "utf8").matchAll(/export (?:function|const) (can[A-Z]\w*)/g)) names.add(m[1]);
  }
  return [...names].sort();
}

describe("the CEO rule: the CEO may do everything any job can", () => {
  it("every permission rule is checked here (a new rule must be added, with the CEO allowed)", () => {
    const missing = allRuleNames().filter((n) => !(n in CHECKS) && !(n in EXCEPTIONS));
    expect(missing, `Add these rules to CHECKS in tests/unit/ceo-rule.test.ts, and let the CEO pass them: ${missing.join(", ")}`).toEqual([]);
  });

  for (const [name, check] of Object.entries(CHECKS)) {
    it(`${name} says yes to the CEO`, () => expect(check()).toBe(true));
  }

  it("the CEO does every status move of a bug", () => {
    for (const status of Object.keys(bugs.NEXT) as (keyof typeof bugs.NEXT)[]) {
      expect(bugs.movesFor(ceo, project, { status, assignee_id: 7, reported_by: 7 })).toEqual(bugs.NEXT[status].map((n) => n.to));
    }
  });

  for (const [name, check] of Object.entries(EXCEPTIONS)) {
    it(`${name} is the agreed exception: it says no to the CEO`, () => expect(check()).toBe(false));
  }

  it("the menu shows the CEO every item, also the ones added later (except \"My tasks\", \"My requests\", and the monitor's own workspaces: Quick actions, Monitoring, Users and Request tracking (the CEO has his inbox); the CEO has the whole administration and his folder cards)", () => {
    expect(access.navFor("ceo")).toEqual(access.NAV.filter((n) => !n.notForCeo));
    expect(access.NAV.filter((n) => n.notForCeo).map((n) => n.key)).toEqual(["my-tasks", "quick-actions", "monitoring", "request-tracking", "users", "requests"]);
  });
});
