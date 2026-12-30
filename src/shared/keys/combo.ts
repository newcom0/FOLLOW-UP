// A press of the keyboard as words people can read and we can save: "Ctrl+K", "J", "?", and "G P" for two keys one after
// the other. It goes by the key's place, not by the letter it types: the same keys work while the keyboard is in Arabic.

export type Combo = string;

type Press = Pick<KeyboardEvent, "key" | "code" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey">;

const SIGNS: Record<string, string> = { Slash: "/", Period: ".", Comma: ",", Semicolon: ";", Quote: "'", BracketLeft: "[", BracketRight: "]", Backslash: "\\", Minus: "-", Equal: "=", Backquote: "`" };

/** The press itself, or null for a key that is not used for this (Enter, an arrow, Ctrl alone). */
export function comboOf(e: Press): Combo | null {
  const ctrl = e.ctrlKey || e.metaKey;
  // "?" and "/" are what they say, wherever the keyboard has them.
  if (!ctrl && !e.altKey && (e.key === "?" || e.key === "؟")) return "?";
  if (!ctrl && !e.altKey && e.key === "/") return "/";
  const key = /^Key([A-Z])$/.exec(e.code)?.[1] ?? /^Digit(\d)$/.exec(e.code)?.[1] ?? /^(F\d{1,2})$/.exec(e.code)?.[1] ?? SIGNS[e.code];
  if (!key) return null;
  if (key === "/" && e.shiftKey && !ctrl && !e.altKey) return "?";
  return [ctrl && "Ctrl", e.altKey && "Alt", e.shiftKey && "Shift", key].filter(Boolean).join("+");
}

/** The keys to draw: ["Ctrl", "K"], or for two presses ["G", "P"]. */
export const capsOf = (combo: Combo) => combo.split(/[+ ]/).filter(Boolean);
export const inTwo = (combo: Combo) => combo.includes(" ");

/** The browser keeps these for itself (a new tab, closing it), or they are what a person writes with. */
const TAKEN = new Set(["Ctrl+N", "Ctrl+T", "Ctrl+W", "Ctrl+Shift+N", "Ctrl+Shift+T", "Ctrl+Shift+W", "Ctrl+A", "Ctrl+V", "Ctrl+X", "Ctrl+Z", "Ctrl+Y", "Ctrl+R", "Ctrl+L", "Ctrl+Shift+I", "Ctrl+Shift+J", "Ctrl+J", "Alt+D", "Alt+E", "Alt+F", "F5", "F11", "F12"]);
export const canBeUsed = (combo: Combo) => !TAKEN.has(combo);

/** Two that can't live together: the same, or one is the beginning of the other ("G" and "G P"). */
export const clash = (a: Combo, b: Combo) => a === b || a.startsWith(`${b} `) || b.startsWith(`${a} `);
