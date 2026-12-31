// The demo backend of the AI link: the same rules as the real server is asked to keep (docs/backend.md section 35).
import { ROLES } from "@/shared/lib/access";
import { audit } from "@/mock/audit";
import { commit, getDb } from "@/mock/db";
import { currentUser, fail, msg, nowIso, wait } from "@/mock/helpers";
import type { AiLinkApi } from "./api";
import { AI_ROLES, canManageAi, KEYS_MAX, keyProblems, LIVES, mayUseAi, SCOPES, stateOf } from "./rules";
import type { AiSettings } from "./types";

/** An address set aside for examples (RFC 2606): the demo has no server to connect to. */
const DEMO_URL = "https://api.example.com/mcp";
const settingsNow = (): AiSettings => ({ ...getDb().ai_settings, url: DEMO_URL });
const newestFirst = <T extends { created_at: string; id: number }>(list: T[]) => [...list].sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id);

function manager() {
  const user = currentUser();
  return canManageAi(user) ? user : fail(403, "FORBIDDEN", "إدارة الربط للمدير التنفيذي ومسؤول النظام ومسؤول المتابعة.", "The link is managed by the CEO, the system admin and the monitor.");
}

const secretNow = () => `fup_${Array.from(crypto.getRandomValues(new Uint8Array(20)), (b) => b.toString(16).padStart(2, "0")).join("")}`;

export const aiLinkMock: AiLinkApi = {
  async settings() {
    currentUser();
    return wait(settingsNow());
  },

  async saveSettings(change) {
    const user = manager(), db = getDb(), was = db.ai_settings;
    const roles = change.roles ? AI_ROLES.filter((r) => change.roles!.includes(r)) : was.roles;
    const enabled = change.enabled ?? was.enabled;
    const said = (list: typeof roles) => list.map((r) => ROLES[r].ar).join("، ") || "-";
    const changes = [
      ...(enabled !== was.enabled ? [{ field: "ai_link", from: String(was.enabled), to: String(enabled) }] : []),
      ...(said(roles) !== said(was.roles) ? [{ field: "ai_link_roles", from: said(was.roles), to: said(roles) }] : []),
    ];
    if (changes.length) {
      db.ai_settings = { enabled, roles };
      audit(user.id, "settings_changed", { type: "settings", label: "ربط الذكاء الاصطناعي" }, changes);
      commit();
    }
    return wait(settingsNow());
  },

  async mine() {
    const user = currentUser();
    return wait(newestFirst(getDb().ai_keys.filter((k) => k.user_id === user.id)));
  },

  async all() {
    manager();
    return wait(newestFirst(getDb().ai_keys));
  },

  async create(input) {
    const user = currentUser(), db = getDb();
    if (!mayUseAi(settingsNow(), user)) return fail(403, "FORBIDDEN", "الربط متوقف لوظيفتك الآن.", "The link is off for your job now.");
    const problems = Object.entries(keyProblems(input));
    if (problems.length) return fail(422, "VALIDATION", "صحّح الحقول المؤشرة بالأحمر.", "Fix the fields marked in red.", Object.fromEntries(problems.map(([k, p]) => [k, msg(p![0], p![1])])));
    if (!LIVES.includes(input.expires_in_days)) return fail(422, "VALIDATION", "اختر مدة من القائمة.", "Choose one of the lengths.", { expires_in_days: msg("اختر مدة من القائمة.", "Choose one of the lengths.") });
    if (db.ai_keys.filter((k) => k.user_id === user.id && stateOf(k) !== "ended").length >= KEYS_MAX)
      return fail(409, "BAD_STATE", `لديك ${KEYS_MAX} مفاتيح تعمل: ألغِ واحداً لا تستعمله أولاً.`, `You have ${KEYS_MAX} working keys: revoke one you don't use first.`);
    const secret = secretNow();
    const key = {
      id: Math.max(0, ...db.ai_keys.map((k) => k.id)) + 1,
      user_id: user.id,
      name: input.name.trim(),
      hint: secret.slice(-4),
      scopes: SCOPES.map((s) => s.key).filter((s) => input.scopes.includes(s)),
      created_at: nowIso(),
      ...(input.expires_in_days && { expires_at: new Date(Date.now() + input.expires_in_days * 86_400_000).toISOString() }),
    };
    db.ai_keys.push(key);
    audit(user.id, "ai_key_created", { type: "ai_key", id: key.id, label: key.name }, [{ field: "scopes", to: key.scopes.join(", ") }]);
    commit();
    // Kept nowhere, as on the real server (which keeps a hash): this answer is the only time it is seen.
    return wait({ key, secret });
  },

  async revoke(id) {
    const user = currentUser(), db = getDb();
    const key = db.ai_keys.find((k) => k.id === id && (k.user_id === user.id || canManageAi(user)));
    if (!key) return fail(404, "NOT_FOUND", "هذا المفتاح غير موجود.", "There is no such key.");
    db.ai_keys = db.ai_keys.filter((k) => k !== key);
    const owner = db.users.find((u) => u.id === key.user_id);
    audit(user.id, "ai_key_revoked", { type: "ai_key", id, label: key.name }, owner && owner.id !== user.id ? [{ field: "owner", to: owner.name }] : undefined);
    commit();
    return wait(undefined);
  },
};
