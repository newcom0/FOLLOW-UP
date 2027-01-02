// Pictures and videos in announcements (TSK-1659): the rules, and the demo backend as different people (docs/backend.md
// section 9.4).
import { beforeEach, describe, expect, it } from "vitest";
import { ApiError } from "@/shared/api/errors";
import type { Media } from "@/features/announcements";
import { canHaveMedia, isVideo, MEDIA_LIMITS, mediaKind, mediaNote, mediaProblem, pictureOf, wholeWidth } from "@/features/announcements/media";

const store = new Map<string, string>();
globalThis.localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  key: () => null,
  length: 0,
} as Storage;

const { announcementsMock: api } = await import("@/features/announcements/mock");
const { setDbForTests, getDb } = await import("@/mock/db");
const { seed } = await import("@/mock/seed");

// The demo people: 1 CEO, 3 M&E, 5–7 employees, 8 admin.
const as = (id: number) => {
  const user = getDb().users.find((u) => u.id === id)!;
  store.set("p3.session", JSON.stringify({ token: `demo-${id}`, user }));
};
const fails = (p: Promise<unknown>) => p.then(() => null, (e: ApiError) => e);
const en = (_: string, e: string) => e, ar = (a: string) => a;
const picture = (name = "trip.png", size = 20) => new File([new Uint8Array(size)], name, { type: "image/png" });
const video = (name = "trip.mp4") => new File([new Uint8Array(20)], name, { type: "video/mp4" });
const of = (...kinds: ("p" | "v")[]): Media[] => kinds.map((k, i) => ({ id: i + 1, name: `${i}`, size: 1, mime: k === "v" ? "video/mp4" : "image/png", url: `u${i}` }));
const post = (media?: number[]) => api.create({ title: "رحلة الشركة", body: "", important: false, media });

beforeEach(() => {
  store.clear();
  setDbForTests(seed());
});

describe("the rules", () => {
  it("takes pictures and videos by their ending, and by their kind when the name has none", () => {
    expect(mediaKind({ name: "A.JPG" })).toBe("image/jpeg");
    expect(mediaKind({ name: "a.mov" })).toBe("video/quicktime");
    expect(mediaKind({ name: "recording", type: "video/webm;codecs=vp9" })).toBe("video/webm");
    expect(mediaKind({ name: "page.svg", type: "image/png" })).toBeUndefined(); // can hold a script
    expect(mediaKind({ name: "a.pdf", type: "application/pdf" })).toBeUndefined();
  });

  it("says why a file can't be added", () => {
    const of = (name: string, size: number) => mediaProblem({ name, size });
    expect(of("a.png", 10)).toBeNull();
    expect(of("a.txt", 10)).toBe("type");
    expect(of("a.png", 0)).toBe("empty");
    expect(of("a.png", MEDIA_LIMITS.picture + 1)).toBe("big");
    expect(of("a.mp4", MEDIA_LIMITS.picture + 1)).toBeNull();
    expect(of("a.mp4", MEDIA_LIMITS.video + 1)).toBe("big");
  });

  it("is offered only when the server sends the field", () => {
    expect(canHaveMedia([])).toBe(false);
    expect(canHaveMedia([{}])).toBe(false);
    expect(canHaveMedia([{ media: [] }])).toBe(true);
  });

  it("says in words what comes with an announcement", () => {
    const said = (m: Media[] | undefined) => [mediaNote({ media: m }, ar), mediaNote({ media: m }, en)];
    expect(said(undefined)).toEqual([undefined, undefined]);
    expect(said([])).toEqual([undefined, undefined]);
    expect(said(of("p"))).toEqual(["صورة واحدة", "1 picture"]);
    expect(said(of("p", "p", "v"))).toEqual(["صورتان وفيديو واحد", "2 pictures and 1 video"]);
    expect(said(of("v", "v", "v"))[1]).toBe("3 videos");
    expect(pictureOf({ media: of("v", "p") })?.id).toBe(2);
  });

  it("leaves no empty place in the two columns", () => {
    expect(wholeWidth(of("p", "p"))).toEqual([false, false]);
    expect(wholeWidth(of("p", "p", "p"))).toEqual([true, false, false]);
    expect(wholeWidth(of("p", "v", "p", "p"))).toEqual([true, true, false, false]);
    expect(wholeWidth(of("v"))).toEqual([true]);
  });
});

