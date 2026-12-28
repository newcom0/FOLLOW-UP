import { describe, expect, it } from "vitest";
import { jobLine } from "@/shared/lib/job-line";

describe("what stands under a person's name", () => {
  it("says the job once when the role on the site is the same words", () => {
    expect(jobLine("المديرة التنفيذية", "المدير التنفيذي")).toEqual(["المديرة التنفيذية"]);
    expect(jobLine(" CEO ", "ceo")).toEqual(["CEO"]);
  });
  it("says both when the role says more", () => {
    expect(jobLine("مطورة واجهات", "مطوّر")).toEqual(["مطورة واجهات", "مطوّر"]);
  });
  it("says the role alone when no job was written", () => {
    expect(jobLine(undefined, "مطوّر")).toEqual(["مطوّر"]);
    expect(jobLine("  ", "مطوّر")).toEqual(["مطوّر"]);
  });
});
