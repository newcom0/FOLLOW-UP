import { Fragment, useState } from "react";
import { EMOJI_FOLDER, useEmojiStyle, type EmojiStyle } from "@/shared/lib/emoji-style";
import { cn } from "@/shared/lib/utils";

/**
 * Emoji drawn as pictures, the same on every device: Apple's (public/emoji-apple, the default since 17 December 2026,
 * scripts/make-emoji-apple.mjs), or Microsoft's Fluent Emoji (MIT licence), flat (public/emoji-flat, Ali: "clearer, 2D")
 * or 3D (public/emoji), made by scripts/make-emoji.mjs, as each person picks in Appearance (shared/lib/emoji-style.ts). Without this each
 * device draws its own (flat ones on Windows). The text itself does not change: the picture's alt is the emoji, so
 * copying, searching and screen readers still get it. An emoji the set does not have (a new one, a skin tone) stays as
 * the device draws it.
 */

// One emoji: a flag (two regional letters), a keycap (1️⃣), or a picture emoji with its skin tone and the people or
// things joined to it by the invisible joiner (👩‍💻). A sign that is text by default (©, ↔) counts only with FE0F.
const PART = String.raw`(?:\p{Emoji_Presentation}|\p{Extended_Pictographic}️)\p{Emoji_Modifier}?`;
const EMOJI = String.raw`\p{Regional_Indicator}{2}|[0-9#*]️?⃣|${PART}(?:‍(?:${PART}|\p{Extended_Pictographic}️?))*`;

/** The picture's name: the emoji's code points in hex joined by "-", without FE0F (as scripts/make-emoji.mjs saves them). */
export const emojiKey = (emoji: string) =>
  [...emoji]
    .map((c) => c.codePointAt(0)!.toString(16))
    .filter((h) => h !== "fe0f")
    .join("-");

/** Text cut into plain parts and emoji. */
export function splitEmoji(text: string): { text?: string; emoji?: string }[] {
  const out: { text?: string; emoji?: string }[] = [];
  let at = 0;
  for (const m of text.matchAll(new RegExp(EMOJI, "gu"))) {
    if (m.index > at) out.push({ text: text.slice(at, m.index) });
    out.push({ emoji: m[0] });
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push({ text: text.slice(at) });
  return out;
}

/** One emoji as a picture, as big as the text around it unless a size is given. `look` fixes the style (a preview). */
export function Emoji({ emoji, className, look }: { emoji: string; className?: string; look?: EmojiStyle }) {
  const chosen = useEmojiStyle();
  const style = look ?? chosen;
  const src = `${EMOJI_FOLDER[style]}/${emojiKey(emoji)}.webp`;
  // Remembered per picture, so switching the style tries the other set again.
  const [missing, setMissing] = useState<string>();
  if (missing === src) return <span className={className}>{emoji}</span>;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a small static picture; next/image adds nothing here
    <img
      src={src}
      alt={emoji}
      draggable={false}
      loading="lazy"
      decoding="async"
      onError={() => setMissing(src)}
      className={cn("inline-block size-[1.25em] shrink-0 align-[-0.3em] select-text", className)}
    />
  );
}

/** Text with its emoji drawn as pictures. */
export function EmojiText({ text }: { text: string }) {
  return (
    <>
      {splitEmoji(text).map((p, i) => (p.emoji ? <Emoji key={i} emoji={p.emoji} /> : <Fragment key={i}>{p.text}</Fragment>))}
    </>
  );
}
