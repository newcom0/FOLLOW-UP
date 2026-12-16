// The top of the dashboard: a dark wine banner (the pages bar's colours, always dark like the website's) with
// "Good evening, Maryam" and the date and time, then what this job looks at first, as on the website:
// - the CEO: one line on what the platform is for and today's three numbers (CeoHero);
// - the team leader: how the team's tasks split four ways, as one bar and four shares (LeadSphere's numbers);
// - the department manager: a ring with the progress of the projects they run, and those projects (PmOrbit's);
// - monitoring and evaluation: who is signed in and the way to all the reports (MonitorSummary's banner).
// Every number and line here opens the page it counts.
import { router } from "expo-router";
import { ChevronLeft } from "lucide-react-native";
import { Pressable, StyleSheet, View } from "react-native";
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from "react-native-svg";
import type { ProjectRow } from "@/features/reports";
import type { TeamShares } from "@/features/reports/compute";
import type { User } from "@/shared/api/types";
import { useMinuteClock } from "@/shared/lib/clock";
import { roleName } from "@/shared/lib/site";
import { pickName, useFmt } from "~/shared/lib/i18n";
import { useTheme } from "~/shared/lib/theme";
import { Txt } from "~/shared/ui";

// Colours on the dark banner (the website's --hero-tint, --hero-soft and its soft red for "late").
const WHITE = "#ffffff";
const TINT = "#f2dace";
const SOFT = "rgba(255,255,255,0.72)";
const ALERT = "#ffb9b1";

/** Good morning / afternoon / evening, by the hour (the website's greetingFor). */
function hello(hour: number) {
  if (hour >= 5 && hour < 12) return { ar: "صباح الخير", en: "Good morning" };
  if (hour >= 12 && hour < 17) return { ar: "نهارك سعيد", en: "Good afternoon" };
  return { ar: "مساء الخير", en: "Good evening" };
}

export interface HeroNumber {
  label: string;
  value: string;
  alert?: boolean;
  onPress: () => void;
}

interface Props {
  user: User;
  /** The CEO's three numbers. */
  numbers?: HeroNumber[];
  /** The team leader's team, its name and its tasks split four ways. */
  team?: { name: string; shares: TeamShares };
  /** The department manager's projects (not done). */
  projects?: ProjectRow[];
}

export function DashHero({ user, numbers, team, projects }: Props) {
  const { c } = useTheme();
  const { tr, lang } = useFmt();
  const now = new Date(useMinuteClock() || Date.now());
  const h = hello(now.getHours());
  const first = pickName(lang, user.name, user.name_en).split(" ")[0];
  const locale = lang === "ar" ? "ar-IQ-u-nu-latn" : "en-GB";
  const when = `${new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long" }).format(now)} · ${new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit" }).format(now)}`;

  return (
    <View style={styles.hero} accessibilityRole="header">
      {/* The banner: the bar's wine, top to bottom, and two soft ridges along the bottom (a drawing, not a photo). */}
      <Svg style={StyleSheet.absoluteFill} preserveAspectRatio="none" viewBox="0 0 400 300">
        <Defs>
          <LinearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={c.rail.top} />
            <Stop offset="0.6" stopColor={c.rail.mid} />
            <Stop offset="1" stopColor={c.rail.bottom} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="400" height="300" fill="url(#sky)" />
        <Path d="M0 300V236l40-12 30 9 46-26 34 16 26-7 50 23 38-29 30 12 42-24 64 34V300z" fill="#fff" fillOpacity="0.05" />
        <Path d="M0 300V262l50-14 38 12 34-9 54 18 46-27 38 21 50-12 42 15 48-20V300z" fill="#fff" fillOpacity="0.06" />
      </Svg>

      <View>
        <Txt size={24} weight="semibold" style={{ color: WHITE }}>
          {tr(h.ar, h.en)}
          {tr("، ", ", ")}
          <Txt size={24} weight="semibold" style={{ color: TINT }}>
            {first}
          </Txt>
        </Txt>
        <Txt size={13} style={{ color: SOFT }}>
          {when}
        </Txt>
      </View>

      {numbers && <CeoPart numbers={numbers} />}
      {team && <LeadPart team={team} />}
      {projects && <PmPart user={user} projects={projects} />}
      {!numbers && !team && !projects && (
        <Txt size={13} style={{ color: SOFT }}>
          {roleName(user, lang)}
        </Txt>
      )}

      <Pressable
        onPress={() => router.push("/reports")}
        accessibilityRole="link"
        style={({ pressed }) => [styles.reports, { backgroundColor: pressed ? TINT : WHITE }]}
      >
        <Txt size={14} weight="medium" style={{ color: c.ball.ink }}>
          {tr("كل التقارير", "All reports")}
        </Txt>
      </Pressable>
    </View>
  );
}

