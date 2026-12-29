/** A plain press on a link opens it with `go` (at once, on the Nodes map); Ctrl, the middle button an address with a "#" and no `go` leave it to the link. */
export function goInstead(e: React.MouseEvent, href: string, go?: (href: string) => void) {
  if (!go || href.includes("#") || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
  e.preventDefault();
  go(href);
}
