"use client";

import { useCallback, useState } from "react";
import { EndProjectDialog } from "@/features/projects";
import { tasksApi } from "@/features/tasks";
import { arN, enN, W } from "@/shared/lib/count-words";
import type { Fmt } from "@/shared/lib/format";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { Button, Dialog, errorText, NearNode, useToast } from "@/shared/ui";
import { mayFinish, planTasks, type Finishing, type FinishPlan } from "./finish";

type Dropped = Finishing & { /** The circle goes back to its place. */ back: () => void };

/**
 * For a level with a "Completed" circle: `drop(what)` is what a node's `finish` is, and `dialog` asks before anything is
 * changed. With no as the answer (or when it only goes to be approved) the circle goes back to its place.
 */
export function useFinish() {
  const [dropped, setDropped] = useState<Dropped | null>(null);
  const drop = useCallback((what: Finishing) => (back: () => void) => setDropped({ ...what, back }), []);
  const close = (stays: boolean) => {
    if (stays) dropped?.back();
    setDropped(null);
  };
  return { drop, dialog: <NearNode node="done">{dropped && <Ask dropped={dropped} onClose={close} />}</NearNode> };
}

/** `onClose(true)`: it stays where it was. */
function Ask({ dropped, onClose }: { dropped: Dropped; onClose: (stays: boolean) => void }) {
  const f = useFmt();
  const { tr } = f;
  const user = useUser();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const may = mayFinish(user, dropped);
  if (dropped.what === "project" && may) return <EndProjectDialog open project={dropped.project} onClose={() => onClose(true)} onDone={() => onClose(false)} />;

  const plan = dropped.what === "task" ? planTasks(user, dropped.project, [dropped.task]) : dropped.what === "track" ? planTasks(user, dropped.project, dropped.tasks) : null;
  const { title, lines, yes, done } = words(dropped, plan, may, f);

  const finish = async () => {
    setBusy(true);
    setError(undefined);
    try {
      if (dropped.what === "step") await tasksApi.updateSubtask(dropped.step.id, { done: true });
      // One after the other: the project's own counts change with each.
      for (const t of [...(plan?.move ?? []), ...(plan?.approval ?? [])]) await tasksApi.moveTask(t.id, { status: plan!.to });
      const stays = !!plan && plan.approval.length + plan.left + plan.waiting > 0;
      toast(done, stays && !plan.move.length ? "info" : "success");
      onClose(stays);
    } catch (e) {
      setError(errorText(e, tr));
      setBusy(false);
    }
  };

  return (
    <Dialog
      open
      onClose={() => onClose(true)}
      title={title}
      footer={
        may ? (
          <>
            <Button variant="ghost" onClick={() => onClose(true)}>
              {tr("إلغاء", "Cancel")}
            </Button>
            <Button disabled={busy} onClick={finish}>
              {busy ? tr("لحظة…", "One moment…") : yes}
            </Button>
          </>
        ) : (
          <Button onClick={() => onClose(true)}>{tr("حسناً", "OK")}</Button>
        )
      }
    >
      <div className="flex flex-col gap-2 text-sm leading-relaxed">
        {lines.map((l, i) => (
          <p key={l} className={i ? "text-muted" : undefined}>
            {l}
          </p>
        ))}
        {error && (
          <p role="alert" className="text-danger">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  );
}

function words(d: Finishing, plan: FinishPlan | null, may: boolean, { tr }: Fmt): { title: string; lines: string[]; yes: string; done: string } {
  const tasks = (n: number) => tr(arN(n, W.task), enN(n, W.task));
  if (d.what === "project") return { title: tr("إنهاء المشروع", "End the project"), lines: [tr(`لا يحق لك إنهاء «${d.project.name}». ينهيه مديره أو المدير التنفيذي أو مسؤول المتابعة.`, `You can't end "${d.project.name_en || d.project.name}". Its manager, the CEO or the monitoring officer ends it.`)], yes: "", done: "" };
  if (d.what === "step") {
    const title = tr("إكمال المهمة الفرعية", "Complete the sub-task");
    if (!may) return { title, lines: [tr(`لا يحق لك تغيير «${d.step.title}». يغيّرها من يعمل على المهمة ومن يديرها.`, `You can't change "${d.step.title}". The people on the task and its managers can.`)], yes: "", done: "" };
    return { title, lines: [tr(`هل أُنجزت «${d.step.title}»؟ تنتقل إلى «المهام الفرعية المكتملة»، وتستطيع إعادة فتحها من هناك.`, `Is "${d.step.title}" done? It goes to "Completed sub-tasks", and can be opened again from there.`)], yes: tr("نعم، أكملها", "Yes, complete it"), done: tr("اكتملت المهمة الفرعية.", "The sub-task is complete.") };
  }
  if (d.what === "task") {
    const { task } = d, title = tr("إكمال المهمة", "Complete the task");
    if (plan!.waiting) return { title, lines: [tr(`أُرسلت «${task.title}» للموافقة من قبل، وتكتمل حين تأتي الموافقة.`, `"${task.title}" was sent for approval already. It is completed once that comes.`)], yes: "", done: "" };
    if (!may) return { title, lines: [tr(`لا يحق لك تغيير حالة «${task.title}». يغيّرها من يعمل عليها ومن يدير المشروع.`, `You can't change the status of "${task.title}". The people on it and the project's managers can.`)], yes: "", done: "" };
    const open = task.subtasks_total - task.subtasks_done;
    const rest = open > 0 ? [tr(`انتبه: أُنجز ${task.subtasks_done} من ${task.subtasks_total} من مهامها الفرعية فقط.`, `Note: only ${task.subtasks_done} of its ${task.subtasks_total} sub-tasks are done.`)] : [];
    if (plan!.approval.length) return { title, lines: [tr(`يحتاج إكمال «${task.title}» إلى موافقة مدير المشروع. تبقى المهمة مفتوحة حتى يوافق.`, `Completing "${task.title}" needs the project manager's approval. The task stays open until then.`), ...rest], yes: tr("أرسل للموافقة", "Send for approval"), done: tr("أُرسل طلب الموافقة إلى مدير المشروع.", "Sent to the project manager for approval.") };
    return { title, lines: [tr(`هل أُنجزت «${task.title}»؟ تنتقل إلى «المهام المكتملة».`, `Is "${task.title}" done? It goes to "Completed tasks".`), ...rest], yes: tr("نعم، أكملها", "Yes, complete it"), done: tr(`اكتملت ${task.code}.`, `${task.code} is complete.`) };
  }
  const title = tr("إكمال المحور", "Complete the track");
  if (!d.tasks.length) return { title, lines: [tr(`لا مهام في «${d.name}» بعد. يكتمل المحور حين تكتمل كل مهامه.`, `"${d.name}" has no tasks yet. A track is completed when all its tasks are.`)], yes: "", done: "" };
  if (!may) return { title, lines: [plan!.waiting ? tr(`مهام «${d.name}» المتبقية تنتظر الموافقة. يكتمل المحور حين تأتي.`, `What is left in "${d.name}" waits for approval. The track is completed once that comes.`) : tr(`لا يحق لك إكمال مهام «${d.name}» المفتوحة، والمحور يكتمل حين تكتمل كلها.`, `You can't complete the open tasks of "${d.name}", and a track is completed when all of them are.`)], yes: "", done: "" };
  const { move, approval, left, waiting } = plan!;
  const lines = [tr(`يكتمل «${d.name}» حين تكتمل كل مهامه.`, `"${d.name}" is completed when all its tasks are.`)];
  if (move.length) lines[0] = tr(`سيكتمل من «${d.name}» ما بقي مفتوحاً: ${tasks(move.length)}.`, `What is still open in "${d.name}" will be completed: ${tasks(move.length)}.`);
  if (approval.length) lines.push(tr(`تُرسل للموافقة: ${tasks(approval.length)}. تبقى مفتوحة حتى يوافق مدير المشروع.`, `Sent for approval: ${tasks(approval.length)}. They stay open until the project manager agrees.`));
  if (left + waiting) lines.push(tr(`لا تتغيّر: ${tasks(left + waiting)} (ليست لك أو تنتظر الموافقة)، فيبقى المحور مفتوحاً.`, `Not changed: ${tasks(left + waiting)} (not yours, or waiting for approval), so the track stays open.`));
  const whole = !approval.length && !left && !waiting;
  return {
    title,
    lines,
    yes: move.length ? (whole ? tr("نعم، أكمل المحور", "Yes, complete the track") : tr("أكمل ما أستطيع", "Complete what I can")) : tr("أرسل للموافقة", "Send for approval"),
    done: whole ? tr(`اكتمل «${d.name}».`, `"${d.name}" is complete.`) : tr("تم، وما بقي يبقى مفتوحاً.", "Done. What is left stays open."),
  };
}
