"use client";

import { useMemo } from "react";
import { adminApi, AuditPage, ImportPage, SettingsForm, structureOf } from "@/features/admin";
import { useDraftWaits } from "@/features/advanced";
import { useFmt } from "@/shared/lib/i18n";
import { useLoad } from "@/shared/lib/use-load";
import { MapWindow, PageIcon, type MapLevel, type MapNode } from "@/shared/ui";
import { placeNode, placeOf, placesFor, problemsIn, unsaved, type People, type Place } from "../manage";
import { useLevels, useMap, type BranchProps } from "../map-context";
import { MANAGE } from "../place";
import { useMyPages } from "../sections";
import { AccountsPart } from "./manage-accounts";
import { AdvancedPart, PermissionsPart } from "./manage-settings";
import { StructurePart } from "./manage-structure";
import { HealthNodes, SecurityNodes } from "./manage-system";
import { WindowBody } from "./manage-window";

const HREF = `/?at=${MANAGE}`;
/** What they show is read from the same accounts and teams. */
const OF_PEOPLE: Place[] = ["accounts", "structure", "security", "health"];

/**
 * The site's own tools under one node, each for whoever has its page: the accounts by job, the teams and what is wrong
 * with them, security, the system's health, the roles, the advanced settings; and three that are one window each: the
 * audit log, the import and the numbers of locking and reminding. Every old address opens its node (../manage.tsx).
 */
export function ManageBranch({ node }: BranchProps) {
  const { here, go } = useMap();
  const f = useFmt();
  const { tr } = f;
  const pages = useMyPages()
    .map((p) => p.key)
    .join(",");
  const place = placeOf(here);
  const places = useMemo(() => placesFor(pages.split(",")), [pages]);
  const admin = places.includes("structure");
  const mine = !place || places.includes(place);

  const wants = places.includes("accounts") && (!place || OF_PEOPLE.includes(place));
  const load = useLoad(async (): Promise<(People & { now: Date }) | null> => {
    if (!wants) return null;
    // Its health is one more note here: without it the rest still shows.
    const [users, teams, health] = await Promise.all([adminApi.users(), adminApi.teams(), admin ? adminApi.health().catch(() => undefined) : undefined]);
    return { users, teams, health, now: new Date() };
  }, [wants, admin]);
  const data = load.data;
  const structure = useMemo(() => (data ? structureOf(data.users, data.teams) : null), [data]);

  // Changed there and not saved: their node says so until it is.
  const settings = useDraftWaits("settings");
  const roles = useDraftWaits("roles");
  const nodes = useMemo(
    () =>
      places.map((p) => {
        const n = placeNode(p, data, structure ? problemsIn(structure) : 0, data?.now ?? new Date(0), f, admin);
        return (p === "advanced" && settings) || (p === "permissions" && roles) ? { ...n, note: unsaved(f) } : n;
      }),
    [places, data, structure, f, admin, settings, roles],
  );
  const open = useMemo<MapNode | undefined>(() => (place ? (nodes.find((n) => n.key === place) ?? placeNode(place, null, 0, new Date(0), f)) : undefined), [place, nodes, f]);
  const levels = useMemo<MapLevel[]>(() => {
    const first: MapLevel = {
      node: { ...node, label: node.label || tr("الإدارة", "Management"), face: node.face ?? <PageIcon k="admin" />, href: HREF },
      nodes,
      state: "ready",
      empty: tr("لا أدوات إدارة لك هنا.", "There are no management tools for you here."),
    };
    if (!open || mine) return [first];
    return [first, { node: open, nodes: [], state: "ready", empty: tr("هذه الأداة ليست من صلاحياتك.", "This tool is not one of yours.") }];
  }, [node, nodes, open, mine, tr]);
  useLevels(1, levels);

  if (!open || !mine) return null;
  switch (place) {
    case "accounts":
      return <AccountsPart node={open} load={load} />;
    case "structure":
      return <StructurePart node={open} load={load} structure={structure} />;
    case "security":
      return <SecurityNodes node={open} people={load} />;
    case "health":
      return <HealthNodes node={open} load={load} />;
    case "permissions":
      return <PermissionsPart node={open} />;
    case "advanced":
      return <AdvancedPart node={open} />;
    case "rules":
      return (
        <OneWindow node={open} onClose={() => go(HREF)}>
          <Rules />
        </OneWindow>
      );
    // A long log and a table of rows to check: they need the wide window.
    case "audit":
      return (
        <OneWindow node={open} size="page" onClose={() => go(HREF)}>
          <AuditPage />
        </OneWindow>
      );
    case "import":
      return (
        <OneWindow node={open} size="page" onClose={() => go(HREF)}>
          <ImportPage />
        </OneWindow>
      );
  }
}

/** A tool that is one window and holds no nodes. */
function OneWindow({ node, size, onClose, children }: { node: MapNode; size?: "side" | "page"; onClose: () => void; children: React.ReactNode }) {
  const levels = useMemo<MapLevel[]>(() => [{ node, nodes: [], state: "ready" }], [node]);
  useLevels(2, levels);
  return (
    <MapWindow key={node.key} title={node.label} size={size} onClose={onClose}>
      {children}
    </MapWindow>
  );
}

function Rules() {
  const { tr } = useFmt();
  const load = useLoad(() => adminApi.settings());
  return (
    <WindowBody load={load}>
      {(settings) => (
        <div className="flex flex-col gap-4">
          <p className="text-[13px] leading-relaxed text-muted">{tr("ثلاثة أرقام تسري على الجميع فور الحفظ.", "Three numbers that apply to everyone as soon as you save.")}</p>
          <SettingsForm settings={settings} />
        </div>
      )}
    </WindowBody>
  );
}
