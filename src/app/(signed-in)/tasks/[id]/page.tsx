"use client";

// app/ only routes, and the one place that puts features together: the task's page (tasks) shows the bugs about this
// task from the bugs feature. Bugs build on tasks, so the tasks feature can't import them itself.
import { TaskBugs } from "@/features/bugs";
import { TaskPage } from "@/features/tasks";

export default function Page() {
  return <TaskPage bugs={(o) => <TaskBugs {...o} />} />;
}
