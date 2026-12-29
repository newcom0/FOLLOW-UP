"use client";

import { useEffect } from "react";
import { cn } from "@/shared/lib/utils";

/** A label, the field itself, and the error or hint under it. */
export function Field({
  label,
  error,
  hint,
  htmlFor,
  children,
  className,
}: {
  label: React.ReactNode;
  error?: string;
  hint?: React.ReactNode;
  htmlFor: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={htmlFor} className="text-sm font-medium">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${htmlFor}-error`} className="text-[13px] text-danger">
          {error}
        </p>
      ) : hint ? (
        <p className="text-[13px] text-muted">{hint}</p>
      ) : null}
    </div>
  );
}

const control = (invalid?: boolean) =>
  cn(
    "w-full rounded-lg border border-line bg-card px-3 text-sm text-text placeholder:text-faint",
    "outline-none focus:border-accent focus:ring-2 focus:ring-accent-soft disabled:opacity-60",
    invalid && "border-danger focus:border-danger focus:ring-danger-soft",
  );

/** The error under a field is linked to it, so a screen reader reads it with the field. */
const describedBy = (invalid?: boolean, id?: string) => (invalid && id ? `${id}-error` : undefined);

/**
 * The writing direction of an empty box (TSK-1147, 19 December 2026: "the writing cursor goes from left to right, it
 * should follow the language"). A box takes each line's direction from its first letter (styles.css), but a box with
 * no letters yet then puts the cursor on the left, also on the Arabic site. So an empty box is marked, the rule skips
 * it, and it keeps the page's direction: the cursor starts on the right in Arabic and on the left in English.
 */
export function emptyBoxProps(value: unknown, dir?: string) {
  const empty = value === "";
  return { "data-empty": empty || undefined, dir: empty && dir === "auto" ? undefined : dir };
}

export function Input({ className, invalid, ...props }: React.ComponentProps<"input"> & { invalid?: boolean }) {
  return (
    <input
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy(invalid, props.id)}
      className={cn(control(invalid), "h-11", className)}
      {...props}
      {...emptyBoxProps(props.value, props.dir)}
    />
  );
}

// React.ComponentProps includes `ref` (React 19 passes it as a prop), so a page can focus the box.
export function Textarea({ className, invalid, ...props }: React.ComponentProps<"textarea"> & { invalid?: boolean }) {
  return (
    <textarea
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy(invalid, props.id)}
      className={cn(control(invalid), "min-h-24 py-2.5 leading-relaxed", className)}
      {...props}
      {...emptyBoxProps(props.value, props.dir)}
    />
  );
}

/** The browser's own select (works with the keyboard and phones' pickers), in our style. */
export function Select({ className, invalid, ...props }: React.SelectHTMLAttributes<HTMLSelectElement> & { invalid?: boolean }) {
  return (
    <select
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy(invalid, props.id)}
      // max-w-full: a long option (in English especially) never makes the list wider than the screen on a phone.
      className={cn(control(invalid), "h-11 max-w-full min-w-0 pe-8", className)}
      {...props}
    />
  );
}

/**
 * After a form's check finds mistakes, brings the first wrong field into view and puts the cursor in it: in a long
 * window the error can sit out of sight, and "Create" then seems to do nothing (Yasser, 17 December 2026: a new
 * project "did not appear" because its start date was missing, said out of view).
 */
export function useShowFirstError(errors: Record<string, string | undefined>) {
  const count = Object.values(errors).filter(Boolean).length;
  useEffect(() => {
    if (!count) return;
    const id = requestAnimationFrame(() => {
      const root = document.querySelector("dialog[open]") ?? document;
      const bad = root.querySelector<HTMLElement>('[aria-invalid="true"]') ?? root.querySelector<HTMLElement>('[role="alert"]');
      bad?.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      if (bad && bad.matches("input, select, textarea")) bad.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(id);
  }, [errors, count]);
}
