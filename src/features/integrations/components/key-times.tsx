import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { stateOf } from "../rules";
import type { AiKey } from "../types";

/** When a key was last used and when it ends, in one line. */
export function KeyTimes({ of }: { of: AiKey }) {
  const { tr, ago, day } = useFmt();
  const state = stateOf(of);
  return (
    <p className="flex flex-wrap gap-x-3 gap-y-0.5 text-[13px] text-muted">
      <span>{of.last_used_at ? tr(`آخر استعمال ${ago(of.last_used_at)}`, `Last used ${ago(of.last_used_at)}`) : tr("لم يُستعمل بعد", "Never used")}</span>
      <span className={cn(state === "ended" && "font-medium text-danger", state === "ends-soon" && "font-medium text-text")}>
        {!of.expires_at ? tr("بلا نهاية", "No end date") : state === "ended" ? tr(`انتهى في ${day(of.expires_at)}`, `Ended on ${day(of.expires_at)}`) : tr(`ينتهي في ${day(of.expires_at)}`, `Ends on ${day(of.expires_at)}`)}
      </span>
    </p>
  );
}
