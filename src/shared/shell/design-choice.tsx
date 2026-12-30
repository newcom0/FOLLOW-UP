import { Check, Settings2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { DESIGN_KEYS, RECOMMENDED, setDesign, useChosenDesign, type Design } from "@/shared/lib/design";
import { useFmt } from "@/shared/lib/i18n";
import { useBoard } from "@/shared/lib/look";
import { useUser } from "@/shared/lib/session";
import { Dialog } from "@/shared/ui";
import { closeDesigns, DESIGNS, useDesignsAsked } from "./design-switch";

/**
 * Which design to use, each drawn small with what it is: the map, the one we suggest, and the dashboard. It opens by
 * itself the first time someone signs in, once, with a note saying where to change it later (Yasser, 22 December 2026),
 * after the welcome (`ready`); and whenever they press "Design" in the top bar or the account menu (23 December).
 * Closing the first one without choosing keeps the one we suggest, and it is not asked again.
 */
export function DesignChoice({ ready, home }: { ready: boolean; /** The dashboard's first page for this person. */ home: string }) {
  const { tr } = useFmt();
  const user = useUser();
  const router = useRouter();
  const chosen = useChosenDesign();
  const asked = !!useDesignsAsked();
  const first = chosen === null;
  // A theme that is only a dashboard has nothing to choose here.
  const board = useBoard();
  const open = ready && !board && (first || asked);
  // Downloaded before the press, so it opens at once.
  useEffect(() => {
    if (open) router.prefetch(home);
  }, [open, home, router]);
  // Signed out with it open: the next person doesn't find it open.
  useEffect(() => closeDesigns, []);
  const pick = (d: Design) => {
    closeDesigns();
    if (d === chosen) return;
    // Changing to the dashboard from the map's home opens its first page (22 December); from anywhere else, the same
    // place. Only the address changes here: the frame asks for its page (app-frame.tsx).
    if (d === "dashboard" && location.pathname === "/" && !new URLSearchParams(location.search).has("show")) window.history.pushState(null, "", home);
    setDesign(user.id, d);
  };
  return (
    <Dialog open={open} onClose={() => (first ? pick(RECOMMENDED) : closeDesigns())} title={tr("كيف تحب أن ترى المنصة؟", "How would you like to see the platform?")} className="max-w-4xl">
      <div className="flex flex-col gap-4">
        <div className="design-choices">
          {DESIGN_KEYS.map((key) => {
            const { ar, en, aboutAr, aboutEn } = DESIGNS[key];
            return (
              <button key={key} type="button" aria-pressed={first ? undefined : key === chosen} onClick={() => pick(key)} className="design-card">
                {key === "nodes" ? <MapPicture /> : <DashboardPicture />}
                <span className="flex min-w-0 flex-col gap-1 px-1 pb-1">
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="text-lg font-semibold">{tr(ar, en)}</span>
                    {key === RECOMMENDED && <span className="design-best">{tr("نوصي به", "Recommended")}</span>}
                    {key === chosen && (
                      <span className="ms-auto flex items-center gap-1 text-xs text-muted">
                        <Check size={14} aria-hidden="true" />
                        {tr("تستعمله الآن", "In use")}
                      </span>
                    )}
                  </span>
                  <span className="text-sm leading-relaxed text-muted">{tr(aboutAr, aboutEn)}</span>
                </span>
              </button>
            );
          })}
        </div>
        {first && (
          <p className="flex items-start gap-2.5 text-[13px] leading-relaxed text-muted">
            <Settings2 size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-accent-ink" />
            {tr("يمكنك تغييره في أي وقت: زر «التصميم» أعلى الصفحة، أو اضغط صورتك ثم «التصميم».", "You can change it any time: the “Design” button at the top of the page, or press your picture, then “Design”.")}
          </p>
        )}
      </div>
    </Dialog>
  );
}

/** What waits until the person has chosen (other windows that open by themselves). */
export function AfterDesignChoice({ children }: { children: React.ReactNode }) {
  const chosen = useChosenDesign();
  return useBoard() || chosen !== null ? children : null;
}

/** The big circle, one of its nodes with nodes of its own, and the small window beside one. */
const NODE_ARMS: [number, number, number][] = [[30, 40, 5.4], [26, 74, 4.4], [47, 104, 5.4], [80, 116, 4.4], [55, 21, 4.4], [86, 17, 5]];
const NODE_GROWN: [number, number, number][] = [[121, 28, 4.6], [149, 21, 5.4], [172, 43, 6.2], [124, 86, 5], [148, 96, 4.4]];
export function MapPicture() {
  const arms = (x: number, y: number, to: [number, number, number][]) =>
    to.map(([a, b, r]) => (
      <g key={`${a}-${b}`}>
        <line x1={x} y1={y} x2={a} y2={b} strokeWidth="1.7" />
        <circle cx={a} cy={b} r={r} stroke="none" />
      </g>
    ));
  return (
    <svg viewBox="0 0 240 132" aria-hidden="true" className="design-picture" fill="currentColor" stroke="currentColor">
      {arms(66, 66, NODE_ARMS)}
      <line x1="66" y1="66" x2="142" y2="60" strokeWidth="2.4" />
      {arms(142, 60, NODE_GROWN)}
      <circle cx="66" cy="66" r="16" stroke="none" />
      <circle cx="142" cy="60" r="11" stroke="none" />
      <line x1="172" y1="43" x2="188" y2="47" strokeWidth="1.7" />
      <rect x="186" y="26" width="46" height="60" rx="6" className="dp-sheet" strokeWidth="1.3" />
      <rect x="192" y="33" width="24" height="4" rx="2" stroke="none" />
      {[43, 50, 57].map((y) => (
        <rect key={y} x="192" y={y} width={y === 57 ? 20 : 34} height="3" rx="1.5" stroke="none" opacity="0.28" />
      ))}
      <rect x="192" y="70" width="18" height="9" rx="4.5" stroke="none" />
    </svg>
  );
}

/** The menu's nodes on one line, the open one tied to its page: a sheet with numbers in circles and a list. */
export function DashboardPicture() {
  return (
    <svg viewBox="0 0 240 132" aria-hidden="true" className="design-picture rtl:-scale-x-100" fill="currentColor" stroke="currentColor">
      <line x1="22" y1="16" x2="22" y2="112" strokeWidth="1.7" />
      {[16, 36, 80, 96, 112].map((y) => (
        <g key={y}>
          <circle cx="22" cy={y} r={y === 16 ? 7 : 5} stroke="none" />
          {y > 16 && <rect x="31" y={y - 2} width={y % 3 ? 17 : 22} height="4" rx="2" stroke="none" opacity="0.28" />}
        </g>
      ))}
      <rect x="14" y="50" width="38" height="16" rx="8" stroke="none" />
      <line x1="50" y1="58" x2="66" y2="58" strokeWidth="1.7" />
      <rect x="66" y="12" width="164" height="108" rx="10" className="dp-sheet" strokeWidth="1.3" />
      <line x1="92" y1="41" x2="204" y2="41" strokeWidth="1.7" />
      {[92, 129, 167, 204].map((x) => (
        <circle key={x} cx={x} cy="41" r="12" stroke="none" />
      ))}
      {[70, 84, 98].map((y, i) => (
        <g key={y} stroke="none">
          <circle cx="82" cy={y + 2} r="3" />
          <rect x="91" y={y} width={[74, 58, 66][i]} height="4" rx="2" opacity="0.28" />
          <rect x="192" y={y} width="24" height="4" rx="2" opacity={i ? 0.28 : 1} />
        </g>
      ))}
    </svg>
  );
}
