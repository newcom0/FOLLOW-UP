import { RotateCcw } from "lucide-react";
import { useRef, type KeyboardEvent, type PointerEvent } from "react";
import { GREEN, hexOf, setGlowColour, useGlowColour, WHITE, wheelColour, type Place } from "@/shared/lib/glow-colour";
import { useFmt } from "@/shared/lib/i18n";

/** The wheel's hues by name, thirty degrees each, red first: for who hears the wheel. */
const NAMES = [
  ["أحمر", "red"], ["برتقالي", "orange"], ["أصفر", "yellow"], ["ليموني", "lime"], ["أخضر", "green"], ["أخضر بحري", "sea green"],
  ["سماوي", "cyan"], ["أزرق فاتح", "sky blue"], ["أزرق", "blue"], ["بنفسجي", "violet"], ["أرجواني", "magenta"], ["وردي", "pink"],
] as const;
export const hueName = ({ hue, strength }: Place) => (strength < WHITE ? (["أبيض", "white"] as const) : NAMES[Math.round(hue / 30) % 12]);

/** From the middle of the wheel, in halves of it (1: its edge), to a place on it. A press past the edge counts as the edge. */
export const placeAt = (x: number, y: number): Place => ({ hue: ((Math.atan2(x, -y) * 180) / Math.PI + 360) % 360, strength: Math.min(1, Math.hypot(x, y)) });
/** …and where that place is, in hundredths of the wheel. */
export const spotOf = ({ hue, strength }: Place) => ({ x: 50 + 50 * strength * Math.sin((hue * Math.PI) / 180), y: 50 - 50 * strength * Math.cos((hue * Math.PI) / 180) });

/**
 * The colour of the theme that is only a dashboard, chosen on a wheel with every colour (Yasser, 31 December 2026: "a
 * colour circle, and it should have all colours, and I choose the colour of the dashboard theme"). The page behind the
 * window changes while the point is pulled. `onWear`: a colour was chosen while another theme is on, so this one is put on.
 * From the keyboard: the arrows to the sides go round, up and down go to the edge and to the middle (Shift: big steps).
 */
export function GlowWheel({ onWear }: { onWear: () => void }) {
  const { tr } = useFmt();
  const chosen = useGlowColour(), at = chosen ?? GREEN;
  const wheel = useRef<HTMLDivElement>(null);
  const frame = useRef(0);

  const pick = (e: PointerEvent) => {
    const r = wheel.current!.getBoundingClientRect();
    const next = placeAt(((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1);
    // Once for each picture, however often the mouse says where it is.
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => setGlowColour(next));
  };
  const keys = (e: KeyboardEvent) => {
    const turn = e.shiftKey ? 30 : 5, out = e.shiftKey ? 0.2 : 0.05;
    const step: Record<string, [number, number]> = { ArrowRight: [turn, 0], ArrowLeft: [-turn, 0], ArrowUp: [0, out], ArrowDown: [0, -out] };
    const by = step[e.key];
    if (!by) return;
    e.preventDefault();
    setGlowColour({ hue: (at.hue + by[0] + 360) % 360, strength: at.strength + by[1] });
    onWear();
  };
  const spot = spotOf(at), name = hueName(at);
  return (
    <div className="glow-pick">
      <div
        ref={wheel}
        role="slider"
        tabIndex={0}
        dir="ltr"
        aria-label={tr("لون اللوحة المتوهّجة", "The colour of the glowing dashboard")}
        aria-valuemin={0}
        aria-valuemax={359}
        aria-valuenow={Math.round(at.hue)}
        aria-valuetext={tr(`${name[0]}، القوة ${Math.round(at.strength * 100)}٪`, `${name[1]}, strength ${Math.round(at.strength * 100)}%`)}
        onKeyDown={keys}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          pick(e);
        }}
        onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && pick(e)}
        onPointerUp={onWear}
        className="glow-wheel"
      >
        <span aria-hidden="true" style={{ left: `${spot.x}%`, top: `${spot.y}%`, background: hexOf(wheelColour(at)) }} />
      </div>
      <div className="glow-words">
        <b>{tr("لون اللوحة", "Its colour")}</b>
        <p>{tr("اختر أي لون من الدائرة، فتلبسه اللوحة كلها.", "Choose any colour on the wheel, and the whole dashboard wears it.")}</p>
        {chosen && (
          <button type="button" onClick={() => setGlowColour(null)} className="glow-back">
            <RotateCcw size={14} aria-hidden="true" />
            {tr("الأخضر كما كان", "Back to green")}
          </button>
        )}
      </div>
    </div>
  );
}