/** The CEO: what the platform is for, and today's numbers (each opens its page). */
function CeoPart({ numbers }: { numbers: HeroNumber[] }) {
  const { tr } = useFmt();
  return (
    <>
      <Txt size={28} weight="semibold" style={{ color: WHITE }}>
        {tr("كل ما في الشركة،\nفي مكان واحد.", "Everything in the company,\nin one place.")}
      </Txt>
      <View style={styles.numbers}>
        {numbers.map((n) => (
          <Pressable key={n.label} onPress={n.onPress} accessibilityRole="link" accessibilityLabel={`${n.label} ${n.value}`} style={({ pressed }) => [styles.number, pressed && styles.pressed]}>
            <Txt size={22} weight="semibold" style={{ color: n.alert ? ALERT : WHITE }}>
              {n.value}
            </Txt>
            <Txt size={12} style={{ color: SOFT }} numberOfLines={1}>
              {n.label}
            </Txt>
          </Pressable>
        ))}
      </View>
    </>
  );
}

// The team's four kinds of task, each with its colour (the website's spheres: blush, dusty rose, mauve, wine).
const PARTS = [
  { key: "done", ar: "مكتملة", en: "Done", color: "#e7c4b8" },
  { key: "doing", ar: "قيد التنفيذ", en: "In progress", color: "#cf8a90" },
  { key: "review", ar: "قيد المراجعة", en: "In review", color: "#a5617f" },
  { key: "blocked", ar: "متوقفة", en: "Blocked", color: "#e0457f" },
] as const;

/** The team leader: the team's tasks as one bar cut four ways, and the four shares under it. */
function LeadPart({ team }: { team: { name: string; shares: TeamShares } }) {
  const { tr, num, pct } = useFmt();
  const { shares } = team;
  const parts = PARTS.map((p) => ({ ...p, value: shares[p.key], share: shares.total ? shares[p.key] / shares.total : 0 }));
  return (
    <Pressable onPress={() => router.push("/reports")} accessibilityRole="link" style={({ pressed }) => [{ gap: 12 }, pressed && styles.pressed]}>
      <Txt size={13} style={{ color: SOFT }}>
        {tr(`مهام ${team.name}: ${num(shares.total)}`, `${team.name}'s tasks: ${shares.total}`)}
        {shares.late > 0 && <Txt size={13} style={{ color: ALERT }}>{tr(` · متأخرة ${num(shares.late)}`, ` · ${shares.late} late`)}</Txt>}
      </Txt>
      <View style={styles.split}>
        {parts.filter((p) => p.value > 0).map((p) => (
          <View key={p.key} style={{ flex: p.value, backgroundColor: p.color }} />
        ))}
        {shares.total === 0 && <View style={{ flex: 1, backgroundColor: "rgba(255,255,255,0.15)" }} />}
      </View>
      <View style={styles.legend}>
        {parts.map((p) => (
          <View key={p.key} style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: p.color }]} />
            <View>
              <Txt size={20} weight="regular" style={{ color: WHITE, lineHeight: 26 }}>
                {pct(p.share)}
              </Txt>
              <Txt size={11} style={{ color: SOFT }}>
                {tr(`${p.ar}: ${num(p.value)}`, `${p.en}: ${p.value}`)}
              </Txt>
            </View>
          </View>
        ))}
      </View>
    </Pressable>
  );
}

const RING = 34;
const RING_LENGTH = 2 * Math.PI * RING;

