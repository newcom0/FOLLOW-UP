import { ChevronDown, ChevronUp, List, Search, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { useLoad } from "@/shared/lib/use-load";
import { cn } from "@/shared/lib/utils";
import { EmojiText, IconButton } from "@/shared/ui";
import { chatApi } from "../api";
import type { ChatKey } from "../types";
import { messageSummary } from "../voice";

/** Under the chat's name: the pinned message, like Telegram. A press goes to it, and the next press to the one before. */
export function PinnedBar({ chatKey, count, people, onJump, onList }: { chatKey: ChatKey; count: number; people: Map<number, User>; onJump: (id: number) => void; onList: () => void }) {
  const { tr, lang, num } = useFmt();
  const pins = useLoad(() => chatApi.pins(chatKey), [chatKey, count]).data;
  const [at, setAt] = useState(0);
  if (!pins?.length) return null;
  const i = at % pins.length;
  const m = pins[i];
  const who = people.get(m.author_id);
  const name = who ? (lang === "en" && who.name_en ? who.name_en : who.name) : "-";
  return (
    <div className="flex min-h-13 items-stretch gap-1 border-b border-line bg-card pe-2">
      <button
        type="button"
        onClick={() => {
          onJump(m.id);
          setAt(i + 1);
        }}
        className="flex min-w-0 flex-1 items-center gap-2.5 px-4 py-1.5 text-start transition-colors hover:bg-card-2"
      >
        {/* One part of the line for each pinned message (up to five), the one showing lit. */}
        <span aria-hidden="true" className="flex h-8 w-[3px] shrink-0 flex-col-reverse gap-[2px]">
          {pins.slice(0, 5).map((p, j) => (
            <span key={p.id} className={cn("flex-1 rounded-full", j === Math.min(i, 4) ? "bg-accent" : "bg-text/20")} />
          ))}
        </span>
        <span className="flex min-w-0 flex-col leading-5">
          <span className="text-[13px] font-semibold">{pins.length > 1 ? tr(`رسالة مثبّتة ${num(i + 1)} من ${num(pins.length)}`, `Pinned message ${i + 1} of ${pins.length}`) : tr("رسالة مثبّتة", "Pinned message")}</span>
          <span className="flex min-w-0 gap-1 text-[13px] text-muted">
            <bdi className="shrink-0">{name}:</bdi>
            <span dir="auto" className="truncate">
              <EmojiText text={messageSummary(m, tr)} />
            </span>
          </span>
        </span>
      </button>
      <IconButton label={tr("كل الرسائل المثبّتة", "All pinned messages")} onClick={onList} className="self-center bg-transparent">
        <List size={18} aria-hidden="true" />
      </IconButton>
    </div>
  );
}

const TYPING_MS = 300;

/**
 * Searching in one chat (Ctrl+F while writing in it, or the button beside its name): the newest message with the words
 * shows at once; Enter or the arrows go from one to the next.
 */
export function SearchBar({ chatKey, onJump, onClose }: { chatKey: ChatKey; onJump: (id: number) => void; onClose: () => void }) {
  const { tr, num } = useFmt();
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const [at, setAt] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // What was found, with the words it was found for: an answer to older words is not shown for the new ones.
  const load = useLoad(() => (q ? chatApi.search(chatKey, q).then((list) => ({ q, ids: list.map((m) => m.id) })) : Promise.resolve({ q, ids: [] })), [chatKey, q]);
  const found = load.data?.q === q && q ? load.data.ids : undefined;
  const jump = useRef(onJump);
  useEffect(() => {
    jump.current = onJump;
  });
  useEffect(() => () => clearTimeout(timer.current), []);

  // New words: to the newest message that has them.
  const shownFor = useRef("");
  const first = found?.[0];
  useEffect(() => {
    if (!q || first === undefined || shownFor.current === q) return;
    shownFor.current = q;
    jump.current(first);
  }, [q, first]);

  const step = (by: number) => {
    if (!found?.length) return;
    const next = (at + by + found.length) % found.length;
    setAt(next);
    onJump(found[next]);
  };

  return (
    <div role="search" className="flex min-h-13 items-center gap-1 border-b border-line bg-card px-2">
      <label className="relative min-w-0 flex-1">
        <span className="sr-only">{tr("ابحث في هذه المحادثة", "Search in this chat")}</span>
        <Search size={16} aria-hidden="true" className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-muted" />
        <input
          type="search"
          dir="auto"
          // Opened to type in: by the button, or Ctrl+F.
          // eslint-disable-next-line jsx-a11y/no-autofocus
          autoFocus
          value={text}
          onChange={(e) => {
            const v = e.target.value;
            setText(v);
            clearTimeout(timer.current);
            timer.current = setTimeout(() => {
              setQ(v.trim());
              setAt(0);
            }, TYPING_MS);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              step(e.shiftKey ? -1 : 1);
            } else if (e.key === "Escape") {
              e.preventDefault();
              e.stopPropagation();
              onClose();
            }
          }}
          placeholder={tr("ابحث في هذه المحادثة", "Search in this chat")}
          className="h-10 w-full rounded-full bg-chip ps-9 pe-3 text-sm outline-none placeholder:text-muted focus-visible:ring-2 focus-visible:ring-accent [&::-webkit-search-cancel-button]:hidden"
        />
      </label>
      <p role="status" className="min-w-16 shrink-0 px-1 text-center text-[13px] text-muted tabular-nums">
        {found && (found.length ? tr(`${num(at + 1)} من ${num(found.length)}`, `${at + 1} of ${found.length}`) : tr("لا نتائج", "No results"))}
      </p>
      <IconButton label={tr("النتيجة الأقدم", "Older result")} onClick={() => step(1)} disabled={!found?.length} className="bg-transparent disabled:opacity-40">
        <ChevronUp size={19} aria-hidden="true" />
      </IconButton>
      <IconButton label={tr("النتيجة الأحدث", "Newer result")} onClick={() => step(-1)} disabled={!found?.length} className="bg-transparent disabled:opacity-40">
        <ChevronDown size={19} aria-hidden="true" />
      </IconButton>
      <IconButton label={tr("أغلق البحث", "Close the search")} onClick={onClose} className="bg-transparent">
        <X size={19} aria-hidden="true" />
      </IconButton>
    </div>
  );
}
