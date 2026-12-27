import { isWorld, type LookInfo } from "@/shared/lib/look";

/** Raised when a picture in public/themes changes: browsers keep the old one under its old address. */
const TAKEN = 2;

/** A theme in small: a colour is a few nodes in its ink on its paper, a world a picture taken of its scene. */
export function LookPicture({ look, wide = false }: { look: LookInfo; wide?: boolean }) {
  // eslint-disable-next-line @next/next/no-img-element -- a small ready file; the site is exported as plain files
  if (isWorld(look.key)) return <img src={`/themes/${look.key}.webp?v=${TAKEN}`} alt="" width={wide ? 800 : 480} height={wide ? 250 : 300} loading="lazy" decoding="async" style={{ background: look.paper }} />;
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
