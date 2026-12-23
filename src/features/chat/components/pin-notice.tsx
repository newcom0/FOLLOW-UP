import { Pin } from "lucide-react";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import type { Message } from "../types";

/**
 * The line a chat shows when someone pins a message, like Discord's: who did it, a way to the message, and a way to
 * the whole list. It is not a message: nobody answers it, reacts to it or deletes it.
 */
export function PinNotice({ m, people, onJump, onShowPins }: { m: Message; people: Map<number, User>; onJump: (id: number) => void; onShowPins?: () => void }) {
  const { tr, lang, dateTime } = useFmt();
  const who = people.get(m.author_id);
  const name = who ? (lang === "en" && who.name_en ? who.name_en : who.name) : "-";
  const link = "font-medium text-text hover:underline";
  return (
    <li id={`msg-${m.id}`} className="mt-3 flex items-start gap-3 px-3 py-1 text-sm text-muted md:px-4">
      <span aria-hidden="true" className="flex w-8 shrink-0 justify-center pt-0.5 md:w-10">
        <Pin size={15} />
      </span>
      <p className="min-w-0 leading-6">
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
        <time dateTime={m.created_at} className="text-xs text-faint">
          {dateTime(m.created_at)}
        </time>
      </p>
    </li>
  );
}
