import { Palette, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useFmt } from "@/shared/lib/i18n";
import { memberHere } from "@/shared/lib/special";
import { LookList } from "./look-list";
import { ThemeReminder } from "./theme-reminder";

/**
 * The themes on the sign-in page (Yasser, 27 December 2026: "make it that you can change the theme in the login page
 * too"): a round button, and the list at the edge of the page (from the bottom on a phone), so the page is seen changing.
 * The list hangs on the body: the page's own parts move and stand over each other. Nobody is signed in there, so the
 * special members' themes open only in a browser that a member used last.
 */
export function LookButton() {
  const { tr } = useFmt();
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const title = useId();
  useEffect(() => {
    if (!open) return;
    panel.current?.focus({ preventScroll: true });
    const press = (e: PointerEvent) => {
      const at = e.target as Node;
      if (!panel.current?.contains(at) && !button.current?.contains(at)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", press);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", press);
      document.removeEventListener("keydown", key);
    };
  }, [open]);
  const name = tr("المظهر", "Appearance");
  return (
    <>
      <button ref={button} type="button" aria-expanded={open} aria-haspopup="dialog" aria-label={name} title={name} onClick={() => setOpen((on) => !on)} className="look-open">
        <Palette size={18} aria-hidden="true" />
      </button>
      {open &&
        createPortal(
          <div ref={panel} role="dialog" aria-labelledby={title} tabIndex={-1} className="look-panel">
            <div className="look-panel-head">
              <h2 id={title}>{name}</h2>
              <button type="button" onClick={() => { setOpen(false); button.current?.focus(); }} aria-label={tr("إغلاق", "Close")} className="grid size-9 place-items-center rounded-full text-muted hover:bg-chip hover:text-text">
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <LookList member={memberHere()} locked={tr("تُفتح بعد الدخول لمن كان عضواً مميّزاً.", "They open after signing in, for special members.")} />
          </div>,
          document.body,
        )}
      <ThemeReminder
        from={button}
        where={tr("تجدها دائماً في هذا الزر.", "Find them any time behind this button.")}
        member={memberHere()}
        found={open}
        onOpen={() => setOpen(true)}
      />
    </>
  );
}
