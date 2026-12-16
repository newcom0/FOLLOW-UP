// Splitting a list into pages (Yasser, 16 December 2026: "pagination" on the notifications list). Pure counting, no
// screen: the page control is shared/ui/pager.tsx.

/** How many pages a list of `total` items needs, `size` a page. An empty list still has one (empty) page. */
export function pageCount(total: number, size: number): number {
  return Math.max(1, Math.ceil(total / size));
}

/** A page number from the address made safe: a whole number from 1 to `count` (anything else reads as page 1). */
export function clampPage(page: number, count: number): number {
  if (!Number.isFinite(page) || page < 1) return 1;
  return Math.min(Math.floor(page), count);
}

/** The items on page `page` (counted from 1). */
export function pageItems<T>(list: readonly T[], page: number, size: number): T[] {
  const p = clampPage(page, pageCount(list.length, size));
  return list.slice((p - 1) * size, p * size);
}

/**
 * The page buttons to show. Up to 7 pages: all of them. More: the first and the last, the current one with one page
 * on each side, and a gap ("…") where pages are skipped. A gap that would hide a single page shows that page instead.
 */
export function pageButtons(page: number, count: number): (number | "gap")[] {
  if (count <= 7) return Array.from({ length: count }, (_, i) => i + 1);
  const keep = [...new Set([1, count, page - 1, page, page + 1])].filter((p) => p >= 1 && p <= count).sort((a, b) => a - b);
  const out: (number | "gap")[] = [];
  let prev = 0;
  for (const p of keep) {
    if (p - prev === 2) out.push(prev + 1);
    else if (p - prev > 2) out.push("gap");
    out.push(p);
    prev = p;
  }
  return out;
}
