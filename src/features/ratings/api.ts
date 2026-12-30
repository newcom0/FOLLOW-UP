// Quick ratings (of teams and people) and the team pages. Pages call `ratingsApi`; the .env switch decides if it is the
// real server or the demo backend (./mock.ts). Both follow `RatingsApi` (docs/backend.md section 21).
import { ApiError, http, lazyApi } from "@/shared/api";
import type { PersonRatingRow, Rating, RatingInput, RatingList, Subject, TeamDetail, TeamListRow } from "./types";

/** The address of a subject's ratings: /teams/3/ratings, /people/5/ratings. */
const ratingsPath = (s: Subject) => `/${s.type === "team" ? "teams" : "people"}/${s.id}/ratings`;

export interface RatingsApi {
  /** Every team this person may see, with its members count and (when they may read them) its ratings in numbers. */
  teams(): Promise<TeamListRow[]>;
  /** One team with its members (404 when this person may not see it). */
  team(id: number): Promise<TeamDetail>;
  /** The people whose ratings this person may read, each with their ratings in numbers. */
  people(): Promise<PersonRatingRow[]>;
  /** A team's or a person's ratings this person may read, newest first, and whether they may add one (403 otherwise). */
  ratings(subject: Subject): Promise<RatingList>;
  /** Every rating this person may read, newest first (`GET /ratings`): the CEO and the monitoring officer only (403). */
  log(): Promise<Rating[]>;
  /** Rate a team or a person. The team's leader, or the person, is told unless it is private. */
  rate(subject: Subject, input: RatingInput): Promise<Rating>;
  /** Change a rating: its writer within 24 hours, or the CEO. */
  updateRating(id: number, input: RatingInput): Promise<Rating>;
  /** Remove a rating: its writer within 24 hours, or the CEO (written in the audit log). */
  deleteRating(id: number): Promise<void>;
}

const data = <T>(p: Promise<{ data: T }>) => p.then((r) => r.data);

/**
 * The reason is optional (30 December 2026), but the server still refuses a rating without one (its
 * `api.ratings.reason_required`). Until it doesn't: a rating it refuses only for that is sent once more with this dash,
 * and a rating that comes back with it reads as one without words. Once the server takes an empty reason, nothing is
 * sent twice, and this can go when no rating holds the dash.
 */
export const NO_REASON = "—";
const readWords = (r: Rating): Rating => ({ ...r, reason: !r.reason || r.reason === NO_REASON ? "" : r.reason });

async function save(input: RatingInput, send: (body: RatingInput) => Promise<{ data: Rating }>): Promise<Rating> {
  try {
    return readWords(await data(send(input)));
  } catch (e) {
    if (input.reason.trim() || !(e instanceof ApiError) || e.status !== 422 || !e.errors?.reason) throw e;
    const others = Object.entries(e.errors).filter(([field]) => field !== "reason");
    // Something else is wrong too: only that is shown, never "write the reason".
    if (others.length) throw new ApiError(e.status, e.message, Object.fromEntries(others), e.code);
    return readWords(await data(send({ ...input, reason: NO_REASON })));
  }
}

export const ratingsHttp: RatingsApi = {
  teams: () => data(http.get<TeamListRow[]>("/teams/ratings/summary")),
  team: (id) => data(http.get<TeamDetail>(`/teams/${id}`)),
  people: () => data(http.get<PersonRatingRow[]>("/people/ratings/summary")),
  ratings: (subject) => data(http.get<RatingList>(ratingsPath(subject))).then((list) => ({ ...list, items: list.items.map(readWords) })),
  log: () => data(http.get<Rating[]>("/ratings")).then((list) => list.map(readWords)),
  rate: (subject, input) => save(input, (body) => http.post<Rating>(ratingsPath(subject), body)),
  updateRating: (id, input) => save(input, (body) => http.patch<Rating>(`/ratings/${id}`, body)),
  deleteRating: (id) => data(http.delete<void>(`/ratings/${id}`)),
};

// Written out in full on purpose (see shared/api/demo.ts): the real build drops the demo backend.
export const ratingsApi: RatingsApi = process.env.NEXT_PUBLIC_USE_MOCK === "true" ? lazyApi(() => import("./mock").then((m) => m.ratingsMock)) : ratingsHttp;
