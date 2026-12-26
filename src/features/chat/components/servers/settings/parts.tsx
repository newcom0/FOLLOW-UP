import { cn } from "@/shared/lib/utils";

/** A settings part's heading and the sentence under it, like Discord's. */
export function SectionHead({ id, title, body, children }: { id: string; title: string; body?: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h3 id={id} className="text-xl font-semibold">
          {title}
        </h3>
        {body && <p className="mt-1 max-w-xl text-sm text-muted">{body}</p>}
      </div>
      {children}
    </div>
  );
}

/** An on/off switch with its label (a permission, a setting). Whole row presses it. */
export function SwitchRow({ label, body, on, onChange, disabled }: { label: string; body?: string; on: boolean; onChange: (on: boolean) => void; disabled?: boolean }) {
  return (
    <label className={cn("flex items-start justify-between gap-4 py-3", disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer")}>
      <span className="flex flex-col gap-0.5">
        <span className="text-sm font-semibold">{label}</span>
        {body && <span className="text-xs text-muted">{body}</span>}
      </span>
      <span className="relative mt-0.5 shrink-0">
        <input type="checkbox" role="switch" checked={on} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
        <span aria-hidden="true" className="block h-6 w-11 rounded-full bg-line-strong/60 transition-colors peer-checked:bg-success peer-focus-visible:ring-2 peer-focus-visible:ring-accent peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-card" />
        <span aria-hidden="true" className="absolute start-0.5 top-0.5 size-5 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5 rtl:peer-checked:-translate-x-5" />
      </span>
    </label>
  );
}

/** "Careful, you have unsaved changes!", stuck to the bottom while something is changed, like Discord's. */
export function SaveBar({ label, resetLabel, saveLabel, busy, onReset, onSave }: { label: string; resetLabel: string; saveLabel: string; busy: boolean; onReset: () => void; onSave: () => void }) {
  return (
    <div role="region" aria-label={label} className="menu-pop sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-text px-4 py-3 text-card shadow-xl">
      <p className="text-sm font-medium">{label}</p>
      <div className="flex items-center gap-2">
        <button type="button" onClick={onReset} className="rounded-lg px-3 py-1.5 text-sm hover:underline">
          {resetLabel}
        </button>
        <button type="button" onClick={onSave} disabled={busy} className="h-9 rounded-xl bg-success px-4 text-sm font-semibold text-on-accent hover:bg-success/90 disabled:opacity-60">
          {saveLabel}
        </button>
      </div>
    </div>
  );
}
