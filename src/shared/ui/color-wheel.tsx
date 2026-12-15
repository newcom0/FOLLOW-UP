import { useRef, type KeyboardEvent, type PointerEvent } from "react";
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

const SIZE = 168;

/**
 * A colour wheel: the hue goes round (red at the top, clockwise), the colour gets stronger from the white centre to the
 * edge, and a slider below sets how bright it is. Drag on the wheel, or use the arrows on it (left/right turn the hue,
 * up/down change the strength). `value` and `onChange` are "#rrggbb".
 */
export function ColorWheel({ value, onChange, disabled, label }: { value: string; onChange: (hex: string) => void; disabled?: boolean; label: string }) {
  const { tr } = useFmt();
  const box = useRef<HTMLDivElement>(null);
  const { h, s, v } = hexToHsv(HEX_COLOR.test(value) ? value : "#8a8f98");
  // Bright enough to see the thumb's place even when the slider is low.
  const brightness = Math.max(v, 0.01);

  const pick = (e: PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2);
    const dy = e.clientY - (r.top + r.height / 2);
    const angle = ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360;
    onChange(hsvToHex(angle, Math.min(1, Math.hypot(dx, dy) / (r.width / 2)), brightness));
  };
  const keys = (e: KeyboardEvent) => {
    const step = e.shiftKey ? 15 : 5;
    const moves: Record<string, [number, number]> = { ArrowRight: [step, 0], ArrowLeft: [-step, 0], ArrowUp: [0, step / 100], ArrowDown: [0, -step / 100] };
    const m = moves[e.key];
    if (!m) return;
    e.preventDefault();
    onChange(hsvToHex((h + m[0] + 360) % 360, Math.min(1, Math.max(0, s + m[1])), brightness));
  };
  const rad = (h * Math.PI) / 180;
  const x = 50 + Math.sin(rad) * s * 50;
  const y = 50 - Math.cos(rad) * s * 50;

  return (
    <div className="flex flex-col items-center gap-3" style={{ width: SIZE }}>
      <div
        ref={box}
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={label}
        aria-disabled={disabled || undefined}
        aria-valuemin={0}
        aria-valuemax={360}
        aria-valuenow={Math.round(h)}
        aria-valuetext={value}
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
        className="relative touch-none rounded-full shadow-[inset_0_0_0_1px_rgb(0_0_0/0.12)] outline-offset-4 aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
        style={{
          width: SIZE,
          height: SIZE,
          cursor: disabled ? undefined : "crosshair",
          background: "radial-gradient(circle closest-side, #fff, rgb(255 255 255 / 0)), conic-gradient(#f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)",
        }}
      >
        {/* The brightness: a black veil over the wheel. */}
        <span aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-full bg-black" style={{ opacity: 1 - v }} />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white shadow-[0_0_0_1px_rgb(0_0_0/0.35),0_2px_6px_rgb(0_0_0/0.3)]"
          style={{ left: `${x}%`, top: `${y}%`, background: value }}
        />
      </div>
      <input
        type="range"
        min={0}
        max={100}
        value={Math.round(v * 100)}
        disabled={disabled}
        aria-label={tr("الإضاءة", "Brightness")}
        onChange={(e) => onChange(hsvToHex(h, s, Number(e.target.value) / 100))}
        className="h-2 w-full cursor-pointer appearance-none rounded-full disabled:cursor-not-allowed"
        style={{ background: `linear-gradient(to right, #000, ${hsvToHex(h, s, 1)})` }}
        dir="ltr"
      />
    </div>
  );
}