/** The department manager: a ring with the progress of the projects they run, and each project (it opens its board). */
function PmPart({ user, projects }: { user: User; projects: ProjectRow[] }) {
  const { tr, lang, num, pct } = useFmt();
  const mine = projects.filter((p) => p.pm_id === user.id && p.state !== "done").sort((a, b) => b.total - a.total);
  const total = mine.reduce((s, p) => s + p.total, 0);
  const done = mine.reduce((s, p) => s + p.done, 0);
  const late = mine.reduce((s, p) => s + p.late, 0);
  const behind = mine.filter((p) => p.behind || p.overdue).length;
  const ratio = total ? done / total : 0;
  return (
    <View style={{ gap: 12 }}>
      <View style={styles.ringRow}>
        <View accessible accessibilityLabel={tr(`إنجاز مشاريعك ${pct(ratio)}`, `Your projects are ${pct(ratio)} done`)}>
          <Svg width={84} height={84} viewBox="0 0 84 84">
            <Circle cx={42} cy={42} r={RING} stroke="rgba(255,255,255,0.14)" strokeWidth={7} fill="none" />
            <Circle
              cx={42}
              cy={42}
              r={RING}
              stroke={TINT}
              strokeWidth={7}
              fill="none"
              strokeLinecap="round"
              strokeDasharray={`${RING_LENGTH * ratio} ${RING_LENGTH}`}
              transform="rotate(-90 42 42)"
            />
          </Svg>
          <View style={styles.ringText}>
            <Txt size={17} weight="semibold" style={{ color: WHITE }}>
              {pct(ratio)}
            </Txt>
          </View>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Txt size={14} weight="medium" style={{ color: WHITE }}>
            {tr(`مشاريعك: ${num(mine.length)}`, `Your projects: ${mine.length}`)}
          </Txt>
          <Txt size={12} style={{ color: SOFT }}>
            {tr(`${num(done)} من ${num(total)} مهمة منجزة`, `${done} of ${total} tasks done`)}
          </Txt>
          {(late > 0 || behind > 0) && (
            <Txt size={12} style={{ color: ALERT }}>
              {tr(`متأخرة ${num(late)} · تحتاج قراراً ${num(behind)}`, `${late} late · ${behind} need a decision`)}
            </Txt>
          )}
        </View>
      </View>
      {mine.slice(0, 5).map((p) => (
        <Pressable
          key={p.id}
          onPress={() => router.push({ pathname: "/projects/[id]", params: { id: String(p.id) } })}
          accessibilityRole="link"
          style={({ pressed }) => [styles.planet, { backgroundColor: pressed ? "rgba(255,255,255,0.14)" : "rgba(255,255,255,0.07)" }]}
        >
          {/* A project behind its plan is the deep wine one, as on the website's orbit. */}
          <View style={[styles.dot, { marginTop: 0, backgroundColor: p.behind || p.overdue ? "#e0457f" : TINT }]} />
          <Txt size={13} style={{ color: WHITE, flex: 1 }} numberOfLines={1}>
            {pickName(lang, p.name, p.name_en)}
          </Txt>
          <Txt size={12} style={{ color: SOFT }}>
            {pct(p.ratio)}
          </Txt>
          <ChevronLeft size={14} color={SOFT} style={lang === "en" ? styles.flip : undefined} />
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: 24, overflow: "hidden", padding: 20, gap: 14 },
  numbers: { flexDirection: "row", gap: 8 },
  number: { flex: 1, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 8, backgroundColor: "rgba(255,255,255,0.08)" },
  pressed: { opacity: 0.7 },
  reports: { alignSelf: "flex-start", height: 42, borderRadius: 21, paddingHorizontal: 20, justifyContent: "center" },
  split: { flexDirection: "row", height: 12, borderRadius: 6, overflow: "hidden", gap: 2 },
  legend: { flexDirection: "row", flexWrap: "wrap", rowGap: 10 },
  legendItem: { width: "50%", flexDirection: "row", alignItems: "flex-start", gap: 8 },
  dot: { width: 10, height: 10, borderRadius: 5, marginTop: 8 },
  ringRow: { flexDirection: "row", alignItems: "center", gap: 14 },
  ringText: { position: "absolute", top: 0, bottom: 0, left: 0, right: 0, alignItems: "center", justifyContent: "center" },
  planet: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9 },
  flip: { transform: [{ scaleX: -1 }] },
});
