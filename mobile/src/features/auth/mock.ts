// The demo backend for signing in (demo builds only, see ./api.ts). The same demo accounts and password as the web.
import { currentUser, db, fail, wait } from "~/mock/helpers";
import { DEMO_PASSWORD } from "~/mock/seed";
import type { AuthApi } from "./api";

export const authMock: AuthApi = {
  async login(identifier, password) {
    const id = identifier.trim().toLowerCase();
    const user = db.users.find((u) => u.email === id || u.phone === id);
    if (!user || password !== DEMO_PASSWORD) return fail(422, "VALIDATION", "البريد أو كلمة المرور غير صحيحة.", "Wrong email or password.");
    if (!user.active) return fail(403, "FORBIDDEN", "تم إيقاف هذا الحساب.", "This account is stopped.");
    return wait({ token: `demo-${user.id}`, user });
  },
  async me() {
    return wait(currentUser());
  },
  async logout() {
    return wait(undefined);
  },
};

/** The one-tap demo accounts on the sign-in screen: one per job, in the web demo's order. */
export const demoAccounts = () => ({ password: DEMO_PASSWORD, accounts: db.users.filter((u) => [1, 2, 3, 4, 5, 8].includes(u.id)) });