describe("the demo backend", () => {
  it("keeps what was sent, and the announcement names it in its order", async () => {
    as(1);
    const a = await api.upload({ file: picture("one.png"), width: 40, height: 30 }), b = await api.upload({ file: video() });
    expect(a).toMatchObject({ name: "one.png", mime: "image/png", width: 40, height: 30 });
    expect(a.url).toMatch(/^data:image\/png/);
    expect(isVideo(b)).toBe(true);
    expect((await post([b.id, a.id])).media?.map((m) => m.id)).toEqual([b.id, a.id]);
    as(5);
    expect((await api.announcements()).find((x) => x.title === "رحلة الشركة")?.media).toHaveLength(2);
    // The others say that there are none, which is how the site knows that there could be.
    expect((await api.announcement(1)).media).toEqual([]);
  });

  it("takes files only from who posts, and only what may be added", async () => {
    as(5);
    expect(await fails(api.upload({ file: picture() }))).toMatchObject({ status: 403 });
    as(1);
    expect(await fails(api.upload({ file: new File(["x"], "a.html") }))).toMatchObject({ status: 422 });
    expect(await fails(api.upload({ file: picture("a.png", 0) }))).toMatchObject({ status: 422 });
  });

  it("refuses ids that aren't one's own, are in another announcement, come twice, or are too many", async () => {
    as(3);
    const theirs = await api.upload({ file: picture() });
    as(1);
    const mine = await api.upload({ file: picture() });
    for (const ids of [[theirs.id], [999], [mine.id, mine.id], Array.from({ length: 11 }, (_, i) => i)]) {
      const e = (await fails(post(ids))) as ApiError;
      expect(e.status).toBe(422);
      expect(e.errors?.media).toBeTruthy();
    }
    await post([mine.id]);
    expect(await fails(post([mine.id]))).toMatchObject({ status: 422 });
  });

  it("a change takes out what is left out, keeps the rest, and says it was edited", async () => {
    as(1);
    const [a, b, c] = [await api.upload({ file: picture("a.png") }), await api.upload({ file: picture("b.png") }), await api.upload({ file: picture("c.png") })];
    const posted = await post([a.id, b.id]), words = { title: posted.title, body: posted.body, important: posted.important };
    // Left out: they stay, and nothing has changed.
    expect(await api.update(posted.id, words)).toMatchObject({ edited_at: null, media: [{ id: a.id }, { id: b.id }] });
    const changed = await api.update(posted.id, { ...words, media: [c.id, a.id] });
    expect(changed.media?.map((m) => m.id)).toEqual([c.id, a.id]);
    expect(changed.edited_at).toBeTruthy();
    expect(getDb().announcement_media?.map((m) => m.id)).toEqual([a.id, c.id]);
    // Removing the announcement removes its files.
    await api.remove(posted.id);
    expect(getDb().announcement_media).toEqual([]);
  });

  it("throws away after a day what was sent and never posted", async () => {
    as(1);
    const old = await api.upload({ file: picture() }), used = await api.upload({ file: picture() });
    await post([used.id]);
    for (const m of getDb().announcement_media!) m.at = new Date(Date.now() - 2 * 864e5).toISOString();
    const fresh = await api.upload({ file: picture() });
    expect(getDb().announcement_media?.map((m) => m.id)).toEqual([used.id, fresh.id]);
    expect(await fails(post([old.id]))).toMatchObject({ status: 422 });
  });
});
