// The music of the themes (Yasser, 27 December 2026: "add music to the themes… can be turned on or off, and the volume
// up or down"), two for each theme to choose from, three for the galaxy ("for each theme give it two music… and we can choose between them").
// Loops of our own (composed in scripts/music; Christmas plays old carols that belong to everyone) and the anthem of Iraq
// without singing, a recording by the United States Navy Band that is in the public domain (so it needs no credit on the
// page). The files are in public/music.
import type { Look } from "@/shared/lib/look";

export interface Piece {
  /** Its name in the person's choice, and its file's. */
  id: string;
  src: string;
  ar: string;
  en: string;
  /** How long one round is, in seconds. */
  secs: number;
}

/** A file has this much of its end before the round and of its beginning after it (scripts/music/make.mjs), so that the
    round has no seam, whatever a browser adds at the ends of a file. */
export const LAP = 0.25;

const piece = (id: string, ar: string, en: string, secs: number): Piece => ({ id, src: `/music/${id}.m4a`, ar, en, secs });

/** The first is what a theme plays until the person chooses the other. */
const PIECES: Partial<Record<Look, readonly Piece[]>> = {
  babylon: [
    piece("babylon", "ليلة عند بوابة عشتار", "A night at the Ishtar Gate", (64 * 60) / 72),
    piece("babylon-procession", "موكب بابل", "The procession of Babylon", (96 * 60) / 100),
  ],
  christmas: [
    piece("christmas", "ليلة الميلاد", "Silent night", 45 + (48 * 60) / 138),
    piece("christmas-sleigh", "أجراس العربة", "Jingle bells", (192 * 60) / 176),
  ],
  halloween: [
    piece("halloween", "صندوق الموسيقى القديم", "The old music box", 60),
    piece("halloween-bones", "رقصة العظام", "The bones dance", (128 * 60) / 126),
  ],
  cyberpunk: [
    piece("cyberpunk", "مدينة النيون", "Neon city", 57.6),
    piece("cyberpunk-rain", "مطر على الأسلاك", "Rain on the wires", (80 * 60) / 72),
  ],
  iraq: [
    piece("iraq", "موطني، النشيد الوطني العراقي", "Mawtini, the anthem of Iraq", 5076785 / 48000),
    piece("iraq-jurjina", "فرحة على إيقاع الجورجينا", "A joyful jurjina", 320 * 0.19),
  ],
  mafia: [
    piece("mafia", "الغرفة الخلفية بعد منتصف الليل", "The back room after midnight", (96 * 60) / 76),
    piece("mafia-siciliana", "العائلة على المائدة الطويلة", "The family at the long table", (192 * 60) / 168),
  ],
  baghdad: [
    piece("baghdad", "مساء على دجلة", "An evening on the Tigris", (96 * 60) / 66),
    piece("baghdad-mutanabbi", "صباح في شارع المتنبي", "A morning in Mutanabbi Street", (128 * 60) / 100),
  ],
  galaxy: [
    // "This is the music I want", of a slow organ that grows from almost nothing: our own piece in that mood comes first.
    piece("galaxy-tide", "المدّ البعيد", "The far tide", 88),
    piece("galaxy", "أبعد من الأفق", "Beyond the horizon", (120 * 60) / 75),
    piece("galaxy-drift", "بلا جاذبية", "Weightless", (80 * 60) / 56),
  ],
};
const NONE: readonly Piece[] = [];

/** The pieces of a theme; the colours have none. */
export const piecesOf = (look: Look): readonly Piece[] => PIECES[look] ?? NONE;

/** Which of them plays: the chosen one, or the first. */
export const pieceOf = (look: Look, chosen?: string): Piece | null => piecesOf(look).find((p) => p.id === chosen) ?? piecesOf(look)[0] ?? null;
