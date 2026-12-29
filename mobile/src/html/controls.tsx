// The website's fields on the phone: boxes to write in, ticks, choices, lists, dates, files. Each answers its label, its
// form and its `ref` as in the browser.
import { createContext, isValidElement, use, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type ReactElement, type ReactNode, type RefObject } from "react";
import { Pressable, TextInput, unstable_NativeText as NativeText, unstable_NativeView as NativeView, type TextInputProps } from "react-native";
import Svg, { Path } from "react-native-svg";
import { colorOf, type Style } from "./css/compute";
import { boxHere, draw, firstDir, FocusWithin, HereCtx, nativeProps, statesOf, type Here, type Tagged } from "./element";
import { click, defaults, makeEvent, send, under, upFrom, type Control, type PhoneEvent, type Step } from "./events";
import { asksPlace, kindOf, type Kind, type Props } from "./kinds";
import { pickers } from "./pickers";
import { letPageScroll } from "@/shared/phone/field-touch";
import { askForKeys, keysAreDown } from "@/shared/phone/keys-up";

/* ── Labels and forms ── */
const byId = new Map<string, Control>();
const forms = new Map<string, () => unknown>();
interface LabelHold extends Control {
  control: Control | null;
}
const LabelCtx = createContext<LabelHold | null>(null);

export function Label(props: Props) {
  const own = useRef<LabelHold>(null);
  own.current ??= {
    control: null,
    activate() {
      const id = props.htmlFor as string | undefined;
      (id ? byId.get(id) : own.current!.control)?.activate();
    },
  };
  const hold = own.current;
  hold.activate = () => (props.htmlFor ? byId.get(props.htmlFor as string) : hold.control)?.activate();
  return <LabelCtx value={hold}>{draw("label", { ...props, __v: hold })}</LabelCtx>;
}
defaults.label = (s) => (s.control?.activate(), !!s.control);

export function Form(props: Props) {
  const me = useRef<unknown>(null), id = props.id as string | undefined;
  useEffect(() => {
    if (!id) return;
    forms.set(id, () => me.current);
    return () => void forms.delete(id);
  }, [id]);
  const given = props.ref as RefObject<unknown> | ((el: unknown) => void) | undefined;
  const ref = useMemo(
    () => (el: unknown) => {
      me.current = el;
      if (typeof given === "function") given(el);
      else if (given) given.current = el;
    },
    [given],
  );
  return draw("form", { ...props, ref });
}
/** Sends the form that this element stands in (or the one named by `form="…"`). */
export function submit(el: unknown, by?: string) {
  const from = by ? forms.get(by)?.() : el;
  for (const s of upFrom(from))
    if (s.tag === "form") {
      const own = s.props.onSubmit as ((e: PhoneEvent) => void) | undefined;
      own?.(makeEvent("submit", s.el(), { currentTarget: s.el() }));
      return true;
    }
  return false;
}
/**
 * Enter, or "Done" on the keyboard, in a line to write in: as in a browser it presses the form's own button. Without one
 * the form is sent only when this is its one line. Answers whether the form had its say.
 */
function enter(el: unknown): boolean {
  let form: { el: unknown; id?: string } | undefined;
  for (const s of upFrom(el)) if (s.tag === "form") form ??= { el: s.el(), id: s.props.id as string | undefined };
  if (!form) return false;
  const sends = (p: Props) => (p.type ?? "submit") === "submit";
  let button: Step | undefined, lines = 0;
  for (const s of under(form.el)) {
    if (s.tag === "button" && sends(s.props)) button ??= s;
    if (s.tag === "input" && !/^(checkbox|radio|file|hidden|range|color|submit|button)$/.test(String(s.props.type ?? "text"))) lines++;
  }
  // (The buttons at the foot of a window stand outside the form, and name it.)
  if (!button && form.id) for (const s of under(document.body)) if (s.tag === "button" && s.props.form === form.id && sends(s.props)) button ??= s;
  if (button) return button.props.disabled || click(button.el()), true;
  return lines < 2 && submit(el);
}
defaults.button = (s) => {
  const type = s.props.type ?? "submit";
  if (type === "submit") submit(s.el(), s.props.form as string | undefined);
  return true;
};

