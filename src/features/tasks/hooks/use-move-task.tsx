import { useState } from "react";
import { errorText, useToast } from "@/shared/ui";
import type { Project } from "@/features/projects";
import { ApiError } from "@/shared/api";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { tasksApi } from "../api";
import { ReasonDialog } from "../components/reason-dialog";
import { planMove, statusOf } from "../rules";
import type { Task } from "../types";

/**
 * Moving a task to another status, the same way from the board (drag and drop) and from the task page:
 * - a blocked or a cancelled status first asks for the reason (the brief; cancelled: Yasser, 16 December 2026);
 * - a done status from someone who may not approve sends an approval request, and says so;
 * - anything refused shows the server's message.
 * Returns `move(task, to)` and the reason window to put on the page.
 */
export function useMoveTask(user: User, project: Project, onSettled?: () => void) {
  const { tr, lang } = useFmt();
  const toast = useToast();
  const [asking, setAsking] = useState<{ task: Task; to: string } | null>(null);

  const name = (key: string) => {
    const s = statusOf(project, key);
    return s ? (lang === "en" ? s.name_en : s.name) : key;
  };

  /** Sends the move. Returns an error message, or nothing when it worked. */
  const send = async (task: Task, to: string, reason?: string): Promise<string | void> => {
    try {
      const cancelling = statusOf(project, to)?.tone === "cancelled";
      const res = await tasksApi.moveTask(task.id, cancelling ? { status: to, cancel_reason: reason } : { status: to, blocked_reason: reason });
      toast(
        res.outcome === "approval_requested"
          ? tr("أُرسل طلب اعتماد الإكمال إلى مدير القسم.", "Sent to the department manager for approval.")
          : tr(`نُقلت ${task.code} إلى «${name(to)}».`, `${task.code} moved to "${name(to)}".`),
        res.outcome === "approval_requested" ? "info" : "success",
      );
    } catch (e) {
      const field = e instanceof ApiError ? (e.errors?.cancel_reason ?? e.errors?.blocked_reason) : undefined;
      const message = field ?? errorText(e, tr);
      if (reason) return message;
      toast(message, "danger");
    } finally {
      onSettled?.();
    }
  };

  const move = (task: Task, to: string) => {
    const plan = planMove(user, project, task, to);
    if (plan === "same" || plan === "unknown") return;
    if (plan === "forbidden") {
      toast(tr("لا يحق لك تغيير حالة هذه المهمة.", "You can't change this task's status."), "danger");
      return;
    }
    if (plan === "managers_only") {
      toast(tr("إلغاء المهمة أو إرجاعها لقائد الفريق ومدير القسم.", "Only a team leader or the department manager cancels a task or brings it back."), "danger");
      return;
    }
    if (plan === "needs_reason") {
      setAsking({ task, to });
      return;
    }
    send(task, to);
  };

  const cancelling = !!asking && statusOf(project, asking.to)?.tone === "cancelled";
  const code = asking?.task.code ?? "";
  const dialog = (
    <ReasonDialog
      open={!!asking}
      title={cancelling ? tr(`إلغاء ${code}`, `Cancel ${code}`) : tr(`إيقاف ${code}`, `Block ${code}`)}
      label={cancelling ? tr("لماذا أُلغيت المهمة؟", "Why is the task cancelled?") : tr("لماذا توقفت المهمة؟", "Why is the task blocked?")}
      hint={tr("يراه الفريق ومدير القسم، ويبقى في سجل المهمة.", "The team and the department manager see it, and it stays in the task's history.")}
      submitLabel={cancelling ? tr("ألغِ المهمة", "Cancel the task") : tr("أوقف المهمة", "Block the task")}
      onClose={() => {
        setAsking(null);
        onSettled?.();
      }}
      onSubmit={(reason) => send(asking!.task, asking!.to, reason)}
    />
  );

  return { move, dialog };
}
