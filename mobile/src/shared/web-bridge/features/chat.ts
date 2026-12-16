// Made by scripts/make-bridge.mjs from src/features/chat/index.ts (the website): its exports without the web
// screens. Don't edit by hand: run `npm run bridge` after the website's index.ts changes.
export { chatApi, type ChatApi } from "@/features/chat/api";
export { chatTitle, isMuted } from "@/features/chat/rules";
export type * from "@/features/chat/types";
