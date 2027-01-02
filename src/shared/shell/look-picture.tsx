import { pictureFilter, useGlowColour } from "@/shared/lib/glow-colour";
import { isWorld, type LookInfo } from "@/shared/lib/look";

/** Raised when a picture in public/themes changes: browsers keep the old one under its old address. */
const TAKEN = 2;

/** The wide pictures, and the part of each that is kept (from its left, of what is left over) where it is cut. */
const WIDE: Partial<Record<LookInfo["key"], string>> = { babylon: "32%", galaxy: "100%", cyberpunk: "87%", noir: "100%" };

/** A theme in small: a colour is a few nodes in its ink on its paper, a world a picture taken of its scene (the glowing dashboard's in the person's colour). */
export function LookPicture({ look }: { look: LookInfo }) {
  const cut = WIDE[look.key], own = useGlowColour();
  const filter = own && look.key === "glow" ? pictureFilter() : undefined;
  // eslint-disable-next-line @next/next/no-img-element -- a small ready file; the site is exported as plain files
  if (isWorld(look.key)) return <img src={`/themes/${look.key}.webp?v=${TAKEN}`} alt="" width={cut ? 800 : 480} height={cut ? 250 : 300} loading="lazy" decoding="async" style={{ background: look.paper, "--cut": cut, filter } as React.CSSProperties} />;
  return (
    <svg viewBox="0 0 84 84" aria-hidden="true" style={{ color: look.ink, background: look.paper }} fill="currentColor" stroke="currentColor">
      <path d="M42 42 20 26M42 42 66 24M42 42 58 68" strokeWidth="2.4" />
      <circle cx="42" cy="42" r="15" stroke="none" />
      <circle cx="20" cy="26" r="5.5" stroke="none" />
      <circle cx="66" cy="24" r="6.5" stroke="none" />
      <circle cx="58" cy="68" r="5.5" stroke="none" />
    </svg>
  );
}
