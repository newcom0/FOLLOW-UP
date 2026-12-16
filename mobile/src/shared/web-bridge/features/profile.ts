// Made by scripts/make-bridge.mjs from src/features/profile/index.ts (the website): its exports without the web
// screens. Don't edit by hand: run `npm run bridge` after the website's index.ts changes.
export { profileApi, type ProfileApi } from "@/features/profile/api";
export { canRemovePicture, PICTURE } from "@/features/profile/rules";
export type * from "@/features/profile/types";
