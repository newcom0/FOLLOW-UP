// The audit log's actions in words (Arabic first, English second), and the kind each action is.
import type { StatusTone } from "@/shared/api/types";
import type { AuditAction, AuditEntry, AuditKind, AuditTarget } from "./types";

export type { AuditKind };

export const ACTION_WORDS: Record<AuditAction, { ar: string; en: string }> = {
  user_created: { ar: "أضاف مستخدماً", en: "added a user" },
  user_changed: { ar: "عدّل مستخدماً", en: "changed a user" },
  user_stopped: { ar: "أوقف حساباً", en: "stopped an account" },
  user_deleted: { ar: "حذف حساباً", en: "deleted an account" },
  user_restarted: { ar: "أعاد تفعيل حساب", en: "restarted an account" },
  user_unlocked: { ar: "فتح حساباً مقفلاً", en: "unlocked an account" },
  team_created: { ar: "أنشأ فريقاً", en: "created a team" },
  team_changed: { ar: "عدّل فريقاً", en: "changed a team" },
  settings_changed: { ar: "غيّر الإعدادات", en: "changed the settings" },
  login_failed: { ar: "محاولة دخول خاطئة", en: "failed sign-in" },
  login_locked: { ar: "قُفل حساب", en: "account locked" },
  project_created: { ar: "أنشأ مشروعاً", en: "created a project" },
  project_pm_changed: { ar: "غيّر مدير القسم المسؤول عن مشروع", en: "changed a project's department manager" },
  announcement_deleted: { ar: "حذف إعلاناً", en: "removed an announcement" },
  criteria_changed: { ar: "غيّر معايير التقييم", en: "changed the review criteria" },
  criteria_approved: { ar: "اعتمد معايير التقييم", en: "approved the review criteria" },
  review_finalized: { ar: "اعتمد تقييم أداء", en: "made a review final" },
  picture_removed: { ar: "أزال صورة شخصية", en: "removed a profile picture" },
  session_ended: { ar: "أنهى جلسة دخول", en: "ended a sign-in session" },
  sessions_ended: { ar: "أخرج حساباً من كل الأجهزة", en: "signed an account out everywhere" },
  users_imported: { ar: "استورد حسابات", en: "imported accounts" },
  rating_changed: { ar: "عدّل تقييماً سريعاً كتبه غيره", en: "changed someone else's quick rating" },
  rating_deleted: { ar: "حذف تقييماً سريعاً", en: "removed a quick rating" },
  report_archived: { ar: "أضاف تقريراً إلى الأرشيف", en: "added a report to the archive" },
  report_archive_deleted: { ar: "حذف تقريراً من الأرشيف", en: "deleted a report from the archive" },
  report_archive_restored: { ar: "أعاد تقريراً محذوفاً إلى الأرشيف", en: "restored a report to the archive" },
  ai_key_created: { ar: "أنشأ مفتاحاً لمساعد ذكي", en: "made a key for an AI assistant" },
  ai_key_revoked: { ar: "ألغى مفتاح مساعد ذكي", en: "revoked an AI assistant's key" },
};

/** The kind of an action: the part of the platform it is about. The admin page shows it as a small coloured label. */
export const ACTION_KIND: Record<AuditAction, AuditKind> = {
  user_created: "account",
  user_changed: "account",
  user_stopped: "account",
  user_restarted: "account",
  user_deleted: "account",
  user_unlocked: "account",
  team_created: "team",
  team_changed: "team",
  settings_changed: "settings",
  login_failed: "signin",
  login_locked: "signin",
  project_created: "project",
  project_pm_changed: "project",
  announcement_deleted: "announcement",
  criteria_changed: "review",
  criteria_approved: "review",
  review_finalized: "review",
  picture_removed: "account",
  session_ended: "signin",
  sessions_ended: "signin",
  users_imported: "account",
  rating_changed: "review",
  rating_deleted: "review",
  report_archived: "report",
  report_archive_deleted: "report",
  report_archive_restored: "report",
  ai_key_created: "account",
  ai_key_revoked: "account",
};

/** Each kind in words, with its colour family (sign-in trouble is the red one). */
export const KIND_WORDS: Record<AuditKind, { ar: string; en: string; tone: StatusTone }> = {
  account: { ar: "حساب", en: "Account", tone: "todo" },
  team: { ar: "فريق", en: "Team", tone: "testing" },
  settings: { ar: "إعدادات", en: "Settings", tone: "new" },
  signin: { ar: "دخول", en: "Sign-in", tone: "blocked" },
  project: { ar: "مشروع", en: "Project", tone: "progress" },
  announcement: { ar: "إعلان", en: "Announcement", tone: "review" },
  review: { ar: "تقييم", en: "Review", tone: "done" },
  report: { ar: "تقرير", en: "Report", tone: "progress" },
};

/**
 * An action in words. The server may write an action this version of the site doesn't know yet (it is updated on its
 * own): that line still shows, with the action's key, instead of breaking the page. Read the words of a line that came
 * from the server only through here and kindWords, never straight from the lists above.
 */
export const actionWords = (action: string): { ar: string; en: string } =>
  ACTION_WORDS[action as AuditAction] ?? { ar: `عملية أخرى (${action})`, en: `other action (${action})` };

const TARGETS: Record<AuditTarget, true> = { user: true, team: true, settings: true, project: true, announcement: true, criteria: true, review: true, login: true, import: true, report_archive: true, ai_key: true };
/** Whether the site can tell a line: one with an unknown action about a kind of thing the site doesn't have is left out. */
export const canTell = (e: AuditEntry) => e.action in ACTION_WORDS || e.target.type in TARGETS;

/** An action's kind in words, with its colour; "Other" for an action this version of the site doesn't know. */
export const kindWords = (action: string): { ar: string; en: string; tone: StatusTone } =>
  KIND_WORDS[ACTION_KIND[action as AuditAction]] ?? { ar: "أخرى", en: "Other", tone: "new" };

/**
 * Where an audit line's subject opens (the admin overview and the audit log link it): its own page, or the admin tab
 * that holds it. A review or a sign-in has no page of its own: no link.
 */
export function targetHref(target: { type: string; id?: number }): string | undefined {
  switch (target.type) {
    case "project":
      return target.id ? `/projects/${target.id}` : "/";
    case "announcement":
      return target.id ? `/announcements/${target.id}` : "/announcements";
    case "criteria":
      return "/performance/criteria";
    case "user":
      return "/admin?tab=users";
    case "team":
      // A team has its own page (its members and ratings); a line without an id opens the admin's teams tab.
      return target.id ? `/teams/${target.id}` : "/admin?tab=teams";
    case "settings":
      return "/admin?tab=settings";
    case "import":
      return "/admin/import";
    case "ai_key":
      return "/integrations?tab=all";
    case "report_archive":
      return "/reports";
    default:
      return undefined;
  }
}
