"use client";

import { useMemo } from "react";
import { inAccountMenu, NAV, menuOf, navName } from "@/shared/lib/access";
import { arN, enN, W } from "@/shared/lib/count-words";
import { useFmt } from "@/shared/lib/i18n";
import { useTilesOpen } from "@/shared/lib/own-shortcuts";
import { usePresence } from "@/shared/lib/presence";
import { useUser } from "@/shared/lib/session";
import { hiddenNavKeys, useSiteLive } from "@/shared/lib/site";
import { PageIcon, type MapNode } from "@/shared/ui";
import type { BranchProps } from "./map-context";
import type { News } from "./home-news";
import { countsOf } from "@/features/overview";
import { useTiles } from "@/features/shortcuts";
import { BRANCHES, PageBranch } from "./branches";
import { AT_HOME, shortcutNodes, SHORTCUTS_HREF } from "./my-shortcuts";
import { overviewParts } from "./overview";
import { MANAGE, MANAGE_KEYS, MONITOR_KEYS, OVERVIEW, SHORTCUTS } from "./place";

/** How big a section's node is beside the others: what people open many times a day is bigger. */
const WEIGHT: Record<string, number> = { projects: 1, "my-tasks": 0.9, chat: 0.9, dashboard: 0.75, performance: 0.6, announcements: 0.55, inbox: 0.55, teams: 0.5, reports: 0.45 };

/** The pages of the site this person may open, by their key (their job's, without what the CEO switched off or their role can't see). */
export function useMyPages() {
  const user = useUser();
  const live = useSiteLive();
  const hidden = hiddenNavKeys(live, user).join(",");
  return useMemo(() => menuOf(user).filter((n) => !hidden.split(",").includes(n.key)), [user, hidden]);
}

/**
 * What hangs round the person at home: the site's sections, with its tools for managing it under one node. The overview
 * is a second main circle, for who has it, and the person's own shortcuts are a third, from the moment they choose the
 * first one. `news`: what waits to be read, and what was done today.
 */
export function useSections(news: News): MapNode[] {
  const f = useFmt();
  const { tr } = f;
  const user = useUser();
  const pages = useMyPages();
  const presence = usePresence();
  const tiles = useTiles(), choosing = useTilesOpen();
  const { online, working } = useMemo(() => countsOf(undefined, presence), [presence]);
  return useMemo(() => {
    const nodes: MapNode[] = pages
      .filter((n) => n.key !== OVERVIEW && !n.insideProjects && !MANAGE_KEYS.includes(n.key) && !MONITOR_KEYS.includes(n.key) && !inAccountMenu(n, user.role))
      .map((n) => ({
        key: n.key,
        label: tr(navName(n, "nodes").ar, navName(n, "nodes").en),
        href: n.href,
        weight: WEIGHT[n.key] ?? 0.35,
        face: <PageIcon k={n.key} />,
      }));
    const monitor = pages.filter((n) => MONITOR_KEYS.includes(n.key));
    if (monitor.length) nodes.push({ key: "monitoring", label: tr("المتابعة", "Monitoring"), href: monitor.find((n) => n.key === "monitoring")?.href ?? monitor[0].href, weight: 0.6, face: <PageIcon k="monitoring" /> });
    const manage = pages.filter((n) => MANAGE_KEYS.includes(n.key));
    if (manage.length) nodes.push({ key: MANAGE, label: tr("الإدارة", "Management"), href: `/?at=${MANAGE}`, weight: 0.35, face: <PageIcon k="admin" /> });
    const overview = pages.find((n) => n.key === OVERVIEW);
    if (overview) nodes.push({ key: OVERVIEW, label: tr(overview.ar, overview.en), href: overview.href, weight: 1, face: <PageIcon k={OVERVIEW} />, second: overviewParts({ online, working, done: news.done, updated: news.updated }, f) });
    if (tiles.length || choosing) nodes.push({ key: SHORTCUTS, label: tr("اختصاراتي", "My shortcuts"), href: SHORTCUTS_HREF, weight: 0.8, face: <PageIcon k={SHORTCUTS} />, second: shortcutNodes(tiles, f, AT_HOME), left: true });
    return nodes.map((n) => {
      const badge = news[n.key];
      if (!badge) return n;
      // The CEO's requests are counted until they are answered, read or not; the others until they are read.
      if (n.key === "inbox") return { ...n, badge, hint: tr(`${arN(badge, W.request)} بلا جواب منك`, `${enN(badge, W.request)} without your answer`), more: [{ label: tr("طلبات بلا جواب", "Requests to answer"), value: String(badge) }] };
      return { ...n, badge, hint: tr(`جديد: ${badge}`, `${badge} new`), more: [{ label: tr("جديد", "New"), value: String(badge) }] };
    });
  }, [pages, user.role, f, tr, news, online, working, tiles, choosing]);
}

/** A section that is not round this person at home, opened from a link or the top row: it still has its name. */
export function useOtherSection(key: string | null): MapNode | null {
  const { tr } = useFmt();
  return useMemo(() => {
    if (!key) return null;
    const page = NAV.find((n) => n.key === key);
    const { ar, en } = key === "notifications" ? { ar: "الإشعارات", en: "Notifications" } : key === MANAGE ? { ar: "الإدارة", en: "Management" } : key === SHORTCUTS ? { ar: "اختصاراتي", en: "My shortcuts" } : page ? navName(page, "nodes") : { ar: "", en: "" };
    return { key, label: tr(ar, en), weight: 0.4, face: <PageIcon k={key === MANAGE ? "admin" : key} /> };
  }, [key, tr]);
}

/** What an open section holds: its own part of the map, or (until it has one) its page in a window. */
export function Branch({ section, node }: { section: string } & BranchProps) {
  const Part = BRANCHES[section] ?? PageBranch;
  return <Part node={node} />;
}
