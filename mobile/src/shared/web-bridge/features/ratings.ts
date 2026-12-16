// Made by scripts/make-bridge.mjs from src/features/ratings/index.ts (the website): its exports without the web
// screens. Don't edit by hand: run `npm run bridge` after the website's index.ts changes.
export { ratingsApi, type RatingsApi } from "@/features/ratings/api";
export { canGiveRatings, canRatePerson, canRateTeam, canSeePersonRatings, canSeeTeam, canSeeTeamRatings, SCORE_WORDS } from "@/features/ratings/rules";
export type * from "@/features/ratings/types";
