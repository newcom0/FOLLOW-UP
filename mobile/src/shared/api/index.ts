// The app's API helpers. The error type and the shared data shapes are the web app's own files (one source for both).
export { http } from "./http";
export { ApiError, NETWORK_ERROR, type ErrorCode } from "@/shared/api/errors";
export type { Role, Session, User, Priority, StatusTone, TaskStatus, Team } from "@/shared/api/types";
