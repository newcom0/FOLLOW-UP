import { CornerDownLeft, Keyboard, MessagesSquare, Search, X } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Caps, openKeys, useCommand, useKeysOf } from "@/shared/keys";
import { useFmt } from "@/shared/lib/i18n";
import { openProfile } from "@/shared/lib/people";
import { cn } from "@/shared/lib/utils";
import { errorText, useToast } from "@/shared/ui";
import { askOf, asksServer, inPieces, KINDS } from "../rules";
import type { Listed, Row } from "../types";
import { useSearch } from "../use-search";
import { KindIcon } from "./kind-icon";

/**
 * Quick search: a button in the top bar, and Ctrl+K (⌘K) or "/" anywhere. Type to jump to a page, a project, a task, a
 * bug, an announcement, a team, a person or a chat (only what you may see): the beginning of a name, or the first letters
 * of its words ("aha": Ali Hameed Abdulhakeem). "tm:ai" looks among the teams only; the row of kinds under the line writes
 * that for you. Arrow keys move, Enter opens, Ctrl+Enter opens its chat, Escape closes.
 * `lists`: what the site has a list of already, asked for when the search opens (app/(signed-in)/lists.ts).
 */
export function QuickSearch({ lists }: { lists?: () => Promise<Listed[]> }) {
  const { tr, num } = useFmt();
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const button = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  const keys = useKeysOf("search")[0];
  // The page under it became another one (a press on a nudge, the browser's back): it is not left over that one.
  const path = usePathname();
  const [openedOn, setOpenedOn] = useState(path);
  if (openedOn !== path) {
    setOpenedOn(path);
    setOpen(false);
  }

  const close = useCallback(() => {
    setOpen(false);
    setQ("");
    button.current?.focus();
  }, []);
  useCommand("search", () => setOpen((o) => !o));

  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);

  const { asked, rows, more, loading } = useSearch(q, lists, open);
  const { kind, text } = asked;
  const pick = Math.min(active, Math.max(0, rows.length - 1));

  const go = (row: Row | undefined) => {
    if (!row) return;
    close();
    // A person opens as a window over this page, like their name anywhere.
    if (row.person) openProfile(row.person);
    else router.push(row.href);
  };
  const talk = async (row: Row | undefined) => {
    if (!row?.chat) return;
    close();
    try {
      router.push(`/chat/${typeof row.chat === "string" ? row.chat : await row.chat()}`);
    } catch (e) {
      toast(errorText(e, tr), "danger");
    }
  };
  const ask = (next: Row["kind"] | null) => {
    setQ(askOf(next, q));
    setActive(0);
    input.current?.focus();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => (rows.length ? (Math.min(i, rows.length - 1) + 1) % rows.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => (rows.length ? (Math.min(i, rows.length - 1) - 1 + rows.length) % rows.length : 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) void talk(rows[pick]);
      else go(rows[pick]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      close();
    }
  };

  /** Nothing yet, and only because the server is asked from the second letter. */
  const tooShort = rows.length === 0 && text.length < 2 && asksServer({ kind, text: "--" });
  const says = loading
    ? tr("جارٍ البحث…", "Searching…")
    : tooShort
      ? tr("اكتب حرفين على الأقل.", "Type at least two letters.")
      : rows.length === 0
        ? tr("لا نتائج. جرّب كلمة أخرى، أو أول حرف من كل كلمة، أو رمزاً مثل TSK-118.", "No results. Try another word, the first letter of each word, or a code like TSK-118.")
        : more > 0
          ? tr(`وغيرها ${num(more)}. اكتب أكثر لتقلّ النتائج.`, `And ${num(more)} more. Type more to narrow them down.`)
          : null;

  return (
    <>
      <button
        ref={button}
        type="button"
        onClick={() => setOpen(true)}
        // Its name is the words it shows ("Search Ctrl K"), so a person who speaks to the screen can say them.
        aria-keyshortcuts={keys?.replace("Ctrl", "Control").replace(" ", "+")}
        aria-haspopup="dialog"
        className="flex h-10 items-center gap-2 rounded-full px-2.5 text-sm text-muted transition-colors hover:text-text md:w-[clamp(11rem,28vw,24rem)] md:rounded-xl md:border md:border-line md:bg-card md:px-3 md:hover:border-line-strong"
      >
        <Search size={17} aria-hidden="true" />
        <span className="sr-only md:not-sr-only md:inline">{tr("بحث", "Search")}</span>
        {keys && (
          <kbd dir="ltr" className="ms-auto hidden rounded border border-line px-1 font-sans text-[11px] text-faint md:inline">
            {keys.replaceAll("+", " ")}
          </kbd>
        )}
      </button>

      {open && (
        // A press on the dimmed backdrop closes it, like Escape (the keyboard way).
        // eslint-disable-next-line jsx-a11y/no-static-element-interactions
        <div className="veil fixed inset-0 z-50 flex items-start justify-center bg-black/35 px-3 pt-[12vh] backdrop-blur-[2px]" onMouseDown={(e) => e.target === e.currentTarget && close()}>
          <div role="dialog" aria-modal="true" aria-label={tr("بحث سريع", "Quick search")} className="flex max-h-[70vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-line bg-card shadow-lg">
            <div className="flex items-center gap-2 border-b border-line px-3">
              <Search size={18} aria-hidden="true" className="shrink-0 text-muted" />
              <input
                ref={input}
                role="combobox"
                aria-expanded={rows.length > 0}
                aria-controls={listId}
                aria-activedescendant={rows[pick] ? `${listId}-${rows[pick].key}` : undefined}
                aria-autocomplete="list"
                aria-label={tr("ابحث عن صفحة أو مشروع أو مهمة أو شخص", "Search for a page, project, task or person")}
                placeholder={tr("ابحث عن صفحة، مشروع، مهمة، فريق، شخص…", "Search pages, projects, tasks, teams, people…")}
                dir="auto"
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setActive(0);
                }}
                onKeyDown={onKeyDown}
                className="h-13 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-faint"
              />
              <button type="button" onClick={close} aria-label={tr("إغلاق", "Close")} className="rounded-lg p-1.5 text-muted hover:bg-chip hover:text-text">
                <X size={17} aria-hidden="true" />
              </button>
            </div>

            {/* Only one kind: what is pressed here is what "tm:" writes, and it says so. */}
            <div role="group" aria-label={tr("نوع النتائج", "Kind of results")} className="qs-kinds">
              <button type="button" aria-pressed={!kind} onClick={() => ask(null)}>
                {tr("الكل", "All")}
              </button>
              {KINDS.map((k) => (
                <button key={k.key} type="button" aria-pressed={kind === k.key} onClick={() => ask(kind === k.key ? null : k.key)}>
                  {tr(k.ar, k.en)}
                  <code dir="ltr">{k.short}:</code>
                </button>
              ))}
            </div>

            <ul id={listId} role="listbox" aria-label={tr("النتائج", "Results")} className="flex-1 overflow-y-auto p-2">
              {rows.map((r, i) => {
                const first = i === 0 || rows[i - 1].kind !== r.kind;
                const group = KINDS.find((k) => k.key === r.kind)!;
                return (
                  <li key={r.key} role="presentation" className="relative">
                    {first && <div className="px-2 pt-2 pb-1 text-[11px] font-semibold tracking-wide text-faint">{tr(group.ar, group.en)}</div>}
                    {/* The combobox pattern: focus stays in the field, the active option is announced through
                        aria-activedescendant and chosen with Enter, so the options themselves are not tab stops. */}
                    {/* eslint-disable-next-line jsx-a11y/interactive-supports-focus, jsx-a11y/click-events-have-key-events */}
                    <div
                      id={`${listId}-${r.key}`}
                      role="option"
                      aria-selected={i === pick}
                      onMouseMove={() => setActive(i)}
                      onClick={() => go(r)}
                      className={cn("flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 text-sm", i === pick ? "bg-accent-soft text-accent-ink" : "text-text", r.chat && r.kind !== "chat" && "pe-12")}
                    >
                      <KindIcon kind={r.kind} size={16} className="shrink-0 opacity-70" />
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span dir="auto" className="truncate font-medium">
                          {inPieces(r.title, r.marks).map((p, n) => (p.on ? <mark key={n} className="qs-mark">{p.text}</mark> : p.text))}
                        </span>
                        {r.context && (
                          <span dir="auto" className="truncate text-xs text-muted">
                            {r.context}
                          </span>
                        )}
                      </span>
                      {r.code && (
                        <span dir="ltr" className="shrink-0 font-mono text-[11px] text-faint">
                          {r.code}
                        </span>
                      )}
                      {i === pick && <CornerDownLeft size={14} aria-hidden="true" className="shrink-0 opacity-60" />}
                    </div>
                    {/* Straight to its chat, without its page: beside the row's own press, not inside it. */}
                    {r.chat && r.kind !== "chat" && (
                      <button type="button" tabIndex={-1} className="qs-talk" onClick={() => void talk(r)} aria-label={tr(`محادثة ${r.title}`, `${r.title} chat`)} title={tr("افتح المحادثة", "Open the chat")}>
                        <MessagesSquare size={16} aria-hidden="true" />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>

            <div className="flex items-center gap-3 border-t border-line px-4 py-1.5 text-xs text-faint">
              <p role="status" className="min-w-0 flex-1 py-1">
                {says ?? <span className="qs-hint">{tr("↑ ↓ للتنقل · Enter للفتح · Ctrl Enter لمحادثته · Esc للإغلاق", "↑ ↓ to move · Enter to open · Ctrl Enter for its chat · Esc to close")}</span>}
              </p>
              {/* The CEO, 30 December 2026 (TSK-1557): "make an icon to show the shortcuts for users". */}
              <button
                type="button"
                onClick={() => {
                  close();
                  openKeys();
                }}
                aria-label={tr("اختصارات لوحة المفاتيح", "Keyboard shortcuts")}
                title={tr("اختصارات لوحة المفاتيح", "Keyboard shortcuts")}
                className="qs-keys"
              >
                <Keyboard size={17} aria-hidden="true" />
                <Caps combo="?" />
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
