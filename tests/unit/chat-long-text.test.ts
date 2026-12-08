// Ali, 7 December 2026: like Discord, a text over 1000 characters is sent as a file, and .md / .txt files show their text.
import { describe, expect, it } from "vitest";
import { CHAT_LIMITS, isTextFile, longTextFile } from "@/features/chat/rules";

describe("long texts and text files in the chat", () => {
  it("a text over 1000 characters becomes message.txt with the same text", async () => {
    expect(CHAT_LIMITS.asFile).toBe(1000);
    const file = longTextFile("سطر\n".repeat(300));
    expect(file.name).toBe("message.txt");
    expect(file.type).toBe("text/plain");
    expect(await file.text()).toBe("سطر\n".repeat(300));
  });

  it("previews Markdown and plain text only", () => {
    expect(isTextFile("ملاحظات.md")).toBe(true);
    expect(isTextFile("message.txt")).toBe(true);
    expect(isTextFile("README.MD")).toBe(true);
    expect(isTextFile("report.pdf")).toBe(false);
    expect(isTextFile("notes.md.zip")).toBe(false);
    expect(isTextFile("amd")).toBe(false);
  });
});
