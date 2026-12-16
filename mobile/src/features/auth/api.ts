// Signing in and out. Screens call `authApi`; EXPO_PUBLIC_USE_MOCK decides if it is the real Go server (`authHttp`)
// or the demo backend (./mock.ts). Both follow the web app's own `AuthApi` shape and endpoints.
import type { Session, User } from "@/shared/api/types";
import { http } from "~/shared/api";

export interface AuthApi {
  login(identifier: string, password: string): Promise<Session>;
  me(): Promise<User>;
  /** Sign out on the server: this token stops working (the phone has already forgotten it, so it is passed in). */
  logout(token: string): Promise<void>;
}

export const authHttp: AuthApi = {
  login: (identifier, password) => http.post<Session>("/auth/login", { identifier, password }),
  me: () => http.get<User>("/me"),
  logout: (token) => http.post<void>("/auth/logout", null, token),
};

// Written out in full on purpose: in a real build the condition is `"false" === "true"`, so the bundler drops the demo.
export const authApi: AuthApi = process.env.EXPO_PUBLIC_USE_MOCK === "true" ? require("./mock").authMock : authHttp;
