import { cn } from "@/shared/lib/utils";

/** What an on/off switch looks like, for a row that is the switch itself (the whole row is pressed). */
export function SwitchMark({ on }: { on: boolean }) {
  return (
    <span aria-hidden="true" className={cn("flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors", on ? "justify-end bg-accent" : "justify-start bg-line-strong/60")}>
      <span className="size-5 rounded-full bg-card shadow-sm transition-transform group-active:scale-90" />
    </span>
  );
}

/** An on/off switch (a real switch for screen readers), with the state written beside it. */
export function Switch({ checked, onChange, label, text, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; text?: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="group inline-flex items-center gap-3 rounded-full text-sm disabled:opacity-60"
    >
      <SwitchMark on={checked} />
      {text && <span className={cn("font-medium", checked ? "text-text" : "text-muted")}>{text}</span>}
    </button>
  );
}
