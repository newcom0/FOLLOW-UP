// The signed-in person: the website's own session code (src/shared/lib/session.ts). On the phone its storage is the
// encrypted store (shared/web-bridge/browser.ts), so the app stays signed in after it is closed.
export { clearSession, getToken, onSignOut, setSession, signOut, updateSessionUser, useSession, useUser } from "@/shared/lib/session";
