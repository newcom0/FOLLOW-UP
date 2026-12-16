// Moving a task to another status, the same from the board (press and hold a card) and from the task page, with the
// website's rules (its planMove): a blocked or a cancelled status first asks for the reason; a done status from someone who may not
// approve becomes an approval request, and says so; anything refused shows why. The sheet lists the project's own
// statuses, the current one marked, and says which ones the person can't pick.
import { Check } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import type { Project } from "@/features/projects";
import { planMove, statusOf, tasksApi, type Task } from "@/features/tasks";
import { ApiError } from "@/shared/api/errors";
import type { User } from "@/shared/api/types";
import { errorText } from "~/shared/api/error-text";
import { useFmt } from "~/shared/lib/i18n";
import { useTheme } from "~/shared/lib/theme";
import { Sheet, Txt, toast } from "~/shared/ui";
import { ReasonSheet } from "./reason-sheet";

export function useMoveTask(user: User, project: Project, onSettled?: () => void) {
  const { c } = useTheme();
  const { tr, lang } = useFmt();
  const [picking, setPicking] = useState<Task | null>(null);
  const [asking, setAsking] = useState<{ task: Task; to: string } | null>(null);
  const name = (key: string) => {
    const s = statusOf(project, key);
    return s ? (lang === "en" ? s.name_en : s.name) : key;
  };

  /** Sends the move. Returns an error message (for the reason sheet), or nothing when it worked. */
  const send = async (task: Task, to: string, reason?: string): Promise<string | void> => {
    try {
      // A cancelled status sends its reason as cancel_reason (the server refuses a cancel without one), a blocked one as
      // blocked_reason, like the website.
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
    if (plan === "forbidden") return toast(tr("لا يحق لك تغيير حالة هذه المهمة.", "You can't change this task's status."), "danger");
    if (plan === "managers_only")
      return toast(tr("إلغاء المهمة أو إرجاعها لقائد الفريق ومدير القسم.", "Only a team leader or the department manager cancels a task or brings it back."), "danger");
    if (plan === "needs_reason") return setAsking({ task, to });
    void send(task, to);
  };

  const pickFor = picking;
  const cancelling = !!asking && statusOf(project, asking.to)?.tone === "cancelled";
  const code = asking?.task.code ?? "";
  const sheets = (
    <>
      <Sheet
        open={!!pickFor}
        onClose={() => setPicking(null)}
        title={tr(`نقل ${pickFor?.code ?? ""}`, `Move ${pickFor?.code ?? ""}`)}
        sub={pickFor?.title}
      >
        {pickFor &&
          project.statuses.map((s) => {
            const plan = planMove(user, project, pickFor, s.key, "-");
            const here = pickFor.status === s.key;
            const blocked = plan === "forbidden" || plan === "managers_only";
            const note =
              plan === "request_approval"
                ? tr("يُرسل طلب اعتماد", "Sends it for approval")
                : plan === "managers_only"
                  ? tr("لقائد الفريق ومدير القسم", "Team leader or manager only")
                  : (s.tone === "blocked" || s.tone === "cancelled") && !here
                    ? tr("يُطلب السبب", "Asks for the reason")
                    : undefined;
            return (
              <Pressable
                key={s.key}
                disabled={here || blocked}
                accessibilityRole="button"
                accessibilityState={{ selected: here, disabled: here || blocked }}
                onPress={() => {
                  setPicking(null);
                  move(pickFor, s.key);
                }}
                style={({ pressed }) => [
                  styles.option,
                  { borderColor: here ? c.accent : c.line, backgroundColor: pressed ? c.card2 : c.card, opacity: blocked ? 0.45 : 1 },
                ]}
              >
                <View style={[styles.dot, { backgroundColor: c.st[s.tone].ink }]} />
                <View style={{ flex: 1 }}>
                  <Txt weight="medium">{lang === "en" ? s.name_en : s.name}</Txt>
                  {!!note && (
                    <Txt size={12} tone="muted">
                      {note}
                    </Txt>
                  )}
                </View>
                {here && <Check size={18} color={c.accent} />}
              </Pressable>
            );
          })}
      </Sheet>
      <ReasonSheet
        open={!!asking}
        title={cancelling ? tr(`إلغاء ${code}`, `Cancel ${code}`) : tr(`إيقاف ${code}`, `Block ${code}`)}
        label={cancelling ? tr("لماذا أُلغيت المهمة؟", "Why is the task cancelled?") : tr("لماذا توقفت المهمة؟", "Why is the task blocked?")}
        hint={tr("يراه الفريق ومدير القسم، ويبقى في سجل المهمة.", "The team and the department manager see it, and it stays in the task's history.")}
        submitLabel={cancelling ? tr("ألغِ المهمة", "Cancel the task") : tr("أوقف المهمة", "Block the task")}
        onClose={() => setAsking(null)}
        onSubmit={(reason) => send(asking!.task, asking!.to, reason)}
      />
    </>
  );

  return { move, pick: (task: Task) => setPicking(task), sheets };
}

const styles = StyleSheet.create({
  option: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, paddingHorizontal: 14, paddingVertical: 8, borderWidth: 1, borderRadius: 14 },
  dot: { width: 10, height: 10, borderRadius: 5 },
});
