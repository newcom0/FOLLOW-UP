"use client";

import Link from "next/link";
import { useMemo } from "react";
import { AboutPanel, adminApi, BackupPanel, DataPanel, FailedPanel, LockedPanel, NeverPanel, PlainPanels, SessionsPanel, StoragePanel, type SecuritySummary } from "@/features/admin";
import { arN, enN, G } from "@/shared/lib/count-words";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { useLoad } from "@/shared/lib/use-load";
import { MapWindow, type MapLevel, type MapNode } from "@/shared/ui";
import { HEALTH, HEALTH_PARTS, healthNodes, SECURITY, SECURITY_PARTS, securityNodes } from "../manage";
import { useLevels, useMap } from "../map-context";
import type { PeopleLoad } from "./manage-accounts";

/** Security: who is signed in, wrong passwords, locked accounts and the ones never used, each a node with its window. */
export function SecurityNodes({ node, people }: { node: MapNode; people: PeopleLoad }) {
  const { here, go } = useMap();
  const f = useFmt();
  const me = useUser();
  const open = SECURITY_PARTS.find((k) => k === here.query.get("open"));
  const load = useLoad(() => Promise.all([adminApi.sessions(), adminApi.securitySummary()]));
  const data = load.data;
  const nodes = useMemo(() => (data ? securityNodes(data[0], data[1], f) : null), [data, f]);
  const users = people.data?.users;
  // The open part names people: it waits for the accounts, and says so when they do not come.
  const ready = people.data ? "ready" : people.state.status === "error" ? "error" : "loading";
  const byId = useMemo(() => new Map(users?.map((u) => [u.id, u])), [users]);
  const levels = useMemo<MapLevel[]>(() => [
    { node: { ...node, href: SECURITY }, nodes: nodes ?? [], state: load.state.status, retry: load.reload },
    ...(open && nodes ? [{ node: nodes.find((n) => n.key === open)!, nodes: [], state: ready, retry: people.reload } satisfies MapLevel] : []),
  ], [node, nodes, open, ready, people.reload, load.state.status, load.reload]);
  useLevels(2, levels);

  if (!open || !data || !nodes || !people.data) return null;
  const [sessions, summary] = data;
  const { teams } = people.data;
  return (
    <MapWindow key={open} title={nodes.find((n) => n.key === open)!.label} onClose={() => go(SECURITY)}>
      <PlainPanels value={true}>
        {open === "sessions" && <SessionsPanel sessions={sessions} people={byId} reload={load.reload} />}
        {open === "failed" && <FailedPanel summary={summary} people={byId} />}
        {open === "locked" && <LockedPanel summary={summary} people={byId} reload={load.reload} />}
        {open === "never" && <NeverPanel summary={summary} people={byId} teams={teams} me={me.id} reload={load.reload} />}
      </PlainPanels>
      {(open === "failed" || open === "locked") && <LockRule summary={summary} />}
    </MapWindow>
  );
}

/** When an account locks, and where that is changed. */
function LockRule({ summary }: { summary: SecuritySummary }) {
  const { tr } = useFmt();
  return (
    <p className="mt-3 border-t border-line pt-3 text-[13px] leading-relaxed text-muted">
      {tr(
        `يُقفل الحساب بعد ${arN(summary.lock_after, G.attempt)} خاطئة متتالية، لمدة ${arN(summary.lock_minutes, G.minute)}.`,
        `An account locks after ${summary.lock_after} wrong passwords in a row, for ${enN(summary.lock_minutes, G.minute)}.`,
      )}{" "}
      <Link href="/admin?tab=settings" className="font-medium text-text underline underline-offset-4">
        {tr("غيّر هذه الأرقام", "Change these numbers")}
      </Link>
    </p>
  );
}

/** The system's health: what needs a look first (each goes where it is put right), then what it stands on. */
export function HealthNodes({ node, load }: { node: MapNode; load: PeopleLoad }) {
  const { here, go } = useMap();
  const f = useFmt();
  const open = HEALTH_PARTS.find((k) => k === here.query.get("open"));
  const data = load.data;
  const health = data?.health;
  const nodes = useMemo(() => (data?.health ? healthNodes(data.health, data, data.now, f) : null), [data, f]);
  const levels = useMemo<MapLevel[]>(() => [
    // The accounts came and the health did not: say so, with "try again".
    { node: { ...node, href: HEALTH }, nodes: nodes ?? [], state: nodes ? "ready" : data || load.state.status === "error" ? "error" : "loading", retry: load.reload },
    ...(open && nodes ? [{ node: nodes.find((n) => n.key === open)!, nodes: [], state: "ready" as const }] : []),
  ], [node, nodes, data, open, load.state.status, load.reload]);
  useLevels(2, levels);

  if (!open || !nodes || !health) return null;
  return (
    <MapWindow key={open} title={nodes.find((n) => n.key === open)!.label} onClose={() => go(HEALTH)}>
      <PlainPanels value={true}>
        {open === "storage" && <StoragePanel health={health} />}
        {open === "backup" && <BackupPanel health={health} />}
        {open === "data" && <DataPanel health={health} />}
        {open === "about" && <AboutPanel health={health} />}
      </PlainPanels>
    </MapWindow>
  );
}
