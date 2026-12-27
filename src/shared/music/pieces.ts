// The music of the themes (Yasser, 27 December 2026: "add music to the themes… can be turned on or off, and the volume
// up or down"). Loops of our own (composed in scripts/music; Christmas plays two old carols that belong to everyone) and the anthem of Iraq without singing, a recording by
// the United States Navy Band that is in the public domain (so it needs
// no credit on the page). The files are in public/music.
import type { Look } from "@/shared/lib/look";

export interface Piece {
  src: string;
  ar: string;
  en: string;
  /** How long one round is, in seconds. */
  secs: number;
}

/** A file has this much of its end before the round and of its beginning after it (scripts/music/make.mjs), so that the
    round has no seam, whatever a browser adds at the ends of a file. */
export const LAP = 0.25;

const PIECES: Partial<Record<Look, Piece>> = {
  babylon: { src: "/music/babylon.m4a", ar: "ليلة عند بوابة عشتار", en: "A night at the Ishtar Gate", secs: (64 * 60) / 72 },
  christmas: { src: "/music/christmas.m4a", ar: "ليلة الميلاد", en: "Silent night", secs: 45 + (48 * 60) / 138 },
  halloween: { src: "/music/halloween.m4a", ar: "صندوق الموسيقى القديم", en: "The old music box", secs: 60 },
  cyberpunk: { src: "/music/cyberpunk.m4a", ar: "مدينة النيون", en: "Neon city", secs: 57.6 },
  iraq: {
    src: "/music/iraq.m4a",
    ar: "موطني، النشيد الوطني العراقي",
    en: "Mawtini, the anthem of Iraq",
    secs: 5076785 / 48000,
  },
};

/** The piece of a theme; most themes have none. */
export const pieceOf = (look: Look): Piece | null => PIECES[look] ?? null;
