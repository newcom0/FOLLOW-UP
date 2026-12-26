import { onRing, ringRound, type Box } from "./layout";

/**
 * The ink standing still: the ring, the node on it, and what it leaves behind as circles, each smaller and lighter. For
 * people who asked for less motion, and for a computer that cannot draw the moving ink well.
 */
export function drawStill(canvas: HTMLCanvasElement, middle: Box, w: number, h: number, colors: { soft: string; ink: string }) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const g = canvas.getContext("2d");
  if (!g) return;
  g.scale(dpr, dpr);
  const ring = ringRound(middle, w, h);
  g.strokeStyle = colors.soft;
  g.lineWidth = 3;
  g.beginPath();
  g.ellipse(ring.x, ring.y, ring.rx, ring.ry, 0, 0, Math.PI * 2);
  g.stroke();
  // From the last circle to the node itself, along the ring's upper side.
  const last = 13;
  const small = w < 768;
  const from = small ? -1.2 : -0.62;
  const size = small ? 0.65 : 1;
  for (let i = last; i >= 0; i--) {
    const at = onRing(ring, from - i * (0.05 + i * 0.006));
    g.fillStyle = i > 6 ? colors.soft : colors.ink;
    g.beginPath();
    g.arc(at.x, at.y, size * (i === 0 ? 20 : 15 * (1 - i / (last + 1)) + 1.5), 0, Math.PI * 2);
    g.fill();
  }
}
