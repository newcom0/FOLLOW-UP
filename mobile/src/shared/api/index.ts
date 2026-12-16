// The app's API helpers: the website's error type and data shapes. The calls themselves are the website's own
// (each feature's api.ts, e.g. projectsApi from "@/features/projects"); they run through the phone's HTTP client
// (shared/web-bridge/http.ts) or the website's demo backend.
export { ApiError, NETWORK_ERROR, type ErrorCode } from "@/shared/api/errors";
export type * from "@/shared/api/types";
