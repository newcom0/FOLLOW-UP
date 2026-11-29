import { Monitor, Search } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { ApiError } from "@/shared/api";
import { useFmt } from "@/shared/lib/i18n";
import { useLoad } from "@/shared/lib/use-load";
import { cn } from "@/shared/lib/utils";
import { errorText, IconButton, LoadingBlock, Skeleton } from "@/shared/ui";
import { chatApi } from "../api";
import type { GifItem } from "../types";

/** The search waits this long after the last key press, so it doesn't ask the server for every letter. */
const TYPING_MS = 350;
const DEMO = process.env.NEXT_PUBLIC_USE_MOCK === "true";

/**
 * The GIF button of the message box. It opens a panel above the box: the popular GIFs, a search (Arabic or English),
 * "more", and "from your device" for a GIF file. A press on a GIF sends it at once, like other chat apps. The results
 * come from GIPHY through our server (its terms ask for "Powered by GIPHY" next to them).
 */
export function GifPicker({ onPick, onDevice, busy }: { onPick: (gif: GifItem) => void; onDevice: () => void; busy: boolean }) {
  const { tr } = useFmt();
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLDivElement>(null);
  const id = useId();

  // A press outside the panel (and its button) closes it, and so does Escape (the focus goes back to the button).
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!panel.current?.contains(t) && !button.current?.contains(t)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      setOpen(false);
      button.current?.querySelector("button")?.focus();
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  return (
    <div ref={button} className="shrink-0">
      <IconButton label={tr("أضف صورة GIF متحركة", "Add an animated GIF")} aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)} className={cn("size-10 bg-transparent", open && "bg-chip text-accent")}>
        <span aria-hidden="true" className="rounded-[5px] border-[1.5px] border-current px-1 text-[10px] leading-[14px] font-bold tracking-wide">
          GIF
        </span>
      </IconButton>
      {open && (
        <div ref={panel} id={id} role="dialog" aria-label={tr("صور GIF", "GIFs")} className="absolute start-0 bottom-full z-20 mb-2 flex w-[min(24rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-line bg-card shadow-xl">
          <GifResults
            busy={busy}
            onPick={(g) => {
              setOpen(false);
              onPick(g);
            }}
            onDevice={() => {
              setOpen(false);
              onDevice();
            }}
          />
        </div>
      )}
    </div>
  );
}

function GifResults({ onPick, onDevice, busy }: { onPick: (gif: GifItem) => void; onDevice: () => void; busy: boolean }) {
  const { tr } = useFmt();
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const load = useLoad(() => chatApi.gifs(q), [q]);
  // Pages after the first ("more"), for this search only.
  const [more, setMore] = useState<{ q: string; items: GifItem[]; next?: string }>({ q: "", items: [] });
  const [loadingMore, setLoadingMore] = useState(false);
  const extra = more.q === q ? more : { q, items: [], next: undefined };
  const items = [...(load.data?.items ?? []), ...extra.items];
  const next = extra.items.length ? extra.next : load.data?.next;
  useEffect(() => () => clearTimeout(timer.current), []);

  const loadMore = async () => {
    if (!next || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await chatApi.gifs(q, next);
      setMore({ q, items: [...extra.items, ...page.items], next: page.next });
    } catch {
      // The button stays; trying again is enough.
    } finally {
      setLoadingMore(false);
    }
  };

  const err = load.state.status === "error" ? load.state.error : null;
  const unavailable = err instanceof ApiError && (err.status === 503 || err.code === "GIFS_UNAVAILABLE");

  return (
    <>
      <div className="border-b border-line p-2">
        <label className="relative block">
          <span className="sr-only">{tr("ابحث عن صورة GIF", "Search for a GIF")}</span>
          <Search size={15} aria-hidden="true" className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-faint" />
          <input
            type="search"
            dir="auto"
            // The panel opens for typing: a person presses GIF to look for one.
            // eslint-disable-next-line jsx-a11y/no-autofocus
            autoFocus
            value={text}
            onChange={(e) => {
              const v = e.target.value;
              setText(v);
              clearTimeout(timer.current);
              timer.current = setTimeout(() => setQ(v.trim()), TYPING_MS);
            }}
            placeholder={tr("ابحث: تصفيق، شكراً، ممتاز…", "Search: applause, thanks, great…")}
            className="h-9 w-full rounded-lg border border-line bg-card-2 ps-9 pe-3 text-sm outline-none placeholder:text-faint focus:border-accent focus:bg-card focus:ring-2 focus:ring-accent-soft"
          />
        </label>
      </div>
      <div className="max-h-72 min-h-40 overflow-y-auto p-2">
        <p className="px-1 pb-1.5 text-xs font-medium text-muted">{q ? tr(`نتائج «${q}»`, `Results for "${q}"`) : tr("الأكثر استخداماً", "Popular")}</p>
        {err ? (
          <p role="alert" className="px-2 py-6 text-center text-sm text-muted">
            {unavailable ? tr("صور GIF غير متاحة الآن. يمكنك إرسال صورة GIF من جهازك.", "GIFs aren't available right now. You can send a GIF from your device.") : errorText(err, tr)}
          </p>
        ) : !load.data ? (
          <LoadingBlock className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <Skeleton key={i} className="h-24 rounded-lg" />
            ))}
          </LoadingBlock>
        ) : items.length === 0 ? (
          <p className="px-2 py-6 text-center text-sm text-muted">{tr("لا صور GIF بهذا الاسم. جرّب كلمة أخرى.", "No GIFs for that. Try another word.")}</p>
        ) : (
          <>
            <ul aria-label={tr("صور GIF", "GIFs")} className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {items.map((g) => (
                <li key={g.id}>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onPick(g)}
                    aria-label={tr(`أرسل «${g.title || "صورة GIF"}»`, `Send "${g.title || "GIF"}"`)}
                    title={g.title}
                    className="block w-full overflow-hidden rounded-lg bg-chip ring-accent transition-shadow hover:ring-2 focus-visible:ring-2 disabled:opacity-50"
                    style={{ aspectRatio: `${g.width || 4} / ${g.height || 3}` }}
                  >
                    {/* GIPHY's own small preview (or the demo's picture): next/image can't optimise those. */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={g.preview_url} alt="" loading="lazy" className="size-full object-cover" />
                  </button>
                </li>
              ))}
            </ul>
            {next && (
              <div className="flex justify-center pt-2">
                <button type="button" onClick={() => void loadMore()} disabled={loadingMore} className="rounded-full border border-line px-3 py-1 text-xs text-muted hover:text-text disabled:opacity-60">
                  {loadingMore ? tr("جارٍ التحميل…", "Loading…") : tr("المزيد", "More")}
                </button>
              </div>
            )}
          </>
        )}
      </div>
      <div className="flex items-center justify-between gap-2 border-t border-line bg-card-2 px-3 py-2">
        <button type="button" onClick={onDevice} className="flex items-center gap-1.5 rounded-md px-1.5 py-1 text-xs font-medium text-muted hover:bg-chip hover:text-text">
          <Monitor size={14} aria-hidden="true" />
          {tr("من جهازك", "From your device")}
        </button>
        {/* GIPHY's terms: its results show "Powered by GIPHY". The demo's own pictures don't come from it. */}
        {!DEMO && <span className="text-[11px] font-semibold tracking-wide text-faint">Powered by GIPHY</span>}
      </div>
    </>
  );
}
