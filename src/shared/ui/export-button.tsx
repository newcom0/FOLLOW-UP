import { ChevronDown, Download, FileSpreadsheet, FileText, Printer } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { DOCX_MIME, exportFileName, toDocx, toXlsx, XLSX_MIME, type ExportTable } from "@/shared/lib/export-table";
import { useFmt } from "@/shared/lib/i18n";
import { printTable } from "@/shared/lib/print-table";
import { saveFile } from "@/shared/lib/save-file";
import { cn, today } from "@/shared/lib/utils";
import { Button } from "./button";

const MENU_WIDTH = 256;

/**
 * "Export": the same table as an Excel file, a Word file, or a PDF (the browser's print window, "Save as PDF"). The
 * files are made here in the browser; `table` is called only when one is chosen. `count`: how many rows it has (none:
 * nothing to export).
 */
export function ExportButton({ table, count }: { table: () => ExportTable; count: number }) {
  const { tr } = useFmt();
  /** Open: where the menu's left side goes, from the button's (null: closed). */
  const [left, setLeft] = useState<number | null>(null);
  const open = left !== null;
  const box = useRef<HTMLDivElement>(null);

  // A press outside or Escape closes the menu (the focus goes back to the button).
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setLeft(null);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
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

  // Under the button, their outer sides in line, and never past the screen's edge (on a phone the button may be anywhere).
  const toggle = () => {
    if (open || !box.current) return setLeft(null);
    const r = box.current.getBoundingClientRect();
    const wanted = getComputedStyle(box.current).direction === "rtl" ? r.left : r.right - MENU_WIDTH;
    setLeft(Math.max(8, Math.min(wanted, document.documentElement.clientWidth - MENU_WIDTH - 8)) - r.left);
  };

  const run = (kind: "xlsx" | "docx" | "pdf") => {
    setLeft(null);
    const t = table();
    const name = exportFileName(t.title, today());
    if (kind === "xlsx") saveFile(`${name}.xlsx`, new Blob([toXlsx(t)], { type: XLSX_MIME }));
    else if (kind === "docx") saveFile(`${name}.docx`, new Blob([toDocx(t)], { type: DOCX_MIME }));
    else printTable(t, name);
  };

  const OPTIONS = [
    { kind: "xlsx" as const, icon: FileSpreadsheet, label: "Excel", hint: tr("جدول، للفرز والحساب", "A sheet, to sort and count") },
    { kind: "docx" as const, icon: FileText, label: "Word", hint: tr("مستند، للتعديل والكتابة", "A document, to edit") },
    { kind: "pdf" as const, icon: Printer, label: "PDF", hint: tr("من نافذة الطباعة: «حفظ بصيغة PDF»", "From the print window: \"Save as PDF\"") },
  ];

  return (
    <div ref={box} className="relative shrink-0">
      <Button variant="secondary" aria-haspopup="menu" aria-expanded={open} disabled={count === 0} onClick={toggle} className="h-9 px-3">
        <Download size={15} aria-hidden="true" />
        {tr("تصدير", "Export")}
        <ChevronDown size={14} aria-hidden="true" className={cn("transition-transform", open && "rotate-180")} />
      </Button>
      {open && (
        <div role="menu" aria-label={tr("تصدير القائمة", "Export the list")} style={{ left, width: MENU_WIDTH }} className="absolute top-full z-30 mt-1 flex flex-col rounded-xl border border-line bg-card p-1 shadow-xl">
          {OPTIONS.map((o) => (
            <button key={o.kind} type="button" role="menuitem" onClick={() => run(o.kind)} className="flex items-center gap-3 rounded-lg px-2.5 py-2 text-start hover:bg-chip">
              <o.icon size={18} aria-hidden="true" className="shrink-0 text-muted" />
              <span className="flex min-w-0 flex-col">
                <span className="text-sm font-medium">{o.label}</span>
                <span className="text-xs text-muted">{o.hint}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
