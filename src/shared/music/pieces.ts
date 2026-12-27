// The music of the themes (Yasser, 27 December 2026: "add music to the themes… can be turned on or off, and the volume
// up or down"). Three loops of our own (composed in scripts/music) and the anthem of Iraq without singing, a recording by
// the United States Navy Band that is in the public domain. The files are in public/music.
import type { Look } from "@/shared/lib/look";

export interface Piece {
  src: string;
  ar: string;
  en: string;
  /** How long one round is, in seconds. */
  secs: number;
  /** Who plays it, when it is a recording. */
  byAr?: string;
  byEn?: string;
}

/** A file has this much of its end before the round and of its beginning after it (scripts/music/make.mjs), so that the
    round has no seam, whatever a browser adds at the ends of a file. */
export const LAP = 0.25;

const PIECES: Partial<Record<Look, Piece>> = {
  babylon: { src: "/music/babylon.m4a", ar: "ليلة عند بوابة عشتار", en: "A night at the Ishtar Gate", secs: (64 * 60) / 72 },
  halloween: { src: "/music/halloween.m4a", ar: "صندوق الموسيقى القديم", en: "The old music box", secs: 60 },
  cyberpunk: { src: "/music/cyberpunk.m4a", ar: "مدينة النيون", en: "Neon city", secs: 57.6 },
  iraq: {
    src: "/music/iraq.m4a",
    ar: "موطني، النشيد الوطني العراقي",
    en: "Mawtini, the anthem of Iraq",
    secs: 5076785 / 48000,
    byAr: "عزف فرقة البحرية الأمريكية (United States Navy Band)",
    byEn: "Played by the United States Navy Band",
  },
};

/** The piece of a theme; most themes have none. */
export const pieceOf = (look: Look): Piece | null => PIECES[look] ?? null;
