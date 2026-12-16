// The dashboard on the phone (the website's DashboardPage): the same numbers from the same server call, over the
// projects this person may see, laid out for one column. From the top:
// - the banner for this job (DashHero): the CEO's numbers, the team leader's team, the department manager's projects;
// - the CEO: what waits in the inbox, one line that opens it;
// - four numbers (active projects, overall progress, late tasks, open bugs), each opening its page;
// - the department manager: the task calendar (PmWeek);
// - the projects that need a decision; monitoring and evaluation: every project against its plan (FollowUp);
// - team levels, the staff summary, the latest announcements, and for monitoring the upcoming birthdays.
// Employees and the admin don't have a dashboard, like the website.
import { router } from "expo-router";
import { AlertTriangle, Bug, ChevronLeft, Clock3, FolderKanban, Inbox, Megaphone, TrendingUp, type LucideIcon } from "lucide-react-native";
import { useRef, useState, type ComponentRef } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { announcementsApi, type Announcement } from "@/features/announcements";
import { authApi } from "@/features/auth";
import { monitoringApi, type MonitorNote } from "@/features/monitoring";
import { projectsApi, type ProjectSummary } from "@/features/projects";
import { reportsApi, type Overview } from "@/features/reports";
import { teamShares, totals } from "@/features/reports/compute";
import { canSeeReports } from "@/features/reports/rules";
import type { User } from "@/shared/api/types";
import { personHref } from "@/shared/lib/access";
import { pickName, useFmt } from "~/shared/lib/i18n";
import { useUser } from "~/shared/lib/session";
import { useTheme } from "~/shared/lib/theme";
import { useLoad } from "~/shared/lib/use-load";
import { BAR_SPACE, TopBar } from "~/shared/shell";
import { Avatar, Empty, Failed, Loading, Pill, ProgressBar, Txt } from "~/shared/ui";
import { Birthdays } from "../components/birthdays";
import { DashHero } from "../components/dash-hero";
import { FollowUp } from "../components/follow-up";
import { PmWeek } from "../components/pm-week";
import { ProjectLine } from "../components/project-line";

export function DashboardScreen() {
  const { tr } = useFmt();
  const user = useUser();
  const allowed = canSeeReports(user);
  const load = useLoad(
    (): Promise<Data | null> =>
      allowed
        ? Promise.all([
            reportsApi.overview(),
            authApi.users(),
            announcementsApi.announcements(),
            // A department manager's person links need the projects they run (personHref).
            user.role === "pm" ? projectsApi.projects() : Promise.resolve([]),
            // The CEO: what waits in the inbox shows at the top.
            user.role === "ceo" ? monitoringApi.inbox().catch(() => []) : Promise.resolve([]),
          ])
        : Promise.resolve(null),
    [allowed, user.role],
  );

  return (
    <View style={{ flex: 1 }}>
      <TopBar title={tr("لوحة التحكم", "Dashboard")} />
      {!allowed ? (
        <Empty title={tr("لوحة التحكم للإدارة", "The dashboard is for management")} body={tr("افتح «مهامي» لترى مهامك.", 'Open "My tasks" to see your tasks.')} />
      ) : load.data ? (
        <Dashboard data={load.data} reload={load.reload} refreshing={load.refreshing} />
      ) : load.error ? (
        <Failed error={load.error} onRetry={load.reload} />
      ) : (
        <Loading />
      )}
    </View>
  );
}

type Data = [Overview, User[], Announcement[], ProjectSummary[], MonitorNote[]];

