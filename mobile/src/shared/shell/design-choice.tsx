// The window that asks how to see the platform, with the app's three designs (./forms.ts): the pages first, as the one we
// suggest. The rest is the website's (design-choice.tsx there): it opens once after the first sign-in, and from the
// account menu.
import { Check, Settings2 } from "lucide-react";
import { useEffect } from "react";
import { DashboardPicture, MapPicture } from "@web/shared/shell/design-choice";
import { useFmt } from "@/shared/lib/i18n";
import { useBoard } from "@/shared/lib/look";
import { useUser } from "@/shared/lib/session";
import { Dialog } from "@/shared/ui";
import { closeDesigns, useDesignsAsked } from "./design-switch";
import { type Form, FORM_KEYS, FORMS, MAIN, setForm, useChosenForm } from "./forms";

export { AfterDesignChoice } from "@web/shared/shell/design-choice";

const PICTURES: Record<Form, () => React.ReactNode> = { pages: PagesPicture, map: MapPicture, dashboard: DashboardPicture };

export function DesignChoice({ ready, home }: { ready: boolean; /** The dashboard's first page for this person. */ home: string }) {
  const { tr } = useFmt(), user = useUser(), chosen = useChosenForm(), asked = !!useDesignsAsked(), board = useBoard(), first = chosen === null;
  // A theme that is only a dashboard has nothing to choose here.
  const open = ready && !board && (first || asked);
  useEffect(() => closeDesigns, []);
  const pick = (form: Form) => {
    closeDesigns();
    if (form === chosen) return;
    // From the home of the map to the dashboard: its first page.
    if (form === "dashboard" && location.pathname === "/" && !new URLSearchParams(location.search).has("show")) window.history.pushState(null, "", home);
    setForm(user.id, form);
  };
  return (
    <Dialog open={open} onClose={() => (first ? pick(MAIN) : closeDesigns())} title={tr("كيف تحب أن ترى المنصة؟", "How would you like to see the platform?")} className="max-w-4xl">
      <div className="flex flex-col gap-4">
        <div className="design-choices">
          {FORM_KEYS.map((key) => {
            const { ar, en, aboutAr, aboutEn } = FORMS[key], Picture = PICTURES[key];
            return (
              <button key={key} type="button" aria-pressed={first ? undefined : key === chosen} onClick={() => pick(key)} className="design-card">
                <Picture />
                <span className="flex min-w-0 flex-col gap-1 px-1 pb-1">
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="text-lg font-semibold">{tr(ar, en)}</span>
                    {key === MAIN && <span className="design-best">{tr("نوصي به", "Recommended")}</span>}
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
            {tr("يمكنك تغييره في أي وقت: اضغط صورتك ثم «التصميم».", "You can change it any time: press your picture, then “Design”.")}
          </p>
        )}
      </div>
    </Dialog>
  );
}

/** The home of the pages: the sections on one winding line, and the bar at the bottom with the open one hanging from it. */
function PagesPicture() {
  return (
    <svg viewBox="0 0 240 132" aria-hidden="true" className="design-picture" fill="currentColor" stroke="currentColor">
      <path d="M48 26H192Q214 26 214 45Q214 64 192 64H48" fill="none" strokeWidth="2.2" />
      {[26, 64].map((y) =>
        [48, 96, 144, 192].map((x) => (
          <g key={`${x}-${y}`} stroke="none">
            <circle cx={x} cy={y} r="11" />
            <rect x={x - 10} y={y + 15} width="20" height="3.5" rx="1.75" opacity="0.28" />
          </g>
        )),
      )}
      <line x1="0" y1="100" x2="240" y2="100" strokeWidth="2.2" />
      <circle cx="192" cy="113" r="8.5" stroke="none" />
      {[48, 96, 144].map((x) => (
        <circle key={x} cx={x} cy="114" r="4.5" fill="none" strokeWidth="1.7" />
      ))}
    </svg>
  );
}
