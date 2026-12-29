import { CalendarOff } from "lucide-react";
import { useRef } from "react";
import { cn } from "@/shared/lib/utils";
import { Input } from "./field";

/**
 * A day that may be left out (a deadline): its label, a tick box next to it, and the day. Unticked, there is no day:
 * a quiet box says so, and pressing it ticks the box and opens the day. Ticked, the day can be written. The caller
 * keeps both (`on` and `value`) and decides what "off" saves (no day).
 */
export function OptionalDateField({
  id,
  label,
  switchLabel,
  offText,
  on,
  onToggle,
  value,
  onChange,
  min,
  error,
  className,
}: {
  id: string;
  label: React.ReactNode;
  /** The tick box's words, saying what ticking it means ("Has a deadline"). */
  switchLabel: string;
  /** What the quiet box says while there is no day ("No deadline"). */
  offText: string;
  on: boolean;
  onToggle: (on: boolean) => void;
  value: string;
  onChange: (day: string) => void;
  min?: string;
  error?: string;
  className?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const turnOn = () => {
    onToggle(true);
    // After the day's box is drawn.
    requestAnimationFrame(() => input.current?.focus());
  };

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <div className="flex items-center justify-between gap-3">
        {on ? (
          <label htmlFor={id} className="text-sm font-medium">
            {label}
          </label>
        ) : (
          <span className="text-sm font-medium">{label}</span>
        )}
        <label className="inline-flex cursor-pointer items-center gap-1.5 text-[13px] whitespace-nowrap text-muted hover:text-text">
          <input type="checkbox" className="size-4 accent-[var(--accent)]" checked={on} onChange={(e) => (e.target.checked ? turnOn() : onToggle(false))} />
          {switchLabel}
        </label>
      </div>
      {on ? (
        <Input ref={input} id={id} type="date" value={value} min={min} invalid={!!error} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <button
          type="button"
          onClick={turnOn}
          className="flex h-11 items-center gap-2 rounded-lg border border-dashed border-line-strong px-3 text-start text-sm text-faint transition-colors hover:border-accent hover:text-text"
        >
          <CalendarOff size={15} aria-hidden="true" />
          {offText}
        </button>
      )}
      {error && (
        <p id={`${id}-error`} className="text-[13px] text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
