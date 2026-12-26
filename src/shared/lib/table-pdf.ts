// "Export" → PDF: a table drawn on A4 pages, as a PDF file and as the pages' pictures for the preview. The sizes and
// colours are the printed sheet's (`.print-sheet` in styles.css). The sums (columns, lines, pages) are pure and tested
// in tests/unit/table-pdf.test.ts; the drawing needs a browser.
import { cellText, type ExportTable } from "./export-table";
import { A4_SIDE, pdfOfPictures, type PdfPicture } from "./pdf-file";

const MARGIN = 34;
const PAD = { x: 5, y: 4.5 };
const LINE = 14;
const TEXT = 9.5;
const TITLE = 17;
/** From the top of the first page to its table: the title and the note under it. */
const HEADING = 52;
/** Kept under the table for the page's number. */
const FOOT = 16;
/** Dots for each point: 216 to an inch, sharp on paper too. */
const SCALE = 3;
const INK = { text: "#1a0e14", title: "#7c0e44", note: "#6b5560", line: "#d8cfc8", head: "#ffffff" };
const FONT = '"Readex Pro Variable", Arial, sans-serif';

/** The columns' widths: shares of `total` like `wanted`, but none narrower than its own name (`least`). */
export function columnWidths(wanted: number[], least: number[], total: number): number[] {
  const need = least.reduce((a, b) => a + b, 0);
  if (need >= total) return least.map((w) => (w / need) * total);
  const fixed = new Set<number>();
  for (;;) {
    // What is left after the columns that are already at their least, shared between the others.
    const room = total - [...fixed].reduce((n, i) => n + least[i], 0);
    const shares = wanted.reduce((n, w, i) => (fixed.has(i) ? n : n + w), 0);
    const widths = wanted.map((w, i) => (fixed.has(i) ? least[i] : (w / shares) * room));
    const narrow = widths.findIndex((w, i) => !fixed.has(i) && w < least[i]);
    if (narrow < 0) return widths;
    fixed.add(narrow);
  }
}

/** The lines a text takes in `max`: broken between words, and inside a word only when it is wider than a whole line. */
export function wrapText(text: string, max: number, width: (s: string) => number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const longer = line ? `${line} ${word}` : word;
    if (width(longer) <= max) {
      line = longer;
      continue;
    }
    if (line) lines.push(line);
    line = "";
    for (const letter of word) {
      if (line && width(line + letter) > max) {
        lines.push(line);
        line = "";
      }
      line += letter;
    }
  }
  if (line || !lines.length) lines.push(line);
  return lines;
}

/** Which rows go on which page, as [first, after the last]: a row is never cut in two. No rows: one page. */
export function pagesOf(heights: number[], firstRoom: number, room: number): [number, number][] {
  const pages: [number, number][] = [];
  let from = 0;
  let left = firstRoom;
  heights.forEach((h, i) => {
    if (h > left && i > from) {
      pages.push([from, i]);
      from = i;
      left = room;
    }
    left -= h;
  });
  pages.push([from, heights.length]);
  return pages;
}

const RTL_LETTER = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/;
const ANY_LETTER = /\p{L}/u;
/** A text's own direction, from its first letter (what `dir="auto"` does); one with no letters takes the page's. */
const directionOf = (text: string, page: CanvasDirection): CanvasDirection => {
  const first = ANY_LETTER.exec(text)?.[0];
  return first ? (RTL_LETTER.test(first) ? "rtl" : "ltr") : page;
};

/**
 * What is drawn, as a JPEG's bytes. Not `toBlob`: it waits until the browser has nothing else to do, and the moving
 * loading ring kept it waiting 7 seconds for each page (measured, 26 December 2026); this takes a sixth of a second.
 */
function jpegOf(canvas: HTMLCanvasElement) {
  const link = canvas.toDataURL("image/jpeg", 0.92);
  return Uint8Array.from(atob(link.slice(link.indexOf(",") + 1)), (c) => c.charCodeAt(0));
}

