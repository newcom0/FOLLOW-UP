// A small PDF writer: a document whose pages are pictures. The site draws an exported table on a canvas, where the
// browser joins Arabic letters rightly, and puts each page's picture here, so no library is needed. The words in it
// can't be selected; "Print" keeps the way that has real text (./print-table.ts). Pure, tested in
// tests/unit/table-pdf.test.ts.
import type { Lang } from "./format";

/** One page's picture: a JPEG, which a PDF holds as it is, and its size in pixels. */
export interface PdfPicture {
  jpeg: Uint8Array<ArrayBuffer>;
  width: number;
  height: number;
}

/** A4 on its side, in points (72 to an inch), the PDF's own measure. */
export const A4_SIDE = { width: 842, height: 595 };

/** Words outside a page (the title) in the one way every PDF program reads Arabic: UTF-16, written as hex. */
const pdfText = (s: string) =>
  `<FEFF${Array.from({ length: s.length }, (_, i) => s.charCodeAt(i).toString(16).padStart(4, "0")).join("").toUpperCase()}>`;

/** The pages, one picture filling each, as the bytes of a .pdf. */
export function pdfOfPictures(pages: PdfPicture[], { title, lang }: { title: string; lang: Lang }): Uint8Array<ArrayBuffer> {
  const text = new TextEncoder();
  const parts: Uint8Array[] = [];
  const starts: number[] = [];
  let size = 0;
  const add = (part: string | Uint8Array) => {
    const bytes = typeof part === "string" ? text.encode(part) : part;
    parts.push(bytes);
    size += bytes.length;
  };
  /** The next numbered object. Where each one starts is written in the list at the end, so a program can jump to it. */
  const object = (head: string, stream?: Uint8Array) => {
    starts.push(size);
    add(`${starts.length} 0 obj\n${head}\n`);
    if (stream) {
      add("stream\n");
      add(stream);
      add("\nendstream\n");
    }
    add("endobj\n");
  };

  const { width, height } = A4_SIDE;
  // Objects 1, 2 and 3 are the document's own; then three for each page: the page, what it draws, its picture.
  const pageNo = (i: number) => 4 + 3 * i;
  add("%PDF-1.4\n%");
  add(new Uint8Array([0xe2, 0xe3, 0xcf, 0xd3, 0x0a])); // tells programs that copy files that this one isn't text
  object(`<< /Type /Catalog /Pages 2 0 R /Lang (${lang}) /ViewerPreferences << /DisplayDocTitle true /Direction /${lang === "ar" ? "R2L" : "L2R"} >> >>`);
  object(`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${pageNo(i)} 0 R`).join(" ")}] /MediaBox [0 0 ${width} ${height}] >>`);
  object(`<< /Title ${pdfText(title)} >>`);
  pages.forEach((p, i) => {
    const draw = text.encode(`q ${width} 0 0 ${height} 0 0 cm /Page Do Q`);
    object(`<< /Type /Page /Parent 2 0 R /Resources << /XObject << /Page ${pageNo(i) + 2} 0 R >> >> /Contents ${pageNo(i) + 1} 0 R >>`);
    object(`<< /Length ${draw.length} >>`, draw);
    object(`<< /Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>`, p.jpeg);
  });

  const list = size;
  add(`xref\n0 ${starts.length + 1}\n0000000000 65535 f \n${starts.map((at) => `${String(at).padStart(10, "0")} 00000 n \n`).join("")}`);
  add(`trailer\n<< /Size ${starts.length + 1} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${list}\n%%EOF\n`);

  const out = new Uint8Array(size);
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}
