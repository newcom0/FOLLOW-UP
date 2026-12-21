import { existsSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EMOJI_GROUPS } from "@/features/chat/emoji";
import { QUICK_REACTIONS } from "@/features/chat/rules";
import { isPictureBadge, SPECIAL_BADGES } from "@/shared/lib/special";
import { emojiKey, splitEmoji } from "@/shared/ui/emoji-text";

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

  // Every set: Apple's (the default, 17 December 2026, which has the flags too), Fluent's flat and 3D (15 December 2026).
  it.each([
    ["public/emoji-apple", []],
    ["public/emoji-flat", ["🇮🇶"]],
    ["public/emoji", ["🇮🇶"]],
  ])("%s has a picture for every emoji the picker and the quick reactions offer", (dir, notThere) => {
    const offered = [...new Set([...EMOJI_GROUPS.flatMap((g) => [g.icon, ...g.emoji]), ...QUICK_REACTIONS])];
    const missing = offered.filter((e) => !existsSync(`${dir}/${emojiKey(e)}.webp`));
    expect(missing).toEqual(notThere);
  });

  it.each(["public/emoji-apple", "public/emoji-flat", "public/emoji"])("%s has a picture for every special member badge", (dir) => {
    // The coloured scorpions are pictures of their own (public/badges), not emoji.
    expect(SPECIAL_BADGES.filter((e) => !isPictureBadge(e) && !existsSync(`${dir}/${emojiKey(e)}.webp`))).toEqual([]);
  });

  it("the flat and 3D sets have the same emoji", () => {
    const names = (dir: string) => readdirSync(dir).filter((f) => f.endsWith(".webp")).sort();
    expect(names("public/emoji-flat")).toEqual(names("public/emoji"));
  });
});
