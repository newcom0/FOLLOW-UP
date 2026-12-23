import { Check, Settings2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId } from "react";
import { navFor } from "@/shared/lib/access";
import { RECOMMENDED, setDesign, useChosenDesign, type Design } from "@/shared/lib/design";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { hiddenNavKeys, useSiteLive } from "@/shared/lib/site";
import { cn } from "@/shared/lib/utils";
import { Dialog } from "@/shared/ui";
import { closeDesigns, DESIGNS, useDesignsAsked } from "./design-switch";

/** The two looks of the galaxy design. */
const GALAXY: Design[] = ["planets", "dashboard"];

/**
 * Which design to use, each drawn small with what it is: Nodes, the one we suggest, and beside it the galaxy's two looks. It opens by itself the first time
 * someone signs in, once, with a note saying where to change it later (Yasser, 22 December 2026), after the welcome
 * splash (`ready`); and whenever they press "Design" in the top bar or the account menu (23 December). Closing the first
 * one without choosing keeps the dashboard, and it is not asked again.
 */
export function DesignChoice({ ready }: { ready: boolean }) {
  const { tr } = useFmt();
  const user = useUser();
  const router = useRouter();
  const live = useSiteLive();
  const chosen = useChosenDesign();
  const asked = useDesignsAsked();
  const galaxy = useId();
  const first = chosen === null;
  const open = ready && (first || asked);
  // Changing to "Dashboard" also opens the dashboard page (22 December); someone without that page stays on theirs.
  const home = !first && !hiddenNavKeys(live, user).includes("dashboard") ? navFor(user.role).find((n) => n.key === "dashboard")?.href : undefined;
  // Downloaded before the press, so it opens at once.
  useEffect(() => {
    if (open && home) router.prefetch(home);
  }, [open, home, router]);
  // Signed out with it open: the next person doesn't find it open.
  useEffect(() => closeDesigns, []);
  const pick = (d: Design) => {
    closeDesigns();
    if (d === chosen) return;
    const from = chosen;
    if (d === "dashboard" && home) {
      // From Nodes only the address: the frame then asks for the page of whatever address it is (app-frame.tsx).
      if (from === "nodes") window.history.pushState(null, "", home);
      else router.push(home);
    }
    setDesign(user.id, d);
  };
  const card = (key: Design, big = false) => {
    const { ar, en, aboutAr, aboutEn } = DESIGNS[key];
    return (
      <button key={key} type="button" aria-pressed={first ? undefined : key === chosen} onClick={() => pick(key)} className={cn("design-card", big && "is-big")}>
        {key === "planets" ? <PlanetsPicture /> : key === "nodes" ? <NodesPicture /> : <DashboardPicture />}
        <span className="flex min-w-0 flex-col gap-1 px-1 pb-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className={cn("font-semibold", big && "text-lg")}>{tr(ar, en)}</span>
            {key === RECOMMENDED && <span className="design-best">{tr("نوصي به", "Recommended")}</span>}
            {key === chosen && (
              <span className="ms-auto flex items-center gap-1 text-xs text-muted">
                <Check size={14} aria-hidden="true" />
                {tr("تستعمله الآن", "In use")}
              </span>
            )}
          </span>
          <span className={cn("leading-relaxed text-muted", big ? "text-sm" : "text-[13px]")}>{tr(aboutAr, aboutEn)}</span>
        </span>
      </button>
    );
  };
  return (
    <Dialog open={open} onClose={() => (first ? pick("dashboard") : closeDesigns())} title={tr("كيف تحب أن ترى المنصة؟", "How would you like to see the platform?")} className="max-w-5xl">
      <div className="flex flex-col gap-4">
        <div className="design-choices">
          {card(RECOMMENDED, true)}
          {/* The galaxy: one design with two looks (Yasser, 23 December 2026: "the planets and the dashboard in one
              category… Nodes is a whole different design"). */}
          <section aria-labelledby={galaxy} className="design-group">
            <div className="px-1">
              <h3 id={galaxy} className="text-lg font-semibold">
                {tr("المجرة", "Galaxy")}
              </h3>
              <p className="text-sm leading-relaxed text-muted">{tr("تصميم داكن بصفحات كاملة، وله شكلان:", "A dark design with full pages, in two looks:")}</p>
            </div>
            <div className="design-pair">{GALAXY.map((key) => card(key))}</div>
          </section>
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
  return useChosenDesign() === null ? null : children;
}

/** A page beside its planet, small planets round it. */
function PlanetsPicture() {
  return (
    <svg viewBox="0 0 240 132" aria-hidden="true" className="design-picture">
      <g className="dp-line">
        <ellipse cx="120" cy="66" rx="92" ry="42" />
        <path d="M120 66 38 48M120 66 78 103M120 66 172 101M120 66 205 50M120 66 122 24" />
      </g>
      {[
        [38, 48, 9, 1],
        [78, 103, 11, 2],
        [172, 101, 8, 3],
        [205, 50, 11, 4],
        [122, 24, 7, 5],
      ].map(([x, y, r, tone]) => (
        <circle key={tone} cx={x} cy={y} r={r} style={{ fill: `var(--gx-planet-${tone})` }} />
      ))}
      <circle cx="120" cy="66" r="19" className="dp-sun" />
    </svg>
  );
}

/** The big circle, one of its nodes with nodes of its own, and the small window beside one (Nodes' own colours). */
const NODE_ARMS: [number, number, number][] = [[30, 40, 5.4], [26, 74, 4.4], [47, 104, 5.4], [80, 116, 4.4], [55, 21, 4.4], [86, 17, 5]];
const NODE_GROWN: [number, number, number][] = [[121, 28, 4.6], [149, 21, 5.4], [172, 43, 6.2], [124, 86, 5], [148, 96, 4.4]];
function NodesPicture() {
  const arms = (x: number, y: number, to: [number, number, number][]) =>
    to.map(([a, b, r]) => (
      <g key={`${a}-${b}`}>
        <line x1={x} y1={y} x2={a} y2={b} strokeWidth="1.7" />
        <circle cx={a} cy={b} r={r} stroke="none" />
      </g>
    ));
  return (
    <svg viewBox="0 0 240 132" aria-hidden="true" className="design-picture" style={{ background: "#f5f5f5" }} fill="#211d1e" stroke="#211d1e">
      {arms(66, 66, NODE_ARMS)}
      <line x1="66" y1="66" x2="142" y2="60" strokeWidth="2.4" />
      {arms(142, 60, NODE_GROWN)}
      <circle cx="66" cy="66" r="16" stroke="none" />
      <circle cx="142" cy="60" r="11" stroke="none" />
      <line x1="172" y1="43" x2="188" y2="47" strokeWidth="1.7" />
      <rect x="186" y="26" width="46" height="60" rx="6" fill="#ffffff" strokeWidth="1.3" />
      <rect x="192" y="33" width="24" height="4" rx="2" stroke="none" />
      {[43, 50, 57].map((y) => (
        <rect key={y} x="192" y={y} width={y === 57 ? 20 : 34} height="3" rx="1.5" stroke="none" opacity="0.28" />
      ))}
      <rect x="192" y="70" width="18" height="9" rx="4.5" stroke="none" />
    </svg>
  );
}

/** The menu at the side, numbers on top and a list under them. */
function DashboardPicture() {
  return (
    <svg viewBox="0 0 240 132" aria-hidden="true" className="design-picture rtl:-scale-x-100">
      <rect x="10" y="10" width="44" height="112" rx="7" className="dp-card" />
      {[24, 42, 60, 78].map((y, i) => (
        <g key={y}>
          <circle cx="21" cy={y} r="4" className={i === 1 ? "dp-on" : "dp-ink"} />
          <rect x="29" y={y - 2} width="18" height="4" rx="2" className={i === 1 ? "dp-on" : "dp-ink"} />
        </g>
      ))}
      {[64, 120, 176].map((x) => (
        <g key={x}>
          <rect x={x} y="10" width="50" height="34" rx="7" className="dp-card" />
          <rect x={x + 8} y="19" width="20" height="8" rx="3" className="dp-on" />
          <rect x={x + 8} y="32" width="30" height="4" rx="2" className="dp-ink" />
        </g>
      ))}
      <rect x="64" y="52" width="162" height="70" rx="7" className="dp-card" />
      {[66, 82, 98].map((y, i) => (
        <g key={y}>
          <rect x="76" y={y} width={[70, 54, 62][i]} height="5" rx="2.5" className="dp-ink" />
          <rect x="182" y={y} width="32" height="5" rx="2.5" className={i === 0 ? "dp-on" : "dp-ink"} />
        </g>
      ))}
    </svg>
  );
}
