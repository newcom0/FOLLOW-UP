/** How many of these, in their order, go in `room`; at least one, so the row is never empty. */
export function howManyFit(widths: readonly number[], room: number) {
  let used = 0, n = 0;
  while (n < widths.length && (used += widths[n]) <= room) n++;
  return Math.max(1, n);
}
