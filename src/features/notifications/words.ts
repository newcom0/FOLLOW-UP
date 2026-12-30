// What each notification says, where a click on it goes, and the names of the kinds for the preferences.
import type { User } from "@/shared/api/types";
import { profileHref } from "@/shared/lib/people";
import type { Fmt } from "@/shared/lib/i18n";
import { daysBetween, today } from "@/shared/lib/utils";
import type { Notification, NotificationKind } from "./types";

/** Bug statuses in Arabic, for the notification sentences (the bugs feature has its own full labels). */
const bugStatusAr: Record<string, string> = {
  reported: "مُسجّلة",
  assigned: "مُسندة",
  fixing: "قيد الإصلاح",
  testing: "قيد الاختبار",
  reopened: "أُعيدت للمطور",
  closed: "مغلقة",
};

/** The five steps of a team rating (the same words as the ratings feature's SCORE_WORDS), for the sentence. */
const scoreWords: Record<string, [string, string]> = {
  "1": ["ضعيف", "Poor"],
  "2": ["مقبول", "Fair"],
  "3": ["جيد", "Good"],
  "4": ["جيد جداً", "Very good"],
  "5": ["ممتاز", "Excellent"],
};

/** The kinds as people see them in the preferences, with a short explanation. */
export const KIND_WORDS: Record<NotificationKind, { ar: string; en: string; hint_ar: string; hint_en: string }> = {
  task_assigned: { ar: "إسناد مهمة إليك", en: "A task is given to you", hint_ar: "عند إسناد مهمة جديدة إليك.", hint_en: "When a task is assigned to you." },
  task_status: { ar: "تغيير حالة مهمة", en: "A task's status changes", hint_ar: "مهامك، ومهام مشاريعك إن كنت مديرها.", hint_en: "Your tasks, and your projects' tasks if you manage them." },
  task_comment: { ar: "تعليق جديد", en: "A new comment", hint_ar: "على مهام مشاريعك، والمهام التي أنشأتها أو علّقت عليها.", hint_en: "On your projects' tasks, and tasks you made or commented on." },
  task_mention: { ar: "ذكر اسمك في تعليق", en: "You're mentioned in a comment", hint_ar: "عند ذكرك بـ @ في تعليق على مهمة.", hint_en: "When someone writes @ and your name in a task's comment." },
  task_due_changed: { ar: "تغيير موعد التسليم", en: "A due date changes", hint_ar: "عند تغيير موعد تسليم مهمة مسندة إليك.", hint_en: "When the due date of your task changes." },
  task_due_soon: { ar: "اقتراب موعد التسليم", en: "A due date is near", hint_ar: "قبل موعد التسليم بيوم، ويوم التسليم.", hint_en: "The day before, and on the day." },
  task_overdue: { ar: "تجاوز موعد التسليم", en: "A task is late", hint_ar: "عند تجاوز مهمتك موعد تسليمها.", hint_en: "When your task passes its due date." },
  approval_requested: { ar: "طلب اعتماد إكمال", en: "Approval is requested", hint_ar: "لمدير القسم وقادة الفرق فيه.", hint_en: "For the project's manager and team leaders." },
  github_pr_merged: { ar: "دمج طلب سحب مرتبط بمهمتك", en: "A PR for your task is merged", hint_ar: "عند دمج طلب سحب في GitHub يذكر مهمتك، لتنقلها.", hint_en: "When a GitHub pull request that mentions your task is merged, so you can move it." },
  team_joined: { ar: "انضمامك إلى فريق", en: "You join a team", hint_ar: "عند إضافتك إلى فريق أو جعلك قائده.", hint_en: "When you are put in a team or made its leader." },
  account_locked: { ar: "قفل حساب", en: "An account is locked", hint_ar: "للمسؤول: عند قفل حساب بعد محاولات دخول خاطئة.", hint_en: "For the admin: when an account locks after wrong passwords." },
  review_final: { ar: "تقييم أدائك", en: "Your performance review", hint_ar: "عند اعتماد تقييم لأدائك.", hint_en: "When a review of your work is made final." },
  watch_task_created: { ar: "مهمة جديدة في مشروع تراقبه", en: "A new task in a project you watch", hint_ar: "عند تشغيلك Overwatch في مشروع.", hint_en: "When you turned Overwatch on in a project." },
  watch_task_done: { ar: "إنجاز مهمة في مشروع تراقبه", en: "A task done in a project you watch", hint_ar: "عند تشغيلك Overwatch في مشروع.", hint_en: "When you turned Overwatch on in a project." },
  daily_checkin: { ar: "تذكير الصباح بالمهام", en: "The morning task reminder", hint_ar: "كل يوم الساعة 10 لمن في مشروع مفتوح.", hint_en: "Every day at 10 for people in an open project." },
  dependency_done: { ar: "انتهاء ما تنتظره مهمتك", en: "A task yours waits for is done", hint_ar: "عند إنجاز آخر مهمة كانت مهمتك تنتظرها.", hint_en: "When the last task yours was waiting for is done." },
  approval_decided: { ar: "قرار الاعتماد", en: "Approval is decided", hint_ar: "عند اعتماد إكمال مهمة طلبتَه أو إرجاعها.", hint_en: "When a completion you asked for is approved or sent back." },
  project_added: { ar: "إضافتك إلى مشروع", en: "You're added to a project", hint_ar: "عند إضافتك إلى أعضاء مشروع.", hint_en: "When you become a project member." },
  project_pm: { ar: "تغيير مدير القسم", en: "A project's manager changes", hint_ar: "لكل أعضاء المشروع.", hint_en: "For all the project's members." },
  chat_mention: { ar: "ذكر اسمك في محادثة", en: "You're mentioned in a chat", hint_ar: "عند ذكرك بـ @ في محادثة.", hint_en: "When someone writes @ and your name." },
  bug_reported: { ar: "تسجيل مشكلة برمجية", en: "A bug is reported", hint_ar: "لمدير القسم وقادة الفرق فيه.", hint_en: "For the project's manager and team leaders." },
  bug_assigned: { ar: "إسناد مشكلة إليك", en: "A bug is given to you", hint_ar: "عند تحويل مشكلة إليك لإصلاحها.", hint_en: "When a bug is given to you to fix." },
  bug_status: { ar: "تغيير حالة مشكلة", en: "A bug's status changes", hint_ar: "لمن سجّلها والمطور ومدير القسم.", hint_en: "For its reporter, developer and department manager." },
  bug_late: { ar: "تأخر إصلاح مشكلة", en: "A bug fix is late", hint_ar: "للمطور ومدير القسم بعد الموعد المتوقع.", hint_en: "For the developer and the department manager, after the expected day." },
  announcement: { ar: "إعلان جديد من الإدارة", en: "A new announcement", hint_ar: "عند نشر إعلان لكل الشركة.", hint_en: "When the management posts one for everyone." },
  note_sent: { ar: "وارد من المتابعة والطلبات", en: "Notes and requests sent to you", hint_ar: "عند إرسال تقرير أو ملاحظة أو مشكلة إليك، أو طلب ينتظر مسؤول المتابعة.", hint_en: "When a report, feedback or a problem is sent to you, or a request waits for the monitoring officer." },
  note_comment: { ar: "تعليق على طلب", en: "A comment on a request", hint_ar: "بين مسؤول المتابعة والمدير التنفيذي، على الطلبات.", hint_en: "Between the monitoring officer and the CEO, on requests." },
  note_answered: { ar: "رد على ما أرسلته", en: "An answer to what you sent", hint_ar: "عند رد المدير التنفيذي أو مسؤول المتابعة على ما أرسلته.", hint_en: "When the CEO or the monitoring officer answers what you sent." },
  person_rated: { ar: "تقييم سريع لك", en: "A quick rating of you", hint_ar: "عند تقييمك تقييماً سريعاً غير خاص.", hint_en: "When someone gives you a quick rating that isn't private." },
  rating_given: { ar: "تقييمات مسؤولة المتابعة", en: "Monitoring's ratings", hint_ar: "للمدير التنفيذي: كل تقييم سريع تعطيه مسؤولة المتابعة لفريق أو شخص.", hint_en: "For the CEO: every quick rating the monitoring officer gives a team or a person." },
  team_rated: { ar: "تقييم فريقك", en: "Your team is rated", hint_ar: "لقائد الفريق: عند تقييم فريقه تقييماً غير خاص.", hint_en: "For the team leader: when their team gets a rating that isn't private." },
  project_plan: { ar: "تغيير خطة مشروع", en: "A project's plan changes", hint_ar: "عند تغيير مواعيد مشروع أنت فيه.", hint_en: "When the dates of your project change." },
  birthday_soon: { ar: "عيد ميلاد بعد أسبوع", en: "A birthday in a week", hint_ar: "للمتابعة والمدير التنفيذي: قبل عيد ميلاد أحد الزملاء بأسبوع.", hint_en: "For monitoring and the CEO: a week before a colleague's birthday." },
  birthday_today: { ar: "عيد ميلاد اليوم", en: "A birthday today", hint_ar: "للمتابعة والمدير التنفيذي: صباح يوم عيد ميلاد أحد الزملاء.", hint_en: "For monitoring and the CEO: on the morning of a colleague's birthday." },
};

