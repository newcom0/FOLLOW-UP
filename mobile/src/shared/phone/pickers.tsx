// What a browser opens by itself (a list to choose from, a day, a time, a colour, a question), as the app's own windows.
// Each is asked for from anywhere and answers once: `const day = await pickDate({ title, value })`. The answer is null when
// it was closed without choosing, and "" when the choice was taken away. They stand over what is open at that moment.
import { Check, ChevronLeft, ChevronRight, Search, type LucideIcon } from "lucide-react";
import { createElement, isValidElement, useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import { useFmt } from "@/shared/lib/i18n";
import { matches, today } from "@/shared/lib/utils";
import { Text } from "@/shared/theme/text";
import { FONT } from "@/shared/theme/tw";
import { useStyles, useTheme, type Theme } from "@/shared/theme/theme";
import { ColorPicker, HEX_COLOR } from "@/shared/ui/color-picker";
import { Sheet, type SheetProps } from "@/shared/ui/sheet";
import { FootButton, WindowHead, Words, WORDS } from "@/shared/ui/window-bits";
import { FootPlace, PAD } from "@/shared/ui/window-places";
import { Calendar, isoMonth, monthOf, MonthWheels, two } from "./calendar";
import { pick } from "./haptics";
import { drawOver, GROUND, LayerHost, useLeft } from "./layers";
import { LARGEST, Wheel } from "./wheel";

/** Once, beside the app's screens. (Every window over them has a place for these of its own.) */
export const Pickers = () => <LayerHost layer={GROUND} />;

/* ── Asking and answering ── */
interface Asking<T> {
  open: boolean;
  answer: (v: T | null) => void;
  gone: () => void;
}
function ask<T>(draw: (a: Asking<T>) => ReactElement, late = false): Promise<T | null> {
  return new Promise((resolve) => {
    // A promise is answered only once: what comes after it is not heard.
    if (!drawOver((done) => <Asked<T> draw={draw} late={late} end={resolve} done={done} />, () => resolve(null))) resolve(null);
  });
}
function Asked<T>({ draw: Draw, late, end, done }: { draw: (a: Asking<T>) => ReactElement; late: boolean; end: (v: T | null) => void; done: () => void }) {
  const [waits, setWaits] = useState(true), left = useLeft(), open = waits && !left;
  const said = useRef<T | null>(null);
  // Heard while the window goes down; `late`, when it is gone (another window may come up then).
  useEffect(() => {
    if (!open && !late) end(said.current);
  }, [open, late, end]);
  return (
    <Draw
      open={open}
      answer={(v) => {
        if (!open) return;
        said.current = v;
        setWaits(false);
      }}
      gone={() => {
        done();
        if (late) setTimeout(() => end(said.current), 30);
        else end(said.current);
      }}
    />
  );
}

/** Their one window: a title, what is in it, its buttons. */
function Window<T, R = never>({ asking, title, foot, ...p }: { asking: Asking<T>; title?: string; foot?: ReactNode } & Partial<Omit<SheetProps<R>, "open" | "onClose" | "onGone" | "head" | "hasFoot" | "foot">>) {
  const sheet = useRef<{ leave: () => void }>(null);
  return (
    <Sheet<R>
      pad={PAD.dlg}
      {...p}
      own
      open={asking.open}
      onClose={() => asking.answer(null)}
      onGone={asking.gone}
      handle={sheet}
      widest={480}
      label={title}
      hasFoot={!!foot}
      foot={foot && <FootPlace of="dlg">{foot}</FootPlace>}
      head={<WindowHead title={title} side={PAD.dlg.side} onClose={() => sheet.current?.leave()} />}
    />
  );
}

/* ── One of a list ── */
export interface PickOption {
  value: string;
  label: string;
  disabled?: boolean;
  /** The name of the ones it stands with. */
  group?: string;
  /** A short line under it. */
  note?: string;
}
type Row = { name: string } | { o: PickOption };
const SEARCH_OVER = 12;
const highOf = (r: Row) => ("name" in r ? 38 : (r.o.note ? 62 : 48) + (r.o.label.length > 40 ? 21 : 0));

export const pickOne = (p: { title?: string; options: PickOption[]; value?: string | null }) => ask<string>((a) => <ListWindow asking={a} {...p} />);
function ListWindow({ asking, title, options, value }: { asking: Asking<string>; title?: string; options: PickOption[]; value?: string | null }) {
  const { tr } = useFmt();
  const s = useStyles(make);
  const { c } = useTheme();
  const [q, setQ] = useState("");
  const search = options.length > SEARCH_OVER;
  const { rows, tops } = useMemo(() => {
    const rows: Row[] = [];
    let group: string | undefined;
    for (const o of options) {
      if (!matches(q, o.label, o.note, o.group)) continue;
      if (o.group && o.group !== group) rows.push({ name: o.group });
      group = o.group;
      rows.push({ o });
    }
    const tops = [0];
    for (const r of rows) tops.push(tops[tops.length - 1] + highOf(r));
    return { rows, tops };
  }, [options, q]);
  const at = rows.findIndex((r) => "o" in r && r.o.value === value);
  return (
    <Window<string, Row>
      asking={asking}
      title={title || tr("اختر", "Choose")}
      tall={search}
      pad={{ side: 10, top: search ? 6 : 0, bottom: 12 }}
      top={
        search && (
          <>
            <View style={s.search}>
              <Search size={17} color={c.muted} />
              <TextInput value={q} onChangeText={setQ} placeholder={tr("ابحث", "Search")} accessibilityLabel={tr("ابحث", "Search")} placeholderTextColor={c.faint} autoCorrect={false} returnKeyType="search" style={s.searchWords} />
            </View>
            {!rows.length && (
              <Text accessibilityLiveRegion="polite" style={[s.note, s.nothing]}>
                {tr("لا نتائج", "No results")}
              </Text>
            )}
          </>
        )
      }
      list={{
        data: rows,
        keyOf: (r) => ("name" in r ? `g:${r.name}` : `o:${r.o.value}`),
        high: (i) => ({ length: tops[i + 1] - tops[i], offset: tops[i] }),
        // The chosen one in sight, with a few before it.
        at: !q && at > 5 ? at - 4 : undefined,
        row: ({ item: r }) =>
          "name" in r ? (
            <Text accessibilityRole="header" numberOfLines={1} maxFontSizeMultiplier={LARGEST} style={[s.group, { height: highOf(r) }]}>
              {r.name}
            </Text>
          ) : (
            <Pressable
              onPress={() => {
                pick();
                asking.answer(r.o.value);
              }}
              disabled={r.o.disabled}
              accessibilityRole="radio"
              accessibilityState={{ checked: r.o.value === value, disabled: r.o.disabled }}
              style={({ pressed }) => [s.option, { height: highOf(r) }, pressed && { backgroundColor: c.chip }]}
            >
              <View style={s.optionWords}>
                <Text numberOfLines={2} maxFontSizeMultiplier={LARGEST} style={[s.label, r.o.value === value && s.chosen, r.o.disabled && s.faint]}>
                  {r.o.label}
                </Text>
                {!!r.o.note && (
                  <Text numberOfLines={1} maxFontSizeMultiplier={LARGEST} style={s.note}>
                    {r.o.note}
                  </Text>
                )}
              </View>
              {r.o.value === value && <Check size={18} strokeWidth={2.5} color={c.accentInk} />}
            </Pressable>
          ),
      }}
    >
      {null}
    </Window>
  );
}

/* ── A day, a month, a time ── */
interface Limits {
  title?: string;
  value?: string | null;
  min?: string;
  max?: string;
  /** Also "no day": the answer is "". */
  clearable?: boolean;
}
const inside = (v: string, min?: string, max?: string) => (!min || v >= min) && (!max || v <= max);
/** What can be done besides choosing: "" is no choice. */
function Clear({ asking, clearable, value }: { asking: Asking<string>; clearable?: boolean; value?: string | null }) {
  const { tr } = useFmt();
  return clearable && value ? <FootButton onPress={() => asking.answer("")}>{tr("امسح", "Clear")}</FootButton> : null;
}

/** "2026-12-28" */
export const pickDate = (p: Limits) => ask<string>((a) => <DateWindow asking={a} {...p} />);
function DateWindow({ asking, title, value, min, max, clearable }: Limits & { asking: Asking<string> }) {
  const { tr } = useFmt();
  const now = today();
  const choose = (day: string) => {
    pick();
    asking.answer(day);
  };
  const [far, setFar] = useState(false);
  const [own] = useState(() => (min || max ? { min: min?.slice(0, 10) || undefined, max: max?.slice(0, 10) || undefined } : {}));
  const hasNow = inside(now, own.min, own.max);
  return (
    <Window
      asking={asking}
      steady
      headOnly={far}
      title={title || tr("اختر يوماً", "Choose a day")}
      foot={
        (hasNow || (clearable && value)) && (
          <>
            {hasNow && <FootButton onPress={() => choose(now)}>{tr("اليوم", "Today")}</FootButton>}
            <Clear asking={asking} clearable={clearable} value={value} />
          </>
        )
      }
    >
      <Calendar value={value ?? ""} onPick={choose} onFar={setFar} {...own} />
    </Window>
  );
}

/** "2026-12" */
export const pickMonth = (p: Limits) => ask<string>((a) => <MonthWindow asking={a} {...p} />);
function MonthWindow({ asking, title, value, min, max, clearable }: Limits & { asking: Asking<string> }) {
  const { tr } = useFmt();
  const [month, setMonth] = useState(() => monthOf(value || today()));
  const ok = inside(isoMonth(month), min?.slice(0, 7), max?.slice(0, 7));
  return (
    <Window
      asking={asking}
      steady
      headOnly
      title={title || tr("اختر شهراً", "Choose a month")}
      foot={
        <>
          <FootButton kind="main" disabled={!ok} onPress={() => asking.answer(isoMonth(month))}>
            {tr("اختر", "Choose")}
          </FootButton>
          <Clear asking={asking} clearable={clearable} value={value} />
        </>
      }
    >
      <MonthWheels month={month} onMonth={setMonth} min={min} max={max} />
    </Window>
  );
}

const HOURS_AR = Array.from({ length: 12 }, (_, i) => String(i + 1)), HOURS_EN = Array.from({ length: 24 }, (_, i) => two(i));
const MINUTES = Array.from({ length: 60 }, (_, i) => two(i));
const HALVES = ["ص", "م"];
/** "14:05" as the website writes a time: 2:05 م, 14:05. */
const timeWords = (t: string, ar: boolean) => (ar ? `${Number(t.slice(0, 2)) % 12 || 12}:${t.slice(3, 5)} ${HALVES[Number(t.slice(0, 2)) < 12 ? 0 : 1]}` : t.slice(0, 5));

/** "14:05" */
export const pickTime = (p: Limits) => ask<string>((a) => <TimeWindow asking={a} {...p} />);
function TimeWindow({ asking, title, value, min, max, clearable }: Limits & { asking: Asking<string> }) {
  const { tr, lang } = useFmt();
  const s = useStyles(make);
  const [t, setT] = useState(() => {
    const now = new Date();
    const [h, m] = value ? value.split(":").map(Number) : [now.getHours(), now.getMinutes()];
    return { h, m };
  });
  const said = `${two(t.h)}:${two(t.m)}`, ar = lang === "ar";
  return (
    <Window
      asking={asking}
      steady
      headOnly
      title={title || tr("اختر الوقت", "Choose a time")}
      foot={
        <>
          <FootButton kind="main" disabled={!inside(said, min?.slice(0, 5), max?.slice(0, 5))} onPress={() => asking.answer(said)}>
            {tr("اختر", "Choose")}
          </FootButton>
          <Clear asking={asking} clearable={clearable} value={value} />
        </>
      }
    >
      {/* Hours, then minutes, from the left in both languages, as a clock shows them. */}
      <View style={s.time}>
        {ar && <Wheel label="ص أو م" values={HALVES} at={t.h < 12 ? 0 : 1} onTurn={(i) => setT((t) => ({ ...t, h: (t.h % 12) + i * 12 }))} />}
        {ar ? (
          <Wheel label="الساعة" values={HOURS_AR} at={(t.h + 11) % 12} onTurn={(i) => setT((t) => ({ ...t, h: ((i + 1) % 12) + (t.h < 12 ? 0 : 12) }))} />
        ) : (
          <Wheel label="Hour" values={HOURS_EN} at={t.h} onTurn={(h) => setT((t) => ({ ...t, h }))} />
        )}
        <Text style={s.colon}>:</Text>
        <Wheel label={tr("الدقيقة", "Minute")} values={MINUTES} at={t.m} onTurn={(m) => setT((t) => ({ ...t, m }))} />
      </View>
    </Window>
  );
}

/** "2026-12-28T14:05" */
export const pickDateTime = (p: Limits) => ask<string>((a) => <DateTimeWindow asking={a} {...p} />);
function DateTimeWindow({ asking, title, value, min, max, clearable }: Limits & { asking: Asking<string> }) {
  const { tr, lang } = useFmt();
  const s = useStyles(make);
  const { c } = useTheme();
  const [far, setFar] = useState(false);
  const [day, setDay] = useState(value?.slice(0, 10) ?? "");
  const [time, setTime] = useState(value?.slice(11, 16) || "09:00");
  const said = `${day}T${time}`;
  const Chevron = lang === "ar" ? ChevronLeft : ChevronRight;
  return (
    <Window
      asking={asking}
      steady
      headOnly={far}
      title={title || tr("اختر اليوم والوقت", "Choose a day and a time")}
      foot={
        <>
          <FootButton kind="main" disabled={!day || !inside(said, min?.slice(0, 16), max?.slice(0, 16))} onPress={() => asking.answer(said)}>
            {tr("اختر", "Choose")}
          </FootButton>
          <Clear asking={asking} clearable={clearable} value={value} />
        </>
      }
    >
      <Calendar
        value={day}
        onFar={setFar}
        onPick={(d) => {
          pick();
          setDay(d);
        }}
        min={min?.slice(0, 10)}
        max={max?.slice(0, 10)}
      />
      <Pressable
        accessibilityRole="button"
        onPress={() => void pickTime({ title: tr("الوقت", "Time"), value: time }).then((t) => t && setTime(t))}
        style={({ pressed }) => [s.timeRow, pressed && { backgroundColor: c.chip }]}
      >
        <Text style={s.timeName}>{tr("الوقت", "Time")}</Text>
        <Text style={s.timeSaid}>{timeWords(time, lang === "ar")}</Text>
        <Chevron size={18} color={c.muted} />
      </Pressable>
    </Window>
  );
}

/* ── A colour ── */
/** "#2563eb" */
export const pickColor = (p: { title?: string; value?: string | null }) => ask<string>((a) => <ColorWindow asking={a} {...p} />);
function ColorWindow({ asking, title, value }: { asking: Asking<string>; title?: string; value?: string | null }) {
  const { tr } = useFmt();
  const s = useStyles(make);
  const [hex, setHex] = useState(value && HEX_COLOR.test(value) ? value.toLowerCase() : "#8a8f98");
  const [typed, setTyped] = useState<string | null>(null);
  const words = title || tr("اختر لوناً", "Choose a colour");
  return (
    <Window
      asking={asking}
      steady
      headOnly
      title={words}
      foot={
        <FootButton kind="main" onPress={() => asking.answer(hex)}>
          {tr("اختر", "Choose")}
        </FootButton>
      }
    >
      <ColorPicker wide label={words} value={hex} onChange={setHex} />
      <View style={s.hexRow}>
        <View style={[s.swatch, { backgroundColor: hex }]} />
        <TextInput
          value={typed ?? hex}
          onChangeText={(t) => {
            const full = t.startsWith("#") ? t : `#${t}`;
            setTyped(t);
            if (HEX_COLOR.test(full)) setHex(full.toLowerCase());
          }}
          onBlur={() => setTyped(null)}
          accessibilityLabel={tr("رقم اللون", "The colour's code")}
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={7}
          selectTextOnFocus
          style={s.hex}
        />
      </View>
    </Window>
  );
}

/* ── For the website's fields (html/pickers.ts): `givePickers(fieldPickers)` ── */
const BY_TYPE: Record<string, (p: Limits) => Promise<string | null>> = { date: pickDate, month: pickMonth, time: pickTime, "datetime-local": pickDateTime };
/** Each field of a page asks for its words whenever it is drawn, and making one of these takes the phone a moment. */
const formats = new Map<string, Intl.DateTimeFormat>();
function formatOf(locale: string, month: boolean, small = false, year = true) {
  const key = `${locale} ${month} ${small} ${year}`;
  let f = formats.get(key);
  if (!f) formats.set(key, (f = new Intl.DateTimeFormat(locale, { day: month ? undefined : "numeric", month: small ? "short" : "long", year: year ? "numeric" : undefined })));
  return f;
}
/** There null takes the day away, and undefined is "closed without a choice"; here null is that, and "" takes it away. */
const orNothing = (v: string | null) => v ?? undefined;
export const fieldPickers = {
  one: (p: { title: string; options: PickOption[]; value: string }) => pickOne(p).then(orNothing),
  date: ({ type, ...p }: { type: string; title: string; value: string; min?: string; max?: string }) => (BY_TYPE[type] ?? pickDate)({ ...p, clearable: true }).then(orNothing),
  color: (p: { value: string }) => pickColor(p).then(orNothing),
  /** A day as the website writes days, with its year. In a small field: its month short, and its year only when it is another. */
  dateWords(type: string, value: string, lang: string, small = false) {
    const ar = lang === "ar", locale = ar ? "ar-IQ-u-nu-latn" : "en-GB";
    if (type === "time") return timeWords(value, ar);
    const day = new Date(`${value.slice(0, 7)}-${type === "month" ? "01" : value.slice(8, 10)}T00:00:00`);
    if (Number.isNaN(day.getTime())) return value;
    const words = formatOf(locale, type === "month", small, !small || day.getFullYear() !== new Date().getFullYear()).format(day);
    return type === "datetime-local" ? `${words}${ar ? "،" : ","} ${timeWords(value.slice(11, 16), ar)}` : words;
  },
  dateHint: (type: string, lang: string) => (lang === "ar" ? { time: "اختر الوقت", month: "اختر شهراً" }[type] ?? "اختر يوماً" : { time: "Choose a time", month: "Choose a month" }[type] ?? "Choose a day"),
};

/* ── A question ── */
export const confirm = (p: { title: string; text?: ReactNode; yes?: string; no?: string; danger?: boolean }) => ask<boolean>((a) => <Question asking={a} {...p} />).then((v) => v === true);
function Question({ asking, title, text, yes, no, danger }: { asking: Asking<boolean>; title: string; text?: ReactNode; yes?: string; no?: string; danger?: boolean }) {
  const { tr } = useFmt();
  const s = useStyles(make);
  return (
    <Window
      asking={asking}
      title={title}
      foot={
        <>
          <FootButton kind={danger ? "danger" : "main"} onPress={() => asking.answer(true)}>
            {yes ?? tr("نعم", "Yes")}
          </FootButton>
          <FootButton onPress={() => asking.answer(false)}>{no ?? tr("إلغاء", "Cancel")}</FootButton>
        </>
      }
    >
      <View style={{ minHeight: 2 }}>
        <Words style={s.text}>{text}</Words>
      </View>
    </Window>
  );
}

/* ── What can be done with something: held on a phone, instead of a right click ── */
export interface MenuItem {
  label: string;
  icon?: LucideIcon | ReactElement;
  danger?: boolean;
  disabled?: boolean;
  onPress: () => void;
}
/** The chosen one's `onPress` runs when the window is gone, so it can open another. */
export const menu = (p: { title?: string; items: MenuItem[] }) =>
  ask<number>((a) => <MenuWindow asking={a} {...p} />, true).then((i) => {
    if (i !== null) p.items[i].onPress();
  });
function MenuWindow({ asking, title, items }: { asking: Asking<number>; title?: string; items: MenuItem[] }) {
  const s = useStyles(make);
  const { c } = useTheme();
  return (
    <Window asking={asking} title={title} pad={{ side: 10, top: 0, bottom: 12 }}>
      {items.map(({ label, icon, danger, disabled }, i) => (
        <View key={label} style={i > 0 && s.between}>
          <Pressable
            accessibilityRole="menuitem"
            disabled={disabled}
            onPress={() => {
              pick();
              asking.answer(i);
            }}
            style={({ pressed }) => [s.item, pressed && { backgroundColor: c.chip }, disabled && { opacity: 0.45 }]}
          >
            {icon && (isValidElement(icon) ? icon : createElement(icon, { size: 19, color: danger ? c.danger : c.muted }))}
            <Text style={[s.label, s.itemWords, danger && { color: c.danger }]}>{label}</Text>
          </Pressable>
        </View>
      ))}
    </Window>
  );
}

const make = ({ c }: Theme) =>
  StyleSheet.create({
    search: { flexDirection: "row", alignItems: "center", gap: 9, height: 44, marginHorizontal: PAD.dlg.side, marginBottom: 6, paddingHorizontal: 13, borderWidth: 1, borderColor: c.line, borderRadius: c.radius.lg },
    searchWords: { flex: 1, height: 44, padding: 0, fontFamily: FONT, fontSize: 15, color: c.text },
    group: { paddingHorizontal: 12, paddingTop: 15, ...WORDS, fontWeight: "600", fontSize: 11.5, lineHeight: 18, color: c.muted },
    option: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, borderRadius: 12 },
    optionWords: { flex: 1, minWidth: 0 },
    label: { ...WORDS, fontWeight: "400", fontSize: 15, lineHeight: 23, color: c.text },
    chosen: { fontWeight: "600", color: c.accentInk },
    faint: { color: c.faint },
    note: { ...WORDS, fontSize: 12, lineHeight: 18, color: c.muted },
    nothing: { fontSize: 13.5, lineHeight: 21, textAlign: "center", paddingVertical: 18 },
    time: { flexDirection: "row", direction: "ltr", alignItems: "center", justifyContent: "center", gap: 10, paddingBottom: 6 },
    colon: { ...WORDS, fontWeight: "600", fontSize: 20, lineHeight: 30, color: c.text },
    timeRow: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 52, marginTop: 8, marginHorizontal: -10, paddingHorizontal: 10, borderTopWidth: 1, borderColor: c.line },
    timeName: { flex: 1, ...WORDS, fontSize: 14.5, lineHeight: 22, color: c.text },
    timeSaid: { ...WORDS, fontWeight: "600", fontSize: 15, lineHeight: 23, color: c.text },
    hexRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 20, direction: "ltr" },
    swatch: { width: 44, height: 44, borderRadius: 12, borderWidth: 1, borderColor: c.line },
    hex: { flex: 1, height: 44, paddingHorizontal: 13, paddingVertical: 0, borderWidth: 1, borderColor: c.line, borderRadius: c.radius.lg, fontFamily: FONT, fontSize: 15, color: c.text },
    text: { ...WORDS, fontSize: 14.5, lineHeight: 23, color: c.text },
    between: { borderTopWidth: 1, borderColor: c.line },
    item: { flexDirection: "row", alignItems: "center", gap: 13, minHeight: 52, paddingHorizontal: 12, borderRadius: 12 },
    itemWords: { flex: 1, fontWeight: "500" },
  });
