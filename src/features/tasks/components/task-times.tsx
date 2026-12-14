import { ArrowLeftRight, CalendarPlus } from "lucide-react";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { hasMoved, movedAt } from "../rules";
import type { Task } from "../types";

/**
 * When a task was made and when it last moved to another column, with the date and the time (the client, 14 December
 * 2026). Small, for a board card or a list row. "Moved" shows only once the task has moved since it was made.
 */
export function TaskTimes({ task, className }: { task: Pick<Task, "created_at" | "moved_at">; className?: string }) {
  const { tr, dateTime } = useFmt();
  if (!task.created_at) return null;
  const moved = hasMoved(task) ? movedAt(task) : undefined;

  return (
    <p className={cn("flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] leading-tight text-faint", className)}>
      <span className="inline-flex items-center gap-1">
        <CalendarPlus size={11} aria-hidden="true" />
        {tr("أُنشئت", "Created")}
        <time dateTime={task.created_at} className="num">
          {dateTime(task.created_at)}
        </time>
      </span>
      {moved && (
        <span className="inline-flex items-center gap-1">
          <ArrowLeftRight size={11} aria-hidden="true" />
          {tr("نُقلت", "Moved")}
          <time dateTime={moved} className="num">
            {dateTime(moved)}
          </time>
        </span>
      )}
    </p>
  );
}
