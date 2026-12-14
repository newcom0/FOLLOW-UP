import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { useToast } from "./use-toast";

/**
 * A value worth copying (a task's code, an email, a phone number) as a button: one press copies it (Yasser, 14 December
 * 2026: plain text isn't selectable any more; "they become a button to copy"). A small copy mark shows on hover and a
 * tick after copying. Inside a link or a clickable row it stops the click there, so it copies instead of opening.
 */
export function CopyText({ value, children, className, dir }: { value: string; children?: React.ReactNode; className?: string; dir?: "ltr" | "rtl" | "auto" }) {
  const { tr } = useFmt();
  const toast = useToast();
  const [done, setDone] = useState(false);

  const copy = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(value);
      setDone(true);
      toast(tr("نُسخ.", "Copied."), "success");
      setTimeout(() => setDone(false), 1500);
    } catch {
      toast(tr("تعذّر النسخ.", "Couldn't copy."), "danger");
    }
  };

  return (
    <button
      type="button"
      onClick={copy}
      dir={dir}
      title={tr(`انسخ ${value}`, `Copy ${value}`)}
      aria-label={tr(`انسخ ${value}`, `Copy ${value}`)}
      className={cn("group/copy inline-flex max-w-full items-center gap-1 rounded-md px-1 -mx-1 text-start transition-colors hover:bg-chip focus-visible:bg-chip", className)}
    >
      <span className="min-w-0 truncate">{children ?? value}</span>
      {done ? <Check size={12} aria-hidden="true" className="shrink-0 text-success" /> : <Copy size={12} aria-hidden="true" className="shrink-0 opacity-0 transition-opacity group-hover/copy:opacity-60 group-focus-visible/copy:opacity-60" />}
    </button>
  );
}
