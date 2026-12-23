import { Check } from "lucide-react";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { requestSteps } from "../rules";
import type { MonitorNote } from "../types";

/**
 * Where a request is on its way, step by step with the times: for the monitoring officer and the CEO only (the person
 * who asked doesn't see that the CEO answered before the answer is sent on).
 */
export function RequestSteps({ note }: { note: MonitorNote }) {
  const { tr, dateTime } = useFmt();
  const steps = requestSteps(note);
  const next = steps.findIndex((s) => !s.done);
  return (
    <ol aria-label={tr("مراحل الطلب", "The request's steps")} className="flex flex-col">
      {steps.map((s, i) => (
        <li key={s.key} className="relative flex items-baseline gap-2.5 pb-2.5 text-sm last:pb-0">
          {i < steps.length - 1 && <span aria-hidden="true" className={cn("absolute start-[7px] top-3 -bottom-1.5 w-0.5", steps[i + 1].done ? "bg-text" : "bg-line")} />}
          <span aria-hidden="true" className={cn("relative flex size-4 shrink-0 translate-y-0.5 items-center justify-center rounded-full border-2", s.done ? "border-text bg-text text-card" : i === next ? "border-text bg-card" : "border-line-strong bg-card")}>
            {s.done && <Check size={9} strokeWidth={4} />}
          </span>
          <span className={cn("min-w-0 flex-1", i === next ? "font-semibold" : !s.done && "text-muted")}>{tr(s.ar, s.en)}</span>
          <span className="shrink-0 text-xs text-muted">{s.done ? (s.at ? <time dateTime={s.at}>{dateTime(s.at)}</time> : tr("تم", "Done")) : i === next ? tr("الخطوة التالية", "Next step") : <span className="sr-only">{tr("لم يحدث بعد", "Not yet")}</span>}</span>
        </li>
      ))}
    </ol>
  );
}
