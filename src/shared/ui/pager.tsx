import { ChevronLeft, ChevronRight } from "lucide-react";
import { useFmt } from "@/shared/lib/i18n";
import { pageButtons, pageCount } from "@/shared/lib/paging";
import { cn } from "@/shared/lib/utils";

/**
 * The page control under a long list: "11–20 of 43", then Previous, the page numbers and Next. It shows nothing when
 * everything fits on one page. `page` counts from 1; `label` names the list for screen readers ("Notifications pages").
 */
export function Pager({ page, total, size, onPage, label }: { page: number; total: number; size: number; onPage: (page: number) => void; label: string }) {
  const { tr } = useFmt();
  const count = pageCount(total, size);
  if (count <= 1) return null;
  const from = (page - 1) * size + 1;
  const to = Math.min(total, page * size);
  const step = "inline-flex h-10 items-center gap-1 rounded-lg px-2.5 text-sm text-muted transition-colors hover:bg-chip hover:text-text disabled:pointer-events-none disabled:opacity-40 sm:h-8";

  return (
    <nav aria-label={label} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <p className="text-sm text-muted tabular-nums">
        <bdi dir="ltr">
          {from}–{to}
        </bdi>{" "}
        {tr("من", "of")} {total}
      </p>
      <div className="flex flex-wrap items-center gap-0.5">
        {/* Previous points to the start of the line: right in Arabic, left in English. */}
        <button type="button" className={step} disabled={page <= 1} onClick={() => onPage(page - 1)}>
          <ChevronRight size={16} aria-hidden="true" className="ltr:rotate-180" />
          {tr("السابق", "Previous")}
        </button>
        {pageButtons(page, count).map((p, i) =>
          p === "gap" ? (
            <span key={`gap${i}`} aria-hidden="true" className="px-1 text-sm text-muted">
              …
            </span>
          ) : (
            <button
              key={p}
              type="button"
              aria-label={tr(`الصفحة ${p}`, `Page ${p}`)}
              aria-current={p === page ? "page" : undefined}
              onClick={() => onPage(p)}
              className={cn(
                "h-10 min-w-10 rounded-lg px-2 text-sm tabular-nums transition-colors sm:h-8 sm:min-w-8",
                p === page ? "bg-accent font-semibold text-on-accent" : "text-muted hover:bg-chip hover:text-text",
              )}
            >
              {p}
            </button>
          ),
        )}
        <button type="button" className={step} disabled={page >= count} onClick={() => onPage(page + 1)}>
          {tr("التالي", "Next")}
          <ChevronLeft size={16} aria-hidden="true" className="ltr:rotate-180" />
        </button>
      </div>
    </nav>
  );
}
