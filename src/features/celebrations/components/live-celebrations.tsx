import { useCallback, useEffect, useRef, useState } from "react";
import { notificationsApi, type Notification } from "@/features/notifications";
import { menuOf } from "@/shared/lib/access";
import { isBirthday } from "@/shared/lib/birthday";
import { earnedSpecial, SPECIAL_MEMBER } from "@/shared/lib/special";
import { useFmt } from "@/shared/lib/i18n";
import { onDataChange } from "@/shared/lib/live";
import { usePoll } from "@/shared/lib/poll";
import { useUser } from "@/shared/lib/session";
import { roleName } from "@/shared/lib/site";
import { today } from "@/shared/lib/utils";
import { celebrationsApi } from "../api";
import { KIND_WORDS, WELCOME_DAYS, welcomeDay, welcomeStart } from "../rules";
import type { Celebration } from "../types";
import { CelebrationOverlay, type Moment } from "./celebration-overlay";
import { useCelebrationsOn } from "./celebrations-switch";

/** After the welcome splash (about 2.3 s), so the two never meet. */
const START_MS = 2600;
/** Asked again every minute (and at once when the tab comes back): a team celebration sent meanwhile shows. */
const POLL_MS = 60_000;

// The birthday moments have no "seen" on the server: this browser remembers which it showed (the last 100).
const SHOWN_KEY = "p3.celebrated";
function shownBefore(key: string) {
  try {
    return (JSON.parse(localStorage.getItem(SHOWN_KEY) ?? "[]") as string[]).includes(key);
  } catch {
    return false;
  }
}
function rememberShown(key: string) {
  try {
    const list = (JSON.parse(localStorage.getItem(SHOWN_KEY) ?? "[]") as string[]).filter((k) => k !== key);
    localStorage.setItem(SHOWN_KEY, JSON.stringify([...list, key].slice(-100)));
  } catch {}
}

const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;

// A new person's first week, when the server doesn't say when the account was made: the day this browser first saw
// them, or "no" for someone who was already here (rules.ts, welcomeStart).
const WELCOME_KEY = "p3.welcome-start";
function readWelcome(id: number): string | undefined {
  try {
    return (JSON.parse(localStorage.getItem(WELCOME_KEY) ?? "{}") as Record<string, string>)[id];
  } catch {
    return undefined;
  }
}
function writeWelcome(id: number, value: string) {
  try {
    const all = JSON.parse(localStorage.getItem(WELCOME_KEY) ?? "{}") as Record<string, string>;
    localStorage.setItem(WELCOME_KEY, JSON.stringify({ ...all, [id]: value }));
  } catch {}
}

/**
 * The celebrations of the signed-in person, each shown once over the page:
 * - a celebration of their team by the monitoring officer (good work: confetti; a big achievement: fireworks), marked seen
 *   on the server when closed;
 * - on their own birthday, a cake, balloons and confetti;
 * - in their first week (a new account), once a day: a welcome with a staff badge, a different small step each day;
 * - for whoever gets the birthday reminders (the monitoring officer and the CEO): "today is X's birthday" with balloons,
 *   and a week before, a gift. They come from those reminders, so each person's and the CEO's choices about them apply.
 * Mounted once in the signed-in layout. Nothing shows when the person turned celebrations off (the account menu).
 */
