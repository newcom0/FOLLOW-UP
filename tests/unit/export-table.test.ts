// "Export" as Excel and Word (Yasser, 23 December 2026): the files are made in the browser without a library, so these
// tests read them back: a right zip, right XML, the words, the days and the direction. They were also opened in the
// real Excel and Word when they were made.
import { inflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { cellText, columnName, excelDay, exportFileName, toDocx, toXlsx, xmlText, type ExportTable } from "@/shared/lib/export-table";
import { crc32, zip } from "@/shared/lib/zip";

/** Reads a zip back the way programs do: from the list at its end. */
function unzip(bytes: Uint8Array) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const end = bytes.length - 22;
  expect(v.getUint32(end, true)).toBe(0x06054b50);
  const files: Record<string, string> = {};
  let o = v.getUint32(end + 16, true);
  for (let i = 0; i < v.getUint16(end + 10, true); i++) {
    expect(v.getUint32(o, true)).toBe(0x02014b50);
    const size = v.getUint32(o + 20, true);
    const nameLength = v.getUint16(o + 28, true);
    const at = v.getUint32(o + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(o + 46, o + 46 + nameLength));
    expect(v.getUint32(at, true)).toBe(0x04034b50);
    const start = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true);
    const raw = bytes.subarray(start, start + size);
    const data = v.getUint16(o + 10, true) === 8 ? inflateRawSync(raw) : raw;
    expect(crc32(data)).toBe(v.getUint32(o + 16, true));
    files[name] = new TextDecoder().decode(data);
    o += 46 + nameLength + v.getUint16(o + 30, true) + v.getUint16(o + 32, true);
  }
  return files;
}

/** Every tag that opens closes, in order: XML that Office can read. */
function balanced(xml: string) {
  const open: string[] = [];
  for (const [, close, name, self] of xml.matchAll(/<(\/?)([a-zA-Z][\w:]*)[^>]*?(\/?)>/g)) {
    if (self) continue;
    if (close) expect(open.pop()).toBe(name);
    else open.push(name);
  }
  expect(open).toEqual([]);
}

const table: ExportTable = {
  title: "أرشيف التقارير",
  note: "تقريران",
  lang: "ar",
  columns: [
    { label: "العنوان", width: 30 },
    { label: "التاريخ", width: 15 },
    { label: "العدد", width: 10 },
  ],
  rows: [
    ["ملخص <الأسبوع> & \"غيره\"", { day: "2026-12-21" }, 3],
    ["=1+1", { day: "2026-01-01" }, 0],
  ],
};

describe("the zip", () => {
  it("the checksum is the standard one, and the files come back as they went in", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
    const files = { "a.xml": "<a/>", "folder/ملف.txt": "نص عربي", empty: "" };
    expect(unzip(zip(files))).toEqual(files);
  });
});

