import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { Project } from "@/features/projects";
import type { Priority, User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { today as todayIso } from "@/shared/lib/utils";
import { Button, Dialog, errorText, Field, Input, PRIORITY, Select, Textarea, useToast } from "@/shared/ui";
import { bugsApi } from "../api";
import { BUG_STATUS, MOVE_LABEL, SEVERITY } from "../labels";
import { BUG_LIMITS as L, bugLateDays, movesFor, SEVERITY_ORDER } from "../rules";
import type { Bug, BugPatch, BugStatus, Severity } from "../types";

const PRIORITIES: Priority[] = ["high", "medium", "low"];

/**
 * One bug's quick actions, in a small window (the Nodes design): give it to a developer, change its severity, priority
 * or day, and move it a step. Each choice is saved at once. `href`: the bug itself, with its text, files and history.
 */
export function QuickBug({ bug: b, project, people, href }: { bug: Bug; project: Pick<Project, "pm_id" | "member_ids" | "statuses" | "name" | "name_en">; people: User[]; href: string }) {
  const { tr, lang, due } = useFmt();
  const user = useUser();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [sendingBack, setSendingBack] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const nameOf = (x: { name: string; name_en?: string }) => (lang === "en" && x.name_en ? x.name_en : x.name);
  const members = people.filter((u) => u.active && project.member_ids.includes(u.id));
  // Someone who left the project may still have it: their name shows until another is chosen.
  const gone = b.assignee_id && !members.some((u) => u.id === b.assignee_id) ? people.find((u) => u.id === b.assignee_id) : undefined;
  const late = bugLateDays(b, todayIso());
  // Giving it a developer is the "assign" move: the list does it, not a button.
  const moves = movesFor(user, project, b).filter((m) => m !== "assigned");

  const save = async (work: () => Promise<Bug>, what: string) => {
    setBusy(true);
    try {
      await work();
      toast(`${b.code}: ${what}`);
      return true;
    } catch (e) {
      toast(errorText(e, tr), "danger");
      return false;
    } finally {
      setBusy(false);
    }
  };
  const change = (patch: BugPatch, what: string) => save(() => bugsApi.update(b.id, patch), what);
  const move = (to: BugStatus, note?: string) => save(() => bugsApi.move(b.id, to, note), tr(BUG_STATUS[to].ar, BUG_STATUS[to].en));
  const id = (field: string) => `quick-${field}-${b.id}`;

  return (
    <div className="flex flex-col gap-4">
      <p className="flex flex-wrap items-center gap-x-1.5 text-sm text-muted">
        <span dir="ltr">{b.code}</span>
        <span>· {nameOf(project)}</span>
        <span>
          · <b className="font-medium text-text">{tr(BUG_STATUS[b.status].ar, BUG_STATUS[b.status].en)}</b>
        </span>
        {late > 0 && <b className="font-medium text-danger">· {due(-late)}</b>}
      </p>
      {moves.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {moves.map((to) => (
            <Button
              key={to}
              variant={to === "reopened" ? "secondary" : "primary"}
              disabled={busy}
              onClick={() => {
                if (to !== "reopened") return void move(to);
                setReason("");
                setError("");
                setSendingBack(true);
              }}
            >
              {tr(MOVE_LABEL[to].ar, MOVE_LABEL[to].en)}
            </Button>
          ))}
        </div>
      )}
      <Field label={tr("المطوّر", "Developer")} htmlFor={id("dev")}>
        <Select
          id={id("dev")}
          value={b.assignee_id ?? ""}
          disabled={busy}
          onChange={(e) => {
            const who = people.find((u) => u.id === Number(e.target.value));
            void change({ assignee_id: who?.id ?? null }, who ? tr(`أُسندت إلى ${who.name}`, `assigned to ${who.name_en ?? who.name}`) : tr("بلا مطوّر", "no developer"));
          }}
        >
          <option value="">{tr("بلا مطوّر", "No developer")}</option>
          {[...(gone ? [gone] : []), ...members].map((u) => (
            <option key={u.id} value={u.id}>
              {nameOf(u)}
            </option>
          ))}
        </Select>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={tr("الخطورة", "Severity")} htmlFor={id("sev")}>
          <Select
            id={id("sev")}
            value={b.severity}
            disabled={busy}
            onChange={(e) => {
              const s = e.target.value as Severity;
              void change({ severity: s }, tr(`الخطورة: ${SEVERITY[s].ar}`, `severity: ${SEVERITY[s].en}`));
            }}
          >
            {SEVERITY_ORDER.map((s) => (
              <option key={s} value={s}>
                {tr(SEVERITY[s].ar, SEVERITY[s].en)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={tr("الأولوية", "Priority")} htmlFor={id("pri")}>
          <Select
            id={id("pri")}
            value={b.priority}
            disabled={busy}
            onChange={(e) => {
              const p = e.target.value as Priority;
              void change({ priority: p }, tr(`الأولوية: ${PRIORITY[p].ar}`, `priority: ${PRIORITY[p].en}`));
            }}
          >
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {tr(PRIORITY[p].ar, PRIORITY[p].en)}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field label={tr("يوم الإصلاح", "Fix day")} htmlFor={id("due")}>
        <Input id={id("due")} type="date" value={b.due ?? ""} disabled={busy} onChange={(e) => void change({ due: e.target.value || null }, e.target.value ? tr("تغيّر الموعد", "day changed") : tr("بلا موعد", "no day"))} />
      </Field>
      <Link href={href} className="inline-flex items-center gap-1.5 self-start text-sm font-medium underline decoration-line-strong underline-offset-4 hover:decoration-current">
        {tr("الوصف والملفات والسجل", "Its text, files and history")}
        <ArrowLeft size={14} aria-hidden="true" className="ltr:rotate-180" />
      </Link>
      <p className="text-xs text-muted">{tr("يُحفظ كل تغيير فوراً، ويُبلَّغ به المعنيون.", "Every change is saved at once, and the people concerned are told.")}</p>

      <Dialog
        open={sendingBack}
        onClose={() => setSendingBack(false)}
        title={tr("أعدها للمطوّر", "Send it back")}
        footer={
          <>
            <Button variant="secondary" onClick={() => setSendingBack(false)}>
              {tr("إلغاء", "Cancel")}
            </Button>
            <Button
              disabled={busy}
              onClick={async () => {
                if (!reason.trim()) return setError(tr("اكتب لماذا لم تُحل المشكلة.", "Write why it isn't fixed."));
                if (await move("reopened", reason.trim())) setSendingBack(false);
              }}
            >
              {tr("أعدها للمطوّر", "Send it back")}
            </Button>
          </>
        }
      >
        <Field label={tr("لماذا لم تُحل؟", "Why isn't it fixed?")} htmlFor={id("why")} error={error}>
          <Textarea id={id("why")} dir="auto" rows={3} maxLength={L.note} value={reason} invalid={!!error} onChange={(e) => setReason(e.target.value)} />
        </Field>
      </Dialog>
    </div>
  );
}
