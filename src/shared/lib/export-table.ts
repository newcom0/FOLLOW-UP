// A table as an Excel sheet or a Word document, made in the browser with no library: both are zips of XML files
// (./zip.ts). Right to left when the page is Arabic. The PDF is the browser's own print window (./print-table.ts). Pure
// functions, tested in tests/unit/export-table.test.ts.
import type { Lang } from "./format";
import { zip } from "./zip";

/** A day ("YYYY-MM-DD"): a real date in Excel, so it sorts and filters; written out in words elsewhere. */
export interface DayCell {
  day: string;
}
export type ExportCell = string | number | DayCell;

export interface ExportTable {
  /** The document's heading, the sheet's name and the start of the file's name. */
  title: string;
  /** A line under the heading (Word and PDF): when it was made, how many. */
  note: string;
  lang: Lang;
  /** `width`: how wide the column is next to the others, about the letters it holds. */
  columns: { label: string; width: number }[];
  rows: ExportCell[][];
}

export const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
export const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const OFFICE = "http://schemas.openxmlformats.org";

/** The characters XML allows: not most control codes, nor half an emoji. One wrong character makes Office refuse the whole file. */
const allowed = (char: string) => {
  const c = char.codePointAt(0)!;
  return c === 9 || c === 10 || c === 13 || (c >= 0x20 && c <= 0xd7ff) || (c >= 0xe000 && c <= 0xfffd) || c >= 0x10000;
};

/** Text inside XML. */
export const xmlText = (s: string) => Array.from(s).filter(allowed).join("").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const isDay = (c: ExportCell): c is DayCell => typeof c === "object";

/** A cell as words, for Word and the PDF: a day is written out ("21 كانون الأول 2026"). */
export function cellText(cell: ExportCell, lang: Lang) {
  if (!isDay(cell)) return String(cell);
  return new Date(`${cell.day}T00:00:00`).toLocaleDateString(lang === "ar" ? "ar-IQ-u-nu-latn" : "en-GB", { day: "numeric", month: "long", year: "numeric" });
}

/** "أرشيف التقارير" → "أرشيف-التقارير-2026-12-23": a file name every system takes. */
export const exportFileName = (title: string, day: string) => `${title.replace(/[\\/:*?"<>|\s]+/g, "-").replace(/^-+|-+$/g, "")}-${day}`;

// ---- Excel ----

/** 0 → "A", 26 → "AA". */
export function columnName(i: number): string {
  return i < 26 ? String.fromCharCode(65 + i) : columnName(Math.floor(i / 26) - 1) + String.fromCharCode(65 + (i % 26));
}

/** Excel counts days from 30 December 1899. */
export const excelDay = (day: string) => Math.round((Date.parse(`${day}T00:00:00Z`) - Date.UTC(1899, 11, 30)) / 86_400_000);

/** A sheet's name: at most 31 letters, without the signs Excel refuses. */
const sheetName = (title: string) => title.replace(/[[\]:*?/\\]/g, " ").trim().slice(0, 31).replace(/^'+|'+$/g, "") || "Sheet1";

/** The looks a cell can have (their places in `cellXfs` below). */
const LOOK = { text: 0, head: 1, day: 2 };

/** Every cell starts on the page's own side, so an English name in an Arabic sheet stays in its column's line. */
const xlsxStyles = (side: "left" | "right") => `${XML}<styleSheet xmlns="${OFFICE}/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="yyyy\\-mm\\-dd"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Arial"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Arial"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF7C0E44"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color rgb="FFE9E3DE"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="${side}" vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="${side}" vertical="center"/></xf><xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="${side}" vertical="center"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

/**
 * The table as an .xlsx file: one sheet, the columns' names in a row that stays in place while scrolling, filters the
 * list and is printed on every page, days as real dates. Words are stored as text, so none is ever run as a formula.
 */
export function toXlsx({ title, lang, columns, rows }: ExportTable) {
  // Every text once, in one list the cells point to: phones' viewers don't show text written straight in a cell.
  const texts = new Map<string, number>();
  let uses = 0;
  const textId = (s: string) => {
    uses++;
    if (!texts.has(s)) texts.set(s, texts.size);
    return texts.get(s)!;
  };
  const cell = (c: ExportCell, x: number, y: number, look = LOOK.text) => {
    const ref = `${columnName(x)}${y}`;
    if (isDay(c)) return `<c r="${ref}" s="${LOOK.day}"><v>${excelDay(c.day)}</v></c>`;
    if (typeof c === "number") return `<c r="${ref}" s="${look}"><v>${c}</v></c>`;
    return `<c r="${ref}" s="${look}" t="s"><v>${textId(c)}</v></c>`;
  };
  const head = `<row r="1" ht="24" customHeight="1">${columns.map((c, x) => cell(c.label, x, 1, LOOK.head)).join("")}</row>`;
  const body = rows.map((r, i) => `<row r="${i + 2}">${r.map((c, x) => cell(c, x, i + 2)).join("")}</row>`).join("");
  const area = `A1:${columnName(columns.length - 1)}${rows.length + 1}`;
  const rtl = lang === "ar" ? ' rightToLeft="1"' : "";
  const name = sheetName(title);

  const sheet = `${XML}<worksheet xmlns="${OFFICE}/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="${area}"/><sheetViews><sheetView${rtl} tabSelected="1" workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="18"/><cols>${columns
    .map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.width}" customWidth="1"/>`)
    .join("")}</cols><sheetData>${head}${body}</sheetData><autoFilter ref="${area}"/><pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToHeight="0"/></worksheet>`;

  return zip({
    "[Content_Types].xml": `${XML}<Types xmlns="${OFFICE}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/></Types>`,
    "_rels/.rels": `${XML}<Relationships xmlns="${OFFICE}/package/2006/relationships"><Relationship Id="rId1" Type="${OFFICE}/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    "xl/workbook.xml": `${XML}<workbook xmlns="${OFFICE}/spreadsheetml/2006/main" xmlns:r="${OFFICE}/officeDocument/2006/relationships"><sheets><sheet name="${xmlText(name)}" sheetId="1" r:id="rId1"/></sheets><definedNames><definedName name="_xlnm.Print_Titles" localSheetId="0">${xmlText(`'${name.replace(/'/g, "''")}'!$1:$1`)}</definedName></definedNames></workbook>`,
    "xl/_rels/workbook.xml.rels": `${XML}<Relationships xmlns="${OFFICE}/package/2006/relationships"><Relationship Id="rId1" Type="${OFFICE}/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${OFFICE}/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId3" Type="${OFFICE}/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/></Relationships>`,
    "xl/worksheets/sheet1.xml": sheet,
    "xl/styles.xml": xlsxStyles(lang === "ar" ? "right" : "left"),
    "xl/sharedStrings.xml": `${XML}<sst xmlns="${OFFICE}/spreadsheetml/2006/main" count="${uses}" uniqueCount="${texts.size}">${[...texts.keys()].map((s) => `<si><t xml:space="preserve">${xmlText(s)}</t></si>`).join("")}</sst>`,
  });
}

