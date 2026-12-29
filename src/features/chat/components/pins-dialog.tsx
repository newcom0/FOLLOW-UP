import { FileText, Mic, PinOff } from "lucide-react";
import { useState } from "react";
import { isImage } from "@/features/attachments";
import type { User } from "@/shared/api/types";
import { readableName } from "@/shared/lib/file-name";
import { useFmt } from "@/shared/lib/i18n";
import { stableUrl } from "@/shared/lib/stable-url";
import { useLoad } from "@/shared/lib/use-load";
import { Avatar, CopyPictureButton, Dialog, Empty, ErrorBox, errorText, IconButton, LinkedText, LoadingBlock, Skeleton, usePaged } from "@/shared/ui";
import { chatApi } from "../api";
import { withoutMark } from "../nudge";
import type { ChatKey, Message } from "../types";
import { RichEmojiText } from "./custom-emoji";

/** Pictures shown on one pinned message; the others are in the message itself. */
const PICTURES = 4;

/**
 * The pinned messages of a chat, the last pinned first (like Discord's pin button). Pressing one closes the window and
 * shows it in its place in the chat; whoever may pin here also has a button to unpin it. In pages of 10.
 */
export function PinsDialog({
  chatKey,
  people,
  canPin,
  onClose,
  onJump,
  onUnpinned,
}: {
  chatKey: ChatKey;
  people: Map<number, User>;
  canPin: boolean;
  onClose: () => void;
  onJump: (id: number) => void;
  /** The message as the server has it now, so the chat behind the window drops its mark too. */
  onUnpinned: (m: Message) => void;
}) {
  const { tr, lang, dateTime, ago } = useFmt();
  const load = useLoad(() => chatApi.pins(chatKey), [chatKey]);
  const [gone, setGone] = useState<number[]>([]);
  const [busy, setBusy] = useState<number>();
  const [problem, setProblem] = useState<string>();
  const list = load.data?.filter((m) => !gone.includes(m.id));
  // Inside a window, so the page isn't in the address.
  const { items, page, pager, top } = usePaged(list ?? [], { label: tr("صفحات الرسائل المثبّتة", "Pinned message pages"), param: null, size: 10 });
  const nameOf = (id: number) => {
    const u = people.get(id);
    return u ? (lang === "en" && u.name_en ? u.name_en : u.name) : "-";
  };
  const unpin = async (m: Message) => {
    setBusy(m.id);
    setProblem(undefined);
    try {
      onUnpinned(await chatApi.unpin(m.id));
      setGone((ids) => [...ids, m.id]);
    } catch (e) {
      setProblem(errorText(e, tr));
    } finally {
      setBusy(undefined);
    }
  };

  return (
    <Dialog open onClose={onClose} title={tr("الرسائل المثبّتة", "Pinned messages")}>
      <div className="flex min-h-40 flex-col gap-3">
        {load.state.status === "error" && <ErrorBox error={load.state.error} onRetry={load.reload} />}
        {!list && load.state.status !== "error" && (
          <LoadingBlock className="flex flex-col gap-2">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-20 rounded-xl" />
            ))}
          </LoadingBlock>
        )}
        {problem && (
          <p role="alert" className="text-sm text-danger">
            {problem}
          </p>
        )}
        {list?.length === 0 && (
          <Empty
            title={tr("لا رسائل مثبّتة", "No pinned messages")}
            body={canPin ? tr("ثبّت رسالة مهمة من خيارات الرسالة (⋯) لتجدها هنا.", "Pin an important message from its options (⋯) to find it here.") : tr("الرسائل المهمة التي تُثبَّت تظهر هنا.", "Important messages that get pinned show here.")}
          />
        )}
        {items.length > 0 && (
          // Keyed by the page: a new page starts at the top of the scrolling box.
          <ul key={page} ref={top} aria-label={tr("الرسائل المثبّتة", "Pinned messages")} className="flex max-h-[55vh] flex-col gap-2 overflow-y-auto">
            {items.map((m) => {
              const author = people.get(m.author_id);
              const pictures = m.files.filter((f) => !f.voice && isImage(f.mime));
              const files = m.files.filter((f) => f.voice || !isImage(f.mime));
              return (
                <li key={m.id} className="group relative flex gap-3 rounded-xl border border-line bg-card-2 p-3 transition-colors hover:border-accent">
                  {author && <Avatar user={author} size="md" />}
                  <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <p className={canPin ? "flex flex-wrap items-baseline gap-x-2 pe-9 text-sm" : "flex flex-wrap items-baseline gap-x-2 text-sm"}>
                      <b className="font-semibold">{nameOf(m.author_id)}</b>
                      <time dateTime={m.created_at} className="text-xs text-faint">
                        {dateTime(m.created_at)}
                      </time>
                    </p>
                    {m.body && (
                      <p dir="auto" className="line-clamp-5 text-sm leading-relaxed break-words whitespace-pre-wrap">
                        {/* Above the card's own button, which shows the message in the chat. */}
                        <LinkedText text={withoutMark(m.body)} linkClassName="relative z-10" rest={(t) => <RichEmojiText text={t} />} />
                      </p>
                    )}
                    {pictures.length > 0 && (
                      <ul aria-label={tr("صور", "Pictures")} className="flex flex-wrap gap-1.5">
                        {pictures.slice(0, PICTURES).map((f) => (
                          <li key={f.id} className="group/pic relative">
                            {/* A user's file (a data: link in the demo, a short-lived link later): next/image can't optimise those. */}
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={stableUrl(f.url)} alt={readableName(f.name)} loading="lazy" className="size-20 rounded-lg border border-line object-cover" />
                            <CopyPictureButton url={stableUrl(f.url)} name={readableName(f.name)} className="absolute end-1 top-1 z-10 size-7 opacity-0 transition-opacity group-hover/pic:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100" />
                          </li>
                        ))}
                        {pictures.length > PICTURES && <li className="self-center text-xs text-muted">{`+${pictures.length - PICTURES}`}</li>}
                      </ul>
                    )}
                    {files.map((f) => (
                      <span key={f.id} className="flex items-center gap-1.5 text-xs text-muted">
                        {f.voice ? <Mic size={14} aria-hidden="true" /> : <FileText size={14} aria-hidden="true" />}
                        <bdi className="truncate">{f.voice ? tr("رسالة صوتية", "Voice message") : readableName(f.name)}</bdi>
                      </span>
                    ))}
                    {m.pinned && (
                      <span className="text-xs text-faint">{tr("ثبّتها ", "Pinned by ")}<bdi>{nameOf(m.pinned.by)}</bdi>{" · "}<bdi>{ago(m.pinned.at)}</bdi></span>
                    )}
                  </div>
                  {/* The whole card shows the message in the chat; the buttons on it stay above this one. */}
                  <button
                    type="button"
                    onClick={() => onJump(m.id)}
                    aria-label={tr(`اعرض رسالة ${nameOf(m.author_id)} في المحادثة`, `Show ${nameOf(m.author_id)}'s message in the chat`)}
                    className="absolute inset-0 rounded-xl"
                  />
                  {canPin && (
                    <IconButton
                      label={tr(`ألغِ تثبيت رسالة ${nameOf(m.author_id)}`, `Unpin ${nameOf(m.author_id)}'s message`)}
                      disabled={busy !== undefined}
                      onClick={() => unpin(m)}
                      className="absolute end-1.5 top-1.5 z-10 bg-transparent"
                    >
                      <PinOff size={16} aria-hidden="true" />
                    </IconButton>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {pager}
      </div>
    </Dialog>
  );
}
