// Everyone's profile (Yasser, 28 December 2026: "profiles for every member when we click on one, with bio and birthdate
// and stuff"): what may be written, and the demo backend as different people. docs/backend.md section 32.
import { beforeEach, describe, expect, it } from "vitest";
import { ABOUT, aboutProblems, keptAbout, linkAddress, linkName, linksOf, skillsOf } from "@/features/profile/about";
import { ApiError } from "@/shared/api/errors";
import { canSeePhone, viewerMay } from "@/shared/lib/access";
import { profileHref } from "@/shared/lib/people";

// The demo backend reads the session from localStorage: a small in-memory one for Node.
const store = new Map<string, string>();
globalThis.localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  key: () => null,
  length: 0,
} as Storage;

const { profileMock: api } = await import("@/features/profile/mock");
const { authMock } = await import("@/features/auth/mock");
const { setDbForTests, getDb } = await import("@/mock/db");
const { seed } = await import("@/mock/seed");

// The demo people: 1 CEO, 2 PM, 3 M&E, 4 team leader, 5–7 employees, 8 admin, 9 view only.
const as = (id: number) => {
  const user = getDb().users.find((u) => u.id === id)!;
  store.set("p3.session", JSON.stringify({ token: `demo-${id}`, user }));
};
const fails = (p: Promise<unknown>) => p.then(() => null, (e: ApiError) => e);
const TODAY = "2026-12-28";

beforeEach(() => setDbForTests(seed()));

describe("what a person writes about themself", () => {
  it("reads the skills between commas (the Arabic one too), once each", () => {
    expect(skillsOf("React، CSS, react,  Next.js ,")).toEqual(["React", "CSS", "Next.js"]);
  });

  it("takes a link as people write it, and nothing that is not a web page", () => {
    expect(linkAddress("github.com/sara")).toBe("https://github.com/sara");
    expect(linkAddress("http://example.com")).toBe("http://example.com/");
    for (const bad of ["javascript:alert(1)", "data:text/html,x", "mailto:a@b.co", "sara", "", "https://user:pass@example.com", "https://"]) expect(linkAddress(bad), bad).toBeNull();
    expect(linkName("https://www.example.com/sara/")).toBe("example.com/sara");
    expect(linksOf("a.com\n b.com a.com")).toEqual(["a.com", "b.com"]);
  });

  it("says which field is wrong", () => {
    const wrong = (v: Parameters<typeof aboutProblems>[0]) => Object.keys(aboutProblems(v, TODAY));
    expect(wrong({ bio: "x".repeat(ABOUT.bio), city: "كربلاء", skills: ["React"], links: ["example.com"], birth_date: "1996-04-02" })).toEqual([]);
    expect(wrong({ bio: "x".repeat(ABOUT.bio + 1) })).toEqual(["bio"]);
    expect(wrong({ city: "x".repeat(ABOUT.city + 1) })).toEqual(["city"]);
    expect(wrong({ skills: Array.from({ length: ABOUT.skills + 1 }, (_, i) => `s${i}`) })).toEqual(["skills"]);
    expect(wrong({ skills: ["x".repeat(ABOUT.skill + 1)] })).toEqual(["skills"]);
    expect(wrong({ links: ["javascript:alert(1)"] })).toEqual(["links"]);
    expect(wrong({ links: ["a.co", "b.co", "c.co", "d.co", "e.co"] })).toEqual(["links"]);
    expect(wrong({ birth_date: "2027-01-01" })).toEqual(["birth_date"]);
    expect(wrong({ birth_date: null })).toEqual([]);
  });

  it("keeps nothing that is empty", () => {
    expect(keptAbout({ bio: "  ", city: "", skills: [], links: [], show_phone: false })).toEqual({});
    expect(keptAbout({ bio: " hi ", links: ["example.com"], show_phone: true })).toEqual({ bio: "hi", links: ["https://example.com/"], show_phone: true });
  });
});

