import { ExternalLink, FileText } from "lucide-react";
import { useState } from "react";
import { FileLink, ImageViewer, isTextFile, sizeText, TextViewer, type Attachment } from "@/features/attachments";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { stableUrl } from "@/shared/lib/stable-url";
import { useLoad } from "@/shared/lib/use-load";
import { copyOnKey, CopyPictureButton, Avatar, ErrorBox, LoadingBlock, Skeleton, usePaged } from "@/shared/ui";
import { chatApi } from "../api";
import type { ChatKey, Shared } from "../types";
import { readableName } from "@/shared/lib/file-name";

export type SharedKind = keyof Shared;

/**
 * What was shared in a chat, like WhatsApp's and Telegram's "media, files and links": the pictures (a grid that opens
 * in the viewer), the other files (a PDF opens in a window, the rest download), or the links (to open), newest first, from everyone or from one person.
 */
export function ChatShared({ chatKey, kind, from, people }: { chatKey: ChatKey; kind: SharedKind; from?: number; people: Map<number, User> }) {
  const { tr, lang, dateTime, ago } = useFmt();
  const load = useLoad(() => chatApi.shared(chatKey, from), [chatKey, from]);
  const [viewing, setViewing] = useState<number | null>(null);
  // A text file read in its window (TSK-1229).
  const [reading, setReading] = useState<Attachment | null>(null);
  const nameOf = (id: number) => {
    const u = people.get(id);
    return u ? (lang === "en" && u.name_en ? u.name_en : u.name) : "-";
  };
  // In pages (19 December 2026: every list in pages): 24 pictures (a full grid of 3 or 4 across), 20 files or links.
  // Another kind or person starts at page 1.
  const all = load.data?.[kind] ?? [];
  const { items, pager, top } = usePaged<(typeof all)[number]>(all, {
    label: tr("صفحات ما شورك", "Shared items pages"),
    param: null,
    size: kind === "media" ? 24 : 20,
    resetOn: [kind, from ?? null],
  });

  if (load.state.status === "error") return <ErrorBox error={load.state.error} onRetry={load.reload} />;
  if (!load.data)
    return (
      <LoadingBlock className="grid grid-cols-3 gap-1.5">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <Skeleton key={i} className="aspect-square rounded-lg" />
        ))}
      </LoadingBlock>
    );

  const list = load.data[kind];
  if (!list.length) {
    const what = { media: tr("صور", "pictures"), files: tr("ملفات", "files"), links: tr("روابط", "links") }[kind];
    return (
      <p className="rounded-xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">
        {from ? tr(`لا ${what} من ${nameOf(from)} في هذه المحادثة.`, `No ${what} from ${nameOf(from)} in this chat.`) : tr(`لا ${what} في هذه المحادثة بعد.`, `No ${what} in this chat yet.`)}
      </p>
    );
  }

  if (kind === "media") {
    const media = items as Shared["media"];
    return (
      <>
        <ul ref={top} aria-label={tr("الصور", "Pictures")} className="grid scroll-mt-24 grid-cols-3 gap-1.5 sm:grid-cols-4">
          {media.map((x, i) => (
            <li key={x.file.id} className="group/pic relative">
              <button
                type="button"
                onClick={() => setViewing(i)}
                onKeyDown={copyOnKey(stableUrl(x.file.url))}
                aria-label={tr(`اعرض الصورة ${readableName(x.file.name)}، من ${nameOf(x.author_id)}`, `View the picture ${readableName(x.file.name)}, from ${nameOf(x.author_id)}`)}
                className="group relative block aspect-square w-full overflow-hidden rounded-lg border border-line bg-card-2"
              >
                {/* A user's file (a data: link in the demo, a short-lived link later): next/image can't optimise those. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={stableUrl(x.file.url)} alt="" loading="lazy" className="size-full object-cover transition-transform duration-300 group-hover:scale-105" />
                {x.file.mime === "image/gif" && <span className="absolute end-1 bottom-1 rounded bg-black/60 px-1 text-[10px] font-bold text-white">GIF</span>}
              </button>
              <CopyPictureButton url={stableUrl(x.file.url)} name={readableName(x.file.name)} className="absolute end-1 top-1 size-7 opacity-0 transition-opacity group-hover/pic:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100" />
            </li>
          ))}
        </ul>
        <ImageViewer
          images={media.map((x) => ({ id: x.file.id, url: stableUrl(x.file.url), name: x.file.name, size: x.file.size, caption: `${nameOf(x.author_id)} · ${dateTime(x.created_at)}` }))}
          index={viewing}
          onIndex={setViewing}
          onClose={() => setViewing(null)}
        />
        {pager}
      </>
    );
  }

  if (kind === "files") {
    return (
      <>
      <ul ref={top} aria-label={tr("الملفات", "Files")} className="flex scroll-mt-24 flex-col overflow-hidden rounded-xl border border-line">
        {(items as Shared["files"]).map((x) => (
          <li key={x.file.id} className="border-b border-line last:border-b-0">
            {/* The whole row opens the file: a text file in the reading window, a PDF in its own (both with a download
                button), anything else downloads. Ctrl or Shift keep the browser's own way. */}
            <FileLink
              file={x.file}
              url={stableUrl(x.file.url)}
              name={readableName(x.file.name)}
              onClick={(e) => {
                if (!isTextFile(x.file.name, x.file.mime) || e.ctrlKey || e.metaKey || e.shiftKey) return;
                e.preventDefault();
                setReading(x.file);
              }}
              className="flex items-center gap-3 px-3 py-2.5 hover:bg-card-2"
            >
              <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-chip text-muted">
                <FileText size={17} />
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span dir="auto" className="truncate text-sm font-medium">
                  {readableName(x.file.name)}
                </span>
                <span className="truncate text-xs text-muted">
                  {sizeText(x.file.size, lang)} · {nameOf(x.author_id)} · {ago(x.created_at)}
                </span>
              </span>
            </FileLink>
          </li>
        ))}
      </ul>
      {pager}
      {reading && <TextViewer name={readableName(reading.name)} size={reading.size} url={stableUrl(reading.url)} onClose={() => setReading(null)} />}
      </>
    );
  }

  return (
    <>
    <ul ref={top} aria-label={tr("الروابط", "Links")} className="flex scroll-mt-24 flex-col overflow-hidden rounded-xl border border-line">
      {(items as Shared["links"]).map((x, i) => {
        const author = people.get(x.author_id);
        let host = x.href;
        try {
          host = new URL(x.href).hostname.replace(/^www\./, "");
        } catch {
          // Shown as written.
        }
        return (
          <li key={`${x.message_id}-${i}`} className="border-b border-line last:border-b-0">
            <a href={x.href} target="_blank" rel="noopener noreferrer nofollow" className="flex items-center gap-3 px-3 py-2.5 hover:bg-card-2">
              <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-sm font-bold text-accent-ink uppercase">
                {host.charAt(0)}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span dir="ltr" className="truncate text-start text-sm font-medium text-accent-ink">
                  {x.link}
                </span>
                <span className="flex items-center gap-1.5 truncate text-xs text-muted">
                  {author && <Avatar user={author} size="sm" className="size-4 text-[8px]" />}
                  {nameOf(x.author_id)} · {ago(x.created_at)}
                </span>
              </span>
              <ExternalLink size={14} aria-hidden="true" className="shrink-0 text-faint" />
            </a>
          </li>
        );
      })}
    </ul>
    {pager}
    </>
  );
}
