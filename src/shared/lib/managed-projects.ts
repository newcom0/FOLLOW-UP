// The projects the signed-in department manager runs, for name links anywhere on the site (the client, 29 November
// 2026: "press anything and it takes me where it needs"). personHref gives a department manager a link to a person only
// when it knows that person is in one of their projects; most pages (chat, comments, teams, search) don't load the
// projects, so their names stayed plain text for a department manager. This keeps one copy of that list, loaded once
// and refreshed when data changes. The loader is the projects feature's (registered by app/(signed-in)/layout.tsx), so
// shared code never imports a feature.
import { useSyncExternalStore } from "react";
import { onDataChange } from "./live";
import { useSession } from "./session";

export type ProjectMembers = { pm_id: number; member_ids: number[] };

let loader: (() => Promise<ProjectMembers[]>) | undefined;
let list: ProjectMembers[] | undefined;
let loading = false;
let watching = false;
const listeners = new Set<() => void>();

export function registerProjectsLoader(fn: () => Promise<ProjectMembers[]>) {
  loader = fn;
}

function load() {
  if (!loader || loading) return;
  loading = true;
  loader().then(
    (projects) => {
      list = projects.map(({ pm_id, member_ids }) => ({ pm_id, member_ids }));
      loading = false;
      listeners.forEach((l) => l());
    },
    () => {
      loading = false;
    },
  );
}

function subscribe(l: () => void) {
  listeners.add(l);
  if (!list) load();
  if (!watching) {
    watching = true;
    onDataChange(load);
  }
  return () => {
    listeners.delete(l);
  };
}

const NONE: ProjectMembers[] = [];

/** The department manager's projects (empty for everyone else, who doesn't need them for links). */
export function useManagedProjects(): ProjectMembers[] {
  const role = useSession()?.user.role;
  const all = useSyncExternalStore(role === "pm" ? subscribe : noop, () => list ?? NONE, () => NONE);
  return role === "pm" ? all : NONE;
}

const noop = () => () => {};
