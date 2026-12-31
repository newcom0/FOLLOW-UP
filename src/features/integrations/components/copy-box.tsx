import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { useFmt } from "@/shared/lib/i18n";
import { Button, useToast } from "@/shared/ui";

/** Something to paste elsewhere (a key, a command, a piece of a file): all of it in sight, and one button that copies it. */
export function CopyBox({ label, value, onCopied, main }: { label: string; value: string; onCopied?: () => void; /** The one thing to do here. */ main?: boolean }) {
  const { tr } = useFmt();
  const toast = useToast();
  const [done, setDone] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setDone(true);
      onCopied?.();
      toast(tr("نُسخ.", "Copied."), "success");
      setTimeout(() => setDone(false), 1500);
    } catch {
      toast(tr("تعذّر النسخ.", "Couldn't copy."), "danger");
    }
  };
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[13px] font-medium text-muted">{label}</span>
        <Button size="sm" variant={main ? "primary" : "secondary"} onClick={copy} aria-label={tr(`انسخ ${label}`, `Copy ${label}`)}>
          {done ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
          {done ? tr("نُسخ", "Copied") : tr("انسخ", "Copy")}
        </Button>
      </div>
      <pre dir="ltr" className="num max-h-44 overflow-auto rounded-lg border border-line bg-chip/50 px-3 py-2.5 text-start text-[12.5px] leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">
        {value}
      </pre>
    </div>
  );
}
