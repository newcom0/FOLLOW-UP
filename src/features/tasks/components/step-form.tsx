import { useRef, useState } from "react";
import type { Project } from "@/features/projects";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { Button, Dialog, Field, Input, Select, errorText, useToast } from "@/shared/ui";
import { tasksApi } from "../api";
import { LIMITS } from "../rules";
import type { Task } from "../types";

/**
 * Adds sub-tasks to a task, one after the other: the window stays open and empties for the next one, and each shows up at
 * once behind it. Whose step it is may be chosen; nobody's by default.
 */
export function StepForm({ open, onClose, task, project, users }: { open: boolean; onClose: () => void; task: Pick<Task, "id" | "code">; project: Project; users: User[] }) {
  const { tr } = useFmt();
  const toast = useToast();
  const [title, setTitle] = useState("");
  const [who, setWho] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLInputElement>(null);
  const people = users.filter((u) => u.active && !u.deleted_at && (u.id === project.pm_id || project.member_ids.includes(u.id)));

  const close = () => {
    setTitle("");
    setError(undefined);
    onClose();
  };
  const add = async () => {
    if (!title.trim()) return setError(tr("اكتب الخطوة أولاً.", "Write the step first."));
    setBusy(true);
    setError(undefined);
    try {
      await tasksApi.addSubtask(task.id, { title: title.trim(), ...(who ? { assignee_id: Number(who) } : {}) });
      setTitle("");
      toast(tr("أُضيفت الخطوة.", "Step added."));
      box.current?.focus();
    } catch (e) {
      setError(errorText(e, tr));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={close}
      title={tr("مهمة فرعية جديدة", "New sub-task")}
      className="max-w-md"
      footer={
        <>
          <Button variant="secondary" onClick={close}>
            {tr("تم", "Done")}
          </Button>
          <Button onClick={add} disabled={busy}>
            {tr("أضف المهمة الفرعية", "Add sub-task")}
          </Button>
        </>
      }
    >
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy) add();
        }}
      >
        <Field label={tr("ما الخطوة؟", "What is the step?")} htmlFor="step-title" error={error}>
          <Input ref={box} id="step-title" value={title} maxLength={LIMITS.subtaskTitle} invalid={!!error} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label={tr("لمن؟", "For whom?")} htmlFor="step-who">
          <Select id="step-who" value={who} onChange={(e) => setWho(e.target.value)}>
            <option value="">{tr("بلا شخص محدد", "Nobody in particular")}</option>
            {people.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </Select>
        </Field>
        {/* Enter adds it. */}
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}
