// The demo's GIFs: the real server searches GIPHY (docs/backend.md section 11), which the demo can't reach without a
// key, so it offers a dozen small moving pictures of its own (an emoji that bounces), found by their Arabic or English
// name. Only the demo backend (./mock.ts) uses them.
import type { GifItem } from "./types";

const bouncing = (emoji: string, bg: string) =>
  "data:image/svg+xml," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="150" viewBox="0 0 200 150"><rect width="200" height="150" fill="${bg}"/>` +
      `<text x="100" y="100" font-size="70" text-anchor="middle">${emoji}<animateTransform attributeName="transform" type="translate" values="0 0;0 -14;0 0" dur="0.9s" repeatCount="indefinite"/></text></svg>`,
  );

const RAW: [string, string, string, string][] = [
  ["👏", "تصفيق", "Applause", "#f6e3c7"],
  ["🙏", "شكراً", "Thank you", "#e3efe6"],
  ["🎉", "ممتاز", "Great job", "#efe0f3"],
  ["👍", "موافق", "OK", "#e1ebf6"],
  ["😂", "ضحك", "Laughing", "#fbeec2"],
  ["❤️", "حب", "Love", "#f8dfe3"],
  ["🤔", "تفكير", "Thinking", "#e8e6df"],
  ["🔥", "رائع", "Fire", "#fbe2d2"],
  ["☀️", "صباح الخير", "Good morning", "#fdf1c9"],
  ["👋", "مرحباً", "Hello", "#e2f1f1"],
  ["🏆", "أحسنت", "Well done", "#f3ead0"],
  ["☕", "قهوة", "Coffee", "#eadfd6"],
];

export const DEMO_GIFS: (GifItem & { title_en: string })[] = RAW.map(([emoji, ar, en, bg], i) => ({
  id: `demo-${i + 1}`,
  title: ar,
  title_en: en,
  preview_url: bouncing(emoji, bg),
  width: 200,
  height: 150,
}));
