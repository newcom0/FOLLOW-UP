import {
  ArrowDown,
  ArrowUp,
  Bug,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  FolderKanban,
  History,
  Inbox,
  type LucideIcon,
  Megaphone,
  MessagesSquare,
  PieChart,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
  TrendingUp,
  UsersRound,
} from "lucide-react";
import Link from "next/link";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Announcement } from "@/features/announcements";
import type { MonitorNote } from "@/features/monitoring";
import type { User } from "@/shared/api/types";
import { boardHref } from "@/shared/lib/board-link";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { Button, Dialog } from "@/shared/ui";
import type { totals } from "../compute";
import { DESK_KEYS, deskChoice, moveKey, nearestTo, type DeskKey } from "../desk";
import type { Overview } from "../types";

const DESK_KEY = "p3.ceo.desk";

/** One part of a card's bar, and its line under the bar. */
interface Part {
  label: string;
  value: number;
  /** The colour of its part (a status colour). */
  color: string;
}

/** One line of the panel under the card in front: something that waits there, and where it opens. */
interface Item {
  title: string;
  meta?: string;
  href: string;
  alert?: boolean;
}

/** One folder card: a page he runs, with its live numbers. */
interface Card {
  key: DeskKey;
  title: string;
  sub: string;
  href: string;
  Icon: LucideIcon;
  /** Two small labels at the top end (the reference's "Design · Full time"). */
  tags: string[];
  stats: { label: string; value: string; alert?: boolean }[];
  parts: Part[];
  items: Item[];
  /** What the panel says when there is nothing waiting. */
  empty: string;
}

const COLORS = {
  done: "var(--st-done-ink)",
  progress: "var(--st-progress-ink)",
  review: "var(--st-review-ink)",
  blocked: "var(--st-blocked-ink)",
  todo: "var(--st-todo-ink)",
  testing: "var(--st-testing-ink)",
};

/**
 * The CEO's quick management (the client, 7 December 2026: "make the CEO account administrative … something to scroll
 * and choose the pages he needs", after a Team Productivity design): a strip of folder cards, one per page he runs,
 * each with its live numbers and a bar in four parts. The card in the middle is in front (bigger, raised), and the panel
 * under it lists what waits there. The strip scrolls with the mouse wheel, by dragging, by swiping, or with the arrow
 * keys; a press on a card brings it to the front, a press on the card in front opens its page. "Choose your pages"
 * picks which cards show and their order (kept in this browser). Our colours and words, not the reference's.
 */
