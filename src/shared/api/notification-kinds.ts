// The kinds of notification, and which ones a person can't turn off. They are here (not in the notifications
// feature) because the demo server (src/mock) makes the notifications and the feature shows them; both need this list.

export type NotificationKind =
  | "task_assigned"
  | "task_status"
  | "task_comment"
  | "task_mention"
  | "task_due_changed"
  | "task_due_soon"
  | "task_overdue"
  | "approval_requested"
  | "approval_decided"
  | "project_added"
  | "project_pm"
  | "project_plan"
  | "announcement"
  | "bug_reported"
  | "bug_assigned"
  | "bug_status"
  | "bug_late"
  | "chat_mention"
  | "dependency_done"
  | "review_final"
  | "team_joined"
  | "account_locked"
  | "github_pr_merged"
  | "note_sent"
  | "note_answered"
  | "note_comment"
  | "team_rated"
  | "rating_given"
  | "person_rated"
  | "birthday_soon"
  | "birthday_today"
  | "watch_task_created"
  | "watch_task_done"
  | "daily_checkin";

export const NOTIFICATION_KINDS: NotificationKind[] = [
  "task_assigned",
  "task_status",
  "task_comment",
  "task_mention",
  "task_due_changed",
  "task_due_soon",
  "task_overdue",
  "approval_requested",
  "approval_decided",
  "project_added",
  "project_pm",
  "project_plan",
  "announcement",
  "bug_reported",
  "bug_assigned",
  "bug_status",
  "bug_late",
  "chat_mention",
  "dependency_done",
  "review_final",
  "team_joined",
  "account_locked",
  "github_pr_merged",
  "note_sent",
  "note_answered",
  "note_comment",
  "team_rated",
  "rating_given",
  "person_rated",
  "birthday_soon",
  "birthday_today",
  "watch_task_created",
  "watch_task_done",
  "daily_checkin",
];

/**
 * What a person can switch in their notification preferences: every kind, plus "chat_message", the alerts and push
 * for new chat messages (not stored as notifications: the chat list counts them). The client, 29 November 2026:
 * "someone can disable all chats and leave only announcements and comments".
 */
export type PrefKey = NotificationKind | "chat_message";

/**
 * Notifications nobody can turn off (the brief: preferences are for the ones that aren't required). Not decided by
 * the client yet: written as an assumption in docs/backend.md, and changed here only.
 */
export const REQUIRED_NOTIFICATIONS = new Set<NotificationKind>([
  "task_assigned",
  "task_overdue",
  "approval_requested",
  "approval_decided",
  "project_added",
  "announcement",
  "bug_assigned",
  // What monitoring sends the CEO, and the CEO's answer: always on (the client wants them to reach the CEO).
  "note_sent",
  "note_answered",
  // The morning reminder (section 7.2): nobody switches it off here; the monitor and the CEO have their own setting.
  "daily_checkin",
]);

/**
 * The morning reminder to check tasks and add new ones (Yasser, 14 December 2026: "every day at 10 am… monitor and ceo
 * can turn it off for themself or change the period"). Everyone in an open project gets it at 10:00 every day; only
 * the monitoring officers and the CEO may change their own (docs/backend.md section 7.2).
 */
export interface CheckinSettings {
  on: boolean;
  /** Every how many days: 1 (every day), 2, 3 or 7 (once a week). */
  every_days: number;
  /** The hour it comes, 0–23 (Asia/Baghdad). */
  hour: number;
}

export const CHECKIN_DEFAULT: CheckinSettings = { on: true, every_days: 1, hour: 10 };
export const CHECKIN_EVERY = [1, 2, 3, 7] as const;
export const CHECKIN_HOURS = [7, 8, 9, 10, 11, 12, 13, 14, 15, 16] as const;
/** Who may change their reminder (everyone else keeps the default). */
export const CHECKIN_CHANGERS = ["monitor", "ceo"] as const;
