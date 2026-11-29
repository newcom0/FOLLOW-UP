// @mentions in text people write (chat messages, task comments): finding the name being typed, and splitting a text
// into plain parts and the names it mentions. Pure functions, tested in Node.

/**
 * The text being typed after the last "@" before the cursor, if the person is writing a mention now:
 * "مرحباً @سا" → "سا". Used to show the list of people to choose from.
 */
export function mentionQuery(text: string, cursor: number) {
  const before = text.slice(0, cursor);
  const at = before.lastIndexOf("@");
  if (at < 0 || (at > 0 && !/\s/.test(before[at - 1]))) return null; // "@" must start a word
  const query = before.slice(at + 1);
  return /\n/.test(query) || query.length > 30 ? null : query;
}

/**
 * Splits a text into plain parts and the names of the people it mentions, so the page can show the mentions in
 * colour: "شكراً @سارة علي" with Sara mentioned → ["شكراً ", {mention: "سارة علي"}].
 */
export function splitMentions(body: string, names: string[]): (string | { mention: string })[] {
  const sorted = [...new Set(names)].filter(Boolean).sort((a, b) => b.length - a.length); // the longest name first
  if (!sorted.length) return [body];
  const escaped = sorted.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const parts: (string | { mention: string })[] = [];
  let last = 0;
  for (const m of body.matchAll(new RegExp(`@(${escaped.join("|")})`, "g"))) {
    if (m.index! > last) parts.push(body.slice(last, m.index));
    parts.push({ mention: m[1] });
    last = m.index! + m[0].length;
  }
  if (last < body.length) parts.push(body.slice(last));
  return parts;
}
