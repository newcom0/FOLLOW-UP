// What a person writes about themself in their profile, and its limits. The form says what is wrong while they write, and
// the server checks the same again (docs/backend.md section 32). Pure functions, tested in tests/unit/member-profile.test.ts.
import { birthDateProblem, BIRTH_DATE_ERRORS } from "@/shared/lib/birthday";
import type { AboutChange, AboutMe } from "./types";

export const ABOUT = { bio: 300, city: 60, skills: 12, skill: 30, links: 4, link: 200 } as const;

type Words = { ar: string; en: string };

/** Written in one line with commas (the Arabic one too), kept as a list: no empty ones, and none twice. */
export function skillsOf(text: string): string[] {
  const seen = new Set<string>();
  return text
    .split(/[,،\n]/)
    .map((s) => s.trim().replace(/\s+/g, " "))
    .filter((s) => s && !seen.has(s.toLowerCase()) && seen.add(s.toLowerCase()));
}

/** One link on each line. */
export const linksOf = (text: string) => [...new Set(text.split(/\s+/).filter(Boolean))];

/**
 * The address a written link opens, or null when it is not one. "github.com/sara" is enough; only http and https are
 * kept, because a link like "javascript:…" would run code in the browser of whoever presses it.
 */
export function linkAddress(text: string): string | null {
  const t = text.trim();
  if (!/^https?:\/\//i.test(t) && /^[a-z][a-z0-9+.-]*:(?!\d)/i.test(t)) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`);
    return /^https?:$/.test(u.protocol) && /[^.]\.[^.]/.test(u.hostname) && !u.username && !u.password ? u.href : null;
  } catch {
    return null;
  }
}

/** A link as it is read: "github.com/sara". */
export function linkName(address: string) {
  try {
    const u = new URL(address);
    return `${u.host.replace(/^www\./, "")}${decodeURI(u.pathname).replace(/\/$/, "")}`;
  } catch {
    return address;
  }
}

/** What is wrong with what they wrote, field by field; empty = nothing. `today`: "YYYY-MM-DD". */
export function aboutProblems(v: AboutChange, today: string): Record<string, Words> {
  const out: Record<string, Words> = {};
  const long = (n: number): Words => ({ ar: `أطول من ${n} حرفاً.`, en: `Over ${n} letters.` });
  if ((v.bio?.trim().length ?? 0) > ABOUT.bio) out.bio = long(ABOUT.bio);
  if ((v.city?.trim().length ?? 0) > ABOUT.city) out.city = long(ABOUT.city);
  const skills = v.skills ?? [];
  if (skills.length > ABOUT.skills) out.skills = { ar: `اكتب ${ABOUT.skills} مهارة على الأكثر.`, en: `Write at most ${ABOUT.skills} skills.` };
  else if (skills.some((s) => s.length > ABOUT.skill)) out.skills = { ar: `كل مهارة حتى ${ABOUT.skill} حرفاً: افصل بينها بفاصلة.`, en: `Each skill up to ${ABOUT.skill} letters: put a comma between them.` };
  const links = v.links ?? [];
  if (links.length > ABOUT.links) out.links = { ar: `اكتب ${ABOUT.links} روابط على الأكثر.`, en: `Write at most ${ABOUT.links} links.` };
  else {
    const bad = links.find((l) => !linkAddress(l) || l.length > ABOUT.link);
    if (bad) out.links = { ar: `هذا ليس رابطاً: ${bad.slice(0, 40)}`, en: `This is not a link: ${bad.slice(0, 40)}` };
  }
  if (v.birth_date) {
    const problem = birthDateProblem(v.birth_date, today);
    if (problem) out.birth_date = BIRTH_DATE_ERRORS[problem];
  }
  return out;
}

/** As it is kept: trimmed, the links as full addresses, and what is empty not kept at all. */
export function keptAbout(v: AboutChange): AboutMe {
  const skills = skillsOf((v.skills ?? []).join(","));
  const links = [...new Set((v.links ?? []).flatMap((l) => linkAddress(l) ?? []))];
  return {
    ...(v.bio?.trim() && { bio: v.bio.trim() }),
    ...(v.city?.trim() && { city: v.city.trim() }),
    ...(skills.length > 0 && { skills }),
    ...(links.length > 0 && { links }),
    ...(v.show_phone && { show_phone: true }),
  };
}