function Dashboard({ data, reload, refreshing }: { data: Data; reload: () => void; refreshing: boolean }) {
  const { c } = useTheme();
  const { tr, lang, num, pct, day } = useFmt();
  const user = useUser();
  const [o, users, announcements, projectsForLinks, inbox] = data;
  const t = totals(o);
  const monitor = user.role === "monitor";
  const people = new Map(users.map((u) => [u.id, u]));
  const waiting = inbox.filter((n) => n.ceo_state === "new");
  const requests = waiting.filter((n) => n.kind === "request").length;
  const ownTeam = o.teams.find((team) => team.team_id === user.team_id);

  // "Late tasks" scrolls down to the projects that need a decision (monitoring: to following the projects), like the
  // website's #attention-title and #follow-title.
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [attentionY, setAttentionY] = useState(0);
  const toAttention = () => scroll.current?.scrollTo({ y: Math.max(0, attentionY - 12), animated: true });

  const stats: StatProps[] = [
    {
      icon: FolderKanban,
      label: tr("المشاريع النشطة", "Active projects"),
      value: num(t.projects.active),
      note: tr(`مكتملة ${num(t.projects.done)} · متوقفة ${num(t.projects.paused)} · مخطط ${num(t.projects.planned)}`, `${t.projects.done} done · ${t.projects.paused} paused · ${t.projects.planned} planned`),
      onPress: () => router.navigate("/"),
    },
    {
      icon: TrendingUp,
      label: tr("الإنجاز الكلي", "Overall progress"),
      value: pct(t.ratio),
      note: tr(`${num(t.tasks.done)} من ${num(t.tasks.total)} مهمة`, `${t.tasks.done} of ${t.tasks.total} tasks`),
      onPress: () => router.push("/reports"),
    },
    {
      icon: Clock3,
      label: tr("مهام متأخرة", "Late tasks"),
      value: num(t.tasks.late),
      danger: t.tasks.late > 0,
      note: tr(`المتبقي ${num(t.tasks.left)} · متوقفة ${num(t.tasks.blocked)}`, `${t.tasks.left} left · ${t.tasks.blocked} blocked`),
      onPress: toAttention,
    },
    {
      icon: Bug,
      label: tr("أخطاء مفتوحة", "Open bugs"),
      value: num(o.bugs.open),
      danger: o.bugs.late > 0,
      note: tr(`متأخرة ${num(o.bugs.late)} · حرجة ${num(o.bugs.critical_open)}`, `${o.bugs.late} late · ${o.bugs.critical_open} critical`),
      onPress: () => router.push("/bugs"),
    },
  ];

  return (
    <ScrollView
      ref={scroll}
      contentContainerStyle={[styles.page, { paddingBottom: BAR_SPACE + 16 }]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={reload} tintColor={c.accent} colors={[c.accent]} />}
    >
      <DashHero
        user={user}
        numbers={
          user.role === "ceo"
            ? [
                { label: tr("مشاريع نشطة", "Active"), value: num(t.projects.active), onPress: () => router.navigate("/") },
                { label: tr("الإنجاز", "Progress"), value: pct(t.ratio), onPress: () => router.push("/reports") },
                { label: tr("مهام متأخرة", "Late"), value: num(t.tasks.late), alert: t.tasks.late > 0, onPress: toAttention },
              ]
            : undefined
        }
        team={user.role === "lead" ? { name: ownTeam ? pickName(lang, ownTeam.name, ownTeam.name_en) : tr("فريقك", "Your team"), shares: teamShares(o, user.team_id) } : undefined}
        projects={user.role === "pm" ? o.projects.filter((p) => p.state !== "done") : undefined}
      />

      {/* The CEO: new things in the inbox, one line that opens it. */}
      {waiting.length > 0 && (
        <Pressable
          onPress={() => router.push("/inbox")}
          accessibilityRole="link"
          style={({ pressed }) => [styles.inbox, { backgroundColor: c.accentSoft, borderColor: pressed ? c.accent : c.lineStrong }]}
        >
          <Inbox size={18} color={c.accentInk} />
          <Txt size={14} style={{ flex: 1, color: c.accentInk }}>
            <Txt size={14} weight="semibold" style={{ color: c.accentInk }}>
              {tr(`في ملاحظات المتابعة ما ينتظرك: ${num(waiting.length)}`, `Monitoring notes waiting for you: ${waiting.length}`)}
            </Txt>
            {requests > 0 && tr(` · منها طلبات: ${num(requests)}`, ` · requests: ${requests}`)}
          </Txt>
          <ChevronLeft size={16} color={c.accentInk} style={lang === "en" ? styles.flip : undefined} />
        </Pressable>
      )}

      {monitor && (
        <View style={styles.between}>
          <Txt size={17} weight="semibold">
            {tr("ملخص المتابعة", "Follow-up summary")}
          </Txt>
          <Txt size={12} tone="muted">
            {tr(`حتى ${day(o.today)}`, `Up to ${day(o.today)}`)}
          </Txt>
        </View>
      )}
      <View style={styles.grid}>
        {stats.map((s) => (
          <Stat key={s.label} {...s} />
        ))}
      </View>

      {user.role === "pm" && <PmWeek today={o.today} people={people} />}

      {monitor ? (
        <View onLayout={(e) => setAttentionY(e.nativeEvent.layout.y)}>
          <FollowUp projects={o.projects} />
        </View>
      ) : (
        <View onLayout={(e) => setAttentionY(e.nativeEvent.layout.y)} style={[styles.box, { backgroundColor: c.card, borderColor: c.line }]}>
          <View style={styles.title}>
            <AlertTriangle size={17} color={c.danger} />
            <Txt size={17} weight="semibold">
              {tr("مشاريع تحتاج إلى قرار", "Projects that need a decision")}
            </Txt>
          </View>
          {t.attention.length === 0 ? (
            <Txt size={14} tone="muted">
              {tr("كل المشاريع في موعدها وعلى خطتها.", "Every project is on time and on plan.")}
            </Txt>
          ) : (
            t.attention.map((p) => <ProjectLine key={p.id} p={p} />)
          )}
        </View>
      )}

      <View style={[styles.box, { backgroundColor: c.card, borderColor: c.line }]}>
        <Txt size={17} weight="semibold">
          {tr("مستوى الفرق", "Team levels")}
        </Txt>
        {o.teams.length === 0 ? (
          <Txt size={14} tone="muted">
            {tr("لا توجد مهام لفرق بعد.", "No team tasks yet.")}
          </Txt>
        ) : (
          o.teams.map((team) => {
            const name = pickName(lang, team.name, team.name_en);
            return (
              <Pressable
                key={team.team_id}
                onPress={() => router.push({ pathname: "/teams/[id]", params: { id: String(team.team_id) } })}
                accessibilityRole="link"
                style={({ pressed }) => [styles.line, pressed && { backgroundColor: c.card2 }]}
              >
                <View style={styles.between}>
                  <Txt size={14} weight="medium" numberOfLines={1} style={{ flexShrink: 1 }}>
                    {name}
                  </Txt>
                  <Txt size={12} tone="muted">
                    {tr(`${num(team.members)} أشخاص · مفتوحة ${num(team.open)} · متأخرة ${num(team.late)}`, `${team.members} people · ${team.open} open · ${team.late} late`)}
                  </Txt>
                </View>
                <ProgressBar value={team.ratio} label={tr(`إنجاز ${name}`, `${name} done`)} />
              </Pressable>
            );
          })
        )}
      </View>

      <View style={[styles.box, { backgroundColor: c.card, borderColor: c.line }]}>
        <Txt size={17} weight="semibold">
          {tr("ملخص الموظفين", "Staff summary")}
        </Txt>
        {o.people.slice(0, 6).map((r, i) => {
          const u = people.get(r.user_id);
          const href = u && personHref(user, u, projectsForLinks);
          return (
            <Pressable
              key={r.user_id}
              disabled={!href}
              onPress={() => router.push({ pathname: "/performance/[id]", params: { id: String(r.user_id) } })}
              accessibilityRole={href ? "link" : undefined}
              style={({ pressed }) => [styles.person, i > 0 && { borderTopWidth: 1, borderColor: c.line }, pressed && { backgroundColor: c.card2 }]}
            >
              {u && <Avatar user={u} size={28} />}
              <Txt size={14} numberOfLines={1} style={{ flex: 1 }}>
                {u ? pickName(lang, u.name, u.name_en) : "-"}
              </Txt>
              <Txt size={12} tone="muted">
                {tr(`مفتوحة ${num(r.open)} · منجزة ${num(r.done)}`, `${r.open} open · ${r.done} done`)}
              </Txt>
              {r.late > 0 && <Pill tone="blocked" label={tr(`متأخرة ${num(r.late)}`, `${r.late} late`)} />}
            </Pressable>
          );
        })}
      </View>

      <View style={[styles.box, { backgroundColor: c.card, borderColor: c.line }]}>
        <View style={styles.title}>
          <Megaphone size={17} color={c.muted} />
          <Txt size={17} weight="semibold">
            {tr("آخر الإعلانات", "Latest announcements")}
          </Txt>
        </View>
        {announcements.length === 0 ? (
          <Txt size={14} tone="muted">
            {tr("لا إعلانات بعد.", "No announcements yet.")}
          </Txt>
        ) : (
          announcements.slice(0, 3).map((a) => (
            <Pressable
              key={a.id}
              onPress={() => router.push({ pathname: "/announcements/[id]", params: { id: String(a.id) } })}
              accessibilityRole="link"
              style={({ pressed }) => [styles.line, pressed && { backgroundColor: c.card2 }]}
            >
              <View style={styles.inline}>
                {a.important && <Pill tone="progress" label={tr("مهم", "Important")} />}
                <Txt size={14} weight="medium" numberOfLines={1} style={{ flex: 1 }}>
                  {a.title}
                </Txt>
              </View>
              <Txt size={12} tone="muted">
                {tr(`شاهده ${num(a.seen_count)} من ${num(a.audience_count)}`, `Seen by ${a.seen_count} of ${a.audience_count}`)}
              </Txt>
            </Pressable>
          ))
        )}
      </View>

      {/* Birthdays: for monitoring only (the client, 7 December 2026: not on the CEO's dashboard). */}
      {monitor && <Birthdays viewer={user} people={users} today={o.today} />}

      <Txt size={11} tone="faint">
        {tr(
          "«متأخر عن الخطة»: مشروع نشط إنجازه أقل من الخطة بأكثر من 15 نقطة (الخطة = الأيام المنقضية من مدته). الخط الرفيع على الشريط: أين يجب أن يكون اليوم.",
          '"Behind the plan": an active project more than 15 points behind (the plan = the share of its days gone). The thin mark on a bar: where it should be today.',
        )}
      </Txt>
    </ScrollView>
  );
}

