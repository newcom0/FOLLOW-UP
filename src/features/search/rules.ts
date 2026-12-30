// The smart search (the CEO, 30 December 2026, TSK-1557: "like GitHub's": "tm:ai" is the team AI, "pro:fu" the project
// Follow Up, "aha" Ali Hameed Abdulhakeem). What was asked, and what is shown for it. Plain functions
// (tests/unit/search-rules.test.ts).
import { SCORE, smartMatch } from "@/shared/lib/smart-match";
import { normalize } from "@/shared/lib/utils";
import type { Listed, Row, RowKind, SearchHit } from "./types";

interface Kind {
  key: RowKind;
  /** What is written before ":" to see only these. */
  short: string;
  ar: string;
  en: string;
  /** Other words that mean the same, and any beginning of them. */
  names: string[];
}
export const KINDS: Kind[] = [
  { key: "project", short: "pro", ar: "المشاريع", en: "Projects", names: ["pro", "prj", "project", "مشروع", "مشاريع"] },
  { key: "team", short: "tm", ar: "الفرق", en: "Teams", names: ["tm", "team", "فريق", "فرق"] },
  { key: "person", short: "us", ar: "الأشخاص", en: "People", names: ["us", "user", "person", "people", "شخص", "اشخاص", "موظف"] },
  { key: "task", short: "ts", ar: "المهام", en: "Tasks", names: ["ts", "tsk", "task", "مهمة", "مهام"] },
  { key: "chat", short: "ch", ar: "المحادثات", en: "Chats", names: ["ch", "chat", "محادثة", "محادثات", "دردشة"] },
  { key: "bug", short: "bug", ar: "الأخطاء البرمجية", en: "Bugs", names: ["bug", "خطأ", "اخطاء"] },
  { key: "page", short: "go", ar: "الصفحات", en: "Pages", names: ["go", "page", "صفحة", "صفحات"] },
  { key: "announcement", short: "an", ar: "الإعلانات", en: "Announcements", names: ["an", "announcement", "news", "اعلان", "اعلانات"] },
];
const ofKind = new Map(KINDS.map((k, i) => [k.key, i]));

/** "tm:ai" is teams named ai; without a kind it is everything. A word before ":" that is no kind is only a word. */
export function askedFor(typed: string): { kind: RowKind | null; text: string } {
  const [, before, after] = /^\s*(\p{L}+)\s*[:：](.*)$/su.exec(typed) ?? [];
  if (before) {
    const word = normalize(before);
    const kind = KINDS.find((k) => k.names.some((n) => normalize(n) === word)) ?? KINDS.find((k) => k.names.some((n) => normalize(n).startsWith(word)));
    if (kind) return { kind: kind.key, text: after.trim() };
  }
  return { kind: null, text: typed.trim() };
}
/** The same words, asked of another kind. */
export const askOf = (kind: RowKind | null, typed: string) => (kind ? `${KINDS[ofKind.get(kind)!].short}:` : "") + askedFor(typed).text;

/** What only the server finds, from its second letter on. */
export const asksServer = ({ kind, text }: ReturnType<typeof askedFor>) => text.length >= 2 && kind !== "page" && kind !== "chat";

const HREF: Record<SearchHit["kind"], string> = { project: "/projects/", task: "/tasks/", bug: "/bugs/", announcement: "/announcements/", team: "/teams/", person: "/people/" };
/** So many of each kind among others, and when one kind is asked for. */
const EACH = 8, ALONE = 30;

export interface Page {
  key: string;
  href: string;
  /** What it is called now, and its other names. */
  names: [ar: string, en: string][];
}

/**
 * The rows for what was asked: the best first inside each kind, and the kind with the best one on top. The lists that are
 * here already answer from the first letter; the server's answers join them. `more`: how many did not fit.
 */
export function rowsFor(asked: ReturnType<typeof askedFor>, { pages, lists, hits, lang }: { pages: Page[]; lists: Listed[]; hits: SearchHit[]; lang: "ar" | "en" }): { rows: Row[]; more: number } {
  const { kind, text } = asked;
  const found: (Row & { score: number })[] = [];
  const add = (row: Omit<Row, "marks">, other: (string | undefined)[], otherwise?: number) => {
    if (kind && row.kind !== kind) return;
    const match = text ? smartMatch(text, row.title, ...other) : { score: SCORE.same, marks: [], name: 0 };
    // One letter is the beginning of a word: inside words it is everywhere.
    if (match && (text.length > 1 || match.score <= SCORE.word)) found.push({ ...row, score: match.score, marks: match.name === 0 ? match.marks : [] });
    else if (otherwise !== undefined) found.push({ ...row, score: otherwise, marks: [] });
  };
  const said = (ar: string, en: string | undefined) => (lang === "en" && en ? en : ar);

  for (const p of pages) {
    const [now, ...before] = p.names;
    add({ key: `page-${p.key}`, kind: "page", title: said(...now), names: now, href: p.href }, [...now, ...before.flat()]);
  }
  if (text || kind) {
    for (const x of lists) {
      // A project's or a person's chat is a button on its own row; alone it is here only when the chats are asked for.
      if (x.kind === "chat" && x.hasRow && kind !== "chat") continue;
      const context = x.context && said(x.context, x.context_en);
      add({ key: x.key, kind: x.kind, title: said(x.title, x.title_en), names: [x.title, x.title_en], code: x.code, context, href: x.href, person: x.kind === "person" ? x.id : undefined, chat: x.chat }, [x.title, x.title_en, x.code, ...(x.also ?? [])]);
    }
    const here = new Set(lists.map((x) => x.key));
    if (asksServer(asked))
      for (const h of hits) {
        const key = `${h.kind}-${h.id}`;
        if (here.has(key)) continue;
        // It matched something that is not in the answer (an announcement's text): after what can be seen.
        add({ key, kind: h.kind, title: said(h.title, h.title_en), names: [h.title, h.title_en], code: h.code, context: h.context && said(h.context, h.context_en), href: HREF[h.kind] + h.id, person: h.kind === "person" ? h.id : undefined }, [h.title, h.title_en, h.code], SCORE.inside);
      }
  }

  const each = kind ? ALONE : EACH;
  const groups = KINDS.map((k) => found.filter((r) => r.kind === k.key).sort((a, b) => a.score - b.score)).filter((g) => g.length);
  // The pages first when they are as good as the rest: that is what is typed most.
  const first = (g: Row[]) => (g[0].kind === "page" ? -1 : 0);
  groups.sort((a, b) => a[0].score - b[0].score || first(a) - first(b));
  const shown = groups.map((g) => g.slice(0, each));
  return { rows: shown.flat().map(({ score: _, ...row }) => row), more: found.length - shown.reduce((n, g) => n + g.length, 0) };
}

/** A name in pieces, the matched letters apart from the rest. */
export function inPieces(title: string, marks: Row["marks"]): { text: string; on: boolean }[] {
  const out: { text: string; on: boolean }[] = [];
  let at = 0;
  for (const [from, to] of marks) {
    if (from > at) out.push({ text: title.slice(at, from), on: false });
    out.push({ text: title.slice(from, to), on: true });
    at = to;
  }
  if (at < title.length) out.push({ text: title.slice(at), on: false });
  return out;
}
