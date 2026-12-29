import { ChevronLeft } from "lucide-react";
import { cn } from "@/shared/lib/utils";

/**
 * What is in one row of the account window (app/account.css): a circle on the line that starts at my picture, what the
 * row is, and at the other edge what it is set to. Every row is this one, whatever it does; it goes inside the row's own
 * button or link (`className="am-row"`), so the whole row is pressed.
 */
export function MenuRow({
  icon,
  lit,
  picture,
  value,
  opens,
  children,
}: {
  icon: React.ReactNode;
  /** Its circle is filled: it is on. */
  lit?: boolean;
  /** The icon is a picture that fills its circle (the theme in use). */
  picture?: boolean;
  /** What it is set to now. */
  value?: React.ReactNode;
  /** It leads to a page or a window. */
  opens?: boolean;
  children: React.ReactNode;
}) {
  return (
    <>
      <span aria-hidden="true" className="am-dot" data-lit={lit || undefined} data-picture={picture || undefined}>
        {icon}
      </span>
      <span className="am-label">{children}</span>
      {value != null && (
        <span className="am-value" data-words={typeof value === "string" || undefined}>
          {value}
        </span>
      )}
      {opens && <ChevronLeft size={15} aria-hidden="true" className="am-go" />}
    </>
  );
}

/** A setting of the account window that is on or off: one press anywhere on its row turns it. */
export function MenuSwitch({ icon, label, on, onChange }: { icon: React.ReactNode; label: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button type="button" role="menuitemcheckbox" aria-checked={on} tabIndex={-1} onClick={() => onChange(!on)} className="am-row">
      <MenuRow icon={icon} lit={on} value={<span aria-hidden="true" className="am-switch" />}>
        {label}
      </MenuRow>
    </button>
  );
}

/** A setting with a few short choices, all in sight at the end of its row (the language). */
export function MenuChoice({ icon, label, options }: { icon: React.ReactNode; label: string; options: { key: string; on: boolean; label: string; lang?: string; onPick: () => void }[] }) {
  return (
    <div className="am-row">
      <MenuRow
        icon={icon}
        value={
          <span role="group" aria-label={label} className="am-choice">
            {options.map((o) => (
              <button key={o.key} type="button" role="menuitemradio" aria-checked={o.on} lang={o.lang} tabIndex={-1} onClick={o.onPick} className={cn(o.on && "is-on")}>
                {o.label}
              </button>
            ))}
          </span>
        }
      >
        {label}
      </MenuRow>
    </div>
  );
}
