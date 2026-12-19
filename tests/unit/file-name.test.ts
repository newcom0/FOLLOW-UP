// Readable file names (shared/lib/file-name.ts): names some phones write in web-address code (19 December 2026).
import { describe, expect, it } from "vitest";
import { readableName, withReadableName } from "@/shared/lib/file-name";

describe("readableName", () => {
  it("turns web-address code back into letters", () => {
    expect(readableName("%D8%AA%D9%82%D9%8A%D9%8A%D9%85.pdf")).toBe("تقييم.pdf");
    expect(readableName("report%20final.docx")).toBe("report final.docx");
  });

  it("keeps ordinary names, broken code, and names that would become a folder path", () => {
    expect(readableName("تقييم.pdf")).toBe("تقييم.pdf");
    expect(readableName("100% done.txt")).toBe("100% done.txt");
    expect(readableName("bad%E0%A4%A.txt")).toBe("bad%E0%A4%A.txt");
    expect(readableName("..%2Fsecret.txt")).toBe("..%2Fsecret.txt");
    expect(readableName("%20.txt")).toBe(" .txt");
  });

  it("gives the same file a readable name, and leaves a fine one as it is", () => {
    const coded = new File(["x"], "%D9%85%D9%84%D9%81.txt", { type: "text/plain" });
    const renamed = withReadableName(coded);
    expect(renamed.name).toBe("ملف.txt");
    expect(renamed.type).toBe("text/plain");
    expect(renamed.size).toBe(1);
    const fine = new File(["x"], "ملف.txt");
    expect(withReadableName(fine)).toBe(fine);
  });
});
