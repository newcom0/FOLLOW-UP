import { Fragment } from "react";
import { CodeLink } from "@/features/search";
import type { User } from "@/shared/api/types";
import { splitCodes } from "@/shared/lib/codes";
import { Mention } from "@/shared/ui";
import { withoutMark } from "../nudge";
import { splitLinks, splitMentions } from "../rules";
import type { Message } from "../types";
import { RichEmojiText } from "./custom-emoji";

/**
 * What a message says, with what can be opened in it: @names, web addresses (in a new tab, the chat stays where it was),
 * "TSK-104", "BUG-3" and "PRJ-1" (what they name), and the emoji drawn as pictures.
 */
export function MessageText({ m, people }: { m: Pick<Message, "body" | "mentions">; people: Map<number, User> }) {
  // Mentions are written with the Arabic name (as they were typed), so both names are looked for.
  const names = m.mentions.flatMap((id) => [people.get(id)?.name ?? "", people.get(id)?.name_en ?? ""]);
  return splitMentions(withoutMark(m.body), names).map((part, i) =>
    typeof part === "string" ? (
      <Fragment key={i}>
        {splitLinks(part).map((bit, j) =>
          typeof bit === "string" ? (
            splitCodes(bit).map((c, k) => (typeof c === "string" ? <RichEmojiText key={`t-${i}-${j}-${k}`} text={c} /> : <CodeLink key={`${i}-${j}-${k}`} {...c} />))
          ) : (
            <a key={`${i}-${j}`} href={bit.href} target="_blank" rel="noopener noreferrer nofollow" dir="ltr" className="font-medium break-all text-accent-ink underline decoration-accent/40 underline-offset-2 hover:decoration-accent">
              {bit.link}
            </a>
          ),
        )}
      </Fragment>
    ) : (
      <Mention key={i} name={part.mention} people={people} />
    ),
  );
}