export function CeoDesk({ o, t, users, announcements, inbox }: { o: Overview; t: ReturnType<typeof totals>; users: User[]; announcements: Announcement[]; inbox: MonitorNote[] }) {
  const { tr, lang, num, pct, day } = useFmt();
  const rtl = lang === "ar";
  const [keys, setKeysState] = useState<DeskKey[]>(() => {
    try {
      return deskChoice(JSON.parse(localStorage.getItem(DESK_KEY) ?? "null"));
    } catch {
      return deskChoice(null);
    }
  });
  const setKeys = (next: DeskKey[]) => {
    setKeysState(next);
    try {
      localStorage.setItem(DESK_KEY, JSON.stringify(next));
    } catch {}
  };
  const [choosing, setChoosing] = useState(false);

  const nameOf = useCallback((id: number) => {
    const u = users.find((x) => x.id === id);
    return u ? (lang === "en" && u.name_en ? u.name_en : u.name) : "-";
  }, [users, lang]);
  const projectName = useCallback((p: { name: string; name_en?: string }) => (lang === "en" && p.name_en ? p.name_en : p.name), [lang]);

  // ---- every card's numbers, from what the dashboard already loaded ----
  const cards = useMemo<Record<DeskKey, Card>>(() => {
    const running = o.projects.filter((p) => p.state !== "done");
    const done = o.projects.filter((p) => p.state === "done");
    const tk = t.tasks;
    const inWork = Math.max(0, tk.left - tk.late - tk.blocked);
    const waiting = inbox.filter((n) => n.ceo_state === "new");
    const kindCount = (k: MonitorNote["kind"]) => inbox.filter((n) => n.kind === k).length;
    const people = o.people;
    const sum = (f: (p: (typeof people)[number]) => number) => people.reduce((s, p) => s + f(p), 0);
    const active = users.filter((u) => u.active).length;
    const seen = announcements.reduce((s, a) => s + a.seen_count, 0);
    const audience = announcements.reduce((s, a) => s + a.audience_count, 0);
    const kindWord: Record<MonitorNote["kind"], [string, string]> = { report: ["تقرير", "Report"], feedback: ["ملاحظة", "Feedback"], problem: ["مشكلة", "Problem"], request: ["طلب", "Request"] };

    return {
      projects: {
        key: "projects",
        title: tr("المشاريع", "Projects"),
        sub: tr("ما يجري الآن", "What's running now"),
        href: "/",
        Icon: FolderKanban,
        tags: [tr(`${num(running.length)} جارية`, `${running.length} running`), tr(`الإنجاز ${pct(t.ratio)}`, `${pct(t.ratio)} done`)],
        stats: [
          { label: tr("نشطة", "Active"), value: num(t.projects.active) },
          { label: tr("مهام متأخرة", "Late tasks"), value: num(tk.late), alert: tk.late > 0 },
          { label: tr("متوقفة", "Blocked"), value: num(tk.blocked), alert: tk.blocked > 0 },
        ],
        parts: [
          { label: tr("منجزة", "Done"), value: tk.done, color: COLORS.done },
          { label: tr("قيد العمل", "In work"), value: inWork, color: COLORS.progress },
          { label: tr("متأخرة", "Late"), value: tk.late, color: COLORS.review },
          { label: tr("متوقفة", "Blocked"), value: tk.blocked, color: COLORS.blocked },
        ],
        items: [...running]
          .sort((a, b) => b.late + b.blocked - (a.late + a.blocked))
          .slice(0, 4)
          .map((p) => ({
            title: projectName(p),
            meta: p.late + p.blocked ? tr(`متأخرة ${num(p.late)} · متوقفة ${num(p.blocked)}`, `${p.late} late · ${p.blocked} blocked`) : tr(`الإنجاز ${pct(p.ratio)} من ${pct(p.planned_ratio)}`, `${pct(p.ratio)} of ${pct(p.planned_ratio)} planned`),
            href: p.late + p.blocked ? boardHref(p.id, { show: p.late ? "late" : "blocked" }) : boardHref(p.id),
            alert: p.late + p.blocked > 0,
          })),
        empty: tr("لا مشاريع جارية.", "No running projects."),
      },
      inbox: {
        key: "inbox",
        title: tr("ملاحظات المتابعة", "Monitoring notes"),
        sub: tr("من المتابعة والموظفين", "From monitoring and staff"),
        href: "/inbox",
        Icon: Inbox,
        tags: [tr(`${num(waiting.length)} جديدة`, `${waiting.length} new`), tr(`${num(inbox.length)} في المجموع`, `${inbox.length} in all`)],
        stats: [
          { label: tr("جديدة", "New"), value: num(waiting.length), alert: waiting.length > 0 },
          { label: tr("طلبات", "Requests"), value: num(kindCount("request")) },
          { label: tr("تقارير", "Reports"), value: num(kindCount("report")) },
        ],
        parts: [
          { label: tr("تقارير", "Reports"), value: kindCount("report"), color: COLORS.testing },
          { label: tr("ملاحظات", "Feedback"), value: kindCount("feedback"), color: COLORS.done },
          { label: tr("مشكلات", "Problems"), value: kindCount("problem"), color: COLORS.blocked },
          { label: tr("طلبات", "Requests"), value: kindCount("request"), color: COLORS.review },
        ],
        items: waiting.slice(0, 4).map((n) => ({ title: n.title, meta: tr(...kindWord[n.kind]), href: "/inbox", alert: n.kind === "problem" })),
        empty: tr("لا شيء جديد في ملاحظات المتابعة.", "No new monitoring notes."),
      },
      reports: {
        key: "reports",
        title: tr("التقارير", "Reports"),
        sub: tr("المشاريع والفرق والدورات", "Projects, teams and sprints"),
        href: "/reports",
        Icon: PieChart,
        tags: [tr(`حتى ${day(o.today)}`, `To ${day(o.today)}`), tr("CSV", "CSV")],
        stats: [
          { label: tr("مشاريع", "Projects"), value: num(o.projects.length) },
          { label: tr("أشخاص", "People"), value: num(people.length) },
          { label: tr("دورات", "Sprints"), value: num(o.sprints.length) },
        ],
        parts: [
          { label: tr("نشطة", "Active"), value: t.projects.active, color: COLORS.progress },
          { label: tr("مخطط لها", "Planned"), value: t.projects.planned, color: COLORS.todo },
          { label: tr("متوقفة", "Paused"), value: t.projects.paused, color: COLORS.blocked },
          { label: tr("مكتملة", "Done"), value: t.projects.done, color: COLORS.done },
        ],
        items: t.attention.slice(0, 4).map((p) => ({
          title: projectName(p),
          meta: p.overdue ? tr("تجاوز موعد انتهائه", "Past its end") : tr(`${pct(p.ratio)} مقابل ${pct(p.planned_ratio)} مخططاً`, `${pct(p.ratio)} against ${pct(p.planned_ratio)} planned`),
          href: "/reports",
          alert: true,
        })),
        empty: tr("كل المشاريع في موعدها.", "Every project is on plan."),
      },
      teams: {
        key: "teams",
        title: tr("الفرق", "Teams"),
        sub: tr("أعضاؤها وعملها", "Their people and work"),
        href: "/teams",
        Icon: UsersRound,
        tags: [tr(`${num(o.teams.length)} فرق`, `${o.teams.length} teams`), tr(`${num(o.teams.reduce((s, x) => s + x.members, 0))} عضواً`, `${o.teams.reduce((s, x) => s + x.members, 0)} people`)],
        stats: [
          { label: tr("مفتوحة", "Open"), value: num(o.teams.reduce((s, x) => s + x.open, 0)) },
          { label: tr("منجزة", "Done"), value: num(o.teams.reduce((s, x) => s + x.done, 0)) },
          { label: tr("متأخرة", "Late"), value: num(o.teams.reduce((s, x) => s + x.late, 0)), alert: o.teams.some((x) => x.late > 0) },
        ],
        parts: o.teams.slice(0, 4).map((x, i) => ({ label: lang === "en" && x.name_en ? x.name_en : x.name, value: x.open + x.done, color: [COLORS.progress, COLORS.testing, COLORS.review, COLORS.todo][i] })),
        items: o.teams.slice(0, 4).map((x) => ({
          title: lang === "en" && x.name_en ? x.name_en : x.name,
          meta: tr(`${num(x.open)} مفتوحة · ${num(x.late)} متأخرة · الإنجاز ${pct(x.ratio)}`, `${x.open} open · ${x.late} late · ${pct(x.ratio)} done`),
          href: `/teams/${x.team_id}`,
          alert: x.late > 0,
        })),
        empty: tr("لا فرق بعد.", "No teams yet."),
      },
      performance: {
        key: "performance",
        title: tr("الأداء", "Performance"),
        sub: tr("عمل كل شخص", "Everyone's work"),
        href: "/performance",
        Icon: TrendingUp,
        tags: [tr(`${num(people.length)} شخصاً`, `${people.length} people`), tr("تقييمات", "Reviews")],
        stats: [
          { label: tr("منجزة", "Done"), value: num(sum((p) => p.done)) },
          { label: tr("مفتوحة", "Open"), value: num(sum((p) => p.open)) },
          { label: tr("متأخرة", "Late"), value: num(sum((p) => p.late)), alert: sum((p) => p.late) > 0 },
        ],
        parts: [
          { label: tr("منجزة", "Done"), value: sum((p) => p.done), color: COLORS.done },
          { label: tr("قيد المراجعة", "In review"), value: sum((p) => p.in_review), color: COLORS.review },
          { label: tr("مفتوحة", "Open"), value: Math.max(0, sum((p) => p.open) - sum((p) => p.late) - sum((p) => p.in_review)), color: COLORS.progress },
          { label: tr("متأخرة", "Late"), value: sum((p) => p.late), color: COLORS.blocked },
        ],
        items: [...people]
          .sort((a, b) => b.late - a.late || b.open - a.open)
          .slice(0, 4)
          .map((p) => ({ title: nameOf(p.user_id), meta: tr(`${num(p.open)} مفتوحة · ${num(p.late)} متأخرة`, `${p.open} open · ${p.late} late`), href: `/performance/${p.user_id}`, alert: p.late > 0 })),
        empty: tr("لا أحد بعد.", "Nobody yet."),
      },
      announcements: {
        key: "announcements",
        title: tr("الإعلانات", "Announcements"),
        sub: tr("ما نُشر للجميع", "What everyone was told"),
        href: "/announcements",
        Icon: Megaphone,
        tags: [tr(`${num(announcements.length)} إعلاناً`, `${announcements.length} posted`), tr(`${num(announcements.filter((a) => a.important).length)} مهمة`, `${announcements.filter((a) => a.important).length} important`)],
        stats: [
          { label: tr("الإعلانات", "Posted"), value: num(announcements.length) },
          { label: tr("مهمة", "Important"), value: num(announcements.filter((a) => a.important).length) },
          { label: tr("شوهدت", "Seen"), value: audience ? pct(seen / audience) : "-" },
        ],
        parts: [
          { label: tr("شوهدت", "Seen"), value: seen, color: COLORS.done },
          { label: tr("لم تُشاهد", "Not seen"), value: Math.max(0, audience - seen), color: COLORS.review },
        ],
        items: announcements.slice(0, 4).map((a) => ({ title: a.title, meta: tr(`شاهده ${num(a.seen_count)} من ${num(a.audience_count)}`, `Seen by ${a.seen_count} of ${a.audience_count}`), href: `/announcements/${a.id}`, alert: a.important })),
        empty: tr("لا إعلانات بعد.", "No announcements yet."),
      },
      bugs: {
        key: "bugs",
        title: tr("الأخطاء البرمجية", "Bugs"),
        sub: tr("المسجلة في المشاريع", "Reported in the projects"),
        href: "/bugs",
        Icon: Bug,
        tags: [tr(`${num(o.bugs.open)} مفتوحة`, `${o.bugs.open} open`), tr(`${num(o.bugs.critical_open)} حرجة`, `${o.bugs.critical_open} critical`)],
        stats: [
          { label: tr("مفتوحة", "Open"), value: num(o.bugs.open) },
          { label: tr("متأخرة", "Late"), value: num(o.bugs.late), alert: o.bugs.late > 0 },
          { label: tr("مغلقة", "Closed"), value: num(o.bugs.closed) },
        ],
        parts: [
          { label: tr("مغلقة", "Closed"), value: o.bugs.closed, color: COLORS.done },
          { label: tr("مفتوحة", "Open"), value: Math.max(0, o.bugs.open - o.bugs.late - o.bugs.critical_open), color: COLORS.progress },
          { label: tr("متأخرة", "Late"), value: o.bugs.late, color: COLORS.review },
          { label: tr("حرجة", "Critical"), value: o.bugs.critical_open, color: COLORS.blocked },
        ],
        items: [
          ...(o.bugs.late ? [{ title: tr("الأخطاء المتأخرة", "Late bugs"), meta: num(o.bugs.late), href: "/bugs?show=late", alert: true }] : []),
          ...(o.bugs.open ? [{ title: tr("كل الأخطاء المفتوحة", "Every open bug"), meta: num(o.bugs.open), href: "/bugs?show=open" }] : []),
        ],
        empty: tr("لا أخطاء مفتوحة.", "No open bugs."),
      },
      chat: {
        key: "chat",
        title: tr("المحادثات", "Chats"),
        sub: tr("المشاريع والفرق والمجموعات", "Projects, teams and groups"),
        href: "/chat",
        Icon: MessagesSquare,
        tags: [tr("كل المحادثات", "Every chat"), tr("مباشر", "Live")],
        stats: [
          { label: tr("مشاريع", "Projects"), value: num(running.length) },
          { label: tr("فرق", "Teams"), value: num(o.teams.length) },
          { label: tr("أشخاص", "People"), value: num(active) },
        ],
        parts: [],
        items: [],
        empty: tr("محادثة لكل مشروع ولكل فريق، وأنت في كل منها.", "A chat for every project and team, and you are in each."),
      },
      completed: {
        key: "completed",
        title: tr("المشاريع المكتملة", "Completed projects"),
        sub: tr("بملفاتها وملاحظاتها", "With their files and notes"),
        href: "/?show=done",
        Icon: CircleCheck,
        tags: [tr(`${num(done.length)} مكتملة`, `${done.length} completed`), tr("الأرشيف", "Archive")],
        stats: [
          { label: tr("مكتملة", "Completed"), value: num(done.length) },
          { label: tr("مهامها", "Their tasks"), value: num(done.reduce((s, p) => s + p.total, 0)) },
          { label: tr("جارية", "Running"), value: num(running.length) },
        ],
        parts: [
          { label: tr("مكتملة", "Completed"), value: done.length, color: COLORS.done },
          { label: tr("جارية", "Running"), value: running.length, color: COLORS.progress },
        ],
        items: done.slice(0, 4).map((p) => ({ title: projectName(p), meta: p.end ? tr(`انتهى موعده ${day(p.end)}`, `Planned to end ${day(p.end)}`) : tr("بلا موعد نهائي", "No deadline"), href: `/projects/${p.id}` })),
        empty: tr("لا مشاريع مكتملة بعد.", "No completed projects yet."),
      },
      admin: {
        key: "admin",
        title: tr("إدارة النظام", "Administration"),
        sub: tr("الحسابات والفرق والإعدادات", "Accounts, teams and settings"),
        href: "/admin",
        Icon: ShieldCheck,
        tags: [tr(`${num(active)} حساباً`, `${active} accounts`), tr("الأمان", "Security")],
        stats: [
          { label: tr("نشطة", "Active"), value: num(active) },
          { label: tr("موقوفة", "Stopped"), value: num(users.length - active) },
          { label: tr("فرق", "Teams"), value: num(o.teams.length) },
        ],
        parts: [
          { label: tr("نشطة", "Active"), value: active, color: COLORS.done },
          { label: tr("موقوفة", "Stopped"), value: users.length - active, color: COLORS.blocked },
        ],
        items: [
          { title: tr("المستخدمون", "Users"), href: "/admin?tab=users" },
          { title: tr("الأمان والجلسات", "Security and sessions"), href: "/admin/security" },
          { title: tr("صحة النظام", "System health"), href: "/admin/health" },
        ],
        empty: "",
      },
      audit: {
        key: "audit",
        title: tr("سجل العمليات", "Audit log"),
        sub: tr("من فعل ماذا ومتى", "Who did what, and when"),
        href: "/audit",
        Icon: History,
        tags: [tr("لا يُعدَّل", "Never edited"), tr("بحث", "Search")],
        stats: [],
        parts: [],
        items: [{ title: tr("آخر العمليات", "The latest actions"), href: "/audit" }],
        empty: "",
      },
      advanced: {
        key: "advanced",
        title: tr("الإعدادات المتقدمة", "Advanced settings"),
        sub: tr("قواعد المنصة كلها", "The platform's rules"),
        href: "/advanced",
        Icon: Settings2,
        tags: [tr("الأدوار", "Roles"), tr("الإشعارات", "Notifications")],
        stats: [],
        parts: [],
        items: [{ title: tr("افتح الإعدادات", "Open the settings"), href: "/advanced" }],
        empty: "",
      },
    };
  }, [o, t, users, announcements, inbox, tr, num, pct, day, lang, nameOf, projectName]);

  const shown = keys.map((k) => cards[k]);

  // ---- which card is in front: the one nearest the middle of the strip ----
  const strip = useRef<HTMLDivElement>(null);
  const [front, setFront] = useState(0);
  // While the strip glides to a card it was sent to (an arrow, a press), that card is already in front: a second
  // press goes on from it, and the cards it passes on the way don't flicker to the front.
  const aim = useRef<{ i: number; until: number } | null>(null);
  const measure = useCallback(() => {
    const box = strip.current;
    if (!box) return;
    if (aim.current && aim.current.until > performance.now()) return;
    aim.current = null;
    const r = box.getBoundingClientRect();
    const centers = [...box.querySelectorAll<HTMLElement>("[data-desk-card]")].map((el) => {
      const c = el.getBoundingClientRect();
      return c.left + c.width / 2;
    });
    if (centers.length) setFront(nearestTo(r.left + r.width / 2, centers));
  }, []);
  const frontNow = useRef(0);
  useEffect(() => {
    frontNow.current = front;
  }, [front]);
  // The card the strip is in front of, or gliding to.
  const at = useCallback(() => aim.current?.i ?? frontNow.current, []);
  const toCard = useCallback((i: number, smooth = true) => {
    aim.current = { i, until: performance.now() + 700 };
    setFront(i);
    const el = strip.current?.querySelectorAll<HTMLElement>("[data-desk-card]")[i];
    el?.scrollIntoView({ inline: "center", block: "nearest", behavior: smooth ? "smooth" : "auto" });
  }, []);
  useEffect(() => {
    const box = strip.current;
    if (!box) return;
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    box.addEventListener("scroll", onScroll, { passive: true });
    // When the glide ends, the card nearest the middle is in front again (a drag or a swipe may have moved it on).
    const onEnd = () => {
      aim.current = null;
      measure();
    };
    box.addEventListener("scrollend", onEnd);
    // The mouse wheel moves one card per notch (a touchpad: per flick), gliding there; at the first or last card the
    // page scrolls on. A sideways swipe on a touchpad scrolls the strip itself, and the snap settles it.
    let pushed = 0;
    let quietUntil = 0;
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      const count = box.querySelectorAll("[data-desk-card]").length;
      const next = at() + (e.deltaY > 0 ? 1 : -1);
      if (next < 0 || next >= count) return;
      e.preventDefault();
      const now = performance.now();
      if (now < quietUntil) return;
      pushed += e.deltaY;
      if (Math.abs(pushed) < 30) return;
      pushed = 0;
      quietUntil = now + 380;
      toCard(next);
    };
    box.addEventListener("wheel", onWheel, { passive: false });
    measure();
    return () => {
      box.removeEventListener("scroll", onScroll);
      box.removeEventListener("scrollend", onEnd);
      box.removeEventListener("wheel", onWheel);
      cancelAnimationFrame(frame);
    };
  }, [measure, at, toCard, keys.length]);

  // ---- dragging the strip with the mouse ----
  const drag = useRef<{ x: number; left: number; moved: boolean } | null>(null);
  const [dragging, setDragging] = useState(false);
  // A press on a card: at the side it comes to the front; in front, its link opens the page. One handler for all the
  // cards, so a swap draws again only the two cards that change places.
  const press = useCallback(
    (e: React.MouseEvent, i: number, inFront: boolean) => {
      if (drag.current?.moved) return e.preventDefault();
      // What the person sees decides: the card drawn in front opens; any other comes to the front.
      if (!inFront) {
        e.preventDefault();
        toCard(i);
      }
    },
    [toCard],
  );

  const current = shown[Math.min(front, shown.length - 1)];

  return (
    <section aria-labelledby="desk-title" className="relative flex flex-col gap-4 overflow-hidden rounded-3xl border border-line bg-linear-to-b from-accent-soft/50 via-card to-card px-0 pt-5 pb-5">
      {/* The header: like the reference's "Hi, Jacob · QUICK MANAGEMENT · Team". */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-5">
        <h2 id="desk-title" className="text-xs font-semibold tracking-[0.18em] text-muted uppercase">
          {tr("الإدارة السريعة", "Quick management")}
        </h2>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" pill onClick={() => setChoosing(true)}>
            <SlidersHorizontal size={14} aria-hidden="true" />
            {tr("اختر صفحاتك", "Choose your pages")}
          </Button>
          <button type="button" onClick={() => toCard(Math.max(0, at() - 1))} disabled={front === 0} aria-label={tr("البطاقة السابقة", "Previous card")} className="inline-flex size-8 items-center justify-center rounded-full border border-line bg-card text-muted hover:text-text disabled:opacity-40">
            <ChevronRight size={16} aria-hidden="true" className="ltr:rotate-180" />
          </button>
          <button type="button" onClick={() => toCard(Math.min(shown.length - 1, at() + 1))} disabled={front >= shown.length - 1} aria-label={tr("البطاقة التالية", "Next card")} className="inline-flex size-8 items-center justify-center rounded-full border border-line bg-card text-muted hover:text-text disabled:opacity-40">
            <ChevronLeft size={16} aria-hidden="true" className="ltr:rotate-180" />
          </button>
        </div>
      </div>

      {/* The strip of folder cards: the middle one is in front; the ends fade out. The arrow keys move between the
          cards (their links take the focus), and a mouse drag scrolls it, so the list itself listens to both. */}
      <div className="relative">
      {/* The ends fade into the box: two still layers over the strip, not a mask on it (a mask repaints on every frame). */}
      <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 z-10 w-6 bg-linear-to-r from-card to-transparent sm:w-20" />
      <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 z-10 w-6 bg-linear-to-l from-card to-transparent sm:w-20" />
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
      <div
        ref={strip}
        role="list"
        aria-label={tr("صفحاتك", "Your pages")}
        onKeyDown={(e) => {
          const next = e.key === (rtl ? "ArrowLeft" : "ArrowRight") ? 1 : e.key === (rtl ? "ArrowRight" : "ArrowLeft") ? -1 : 0;
          if (!next) return;
          e.preventDefault();
          const i = Math.max(0, Math.min(shown.length - 1, at() + next));
          toCard(i);
          strip.current?.querySelectorAll<HTMLElement>("[data-desk-card] a")[i]?.focus({ preventScroll: true });
        }}
        onPointerDown={(e) => {
          if (e.pointerType !== "mouse" || e.button !== 0 || !strip.current) return;
          drag.current = { x: e.clientX, left: strip.current.scrollLeft, moved: false };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || !strip.current) return;
          if (!d.moved && Math.abs(e.clientX - d.x) > 5) {
            d.moved = true;
            setDragging(true);
          }
          if (d.moved) strip.current.scrollLeft = d.left - (e.clientX - d.x);
        }}
        onPointerUp={() => {
          const d = drag.current;
          drag.current = null;
          if (d?.moved) {
            setDragging(false);
            // After a drag, the nearest card settles in front.
            requestAnimationFrame(() => toCard(front));
          }
        }}
        onPointerLeave={() => {
          if (drag.current?.moved) {
            drag.current = null;
            setDragging(false);
            toCard(front);
          }
        }}
        className={cn(
          // On a phone the card in front is narrower and the ends fade less, so the card in front is never faded.
          "flex items-start gap-2 overflow-x-auto px-[calc(50%-9rem)] pt-7 pb-6 [scrollbar-width:none] sm:px-[calc(50%-11.5rem)]",
          dragging ? "cursor-grabbing select-none" : "snap-x snap-mandatory",
        )}
      >
        {shown.map((c, i) => (
          <FolderCard
            key={c.key}
            card={c}
            front={i === front}
            index={i}
            onPress={press}
          />
        ))}
      </div>
      </div>

      {/* Under the card in front: what waits there, and the way in. */}
      {current && (
        <div key={current.key} className="desk-drop mx-auto flex w-[min(34rem,calc(100%-2rem))] flex-col gap-2 rounded-2xl border border-line bg-card p-4 shadow-card">
          <div className="flex items-center justify-between gap-3">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <current.Icon size={16} aria-hidden="true" className="text-accent-ink" />
              {current.items.length ? tr(`في ${current.title}`, `In ${current.title}`) : current.title}
            </p>
            <Link href={current.href} className="inline-flex items-center gap-1 rounded-full bg-accent px-3 py-1.5 text-[13px] font-semibold text-on-accent hover:bg-accent-hover">
              {tr("افتح الصفحة", "Open the page")}
              <ChevronLeft size={14} aria-hidden="true" className="ltr:rotate-180" />
            </Link>
          </div>
          {current.items.length ? (
            <ul className="flex flex-col">
              {current.items.map((it) => (
                <li key={it.title + it.href}>
                  <Link href={it.href} className="flex items-center gap-3 rounded-lg px-2 py-2 text-sm hover:bg-chip">
                    <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", it.alert ? "bg-(--st-blocked-ink)" : "bg-(--st-done-ink)")} />
                    <span dir="auto" className="min-w-0 flex-1 truncate font-medium">
                      {it.title}
                    </span>
                    {it.meta && <span className="shrink-0 text-xs text-muted tabular-nums">{it.meta}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            current.empty && <p className="px-2 py-1 text-sm text-muted">{current.empty}</p>
          )}
        </div>
      )}

      {choosing && <ChoosePages keys={keys} cards={cards} onClose={() => setChoosing(false)} onSave={(k) => setKeys(k)} />}
    </section>
  );
}

/**
 * One folder card: a tab on its top corner with the page's name, then its icon, two labels, three numbers, the bar in
 * four parts and their numbers. Dark glass in every theme (like the reference), in the brand's wine. The whole card is
 * one link: in front it opens the page; at the side a press brings it to the front.
 */
const FolderCard = memo(function FolderCard({ card: c, front, index, onPress }: { card: Card; front: boolean; index: number; onPress: (e: React.MouseEvent, i: number, inFront: boolean) => void }) {
  const { tr } = useFmt();
  const total = c.parts.reduce((s, p) => s + p.value, 0);
  return (
    <div
      role="listitem"
      data-desk-card
      className={cn(
        "relative w-[18rem] shrink-0 snap-center transition-[transform,opacity] duration-300 ease-out will-change-transform sm:w-[23rem]",
        front ? "opacity-100" : "translate-y-3 scale-[0.86] opacity-55 hover:opacity-80",
      )}
    >
      <Link
        href={c.href}
        onClick={(e) => onPress(e, index, front)}
        draggable={false}
        aria-current={front ? "true" : undefined}
        aria-label={front ? tr(`${c.title}: افتح الصفحة`, `${c.title}: open the page`) : tr(`${c.title}: اعرضها في المقدمة`, `${c.title}: bring to the front`)}
        className="group block rounded-[1.4rem] text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
      >
        {/* The folder's tab, on the top corner, carrying the page's name. */}
        <span className="desk-folder absolute -top-6 start-0 flex h-7 w-[52%] items-center gap-1.5 rounded-t-2xl ps-4 pt-1 text-[11px] font-semibold tracking-wide text-white/75">
          <c.Icon size={12} aria-hidden="true" />
          {c.title}
        </span>
        <span className="desk-folder relative flex flex-col gap-4 rounded-[1.4rem] rounded-ss-none p-5 shadow-[0_24px_50px_-26px_rgb(var(--desk-shadow)/0.7)]">
          <span className="flex items-start justify-between gap-3">
            <span className="flex min-w-0 items-center gap-3">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white/12 ring-1 ring-white/20">
                <c.Icon size={20} aria-hidden="true" />
              </span>
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-lg leading-tight font-semibold">{c.title}</span>
                <span className="truncate text-xs text-white/60">{c.sub}</span>
              </span>
            </span>
            <span className="flex shrink-0 flex-col items-end gap-1">
              {c.tags.map((tag) => (
                <span key={tag} className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] whitespace-nowrap text-white/85 ring-1 ring-white/15">
                  {tag}
                </span>
              ))}
            </span>
          </span>

          {c.stats.length > 0 && (
            <span className="grid grid-cols-3 gap-2">
              {c.stats.map((s) => (
                <span key={s.label} className="flex flex-col gap-0.5">
                  <span className="text-[11px] text-white/55">{s.label}</span>
                  <span className={cn("text-xl font-semibold tabular-nums", s.alert && "text-[#ffb4a8]")}>{s.value}</span>
                </span>
              ))}
            </span>
          )}

          {total > 0 ? (
            <span className="flex flex-col gap-2">
              {/* The bar in parts, each as wide as its share (at least a sliver, so none disappears). */}
              <span aria-hidden="true" className="flex h-9 gap-1">
                {c.parts.map((p) => (
                  <span key={p.label} className="rounded-md opacity-90" style={{ flexGrow: Math.max(p.value, total * 0.06), background: p.color }} />
                ))}
              </span>
              <span className={cn("grid gap-2", c.parts.length > 2 ? "grid-cols-4" : "grid-cols-2")}>
                {c.parts.map((p) => (
                  <span key={p.label} className="flex flex-col">
                    <span className="flex items-center gap-1 text-[10px] text-white/55">
                      <span aria-hidden="true" className="size-1.5 rounded-full" style={{ background: p.color }} />
                      <span className="truncate">{p.label}</span>
                    </span>
                    <span className="text-sm font-semibold tabular-nums">{Math.round((p.value / total) * 100)}%</span>
                  </span>
                ))}
              </span>
            </span>
          ) : (
            <span className="flex h-9 items-center rounded-md bg-white/6 px-3 text-xs text-white/55">{tr("افتح الصفحة لترى التفاصيل", "Open the page for the details")}</span>
          )}
          <span className="sr-only">{c.stats.map((s) => `${s.label} ${s.value}`).join("، ")}</span>
        </span>
      </Link>
    </div>
  );
});

/** "Choose your pages": tick the cards to show, and move them up or down; at least one stays. */
function ChoosePages({ keys, cards, onClose, onSave }: { keys: DeskKey[]; cards: Record<DeskKey, Card>; onClose: () => void; onSave: (keys: DeskKey[]) => void }) {
  const { tr } = useFmt();
  const [picked, setPicked] = useState<DeskKey[]>(keys);
  const rest = DESK_KEYS.filter((k) => !picked.includes(k));
  const row = (k: DeskKey, on: boolean) => {
    const c = cards[k];
    return (
      <li key={k} className="flex items-center gap-3 border-b border-line py-2 last:border-b-0">
        {/* The page's name is deeper than the rule looks, so it can't see it; the whole row toggles the box. */}
        {/* eslint-disable-next-line jsx-a11y/label-has-associated-control */}
        <label className="flex flex-1 cursor-pointer items-center gap-3">
          <input type="checkbox" checked={on} disabled={on && picked.length === 1} onChange={() => setPicked(on ? picked.filter((x) => x !== k) : [...picked, k])} className="size-4 accent-[var(--accent)]" />
          <span className="flex size-8 items-center justify-center rounded-lg bg-accent-soft text-accent-ink">
            <c.Icon size={16} aria-hidden="true" />
          </span>
          <span className="flex flex-col">
            <span className="text-sm font-medium">{c.title}</span>
            <span className="text-xs text-muted">{c.sub}</span>
          </span>
        </label>
        {on && (
          <span className="flex gap-1">
            <button type="button" onClick={() => setPicked(moveKey(picked, k, -1))} disabled={picked[0] === k} aria-label={tr(`قدّم «${c.title}»`, `Move "${c.title}" earlier`)} className="inline-flex size-8 items-center justify-center rounded-lg text-muted hover:bg-chip disabled:opacity-30">
              <ArrowUp size={15} aria-hidden="true" />
            </button>
            <button type="button" onClick={() => setPicked(moveKey(picked, k, 1))} disabled={picked.at(-1) === k} aria-label={tr(`أخّر «${c.title}»`, `Move "${c.title}" later`)} className="inline-flex size-8 items-center justify-center rounded-lg text-muted hover:bg-chip disabled:opacity-30">
              <ArrowDown size={15} aria-hidden="true" />
            </button>
          </span>
        )}
      </li>
    );
  };
  return (
    <Dialog
      open
      onClose={onClose}
      title={tr("اختر صفحاتك", "Choose your pages")}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {tr("إلغاء", "Cancel")}
          </Button>
          <Button
            onClick={() => {
              onSave(picked);
              onClose();
            }}
          >
            {tr("احفظ", "Save")}
          </Button>
        </>
      }
    >
      <p className="mb-3 text-sm text-muted">{tr("ما تختاره يظهر في «الإدارة السريعة» بهذا الترتيب.", "What you pick shows in Quick management, in this order.")}</p>
      <ul aria-label={tr("صفحاتك المختارة", "Your pages")}>{picked.map((k) => row(k, true))}</ul>
      {rest.length > 0 && (
        <>
          <p className="mt-4 mb-1 text-xs font-semibold text-muted">{tr("صفحات أخرى", "Other pages")}</p>
          <ul aria-label={tr("صفحات أخرى", "Other pages")}>{rest.map((k) => row(k, false))}</ul>
        </>
      )}
    </Dialog>
  );
}
