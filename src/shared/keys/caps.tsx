import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { capsOf, inTwo, type Combo } from "./combo";

/**
 * Keys drawn as keys. Ctrl K: from left to right, as they stand on the keyboard. G then P: one after the other, the way the
 * page is read, so the first one to press is on the right in Arabic.
 */
export function Caps({ combo, className }: { combo: Combo; className?: string }) {
  const { tr } = useFmt();
  const caps = capsOf(combo);
  return (
    <span dir={inTwo(combo) ? undefined : "ltr"} className={cn("key-caps", className)}>
      {caps.map((c, i) => (
        <span key={i} className="contents">
          {i > 0 && inTwo(combo) && <i>{tr("ثم", "then")}</i>}
          <kbd>{c}</kbd>
        </span>
      ))}
    </span>
  );
}
