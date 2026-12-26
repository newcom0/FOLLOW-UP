import { ChevronDown, Download, FileSpreadsheet, FileText, FileType2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { DOCX_MIME, exportFileName, toDocx, toXlsx, XLSX_MIME, type ExportTable } from "@/shared/lib/export-table";
import { useFmt } from "@/shared/lib/i18n";
import { printTable } from "@/shared/lib/print-table";
import { saveFile } from "@/shared/lib/save-file";
import { tablePdf } from "@/shared/lib/table-pdf";
import { cn, today } from "@/shared/lib/utils";
import { Button } from "./button";
import { PdfWindow } from "./pdf-window";

/** A table whose PDF is shown, and the file's name without its ending. */
export interface TablePdf {
  table: ExportTable;
  name: string;
}

/** An exported table's PDF: its pages first, with a button to download it and one to print it. */
export function TablePdfWindow({ pdf: { table, name }, onClose }: { pdf: TablePdf; onClose: () => void }) {
  return <PdfWindow title={table.title} fileName={`${name}.pdf`} load={(signal) => tablePdf(table, signal)} onPrint={() => printTable(table, name)} onClose={onClose} />;
}

/**
 * The three files a table can be saved as, one row each: in the button's menu (`inMenu`), or in a window of its own on
 * the map. `table` is called only when one is pressed. Excel and Word are saved at once. `onPick` closes the menu or the
 * window, and for a PDF gets what to show in a `TablePdfWindow`.
 */
export function ExportChoices({ table, onPick, inMenu }: { table: () => ExportTable; onPick: (pdf: TablePdf | null) => void; inMenu?: boolean }) {
  const { tr } = useFmt();
  const choices = [
    { kind: "xlsx" as const, icon: FileSpreadsheet, label: "Excel", hint: tr("جدول، للفرز والحساب", "A sheet, to sort and count") },
    { kind: "docx" as const, icon: FileText, label: "Word", hint: tr("مستند، للتعديل والكتابة", "A document, to edit") },
    { kind: "pdf" as const, icon: FileType2, label: "PDF", hint: tr("تراه أولاً، ثم تنزّله أو تطبعه", "See it first, then download or print") },
  ];
  const pick = (kind: "xlsx" | "docx" | "pdf") => {
    const t = table();
    const name = exportFileName(t.title, today());
    onPick(kind === "pdf" ? { table: t, name } : null);
    if (kind === "xlsx") saveFile(`${name}.xlsx`, new Blob([toXlsx(t)], { type: XLSX_MIME }));
    if (kind === "docx") saveFile(`${name}.docx`, new Blob([toDocx(t)], { type: DOCX_MIME }));
  };
  return choices.map((o) => (
    <button
      key={o.kind}
      type="button"
      role={inMenu ? "menuitem" : undefined}
      onClick={() => pick(o.kind)}
      className="flex items-center gap-3 rounded-lg px-2.5 py-2 text-start hover:bg-chip"
    >
      <o.icon size={18} aria-hidden="true" className="shrink-0 text-muted" />
      <span className="flex min-w-0 flex-col">
        <span className="text-sm font-medium">{o.label}</span>
        <span className="text-xs text-muted">{o.hint}</span>
      </span>
    </button>
  ));
}

const MENU_WIDTH = 256;
/** What the top bar covers, and the phone's bottom menu (side-menu.tsx: 60px; none from 768px). */
const TOP_BAR = 84;
const PHONE_MENU = 72;

/**
 * "Export": the same table as an Excel file, a Word file, or a PDF, which shows its pages first, with a button to
 * download it and one to print it. The files are made here in the browser; `table` is called only when one is chosen.
 * `count`: how many rows it has (none: nothing to export).
 */
export function ExportButton({ table, count }: { table: () => ExportTable; count: number }) {
  const { tr } = useFmt();
  /** Open: where the menu's left side goes, from the button's (null: closed). */
  const [left, setLeft] = useState<number | null>(null);
  const open = left !== null;
  const box = useRef<HTMLDivElement>(null);
  const [pdf, setPdf] = useState<TablePdf | null>(null);

  // A press outside or Escape closes the menu (the focus goes back to the button).
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setLeft(null);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault(); // this menu only, not the window under it
      setLeft(null);
      box.current?.querySelector("button")?.focus();
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  // Below the button, or above it when there is no room left under it (and more room above).
  const [above, setAbove] = useState(false);
  const place = (menu: HTMLDivElement | null) => {
    const r = box.current?.getBoundingClientRect();
    if (!menu || !r) return;
    const room = window.innerHeight - (window.innerWidth < 768 ? PHONE_MENU : 0) - r.bottom;
    setAbove(room < menu.offsetHeight + 8 && r.top - TOP_BAR > room);
  };

  // At the button, their outer sides in line, and never past the screen's edge (on a phone the button may be anywhere).
  const toggle = () => {
    if (open || !box.current) return setLeft(null);
    const r = box.current.getBoundingClientRect();
    const wanted = getComputedStyle(box.current).direction === "rtl" ? r.left : r.right - MENU_WIDTH;
    setLeft(Math.max(8, Math.min(wanted, document.documentElement.clientWidth - MENU_WIDTH - 8)) - r.left);
  };

  return (
    <div ref={box} className="relative shrink-0">
      <Button variant="secondary" aria-haspopup="menu" aria-expanded={open} disabled={count === 0} onClick={toggle} className="h-9 px-3 pointer-coarse:h-10">
        <Download size={15} aria-hidden="true" />
        {tr("تصدير", "Export")}
        <ChevronDown size={14} aria-hidden="true" className={cn("transition-transform", open && "rotate-180")} />
      </Button>
      {open && (
        <div
          ref={place}
          role="menu"
          aria-label={tr("تصدير القائمة", "Export the list")}
          style={{ left, width: MENU_WIDTH }}
          className={cn("absolute z-30 flex flex-col rounded-xl border border-line bg-card p-1 shadow-xl", above ? "bottom-full mb-1" : "top-full mt-1")}
        >
          <ExportChoices
            inMenu
            table={table}
            onPick={(shown) => {
              setLeft(null);
              if (!shown) return;
              box.current?.querySelector("button")?.focus(); // the menu is gone: the window gives the focus back to its button
              setPdf(shown);
            }}
          />
        </div>
      )}
      {pdf && <TablePdfWindow pdf={pdf} onClose={() => setPdf(null)} />}
    </div>
  );
}