// ---- Word ----

const ARABIC = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/;

/** Words in one look. Arabic words are marked as such, or Word gives them the wrong size and turns "(…)" around. */
function run(text: string, look: { size: number; bold?: boolean; color?: string }) {
  const { size, bold, color } = look;
  return `<w:r><w:rPr>${bold ? "<w:b/><w:bCs/>" : ""}${color ? `<w:color w:val="${color}"/>` : ""}<w:sz w:val="${size}"/><w:szCs w:val="${size}"/>${ARABIC.test(text) ? "<w:rtl/>" : ""}</w:rPr><w:t xml:space="preserve">${xmlText(text)}</w:t></w:r>`;
}

/** The table as a .docx file: an A4 page on its side with the title, the note, and the table (its first row is repeated on every page). */
export function toDocx({ title, note, lang, columns, rows }: ExportTable) {
  const rtl = lang === "ar";
  const bidi = rtl ? "<w:bidi/>" : "";
  const PAGE = 16838 - 2 * 850; // A4 on its side, less the two margins (in twentieths of a point)
  const total = columns.reduce((n, c) => n + c.width, 0);
  const widths = columns.map((c) => Math.floor((c.width / total) * PAGE));
  const line = (side: string) => `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="D8CFC8"/>`;
  const cell = (text: string, x: number, head: boolean) =>
    `<w:tc><w:tcPr><w:tcW w:w="${widths[x]}" w:type="dxa"/>${head ? '<w:shd w:val="clear" w:color="auto" w:fill="7C0E44"/>' : ""}<w:vAlign w:val="center"/></w:tcPr><w:p><w:pPr>${bidi}<w:spacing w:before="50" w:after="50"/></w:pPr>${run(text, head ? { size: 20, bold: true, color: "FFFFFF" } : { size: 20 })}</w:p></w:tc>`;

  const head = `<w:tr><w:trPr><w:cantSplit/><w:tblHeader/></w:trPr>${columns.map((c, x) => cell(c.label, x, true)).join("")}</w:tr>`;
  const body = rows.map((r) => `<w:tr><w:trPr><w:cantSplit/></w:trPr>${r.map((c, x) => cell(cellText(c, lang), x, false)).join("")}</w:tr>`).join("");
  const table = `<w:tbl><w:tblPr>${rtl ? "<w:bidiVisual/>" : ""}<w:tblW w:w="${widths.reduce((a, b) => a + b, 0)}" w:type="dxa"/><w:tblBorders>${["top", "left", "bottom", "right", "insideH", "insideV"].map(line).join("")}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="100" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join("")}</w:tblGrid>${head}${body}</w:tbl>`;

  return zip({
    "[Content_Types].xml": `${XML}<Types xmlns="${OFFICE}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`,
    "_rels/.rels": `${XML}<Relationships xmlns="${OFFICE}/package/2006/relationships"><Relationship Id="rId1" Type="${OFFICE}/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
    "word/_rels/document.xml.rels": `${XML}<Relationships xmlns="${OFFICE}/package/2006/relationships"><Relationship Id="rId1" Type="${OFFICE}/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    "word/styles.xml": `${XML}<w:styles xmlns:w="${OFFICE}/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:eastAsia="Arial" w:cs="Arial"/><w:lang w:val="en-GB" w:bidi="ar-IQ"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="0" w:after="60"/><w:outlineLvl w:val="0"/></w:pPr></w:style></w:styles>`,
    "word/document.xml": `${XML}<w:document xmlns:w="${OFFICE}/wordprocessingml/2006/main"><w:body><w:p><w:pPr><w:pStyle w:val="Heading1"/>${bidi}</w:pPr>${run(title, { size: 36, bold: true, color: "7C0E44" })}</w:p><w:p><w:pPr>${bidi}<w:spacing w:after="200"/></w:pPr>${run(note, { size: 20, color: "6B5560" })}</w:p>${table}<w:p><w:pPr>${bidi}</w:pPr></w:p><w:sectPr><w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/><w:pgMar w:top="850" w:right="850" w:bottom="850" w:left="850" w:header="400" w:footer="400" w:gutter="0"/>${bidi}</w:sectPr></w:body></w:document>`,
  });
}
