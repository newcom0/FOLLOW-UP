// A table on paper. A browser has a print window; a phone prints from the app that shows the file, so the table's PDF
// (./table-pdf.ts, the same one that is downloaded) opens there, and its menu has "Print".
import { done, said, working } from "@/shared/phone/ask";
import { openOrSave } from "@/shared/phone/save";
import type { ExportTable } from "./export-table";
import { tablePdf } from "./table-pdf";

export function printTable(table: ExportTable, fileName: string) {
  const stop = new AbortController();
  const sheet = working(said("جارٍ تجهيز الصفحات…", "Preparing the pages…"), undefined, () => stop.abort());
  void tablePdf(table, stop.signal)
    .finally(() => sheet.close())
    .then(({ file }) => openOrSave(file, `${fileName}.pdf`))
    .catch(() => stop.signal.aborted || done(said("تعذّر تجهيز الصفحات. حاول مرة أخرى.", "The pages couldn't be prepared. Please try again."), "danger"));
}
