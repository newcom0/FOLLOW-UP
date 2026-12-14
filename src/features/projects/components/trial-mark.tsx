import { FlaskConical } from "lucide-react";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";

/**
 * The small «تجريبي / Trial» sign next to the name of a team or a project being tried out (set by the monitor or the
 * CEO: canMarkTrial). A dashed outline, like a draft: it reads as "not settled yet" without a coloured pill.
 */
export function TrialMark({ kind, className }: { kind: "team" | "project"; className?: string }) {
  const { tr } = useFmt();
  return (
    <span
      title={kind === "team" ? tr("فريق تجريبي", "A trial team") : tr("مشروع تجريبي", "A trial project")}
      className={cn("inline-flex shrink-0 items-center gap-1 rounded-md border border-dashed border-accent/60 px-1.5 py-px text-[11px] leading-4 font-semibold text-accent-ink", className)}
    >
      <FlaskConical size={11} aria-hidden="true" />
      {tr("تجريبي", "Trial")}
    </span>
  );
}
