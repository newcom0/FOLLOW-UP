import { createContext, useContext, useMemo } from "react";
import { Emoji, EmojiText } from "@/shared/ui";
import { cn } from "@/shared/lib/utils";
import { customReaction, splitCustomEmoji } from "../rules";
import type { Server, ServerEmoji } from "../types";

/**
 * A server's own emoji (docs/backend.md section 11d), for everything inside one of its channels: the messages, the
 * reactions, the emoji panel and the ":" suggestions of the message box. Outside a server there are none.
 */
export interface EmojiShelf {
  server: Pick<Server, "name" | "icon_url" | "banner">;
  list: ServerEmoji[];
  byName: Map<string, ServerEmoji>;
}

const Shelf = createContext<EmojiShelf | null>(null);
export const useServerEmoji = () => useContext(Shelf);

export function ServerEmojiProvider({ server, children }: { server?: Server; children: React.ReactNode }) {
  const value = useMemo(() => (server?.emoji.length ? { server, list: server.emoji, byName: new Map(server.emoji.map((e) => [e.name, e])) } : null), [server]);
  return <Shelf.Provider value={value}>{children}</Shelf.Provider>;
}

/** One server emoji, as big as the text around it. Its alt is ":name:", so copying the message gives the code back. */
export function CustomEmoji({ emoji, className }: { emoji: Pick<ServerEmoji, "name" | "url">; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a small uploaded picture (a data: link in the demo)
    <img
      src={emoji.url}
      alt={`:${emoji.name}:`}
      title={`:${emoji.name}:`}
      draggable={false}
      loading="lazy"
      decoding="async"
      className={cn("inline-block size-[1.375em] shrink-0 object-contain align-[-0.35em] select-text", className)}
    />
  );
}

/** Text with its emoji drawn as pictures: the server's own (":lgtm:") and the usual ones. */
export function RichEmojiText({ text }: { text: string }) {
  const shelf = useServerEmoji();
  if (!shelf) return <EmojiText text={text} />;
  return (
    <>
      {splitCustomEmoji(text, shelf.byName).map((p, i) => (p.name ? <CustomEmoji key={i} emoji={shelf.byName.get(p.name)!} /> : <EmojiText key={i} text={p.text!} />))}
    </>
  );
}

/** A reaction's emoji: a usual one, or the server's own; one the server has since deleted shows as its ":name:". */
export function AnyEmoji({ emoji, className }: { emoji: string; className?: string }) {
  const shelf = useServerEmoji();
  const name = customReaction(emoji);
  if (name === undefined) return <Emoji emoji={emoji} className={className} />;
  const found = shelf?.byName.get(name);
  return found ? <CustomEmoji emoji={found} className={className} /> : <span className="text-[11px] font-medium">{emoji}</span>;
}

