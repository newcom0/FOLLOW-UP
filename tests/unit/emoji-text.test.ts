import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EMOJI_GROUPS } from "@/features/chat/emoji";
import { QUICK_REACTIONS } from "@/features/chat/rules";
import { isPictureBadge, SPECIAL_BADGES } from "@/shared/lib/special";
import { emojiKey, emojiSrc, splitEmoji } from "@/shared/ui/emoji-text";

// Yasser, 8 December 2026: emoji look the same on every device, as Fluent 3D pictures (public/emoji).
describe("emoji drawn as pictures", () => {
  it("cuts text into plain parts and whole emoji", () => {
    expect(splitEmoji("تم 👍 شكراً")).toEqual([{ text: "تم " }, { emoji: "👍" }, { text: " شكراً" }]);
    // A skin tone, a joined person, a heart with FE0F and a keycap each stay one emoji.
    expect(splitEmoji("👍🏽👩‍💻❤️1️⃣").map((p) => p.emoji)).toEqual(["👍🏽", "👩‍💻", "❤️", "1️⃣"]);
    // A flag is one emoji, not two letters.
    expect(splitEmoji("🇮🇶")).toEqual([{ emoji: "🇮🇶" }]);
  });

  it("leaves signs that are text by default, and plain numbers, as text", () => {
    expect(splitEmoji("© 2026 ↔ 10#")).toEqual([{ text: "© 2026 ↔ 10#" }]);
    expect(splitEmoji("")).toEqual([]);
  });

  it("names the picture by its code points, without FE0F", () => {
    expect(emojiKey("👍")).toBe("1f44d");
    expect(emojiKey("❤️")).toBe("2764");
    expect(emojiKey("👩‍💻")).toBe("1f469-200d-1f4bb");
  });

  // Apple's set, the only one since 21 December 2026 (it has the flags too).
  it("the Apple set has a picture for every emoji the picker and the quick reactions offer", () => {
    const offered = [...new Set([...EMOJI_GROUPS.flatMap((g) => [g.icon, ...g.emoji]), ...QUICK_REACTIONS])];
    expect(offered.filter((e) => !existsSync(`public/emoji-apple/${emojiKey(e)}.webp`))).toEqual([]);
  });

  it("the Apple set has a picture for every special member badge", () => {
    // The coloured scorpions are pictures of their own (public/badges), not emoji.
    expect(SPECIAL_BADGES.filter((e) => !isPictureBadge(e) && !existsSync(`public/emoji-apple/${emojiKey(e)}.webp`))).toEqual([]);
  });

  it("has the skin colours too, as a phone's keyboard sends them", () => {
    for (const e of ["👍🏽", "🙏🏻", "☝🏿", "👩🏽‍💻", "🤷🏾‍♂️", "👩🏽‍🤝‍👨🏿"]) expect(existsSync(`public/emoji-apple/${emojiKey(e)}.webp`), e).toBe(true);
  });

  // 29 December 2026: a browser that had seen the first scorpion kept showing it, since its address had not changed.
  it("the address of a picture says which set it is from, so a changed one is taken again", () => {
    const [file, set] = emojiSrc("🦂").split("?v=");
    expect(existsSync(`public${file}`)).toBe(true);
    expect(Number(set)).toBeGreaterThan(1);
  });

  it("the flat and 3D sets are gone", () => {
    expect(existsSync("public/emoji-flat")).toBe(false);
    expect(existsSync("public/emoji")).toBe(false);
  });
});

// Yasser, 29 December 2026: "the emojis should all be the apple ones", also in the box one writes in.
describe("the emoji font", () => {
  const css = readFileSync("src/app/emoji-font.css", "utf8");
  const files = readdirSync("public/emoji-font").filter((f) => f.endsWith(".ttf"));
  const ranges = [...css.matchAll(/unicode-range: ([^;]+);/g)].flatMap((m) => m[1].split(", ").map((r) => r.slice(2).split("-").map((h) => parseInt(h, 16))));
  const covered = (c: number) => ranges.some(([from, to = from]) => c >= from && c <= to);

  it("its styles name exactly the files that are there, each under half a megabyte or little more", () => {
    expect([...css.matchAll(/emoji-font\/([^"]+)"/g)].map((m) => m[1]).sort()).toEqual(files.sort());
    for (const f of files) expect(statSync(`public/emoji-font/${f}`).size, f).toBeLessThan(700 * 1024);
  });

  it("covers every picture of the set, and is asked after the site's own font", () => {
    const missing = readdirSync("public/emoji-apple").filter((f) => f.endsWith(".webp") && !f.slice(0, -5).split("-").every((h) => covered(parseInt(h, 16))));
    expect(missing, "run node scripts/make-emoji-font.mjs").toEqual([]);
    // Before it, plain digits would be looked for in the emoji font: a keycap (1️⃣) is made of one.
    expect(readFileSync("src/app/styles.css", "utf8")).toContain('--font-sans: "Readex Pro Variable", "Readex Pro Fallback", "P3 Emoji", system-ui');
  });
});
