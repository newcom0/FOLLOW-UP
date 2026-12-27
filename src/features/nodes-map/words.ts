// The short lines under the circles that count something, in the forms Arabic has for one, two and more. One place, so a
// project, a track, a team and a person all say it the same way (tests/unit/nodes-map-words.test.ts).
import type { Fmt } from "@/shared/lib/format";

/** What is only drawn on a circle (a number in it, the red point), in words for who can't see it: said after its name and its line. */
export const hear = (f: Fmt, ...parts: (string | false | undefined)[]) => parts.filter(Boolean).join(f.tr("، ", ", ")) || undefined;

/** The start of a longer text, on one line. */
export const brief = (text: string | undefined, most = 130) => {
  const line = (text ?? "").replace(/\s+/g, " ").trim();
  return [...line].length > most ? `${[...line].slice(0, most - 1).join("").trimEnd()}…` : line || undefined;
};

/** The number in a circle whose name already says what is counted. */
export const howMany = (n: number, f: Fmt) => f.tr(`العدد ${n}`, `${n} of them`);

/** Under what stands beside the rest and did not come. */
export const notLoaded = (f: Fmt) => f.tr("تعذّر تحميلها", "Could not be loaded");

/** `one` and `two` say the number themselves; from three on it stands before `few` ("3 أخطاء"), from eleven on before `many` ("11 خطأً"). */
const said = (one: string, two: string, few: string, en: string, enMany = en, many = few) => (n: number, f: Fmt) =>
  f.tr(n === 1 ? one : n === 2 ? two : `${n} ${n % 100 >= 3 && n % 100 <= 10 ? few : many}`, `${n} ${n === 1 ? en : enMany}`);

// Tasks
export const lateNote = said("مهمة متأخرة", "مهمتان متأخرتان", "متأخرة", "late");
export const blockedNote = said("مهمة متوقفة", "مهمتان متوقفتان", "متوقفة", "blocked");
export const openNote = said("مهمة مفتوحة", "مهمتان مفتوحتان", "مفتوحة", "open");
export const reviewNote = said("مهمة قيد المراجعة", "مهمتان قيد المراجعة", "قيد المراجعة", "in review");
// Bugs
export const openBugs = said("خطأ مفتوح", "خطآن مفتوحان", "أخطاء مفتوحة", "open bug", "open bugs", "خطأً مفتوحاً");
export const urgentBugs = said("خطأ عاجل", "خطآن عاجلان", "أخطاء عاجلة", "urgent bug", "urgent bugs", "خطأً عاجلاً");
export const lateBugs = said("خطأ متأخر", "خطآن متأخران", "أخطاء متأخرة", "late bug", "late bugs", "خطأً متأخراً");
// Notes and messages
export const unsentNote = said("واحدة لم تُرسل", "اثنتان لم تُرسلا", "لم تُرسل", "not sent");
export const unopenedNote = said("واحدة لم تفتحها", "اثنتان لم تفتحهما", "لم تفتحها", "not opened");
export const unreadNote = said("واحدة لم تقرأها", "اثنتان لم تقرأهما", "لم تقرأها", "not read");
export const unreadMessages = said("رسالة غير مقروءة", "رسالتان غير مقروءتين", "رسائل غير مقروءة", "unread message", "unread messages", "رسالة غير مقروءة");
// Accounts
export const lockedNote = said("حساب مقفل", "حسابان مقفلان", "مقفلة", "locked");
