"use client";

// app/ only routes, and the one place that puts features together: a project pressed in the projects' galaxy opens its
// orbit on the same page (the tasks feature builds on projects, so the projects feature can't import it itself).
import { ProjectsPage } from "@/features/projects";
import { ProjectOrbitStage } from "@/features/tasks";

export default function Page() {
  return <ProjectsPage open={(id, from, close) => <ProjectOrbitStage id={id} from={from} onClose={close} />} />;
}
