import { Eye, PenLine } from "lucide-react";
import { useFmt } from "@/shared/lib/i18n";
import { scopeOf } from "../rules";

/** What a key may do, as short labels: what only reads and what changes things look different, and say it. */
export function Scopes({ scopes }: { scopes: string[] }) {
  const { tr } = useFmt();
  return (
    <ul aria-label={tr("الصلاحيات", "Permissions")} className="flex flex-wrap gap-x-3 gap-y-1">
      {scopes.map((key) => {
        const s = scopeOf(key);
        const Icon = s?.changes ? PenLine : Eye;
        return (
          <li key={key} className={s?.changes ? "inline-flex items-center gap-1 text-[13px] text-text" : "inline-flex items-center gap-1 text-[13px] text-muted"}>
            <Icon size={13} aria-hidden="true" className="shrink-0" />
            {/* The server may know a permission this version of the site doesn't: its own name then. */}
            {s ? tr(s.ar, s.en) : key}
          </li>
        );
      })}
    </ul>
  );
}
