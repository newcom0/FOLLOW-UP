"use client";

import { UserRound } from "lucide-react";
import { useMemo, useState } from "react";
import { authApi } from "@/features/auth";
import { useFmt } from "@/shared/lib/i18n";
import { useRoleName } from "@/shared/lib/site";
import { useLoad } from "@/shared/lib/use-load";
import { today as todayIso } from "@/shared/lib/utils";
import type { MapLevel, MapNode } from "@/shared/ui";
import { jobOf, nameOf, personFace } from "../faces";
import { useLevels, useMap, type BranchProps } from "../map-context";
import { periodOf } from "../people";
import { HOME_HREF, withQuery } from "../place";
import { PersonPart } from "./person-part";

/** Someone's own address (/people/5): their circle, their profile in the window beside it, and their open tasks round it. */
export function PeopleBranch({ node }: BranchProps) {
  const { here } = useMap();
  const f = useFmt();
  const { tr, lang } = f;
  const roleName = useRoleName();
  const load = useLoad(() => authApi.users());
  const id = Number(/^\/people\/(\d+)/.exec(here.path)?.[1]);
  const person = load.data?.find((u) => u.id === id && !u.deleted_at);
  const [period, setPeriod] = useState(() => periodOf(here, todayIso()));
  const named = useMemo<MapNode>(
    () => (person ? { ...node, label: nameOf(person, lang), note: jobOf(person, lang), face: personFace(person, lang), photo: true, person: person.id, weight: 0.8 } : { ...node, label: tr("ملف العضو", "Member profile"), face: <UserRound /> }),
    [node, person, lang, tr],
  );
  const waiting = useMemo<MapLevel[]>(
    () => [{ node: named, nodes: [], state: load.state.status === "ready" ? "ready" : load.state.status, retry: load.reload, empty: tr("لم نجد هذا الشخص.", "This person was not found.") }],
    [named, load.state.status, load.reload, tr],
  );
  if (!load.data || !person) return <Waiting levels={waiting} />;
  return <PersonPart key={id} depth={1} node={named} person={person} href={withQuery(here, { open: null })} back={HOME_HREF} users={load.data} period={period} onPeriod={setPeriod} job={roleName(person)} profile />;
}

function Waiting({ levels }: { levels: MapLevel[] }) {
  useLevels(1, levels);
  return null;
}
