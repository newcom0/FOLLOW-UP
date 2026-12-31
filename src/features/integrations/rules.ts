// The rules of the AI link, without a page: who may do what, what a key may do, and what to paste into an assistant.
// Tested in tests/unit/ai-link.test.ts.
import { ApiError } from "@/shared/api/errors";
import type { Role, User } from "@/shared/api/types";
import { hasAdminRights, isCeo } from "@/shared/lib/access";
import type { AiKey, AiKeyInput, AiScope, AiSettings } from "./types";

export const SCOPES: { key: AiScope; ar: string; en: string; more: [ar: string, en: string]; changes?: boolean }[] = [
  { key: "projects:read", ar: "قراءة المشاريع", en: "Read projects", more: ["أسماؤها وحالتها وأعضاؤها.", "Their names, state and people."] },
  { key: "tasks:read", ar: "قراءة المهام", en: "Read tasks", more: ["المهام وتعليقاتها وتاريخها.", "Tasks, their comments and history."] },
  { key: "tasks:write", ar: "إنشاء المهام وتعديلها", en: "Create and update tasks", more: ["يضيف مهمة، ويغيّر حالتها أو موعدها.", "Adds a task, changes its status or due date."], changes: true },
  { key: "bugs:write", ar: "الإبلاغ عن المشكلات", en: "Report bugs", more: ["يفتح بلاغاً جديداً في مشروع.", "Opens a new report in a project."], changes: true },
];
export const scopeOf = (key: string) => SCOPES.find((s) => s.key === key);

/** How long a key may live, in days; null = until it is revoked. */
export const LIVES: (number | null)[] = [30, 90, 365, null];
export const NAME_MAX = 40;
/** More than these and nobody knows any more which is which. */
export const KEYS_MAX = 10;
/** The jobs that can have the link at all: the view-only employee changes nothing, so an assistant can't for them. */
export const AI_ROLES: Role[] = ["ceo", "pm", "monitor", "lead", "employee", "admin"];

type Person = Pick<User, "role" | "admin_rights">;
/** Turns the link on and off, and sees and revokes anyone's keys. */
export const canManageAi = (user: Person) => isCeo(user) || hasAdminRights(user);
export const mayUseAi = (settings: Pick<AiSettings, "enabled" | "roles">, user: Pick<User, "role">) => settings.enabled && settings.roles.includes(user.role);

export type KeyState = "works" | "ends-soon" | "ended";
const WEEK = 7 * 86_400_000;
export function stateOf(key: Pick<AiKey, "expires_at">, now = Date.now()): KeyState {
  if (!key.expires_at) return "works";
  const left = new Date(key.expires_at).getTime() - now;
  return left <= 0 ? "ended" : left <= WEEK ? "ends-soon" : "works";
}

/** The mistakes of a new key, by field, in both languages. */
export function keyProblems(input: AiKeyInput): Partial<Record<"name" | "scopes", [ar: string, en: string]>> {
  const name = input.name.trim();
  return {
    ...(!name ? { name: ["اكتب اسماً للمفتاح.", "Give the key a name."] as [string, string] } : name.length > NAME_MAX ? { name: [`${NAME_MAX} حرفاً على الأكثر.`, `At most ${NAME_MAX} letters.`] as [string, string] } : {}),
    ...(!input.scopes.length ? { scopes: ["اختر صلاحية واحدة على الأقل.", "Choose at least one permission."] as [string, string] } : {}),
  };
}

/** What stands where the secret goes when it is not known any more. */
export const HIDDEN = "fup_…";
/** The name the assistant knows this site by. */
const SERVER = "followup";
/** What to paste into an assistant: a command, or the part of its settings file. */
export const commandFor = (url: string, secret: string) => `claude mcp add --transport http ${SERVER} ${url} --header "Authorization: Bearer ${secret}"`;
export const fileFor = (url: string, secret: string) => JSON.stringify({ mcpServers: { [SERVER]: { type: "http", url, headers: { Authorization: `Bearer ${secret}` } } } }, null, 2);

/** The server has no such call yet (it is updated on its own): the page says so instead of breaking. */
export const notThereYet = (error: unknown) => error instanceof ApiError && error.status === 404;
