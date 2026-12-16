// The auth feature's front door: other parts of the app import only from here.
import { onSignOut } from "~/shared/lib/session";
import { authApi } from "./api";

// Signing out tells the server to cancel the token (shared/lib/session.ts can't import a feature, so it is told here).
onSignOut((token) => authApi.logout(token));

export { authApi, type AuthApi } from "./api";
export { LoginScreen } from "./screens/login-screen";
