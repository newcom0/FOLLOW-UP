// The auth feature's front door: other parts of the app import only from here.
import { authApi } from "@/features/auth";
import { onSignOut } from "~/shared/lib/session";

// Signing out tells the server to cancel the token (shared/lib/session.ts can't import a feature, so it is told here,
// like the website's RequireAuth does).
onSignOut((token) => authApi.logout(token));

export { LoginScreen } from "./screens/login-screen";