export function LiveCelebrations() {
  const me = useUser();
  const { tr, lang, day } = useFmt();
  const [queue, setQueue] = useState<(Moment & { celebrationId?: number })[]>([]);
  const handled = useRef(new Set<string>());
  const ready = useRef(false);
  const on = useCelebrationsOn();

  const fromTeam = useCallback(
    (c: Celebration): Moment & { celebrationId: number } => {
      const words = KIND_WORDS[c.kind];
      const team = lang === "en" && c.team_name_en ? c.team_name_en : c.team_name;
      return {
        key: `c-${c.id}`,
        celebrationId: c.id,
        effect: c.kind,
        eyebrow: tr(`احتفال مع ${team}`, `Celebrating with ${team}`),
        title: tr(words.title_ar, words.title_en),
        quote: c.message,
        body: c.message ? undefined : tr("شكراً على عملكم. يستحق هذا أن نحتفل به معاً.", "Thank you for your work. This deserves a celebration together."),
        from: { name: lang === "en" && c.by_name_en ? c.by_name_en : c.by_name, role: roleName({ role: c.by_role, custom_role: c.by_custom_role }, lang) },
        close: tr("شكراً!", "Thank you!"),
      };
    },
    [tr, lang],
  );

  const fromReminder = useCallback(
    (n: Notification): Moment => {
      const name = (lang === "en" && n.data.person_name_en) || n.data.person_name || "";
      const isToday = n.kind === "birthday_today";
      return {
        key: `n-${n.id}`,
        effect: isToday ? "birthday-today" : "birthday-soon",
        eyebrow: isToday ? tr("اليوم", "Today") : tr("تذكير مسبق بأسبوع", "A week's notice"),
        title: isToday ? tr(`اليوم عيد ميلاد ${name}`, `Today is ${name}'s birthday`) : tr(`بعد أسبوع: عيد ميلاد ${name}`, `${name}'s birthday is in a week`),
        body: isToday
          ? tr("فرصة جميلة لتهنئة طيبة من الفريق.", "A good moment for a kind word from the team.")
          : tr(`يوم ${day(n.data.due ?? today())}. وقت كافٍ لتحضير مفاجأة صغيرة.`, `On ${day(n.data.due ?? today())}. Time enough to plan a small surprise.`),
        action: me.role === "monitor" ? { label: tr("أعياد الميلاد القادمة", "Upcoming birthdays"), href: "/dashboard#birthdays-title" } : undefined,
        close: tr("حسناً", "Got it"),
      };
    },
    [tr, lang, day, me.role],
  );

  /** Day `n` (1–7) of a new person's first week: a welcome, then one small step a day, then "your first week is done". */
  const welcome = useCallback(
    (n: number, day0: string): Moment => {
      const name = firstName(lang === "en" && me.name_en ? me.name_en : me.name);
      const can = (href: string) => menuOf(me).some((i) => i.href === href) || href === "/chat" || href === "/notifications";
      const eyebrow = tr(`أسبوعك الأول · اليوم ${n} من ${WELCOME_DAYS}`, `Your first week · day ${n} of ${WELCOME_DAYS}`);
      // The view-only employee has no tasks and writes no comments: their steps speak of the projects instead.
      const viewer = me.role === "viewer";
      const steps: { title: [string, string]; body: [string, string]; action?: { label: [string, string]; href: string } }[] = [
        {
          title: [`أهلاً بك في الفريق يا ${name}!`, `Welcome to the team, ${name}!`],
          body: viewer
            ? ["يسعدنا انضمامك إلينا. هذه منصتك: مشاريع الشركة ومحادثات فريقك في مكان واحد. سنرافقك بخطوة صغيرة كل يوم في أسبوعك الأول.", "We're glad you joined us. This is your platform: the company's projects and your team's chats in one place. We'll walk with you, one small step a day, through your first week."]
            : ["يسعدنا انضمامك إلينا. هذه منصتك: مهامك ومشاريعك ومحادثات فريقك في مكان واحد. سنرافقك بخطوة صغيرة كل يوم في أسبوعك الأول.", "We're glad you joined us. This is your platform: your tasks, your projects and your team's chats in one place. We'll walk with you, one small step a day, through your first week."],
          action: viewer
            ? { label: ["ابدأ من المشاريع", "Start with Projects"], href: "/" }
            : { label: ["ابدأ من مهامي", "Start with My tasks"], href: "/my-tasks" },
        },
        {
          title: [`صباح الخير يا ${name}`, `Good morning, ${name}`],
          body: ["تعرّف على زملائك: محادثة كل مشروع وكل فريق تنتظرك في «المحادثات». قل مرحباً!", "Meet your colleagues: every project and team has its chat waiting in Chats. Say hello!"],
          action: { label: ["افتح المحادثات", "Open Chats"], href: "/chat" },
        },
        {
          title: [`يومك الثالث معنا يا ${name}`, `Your third day with us, ${name}`],
          body: ["أضف صورتك الشخصية من القائمة أعلى الصفحة، ليعرفك زملاؤك من أول نظرة.", "Add your picture from the menu at the top of the page, so your colleagues know you at a glance."],
        },
        {
          title: [`أهلاً مجدداً يا ${name}`, `Welcome back, ${name}`],
          body: ["اختر ما يصلك من تنبيهات: من الجرس ثم «الإعدادات»، فيصلك المهم ولا يزعجك الباقي.", "Choose what reaches you: the bell, then Settings. The important things come, the rest stays quiet."],
          action: { label: ["إعدادات الإشعارات", "Notification settings"], href: "/notifications" },
        },
        {
          title: [`منتصف أسبوعك الأول يا ${name}`, `Halfway through your first week, ${name}`],
          body: viewer
            ? ["كل مشروع له صفحته: مهامه وملفاته وإلى أين وصل. افتح أحد المشاريع واطّلع عليه.", "Every project has its page: its tasks, its files and how far it has come. Open one and have a look."]
            : ["كل مهمة لها صفحتها: تعليقات زملائك وملفاتها وتاريخها. افتح إحدى مهامك واكتب أول تعليق.", "Every task has its page: your colleagues' comments, its files and its history. Open one of yours and write your first comment."],
          action: viewer
            ? { label: ["المشاريع", "Projects"], href: "/" }
            : { label: ["مهامي", "My tasks"], href: "/my-tasks" },
        },
        {
          title: [`يومك السادس يا ${name}`, `Day six, ${name}`],
          body: ["ابحث عن أي شيء من أي مكان: اضغط Ctrl+K واكتب اسم مهمة أو زميل أو مشروع.", "Find anything from anywhere: press Ctrl+K and type a task, a colleague or a project."],
        },
        {
          title: [`أتممت أسبوعك الأول يا ${name}!`, `You've finished your first week, ${name}!`],
          body: ["شكراً على أسبوع جميل. صرت واحداً منا، ونتمنى لك كل التوفيق في القادم.", "Thank you for a good week. You're one of us now, and we wish you every success ahead."],
        },
      ];
      const step = steps[n - 1];
      return {
        key: `wk-${me.id}-${day0}`,
        effect: n === 1 || n === WELCOME_DAYS ? "welcome" : "welcome-day",
        eyebrow,
        title: tr(...step.title),
        body: tr(...step.body),
        action: step.action && can(step.action.href) ? { label: tr(...step.action.label), href: step.action.href } : undefined,
        close: n === 1 ? tr("شكراً، لنبدأ!", "Thanks, let's start!") : tr("شكراً!", "Thank you!"),
      };
    },
    [me, lang, tr],
  );

  const collect = useCallback(async () => {
    if (!ready.current || !on) return;
    const found: (Moment & { celebrationId?: number })[] = [];
    const day0 = today();
    if (isBirthday(me, day0)) {
      const name = lang === "en" && me.name_en ? me.name_en : me.name;
      found.push({
        key: `bd-${me.id}-${day0}`,
        effect: "birthday",
        eyebrow: day(day0),
        title: tr(`عيد ميلاد سعيد يا ${firstName(name)}!`, `Happy birthday, ${firstName(name)}!`),
        body: tr("كل عام وأنت بخير. نتمنى لك سنة مليئة بالفرح والنجاح، من الفريق كله.", "Wishing you a year full of joy and success, from the whole team."),
        close: tr("شكراً!", "Thank you!"),
      });
    }
    // An employee rated 4 stars or more: their special membership, ONCE (Yasser, 14 December 2026: "remove the
    // celebrations every time i enter the site, make it only one time"). The key has no visit in it, so once it is
    // closed it is remembered as shown and doesn't come back.
    if (earnedSpecial(me)) {
      const name = lang === "en" && me.name_en ? me.name_en : me.name;
      found.push({
        key: `sp-${me.id}`,
        effect: "special",
        eyebrow: tr("عضوية مميّزة", "Special membership"),
        title: tr(`أنت عضو مميّز يا ${firstName(name)}!`, `You're a special member, ${firstName(name)}!`),
        body: tr(
          `قيّمك زملاؤك بـ ${SPECIAL_MEMBER.stars} نجوم أو أكثر. لك الآن شارة بجانب اسمك، وبانر خاص يراه من يفتح ملفك، وترى من قرأ رسائلك ومن لم يقرأها، ولك ثيمات «المجرّة» و«سايبربنك» و«مدينة الليل» ولونان آخران في المظهر.`,
          `Your colleagues rate you ${SPECIAL_MEMBER.stars} stars or more. You now have a badge next to your name, a banner of your own on your profile card, who has seen your messages, and the Galaxy, Cyberpunk and Noir themes with two more colours in Appearance.`,
        ),
        close: tr("رائع، شكراً!", "Awesome, thanks!"),
      });
    }
    const [mine, notes] = await Promise.all([celebrationsApi.mine().catch(() => []), notificationsApi.notifications().catch(() => [])]);
    // A new account's first week: once a day, the welcome of that day.
    const started = welcomeStart(me, readWelcome(me.id), notes.map((n) => n.at), new Date(), day0);
    if (started.remember && !me.created_at) writeWelcome(me.id, started.remember);
    const wd = welcomeDay(started.start, day0);
    if (wd) found.push(welcome(wd, day0));
    found.push(...mine.map(fromTeam));
    for (const n of notes) {
      if (n.read || !n.data.due) continue;
      if ((n.kind === "birthday_today" && n.data.due === day0) || (n.kind === "birthday_soon" && n.data.due > day0)) found.push(fromReminder(n));
    }
    const fresh = found.filter((m) => !handled.current.has(m.key) && (m.celebrationId || !shownBefore(m.key)));
    if (!fresh.length) return;
    fresh.forEach((m) => handled.current.add(m.key));
    setQueue((q) => [...q, ...fresh]);
  }, [me, lang, tr, day, fromTeam, fromReminder, welcome, on]);

  useEffect(() => {
    const start = setTimeout(() => {
      ready.current = true;
      void collect();
    }, START_MS);
    const stop = onDataChange(() => void collect());
    return () => {
      clearTimeout(start);
      stop();
    };
  }, [collect]);
  usePoll(() => void collect(), POLL_MS);

  const current = queue[0];
  if (!current || !on) return null;
  const close = () => {
    if (current.celebrationId) void celebrationsApi.seen(current.celebrationId).catch(() => {});
    else rememberShown(current.key);
    setQueue((q) => q.slice(1));
  };
  return (
    <OnceFree key={current.key}>
      <CelebrationOverlay moment={current} onClose={close} />
    </OnceFree>
  );
}

const windowOpen = () => !!document.querySelector("dialog[open]");

/** A celebration never opens over a window the person is in (the themes, a task, a form): it comes once that is closed. */
function OnceFree({ children }: { children: React.ReactNode }) {
  const [free, setFree] = useState(() => !windowOpen());
  useEffect(() => {
    if (free) return;
    const look = setInterval(() => setFree(!windowOpen()), 400);
    return () => clearInterval(look);
  }, [free]);
  return free ? children : null;
}