/** The notification in one sentence, in the person's language: "أحمد كريم أسند إليك TSK-118". */
export function notificationText(n: Notification, fmt: Fmt, people: Map<number, User>) {
  const { tr, lang, day } = fmt;
  const nameOf = (id?: number | string) => {
    const u = id === undefined ? undefined : people.get(Number(id));
    return u ? (lang === "en" && u.name_en ? u.name_en : u.name) : tr("أحدهم", "Someone");
  };
  const who = nameOf(n.actor_id);
  const d = n.data;
  const task = `${d.task_code ?? ""}`;
  const project = (lang === "en" && d.project_name_en) || d.project_name || "";

  switch (n.kind) {
    case "task_assigned":
      return tr(`${who} أسند إليك ${task}`, `${who} gave you ${task}`);
    case "task_status":
      return tr(`${who} نقل ${task} إلى «${d.status ?? "-"}»`, `${who} moved ${task} to "${d.status_en ?? d.status ?? "-"}"`);
    case "task_comment":
      // d.note = the start of the comment.
      return d.note ? tr(`${who} علّق على ${task}: «${d.note}»`, `${who} commented on ${task}: "${d.note}"`) : tr(`${who} علّق على ${task}`, `${who} commented on ${task}`);
    case "task_mention":
      return d.note ? tr(`${who} ذكرك في تعليق على ${task}: «${d.note}»`, `${who} mentioned you on ${task}: "${d.note}"`) : tr(`${who} ذكرك في تعليق على ${task}`, `${who} mentioned you on ${task}`);
    case "task_due_changed":
      return d.due ? tr(`${who} غيّر موعد تسليم ${task} إلى ${day(d.due)}`, `${who} moved ${task}'s due date to ${day(d.due)}`) : tr(`${who} أزال موعد تسليم ${task}`, `${who} removed ${task}'s due date`);
    case "task_due_soon":
      // Counted from today, so an old reminder still says the truth ("today", "1 day late"…).
      return d.due ? tr(`موعد تسليم ${task}: ${fmt.due(daysBetween(today(), d.due))}`, `${task} is due ${fmt.due(daysBetween(today(), d.due))}`) : tr(`اقترب موعد تسليم ${task}`, `${task} is due soon`);
    case "task_overdue":
      return tr(`تجاوزت ${task} موعد تسليمها`, `${task} is past its due date`);
    case "approval_requested":
      return tr(`${who} طلب اعتماد إكمال ${task}`, `${who} asks you to approve ${task} as done`);
    case "approval_decided":
      return d.decision === "rejected"
        ? tr(`${who} أرجع ${task} ولم يعتمد إكمالها`, `${who} sent ${task} back`)
        : tr(`${who} اعتمد إكمال ${task}`, `${who} approved ${task} as done`);
    case "project_added":
      return tr(`${who} أضافك إلى مشروع ${project}`, `${who} added you to ${project}`);
    case "project_pm":
      return tr(`${who} سلّم إدارة ${project} إلى ${nameOf(d.pm_id)}`, `${who} handed ${project} to ${nameOf(d.pm_id)}`);
    case "github_pr_merged":
      // d.note = the pull request ("aljadreyah/booking-web #41").
      return tr(`دُمج طلب السحب ${d.note ?? "-"} المرتبط بـ ${task}: هل تنقل المهمة؟`, `${d.note ?? "-"} for ${task} was merged: move the task?`);
    case "team_joined":
      // d.note = the team's name.
      return tr(`${who} أضافك إلى «${d.note ?? "-"}»`, `${who} put you in "${d.note ?? "-"}"`);
    case "account_locked":
      // d.note = the locked person's name.
      return tr(`قُفل حساب ${d.note ?? "-"} بعد محاولات دخول خاطئة`, `${d.note ?? "-"}'s account locked after wrong passwords`);
    case "review_final":
      // d.note = the review's period.
      return tr(`${who} اعتمد تقييم أدائك للفترة ${d.note ?? ""}`, `${who} made your performance review final (${d.note ?? ""})`);
    case "watch_task_created":
      return tr(`${who} أضاف ${task} في ${project}`, `${who} added ${task} in ${project}`);
    case "watch_task_done":
      return tr(`${who} أنجز ${task} في ${project}`, `${who} finished ${task} in ${project}`);
    case "daily_checkin":
      // d.note = how many open projects the person is in.
      return tr(`صباح الخير: راجع مهامك في مشاريعك المفتوحة (${d.note ?? "-"}) وأضف ما استجدّ منها`, `Good morning: check your tasks in your open projects (${d.note ?? "-"}) and add the new ones`);
    case "dependency_done":
      // d.note = the task that was finished; the notification is about the task that can go on now.
      return tr(`أُنجزت ${d.note ?? "-"}، ويمكن متابعة ${task}`, `${d.note ?? "-"} is done: ${task} can go on`);
    case "chat_mention":
      return tr(`${who} ذكرك في محادثة`, `${who} mentioned you in a chat`);
    case "bug_reported":
      return tr(`${who} سجّل مشكلة: ${d.bug_code ?? ""}`, `${who} reported a bug: ${d.bug_code ?? ""}`);
    case "bug_assigned":
      return tr(`${who} حوّل إليك المشكلة ${d.bug_code ?? ""}`, `${who} gave you ${d.bug_code ?? ""}`);
    case "bug_status":
      return tr(`${who} نقل ${d.bug_code ?? ""} إلى «${bugStatusAr[d.bug_status ?? ""] ?? d.bug_status ?? "-"}»`, `${who} moved ${d.bug_code ?? ""} to "${d.bug_status ?? "-"}"`);
    case "bug_late":
      return tr(`تأخر إصلاح ${d.bug_code ?? ""} عن موعده`, `${d.bug_code ?? ""} is past its expected fix day`);
    case "announcement":
      return tr(`${who} نشر إعلاناً: ${d.title ?? ""}`, `${who} posted an announcement: ${d.title ?? ""}`);
    case "note_sent":
      return tr(`${who} أرسل إليك: ${d.title ?? ""}`, `${who} sent you: ${d.title ?? ""}`);
    case "note_answered":
      return tr(`${who} ردّ على: ${d.title ?? ""}`, `${who} answered: ${d.title ?? ""}`);
    case "note_comment":
      return tr(`${who} علّق على الطلب: ${d.title ?? ""}`, `${who} commented on the request: ${d.title ?? ""}`);
    case "person_rated": {
      const [ar, en] = scoreWords[d.score ?? ""] ?? ["-", "-"];
      return tr(`${who} قيّمك تقييماً سريعاً: ${ar} (${d.score ?? "-"} من 5)`, `${who} gave you a quick rating: ${en} (${d.score ?? "-"} of 5)`);
    }
    case "rating_given": {
      // To the CEO: what the monitoring officer rated, with how many stars.
      const what = d.team_name ? `«${(lang === "en" && d.team_name_en) || d.team_name}»` : (lang === "en" && d.person_name_en) || d.person_name || "-";
      const stars = "★".repeat(Number(d.score) || 0);
      return tr(`${who} قيّمت ${what}: ${stars} (${d.score ?? "-"} من 5)`, `${who} rated ${what}: ${stars} (${d.score ?? "-"} of 5)`);
    }
    case "team_rated": {
      const team = (lang === "en" && d.team_name_en) || d.team_name || "-";
      const [ar, en] = scoreWords[d.score ?? ""] ?? ["-", "-"];
      return tr(`${who} قيّم «${team}»: ${ar} (${d.score ?? "-"} من 5)`, `${who} rated "${team}": ${en} (${d.score ?? "-"} of 5)`);
    }
    case "birthday_soon":
    case "birthday_today": {
      // d.due = the birthday's day that year. Counted from today, so an old reminder still says the truth.
      const name = (lang === "en" && d.person_name_en) || d.person_name || "-";
      const left = d.due ? daysBetween(today(), d.due) : 0;
      if (left === 0) return tr(`اليوم عيد ميلاد ${name}`, `Today is ${name}'s birthday`);
      if (left < 0) return tr(`كان عيد ميلاد ${name} في ${day(d.due)}`, `${name}'s birthday was on ${day(d.due)}`);
      const when = left === 7 ? tr("بعد أسبوع", "in a week") : fmt.due(left);
      return tr(`عيد ميلاد ${name} ${when} (${day(d.due)})`, `${name}'s birthday is ${when} (${day(d.due)})`);
    }
    case "project_plan":
      return tr(`${who} غيّر خطة ${project}: موعد الانتهاء المتوقع ${d.due ? day(d.due) : "-"}`, `${who} changed ${project}'s plan: expected end ${d.due ? day(d.due) : "-"}`);
  }
}

