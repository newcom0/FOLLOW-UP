// Made by scripts/make-bridge.mjs from src/features/performance/index.ts (the website): its exports without the web
// screens. Don't edit by hand: run `npm run bridge` after the website's index.ts changes.
export { performanceApi, type PerformanceApi } from "@/features/performance/api";
export { doneAt, personPerf, presetPeriods } from "@/features/performance/metrics";
export type * from "@/features/performance/types";
