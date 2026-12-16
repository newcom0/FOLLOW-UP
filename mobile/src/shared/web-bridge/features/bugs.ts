// Made by scripts/make-bridge.mjs from src/features/bugs/index.ts (the website): its exports without the web
// screens. Don't edit by hand: run `npm run bridge` after the website's index.ts changes.
export { bugsApi, type BugsApi } from "@/features/bugs/api";
export { bugLateDays, isOpen } from "@/features/bugs/rules";
export type * from "@/features/bugs/types";