describe("Excel", () => {
  const files = unzip(toXlsx(table));
  const sheet = files["xl/worksheets/sheet1.xml"];

  it("has the parts Excel needs, the list of types first, each right XML", () => {
    expect(Object.keys(files)).toEqual(["[Content_Types].xml", "_rels/.rels", "xl/workbook.xml", "xl/_rels/workbook.xml.rels", "xl/worksheets/sheet1.xml", "xl/styles.xml", "xl/sharedStrings.xml"]);
    Object.values(files).forEach(balanced);
    expect(files["xl/workbook.xml"]).toContain('<sheet name="أرشيف التقارير"');
    expect(files["xl/workbook.xml"]).toContain("'أرشيف التقارير'!$1:$1</definedName>"); // on every printed page
  });

  it("right to left in Arabic, left to right in English; the first row stays and filters", () => {
    expect(sheet).toContain('rightToLeft="1"');
    expect(sheet).toContain('state="frozen"');
    expect(sheet).toContain('<autoFilter ref="A1:C3"/>');
    expect(unzip(toXlsx({ ...table, lang: "en" }))["xl/worksheets/sheet1.xml"]).not.toContain("rightToLeft");
  });

  it("days are real dates, numbers are numbers, and words are text, never a formula", () => {
    expect(excelDay("1900-03-01")).toBe(61);
    expect(excelDay("2026-12-21")).toBe(46377);
    expect(sheet).toContain('<c r="B2" s="2"><v>46377</v></c>');
    expect(sheet).toContain('<c r="C2" s="0"><v>3</v></c>');
    expect(sheet).not.toContain("<f>");
    const texts = [...files["xl/sharedStrings.xml"].matchAll(/<t xml:space="preserve">([^<]*)<\/t>/g)].map((m) => m[1]);
    expect(texts).toEqual(["العنوان", "التاريخ", "العدد", "ملخص &lt;الأسبوع&gt; &amp; &quot;غيره&quot;", "=1+1"]);
    expect(sheet).toContain('<c r="A3" s="0" t="s"><v>4</v></c>');
  });

  it("a title Excel refuses as a sheet's name is made to fit", () => {
    const long = unzip(toXlsx({ ...table, title: "a/b:c*d?[e]\\ and a very long title that goes on" }))["xl/workbook.xml"];
    const name = /<sheet name="([^"]*)"/.exec(long)![1];
    expect(name.length).toBeLessThanOrEqual(31);
    expect(name).not.toMatch(/[[\]:*?/\\]/);
  });

  it("columns after Z", () => {
    expect([0, 25, 26, 51, 52, 701, 702].map(columnName)).toEqual(["A", "Z", "AA", "AZ", "BA", "ZZ", "AAA"]);
  });
});

describe("Word", () => {
  const files = unzip(toDocx(table));
  const doc = files["word/document.xml"];

  it("has the parts Word needs, each right XML", () => {
    expect(Object.keys(files)).toEqual(["[Content_Types].xml", "_rels/.rels", "word/_rels/document.xml.rels", "word/styles.xml", "word/document.xml"]);
    Object.values(files).forEach(balanced);
  });

  it("the title, the note, the names repeated on every page, and a row each", () => {
    for (const s of ["أرشيف التقارير", "تقريران", "ملخص &lt;الأسبوع&gt; &amp; &quot;غيره&quot;", "21 كانون الأول 2026"]) expect(doc).toContain(`${s}</w:t>`);
    expect(doc.match(/<w:tblHeader\/>/g)).toHaveLength(1);
    expect(doc.match(/<w:tr>/g)).toHaveLength(3);
  });

  it("right to left in Arabic only, and only Arabic words are marked so", () => {
    expect(doc).toContain("<w:bidiVisual/>");
    expect(doc).toMatch(/<w:rtl\/><\/w:rPr><w:t xml:space="preserve">العنوان/);
    expect(doc).toMatch(/<w:szCs w:val="20"\/><\/w:rPr><w:t xml:space="preserve">=1\+1/);
    const en = unzip(toDocx({ ...table, lang: "en", title: "Reports", note: "2 reports" }))["word/document.xml"];
    expect(en).not.toContain("bidi");
    expect(en).toContain("21 December 2026</w:t>");
  });
});

describe("text and names", () => {
  it("characters XML refuses are left out; the rest is kept, emojis too", () => {
    expect(xmlText("a\u0000b\u000bc\ud800d 🍎\n<x>")).toBe("abcd 🍎\n&lt;x&gt;");
  });

  it("a day is written out in the page's language", () => {
    expect(cellText({ day: "2026-12-21" }, "ar")).toBe("21 كانون الأول 2026");
    expect(cellText({ day: "2026-12-21" }, "en")).toBe("21 December 2026");
    expect(cellText(5, "ar")).toBe("5");
  });

  it("the file's name works on every system", () => {
    expect(exportFileName("أرشيف التقارير", "2026-12-23")).toBe("أرشيف-التقارير-2026-12-23");
    expect(exportFileName(" a/b: c? ", "2026-12-23")).toBe("a-b-c-2026-12-23");
  });
});
