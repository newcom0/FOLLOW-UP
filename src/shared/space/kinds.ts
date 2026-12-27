// The worlds of the galaxy: what each planet is made of. planets.ts makes their surfaces from these numbers.

export interface Kind {
  /** Its ground from the lowest to the highest, as on a screen. */
  ground: readonly [string, string, string, string, string];
  /** How large its lands are, how much they are twisted, how high its mountains, how fine its grain. */
  land: number;
  twist: number;
  peaks: number;
  grain: number;
  /** Craters: how many (0 to 1) and how small. */
  holes?: number;
  holeSize?: number;
  /** Dark plains of old lava up to this height (0 to 1); canyons; bright rays round its young craters. */
  plains?: number;
  canyons?: number;
  rays?: number;
  /** A giant of gas: how many belts it has, and how wild they are. */
  belts?: number;
  storm?: number;
  /** The sea reaches up to here (0 to 1), and shines. */
  sea?: number;
  /** White clouds over it, ice at its ends. */
  clouds?: number;
  ice?: number;
  /** Cracks in its ice. */
  cracks?: number;
  /** The lights of its towns, seen on its night side (0 to 1). */
  towns?: number;
  /** How strongly its relief catches the light. */
  relief: number;
  /** The colour of its air, and how much of it. */
  air: string;
  airy: number;
  seed: number;
}

