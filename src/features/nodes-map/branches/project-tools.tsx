"use client";

import { Bug, Files, FolderOpen, Settings } from "lucide-react";
import { useMemo } from "react";
import type { Project, Sprint } from "@/features/projects";
import { canManageProject } from "@/features/projects";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import type { MapLevel, MapNode } from "@/shared/ui";
import { useLevels } from "../map-context";
import { PageWindow } from "../page-window";
import type { Here } from "../place";
import { projectHref } from "../work";

/** The project's own things: what it is, its files, people, sprints, bugs, chat, closing notes and settings. */
export type Tool = "about" | "files" | "bugs" | "settings";

/** Which of them an address opens. */
export function toolOf({ path, query }: Here): Tool | null {
  const page = /^\/projects\/\d+\/(files|bugs|settings)/.exec(path)?.[1];
  if (page) return page as Tool;
  return query.get("open") ? "about" : null;
}

export function ProjectTools({ tool, project }: { tool: Tool; project: Project; users: User[]; sprints: Sprint[] }) {
  const { tr } = useFmt();
  const user = useUser();
  const base = projectHref(project.id);
  const levels = useMemo<MapLevel[]>(() => {
    const nodes: MapNode[] = [
      { key: "files", label: tr("الملفات", "Files"), href: `${base}/files`, face: <Files />, weight: 0.4 },
      { key: "bugs", label: tr("الأخطاء البرمجية", "Bugs"), href: `${base}/bugs`, face: <Bug />, weight: 0.4 },
      ...(canManageProject(user, project) ? [{ key: "settings", label: tr("الإعدادات", "Settings"), href: `${base}/settings`, face: <Settings />, weight: 0.4 }] : []),
    ];
    const all: MapLevel[] = [{ node: { key: "about", label: tr("عن المشروع", "The project"), href: `${base}?open=about`, face: <FolderOpen />, weight: 0.4 }, nodes, state: "ready" }];
    const open = nodes.find((n) => n.key === tool);
    if (open) all.push({ node: open, nodes: [], state: "ready" });
    return all;
  }, [tr, base, tool, user, project]);
  useLevels(3, levels);
  return tool === "about" ? null : <PageWindow title={levels[levels.length - 1].node.label} back={`${base}?open=about`} />;
}