/* ── What every field has ── */

/** The element as code sees it through `ref` and `e.target`: the drawn one, plus what a field of the browser has. */
function useField(props: Props, own: PropertyDescriptorMap & ThisType<unknown>, activate: () => void) {
  const el = useRef<object>(null);
  const live = useRef({ own, activate });
  useLayoutEffect(() => {
    live.current = { own, activate };
  });
  const control = useRef<Control>(null);
  control.current ??= { activate: () => live.current.activate() };
  const label = use(LabelCtx), id = props.id as string | undefined;
  useEffect(() => {
    const c = control.current!;
    if (label) label.control ??= c;
    if (id) byId.set(id, c);
    return () => {
      if (label?.control === c) label.control = null;
      if (id && byId.get(id) === c) byId.delete(id);
    };
  }, [label, id]);
  const api = useMemo(
    () => () => {
      const all: PropertyDescriptorMap = {};
      for (const name in live.current.own) all[name] = { configurable: true, enumerable: true, get: () => live.current.own[name].get!.call(null), set: (v) => live.current.own[name].set?.call(null, v) };
      all.click = { value: () => (el.current ? click(el.current) : live.current.activate()) };
      // (The phone's own ask who `this` is, and know only the drawn one.)
      const drawn = () => el.current as { focus?(): void; blur?(): void } | null;
      all.focus = { value: () => drawn()?.focus?.() };
      all.blur = { value: () => drawn()?.blur?.() };
      return Object.create(el.current ?? {}, all) as Record<string, unknown>;
    },
    [],
  );
  useImperativeHandle(props.ref as RefObject<unknown> | undefined, api, [api]);
  return { el, api, control: control.current };
}

/** Its kind, with the states a field has. */
function useKind(tag: string, props: Props, live: string[]): { kind: Kind; here: Here } {
  const here = use(HereCtx);
  const states = [...new Set([...statesOf(tag, props, live), ...live])];
  const need = asksPlace(tag, props, here.kind);
  return { here, kind: kindOf(here.kind, tag, props, { states, ...(need & 1 ? { at: 1, last: true } : null) }) };
}
const unseen = (k: Kind) => k.layout === "none" || k.raw.clipPath === "inset(50%)" || (k.raw.opacity === "0" && k.box.position === "absolute");

/* ── Writing ── */
const KEYBOARD: Record<string, TextInputProps["keyboardType"]> = { email: "email-address", number: "numeric", tel: "phone-pad", url: "url", numeric: "number-pad", decimal: "decimal-pad" };
const PLACES = new Set(["email", "url", "password", "tel"]);
const OWN_SIDE = new Set(["text", "search", "email", "url", "tel"]);

