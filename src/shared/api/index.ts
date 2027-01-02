// The parts every feature's api.ts uses: the HTTP client, the error type, the demo switch helpers and the shared types.
export { http } from "./axios";
export { sendFile } from "./post-file";
export { ApiError, NETWORK_ERROR, type ErrorCode } from "./errors";
export { lazyApi, resetDemoData, warmDemo } from "./demo";
export type * from "./types";
