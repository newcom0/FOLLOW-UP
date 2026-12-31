// Everything a key can do, with the keys it has until the person chooses others (features/shortcuts has the window).
import { NAV, type NavItem } from "@/shared/lib/access";
import type { Combo } from "./combo";

export type Group = "everywhere" | "own" | "pages" | "board";
export interface Command {
  key: string;
  group: Group;
  ar: string;
  en: string;
  keys: Combo[];
  /** It also works while a window lies over the page. */
  over?: true;
}

const EVERYWHERE: Command[] = [
  { key: "search", group: "everywhere", ar: "ابحث عن أي شيء", en: "Search for anything", keys: ["Ctrl+K", "/"] },
  // The CEO, 30 December 2026 (TSK-1557): "when I enter a project or anything, I want to open its chat with a shortcut like
  // Ctrl+C". While words are selected or someone is writing, it copies, as always.
  { key: "chat-here", group: "everywhere", ar: "افتح محادثة المشروع أو الفريق أو الشخص الذي أمامك", en: "Open the chat of the project, team or person in front of you", keys: ["Ctrl+C"], over: true },
  { key: "letters", group: "everywhere", ar: "اضغط أي زر بلا فأرة: يظهر حرف على كل زر", en: "Press anything without a mouse: a letter shows on every button", keys: ["J"], over: true },
  { key: "keys", group: "everywhere", ar: "اعرض هذه الاختصارات", en: "Show these shortcuts", keys: ["?"] },
];

/** After "G" (go): the letter of each page. */
const LETTER: Record<string, string> = { dashboard: "D", "my-tasks": "T", projects: "P", chat: "C", "quick-actions": "X", announcements: "A", overview: "O", performance: "F", teams: "M", ratings: "R", reports: "E", monitoring: "W", "request-tracking": "K", users: "U", inbox: "I", requests: "Q", admin: "S", audit: "L", advanced: "V", permissions: "B", integrations: "Y" };

export const pageCommand = (page: string) => `page-${page}`;
const PAGES: Command[] = [
  ...NAV.filter((n) => LETTER[n.key]).map((n): Command => ({ key: pageCommand(n.key), group: "pages", ar: n.ar, en: n.en, keys: [`G ${LETTER[n.key]}`] })),
  { key: pageCommand("notifications"), group: "pages", ar: "الإشعارات", en: "Notifications", keys: ["G N"] },
];

/** The first of a person's own shortcuts (features/shortcuts), by their place on the panel. */
export const TILE_KEYS = 9;
export const tileCommand = (at: number) => `tile-${at + 1}`;
const OWN: Command[] = Array.from({ length: TILE_KEYS }, (_, i) => ({ key: tileCommand(i), group: "own", ar: `الاختصار ${i + 1}`, en: `Shortcut ${i + 1}`, keys: [String(i + 1)] }));

const BOARD: Command[] = [
  { key: "find-task", group: "board", ar: "ابحث في مهام المشروع", en: "Search the project's tasks", keys: ["F"] },
  { key: "new-task", group: "board", ar: "مهمة جديدة", en: "New task", keys: ["N"] },
];

export const COMMANDS: readonly Command[] = [...EVERYWHERE, ...OWN, ...PAGES, ...BOARD];

/** The commands of a person: the pages only of their own menu. */
export const commandsFor = (menu: Pick<NavItem, "key">[]) => {
  const mine = new Set([...menu.map((n) => pageCommand(n.key)), pageCommand("notifications")]);
  return COMMANDS.filter((c) => c.group !== "pages" || mine.has(c.key));
};
