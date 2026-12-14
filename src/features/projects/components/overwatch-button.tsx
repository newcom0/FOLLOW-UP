import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { errorText, useToast } from "@/shared/ui";
import { projectsApi } from "../api";
import type { Project } from "../types";

/**
 * Overwatch (Yasser, 14 December 2026: "anyone can enable a button in projects… notify who enabled it every new task
 * or a task completed"). Each person switches it for themselves, on any project they can see. While it is on, they
 * get a notification for every new task and every finished one in this project (docs/backend.md section 7.1).
 */
export function OverwatchButton({ project, user, onDone }: { project: Project; user: User; onDone: () => void }) {
  const { tr } = useFmt();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const on = !!project.watching;
  if (user.role === "admin") return null;

  const flip = async () => {
    setBusy(true);
    try {
      await projectsApi.watch(project.id, !on);
      toast(on ? tr("أوقفت Overwatch لهذا المشروع.", "Overwatch is off for this project.") : tr("Overwatch يعمل: سيصلك إشعار بكل مهمة جديدة وكل مهمة تُنجز.", "Overwatch is on: you'll hear of every new task and every finished one."));
      onDone();
    } catch (e) {
      toast(errorText(e, tr), "danger");
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      onClick={flip}
      disabled={busy}
      aria-pressed={on}
      title={tr("إشعار بكل مهمة جديدة وكل مهمة تُنجز في هذا المشروع", "A notification for every new and finished task in this project")}
      className={cn(
        "inline-flex h-9 items-center gap-2 rounded-full border px-3.5 text-[13px] font-medium transition-colors disabled:opacity-60",
        on ? "border-accent bg-accent text-on-accent shadow-card" : "border-line bg-card text-text hover:bg-chip",
      )}
    >
      {on ? <Eye size={15} aria-hidden="true" /> : <EyeOff size={15} aria-hidden="true" className="text-muted" />}
      <span dir="ltr" className="sr-only sm:not-sr-only">Overwatch</span>
      <span aria-hidden="true" className={cn("hidden rounded-full px-1.5 text-[10px] font-semibold uppercase tracking-wide sm:inline", on ? "bg-white/20" : "bg-chip text-muted")}>
        {on ? tr("يعمل", "On") : tr("متوقف", "Off")}
      </span>
    </button>
  );
}
