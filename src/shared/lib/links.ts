// Web addresses in written text (chat messages, announcements), so they can be pressed.

/** One web address found in a text: as written, and the address to open. */
export interface TextLink {
  link: string;
  href: string;
}

// "https://…", "http://…" or "www.…", up to a space, a quote or an angle bracket.
const LINK = /\b(?:https?:\/\/|www\.)[^\s<>"'«»]+/gi;

/**
 * Splits text into plain text and web addresses, so the addresses can be pressed: "انظر https://a.com/x." →
 * ["انظر ", {link: "https://a.com/x", href: "https://a.com/x"}, "."]. A full stop, comma or closing bracket at the end
 * belongs to the sentence, not to the address (unless the address opened that bracket); "www.a.com" opens as
 * "https://www.a.com". Only http and https are made into links, so nothing typed can run a script.
 */
export function splitLinks(text: string): (string | TextLink)[] {
  const parts: (string | TextLink)[] = [];
  let last = 0;
  for (const m of text.matchAll(LINK)) {
    let link = m[0];
    while (/[.,;:!?؟،؛)\]}]$/.test(link)) {
      const end = link.at(-1)!;
      const open = { ")": "(", "]": "[", "}": "{" }[end];
      if (open && link.split(open).length >= link.split(end).length) break; // "…/Go_(language)" keeps its bracket
      link = link.slice(0, -1);
    }
    if (!/[a-z0-9]/i.test(link.replace(/^(https?:\/\/|www\.)/i, ""))) continue;
    if (m.index! > last) parts.push(text.slice(last, m.index));
    parts.push({ link, href: /^www\./i.test(link) ? `https://${link}` : link });
    last = m.index! + link.length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}
