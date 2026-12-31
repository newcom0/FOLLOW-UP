import { ArrowRightLeft, PencilLine, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import { seenProject } from "@/features/projects";
import { useFmt } from "@/shared/lib/i18n";
import { addMenuItems, type MenuItem } from "@/shared/lib/menu-items";
import { useUser } from "@/shared/lib/session";
import { leadsOf, NO_EPIC } from "../epics";
import { canEditTask, canManageEpics } from "../rules";
import { seenTask, seenTrack } from "../seen";
import { taskIn, trackIn } from "../track-of-link";
import type { Epic, Task } from "../types";
import { TaskTrackWindow, TrackLeadWindow, TrackNameWindow } from "./track-windows";

type Open = { what: "name" | "lead"; track: Epic } | { what: "track"; task: Task };

/**
 * What the site's right-click menu can do with a track and with a task (Yasser, 29 December 2026: "press right click on a
 * track and change its name, also press right click on a task and change its track"), on the map, the board, the lists and
 * wherever else one of them is: a track's name and its lead, and a task's track. Only for who may do it, by the same rules
 * as the forms (rules.ts); a project that ended is closed. Mounted once, with the menu.
 */
export function TrackMenu() {
  const { tr } = useFmt();
  const user = useUser();
  const [open, setOpen] = useState<Open | null>(null);

  useEffect(
    () =>
      addMenuItems(({ el, at }) => {
        // What a button of the dashboard's circles says it is, else where the link goes.
        const named = el.closest<HTMLElement>("[data-task], [data-track]")?.dataset;
        const task = seenTask(Number(named?.task) || taskIn(at) || 0);
        const track = task ? undefined : seenTrack(Number(named?.track) || trackIn(at) || 0);
        const project = seenProject((task ?? track)?.project_id ?? 0);
        if (!project || project.state === "done") return [];
        const items: MenuItem[] = [];
        if (task && canEditTask(user, project, task))
          items.push({
            key: "task-track",
            label: task.epic_id ? tr("غيّر محور المهمة", "Change the task's track") : tr("ضع المهمة في محور", "Put the task in a track"),
            icon: ArrowRightLeft,
            run: () => setOpen({ what: "track", task }),
          });
        if (track && canManageEpics(user, project))
          items.push(
            { key: "track-name", label: tr("غيّر اسم المحور", "Rename the track"), icon: PencilLine, run: () => setOpen({ what: "name", track }) },
            { key: "track-lead", label: leadsOf(track).length ? tr("غيّر مسؤول المحور", "Change the track's lead") : tr("اختر مسؤولاً للمحور", "Choose a lead for the track"), icon: UserRound, run: () => setOpen({ what: "lead", track }) },
          );
        return items;
      }),
    [tr, user],
  );

  const close = () => setOpen(null);
  if (!open) return null;
  if (open.what === "track") return <TaskTrackWindow task={open.task} now={open.task.epic_id ?? NO_EPIC} onClose={close} />;
  if (open.what === "lead") return <TrackLeadWindow track={open.track} onClose={close} />;
  return <TrackNameWindow track={open.track} onClose={close} />;
}
