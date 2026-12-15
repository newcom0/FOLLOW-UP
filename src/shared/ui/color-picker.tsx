import { Pipette } from "lucide-react";
import { useRef, useState, useSyncExternalStore, type KeyboardEvent, type PointerEvent } from "react";
import { useFmt } from "@/shared/lib/i18n";

/** "#rrggbb", any case. */
export const HEX_COLOR = /^#[0-9a-f]{6}$/i;

/** Hue 0–360, saturation and value 0–1 → "#rrggbb". */
export function hsvToHex(h: number, s: number, v: number) {
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return Math.round(255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))));
  };
  return `#${[f(5), f(3), f(1)].map((x) => x.toString(16).padStart(2, "0")).join("")}`;
}

/** "#rrggbb" → hue 0–360, saturation and value 0–1. */
export function hexToHsv(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((x) => x / 255);
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  let h = 0;
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s: max ? d / max : 0, v: max };
}

/** The browser's screen dropper (Chrome and Edge have it; Safari and Firefox don't). Not in TypeScript's lists yet. */
type EyeDropperApi = { new (): { open: () => Promise<{ sRGBHex: string }> } };
const dropper = () => (typeof window === "undefined" ? undefined : (window as unknown as { EyeDropper?: EyeDropperApi }).EyeDropper);
const noChange = () => () => {};

const clamp = (n: number) => Math.min(1, Math.max(0, n));

/**
 * A colour picker like Discord's (Ali, TSK-1105, 15 December 2026: "for banners and roles"): a square where the colour
 * gets stronger to the right and darker downwards, a rainbow bar under it for the hue, and, where the browser has one,
 * a dropper that takes a colour from anywhere on the screen. Drag on the square or use its arrows (Shift for big
 * steps). `value` and `onChange` are "#rrggbb". Always left to right, like every colour picker, also in Arabic.
 */
export function ColorPicker({ value, onChange, disabled, label }: { value: string; onChange: (hex: string) => void; disabled?: boolean; label: string }) {
  const { tr } = useFmt();
  const box = useRef<HTMLDivElement>(null);
  const hsv = hexToHsv(HEX_COLOR.test(value) ? value : "#8a8f98");
  // The hue is kept here too: a grey, white or black has none, and dragging to a corner must not lose it.
  const [hue, setHue] = useState(hsv.h);
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    if (hsv.s > 0 && hsv.v > 0) setHue(hsv.h);
  }
  const { s, v } = hsv;
  const canDrop = useSyncExternalStore(noChange, () => !!dropper(), () => false);

  const pick = (e: PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    onChange(hsvToHex(hue, clamp((e.clientX - r.left) / r.width), 1 - clamp((e.clientY - r.top) / r.height)));
  };
  const keys = (e: KeyboardEvent) => {
    const step = e.shiftKey ? 0.1 : 0.02;
    const moves: Record<string, [number, number]> = { ArrowRight: [step, 0], ArrowLeft: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    const m = moves[e.key];
    if (!m) return;
    e.preventDefault();
    onChange(hsvToHex(hue, clamp(s + m[0]), clamp(v + m[1])));
  };
  const takeFromScreen = async () => {
    const Drop = dropper();
    if (!Drop) return;
    try {
      const { sRGBHex } = await new Drop().open();
      if (HEX_COLOR.test(sRGBHex)) onChange(sRGBHex.toLowerCase());
    } catch {
      // Escape closes the dropper: nothing changes.
    }
  };

  return (
    <div dir="ltr" className="flex w-60 max-w-full flex-col gap-3">
      <div
        ref={box}
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={label}
        aria-disabled={disabled || undefined}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(s * 100)}
        aria-valuetext={tr(`${value}، القوة ${Math.round(s * 100)}٪، الإضاءة ${Math.round(v * 100)}٪`, `${value}, strength ${Math.round(s * 100)}%, brightness ${Math.round(v * 100)}%`)}
        onKeyDown={disabled ? undefined : keys}
        onPointerDown={
          disabled
            ? undefined
            : (e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                pick(e);
              }
        }
        onPointerMove={disabled ? undefined : (e) => e.currentTarget.hasPointerCapture(e.pointerId) && pick(e)}
        className="relative h-40 w-full touch-none rounded-lg shadow-[inset_0_0_0_1px_rgb(0_0_0/0.12)] outline-offset-2 aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
        style={{
          cursor: disabled ? undefined : "crosshair",
          background: `linear-gradient(to top, #000, rgb(0 0 0 / 0)), linear-gradient(to right, #fff, ${hsvToHex(hue, 1, 1)})`,
        }}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgb(0_0_0/0.4),0_2px_6px_rgb(0_0_0/0.3)]"
          style={{ left: `${s * 100}%`, top: `${(1 - v) * 100}%`, background: value }}
        />
      </div>
      <div className="flex items-center gap-2">
        <input
          type="range"
          min={0}
          max={359}
          value={Math.round(hue)}
          disabled={disabled}
          aria-label={tr("درجة اللون", "Hue")}
          onChange={(e) => {
            const h = Number(e.target.value);
            setHue(h);
            // A grey has no hue: moving the bar gives it some colour, like Discord does.
            onChange(hsvToHex(h, s || 1, v || 1));
          }}
          className="hue-bar h-3 min-w-0 flex-1 cursor-pointer appearance-none rounded-full disabled:cursor-not-allowed"
          style={{ background: "linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)" }}
        />
        {canDrop && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => void takeFromScreen()}
            aria-label={tr("التقط لوناً من الشاشة", "Pick a colour from the screen")}
            title={tr("التقط لوناً من الشاشة", "Pick a colour from the screen")}
            className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-line text-muted hover:bg-chip hover:text-text disabled:opacity-50"
          >
            <Pipette size={15} aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}
