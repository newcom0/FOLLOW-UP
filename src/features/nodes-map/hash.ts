import { useEffect } from "react";

/**
 * Older links (a notification, a birthday reminder) end in the part of a page: "/admin/security#locked". On the map that
 * part is a node, and a node is in the address: "/admin/security?open=locked".
 */
const PARTS: Record<string, { key: string; parts: Record<string, string> }> = {
  "/dashboard": { key: "show", parts: { "birthdays-title": "birthdays" } },
  "/admin/security": { key: "open", parts: { sessions: "sessions", failed: "failed", locked: "locked", never: "never" } },
  "/admin/health": { key: "open", parts: { storage: "storage", backup: "backup" } },
  "/admin/structure": { key: "fix", parts: { "no-team": "no-team", "no-leader": "no-leader", "idle-leads": "idle-leads", alone: "alone" } },
};

/** Changes such an address to the one of its node; false when it is not one. */
export function hashPart(url: URL): boolean {
  const part = url.hash.slice(1);
  // Someone's ratings: on their performance page, and beside their team.
  const at = part === "ratings" ? { key: "open", parts: { ratings: "ratings" } as Record<string, string> } : PARTS[url.pathname];
  const value = at && Object.hasOwn(at.parts, part) ? at.parts[part] : undefined;
  if (!at || !value) return false;
  url.hash = "";
  url.searchParams.set(at.key, value);
  return true;
}

/** The same for an address the browser opened by itself (`real`), in place: Back still goes to where the link was. */
export function useHashPart(real: string) {
  useEffect(() => {
    const read = () => {
      const url = new URL(location.href);
      if (hashPart(url)) window.history.replaceState(null, "", url);
    };
    read();
    // The same page with only the part added: nothing else tells us.
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, [real]);
}