describe("someone's profile", () => {
  it("is for everyone, with only the day and month of the birthday", async () => {
    as(6);
    const p = await api.profile(5);
    expect(p.bio).toBeTruthy();
    expect(p.person.birthday).toMatch(/^\d{2}-\d{2}$/);
    expect(p.person.birth_date).toBeUndefined();
    as(1);
    expect((await api.profile(5)).person.birth_date).toBeTruthy();
    as(5);
    expect((await api.profile(5)).person.birth_date).toBeTruthy();
  });

  it("names only the projects that the viewer sees too", async () => {
    as(1);
    const all = (await api.profile(5)).projects.map((p) => p.id);
    expect(all.length).toBeGreaterThan(0);
    as(7);
    const mine = new Set(getDb().projects.filter((p) => p.pm_id === 7 || p.member_ids.includes(7)).map((p) => p.id));
    for (const p of (await api.profile(5)).projects) expect(mine.has(p.id)).toBe(true);
  });

  it("shows the phone only when its owner says so; the admin and the CEO always see it", async () => {
    as(5);
    expect((await api.profile(4)).person.phone).toBeTruthy();
    expect((await api.profile(6)).person.phone).toBeUndefined();
    expect((await authMock.users()).find((u) => u.id === 6)!.phone).toBeUndefined();
    as(8);
    expect((await api.profile(6)).person.phone).toBeTruthy();
    expect(canSeePhone({ id: 5, role: "employee" }, { id: 6 })).toBe(false);
  });

  it("is not there for a deleted account or a wrong number", async () => {
    as(5);
    expect((await fails(api.profile(999)))?.status).toBe(404);
    getDb().users.find((u) => u.id === 6)!.deleted_at = "2026-12-01T10:00:00Z";
    expect((await fails(api.profile(6)))?.status).toBe(404);
  });
});

describe("changing one's own", () => {
  it("changes only what was sent, and keeps it", async () => {
    as(5);
    const before = await api.profile(5);
    const after = await api.updateMyAbout({ bio: "نبذة جديدة", birth_date: "1997-05-06" });
    expect(after.bio).toBe("نبذة جديدة");
    expect(after.city).toBe(before.city);
    expect(after.skills).toEqual(before.skills);
    expect(after.person.birth_date).toBe("1997-05-06");
    expect((await api.profile(5)).bio).toBe("نبذة جديدة");
  });

  it("takes away what is sent empty", async () => {
    as(5);
    const p = await api.updateMyAbout({ bio: "", skills: [], birth_date: null });
    expect(p.bio).toBeUndefined();
    expect(p.skills).toBeUndefined();
    expect(p.person.birth_date).toBeUndefined();
    expect(p.city).toBeTruthy();
  });

  it("refuses what is wrong, field by field, and changes nothing", async () => {
    as(5);
    const e = await fails(api.updateMyAbout({ bio: "ok", links: ["javascript:alert(1)"] }));
    expect(e?.status).toBe(422);
    expect(Object.keys(e?.errors ?? {})).toEqual(["links"]);
    expect((await api.profile(5)).bio).not.toBe("ok");
  });

  it("writes in the log that the birth date changed, never the date", async () => {
    as(5);
    const n = getDb().audit.length;
    await api.updateMyAbout({ birth_date: "1997-05-06" });
    const added = getDb().audit.slice(n);
    expect(added).toHaveLength(1);
    expect(JSON.stringify(added)).not.toContain("1997");
    await api.updateMyAbout({ city: "بابل", birth_date: "1997-05-06" });
    expect(getDb().audit).toHaveLength(n + 1);
  });

  it("is open to the view-only employee too: it is their own", async () => {
    as(9);
    expect((await api.updateMyAbout({ bio: "مرحبا" })).bio).toBe("مرحبا");
    expect(viewerMay("/me/profile")).toBe(true);
    // Their own folders and priorities (section 33).
    expect(["/project-folders", "/project-folders/3", "/projects/3/folders", "/me/priority-projects"].every(viewerMay)).toBe(true);
    expect(viewerMay("/projects/3")).toBe(false);
  });
});

it("every name leads to the same address", () => expect(profileHref(5)).toBe("/people/5"));
