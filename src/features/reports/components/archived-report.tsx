import { Download, FileText, RotateCcw, Trash2 } from "lucide-react";
import { useState } from "react";
import { FileLink, sizeText } from "@/features/attachments";
import type { User } from "@/shared/api/types";
import { arN, enN, G } from "@/shared/lib/count-words";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { cn } from "@/shared/lib/utils";
import { Button, errorText, useToast } from "@/shared/ui";
import { reportsApi } from "../api";
import { canRemoveArchivedReport, canRestoreArchivedReport, daysLeft, DELETED_REPORT_DAYS, downloadHref, formatLabel, opensInBrowser } from "../rules";
import type { ArchivedReport } from "../types";

/**
 * One report of the archive in its window (the Nodes design): when it is about, who added it, and what may be done with
 * it: read (a PDF; a browser can't show Excel or Word), download, delete; or, when it is among the deleted ones, bring it back. `onMoved`: it left where it was.
 */
export function ArchivedReportView({ report: r, people, onMoved }: { report: ArchivedReport; people: Map<number, User>; onMoved: () => void }) {
  const { tr, lang, day } = useFmt();
  const user = useUser();
  const toast = useToast();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const deleted = !!r.deleted_at;
  const opens = opensInBrowser(r.file);
  const left = deleted ? daysLeft(r.deleted_at!) : 0;
  const nameOf = (id?: number | null) => {
    const u = id ? people.get(id) : undefined;
    return u ? (lang === "en" && u.name_en ? u.name_en : u.name) : "-";
  };

  const save = async (work: () => Promise<unknown>, said: string) => {
    setBusy(true);
    try {
      await work();
      toast(said);
      onMoved();
    } catch (e) {
      toast(errorText(e, tr), "danger");
      setBusy(false);
    }
  };

  const facts = [
    { k: tr("تاريخ التقرير", "Report date"), v: day(r.report_date) },
    { k: tr("أضافه", "Added by"), v: nameOf(r.uploaded_by) },
    { k: tr("الملف", "File"), v: `${formatLabel(r.file)}، ${sizeText(r.file.size, lang)}` },
    ...(deleted ? [{ k: tr("حُذف", "Deleted"), v: `${day(r.deleted_at!.slice(0, 10))}، ${nameOf(r.deleted_by ?? r.uploaded_by)}` }] : []),
  ];
  return (
    <div className="flex flex-col gap-4">
      <dl className="flex flex-col divide-y divide-line text-sm">
        {facts.map((f) => (
          <div key={f.k} className="flex justify-between gap-4 py-2">
            <dt className="text-muted">{f.k}</dt>
            <dd className="text-end font-medium">{lang === "en" ? f.v.replaceAll("،", ",") : f.v}</dd>
          </div>
        ))}
      </dl>
      {deleted && (
        <p className={cn("text-sm", left <= 7 ? "font-medium text-danger" : "text-muted")}>{tr(`يُحذف نهائياً بعد ${arN(left, G.day)}.`, `Deleted for good in ${enN(left, G.day)}.`)}</p>
      )}
      <div className="flex flex-wrap gap-2">
        {opens && (
          <FileLink file={{ ...r.file, mime: "application/pdf" }} url={downloadHref(r.file.url)} heading={r.title} className="inline-flex h-10 items-center gap-2 rounded-full bg-accent px-4 text-sm font-medium text-on-accent hover:bg-accent-hover">
            <FileText size={15} aria-hidden="true" />
            {tr("افتح التقرير", "Open the report")}
          </FileLink>
        )}
        <a
          href={downloadHref(r.file.url)}
          download={r.file.name}
          className={cn("inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm font-medium", opens ? "border border-line hover:bg-chip" : "bg-accent text-on-accent hover:bg-accent-hover")}
        >
          <Download size={15} aria-hidden="true" />
          {tr("نزّله", "Download")}
        </a>
        {deleted && canRestoreArchivedReport(user, r) && (
          <Button variant="secondary" disabled={busy} onClick={() => save(() => reportsApi.restoreReport(r.id), tr("أُعيد التقرير إلى الأرشيف.", "Report restored to the archive."))}>
            <RotateCcw size={15} aria-hidden="true" />
            {tr("أعده إلى الأرشيف", "Put it back")}
          </Button>
        )}
        {!deleted && canRemoveArchivedReport(user, r) && !asking && (
          <Button variant="ghost" onClick={() => setAsking(true)}>
            <Trash2 size={15} aria-hidden="true" />
            {tr("احذفه", "Delete")}
          </Button>
        )}
      </div>
      {asking && (
        <div role="group" aria-label={tr("تأكيد الحذف", "Confirm deleting")} className="flex flex-col gap-3 border-t border-line pt-4">
          <p className="text-sm">{tr(`يبقى التقرير في «المحذوفة» ${DELETED_REPORT_DAYS} يوماً، وتستطيع إعادته منها قبل أن يُحذف نهائياً.`, `It stays under “Deleted” for ${DELETED_REPORT_DAYS} days, and you can put it back before it is gone for good.`)}</p>
          <div className="flex flex-wrap gap-2">
            <Button disabled={busy} className="bg-danger text-white hover:bg-danger/90" onClick={() => save(() => reportsApi.removeFromArchive(r.id), tr("نُقل التقرير إلى المحذوفة.", "Moved to the deleted reports."))}>
              {tr("نعم، احذفه", "Yes, delete it")}
            </Button>
            <Button variant="secondary" onClick={() => setAsking(false)}>
              {tr("لا، أبقه", "No, keep it")}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