interface StatProps {
  icon: LucideIcon;
  label: string;
  value: string;
  note: string;
  danger?: boolean;
  onPress: () => void;
}

/** One of the four numbers: an icon, the number, what it counts and a short note. The whole card opens its page. */
function Stat({ icon: Icon, label, value, note, danger, onPress }: StatProps) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      accessibilityLabel={`${label} ${value}. ${note}`}
      style={({ pressed }) => [styles.stat, { backgroundColor: c.card, borderColor: pressed ? c.accent : c.line }]}
    >
      <View style={[styles.icon, { backgroundColor: danger ? c.dangerSoft : c.accentSoft }]}>
        <Icon size={18} color={danger ? c.danger : c.accentInk} />
      </View>
      <Txt size={22} weight="semibold" tone={danger ? "danger" : "text"} style={{ lineHeight: 30 }}>
        {value}
      </Txt>
      <Txt size={13} weight="medium" numberOfLines={1}>
        {label}
      </Txt>
      <Txt size={11} tone={danger ? "danger" : "muted"} numberOfLines={2}>
        {note}
      </Txt>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 14 },
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  inline: { flexDirection: "row", alignItems: "center", gap: 8 },
  title: { flexDirection: "row", alignItems: "center", gap: 8 },
  inbox: { flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  stat: { width: "48.4%", flexGrow: 1, borderWidth: 1, borderRadius: 16, padding: 12, gap: 2 },
  icon: { width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center", marginBottom: 6 },
  box: { borderWidth: 1, borderRadius: 16, padding: 14, gap: 10 },
  line: { gap: 6, borderRadius: 10, paddingVertical: 6, paddingHorizontal: 4, marginHorizontal: -4 },
  person: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 9 },
  flip: { transform: [{ scaleX: -1 }] },
});
