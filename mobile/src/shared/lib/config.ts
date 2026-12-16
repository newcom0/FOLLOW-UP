// The app's settings: the website's own settings file (src/shared/lib/config.ts), which reads .env.local here. The
// API address and the demo switch come from EXPO_PUBLIC_API_URL and EXPO_PUBLIC_USE_MOCK (babel.config.js renames
// the website's NEXT_PUBLIC_* names to these).
export { API_URL, USE_MOCK } from "@/shared/lib/config";
