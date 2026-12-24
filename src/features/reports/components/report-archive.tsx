import { ArrowRight, Download, FileSpreadsheet, FileText, RotateCcw, Search, Trash2, Upload, X } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { sizeText } from "@/features/attachments";
import { ApiError } from "@/shared/api";
import type { User } from "@/shared/api/types";
import { G, arN, enN } from "@/shared/lib/count-words";
import { useFmt } from "@/shared/lib/i18n";
import { usePasteFiles } from "@/shared/lib/paste-files";
import { useQueryParam } from "@/shared/lib/query-param";
import { useUser } from "@/shared/lib/session";
import { useLoad } from "@/shared/lib/use-load";
import { cn, matches, today as todayIso } from "@/shared/lib/utils";
import { Button, Empty, ErrorBox, Field, ExportButton, Input, LoadingBlock, Select, Skeleton, errorText, useToast, usePaged } from "@/shared/ui";
import { reportsApi } from "../api";
import { archiveTable } from "../archive-table";
import { ARCHIVE_TITLE_MAX, DELETED_REPORT_DAYS, REPORT_ACCEPT, canAddArchivedReport, canRemoveArchivedReport, daysLeft, downloadHref, formatLabel, opensInBrowser, reportDateProblem, reportFormat } from "../rules";
import type { ArchivedReport } from "../types";

/** The largest report file the real server takes (the same as any attached file). */
const MAX_REPORT_BYTES = 50 * 1024 * 1024;

/** Each kind of file has its own colour and picture (its name is written too, so the colour is never the only sign). */
const FORMAT_TONE = {
  pdf: "border-danger/25 bg-danger-soft text-danger",
  excel: "border-(--st-done-ink)/25 bg-(--st-done) text-(--st-done-ink)",
  word: "border-(--st-testing-ink)/25 bg-(--st-testing) text-(--st-testing-ink)",
} as const;

/** A report's picture in the lists: a sheet for Excel, a page for the others. */
function ReportIcon({ file, faded }: { file: ArchivedReport["file"]; faded?: boolean }) {
  const format = reportFormat(file);
  const Icon = format === "excel" ? FileSpreadsheet : FileText;
  return (
    <span aria-hidden="true" className={cn("grid size-10 shrink-0 place-items-center rounded-lg border", faded || !format ? "border-line bg-card-2 text-muted" : FORMAT_TONE[format])}>
      <Icon size={18} />
    </span>
  );
}

/**
 * A report's title, whose link covers the whole row: a PDF opens in a new tab; an Excel or Word file, which a browser
 * can't show, is downloaded.
 */
function ReportLink({ report: r, className }: { report: ArchivedReport; className?: string }) {
  const opens = opensInBrowser(r.file);
  return (
    <a
      href={opens ? r.file.url : downloadHref(r.file.url)}
      {...(opens ? { target: "_blank", rel: "noopener noreferrer" } : { download: r.file.name })}
      onClick={(e) => {
        if (!opens) return; // the link itself downloads it
        e.preventDefault();
        openPdf(r.file.url);
      }}
      className={cn("truncate font-medium after:absolute after:inset-0 hover:underline", className)}
    >
      <span dir="auto">{r.title}</span>
    </a>
  );
}

/**
 * Opens a report's PDF in a new tab. The demo keeps files as "data:" links, which browsers refuse to open as a page,
 * so those are turned into a local file link first; the real server's links open as they are.
 */
export function openPdf(url: string) {
  if (!url.startsWith("data:")) return window.open(url, "_blank", "noopener");
  const tab = window.open("", "_blank"); // opened now, while the click still counts, or it is blocked as a pop-up
  fetch(url)
    .then((r) => r.blob())
    .then((blob) => {
      if (tab) tab.location.href = URL.createObjectURL(blob);
    });
}

