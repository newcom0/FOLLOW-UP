import { useEffect, useRef } from "react";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { chatMatches, isMuted } from "../rules";
import type { ChatKind, Conversation } from "../types";

/** A folder of the list: every chat, the ones with new messages, or one kind of chat. */
export type Folder = ChatKind | "all" | "unread";

/** The chats of a folder that match the search (a chat's name or a member's). */
export const inFolder = (list: Conversation[], folder: Folder, q: string, people: Map<number, User>, me: number) =>
  list.filter((c) => (folder === "all" || (folder === "unread" ? c.unread > 0 : c.kind === folder)) && chatMatches(c, q, people, me));

/**
 * The folders over the list of chats, like Telegram's: the open one has a line under it, and each says how many of its
 * chats have new messages (muted ones don't count). Only the kinds this person has chats of.
 */
export function ChatFolders({ list, value, onChange }: { list: Conversation[]; value: Folder; onChange: (folder: Folder) => void }) {
  const { tr, num } = useFmt();
  const row = useRef<HTMLDivElement>(null);
  // The open folder is brought into view, in the row only.
  useEffect(() => {
    const el = row.current;
    const on = el?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!el || !on) return;
    const [r, o] = [el.getBoundingClientRect(), on.getBoundingClientRect()];
    if (o.left < r.left || o.right > r.right) el.scrollBy({ left: o.left + o.width / 2 - (r.left + r.width / 2), behavior: "smooth" });
  }, [value]);
  const all: { folder: Folder; label: string }[] = [
    { folder: "all", label: tr("الكل", "All") },
    { folder: "unread", label: tr("غير المقروءة", "Unread") },
    { folder: "direct", label: tr("الخاصة", "Private") },
    { folder: "group", label: tr("المجموعات", "Groups") },
    { folder: "team", label: tr("الفرق", "Teams") },
    { folder: "project", label: tr("المشاريع", "Projects") },
    { folder: "broadcast", label: tr("القنوات", "Channels") },
  ];
  const waiting = (folder: Folder) => list.filter((c) => c.unread > 0 && !isMuted(c) && (folder === "all" || c.kind === folder)).length;
  const kinds = all.filter((f) => f.folder !== "all" && f.folder !== "unread" && list.some((c) => c.kind === f.folder));
  if (kinds.length < 2) return null;
  // The open folder stays, also when its last new message has just been read.
  const shown = all.filter((f) => f.folder === "all" || kinds.includes(f) || (f.folder === "unread" && (value === "unread" || list.some((c) => c.unread > 0))));
  return (
    <div
      ref={row}
      role="group"
      aria-label={tr("نوع المحادثة", "Kind of chat")}
      className="cl-folders"
      // The mouse's wheel moves the row to the folders beside it.
      onWheel={(e) => {
        if (!e.deltaX) e.currentTarget.scrollLeft += getComputedStyle(e.currentTarget).direction === "rtl" ? -e.deltaY : e.deltaY;
      }}
    >
      {shown.map((f) => {
        const n = f.folder === "unread" ? 0 : waiting(f.folder);
        return (
          <button key={f.folder} type="button" aria-pressed={value === f.folder} onClick={() => onChange(f.folder)}>
            {f.label}
            {n > 0 && (
              <span className={cn("cl-count", value !== f.folder && "is-quiet")}>
                <span className="sr-only">{tr("، فيها رسائل جديدة: ", ", with new messages: ")}</span>
                {num(n)}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
