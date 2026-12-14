import { ArrowLeft, ArrowRight } from "lucide-react";
import { useEffect, useState } from "react";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";

/** The browser's Navigation API (Chrome, Edge, Safari 18.2+), where there is one: it says if there is a page to go to. */
type Nav = EventTarget & { canGoBack: boolean; canGoForward: boolean };
const navigationApi = () => (typeof window === "undefined" ? undefined : (window as Window & { navigation?: Nav }).navigation);

/**
 * Back and forward, like Chrome's (Yasser, 14 December 2026), on the top bar's left. Mostly for the installed app, which
 * has no browser bar. Each one is greyed out when there is no page that way (where the browser can say so); Alt+← and
 * Alt+→ still work as in any browser. The arrows point the reading way: in Arabic, "back" points right.
 */
export function HistoryButtons({ className }: { className?: string }) {
  const { tr } = useFmt();
  const [can, setCan] = useState({ back: true, forward: true });

  useEffect(() => {
    const nav = navigationApi();
    if (!nav) return;
    const update = () => setCan({ back: nav.canGoBack, forward: nav.canGoForward });
    update();
    nav.addEventListener("currententrychange", update);
    return () => nav.removeEventListener("currententrychange", update);
  }, []);

  const button = "flex size-9 items-center justify-center rounded-full text-muted transition-colors hover:bg-chip hover:text-text disabled:pointer-events-none disabled:opacity-35";
  return (
    <div role="group" aria-label={tr("التنقّل بين الصفحات", "Page history")} className={cn("flex items-center", className)}>
      <button type="button" onClick={() => window.history.back()} disabled={!can.back} aria-label={tr("رجوع", "Back")} title={tr("رجوع (Alt+←)", "Back (Alt+←)")} className={button}>
        <ArrowLeft size={18} aria-hidden="true" className="rtl:rotate-180" />
      </button>
      <button type="button" onClick={() => window.history.forward()} disabled={!can.forward} aria-label={tr("تقدّم", "Forward")} title={tr("تقدّم (Alt+→)", "Forward (Alt+→)")} className={button}>
        <ArrowRight size={18} aria-hidden="true" className="rtl:rotate-180" />
      </button>
    </div>
  );
}
