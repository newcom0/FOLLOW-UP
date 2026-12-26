import { Check, Lock } from "lucide-react";
import { LOOKS, setLook, useLook } from "@/shared/lib/look";
import { useSession } from "@/shared/lib/session";
import { isSpecial } from "@/shared/lib/special";
import { useFmt } from "@/shared/lib/i18n";
import { Dialog } from "@/shared/ui";

/**
 * "Appearance" (the account menu's button): the site's looks, each one ink on one paper, drawn as a few nodes in its own
 * two colours. A press changes the site at once, and the window stays open to compare. The last two are the special
 * members' (shared/lib/special.ts): everyone sees them, only members choose them.
 */
export function LookDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { tr } = useFmt();
  const look = useLook();
  const user = useSession()?.user;
  const member = !!user && isSpecial(user);
  return (
    <Dialog open={open} onClose={onClose} title={tr("المظهر", "Appearance")}>
      <div className="flex flex-col gap-5">
        {[false, true].map((special) => (
          <section key={String(special)} className="flex flex-col gap-3">
            {special && <h3 className="text-[13px] text-muted">{tr("للأعضاء المميّزين", "For special members")}</h3>}
            <div role="radiogroup" aria-label={special ? tr("للأعضاء المميّزين", "For special members") : tr("المظهر", "Appearance")} className="look-list">
              {LOOKS.filter((l) => !!l.special === special).map((l) => {
                const locked = special && !member;
                return (
                  <button
                    key={l.key}
                    type="button"
                    role="radio"
                    aria-checked={look === l.key}
                    aria-disabled={locked || undefined}
                    onClick={() => !locked && setLook(l.key)}
                    className="look-pick"
                  >
                    <svg viewBox="0 0 84 84" aria-hidden="true" style={{ color: l.ink, background: l.paper }} fill="currentColor" stroke="currentColor">
                      <path d="M42 42 20 26M42 42 66 24M42 42 58 68" strokeWidth="2.4" />
                      <circle cx="42" cy="42" r="15" stroke="none" />
                      <circle cx="20" cy="26" r="5.5" stroke="none" />
                      <circle cx="66" cy="24" r="6.5" stroke="none" />
                      <circle cx="58" cy="68" r="5.5" stroke="none" />
                    </svg>
                    <span>
                      {look === l.key && <Check size={14} aria-hidden="true" />}
                      {locked && <Lock size={13} aria-hidden="true" />}
                      {tr(l.ar, l.en)}
                    </span>
                  </button>
                );
              })}
            </div>
            {special && !member && (
              <p className="text-[13px] leading-relaxed text-muted">
                {tr("تُفتح حين يقيّمك زملاؤك بأربع نجوم أو أكثر.", "They open when your colleagues rate you four stars or more.")}
              </p>
            )}
          </section>
        ))}
      </div>
    </Dialog>
  );
}
