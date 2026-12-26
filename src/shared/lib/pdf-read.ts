// Reading a PDF someone uploaded, to show it inside the site (shared/ui/pdf-window.tsx).

/** The file arrived, but it isn't a PDF whatever its name says: it can only be downloaded. */
export class NotAPdf extends Error {}

/** A PDF says so in its first bytes ("%PDF-"; the format allows other bytes before it, within the first 1024). */
export function looksLikePdf(bytes: Uint8Array) {
  const head = bytes.subarray(0, 1024);
  for (let i = 0; i + 4 < head.length; i++) {
    if (head[i] === 0x25 && head[i + 1] === 0x50 && head[i + 2] === 0x44 && head[i + 3] === 0x46 && head[i + 4] === 0x2d) return true;
  }
  return false;
}

/**
 * The PDF at `url` as a file in the browser's memory. Shown from there, not from its own address: the server sends
 * attachments to be downloaded, never shown, and the same bytes then serve the Download button. The type is written
 * here, so a file that only calls itself a PDF can never run as a page of this site; one that isn't a PDF is refused.
 */
export async function fetchPdf(url: string, signal?: AbortSignal): Promise<Blob> {
  const answer = await fetch(url, { signal });
  if (!answer.ok) throw new Error(`The file answered ${answer.status}`);
  const bytes = await answer.arrayBuffer();
  if (!looksLikePdf(new Uint8Array(bytes))) throw new NotAPdf("Not a PDF");
  return new Blob([bytes], { type: "application/pdf" });
}
