// The signed-in person and their token, kept in the phone's encrypted store so the app opens signed in.
import type { Session, User } from "@/shared/api/types";
import { saved } from "./store";

const session = saved<Session | null>("p3.session", null);

export const getSession = session.get;
export const getToken = () => session.get()?.token ?? null;
export const setSession = (s: Session) => session.set(s);
export const clearSession = () => session.set(null);

/** The session, or null when nobody is signed in. The screen redraws when it changes. */
export const useSession = session.use;

/** The signed-in person, inside the signed-in screens (the root layout shows them only with a session). */
export function useUser(): User {
  const s = useSession();
  if (!s) throw new Error("useUser is for signed-in screens only.");
  return s.user;
}

/** What signing out tells the server (the auth feature registers it: POST /auth/logout cancels the token). */
let tellServer: ((token: string) => Promise<unknown>) | null = null;
export function onSignOut(fn: (token: string) => Promise<unknown>) {
  tellServer = fn;
}

/** Sign out: the phone forgets the token at once, and the server is told in the background to cancel it. */
export function signOut() {
  const token = getToken();
  clearSession();
  if (token && tellServer) tellServer(token).catch(() => {});
}
