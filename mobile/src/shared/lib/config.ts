// The app's settings from .env.local (see .env.example). Expo writes the EXPO_PUBLIC_* values into the app when it
// builds, so they must be read with plain dot notation (process.env.EXPO_PUBLIC_X), never through a variable.

/** The server's address without "/api/v1" (http.ts adds it); a "/" or "/api/v1" at the end is cut off. */
export function cleanApiUrl(raw: string | undefined) {
  return (raw ?? "").trim().replace(/\/+$/, "").replace(/\/api\/v1$/i, "");
}

export const API_URL = cleanApiUrl(process.env.EXPO_PUBLIC_API_URL);

/** true = the demo backend inside the app (src/mock), false = the real server. */
export const USE_MOCK = process.env.EXPO_PUBLIC_USE_MOCK === "true";
