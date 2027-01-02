// The backend developer, 2 January 2027: a message whose file didn't get through stayed in the chat as an empty bubble.
// Sending again must put the file on the same message, and giving it up must take the empty message away.
import { describe, expect, it, vi } from "vitest";
import type { Attachment } from "@/features/attachments";
import { FILE_WAIT_MS, missingFile } from "@/features/chat/rules";
import type { Message } from "@/features/chat/types";
import { unfinished } from "@/features/chat/unfinished";
import { messageSummary } from "@/features/chat/voice";

const message = (over: Partial<Message> = {}): Message => ({ id: 7, chat: "p-1", author_id: 1, body: "", mentions: [], created_at: "2026-12-20T09:00:00.000Z", files: [], ...over });
const file = (id: number) => ({ id, name: `${id}.pdf`, mime: "application/pdf" }) as Attachment;
const lost = () => Promise.reject(new Error("no connection"));

function server() {
  let id = 6;
  const all = new Map<number, Message>();
  const save = (m: Message) => (all.set(m.id, m), m);
  return {
    send: vi.fn(async (chat: Message["chat"], input: { body: string }) => save(message({ id: ++id, chat, body: input.body }))),
    messages: vi.fn(async (_chat: Message["chat"], page: { before: number; limit: number }) => [...all.values()].filter((m) => m.id < page.before).slice(-page.limit)),
    editMessage: vi.fn(async (of: number, body: string) => save({ ...all.get(of)!, body })),
    deleteMessage: vi.fn(async (of: number) => save({ ...all.get(of)!, body: "", files: [], deleted: true })),
    /** A file arrives. */
    take: async (of: number, f: Attachment) => (save({ ...all.get(of)!, files: [...all.get(of)!.files, f] }), f),
  };
}

describe("a message whose files didn't all arrive", () => {
  it("goes on with the same message, and only with what is missing", async () => {
    const api = server();
    const one = unfinished(api);
    await one.begin("p-1", { body: "" });
    await one.add((to) => api.take(to, file(1)));
    await expect(one.add(lost)).rejects.toThrow("no connection");
    expect(one.now).toMatchObject({ id: 7, files: [{ id: 1 }] });

    expect(await one.begin("p-1", { body: "" })).toBe(7);
    const put = vi.fn((to: number) => api.take(to, file(2)));
    await one.add(put);
    expect(put).toHaveBeenCalledWith(7);
    expect(one.end()).toMatchObject({ id: 7, files: [{ id: 1 }, { id: 2 }] });
    expect(api.send).toHaveBeenCalledTimes(1);
    expect(one.now).toBeNull();

    // The next one is a message of its own.
    expect(await one.begin("p-1", { body: "" })).toBe(8);
  });

  it("nothing is there when the message itself wasn't written", async () => {
    const api = server();
    api.send.mockRejectedValueOnce(new Error("no connection"));
    const one = unfinished(api);
    await expect(one.begin("p-1", { body: "" })).rejects.toThrow();
    expect(one.now).toBeNull();
    expect(await one.giveUp()).toBeNull();
    expect(api.deleteMessage).not.toHaveBeenCalled();
  });

  it("words changed before the second try are changed in the message too", async () => {
    const api = server();
    const one = unfinished(api);
    await one.begin("p-1", { body: "التقرير" });
    await one.begin("p-1", { body: "التقرير" });
    expect(api.editMessage).not.toHaveBeenCalled();
    await one.begin("p-1", { body: "تقرير الأسبوع" });
    expect(api.editMessage).toHaveBeenCalledWith(7, "تقرير الأسبوع");
    expect(one.now).toMatchObject({ id: 7, body: "تقرير الأسبوع" });
  });

  it("given up: an empty message goes, one with words or a file stays", async () => {
    const api = server();
    const one = unfinished(api);
    await one.begin("p-1", { body: "" });
    expect(await one.giveUp()).toBeNull();
    expect(api.deleteMessage).toHaveBeenCalledWith(7);

    await one.begin("p-1", { body: "التقرير" });
    expect(await one.giveUp()).toMatchObject({ id: 8, body: "التقرير" });
    await one.begin("p-1", { body: "" });
    await one.add((to) => api.take(to, file(1)));
    expect(await one.giveUp()).toMatchObject({ id: 9, files: [{ id: 1 }] });
    expect(api.deleteMessage).toHaveBeenCalledTimes(1);
    expect(one.now).toBeNull();
  });

  it("a file that arrived though its answer didn't is not sent twice, and its message is not taken away", async () => {
    const api = server();
    const arrivedQuietly = (f: Attachment) => async (to: number) => api.take(to, f).then(lost);
    const one = unfinished(api);
    await one.begin("p-1", { body: "" });
    await expect(one.add(arrivedQuietly(file(1)))).rejects.toThrow();
    await one.begin("p-1", { body: "" });
    const again = vi.fn(async () => file(3)), other = vi.fn((to: number) => api.take(to, file(2)));
    await one.add(again, (f) => f.name === "1.pdf");
    await one.add(other, (f) => f.name === "2.pdf");
    expect(again).not.toHaveBeenCalled();
    expect(one.end()!.files.map((f) => f.id)).toEqual([1, 2]);

    await one.begin("p-1", { body: "" });
    await expect(one.add(arrivedQuietly(file(4)))).rejects.toThrow();
    expect(await one.giveUp()).toMatchObject({ id: 8, files: [{ id: 4 }] });
    expect(api.deleteMessage).not.toHaveBeenCalled();
  });

  it("deleted in the chat meanwhile: sending again writes a new one, giving up asks for nothing", async () => {
    const api = server();
    const one = unfinished(api);
    await one.begin("p-1", { body: "" });
    await api.deleteMessage(7);
    expect(await one.begin("p-1", { body: "" })).toBe(8);
    await api.deleteMessage(8);
    expect(await one.giveUp()).toBeNull();
    expect(api.deleteMessage).toHaveBeenCalledTimes(2);
  });

  it("giving up without a connection doesn't fail", async () => {
    const api = server();
    api.deleteMessage.mockRejectedValueOnce(new Error("no connection"));
    const one = unfinished(api);
    await one.begin("p-1", { body: "" });
    await expect(one.giveUp()).resolves.toBeNull();
  });
});

describe("a message with nothing in it says what became of its file", () => {
  const at = Date.parse(message().created_at);

  it("on its way at first, then not arrived", () => {
    expect(missingFile(message(), at + 1000)).toBe("sending");
    expect(missingFile(message(), at + FILE_WAIT_MS)).toBe("lost");
  });

  it("every other message says nothing of it", () => {
    for (const m of [message({ body: "أهلاً" }), message({ files: [file(1)] }), message({ deleted: true })]) expect(missingFile(m, at + FILE_WAIT_MS)).toBeNull();
  });

  it("the list of chats says it too", () => {
    const tr = (_ar: string, en: string) => en;
    expect(messageSummary(message(), tr)).toBe("The file did not arrive");
    expect(messageSummary(message({ created_at: new Date().toISOString() }), tr)).toBe("A file");
    expect(messageSummary(message({ files: [file(1)] }), tr)).toBe("A file");
  });
});
