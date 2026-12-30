import { Plus } from "lucide-react";
import { useState } from "react";
import { useKeysOf } from "@/shared/keys";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";

/** Its field, for the key "N" (board-command.tsx). */
export const QUICK_ADD = "bc-add-title";

/** At the top of the column where new tasks begin: type a title and press Enter, and the task window opens with it written. */
export function QuickAdd({ onAdd }: { onAdd: (title: string) => void }) {
  const { tr } = useFmt();
  const [title, setTitle] = useState("");
  const key = useKeysOf("new-task")[0];
  return (
    <form
      className={cn("bc-add", title && "is-typing")}
      onSubmit={(e) => {
        e.preventDefault();
        onAdd(title.trim());
        setTitle("");
      }}
    >
      <Plus size={16} aria-hidden="true" className="shrink-0" />
      <label className="sr-only" htmlFor={QUICK_ADD}>
        {tr("أضف مهمة: اكتب عنوانها ثم Enter", "Add a task: type its title, then Enter")}
      </label>
      <input
        id={QUICK_ADD}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            setTitle("");
            e.currentTarget.blur();
          }
        }}
        placeholder={tr("أضف مهمة…", "Add a task…")}
        autoComplete="off"
      />
      {(title || key) && (
        <kbd className="bc-kbd" aria-hidden="true">
          {title ? "↵" : key}
        </kbd>
      )}
    </form>
  );
}