/**
 * The reports archive (TSK-1178, 21 December 2026: "a place for the reports: I upload reports as PDF, each with the
 * report's date; a short archive of the reports"). The people who see the reports add a PDF, Excel or Word file with
 * its title and the day it is about; the list is newest first, by month, with a search and a year, and is exported as
 * Excel, Word or PDF (23 December 2026). Whoever added a report, or the CEO, may delete it: it then waits 30 days in
 * the deleted reports, where they can restore it (21 December 2026: "a place for deleted reports, for 30 days").
 */
export function ReportArchive({ people }: { people: Map<number, User> }) {
  const [view, setView] = useQueryParam<"list" | "deleted">("archive-view", "list", VIEWS);
  const bin = useLoad(() => reportsApi.deletedReports(), []);
  if (view === "deleted") return <DeletedReports people={people} load={bin} onBack={() => setView("list")} />;
  return <ArchiveList people={people} deleted={bin.data?.length ?? 0} onChanged={bin.reload} onOpenDeleted={() => setView("deleted")} />;
}

const VIEWS = ["list", "deleted"] as const;

/** The archive itself: the add form, then the reports by month, with a search, a year and a way to the deleted ones. */
function ArchiveList({ people, deleted, onChanged, onOpenDeleted }: { people: Map<number, User>; deleted: number; onChanged: () => void; onOpenDeleted: () => void }) {
  const fmt = useFmt();
  const { tr, lang, num } = fmt;
  const user = useUser();
  const load = useLoad(() => reportsApi.archive(), []);
  const [q, setQ] = useState("");
  const [year, setYear] = useState("");
  const all = load.data ?? [];
  const years = useMemo(() => [...new Set((load.data ?? []).map((r) => r.report_date.slice(0, 4)))].sort().reverse(), [load.data]);
  const shown = all.filter((r) => (!year || r.report_date.startsWith(year)) && (!q.trim() || matches(q, r.title, r.file.name)));
  const { items, pager, top } = usePaged(shown, { label: tr("صفحات أرشيف التقارير", "Reports archive pages"), param: "archive-page", resetOn: [q, year] });
  const monthOf = (day: string) => new Date(`${day}T00:00:00`).toLocaleDateString(lang === "ar" ? "ar-IQ-u-nu-latn" : "en-GB", { month: "long", year: "numeric" });

  return (
    <div className="flex flex-col gap-4">
      {canAddArchivedReport(user) && <AddReport onAdded={load.reload} />}

      <section aria-labelledby="archive-title" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="archive-title" className="text-base font-semibold">
            {tr("أرشيف التقارير", "Reports archive")}
            {load.data && <span className="ms-2 text-sm font-normal text-muted">({num(all.length)})</span>}
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={onOpenDeleted}>
              <Trash2 size={14} aria-hidden="true" />
              {tr("التقارير المحذوفة", "Deleted reports")}
              {deleted > 0 && <span className="rounded-full bg-chip px-1.5 text-xs">{num(deleted)}</span>}
            </Button>
            {all.length > 0 && (
              <>
              <div className="relative">
                <Search size={14} aria-hidden="true" className="pointer-events-none absolute start-2.5 top-1/2 -translate-y-1/2 text-faint" />
                <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("ابحث بالعنوان", "Search by title")} aria-label={tr("ابحث في الأرشيف", "Search the archive")} className="h-9 w-56 ps-8" />
              </div>
              <Select value={year} onChange={(e) => setYear(e.target.value)} aria-label={tr("السنة", "Year")} className="h-9 w-auto">
                <option value="">{tr("كل السنوات", "All years")}</option>
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </Select>
              {/* What the search and the year show, on every page, not only this one. */}
              <ExportButton table={() => archiveTable(shown, people, fmt)} count={shown.length} />
              </>
            )}
          </div>
        </div>

        {load.state.status === "loading" && (
          <LoadingBlock>
            <Skeleton className="h-48" />
          </LoadingBlock>
        )}
        {load.state.status === "error" && <ErrorBox error={load.state.error} onRetry={load.reload} />}
        {load.data && all.length === 0 && <Empty title={tr("الأرشيف فارغ", "The archive is empty")} body={tr("أول تقرير يُضاف يظهر هنا.", "The first report added shows here.")} />}
        {load.data && all.length > 0 && shown.length === 0 && <Empty title={tr("لا تقارير بهذا البحث", "No reports match")} />}

        {items.length > 0 && (
          <ol ref={top} className="overflow-hidden rounded-xl border border-line bg-card">
            {items.map((r, i) => {
              const month = monthOf(r.report_date);
              const newMonth = i === 0 || monthOf(items[i - 1].report_date) !== month;
              return (
                <li key={r.id}>
                  {newMonth && <p className="border-b border-line bg-card-2 px-4 py-1.5 text-xs font-semibold text-muted">{month}</p>}
                  <ArchiveRow
                    report={r}
                    uploader={people.get(r.uploaded_by)}
                    canRemove={canRemoveArchivedReport(user, r)}
                    onRemoved={() => {
                      load.reload();
                      onChanged();
                    }}
                  />
                </li>
              );
            })}
          </ol>
        )}
        {pager}
      </section>
    </div>
  );
}

