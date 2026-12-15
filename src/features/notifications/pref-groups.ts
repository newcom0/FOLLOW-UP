// The notification preferences in groups, so a person can switch a whole group at once (the client, 29 November 2026:
// "someone can disable all chats and leave only announcements and comments"), and three quick choices. Pure functions,
// tested in Node (tests/unit/notifications.test.ts).
import { NOTIFICATION_KINDS, REQUIRED_NOTIFICATIONS, type NotificationKind, type PrefKey } from "@/shared/api/notification-kinds";
import type { NotificationPrefs } from "./types";

export interface PrefGroup {
  id: string;
  ar: string;
  en: string;
  hint_ar: string;
  hint_en: string;
  keys: PrefKey[];
}

export const PREF_GROUPS: PrefGroup[] = [
  { id: "chats", ar: "المحادثات", en: "Chats", hint_ar: "الرسائل الجديدة في محادثاتك، وذكر اسمك فيها.", hint_en: "New messages in your chats, and your name mentioned there.", keys: ["chat_message", "chat_mention"] },
  { id: "comments", ar: "التعليقات", en: "Comments", hint_ar: "التعليقات على المهام، وذكر اسمك فيها.", hint_en: "Comments on tasks, and your name mentioned there.", keys: ["task_comment", "task_mention"] },
  { id: "announcements", ar: "الإعلانات", en: "Announcements", hint_ar: "ما ينشره المدير التنفيذي وغيره للجميع.", hint_en: "What the CEO and others post for everyone.", keys: ["announcement"] },
  {
    id: "tasks",
    ar: "المهام",
    en: "Tasks",
    hint_ar: "الإسناد، وتغيير الحالة والمواعيد، والتأخير.",
    hint_en: "Assigning, status and date changes, and lateness.",
    keys: ["task_assigned", "task_status", "task_due_changed", "task_due_soon", "task_overdue", "dependency_done", "github_pr_merged", "daily_checkin"],
  },
  { id: "approvals", ar: "الاعتماد", en: "Approvals", hint_ar: "طلبات اعتماد إكمال المهام وقراراتها.", hint_en: "Requests to approve finished tasks, and the decisions.", keys: ["approval_requested", "approval_decided"] },
  { id: "projects", ar: "المشاريع", en: "Projects", hint_ar: "إضافتك إلى مشروع، وتغيير مسؤوله أو خطته.", hint_en: "Being added to a project, and changes to its lead or plan.", keys: ["project_added", "project_pm", "project_plan", "watch_task_created", "watch_task_done"] },
  { id: "bugs", ar: "الأخطاء البرمجية", en: "Bugs", hint_ar: "تسجيل المشكلات وتحويلها وتغيير حالتها.", hint_en: "Bugs reported, handed over and moved.", keys: ["bug_reported", "bug_assigned", "bug_status", "bug_late"] },
  { id: "monitoring", ar: "المتابعة والتقييم", en: "Monitoring", hint_ar: "ملاحظات المتابعة إلى المدير التنفيذي وردوده.", hint_en: "Monitoring notes to the CEO, and the answers.", keys: ["note_sent", "note_answered", "note_comment"] },
  {
    id: "people",
    ar: "الأشخاص والفرق",
    en: "People and teams",
    hint_ar: "الفرق، والتقييمات، وأعياد الميلاد.",
    hint_en: "Teams, ratings and reviews, and birthdays.",
    keys: ["team_joined", "review_final", "team_rated", "person_rated", "rating_given", "birthday_soon", "birthday_today"],
  },
  { id: "account", ar: "الحسابات", en: "Accounts", hint_ar: "للمسؤول: قفل حساب بعد محاولات خاطئة.", hint_en: "For the admin: an account locked after wrong passwords.", keys: ["account_locked"] },
];

/** Every switchable key is in exactly one group (the test checks it, so a new kind can't be forgotten). */
export const ALL_PREF_KEYS: PrefKey[] = ["chat_message", ...NOTIFICATION_KINDS];

export const isRequired = (key: PrefKey) => key !== "chat_message" && REQUIRED_NOTIFICATIONS.has(key as NotificationKind);

/** Whether a key is on (missing = on; a required one is always on). */
export const prefOn = (prefs: NotificationPrefs, key: PrefKey) => isRequired(key) || prefs[key] !== false;

/** A group's switch: all its switchable keys on, all off, or some. A group of required ones only is "locked". */
export function groupState(prefs: NotificationPrefs, group: PrefGroup): "on" | "off" | "some" | "locked" {
  const free = group.keys.filter((k) => !isRequired(k));
  if (!free.length) return "locked";
  const on = free.filter((k) => prefOn(prefs, k)).length;
  return on === free.length ? "on" : on === 0 ? "off" : "some";
}

/** The preferences with a whole group switched on or off (its required keys stay on). */
export function setGroup(prefs: NotificationPrefs, group: PrefGroup, on: boolean): NotificationPrefs {
  const next = { ...prefs };
  for (const k of group.keys) if (!isRequired(k)) next[k] = on;
  return next;
}

/**
 * The quick choices: everything on; the important only (what can't be turned off, plus being called by name and
 * comments); and everything except chats.
 */
export type Preset = "all" | "important" | "no_chats";

export function preset(name: Preset): NotificationPrefs {
  const out: NotificationPrefs = {};
  for (const k of ALL_PREF_KEYS) {
    if (isRequired(k)) continue;
    out[k] = name === "all" ? true : name === "no_chats" ? !PREF_GROUPS[0].keys.includes(k) : ["task_mention", "chat_mention", "task_comment", "task_assigned"].includes(k);
  }
  return out;
}