/** A second, smaller line: the task's or bug's title, or a reason, when there is one. */
export function notificationDetail(n: Notification) {
  // The morning reminder's note is a count, already in its sentence.
  if (n.kind === "daily_checkin") return undefined;
  // A dash alone is no words (a rating without a reason, features/ratings/api.ts).
  return (n.data.note !== "—" && n.data.note) || n.data.task_title || n.data.bug_title || undefined;
}

/**
 * Where a click on the notification goes: its task, its announcement, else its project. A birthday opens the person's
 * profile, or the birthdays card on the dashboard when nobody knows them any more.
 */
export function notificationLink(n: Notification, viewer?: Pick<User, "id" | "role" | "team_id">, people?: Map<number, User>) {
  if (n.kind === "birthday_soon" || n.kind === "birthday_today") {
    const person = n.data.person_id ? people?.get(n.data.person_id) : undefined;
    return person ? profileHref(person.id) : "/dashboard#birthdays-title";
  }
  // The morning reminder: the people who follow every project go to the projects, the others to their tasks.
  if (n.kind === "daily_checkin") return viewer && (viewer.role === "ceo" || viewer.role === "monitor") ? "/" : "/my-tasks";
  if (n.task_id) return `/tasks/${n.task_id}`;
  if (n.announcement_id) return `/announcements/${n.announcement_id}`;
  if (n.bug_id) return `/bugs/${n.bug_id}`;
  if (n.chat_key) return `/chat/${n.chat_key}`;
  // A final review is about the person told: it opens their own performance page.
  if (n.kind === "review_final") return `/performance/${n.user_id}`;
  // A request waiting for the monitoring officer opens her queue; a note sent to me opens what I received.
  if (n.kind === "note_sent") return n.data.queue === "monitor" ? "/monitoring?show=requests" : n.data.queue === "received" ? "/requests?tab=received" : "/inbox";
  if (n.kind === "note_answered") return n.data.queue === "monitor" ? "/monitoring?show=requests" : n.data.note_kind === "request" ? "/requests" : "/monitoring";
  // A comment on a request: the CEO reads it in her inbox, the monitoring officer in her requests.
  if (n.kind === "note_comment") return n.data.queue === "monitor" ? "/monitoring?show=requests" : "/inbox";
  if (n.kind === "account_locked") return "/admin/security#locked";
  if (n.kind === "person_rated") return `/performance/${n.user_id}#ratings`;
  if ((n.kind === "team_rated" || n.kind === "team_joined") && n.team_id) return `/teams/${n.team_id}`;
  // The monitoring officer's rating, to the CEO: the ratings of that team or person.
  if (n.kind === "rating_given") return n.team_id ? `/teams/${n.team_id}#ratings` : n.data.person_id ? `/performance/${n.data.person_id}#ratings` : "/teams";
  // An older "you joined a team" without the team: the teams page, never a dead end.
  if (n.kind === "team_joined") return "/teams";
  if (n.project_id) return `/projects/${n.project_id}`;
  return "/notifications";
}

/**
 * A notification's own button, under its row (Yasser, 21 December 2026): the CEO answered a request the monitoring
 * officer forwarded, so she sends the answer to the person who asked straight from the notification. With the request's
 * id the link opens the "send it on" window; without it (an older notification) it opens her requests.
 */
export function notificationAction(n: Notification): { ar: string; en: string; href: string } | null {
  if (n.kind !== "note_answered" || n.data.queue !== "monitor") return null;
  const href = n.data.note_id ? `/monitoring?show=requests&return=${n.data.note_id}` : "/monitoring?show=requests";
  return { ar: "أرسل الرد إلى صاحب الطلب", en: "Send the answer to the person who asked", href };
}
