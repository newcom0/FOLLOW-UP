import { describe, expect, it } from "vitest";
import { canSetProjectVideo, VIDEO_LIMITS, videoProblem } from "@/features/projects/rules";

const ok = { type: "video/mp4", size: 5_000_000, duration: 42 };

describe("the project's short video", () => {
  it("takes a common video up to a minute", () => {
    expect(videoProblem(ok)).toBeNull();
    expect(videoProblem({ ...ok, type: "video/webm" })).toBeNull();
    expect(videoProblem({ ...ok, type: "video/quicktime", duration: 60.3 })).toBeNull();
  });
  it("refuses one longer than a minute", () => {
    expect(videoProblem({ ...ok, duration: 61 })).toBe("long");
    expect(VIDEO_LIMITS.seconds).toBe(60);
  });
  it("refuses other types, empty files and files that are too big", () => {
    expect(videoProblem({ ...ok, type: "image/png" })).toBe("type");
    expect(videoProblem({ ...ok, size: 0 })).toBe("empty");
    expect(videoProblem({ ...ok, duration: 0 })).toBe("empty");
    expect(videoProblem({ ...ok, size: VIDEO_LIMITS.bytes + 1 })).toBe("big");
  });
  it("is set by who manages the project: its leader or the CEO", () => {
    const project = { pm_id: 4 };
    expect(canSetProjectVideo({ id: 4, role: "pm" }, project)).toBe(true);
    expect(canSetProjectVideo({ id: 1, role: "ceo" }, project)).toBe(true);
    expect(canSetProjectVideo({ id: 9, role: "employee" }, project)).toBe(false);
  });
});
