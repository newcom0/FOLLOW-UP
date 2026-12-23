import { describe, expect, it } from "vitest";
import { blockedNote, hear, howMany, lateNote, lockedNote, openBugs, openNote, unopenedNote, unreadMessages, unreadNote, unsentNote, urgentBugs } from "@/features/nodes-map/words";
import type { Fmt } from "@/shared/lib/format";

const f = (lang: "ar" | "en") => ({ lang, tr: (ar: string, en: string) => (lang === "ar" ? ar : en) }) as Fmt;
const all = (say: typeof lateNote, lang: "ar" | "en") => [1, 2, 3, 11].map((n) => say(n, f(lang)));

describe("the counted lines under the circles", () => {
  it("has the Arabic forms for one, two and more", () => {
    expect(all(lateNote, "ar")).toEqual(["مهمة متأخرة", "مهمتان متأخرتان", "3 متأخرة", "11 متأخرة"]);
    expect(all(blockedNote, "ar")).toEqual(["مهمة متوقفة", "مهمتان متوقفتان", "3 متوقفة", "11 متوقفة"]);
    expect(all(openNote, "ar")[1]).toBe("مهمتان مفتوحتان");
    expect(all(lockedNote, "ar")).toEqual(["حساب مقفل", "حسابان مقفلان", "3 مقفلة", "11 مقفلة"]);
  });
  it("counts notes by what is still to do with them", () => {
    expect(all(unreadNote, "ar")).toEqual(["واحدة لم تقرأها", "اثنتان لم تقرأهما", "3 لم تقرأها", "11 لم تقرأها"]);
    expect(all(unopenedNote, "ar").slice(0, 2)).toEqual(["واحدة لم تفتحها", "اثنتان لم تفتحهما"]);
    expect(all(unsentNote, "ar").slice(0, 2)).toEqual(["واحدة لم تُرسل", "اثنتان لم تُرسلا"]);
  });
  it("uses the masculine for bugs, and the singular noun from eleven on", () => {
    expect(all(openBugs, "ar")).toEqual(["خطأ مفتوح", "خطآن مفتوحان", "3 أخطاء مفتوحة", "11 خطأً مفتوحاً"]);
    expect(all(urgentBugs, "ar")[3]).toBe("11 خطأً عاجلاً");
    expect(all(unreadMessages, "ar")[3]).toBe("11 رسالة غير مقروءة");
  });
  it("says one message and two messages in English", () => {
    expect(all(unreadMessages, "en").slice(0, 2)).toEqual(["1 unread message", "2 unread messages"]);
  });
});

describe("what is only drawn on a circle, in words", () => {
  it("joins what there is, and says nothing when there is nothing", () => {
    expect(hear(f("en"), "Important", false, undefined, "Sara")).toBe("Important, Sara");
    expect(hear(f("ar"), "مهم", "سارة")).toBe("مهم، سارة");
    expect(hear(f("en"), false, undefined)).toBeUndefined();
  });
  it("says the bare number in a circle", () => {
    expect([howMany(4, f("ar")), howMany(4, f("en"))]).toEqual(["العدد 4", "4 of them"]);
  });
});
