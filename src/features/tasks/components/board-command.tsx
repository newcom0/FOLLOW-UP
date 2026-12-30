import { CalendarClock, Rows3, Rows4, Search, UserRound, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useFmt } from "@/shared/lib/i18n";
import { SlideMark } from "@/shared/ui/animate";
import { QUICK_ADD } from "./quick-add";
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

const DETAILS_KEY = "board-details";

/** Do the board's cards also say who moved them, and when they were made and moved? Kept on this device; off until it is asked for. */
export function useDetails() {
  const [details, setShown] = useState(false);
  useEffect(() => {
    // Read once after the first paint, as above.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (window.localStorage.getItem(DETAILS_KEY) === "1") setShown(true);
  }, []);
  const setDetails = (on: boolean) => {
    setShown(on);
    window.localStorage.setItem(DETAILS_KEY, on ? "1" : "0");
  };
  return [details, setDetails] as const;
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
 * One row that narrows the tasks: find one as you type, a person, only mine, a track or a phase (`children`), how the
 * list is grouped, how close its rows are, and on the board whether the cards say all their times. Keys: "F" goes to the
 * search ("/" is the whole site's search), "N" writes a new task, Escape empties the search.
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
  details,
  onDetails,
  onNew,
  shown,
  total,
  children,
}: {
  q: string;
  onQ: (q: string) => void;
  mine: boolean;
  onMine: (on: boolean) => void;
  /** Only on the list view. */
  group?: ListGroup;
  onGroup?: (g: ListGroup) => void;
  /** Not on the board. */
  density?: Density;
  onDensity: (d: Density) => void;
  /** Only on the board. */
  details?: boolean;
  onDetails: (on: boolean) => void;
  /** Opens the new-task window. Absent for someone who may not add tasks. */
  onNew?: () => void;
  shown: number;
  total: number;
  /** The people, tracks and phases to choose from. */
  children?: React.ReactNode;
}) {
  const { tr, num } = useFmt();
  const search = useRef<HTMLInputElement>(null);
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

  // The newest one, for a listener that is added once.
  const newTask = useRef(onNew);
  useEffect(() => {
    newTask.current = onNew;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e)) return;
      if (e.key === "f" || e.key === "F") {
        e.preventDefault();
        search.current?.focus();
      } else if ((e.key === "n" || e.key === "N") && newTask.current) {
        e.preventDefault();
        // The board has a field for it at the top of its first column.
        const field = document.getElementById(QUICK_ADD);
        if (field) field.focus();
        else newTask.current();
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
        {children}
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
            <SlideMark at={group} />
          </div>
        )}

        {details !== undefined && (
          <button type="button" aria-pressed={details} onClick={() => onDetails(!details)} title={tr("من نقل كل مهمة، ومتى أُنشئت ونُقلت", "Who moved each task, and when it was made and moved")} className="bc-chip">
            <CalendarClock size={14} aria-hidden="true" />
            {tr("التواريخ", "Dates")}
          </button>
        )}

        {density && <div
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
        </div>}
      </div>
    </div>
  );
}
