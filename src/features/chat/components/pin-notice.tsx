import { Pin } from "lucide-react";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import type { Message } from "../types";

/**
 * The line a chat shows when someone pins a message, like Discord's: who did it, a way to the message, and a way to
 * the whole list. It is not a message: nobody answers it, reacts to it or deletes it. In the middle of the chat, like
 * the time after a pause.
 */
export function PinNotice({ m, people, onJump, onShowPins }: { m: Message; people: Map<number, User>; onJump: (id: number) => void; onShowPins?: () => void }) {
  const { tr, lang, dateTime } = useFmt();
  const who = people.get(m.author_id);
  const name = who ? (lang === "en" && who.name_en ? who.name_en : who.name) : "-";
  const link = "font-medium text-text hover:underline";
  return (
    <li id={`msg-${m.id}`} className="mt-3 flex justify-center px-3 py-1 text-xs text-muted md:px-5">
      <p className="min-w-0 max-w-[36rem] text-center leading-6">
        <Pin size={12} aria-hidden="true" className="me-1 inline-block align-[-0.1em]" />
        <bdi className="font-medium text-text">{name}</bdi>{" "}
        {tr("ثبّت ", "pinned ")}
        <button type="button" onClick={() => onJump(m.notice!.message_id)} className={link}>
          {tr("رسالة", "a message")}
        </button>
        {tr(" في هذه المحادثة.", " to this chat.")}{" "}
        {onShowPins && (
          <button type="button" onClick={onShowPins} className={link}>
            {tr("اعرض كل الرسائل المثبّتة", "See all pinned messages")}
          </button>
        )}{" "}
        <time dateTime={m.created_at} className="text-[11px] tabular-nums">
          {dateTime(m.created_at)}
        </time>
      </p>
    </li>
  );
}
