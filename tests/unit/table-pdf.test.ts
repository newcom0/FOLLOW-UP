// The PDF window and "Export" → PDF (24 December 2026). The file is made in the browser without a library, so these
// tests read it back the way a PDF program does: from the list at its end, to each object, to each page's picture. The
// drawing itself needs a browser: tests/e2e/report-archive.spec.ts.
import { describe, expect, it } from "vitest";
import { isPdf } from "@/features/attachments/rules";
import { A4_SIDE, pdfOfPictures } from "@/shared/lib/pdf-file";
import { fetchPdf, looksLikePdf, NotAPdf } from "@/shared/lib/pdf-read";
import { columnWidths, pagesOf, wrapText } from "@/shared/lib/table-pdf";

const latin = (bytes: Uint8Array) => Buffer.from(bytes).toString("latin1");

/** Every numbered object of a PDF, found through the list at its end (not by searching for it). */
function objects(bytes: Uint8Array) {
  const all = latin(bytes);
  const listAt = Number(/startxref\n(\d+)\n%%EOF\n$/.exec(all)![1]);
  expect(all.slice(listAt, listAt + 5)).toBe("xref\n");
  const count = Number(/^xref\n0 (\d+)\n/.exec(all.slice(listAt))![1]);
  const lines = all.slice(all.indexOf("\n", listAt + 5) + 1);
  const found: string[] = [""];
  for (let n = 1; n < count; n++) {
    const line = lines.slice(n * 20, n * 20 + 20); // each line of the list is 20 bytes, no more, no less
    expect(line).toMatch(/^\d{10} 00000 n \n$/);
    const at = Number(line.slice(0, 10));
    expect(all.slice(at).startsWith(`${n} 0 obj\n`)).toBe(true);
    found.push(all.slice(at, all.indexOf("\nendobj\n", at)));
  }
  return found;
}

describe("the PDF writer", () => {
  // Not real pictures, but with the bytes that could break a file written carelessly.
  const first = new Uint8Array([0xff, 0xd8, 0, 10, 13, 0x25, 0x50, 0xff, 0xd9]);
  const second = new Uint8Array([0xff, 0xd8, 1, 2, 3, 0xff, 0xd9]);
  const file = pdfOfPictures([{ jpeg: first, width: 20, height: 10 }, { jpeg: second, width: 30, height: 15 }], { title: "أرشيف", lang: "ar" });

  it("is a PDF whose list leads to every object", () => {
    expect(looksLikePdf(file)).toBe(true);
    expect(objects(file)).toHaveLength(1 + 3 + 2 * 3);
  });

  it("has one page for each picture, on A4 on its side, with the picture's own bytes", () => {
    const all = objects(file);
    expect(all[2]).toContain("/Count 2 /Kids [4 0 R 7 0 R]");
    expect(all[2]).toContain(`/MediaBox [0 0 ${A4_SIDE.width} ${A4_SIDE.height}]`);
    for (const [page, picture, w, h] of [[4, first, 20, 10], [7, second, 30, 15]] as const) {
      expect(all[page]).toContain(`/XObject << /Page ${page + 2} 0 R >>`);
      expect(all[page]).toContain(`/Contents ${page + 1} 0 R`);
      expect(all[page + 1]).toContain(`${A4_SIDE.width} 0 0 ${A4_SIDE.height} 0 0 cm`); // it fills the page
      expect(all[page + 2]).toContain(`/Width ${w} /Height ${h}`);
      expect(all[page + 2]).toContain(`/Length ${picture.length} >>\nstream\n${latin(picture)}\nendstream`);
    }
  });

  it("says its title and language: Arabic opens right to left", () => {
    const all = objects(file);
    expect(all[3]).toContain("/Title <FEFF06230631063406CC0641>".replace("06CC", "064A")); // أرشيف
    expect(all[1]).toContain("/Lang (ar)");
    expect(all[1]).toContain("/Direction /R2L");
    expect(objects(pdfOfPictures([], { title: "x", lang: "en" }))[1]).toContain("/Direction /L2R");
  });
});

describe("the table on its pages", () => {
  it("shares the width as asked, but never makes a column narrower than its name", () => {
    expect(columnWidths([1, 3], [10, 10], 100)).toEqual([25, 75]);
    const widths = columnWidths([1, 9, 10], [30, 10, 10], 100);
    expect(widths[0]).toBe(30);
    expect(widths.reduce((a, b) => a + b)).toBeCloseTo(100);
    expect(widths[2] / widths[1]).toBeCloseTo(10 / 9);
    // One made wider can push another under its least: both keep it.
    expect(columnWidths([1, 3, 16], [40, 14, 10], 100)).toEqual([40, 14, 46]);
    // No room for all the names: smaller, still within the page.
    expect(columnWidths([1, 1], [100, 300], 200)).toEqual([50, 150]);
  });

  it("breaks a text between words, and a word only when it is wider than the line", () => {
    const width = (s: string) => Array.from(s).length;
    expect(wrapText("one two three", 7, width)).toEqual(["one two", "three"]);
    expect(wrapText("a-very-long-name.pdf", 8, width)).toEqual(["a-very-l", "ong-name", ".pdf"]);
    expect(wrapText("see abcdefghij now", 6, width)).toEqual(["see", "abcdef", "ghij", "now"]);
    expect(wrapText("  ", 5, width)).toEqual([""]); // an empty cell is still one line high
    expect(wrapText("😀😀😀", 2, width)).toEqual(["😀😀", "😀"]); // never half an emoji
  });

  it("never cuts a row in two, and the first page has less room", () => {
    expect(pagesOf([10, 10, 10, 10, 10], 25, 30)).toEqual([[0, 2], [2, 5]]);
    expect(pagesOf([10, 10], 100, 100)).toEqual([[0, 2]]);
    expect(pagesOf([], 100, 100)).toEqual([[0, 0]]);
    expect(pagesOf([50, 10], 20, 30)).toEqual([[0, 1], [1, 2]]); // higher than a page: alone on its own
  });
});

describe("a PDF someone uploaded", () => {
  it("is known by its type or its name", () => {
    expect(isPdf({ name: "a.pdf", mime: "application/pdf" })).toBe(true);
    expect(isPdf({ name: "A.PDF", mime: "application/octet-stream" })).toBe(true);
    expect(isPdf({ name: "scan", mime: "application/pdf" })).toBe(true);
    expect(isPdf({ name: "a.pdf.zip", mime: "application/zip" })).toBe(false);
    expect(isPdf({ name: "pdf", mime: "" })).toBe(false);
  });

  it("is shown only when its bytes are a PDF's, and always as one", async () => {
    const link = (text: string) => `data:text/html;base64,${Buffer.from(text).toString("base64")}`;
    expect(looksLikePdf(Buffer.from("\ufeff%PDF-1.7"))).toBe(true); // a few bytes before it are allowed
    expect(looksLikePdf(Buffer.from("%PD"))).toBe(false);
    expect(looksLikePdf(Buffer.from(`${" ".repeat(2000)}%PDF-1.7`))).toBe(false);
    const shown = await fetchPdf(link("%PDF-1.4 and the rest"));
    expect(shown.type).toBe("application/pdf");
    expect(await shown.text()).toBe("%PDF-1.4 and the rest");
    await expect(fetchPdf(link("<script>alert(1)</script>"))).rejects.toBeInstanceOf(NotAPdf);
  });
});