/** The table as a PDF, and each of its pages as a picture. `signal`: stops drawing when the window is closed. */
export async function tablePdf(table: ExportTable, signal?: AbortSignal): Promise<{ file: Blob; pages: Blob[] }> {
  const page: CanvasDirection = table.lang === "ar" ? "rtl" : "ltr";
  const cells = table.rows.map((r) => r.map((c) => cellText(c, table.lang)));
  const names = table.columns.map((c) => c.label);
  // The site's font comes in parts (Arabic, Latin…): load the ones these words need, or the canvas draws in another.
  const words = [table.title, table.note, ...names, ...cells.flat(), "0123456789"].join(" ");
  await Promise.all([400, 700].map((weight) => document.fonts.load(`${weight} ${TEXT}px ${FONT}`, words))).catch(() => {});

  const canvas = document.createElement("canvas");
  canvas.width = A4_SIDE.width * SCALE;
  canvas.height = A4_SIDE.height * SCALE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No canvas");
  const font = (size: number, weight = 400) => {
    ctx.font = `${weight} ${size}px ${FONT}`;
  };
  const width = (s: string) => ctx.measureText(s).width;

  const inside = A4_SIDE.width - 2 * MARGIN;
  font(TEXT, 700);
  const least = names.map((n) => width(n) + 2 * PAD.x + 1);
  const widths = columnWidths(table.columns.map((c) => c.width), least, inside);
  const head = names.map((n, x) => wrapText(n, widths[x] - 2 * PAD.x, width));
  font(TEXT);
  const rows = cells.map((r) => r.map((text, x) => wrapText(text, widths[x] - 2 * PAD.x, width)));
  const heightOf = (r: string[][]) => Math.max(...r.map((lines) => lines.length)) * LINE + 2 * PAD.y;
  const heights = rows.map(heightOf);
  const headHeight = heightOf(head);
  const room = A4_SIDE.height - 2 * MARGIN - FOOT - headHeight;
  const sheets = pagesOf(heights, room - HEADING, room);

  /** A text on the page's own side of a box, in its own direction: an English name keeps its order in an Arabic page. */
  const write = (text: string, x: number, w: number, middle: number) => {
    ctx.direction = directionOf(text, page);
    ctx.textAlign = page === "rtl" ? "right" : "left";
    ctx.textBaseline = "middle";
    ctx.fillText(text, page === "rtl" ? x + w : x, middle);
  };
  /** One row of the table at `y`: its boxes, then each cell's lines in the middle of its box. */
  const row = (lines: string[][], y: number, height: number, isHead?: boolean) => {
    let from = page === "rtl" ? A4_SIDE.width - MARGIN : MARGIN;
    lines.forEach((cell, i) => {
      const w = widths[i];
      const x = page === "rtl" ? from - w : from;
      from = page === "rtl" ? x : x + w;
      if (isHead) {
        ctx.fillStyle = INK.title;
        ctx.fillRect(x, y, w, height);
      }
      ctx.strokeStyle = INK.line;
      ctx.lineWidth = 0.5;
      ctx.strokeRect(x, y, w, height);
      ctx.fillStyle = isHead ? INK.head : INK.text;
      font(TEXT, isHead ? 700 : 400);
      const top = y + (height - cell.length * LINE) / 2;
      cell.forEach((text, n) => write(text, x + PAD.x, w - 2 * PAD.x, top + n * LINE + LINE / 2));
    });
  };

  const pictures: PdfPicture[] = [];
  for (const [i, [first, end]] of sheets.entries()) {
    await new Promise((next) => setTimeout(next)); // between pages the site can still move and be pressed
    signal?.throwIfAborted();
    ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, A4_SIDE.width, A4_SIDE.height);
    let y = MARGIN;
    if (i === 0) {
      font(TITLE, 700);
      ctx.fillStyle = INK.title;
      write(table.title, MARGIN, inside, y + 12);
      font(TEXT);
      ctx.fillStyle = INK.note;
      write(table.note, MARGIN, inside, y + 35);
      y += HEADING;
    }
    row(head, y, headHeight, true);
    y += headHeight;
    for (let r = first; r < end; r++) {
      row(rows[r], y, heights[r]);
      y += heights[r];
    }
    if (sheets.length > 1) {
      font(TEXT - 1);
      ctx.fillStyle = INK.note;
      ctx.direction = "ltr";
      ctx.textAlign = "center";
      ctx.fillText(`${i + 1} / ${sheets.length}`, A4_SIDE.width / 2, A4_SIDE.height - MARGIN + 4);
    }
    pictures.push({ jpeg: jpegOf(canvas), width: canvas.width, height: canvas.height });
  }
  return {
    file: new Blob([pdfOfPictures(pictures, { title: table.title, lang: table.lang })], { type: "application/pdf" }),
    pages: pictures.map((p) => new Blob([p.jpeg], { type: "image/jpeg" })),
  };
}
