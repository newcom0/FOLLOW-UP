// The demo data: the SAME people and projects as the web demo (the web's src/mock/seed.ts), so a demo on the phone
// and on the computer tell the same story. Invented names only, never real data. Only demo builds load this folder.
// Task counts are written out here until the board screen brings the demo's tasks over.
import type { ProjectSummary } from "@/features/projects/types";
import type { User } from "@/shared/api/types";
import { today } from "~/shared/lib/dates";

export const DEMO_PASSWORD = "123456";

export function seedUsers(): User[] {
  return [
    { id: 1, name: "مريم العبيدي", name_en: "Maryam Al-Obaidi", email: "ceo@demo.test", role: "ceo", title: "المديرة التنفيذية", active: true },
    { id: 2, name: "أحمد كريم", name_en: "Ahmed Kareem", email: "pm@demo.test", role: "pm", title: "مدير القسم", active: true },
    { id: 3, name: "هدى ناصر", name_en: "Huda Nasser", email: "monitor@demo.test", role: "monitor", title: "مسؤولة المتابعة والتقييم", active: true },
    { id: 4, name: "مصطفى جواد", name_en: "Mustafa Jawad", email: "lead@demo.test", role: "lead", title: "قائد فريق التطوير", team_id: 1, active: true },
    { id: 5, name: "سارة علي", name_en: "Sara Ali", email: "employee@demo.test", role: "employee", title: "مطورة واجهات", team_id: 1, active: true },
    { id: 6, name: "علي حسين", name_en: "Ali Hussein", email: "ali@demo.test", role: "employee", title: "مطور خوادم", team_id: 1, active: true },
    { id: 7, name: "زينب فاضل", name_en: "Zainab Fadhil", email: "zainab@demo.test", role: "employee", title: "مختبِرة جودة", team_id: 1, active: true },
    { id: 8, name: "حسن رعد", name_en: "Hassan Raad", email: "admin@demo.test", role: "admin", title: "مسؤول النظام", active: true },
  ];
}

export function seedProjects(now = new Date()): ProjectSummary[] {
  const d = (offset: number) => today(offset, now);
  const base = { statuses: [], phases: [], created_by: 1 };
  return [
    {
      ...base, id: 1, code: "PRJ-1", name: "منصة الحجز الإلكتروني", name_en: "Online booking platform",
      description: "منصة يحجز منها العملاء مواعيدهم ويتابعونها، مع لوحة للموظفين.",
      pm_id: 2, member_ids: [2, 4, 5, 6, 7], start: d(-40), end: d(25), state: "active", priority: "high", uses_sprints: true,
      tasks_total: 12, tasks_done: 5, tasks_late: 2, tasks_blocked: 1,
    },
    {
      ...base, id: 2, code: "PRJ-2", name: "تطبيق المبيعات", name_en: "Sales app",
      description: "تطبيق لمندوبي المبيعات لتسجيل الطلبات والزيارات.",
      pm_id: 2, member_ids: [2, 4, 6], start: d(-20), end: d(50), state: "active", priority: "medium", uses_sprints: false,
      tasks_total: 4, tasks_done: 1, tasks_late: 0, tasks_blocked: 0,
    },
    {
      ...base, id: 3, code: "PRJ-3", name: "حملة التسويق الشتوية", name_en: "Winter marketing campaign",
      description: "حملة إعلانية للموسم الشتوي، دون مراحل ولا دورات.",
      pm_id: 2, member_ids: [2, 7], start: d(5), end: d(45), state: "planned", priority: "low", uses_sprints: false, created_by: 3,
      tasks_total: 2, tasks_done: 0, tasks_late: 0, tasks_blocked: 0,
    },
    {
      ...base, id: 4, code: "PRJ-4", name: "بوابة الموظفين", name_en: "Staff portal",
      description: "بوابة داخلية يطلب منها الموظفون الإجازات ويتابعون طلباتهم. انتهت وسُلّمت.",
      pm_id: 2, member_ids: [2, 4, 6], start: d(-120), end: d(-30), state: "done", priority: "medium", uses_sprints: false,
      tasks_total: 3, tasks_done: 3, tasks_late: 0, tasks_blocked: 0,
    },
  ];
}