export const KINDS = {
  /** One's own: seas, clouds, green and dry lands, and the lights of its towns at night. */
  home: { ground: ["#04142e", "#0b3a66", "#3d5a38", "#7d7348", "#d8cfb8"], land: 1.35, twist: 0.75, peaks: 0.75, grain: 0.6, sea: 0.515, clouds: 0.38, ice: 0.1, towns: 1, relief: 0.62, air: "#79b8ff", airy: 1, seed: 52.6 },
  /** The great one, violet and cream, with its rings: the home. */
  crown: { ground: ["#524c60", "#7a7084", "#a0939c", "#c8b8b0", "#e9ddcc"], land: 1.15, twist: 0.7, peaks: 1, grain: 0.7, holes: 0.4, holeSize: 1.7, relief: 1.25, air: "#b9a6ff", airy: 0.55, seed: 3.1 },
  /** The second one, for the overview: gold and deep blue. */
  regent: { ground: ["#232f52", "#43547e", "#7a849e", "#bdad94", "#ece1ca"], land: 1.05, twist: 0.9, peaks: 0.8, grain: 0.5, holes: 0.2, holeSize: 2.4, relief: 1.1, air: "#9dbcff", airy: 0.6, seed: 17.7 },
  lilac: { ground: ["#5f5563", "#85788a", "#ab9ca6", "#cdbfbf", "#ece2da"], land: 1.5, twist: 0.4, peaks: 0.25, grain: 0.7, holes: 0.85, holeSize: 2.6, plains: 0.36, rays: 0.6, relief: 1.05, air: "#cdb8ff", airy: 0.3, seed: 8.4 },
  slate: { ground: ["#183258", "#2c5386", "#456f9f", "#6d93b8", "#a6bfd4"], land: 0.8, twist: 0.5, peaks: 0, grain: 0.25, belts: 5.5, storm: 0.7, relief: 0.05, air: "#8fb4ff", airy: 0.7, seed: 21.3 },
  ice: { ground: ["#5d7a8c", "#8aa9b9", "#b5cbd5", "#dbe6ea", "#ffffff"], land: 1.3, twist: 0.6, peaks: 0.3, grain: 0.5, holes: 0.25, holeSize: 3, cracks: 0.9, ice: 0.35, relief: 0.95, air: "#bfe8ff", airy: 0.55, seed: 5.9 },
  azure: { ground: ["#071d44", "#0f3d72", "#53683f", "#96845a", "#dccdb0"], land: 1.05, twist: 0.7, peaks: 0.8, grain: 0.5, sea: 0.5, clouds: 0.62, ice: 0.14, relief: 0.6, air: "#7fbcff", airy: 0.95, seed: 12.2 },
  ochre: { ground: ["#584b39", "#7f6f51", "#a59271", "#c4b494", "#e6dcc6"], land: 1.6, twist: 0.45, peaks: 0.3, grain: 0.9, holes: 1, holeSize: 2.2, rays: 0.5, relief: 1.4, air: "#ffe0a0", airy: 0.22, seed: 2.6 },
  giant: { ground: ["#76503a", "#a37b56", "#c8a883", "#e0ceb0", "#f3e9da"], land: 0.8, twist: 0.45, peaks: 0, grain: 0.2, belts: 7, storm: 0.6, relief: 0.04, air: "#ffdcae", airy: 0.6, seed: 31.5 },
  rose: { ground: ["#46291d", "#774832", "#a16a4a", "#c09373", "#e0c6aa"], land: 1.4, twist: 0.8, peaks: 0.8, grain: 0.7, holes: 0.45, holeSize: 2.6, canyons: 1, relief: 1.3, air: "#ffc3a0", airy: 0.35, seed: 9.7 },
  copper: { ground: ["#35271f", "#5c4335", "#866650", "#b08e72", "#dac5a8"], land: 1.2, twist: 1.1, peaks: 1, grain: 0.6, holes: 0.15, holeSize: 2.4, canyons: 0.7, relief: 1.35, air: "#ffc08a", airy: 0.4, seed: 14.9 },
  emerald: { ground: ["#131f1b", "#293d36", "#575f4d", "#8b896c", "#c6bea2"], land: 1.25, twist: 0.9, peaks: 0.9, grain: 0.7, holes: 0.2, holeSize: 2.8, relief: 1.35, air: "#a2d8c8", airy: 0.6, seed: 6.3 },
  moss: { ground: ["#0b2530", "#183f4b", "#4c5c42", "#857f58", "#cbc19b"], land: 1.1, twist: 0.8, peaks: 0.7, grain: 0.6, sea: 0.42, clouds: 0.35, relief: 0.75, air: "#a6e6c0", airy: 0.7, seed: 25.1 },
  turquoise: { ground: ["#0a2a36", "#134354", "#5a7267", "#929d86", "#dad8c5"], land: 1.2, twist: 0.9, peaks: 0.95, grain: 1, sea: 0.38, clouds: 0.5, relief: 0.8, air: "#9bd8ee", airy: 0.8, seed: 11.8 },
  umber: { ground: ["#1c1013", "#38201f", "#573630", "#7c5548", "#b08e78"], land: 1.7, twist: 0.5, peaks: 0.35, grain: 0.9, holes: 1, holeSize: 2.4, plains: 0.4, relief: 1.5, air: "#d69a86", airy: 0.18, seed: 19.4 },
  /** What is finished, and the small ones that go round the others. */
  moon: { ground: ["#4d4f5c", "#747685", "#9b9dab", "#bfc1cb", "#e9eaf0"], land: 1.8, twist: 0.35, peaks: 0.2, grain: 0.9, holes: 1, holeSize: 2.5, plains: 0.42, rays: 0.7, relief: 1.35, air: "#c9d0e6", airy: 0.08, seed: 40.2 },
} as const satisfies Record<string, Kind>;
export type KindKey = keyof typeof KINDS;

/** The six colours that circles take in turn, each with two worlds of that colour. */
export const TONED: readonly (readonly [KindKey, KindKey])[] = [["lilac", "slate"], ["ice", "azure"], ["ochre", "giant"], ["rose", "copper"], ["emerald", "moss"], ["turquoise", "umber"]];

/** "#a884d6" as light: red, green and blue from 0 to 1, as a lamp and not as a screen counts them. */
export const light = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => (v / 255) ** 2.2) as [number, number, number];
};
/** A number that belongs to a name, always the same. */
export function seedOf(name: string) {
  let h = 2166136261;
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}
/** The world of a circle: by its colour, and by its name which of the two; another one where those are `taken` beside it. */
export function kindFor(tone: number, name: string, taken: readonly KindKey[] = []): KindKey {
  const n = TONED.length, at = ((tone % n) + n) % n, second = seedOf(name) < 0.5 ? 0 : 1;
  for (let i = 0; i < n * 2; i++) {
    const kind = TONED[(at + (i >> 1)) % n][(second + i) % 2];
    if (!taken.includes(kind)) return kind;
  }
  return TONED[at][second];
}
