// The short codes people write in chat and comments ("TSK-104", "BUG-3", "PRJ-1"), found in a text so each can open
// what it names (the client, 29 November 2026: "press anything and it takes me where it needs"). Pure, tested in Node
// (tests/unit/codes.test.ts).

export type CodeKind = "task" | "bug" | "project";
const KIND: Record<string, CodeKind> = { TSK: "task", BUG: "bug", PRJ: "project" };

export interface CodeRef {
  code: string;
  kind: CodeKind;
}

/** Splits a text into plain parts and the codes it contains. Latin letters only, a whole word, any case ("tsk-104"). */
export function splitCodes(text: string): (string | CodeRef)[] {
  const parts: (string | CodeRef)[] = [];
  let last = 0;
  for (const m of text.matchAll(/(?<![\p{L}\p{N}-])(TSK|BUG|PRJ)-(\d{1,6})(?![\p{L}\p{N}-])/giu)) {
    if (m.index! > last) parts.push(text.slice(last, m.index));
    const prefix = m[1].toUpperCase();
    parts.push({ code: `${prefix}-${m[2]}`, kind: KIND[prefix] });
    last = m.index! + m[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}
