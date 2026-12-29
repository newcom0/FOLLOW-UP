import { X } from "lucide-react";
import { useState } from "react";
import type { Project } from "@/features/projects";
import type { User } from "@/shared/api/types";
import type { BoardShow } from "@/shared/lib/board-link";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { Avatar } from "@/shared/ui";
import type { BoardFilter } from "../board-filter";

const nameOf = (u: User, lang: string) => (lang === "en" && u.name_en ? u.name_en : u.name);

/** How many faces of a large team show at first. */
const FACES = 7;

/**
 * The project's team as faces you can press (like Jira's board): a face shows only that person's tasks, on every view
 * (the board, the list, the timeline); pressing it again shows everyone. A large team shows its first faces, and the
 * rest after "+4".
 */
export function TeamFilter({ members, assignee, onChange }: { members: User[]; assignee: number; onChange: (id: number) => void }) {
  const { tr, lang, num } = useFmt();
  const [all, setAll] = useState(false);
  const cut = !all && members.length > FACES + 1;
  // The chosen one is always among them.
  const faces = cut ? members.filter((u, i) => i < FACES || u.id === assignee) : members;
  return (
      <div role="group" aria-label={tr("عرض مهام شخص", "Show a person's tasks")} className="flex flex-wrap items-center ps-1.5">
        {faces.map((u) => {
          const on = assignee === u.id;
          return (
            <button
              key={u.id}
              type="button"
              aria-pressed={on}
              aria-label={tr(`مهام ${nameOf(u, lang)}`, `${nameOf(u, lang)}'s tasks`)}
              title={nameOf(u, lang)}
              onClick={() => onChange(on ? 0 : u.id)}
              className={cn(
                "-ms-1.5 rounded-full border-2 border-bg transition-[transform,opacity,box-shadow] first:ms-0 hover:z-10 hover:-translate-y-0.5 focus-visible:z-10",
                on && "z-10 ring-2 ring-accent",
                assignee && !on && "opacity-45",
              )}
            >
              <Avatar user={u} size="sm" className="size-8 text-xs" />
            </button>
          );
        })}
        {cut && (
          <button type="button" onClick={() => setAll(true)} aria-label={tr("اعرض بقية الفريق", "Show the rest of the team")} className="num -ms-1.5 grid size-9 place-items-center rounded-full border-2 border-bg bg-chip text-xs font-semibold text-text hover:z-10">
            +{num(members.length - faces.length)}
          </button>
        )}
      </div>
  );
}

/** What the board is showing when it was opened from a count, a person or a phase, each part with an ✕ to drop it. */
export function FilterBar({
  filter,
  project,
  people,
  count,
  total,
  onChange,
}: {
  filter: BoardFilter;
  project: Pick<Project, "phases">;
  people: User[];
  count: number;
  total: number;
  onChange: (next: Partial<BoardFilter>) => void;
}) {
  const { tr, lang, num } = useFmt();
  const SHOW: Record<Exclude<BoardShow, "">, [string, string]> = {
    open: ["المفتوحة", "Open"],
    late: ["المتأخرة", "Late"],
    blocked: ["المتوقفة", "Blocked"],
    review: ["قيد المراجعة", "In review"],
  };
  const person = people.find((u) => u.id === filter.assignee);
  const phase = filter.phase === "none" ? tr("بلا مرحلة", "No phase") : project.phases.find((p) => String(p.id) === filter.phase)?.name;
  const parts: { key: string; label: string; drop: Partial<BoardFilter> }[] = [];
  if (filter.show) parts.push({ key: "show", label: tr(...SHOW[filter.show]), drop: { show: "" } });
  if (person) parts.push({ key: "assignee", label: nameOf(person, lang), drop: { assignee: 0 } });
  if (filter.phase && phase) parts.push({ key: "phase", label: phase, drop: { phase: "" } });
  if (!parts.length) return null;

  return (
    <div role="status" className="flex flex-wrap items-center gap-2 rounded-xl border border-accent/30 bg-accent-soft/40 px-3 py-2 text-[13px]">
      <span className="text-muted">{tr(`تعرض ${num(count)} من ${num(total)} مهمة:`, `Showing ${count} of ${total} tasks:`)}</span>
      {parts.map((p) => (
        <button
          key={p.key}
          type="button"
          onClick={() => onChange(p.drop)}
          aria-label={tr(`أزل «${p.label}» من العرض`, `Remove "${p.label}"`)}
          className="flex items-center gap-1 rounded-full border border-line bg-card px-2.5 py-0.5 font-medium hover:border-accent"
        >
          {p.label}
          <X size={13} aria-hidden="true" className="text-muted" />
        </button>
      ))}
      <button type="button" onClick={() => onChange({ show: "", assignee: 0, phase: "" })} className="ms-auto rounded-md px-2 py-0.5 font-medium text-accent-ink hover:bg-card">
        {tr("اعرض كل المهام", "Show every task")}
      </button>
    </div>
  );
}
