// A rating without a reason (Yasser, 30 December 2026: "make the reason optional") with the real server, which may still
// refuse one: the site sends it once more with a dash, and shows no dash to anyone.
import { afterEach, describe, expect, it, vi } from "vitest";
import type { RatingInput } from "@/features/ratings";
import { NO_REASON, ratingsHttp } from "@/features/ratings/api";
import { notificationDetail } from "@/features/notifications/words";
import { ApiError, http } from "@/shared/api";

const input: RatingInput = { score: 4, reason_type: "quality", factors: [{ type: "quality", score: 4 }], reason: "" };
const TEAM = { type: "team" as const, id: 1 };
const refused = (errors: Record<string, string>) => new ApiError(422, "no", errors);
const saved = (body: unknown) => ({ data: { id: 1, ...(body as object) } }) as never;

afterEach(() => vi.restoreAllMocks());

describe("a rating without a reason", () => {
  it("a server that takes it is asked once", async () => {
    const post = vi.spyOn(http, "post").mockImplementation(async (_path, body) => saved(body));
    expect((await ratingsHttp.rate(TEAM, input)).reason).toBe("");
    expect(post).toHaveBeenCalledTimes(1);
  });

  it("a server that still wants one gets a dash, which nobody sees", async () => {
    const post = vi.spyOn(http, "post").mockImplementation(async (_path, body) => {
      if (!(body as RatingInput).reason) throw refused({ reason: "write it" });
      return saved(body);
    });
    expect((await ratingsHttp.rate(TEAM, input)).reason).toBe("");
    expect(post.mock.calls.map(([, body]) => (body as RatingInput).reason)).toEqual(["", NO_REASON]);
    vi.spyOn(http, "get").mockResolvedValue({ data: { items: [{ id: 1, reason: NO_REASON }, { id: 2, reason: "good" }], can_rate: true } } as never);
    expect((await ratingsHttp.ratings(TEAM)).items.map((r) => r.reason)).toEqual(["", "good"]);
    expect(notificationDetail({ kind: "person_rated", data: { note: NO_REASON, score: "4" } } as never)).toBeUndefined();
  });

  it("another problem is shown alone, and nothing is sent again", async () => {
    const patch = vi.spyOn(http, "patch").mockRejectedValue(refused({ reason: "write it", period: "wrong" }));
    await expect(ratingsHttp.updateRating(1, input)).rejects.toMatchObject({ status: 422, errors: { period: "wrong" } });
    expect(patch).toHaveBeenCalledTimes(1);
  });

  it("written words that are refused stay refused", async () => {
    const post = vi.spyOn(http, "post").mockRejectedValue(refused({ reason: "too long" }));
    await expect(ratingsHttp.rate(TEAM, { ...input, reason: "x" })).rejects.toMatchObject({ errors: { reason: "too long" } });
    expect(post).toHaveBeenCalledTimes(1);
  });
});
