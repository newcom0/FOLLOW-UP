// Made by scripts/make-bridge.mjs from src/features/attachments/index.ts (the website): its exports without the web
// screens. Don't edit by hand: run `npm run bridge` after the website's index.ts changes.
export { attachmentsApi, type AttachmentsApi } from "@/features/attachments/api";
export { ACCEPT, fileProblem, isImage, MAX_FILE_BYTES, MAX_VOICE_BYTES, MAX_VOICE_SECONDS, sizeText, VOICE_PEAKS, voiceProblem } from "@/features/attachments/rules";
export type * from "@/features/attachments/types";
