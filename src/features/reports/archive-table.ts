// The archive's list as a table to export (Excel, Word, PDF; Yasser, 23 December 2026). Pure, tested in
// tests/unit/report-archive.test.ts.
import { sizeText } from "@/features/attachments";
import type { User } from "@/shared/api/types";
import { arN, enN, W } from "@/shared/lib/count-words";
import type { ExportTable } from "@/shared/lib/export-table";
import type { Fmt } from "@/shared/lib/format";
import { today } from "@/shared/lib/utils";
import { formatLabel } from "./rules";
import type { ArchivedReport } from "./types";

/** The reports as they are listed (the search and the year already applied), one row each. */
export function archiveTable(reports: ArchivedReport[], people: Map<number, User>, { tr, lang, dateTime }: Pick<Fmt, "tr" | "lang" | "dateTime">, now = new Date()): ExportTable {
  const nameOf = (id: number) => {
    const u = people.get(id);
    return u ? (lang === "en" && u.name_en ? u.name_en : u.name) : "-";
  };
  const n = reports.length;
  return {
    title: tr("أرشيف التقارير", "Reports archive"),
    note: tr(`${arN(n, W.report)}، صُدّرت ${dateTime(now.toISOString())}`, `${enN(n, W.report)}, exported ${dateTime(now.toISOString())}`),
    lang,
    columns: [
      { label: tr("عنوان التقرير", "Report title"), width: 38 },
      { label: tr("تاريخ التقرير", "Report date"), width: 22 },
      { label: tr("رفعه", "Added by"), width: 22 },
      { label: tr("أُضيف في", "Added on"), width: 22 },
      { label: tr("النوع", "Type"), width: 9 },
      { label: tr("الحجم", "Size"), width: 11 },
      { label: tr("اسم الملف", "File name"), width: 32 },
    ],
    rows: reports.map((r) => [r.title, { day: r.report_date }, nameOf(r.uploaded_by), { day: today(0, new Date(r.created_at)) }, formatLabel(r.file), sizeText(r.file.size, lang), r.file.name]),
  };
}
