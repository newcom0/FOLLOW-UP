import { Fragment } from "react";
import { splitLinks } from "@/shared/lib/links";
import { cn } from "@/shared/lib/utils";
import { EmojiText } from "./emoji-text";

/**
 * Written text with its web addresses made into links (Yasser, 15 December 2026: "make the link here clickable", on an
 * announcement). Each address opens in a new tab, so the page stays where it was; only http and https become links, so
 * nothing written can run a script. The rest of the text keeps its emoji pictures. Not for text inside another link
 * (a whole card that opens something): a link can't sit inside a link. On a card with one button stretched over all of
 * it, `linkClassName="relative z-10"` puts the links above that button.
 */
export function LinkedText({ text, linkClassName }: { text: string; linkClassName?: string }) {
  return (
    <>
      {splitLinks(text).map((part, i) =>
        typeof part === "string" ? (
          <Fragment key={i}>
            <EmojiText text={part} />
          </Fragment>
        ) : (
          <a key={i} href={part.href} target="_blank" rel="noopener noreferrer nofollow" dir="ltr" className={cn("font-medium break-all text-accent-ink underline decoration-accent/40 underline-offset-2 hover:decoration-accent", linkClassName)}>
            {part.link}
          </a>
        ),
      )}
    </>
  );
}
