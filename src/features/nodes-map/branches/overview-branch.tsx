"use client";

import { useMemo } from "react";
import { canSeeOverview, countsOf, PersonDay, ProjectDay, useOverview } from "@/features/overview";
import { useFmt } from "@/shared/lib/i18n";
import { usePresence } from "@/shared/lib/presence";
import { useUser } from "@/shared/lib/session";
import { useMedia } from "@/shared/lib/use-media";
import { MAP_WIDE, MapWindow, type MapLevel, type MapNode } from "@/shared/ui";
import { nameOf, personFace } from "../faces";
import { useLevels, useMap, type BranchProps } from "../map-context";
import { NotMine } from "../not-mine";
import { didNodes, lastToday, offlineNodes, onlineNodes, onNodes, overviewHref, overviewParts, PARTS, UNSAID, updateNodes, workNodes, type Part } from "../overview";

/**
 * The overview, the second main circle: who is online, who works on what, what each person did today and what happened
 * in every project. A person or a project opens their day in the window; every place has an address of its own.
 */
export function OverviewBranch({ node }: BranchProps) {
  const { tr } = useFmt();
  if (!canSeeOverview(useUser())) return <NotMine node={node}>{tr("النظرة العامة للمدير التنفيذي والمتابعة ومسؤول النظام.", "The overview is for the CEO, monitoring and the system admin.")}</NotMine>;
  return <Open node={node} />;
}

function Open({ node }: BranchProps) {
  const { here, go } = useMap();
  const f = useFmt();
  const { tr } = f;
  const presence = usePresence();
  // The small circles have their names beside them where there is room.
  const named = useMedia(MAP_WIDE);
  const load = useOverview();
  const { data } = load;
  const asked = here.query.get("see");
  const offline = asked === "offline";
  const see = offline ? "online" : PARTS.find((p) => p === asked);
  const on = see === "work" ? here.query.get("on") : null;
  const person = data?.users.find((u) => String(u.id) === here.query.get("person"));
  const project = data?.projects.find((p) => String(p.id) === here.query.get("project"));

  const levels = useMemo<MapLevel[]>(() => {
    const state = load.state.status;
    const parts = overviewParts(countsOf(data?.happenings, presence), f).map((p) => (data && (p.key === "did" || p.key === "updates") ? { ...p, lines: lastToday({ data, f }) } : p));
    const all: MapLevel[] = [{ node: { ...node, label: node.label || tr("نظرة عامة", "Overview"), href: overviewHref() }, nodes: parts, state: "ready" }];
    if (!see) return all;
    const known = data && { data, presence, f };
    const of: Record<Part, () => MapNode[]> = { online: () => onlineNodes(known!, named), work: () => workNodes(known!), did: () => didNodes(known!), updates: () => updateNodes(known!) };
    all.push({ node: parts.find((p) => p.key === see)!, nodes: known ? of[see]() : [], loose: see === "online", state, retry: load.reload, empty: see === "online" ? tr("لا أحد متصل الآن.", "Nobody is online now.") : tr("لا شيء هنا بعد.", "Nothing here yet.") });
    if (!known) return all;
    const inner = all[1].nodes;
    if (offline) all.push({ node: inner.find((n) => n.key === "offline") ?? { key: "offline", label: tr("غير المتصلين", "Offline"), href: overviewHref({ see: "offline" }), look: "done" }, nodes: offlineNodes(known), state, empty: tr("كلهم متصلون الآن.", "Everyone is online now.") });
    if (on) {
      const at = inner.find((n) => n.key === (on === UNSAID ? UNSAID : `p${on}`));
      if (at) all.push({ node: at, nodes: onNodes(known, on), state, empty: on === UNSAID ? tr("كلهم حددوا مشاريعهم.", "Everyone chose their projects.") : tr("لم يختره أحد اليوم.", "Nobody chose it today.") });
    }
    // The open one is a circle of the list before it; opened from a link it may be on none.
    const held = all[all.length - 1].nodes;
    if (person) all.push({ node: held.find((n) => n.key === `u${person.id}`) ?? { key: `u${person.id}`, label: nameOf(person, f.lang), href: overviewHref({ see, person: person.id }), face: personFace(person, f.lang), photo: true, person: person.id }, nodes: [], state });
    else if (project) all.push({ node: held.find((n) => n.key === `p${project.id}`) ?? { key: `p${project.id}`, label: nameOf(project, f.lang), href: overviewHref({ see, project: project.id }) }, nodes: [], state });
    return all;
  }, [node, load.state.status, load.reload, data, presence, named, f, tr, see, offline, on, person, project]);
  useLevels(1, levels);

  if (!data || !see || (!person && !project)) return null;
  const back = levels[levels.length - 2].node.href!;
  return person ? (
    <MapWindow key={`u${person.id}`} title={nameOf(person, f.lang)} onClose={() => go(back)}>
      <PersonDay person={person} data={data} />
    </MapWindow>
  ) : (
    <MapWindow key={`p${project!.id}`} title={nameOf(project!, f.lang)} onClose={() => go(back)}>
      <ProjectDay project={project!} data={data} />
    </MapWindow>
  );
}
