// The website's print button. Its press leads to window.print(), or to one part of the page: here the part itself is
// handed over, because a phone has no print styles that could hide the rest (../phone/paper.ts).
import { Printer } from "lucide-react";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { printPage } from "@/shared/phone/paper";

export const printPart = (el: HTMLElement | null) => printPage(el);

export function PrintButton({ target, label, compact, className }: { target: () => HTMLElement | null; label?: string; compact?: boolean; className?: string }) {
  const { tr } = useFmt();
  const text = label ?? tr("اطبع أو احفظ بصيغة PDF", "Print or save as PDF");
  return (
    <button
      type="button"
      onClick={() => printPart(target())}
      aria-label={compact ? text : undefined}
      title={text}
      className={cn("inline-flex items-center gap-1.5 rounded-full text-sm text-muted hover:bg-chip hover:text-text print:hidden", compact ? "size-8 justify-center" : "h-9 border border-line px-3", className)}
    >
      <Printer size={15} aria-hidden="true" />
      {!compact && <span>{text}</span>}
    </button>
  );
}