const linesOf = (text: string) => text.split("\n").length;
function Written({ tag, props }: { tag: "input" | "textarea"; props: Props }) {
  const long = tag === "textarea", type = (props.type as string) ?? "text";
  const [on, setOn] = useState(false), [free, setFree] = useState(String(props.defaultValue ?? "")), within = use(FocusWithin);
  const value = props.value === undefined ? free : String(props.value ?? "");
  const { kind, here } = useKind(tag, props, [...(on ? ["focus", "focus-within"] : []), ...(value ? [] : ["placeholder-shown"])]);
  const sel = useRef({ start: value.length, end: value.length });
  const [asked, setAsked] = useState<{ start: number; end: number } | undefined>();
  const now = useRef(value);
  useLayoutEffect(() => {
    now.current = value;
  }, [value]);
  // Enter in a box of many lines. The keyboard makes a new line and tells of the key, one before the other as it likes, and may
  // put the last word right in the same step. The line is held until the code has drawn the words: then it is asked whether
  // it wants Enter for itself (it sends a message). If not, the line is taken like any letter.
  const [held, setHeld] = useState<string | null>(null), shown = held ?? value;
  const told = useRef(false), line = useRef<{ text: string; at: number } | null>(null);
  const entered = (text: string, at: number) => {
    const before = text.slice(0, at - 1) + text.slice(at);
    told.current = false;
    line.current = null;
    sel.current = { start: at - 1, end: at - 1 };
    if (before !== now.current) change(before);
    setHeld(text);
  };
  // The phone measures such a box by the words that the keyboard put in it. When the code puts others there (none, after a
  // message was sent), it is measured again: at once, and when the phone has them too.
  const typed = useRef(value), [measured, setMeasured] = useState(0);
  useLayoutEffect(() => {
    if (!long || shown === typed.current) return;
    typed.current = shown;
    const again = () => setMeasured((n) => 1 - n);
    again();
    const t = setTimeout(again, 80);
    return () => clearTimeout(t);
  }, [long, shown]);
  const input = useRef<{ focus(): void; blur(): void; setNativeProps(p: object): void } | null>(null);
  const change = (text: string) => {
    now.current = text;
    if (props.value === undefined) setFree(text);
    const e = makeEvent("change", field.api());
    send(field.el.current, "onChange", e);
    if (props.onInput) (props.onInput as (e: PhoneEvent) => void)(e);
    // What stands behind the page (snow, ink) hears that somebody writes.
    window.dispatchEvent({ type: "input" } as Event);
  };
  useEffect(() => (props.autoFocus ? askForKeys(() => input.current) : undefined), [props.autoFocus]);
  const field = useField(
    props,
    {
      value: { get: () => now.current, set: (v: string) => (setFree(v), (now.current = v), input.current?.setNativeProps({ text: v })) },
      type: { get: () => type },
      name: { get: () => props.name ?? "" },
      disabled: { get: () => !!props.disabled },
      selectionStart: { get: () => sel.current.start, set: (v: number) => setAsked({ start: v, end: Math.max(v, sel.current.end) }) },
      selectionEnd: { get: () => sel.current.end },
      setSelectionRange: { get: () => (start: number, end: number) => ((sel.current = { start, end }), setAsked({ start, end })) },
      select: { get: () => () => (input.current?.focus(), setAsked({ start: 0, end: now.current.length })) },
      setCustomValidity: { get: () => () => {} },
      checkValidity: { get: () => () => true },
      reportValidity: { get: () => () => true },
    },
    () => input.current?.focus(),
  );
  useEffect(() => letPageScroll(input.current), []);
  // Asked once: afterwards the person moves the cursor.
  useEffect(() => {
    if (asked) setAsked(undefined);
  }, [asked]);
  // Words stand on their own side, whatever the page's language is (styles.css, unicode-bidi: plaintext).
  const says = value && OWN_SIDE.has(type) && props.dir !== "ltr" && props.dir !== "rtl" ? (firstDir(value) ?? kind.dir) : kind.dir;
  const style = useMemo(() => {
    const s: Style = { paddingVertical: 0, paddingHorizontal: 0, ...kind.box, ...kind.text, writingDirection: says };
    // When the field gets a ring or a frame, Android puts back a padding of its own: ours is given again if it is a little different.
    const hair = ((Number(s.borderWidth) || 0) * 3 + (Number(s.outlineWidth) || 0) * 7 + (s.boxShadow ? 5 : 0) + measured) / 200;
    for (const side of ["paddingLeft", "paddingRight"]) if (typeof s[side] === "number") s[side] = s[side] + hair;
    // The phone's box has no minimum for letters that ask for more height than their line.
    delete s.lineHeight;
    if (long) {
      // (One line stands in the middle: a hint has no line height on the phone, and would hang at the top.)
      s.textAlignVertical = Number(props.rows) === 1 ? "center" : "top";
      if (props.rows && s.height === undefined && typeof s.minHeight !== "string") s.minHeight = Math.max(Number(s.minHeight) || 0, Number(props.rows) * ((kind.text.lineHeight as number) ?? kind.em * 1.5) + 20);
      if (kind.text.lineHeight) s.lineHeight = kind.text.lineHeight;
    }
    if (s.textAlign === undefined) s.textAlign = says === "rtl" ? "right" : "left";
    if (here.cell?.w !== undefined && s.width === undefined) s.width = here.cell.w;
    if (here.kind.layout === "row" && s.width === undefined && !s.flexGrow) s.minWidth ??= 0;
    return s;
  }, [kind, long, props.rows, here, says, measured]);
  const key = (name: string) => {
    const e = makeEvent("keydown", field.api(), { key: name, code: name });
    send(field.el.current, "onKeyDown", e);
    return e;
  };
  useLayoutEffect(() => {
    if (held === null) return;
    if (!key("Enter").defaultPrevented) {
      sel.current = { start: sel.current.start + 1, end: sel.current.end + 1 };
      change(held);
    }
    setHeld(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [held]);
  if (kind.layout === "none") return null;
  const hint = props.placeholder as string | undefined, hinted = kind.pseudo.placeholder?.text.fontFamily, plain = PLACES.has(type) || props.dir === "ltr";
  const setEl = (el: unknown) => {
    field.el.current = el as object;
    input.current = el as typeof input.current;
    // Whoever goes to it from the code wants the keyboard too.
    if (el && !Object.hasOwn(el, "focus")) {
      const own = el as { focus(): void }, focus = own.focus.bind(own);
      own.focus = () => {
        if (keysAreDown()) return;
        focus();
        askForKeys(() => own);
      };
    }
  };
  return (
    <TextInput
      {...(nativeProps(tag, props) as object)}
      {...({ __v: field.control } as object)}
      onLayout={undefined}
      ref={setEl}
      // (The hint may have letters of its own.)
      style={(!value && hinted && hinted !== kind.text.fontFamily ? { ...style, fontFamily: hinted } : style) as TextInputProps["style"]}
      value={shown}
      onChange={(e) => {
        // The cursor comes with the letter; onSelectionChange tells it only after ("@" would open its list one letter late).
        const { text, selection } = e.nativeEvent;
        typed.current = text;
        const at = selection?.start ?? 0, made = long && text[at - 1] === "\n" && linesOf(text) === linesOf(now.current) + 1;
        if (made && (told.current || text.length === now.current.length + 1)) return entered(text, at);
        told.current = false;
        line.current = made ? { text, at } : null;
        setHeld(null);
        if (selection) sel.current = selection;
        change(text);
      }}
      selection={asked}
      onSelectionChange={(e) => {
        sel.current = e.nativeEvent.selection;
        if (props.onSelect) (props.onSelect as (e: PhoneEvent) => void)(makeEvent("select", field.api()));
      }}
      placeholder={hint?.trim() ? hint : undefined}
      placeholderTextColor={kind.pseudo.placeholder?.color ?? colorOf(kind, "var(--faint)")}
      cursorColor={colorOf(kind, "var(--accent)")}
      selectionColor={colorOf(kind, "color-mix(in srgb, var(--accent) 35%, transparent)")}
      underlineColorAndroid="transparent"
      multiline={long}
      editable={!props.disabled && !props.readOnly}
      autoFocus={!!props.autoFocus}
      secureTextEntry={type === "password"}
      keyboardType={KEYBOARD[(props.inputMode as string) ?? ""] ?? KEYBOARD[type] ?? "default"}
      autoCapitalize={plain || type === "search" ? "none" : "sentences"}
      autoCorrect={!plain && props.spellCheck !== false}
      autoComplete={(props.autoComplete as TextInputProps["autoComplete"]) ?? undefined}
      returnKeyType={long ? undefined : ((props.enterKeyHint as "search") ?? (type === "search" ? "search" : "done"))}
      maxLength={props.maxLength as number | undefined}
      maxFontSizeMultiplier={1.15}
      submitBehavior={long ? "newline" : "submit"}
      onSubmitEditing={() => {
        if (long) return;
        if (!key("Enter").defaultPrevented && !enter(field.el.current)) input.current?.blur();
      }}
      onKeyPress={(e) => {
        const name = e.nativeEvent.key;
        if (name !== "Enter") key(name);
        else if (!long) return;
        else if (line.current?.text === now.current) return entered(line.current.text, line.current.at);
        // (A box that is full makes no line.)
        else if (now.current.length >= Number(props.maxLength ?? Infinity)) key(name);
        told.current = name === "Enter";
      }}
      onFocus={() => {
        setOn(true);
        within?.(true);
        send(field.el.current, "onFocus", makeEvent("focus", field.api()));
      }}
      onBlur={() => {
        setOn(false);
        within?.(false);
        send(field.el.current, "onBlur", makeEvent("blur", field.api(), { relatedTarget: null }));
      }}
    />
  );
}
export const Textarea = (props: Props) => <Written tag="textarea" props={props} />;

/* ── Ticks and choices ── */
function Tick({ props, round }: { props: Props; round: boolean }) {
  const [free, setFree] = useState(!!props.defaultChecked);
  const checked = props.checked === undefined ? free : !!props.checked;
  const { kind } = useKind("input", props, checked ? ["checked"] : []);
  const now = useRef(checked);
  useLayoutEffect(() => {
    now.current = checked;
  }, [checked]);
  const flip = () => {
    if (props.disabled || (round && now.current)) return;
    const to = !now.current;
    now.current = to;
    if (props.checked === undefined) setFree(to);
    const e = makeEvent("change", field.api());
    if (field.el.current) send(field.el.current, "onChange", e);
    else (props.onChange as ((e: PhoneEvent) => void) | undefined)?.(e);
    now.current = props.checked === undefined ? to : checked;
  };
  const field = useField(
    props,
    {
      checked: { get: () => now.current, set: setFree },
      value: { get: () => props.value ?? "on" },
      name: { get: () => props.name ?? "" },
      type: { get: () => (round ? "radio" : "checkbox") },
      disabled: { get: () => !!props.disabled },
      indeterminate: { get: () => false, set: () => {} },
    },
    flip,
  );
  if (unseen(kind)) return null;
  const bare = kind.raw.appearance === "none", { width = 17, height = 17 } = kind.box as { width?: number; height?: number };
  const accent = colorOf(kind, kind.down.accentColor && kind.down.accentColor !== "auto" ? kind.down.accentColor : "var(--accent)") ?? "#111";
  const native = { ...nativeProps("input", props), __v: field.control, ref: (el: unknown) => void (field.el.current = el as object), role: round ? ("radio" as const) : ("checkbox" as const), accessibilityState: { checked, disabled: !!props.disabled } };
  const own: Style = bare ? kind.box : { ...kind.box, width, height, borderRadius: round ? 99 : 5, borderWidth: checked ? 0 : 1.5, borderColor: colorOf(kind, "var(--line-strong)"), backgroundColor: checked ? accent : colorOf(kind, "var(--card)"), alignItems: "center", justifyContent: "center", opacity: props.disabled ? 0.5 : (kind.box.opacity ?? 1), flexShrink: 0 };
  const { before, after } = kind.pseudo;
  return (
    <Pressable {...(native as object)} disabled={!!props.disabled} hitSlop={8} onPress={(e) => void click(e.currentTarget)} style={own as object}>
      {bare ? (
        [before, after].map((q, i) => q && <NativeView key={i} style={q.box} />)
      ) : checked && round ? (
        <NativeView style={{ width: width * 0.4, height: width * 0.4, borderRadius: 99, backgroundColor: colorOf(kind, "var(--on-accent)") }} />
      ) : checked ? (
        <Svg width={width * 0.72} height={width * 0.72} viewBox="0 0 24 24" fill="none" stroke={colorOf(kind, "var(--on-accent)")} strokeWidth={3.6} strokeLinecap="round" strokeLinejoin="round">
          <Path d="M20 6 9 17l-5-5" />
        </Svg>
      ) : null}
    </Pressable>
  );
}
defaults.input = (s) => (s.control?.activate(), true);

/* ── More or less of something (the volume) ── */
function Range({ props }: { props: Props }) {
  const min = Number(props.min ?? 0), max = Number(props.max ?? 100), step = Number(props.step ?? 1) || 0.01;
  const [free, setFree] = useState(Number(props.defaultValue ?? min)), value = props.value === undefined ? free : Number(props.value);
  const { kind } = useKind("input", props, []);
  const now = useRef(value), wide = useRef(1);
  useLayoutEffect(() => {
    now.current = value;
  }, [value]);
  const field = useField(props, { value: { get: () => String(now.current) }, valueAsNumber: { get: () => now.current }, type: { get: () => "range" } }, () => {});
  const at = (x: number) => {
    const part = Math.min(1, Math.max(0, x / wide.current)), way = kind.dir === "rtl" ? 1 - part : part;
    const to = Math.min(max, Math.max(min, Math.round((min + way * (max - min)) / step) * step));
    if (to === now.current) return;
    now.current = to;
    if (props.value === undefined) setFree(to);
    send(field.el.current, "onChange", makeEvent("change", field.api()));
  };
  const share = `${((value - min) / (max - min || 1)) * 100}%` as const, accent = colorOf(kind, "var(--accent)");
  return (
    <NativeView
      {...(nativeProps("input", props) as object)}
      ref={(el: unknown) => void (field.el.current = el as object)}
      accessible
      accessibilityRole="adjustable"
      accessibilityValue={{ min, max, now: value }}
      onLayout={(e) => void (wide.current = e.nativeEvent.layout.width)}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={(e) => at(e.nativeEvent.locationX)}
      onResponderMove={(e) => at(e.nativeEvent.locationX)}
      onResponderRelease={() => send(field.el.current, "onPointerUp", makeEvent("pointerup", field.api()))}
      style={{ minWidth: 90, ...kind.box, height: 32, justifyContent: "center", backgroundColor: undefined, borderWidth: 0, padding: 0 }}
    >
      <NativeView pointerEvents="none" style={{ height: 4, borderRadius: 2, backgroundColor: colorOf(kind, "var(--line-strong)") }}>
        <NativeView style={{ height: 4, borderRadius: 2, width: share, backgroundColor: accent }} />
      </NativeView>
      <NativeView pointerEvents="none" style={{ position: "absolute", start: share, width: 18, height: 18, marginStart: -9, borderRadius: 9, backgroundColor: accent, borderWidth: 3, borderColor: colorOf(kind, "var(--card)") }} />
    </NativeView>
  );
}

/* ── Choices that open: a list, a day, a colour, files ── */
interface Option {
  value: string;
  label: string;
  disabled?: boolean;
  group?: string;
}
const wordsIn = (n: ReactNode): string => (typeof n === "string" || typeof n === "number" ? String(n) : Array.isArray(n) ? n.map(wordsIn).join("") : isValidElement(n) ? wordsIn((n as ReactElement<Props>).props.children as ReactNode) : "");
function optionsIn(n: ReactNode, out: Option[], group?: string): Option[] {
  if (Array.isArray(n)) n.forEach((x) => optionsIn(x, out, group));
  else if (isValidElement(n)) {
    const { type, props } = n as ReactElement<Props>, tag = (type as unknown as Tagged).tag;
    if (tag === "option") {
      const label = ((props.label as string) ?? wordsIn(props.children as ReactNode)).trim();
      if (!props.hidden) out.push({ value: props.value === undefined ? label : String(props.value), label, disabled: !!props.disabled, group });
    } else if (tag === "optgroup") optionsIn(props.children as ReactNode, out, props.label as string);
    else if (tag === undefined && typeof type === "function") optionsIn((type as (p: Props) => ReactNode)(props), out, group);
    else optionsIn(props.children as ReactNode, out, group);
  }
  return out;
}

/** What the small mark at the end of such a field says that it opens: a list, a calendar, a clock. */
const MARKS = {
  list: "m6 9 6 6 6-6",
  day: "M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z",
  time: "M12 6v6l4 2M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Z",
};
/** The box of a field that opens something: its words, and that mark. */
function Opens({ tag, props, words, faint, open, own, mark, kindStates = [] }: { tag: string; props: Props; words: string; faint?: boolean; open: (api: () => Record<string, unknown>, el: unknown) => void; own: PropertyDescriptorMap; mark: keyof typeof MARKS; kindStates?: string[] }) {
  const { kind, here } = useKind(tag, props, kindStates);
  const field = useField(props, { ...own, showPicker: { get: () => () => open(field.api, field.el.current) } }, () => !props.disabled && open(field.api, field.el.current));
  if (unseen(kind)) return null;
  const style: Style = { ...kind.box, flexDirection: "row", alignItems: "center", gap: 6 };
  if (here.cell?.w !== undefined && style.width === undefined) style.width = here.cell.w;
  return (
    <Pressable {...(nativeProps(tag, props) as object)} {...({ __v: field.control } as object)} ref={(el) => void (field.el.current = el as unknown as object)} disabled={!!props.disabled} accessibilityRole={tag === "select" ? "combobox" : "button"} accessibilityValue={{ text: words }} onPress={(e) => void click(e.currentTarget)} style={({ pressed }) => (pressed ? [style, { opacity: 0.7 }] : style) as object}>
      <NativeText numberOfLines={1} ellipsizeMode="tail" maxFontSizeMultiplier={1.15} style={{ ...kind.text, writingDirection: kind.dir as "rtl", flexShrink: 1, flexGrow: 1, ...(faint ? { color: colorOf(kind, "var(--faint)") } : null) }}>
        {words || " "}
      </NativeText>
      {/* A list with `appearance: none` has a mark of its own beside it. */}
      {kind.raw.appearance !== "none" && <Svg width={mark === "list" ? 14 : 16} height={mark === "list" ? 14 : 16} viewBox="0 0 24 24" fill="none" stroke={kind.color} strokeOpacity={0.55} strokeWidth={mark === "list" ? 2.4 : 2} strokeLinecap="round" strokeLinejoin="round" style={{ marginEnd: -4 }}>
        <Path d={MARKS[mark]} />
      </Svg>}
    </Pressable>
  );
}
defaults.select = (s) => (s.control?.activate(), true);

export function Select(props: Props) {
  const list = optionsIn(props.children as ReactNode, []);
  const [free, setFree] = useState(String(props.defaultValue ?? list[0]?.value ?? ""));
  const value = props.value === undefined ? free : String(props.value ?? "");
  const now = useRef(value);
  useLayoutEffect(() => {
    now.current = value;
  }, [value]);
  const chosen = list.find((o) => o.value === value) ?? (value === "" ? list[0] : undefined);
  const open = async (api: () => Record<string, unknown>, el: unknown) => {
    const to = await pickers.one({ title: (props["aria-label"] as string) ?? (props.title as string) ?? "", options: list, value });
    if (to === null || to === undefined || to === now.current) return;
    now.current = to;
    if (props.value === undefined) setFree(to);
    send(el, "onChange", makeEvent("change", api()));
  };
  return <Opens tag="select" props={props} words={chosen?.label ?? ""} mark="list" open={open} own={{ value: { get: () => now.current, set: setFree }, selectedOptions: { get: () => list.filter((o) => o.value === now.current).map((o) => ({ ...o, textContent: o.label })) }, name: { get: () => props.name ?? "" } }} />;
}

function Day({ props, type }: { props: Props; type: string }) {
  const [free, setFree] = useState(String(props.defaultValue ?? "")), value = props.value === undefined ? free : String(props.value ?? "");
  const now = useRef(value), here = use(HereCtx);
  useLayoutEffect(() => {
    now.current = value;
  }, [value]);
  const open = async (api: () => Record<string, unknown>, el: unknown) => {
    const to = await pickers.date({ type, value, min: props.min as string, max: props.max as string, title: (props["aria-label"] as string) ?? "" });
    if (to === undefined || to === now.current) return;
    now.current = to ?? "";
    if (props.value === undefined) setFree(now.current);
    send(el, "onChange", makeEvent("change", api()));
  };
  const { width } = kindOf(here.kind, "input", props).box, small = typeof width === "number" && width < 170;
  const words = value ? pickers.dateWords(type, value, here.kind.lang, small) : pickers.dateHint(type, here.kind.lang);
  return <Opens tag="input" props={props} words={words} faint={!value} mark={type === "time" ? "time" : "day"} open={open} own={{ value: { get: () => now.current, set: setFree }, type: { get: () => type }, valueAsDate: { get: () => (now.current ? new Date(now.current) : null) } }} />;
}

function Colour({ props }: { props: Props }) {
  const value = String(props.value ?? props.defaultValue ?? "#000000"), now = useRef(value);
  useLayoutEffect(() => {
    now.current = value;
  }, [value]);
  const { kind } = useKind("input", props, []);
  const field = useField(props, { value: { get: () => now.current }, type: { get: () => "color" } }, () => void open());
  const open = async () => {
    const to = await pickers.color({ value });
    if (!to || to === now.current) return;
    now.current = to;
    const e = makeEvent("change", field.api());
    if (field.el.current) send(field.el.current, "onChange", e);
    else (props.onChange as ((e: PhoneEvent) => void) | undefined)?.(e);
  };
  if (unseen(kind)) return null;
  return <Pressable {...(nativeProps("input", props) as object)} {...({ __v: field.control } as object)} ref={(el) => void (field.el.current = el as unknown as object)} onPress={(e) => void click(e.currentTarget)} style={{ minWidth: 28, minHeight: 28, borderRadius: 6, ...kind.box, backgroundColor: value } as object} />;
}

/** `<input type="file">`: never seen on this website; a button or a label opens it. */
function Files({ props }: { props: Props }) {
  const chosen = useRef<unknown[]>([]);
  const field = useField(
    props,
    { value: { get: () => (chosen.current.length ? "file" : ""), set: () => void (chosen.current = []) }, files: { get: () => chosen.current }, type: { get: () => "file" } },
    async () => {
      const files = await pickers.files({ accept: props.accept as string, multiple: !!props.multiple, capture: !!props.capture });
      if (!files?.length) return;
      chosen.current = files;
      (props.onChange as ((e: PhoneEvent) => void) | undefined)?.(makeEvent("change", field.api()));
    },
  );
  return null;
}

export function Input(props: Props) {
  const type = (props.type as string) ?? "text";
  switch (type) {
    case "checkbox":
    case "radio":
      return <Tick props={props} round={type === "radio"} />;
    case "range":
      return <Range props={props} />;
    case "date":
    case "time":
    case "month":
    case "datetime-local":
      return <Day props={props} type={type} />;
    case "color":
      return <Colour props={props} />;
    case "file":
      return <Files props={props} />;
    case "hidden":
      return null;
    case "submit":
      return draw("button", { ...props, children: props.value });
  }
  return <Written tag="input" props={props} />;
}

/* ── A part that opens and closes ── */
const Folded = createContext<{ open: boolean; flip: () => void } | null>(null);
export function Details(props: Props) {
  const [open, setOpen] = useState(!!props.open);
  const [was, setWas] = useState(props.open);
  if (was !== props.open) {
    setWas(props.open);
    if (props.open !== undefined) setOpen(!!props.open);
  }
  const flip = () => {
    const to = !open;
    setOpen(to);
    (props.onToggle as ((e: unknown) => void) | undefined)?.({ currentTarget: { open: to }, target: { open: to }, newState: to ? "open" : "closed" });
  };
  const list = (Array.isArray(props.children) ? props.children.flat(3) : [props.children]) as ReactNode[];
  const shown = open ? props.children : list.filter((n) => isValidElement(n) && (n.type as unknown as Tagged).tag === "summary");
  return <Folded value={{ open, flip }}>{draw("details", { ...props, open: open || undefined, children: shown })}</Folded>;
}
export function Summary(props: Props) {
  const fold = use(Folded);
  return draw("summary", { ...props, "aria-expanded": fold?.open, __v: { activate: () => fold?.flip() } });
}
defaults.summary = (s) => (s.control?.activate(), true);

export { boxHere };
