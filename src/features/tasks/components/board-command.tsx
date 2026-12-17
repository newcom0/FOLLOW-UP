import { Plus, Rows3, Rows4, Search, UserRound, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import type { ListGroup } from "./task-list";

export type Density = "comfortable" | "compact";
const DENSITY_KEY = "board-density";

/** The board's density, kept on this device (a choice of how to look, not of what to see). */
export function useDensity() {
  const [density, setDensityState] = useState<Density>("comfortable");
  useEffect(() => {
    const saved = window.localStorage.getItem(DENSITY_KEY);
    // Read once after the first paint, so the server's page and the first client one are the same.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (saved === "compact") setDensityState("compact");
  }, []);
  const setDensity = (d: Density) => {
    setDensityState(d);
    window.localStorage.setItem(DENSITY_KEY, d);
  };
  return [density, setDensity] as const;
}

/** A key typed while writing in a field, or with a modifier, or while a window is open, is not a shortcut. */
function isTyping(e: KeyboardEvent) {
  const t = e.target as HTMLElement | null;
  if (e.metaKey || e.ctrlKey || e.altKey) return true;
  if (document.querySelector("dialog[open]")) return true;
  return (
    !!t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))
  );
}

/**
 * The board's command line (the Stratify reference's search bar, in our night): find a task as you type, only mine,
 * how the list is grouped, compact or comfortable, and a quick add — type a title and press Enter, the task window
 * opens with it written. Keys: "F" goes to the search ("/" is the whole site's search), "n" to the quick add, Escape empties the search.
 */
export function BoardCommand({
  q,
  onQ,
  mine,
  onMine,
  group,
  onGroup,
  density,
  onDensity,
  onAdd,
  shown,
  total,
}: {
  q: string;
  onQ: (q: string) => void;
  mine: boolean;
  onMine: (on: boolean) => void;
  /** Only on the list view. */
  group?: ListGroup;
  onGroup?: (g: ListGroup) => void;
  density: Density;
  onDensity: (d: Density) => void;
  /** Absent for someone who may not add tasks. */
  onAdd?: (title: string) => void;
  shown: number;
  total: number;
}) {
  const { tr, num } = useFmt();
  const search = useRef<HTMLInputElement>(null);
  const add = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState("");
  // The search is typed here and written to the address a moment later, so typing stays smooth.
  const [text, setText] = useState(q);
  const [lastQ, setLastQ] = useState(q);
  if (q !== lastQ) {
    setLastQ(q);
    setText(q);
  }
  useEffect(() => {
    if (text === q) return;
    const id = window.setTimeout(() => onQ(text.trim() ? text : ""), 220);
    return () => window.clearTimeout(id);
  }, [text, q, onQ]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e)) return;
      if (e.key === "f" || e.key === "F") {
        e.preventDefault();
        search.current?.focus();
      } else if ((e.key === "n" || e.key === "N") && add.current) {
        e.preventDefault();
        add.current.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const groups: { key: ListGroup; ar: string; en: string }[] = [
    { key: "status", ar: "الحالة", en: "Status" },
    { key: "person", ar: "الشخص", en: "Person" },
    { key: "phase", ar: "المرحلة", en: "Phase" },
  ];

  return (
    <div
      className="bc-bar"
      role="search"
      aria-label={tr("البحث في مهام المشروع", "Search the project's tasks")}
    >
      <label className="bc-search">
        <Search size={16} aria-hidden="true" className="shrink-0 text-muted" />
        <span className="sr-only">
          {tr(
            "ابحث عن مهمة بعنوانها أو رمزها",
            "Find a task by its title or code",
          )}
        </span>
        <input
          ref={search}
          type="search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape" && text) {
              e.preventDefault();
              setText("");
              onQ("");
            }
          }}
          placeholder={tr(
            "ابحث عن مهمة بعنوانها أو رمزها…",
            "Find a task by title or code…",
          )}
        />
        {text ? (
          <button
            type="button"
            onClick={() => {
              setText("");
              onQ("");
              search.current?.focus();
            }}
            className="bc-clear"
            aria-label={tr("امسح البحث", "Clear the search")}
          >
            <X size={14} aria-hidden="true" />
          </button>
        ) : (
          <kbd className="bc-kbd" aria-hidden="true">
            F
          </kbd>
        )}
      </label>

      {(q || mine) && (
        <span role="status" className="bc-found num">
          {tr(`${num(shown)} من ${num(total)}`, `${shown} of ${total}`)}
        </span>
      )}

      <div className="bc-tools">
        <button
          type="button"
          aria-pressed={mine}
          onClick={() => onMine(!mine)}
          className="bc-chip"
        >
          <UserRound size={14} aria-hidden="true" />
          {tr("مهامي فقط", "Only mine")}
        </button>

        {group && onGroup && (
          <div
            role="group"
            aria-label={tr("جمّع حسب", "Group by")}
            className="bc-seg"
          >
            <span className="bc-seg-label" aria-hidden="true">
              {tr("جمّع حسب", "Group by")}
            </span>
            {groups.map((g) => (
              <button
                key={g.key}
                type="button"
                aria-pressed={group === g.key}
                onClick={() => onGroup(g.key)}
              >
                {tr(g.ar, g.en)}
              </button>
            ))}
          </div>
        )}

        <div
          role="group"
          aria-label={tr("كثافة العرض", "Density")}
          className="bc-seg"
        >
          <button
            type="button"
            aria-pressed={density === "comfortable"}
            onClick={() => onDensity("comfortable")}
            title={tr("مريح", "Comfortable")}
          >
            <Rows3 size={15} aria-hidden="true" />
            <span className="sr-only">{tr("مريح", "Comfortable")}</span>
          </button>
          <button
            type="button"
            aria-pressed={density === "compact"}
            onClick={() => onDensity("compact")}
            title={tr("مضغوط", "Compact")}
          >
            <Rows4 size={15} aria-hidden="true" />
            <span className="sr-only">{tr("مضغوط", "Compact")}</span>
          </button>
        </div>
      </div>

      {onAdd && (
        <form
          className={cn("bc-add", title && "is-typing")}
          onSubmit={(e) => {
            e.preventDefault();
            onAdd(title.trim());
            setTitle("");
          }}
        >
          <Plus size={16} aria-hidden="true" className="shrink-0" />
          <label className="sr-only" htmlFor="bc-add-title">
            {tr(
              "أضف مهمة: اكتب عنوانها ثم Enter",
              "Add a task: type its title, then Enter",
            )}
          </label>
          <input
            id="bc-add-title"
            ref={add}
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
          <kbd className="bc-kbd" aria-hidden="true">
            {title ? "↵" : "N"}
          </kbd>
        </form>
      )}
    </div>
  );
}
