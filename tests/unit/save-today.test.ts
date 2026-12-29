import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@/shared/api/errors";
import { saveToday } from "@/features/presence/save-today";

const active = { id: 3, state: "active" as const }, other = { id: 8, state: "active" as const }, planned = { id: 1, state: "active" as const, still_planned: true };
const refusal = new ApiError(422, "اختر مشاريع مفتوحة تنتمي إليها فقط.");
/** A server that takes only active projects. */
const strict = () => vi.fn(async (ids: number[]) => (ids.includes(1) ? Promise.reject(refusal) : ids));

describe("saving today's projects", () => {
  it("sends the list once when the server takes it", async () => {
    const send = vi.fn(async (ids: number[]) => ids);
    expect(await saveToday([planned, active], send)).toEqual({ now: [1, 3], refused: [] });
    expect(send).toHaveBeenCalledTimes(1);
  });
  it("saves the active ones and names the rest when the server refuses the list", async () => {
    expect(await saveToday([planned, active, other], strict())).toEqual({ now: [3, 8], refused: [planned] });
  });
  it("saves nothing when none of them is active: an empty list would mean 'none'", async () => {
    const send = strict();
    expect(await saveToday([planned], send)).toEqual({ refused: [planned] });
    expect(send).toHaveBeenCalledTimes(1);
  });
  it("passes on any other failure", async () => {
    const down = new ApiError(0, "");
    await expect(saveToday([planned, active], () => Promise.reject(down))).rejects.toBe(down);
    await expect(saveToday([active], () => Promise.reject(refusal))).rejects.toBe(refusal);
  });
});
