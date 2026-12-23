import { Settings2 } from "lucide-react";
import { DESIGN_KEYS, setDesign, useChosenDesign, type Design } from "@/shared/lib/design";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { Dialog } from "@/shared/ui";
import { DESIGNS } from "./design-switch";

/**
 * The first time someone signs in, once: which design to use, each drawn small, and a note saying where to change it
 * later (Yasser, 22 December 2026). It waits for the welcome splash to end (`ready`). Closing it without choosing keeps
 * the dashboard, and it is not asked again.
 */
export function DesignChoice({ ready }: { ready: boolean }) {
  const { tr } = useFmt();
  const user = useUser();
  const chosen = useChosenDesign();
  const pick = (d: Design) => setDesign(user.id, d);
  return (
    <Dialog open={ready && chosen === null} onClose={() => pick("dashboard")} title={tr("كيف تحب أن ترى المنصة؟", "How would you like to see the platform?")} className="max-w-4xl">
      <div className="flex flex-col gap-4">
        <div className="grid gap-3 sm:grid-cols-3">
          {DESIGN_KEYS.map((key) => (
            <button key={key} type="button" onClick={() => pick(key)} className="design-card">
              {key === "planets" ? <PlanetsPicture /> : key === "nodes" ? <NodesPicture /> : <DashboardPicture />}
              <span className="flex flex-col gap-1 px-1 pb-1">
                <span className="font-semibold">{tr(DESIGNS[key].ar, DESIGNS[key].en)}</span>
                <span className="text-[13px] leading-relaxed text-muted">{tr(DESIGNS[key].aboutAr, DESIGNS[key].aboutEn)}</span>
              </span>
            </button>
          ))}
        </div>
        <p className="flex items-start gap-2.5 text-[13px] leading-relaxed text-muted">
          <Settings2 size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-accent-ink" />
          {tr("يمكنك تغييره في أي وقت من الإعدادات: اضغط صورتك أعلى الصفحة، ثم «التصميم».", "You can change it any time in the settings: press your picture at the top of the page, then “Design”.")}
        </p>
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

/** The big circle and its nodes, in the ring (Nodes' own colours, whatever the theme now). */
const NODE_ARMS = [46, 34, 48, 30, 45, 38, 47, 33, 44, 36].map((far, i) => {
  const turn = (i / 10) * Math.PI * 2 - Math.PI / 2.3;
  return { x: +(120 + Math.cos(turn) * far).toFixed(1), y: +(66 + Math.sin(turn) * far).toFixed(1), r: i % 3 ? 4.2 : 5.4 };
});
function NodesPicture() {
  return (
    <svg viewBox="0 0 240 132" aria-hidden="true" className="design-picture" style={{ background: "#f5f5f5" }} fill="#211d1e" stroke="#211d1e">
      <circle cx="120" cy="66" r="60" fill="none" strokeWidth="1.3" />
      {NODE_ARMS.map((n) => (
        <g key={`${n.x}-${n.y}`}>
          <line x1="120" y1="66" x2={n.x} y2={n.y} strokeWidth="1.8" />
          <circle cx={n.x} cy={n.y} r={n.r} stroke="none" />
        </g>
      ))}
      <circle cx="120" cy="66" r="17" stroke="none" />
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
