// A completion request waiting on the task, or the last one that was sent back (the website's ApprovalBanner). Someone
// who may approve sees "Approve" and "Send back"; sending back needs a note, so the person knows what to fix.
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { tasksApi, type Task } from "@/features/tasks";
import { ApiError } from "@/shared/api/errors";
import type { User } from "@/shared/api/types";
import { errorText } from "~/shared/api/error-text";
import { pickName, useFmt } from "~/shared/lib/i18n";
import { useTheme } from "~/shared/lib/theme";
import { Button, Txt, toast } from "~/shared/ui";
import { ReasonSheet } from "./reason-sheet";

export function ApprovalBox({ task, people, canDecide, onDone }: { task: Task; people: Map<number, User>; canDecide: boolean; onDone: () => void }) {
  const { c } = useTheme();
  const { tr, lang, ago } = useFmt();
  const [busy, setBusy] = useState(false);
  const [sendingBack, setSendingBack] = useState(false);
  const a = task.approval;
  if (!a || a.state === "approved") return null;
  const nameOf = (id?: number) => {
    const u = id ? people.get(id) : undefined;
    return u ? pickName(lang, u.name, u.name_en) : "-";
  };

  const decide = async (approve: boolean, note?: string): Promise<string | void> => {
    setBusy(true);
    try {
      await tasksApi.decideCompletion(task.id, { approve, note });
      toast(approve ? tr("اعتُمد إكمال المهمة.", "Approved as done.") : tr("أُرجعت المهمة مع ملاحظتك.", "Sent back with your note."));
      onDone();
    } catch (e) {
      const message = e instanceof ApiError && e.errors?.note ? e.errors.note : errorText(e, tr);
      if (note !== undefined) return message;
      toast(message, "danger");
    } finally {
      setBusy(false);
    }
  };

  if (a.state === "rejected") {
    return (
      <View style={[styles.box, { backgroundColor: c.card, borderColor: c.line, borderWidth: 1 }]}>
        <Txt size={14}>
          <Txt size={14} weight="semibold">
            {tr("أُرجعت المهمة: ", "Sent back: ")}
          </Txt>
          {tr(`لم يعتمد ${nameOf(a.decided_by)} إكمالها`, `${nameOf(a.decided_by)} did not approve it`)} <Txt size={13} tone="muted">({ago(a.decided_at)})</Txt>
        </Txt>
        {!!a.note && (
          <Txt size={14} tone="muted">
            «{a.note}»
          </Txt>
        )}
      </View>
    );
  }

  return (
    <View style={[styles.box, { backgroundColor: c.accentSoft }]} accessibilityRole="alert">
      <Txt size={14} style={{ color: c.accentInk }}>
        <Txt size={14} weight="semibold" style={{ color: c.accentInk }}>
          {tr("بانتظار اعتماد الإكمال: ", "Waiting for approval: ")}
        </Txt>
        {tr(`طلب ${nameOf(a.requested_by)} اعتماد إكمال المهمة`, `${nameOf(a.requested_by)} asked to approve it as done`)} ({ago(a.requested_at)})
      </Txt>
      {canDecide && (
        <View style={styles.buttons}>
          <View style={{ flex: 1 }}>
            <Button kind="quiet" label={tr("أرجعها", "Send back")} disabled={busy} onPress={() => setSendingBack(true)} />
          </View>
          <View style={{ flex: 1 }}>
            <Button label={tr("اعتمد الإكمال", "Approve")} busy={busy} onPress={() => void decide(true)} />
          </View>
        </View>
      )}
      <ReasonSheet
        open={sendingBack}
        title={tr(`إرجاع ${task.code}`, `Send back ${task.code}`)}
        label={tr("ما الذي يحتاج إلى إصلاح؟", "What needs fixing?")}
        hint={tr("تعود المهمة إلى الحالة التي كانت عليها قبل طلب الاعتماد، ويرى المسؤول ملاحظتك.", "The task goes back to where it was, and the assignee sees your note.")}
        submitLabel={tr("أرجعها", "Send back")}
        onClose={() => setSendingBack(false)}
        onSubmit={(note) => decide(false, note)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: 14, padding: 14, gap: 10 },
  buttons: { flexDirection: "row", gap: 10 },
});
