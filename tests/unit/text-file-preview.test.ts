import { describe, expect, it } from "vitest";
import { isTextFile, READ_LETTERS } from "@/features/attachments";
import { isTextFile as isChatText } from "@/features/chat/rules";

// TSK-1229 (21 December 2026): a text file opens in a reading window instead of only downloading.
describe("which files open in the reading window", () => {
  it("text files by their name, whatever the case and the copy number", () => {
    expect(isTextFile("message (1).txt")).toBe(true);
    expect(isTextFile("message (1) (1).txt")).toBe(true);
    expect(isTextFile("ملاحظات.MD")).toBe(true);
    expect(isTextFile("الأرقام.csv")).toBe(true);
  });

  it("not pictures, PDFs, Office files or archives, even if their type says text", () => {
    expect(isTextFile("report.pdf", "application/pdf")).toBe(false);
    expect(isTextFile("plan.docx")).toBe(false);
    expect(isTextFile("notes.txt.zip", "text/plain")).toBe(false);
    expect(isTextFile("photo.png", "image/png")).toBe(false);
  });

  it("a file with no extension by its type", () => {
    expect(isTextFile("message", "text/plain;charset=utf-8")).toBe(true);
    expect(isTextFile("message", "application/octet-stream")).toBe(false);
  });

  it("chat messages show .csv as text too, and the window reads up to 100,000 letters", () => {
    expect(isChatText("الأرقام.csv")).toBe(true);
    expect(READ_LETTERS).toBe(100_000);
  });
});