/** One report: the whole row opens or downloads its file; download and (for whoever may) remove sit at its end. */
function ArchiveRow({ report: r, uploader, canRemove, onRemoved }: { report: ArchivedReport; uploader?: User; canRemove: boolean; onRemoved: () => void }) {
  const { tr, lang, day } = useFmt();
  const toast = useToast();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const who = uploader ? (lang === "en" && uploader.name_en ? uploader.name_en : uploader.name) : "-";

  const remove = async () => {
    setBusy(true);
    try {
      await reportsApi.removeFromArchive(r.id);
      toast(tr(`نُقل التقرير إلى المحذوفات، ويبقى فيها ${DELETED_REPORT_DAYS} يوماً.`, `Moved to the deleted reports, kept there for ${DELETED_REPORT_DAYS} days.`));
      onRemoved();
    } catch (e) {
      toast(errorText(e, tr), "danger");
      setAsking(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative flex items-center gap-3 border-b border-line px-4 py-3 last:border-b-0 hover:bg-card-2">
      <ReportIcon file={r.file} />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <ReportLink report={r} />
        <p className="flex flex-wrap gap-x-3 text-xs text-muted">
          <span>
            {tr("تاريخ التقرير:", "Report date:")} <b className="font-semibold text-text">{day(r.report_date)}</b>
          </span>
          <span>{tr(`رفعه ${who}`, `Added by ${who}`)}</span>
          <span>
            <bdi>{formatLabel(r.file)}</bdi> · <bdi>{sizeText(r.file.size, lang)}</bdi>
          </span>
        </p>
      </div>
      <div className="relative z-10 flex shrink-0 items-center gap-1">
        {asking ? (
          <span role="group" aria-label={tr("تأكيد الحذف", "Confirm removing")} className="inline-flex items-center gap-1 rounded-lg bg-danger-soft px-2 py-1 text-xs">
            <span className="font-medium text-danger">{tr("تنقله إلى المحذوفات؟", "Move it to the deleted reports?")}</span>
            <button type="button" onClick={remove} disabled={busy} className="rounded px-1.5 font-semibold text-danger hover:underline">
              {tr("نعم، احذف", "Yes, remove")}
            </button>
            <button type="button" onClick={() => setAsking(false)} className="rounded px-1.5 text-muted hover:underline">
              {tr("لا", "No")}
            </button>
          </span>
        ) : (
          <>
            <a href={downloadHref(r.file.url)} download={r.file.name} aria-label={tr(`نزّل ${r.title}`, `Download ${r.title}`)} title={tr("نزّل", "Download")} className="grid size-8 place-items-center rounded-lg text-muted hover:bg-chip hover:text-text">
              <Download size={15} aria-hidden="true" />
            </a>
            {canRemove && (
              <button type="button" onClick={() => setAsking(true)} aria-label={tr(`احذف ${r.title}`, `Remove ${r.title}`)} title={tr("احذف", "Remove")} className="grid size-8 place-items-center rounded-lg text-muted hover:bg-danger-soft hover:text-danger">
                <Trash2 size={15} aria-hidden="true" />
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}

/**
 * The deleted reports: what this person deleted (or, for the CEO, anyone), for 30 days after it was deleted, with the
 * days left and a way back to the archive. After the 30 days the server deletes it for good.
 */
function DeletedReports({ people, load, onBack }: { people: Map<number, User>; load: ReturnType<typeof useLoad<ArchivedReport[]>>; onBack: () => void }) {
  const { tr, num } = useFmt();
  const all = load.data ?? [];
  const { items, pager, top } = usePaged(all, { label: tr("صفحات التقارير المحذوفة", "Deleted reports pages"), param: "deleted-page" });

  return (
    <section aria-labelledby="deleted-title" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onBack}>
          <ArrowRight size={14} aria-hidden="true" className="ltr:rotate-180" />
          {tr("الأرشيف", "The archive")}
        </Button>
        <h2 id="deleted-title" className="text-base font-semibold">
          {tr("التقارير المحذوفة", "Deleted reports")}
          {load.data && <span className="ms-2 text-sm font-normal text-muted">({num(all.length)})</span>}
        </h2>
      </div>
      <p className="text-sm text-muted">
        {tr(
          `يبقى التقرير المحذوف هنا ${DELETED_REPORT_DAYS} يوماً من يوم حذفه، ثم يُحذف نهائياً. أعده إلى الأرشيف قبل ذلك إن احتجته.`,
          `A deleted report stays here for ${DELETED_REPORT_DAYS} days from the day it was deleted, then it is deleted for good. Restore it before then if you need it.`,
        )}
      </p>

      {load.state.status === "loading" && (
        <LoadingBlock>
          <Skeleton className="h-32" />
        </LoadingBlock>
      )}
      {load.state.status === "error" && <ErrorBox error={load.state.error} onRetry={load.reload} />}
      {load.data && all.length === 0 && <Empty title={tr("لا تقارير محذوفة", "No deleted reports")} body={tr("ما تحذفه من الأرشيف يبقى هنا 30 يوماً.", "What you delete from the archive stays here for 30 days.")} />}

      {items.length > 0 && (
        <ol ref={top} className="overflow-hidden rounded-xl border border-line bg-card">
          {items.map((r) => (
            <li key={r.id}>
              <DeletedRow report={r} deleter={people.get(r.deleted_by ?? r.uploaded_by)} onRestored={load.reload} />
            </li>
          ))}
        </ol>
      )}
      {pager}
    </section>
  );
}

/** One deleted report: the whole row opens or downloads its file; the days left and "restore" sit at its end. */
function DeletedRow({ report: r, deleter, onRestored }: { report: ArchivedReport; deleter?: User; onRestored: () => void }) {
  const { tr, lang, day } = useFmt();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const who = deleter ? (lang === "en" && deleter.name_en ? deleter.name_en : deleter.name) : "-";
  const left = daysLeft(r.deleted_at!);

  const restore = async () => {
    setBusy(true);
    try {
      await reportsApi.restoreReport(r.id);
      toast(tr("أُعيد التقرير إلى الأرشيف.", "Report restored to the archive."));
      onRestored();
    } catch (e) {
      toast(errorText(e, tr), "danger");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative flex flex-wrap items-center gap-3 border-b border-line px-4 py-3 last:border-b-0 hover:bg-card-2">
      <ReportIcon file={r.file} faded />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <ReportLink report={r} className="text-muted" />
        <p className="flex flex-wrap gap-x-3 text-xs text-muted">
          <span>
            {tr("تاريخ التقرير:", "Report date:")} {day(r.report_date)}
          </span>
          <span>{tr(`حذفه ${who} في ${day(r.deleted_at!.slice(0, 10))}`, `Deleted by ${who} on ${day(r.deleted_at!.slice(0, 10))}`)}</span>
        </p>
      </div>
      <div className="relative z-10 flex shrink-0 items-center gap-2">
        <span className={cn("rounded-md px-2 py-0.5 text-xs font-medium", left <= 7 ? "bg-danger-soft text-danger" : "bg-chip text-muted")}>
          {tr(`يُحذف نهائياً بعد ${arN(left, G.day)}`, `Deleted for good in ${enN(left, G.day)}`)}
        </span>
        <Button type="button" variant="secondary" size="sm" onClick={restore} disabled={busy} aria-label={tr(`أعد ${r.title} إلى الأرشيف`, `Restore ${r.title}`)}>
          <RotateCcw size={14} aria-hidden="true" />
          {tr("أعده", "Restore")}
        </Button>
      </div>
    </div>
  );
}

/**
 * The form that adds a report: its title, the day it is about, and its PDF, Excel or Word file (chosen, dropped or
 * pasted). `inWindow`: in a window that says its name already, so without the frame and the title.
 */
export function AddReport({ onAdded, inWindow }: { onAdded: (report: ArchivedReport) => void; inWindow?: boolean }) {
  const { tr, lang } = useFmt();
  const toast = useToast();
  const today = todayIso();
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(today);
  const [file, setFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<{ title?: string; report_date?: string; file?: string }>({});
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLDivElement>(null);

  /** Takes the first file of a choice, drop or paste: a PDF, Excel or Word file under the limit, else says why. */
  const take = (list: FileList | File[] | null) => {
    const f = Array.from(list ?? [])[0];
    if (input.current) input.current.value = "";
    if (!f) return;
    if (!reportFormat(f)) return setErrors((e) => ({ ...e, file: tr(`«${f.name}»: التقارير بصيغة PDF أو Excel أو Word فقط.`, `'${f.name}': reports are PDF, Excel or Word files only.`) }));
    if (!f.size) return setErrors((e) => ({ ...e, file: tr(`«${f.name}» فارغ.`, `'${f.name}' is empty.`) }));
    if (f.size > MAX_REPORT_BYTES) return setErrors((e) => ({ ...e, file: tr(`«${f.name}» أكبر من ${sizeText(MAX_REPORT_BYTES, lang)}.`, `'${f.name}' is over ${sizeText(MAX_REPORT_BYTES, lang)}.`) }));
    setErrors((e) => ({ ...e, file: undefined }));
    setFile(f);
    // The title starts as the file's name, when none was written.
    if (!title.trim()) setTitle(f.name.replace(/\.[a-z0-9]+$/i, "").replace(/[-_]+/g, " ").slice(0, ARCHIVE_TITLE_MAX));
  };

  usePasteFiles(box, (files) => take(files), !busy);

  const send = async () => {
    const next: typeof errors = {};
    if (!title.trim()) next.title = tr("اكتب عنوان التقرير.", "Write the report's title.");
    const p = reportDateProblem(date, today);
    if (p) next.report_date = p === "future" ? tr("تاريخ التقرير بعد اليوم.", "The report's date is after today.") : tr("اختر تاريخ التقرير.", "Choose the report's date.");
    if (!file) next.file = tr("اختر ملف التقرير.", "Choose the report's file.");
    setErrors(next);
    if (Object.keys(next).length || !file) return;
    setBusy(true);
    setProgress(0);
    try {
      const added = await reportsApi.addToArchive({ title: title.trim(), report_date: date, file }, setProgress);
      toast(tr("أُضيف التقرير إلى الأرشيف.", "Report added to the archive."));
      setTitle("");
      setDate(today);
      setFile(null);
      onAdded(added);
    } catch (e) {
      if (e instanceof ApiError && e.errors && (e.errors.title || e.errors.report_date || e.errors.file)) setErrors({ title: e.errors.title, report_date: e.errors.report_date, file: e.errors.file });
      else toast(errorText(e, tr), "danger");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      aria-labelledby={inWindow ? undefined : "add-report-title"}
      className={cn("flex flex-col gap-3", !inWindow && "rounded-xl border border-line bg-card p-4")}
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      {!inWindow && (
        <h2 id="add-report-title" className="text-base font-semibold">
          {tr("أضف تقريراً إلى الأرشيف", "Add a report to the archive")}
        </h2>
      )}
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_11rem]">
        <Field label={tr("عنوان التقرير", "Report title")} htmlFor="archive-title-input" error={errors.title}>
          <Input id="archive-title-input" dir="auto" maxLength={ARCHIVE_TITLE_MAX} value={title} invalid={!!errors.title} onChange={(e) => setTitle(e.target.value)} placeholder={tr("مثلاً: تقرير المتابعة الشهري", "e.g. Monthly follow-up report")} />
        </Field>
        <Field label={tr("تاريخ التقرير", "Report date")} htmlFor="archive-date" error={errors.report_date}>
          <Input id="archive-date" type="date" max={today} value={date} invalid={!!errors.report_date} onChange={(e) => setDate(e.target.value)} />
        </Field>
      </div>

      <div
        ref={box}
        onDragOver={(e) => {
          if (!Array.from(e.dataTransfer.types).includes("Files")) return;
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          take(e.dataTransfer.files);
        }}
        className={cn("flex flex-wrap items-center gap-3 rounded-lg border border-dashed px-3 py-3", over ? "border-accent bg-accent/5" : errors.file ? "border-danger" : "border-line-strong")}
      >
        <input ref={input} type="file" accept={REPORT_ACCEPT} className="sr-only" id="archive-file" aria-label={tr("ملف التقرير (PDF أو Excel أو Word)", "The report's file (PDF, Excel or Word)")} onChange={(e) => take(e.target.files)} disabled={busy} />
        {file ? (
          <span className="flex min-w-0 items-center gap-2 text-sm">
            {/* On the map (in a window) red is only for what is late. */}
            {reportFormat(file) === "excel" ? (
              <FileSpreadsheet size={16} aria-hidden="true" className="shrink-0 text-(--st-done-ink)" />
            ) : (
              <FileText size={16} aria-hidden="true" className={cn("shrink-0", reportFormat(file) === "word" ? "text-(--st-testing-ink)" : inWindow ? "text-muted" : "text-danger")} />
            )}
            <span className="truncate font-medium" dir="auto">
              {file.name}
            </span>
            <span className="shrink-0 text-xs text-muted" dir="ltr">
              {sizeText(file.size, lang)}
            </span>
            <button type="button" onClick={() => setFile(null)} aria-label={tr(`أزل ${file.name}`, `Remove ${file.name}`)} className="grid size-6 shrink-0 place-items-center rounded text-muted hover:bg-chip hover:text-text">
              <X size={14} aria-hidden="true" />
            </button>
          </span>
        ) : (
          <>
            <Button type="button" variant="secondary" size="sm" onClick={() => input.current?.click()} disabled={busy}>
              <Upload size={14} aria-hidden="true" />
              {tr("اختر ملفاً", "Choose a file")}
            </Button>
            <span className="text-xs text-muted">{tr("أو اسحبه إلى هنا أو الصقه (Ctrl+V). PDF أو Excel أو Word، حتى 50 م.ب.", "or drop it here or paste it (Ctrl+V). PDF, Excel or Word, up to 50 MB.")}</span>
          </>
        )}
      </div>
      {errors.file && (
        <p role="alert" className="-mt-1 text-xs text-danger">
          {errors.file}
        </p>
      )}

      <Button type="submit" disabled={busy} className="self-end">
        {busy ? tr(`جارٍ الرفع… ${Math.round(progress * 100)}%`, `Uploading… ${Math.round(progress * 100)}%`) : tr("أضف إلى الأرشيف", "Add to the archive")}
      </Button>
    </form>
  );
}
