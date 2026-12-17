import { describe, expect, it } from "vitest";
import { firstPicture, pickBox } from "@/shared/lib/paste-files";

// A tiny page without a browser: nodes with a tag and a parent, and the three DOM calls pickBox uses.
class El {
  isConnected = true;
  constructor(
    public tag: string,
    public parent: El | null = null,
  ) {}
  contains(o: El | null): boolean {
    for (let n = o; n; n = n.parent) if (n === this) return true;
    return false;
  }
  closest(tag: string): El | null {
    if (this.tag === tag) return this;
    return this.parent ? this.parent.closest(tag) : null;
  }
}
const box = (el: El, order: number, touched = 0) => ({ ref: { current: el as unknown as HTMLElement }, take: () => {}, touched, order });
const node = (e: El) => e as unknown as Node;
const els = (e: El[]) => e as unknown as Element[];

describe("pickBox: where a pasted file goes", () => {
  const page = new El("body");
  const taskFiles = new El("div", page);
  const comments = new El("div", page);
  const commentBox = new El("textarea", comments);

  it("the only box on the page takes it, also when the cursor is in a comment", () => {
    const files = box(taskFiles, 1);
    expect(pickBox([files], node(commentBox), [])).toBe(files);
    expect(pickBox([files], null, [])).toBe(files);
  });

  it("with a window open, only the boxes inside it; none there means the paste is left alone", () => {
    const dialog = new El("dialog", page);
    const form = new El("form", dialog);
    const picker = new El("div", form);
    const description = new El("textarea", form);
    const files = box(taskFiles, 1);
    const inForm = box(picker, 2);
    expect(pickBox([files, inForm], node(description), els([dialog]))).toBe(inForm);
    expect(pickBox([files], node(description), els([dialog]))).toBeUndefined();
    // Closed again: the window's box doesn't count on the page behind it.
    expect(pickBox([files, inForm], null, [])).toBe(files);
  });

  it("the box holding the cursor wins, the innermost when boxes nest (a banner inside the profile window)", () => {
    const dialog = new El("dialog", page);
    const profile = new El("div", dialog);
    const banner = new El("section", profile);
    const bannerButton = new El("button", banner);
    const avatar = box(profile, 2);
    const bannerBox = box(banner, 1);
    expect(pickBox([bannerBox, avatar], node(bannerButton), els([dialog]))).toBe(bannerBox);
    // Cursor nowhere in particular: the one that appeared last (the window's own picture).
    expect(pickBox([bannerBox, avatar], node(dialog), els([dialog]))).toBe(avatar);
  });

  it("otherwise the box clicked last, then the one that appeared last", () => {
    const a = new El("div", page);
    const b = new El("div", page);
    expect(pickBox([box(a, 1, 5), box(b, 2, 3)], null, [])!.ref.current).toBe(a);
    expect(pickBox([box(a, 1), box(b, 2)], null, [])!.ref.current).toBe(b);
  });

  it("a box no longer on the page is skipped", () => {
    const gone = new El("div", page);
    gone.isConnected = false;
    expect(pickBox([box(gone, 1)], null, [])).toBeUndefined();
  });
});

describe("firstPicture", () => {
  const f = (name: string, type: string) => ({ name, type }) as File;
  it("takes the first picture, or the first file when there is none", () => {
    expect(firstPicture([f("a.pdf", "application/pdf"), f("b.png", "image/png")]).name).toBe("b.png");
    expect(firstPicture([f("a.pdf", "application/pdf")]).name).toBe("a.pdf");
  });
});
