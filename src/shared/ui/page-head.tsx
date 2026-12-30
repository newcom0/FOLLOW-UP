import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { cn } from "@/shared/lib/utils";
import { Rolling, SlideMark } from "./animate";

/**
 * The top of every page, always the same (Yasser, 22 December 2026: "make them in a way that is not confusing"): where
 * it is inside (a link back, only on a page under another one), its name, one line that says what it is for, and across
 * from them the page's own buttons, the main one last. The page's filters go right under it (Choices).
 */
export function PageHead({
  title,
  icon,
  note,
  back,
  id,
  children,
  className,
}: {
  title: React.ReactNode;
  icon?: React.ReactNode;
  note?: React.ReactNode;
  /** The page it belongs to: a link, or an action when it is on the same address. */
  back?: { label: string; href?: string; onClick?: () => void };
  id?: string;
  /** The page's buttons. */
  children?: React.ReactNode;
  className?: string;
}) {
  const up = "page-up -ms-1 inline-flex min-h-8 items-center gap-1 self-start rounded-md px-1 text-[13px] text-muted hover:text-text hover:underline print:hidden";
  const arrow = <ArrowRight size={14} aria-hidden="true" className="ltr:rotate-180" />;
  return (
    <div className={cn("page-head", className)}>
      <div className="flex max-w-full min-w-0 flex-col gap-0.5 [overflow-wrap:anywhere]">
        {back &&
          (back.href ? (
            <Link href={back.href} className={up}>
              {arrow}
              {back.label}
            </Link>
          ) : (
            <button type="button" onClick={back.onClick} className={up}>
              {arrow}
              {back.label}
            </button>
          ))}
        <h1 id={id} className="flex flex-wrap items-center gap-2 text-2xl font-semibold">
          {icon}
          {title}
        </h1>
        {note && <p className="max-w-[70ch] text-sm text-muted">{note}</p>}
      </div>
      {children && <div className="page-actions">{children}</div>}
    </div>
  );
}

export interface Choice<K extends string> {
  key: K;
  label: string;
  count?: string;
  icon?: React.ReactNode;
  /** Something there needs a look. */
  alert?: boolean;
}

/** Which part of a page's list shows: one row of choices, the chosen one filled, each with how many it holds. */
export function Choices<K extends string>({ label, items, value, onChange, className }: { label: string; items: Choice<K>[]; value: K; onChange: (key: K) => void; className?: string }) {
  return (
    <div role="group" aria-label={label} className={cn("choices", className)}>
      {items.map((c) => (
        <button key={c.key || "all"} type="button" aria-pressed={value === c.key} onClick={() => onChange(c.key)} data-alert={(c.alert && value !== c.key) || undefined} className="choice">
          {c.icon}
          {c.label}
          {c.count !== undefined && (
            <span className="num choice-count">
              <Rolling>{c.count}</Rolling>
            </span>
          )}
        </button>
      ))}
      <SlideMark at={value} />
    </div>
  );
}
