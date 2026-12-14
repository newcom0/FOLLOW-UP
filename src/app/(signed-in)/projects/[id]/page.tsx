"use client";

// app/ only routes, and the one place that puts features together: the board (tasks) shows the project's Bugs button
// from the bugs feature. Bugs build on tasks, so the tasks feature can't import them itself.
import { ProjectBugsButton } from "@/features/bugs";
import { BoardPage } from "@/features/tasks";

export default function Page() {
  return <BoardPage bugs={(project) => <ProjectBugsButton project={project} />} />;
}
