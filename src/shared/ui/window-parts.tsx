import { createContext, useContext, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/shared/lib/utils";
import { SlideMark } from "./animate";

/*
 * Every window of the site has the same order (Yasser, 27 December 2026: "organised, and better to use, for all the
 * windows"): its title, a line that says what it is and where it stands, its parts as tabs when it has more than one,
 * what is in the open part, and what can be done with it at its foot, always in sight. What is inside a window writes
 * these with <WindowLead>, <WindowTabs> and <WindowFoot>, wherever it is; outside a window they stay where they are.
 */
interface Slots {
  lead: HTMLElement | null;
  tabs: HTMLElement | null;
  foot: HTMLElement | null;
}
const SlotsContext = createContext<Slots | null>(null);

/** The places of one window, and what gives them to its content (`value={null}`: a window inside it has its own). */
export function useWindowSlots() {
  const [lead, setLead] = useState<HTMLElement | null>(null);
  const [tabs, setTabs] = useState<HTMLElement | null>(null);
  const [foot, setFoot] = useState<HTMLElement | null>(null);
  const value = useMemo(() => ({ lead, tabs, foot }), [lead, tabs, foot]);
  // Is there something to do at the foot? (A form that waits in it, closed, is not.) Said on it for app/windows.css.
  useLayoutEffect(() => {
    if (!foot) return;
    const look = () => foot.toggleAttribute("data-full", [...foot.children].some((c) => c.tagName !== "DIALOG"));
    look();
    const changes = new MutationObserver(look);
    changes.observe(foot, { childList: true });
    return () => changes.disconnect();
  }, [foot]);
  return [value, setLead, setTabs, setFoot] as const;
}
export const WindowSlotsProvider = SlotsContext.Provider;

function useSlot(name: keyof Slots) {
  const slots = useContext(SlotsContext);
  return { inWindow: !!slots, el: slots?.[name] ?? null };
}

/** Under the title: what this is and where it stands (its code, its state). */
export function WindowLead({ children }: { children: React.ReactNode }) {
  const { inWindow, el } = useSlot("lead");
  if (el) return createPortal(children, el);
  return inWindow ? null : <div className="win-lead">{children}</div>;
}

/** The foot of the window: what can be done here, the main thing first. */
export function WindowFoot({ children }: { children: React.ReactNode }) {
  const { inWindow, el } = useSlot("foot");
  if (el) return createPortal(children, el);
  return inWindow ? null : <div className="win-foot">{children}</div>;
}

export interface WindowTab<T extends string> {
  key: T;
  label: string;
  /** How many are in it. */
  count?: string | number;
}

/** The parts of the window. Its panel is `<div {...tabPanel(id, key)}>`; the arrow keys go from one to the next. */
export function WindowTabs<T extends string>({ id, label, tabs, value, onChange }: { id: string; label: string; tabs: WindowTab<T>[]; value: T; onChange: (key: T) => void }) {
  const { inWindow, el } = useSlot("tabs");
  const row = useRef<HTMLDivElement>(null);
  const go = (e: React.KeyboardEvent) => {
    const rtl = document.documentElement.dir === "rtl";
    const step = e.key === "ArrowRight" ? (rtl ? -1 : 1) : e.key === "ArrowLeft" ? (rtl ? 1 : -1) : 0;
    if (!step) return;
    e.preventDefault();
    const next = tabs[(tabs.findIndex((t) => t.key === value) + step + tabs.length) % tabs.length].key;
    onChange(next);
    row.current?.querySelector<HTMLElement>(`#${id}-tab-${next}`)?.focus();
  };
  const list = (
    // eslint-disable-next-line jsx-a11y/interactive-supports-focus -- the chosen tab inside it has the focus
    <div ref={row} role="tablist" aria-label={label} className="win-tabs" onKeyDown={go}>
      {tabs.map((t) => (
        <button key={t.key} type="button" role="tab" id={`${id}-tab-${t.key}`} aria-controls={`${id}-panel`} aria-selected={t.key === value} tabIndex={t.key === value ? 0 : -1} onClick={() => onChange(t.key)}>
          {t.label}
          {t.count !== undefined && <span className="num">{t.count}</span>}
        </button>
      ))}
      <SlideMark at={value} />
    </div>
  );
  if (el) return createPortal(list, el);
  return inWindow ? null : list;
}
export const tabPanel = (id: string, key: string) => ({ role: "tabpanel", id: `${id}-panel`, "aria-labelledby": `${id}-tab-${key}` }) as const;

export interface Fact {
  /** Its key where the label is not a plain word. */
  key?: string;
  label: React.ReactNode;
  value: React.ReactNode;
  /** Red: late or stopped. */
  bad?: boolean;
  /** Takes the whole line (several people, a long text). */
  wide?: boolean;
}

/** What is known about something, in two even columns: the name of each above it. */
export function Facts({ items, label, className }: { items: (Fact | false | null | undefined)[]; label?: string; className?: string }) {
  return (
    <dl aria-label={label} className={cn("win-facts", className)}>
      {items.map((f, i) => f && (
        <div key={f.key ?? (typeof f.label === "string" ? f.label : i)} data-wide={f.wide || undefined}>
          <dt>{f.label}</dt>
          <dd data-bad={f.bad || undefined}>{f.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** One part of what a window says, under its own name, with at most one button beside it. */
export function WindowPart({ title, action, children, className, ...rest }: { title: React.ReactNode; action?: React.ReactNode } & Omit<React.ComponentProps<"section">, "title">) {
  return (
    <section aria-label={typeof title === "string" ? title : undefined} className={cn("win-part", className)} {...rest}>
      <header>
        <h3>{title}</h3>
        {action}
      </header>
      {children}
    </section>
  );
}

/** What can be done with it besides its main thing: one line for each, all alike. */
export function WindowActions({ children }: { children: React.ReactNode }) {
  return <div className="win-actions">{children}</div>;
}
