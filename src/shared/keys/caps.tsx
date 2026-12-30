import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { capsOf, inTwo, type Combo } from "./combo";

/** Keys drawn as keys: Ctrl K, or G then P. Always from left to right, as they stand on the keyboard. */
export function Caps({ combo, className }: { combo: Combo; className?: string }) {
  const { tr } = useFmt();
  const caps = capsOf(combo);
  return (
    <span dir="ltr" className={cn("key-caps", className)}>
      {caps.map((c, i) => (
        <span key={i} className="contents">
          {i > 0 && inTwo(combo) && <i>{tr("ثم", "then")}</i>}
          <kbd>{c}</kbd>
        </span>
      ))}
    </span>
  );
}
