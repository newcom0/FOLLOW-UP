import { ChevronDown } from "lucide-react";
import { useState } from "react";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { useStatusOf } from "@/shared/lib/presence";
import { cn } from "@/shared/lib/utils";
import { Emoji } from "@/shared/ui";
import { NUDGES } from "../nudge";
import { EmojiPanel } from "./emoji-picker";

/** Choosing what to nudge with: the ready ones, each with its word, then every other emoji. A press sends it. */
export function NudgePanel({ person, onPick }: { person: User; onPick: (emoji: string) => void }) {
  const { tr, lang } = useFmt();
  const status = useStatusOf(person.id);
  const name = lang === "en" && person.name_en ? person.name_en : person.name;
  const [all, setAll] = useState(false);
  return (
    <>
      {/* What will really happen there: nothing shakes for who asked for quiet, or is not here. */}
      <p className="px-3.5 pt-3 text-[13px] leading-5 text-muted">
        {status === "dnd"
          ? tr(`${name}: عدم الإزعاج. يصل التنبيه إلى المحادثة بلا اهتزاز ولا صوت.`, `${name} asked not to be disturbed: the nudge waits in the chat, with no shake and no sound.`)
          : status === "offline"
            ? tr(`${name} خارج المنصة الآن. يبقى التنبيه في المحادثة.`, `${name} is not here now. The nudge waits in the chat.`)
            : tr(`تهتز الشاشة عند ${name} ويظهر ما تختاره.`, `${name}'s screen shakes and shows what you choose.`)}
      </p>
      <ul className="grid grid-cols-4 gap-1 p-2">
        {NUDGES.map((n) => (
          <li key={n.emoji}>
            <button type="button" onClick={() => onPick(n.emoji)} className="nudge-pick">
              <Emoji emoji={n.emoji} className="size-8 align-baseline" />
              <span>{tr(n.ar, n.en)}</span>
            </button>
          </li>
        ))}
      </ul>
      <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="flex min-h-11 w-full items-center justify-between gap-2 border-t border-line px-3.5 text-start text-sm font-medium transition-colors hover:bg-chip">
        {tr("كل الرموز", "All the emoji")}
        <ChevronDown size={16} aria-hidden="true" className={cn("text-muted transition-transform", all && "rotate-180")} />
      </button>
      {all && (
        <div className="border-t border-line">
          <EmojiPanel onPick={onPick} />
        </div>
      )}
    </>
  );
}
