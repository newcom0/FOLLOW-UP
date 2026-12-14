import { CircleCheck, FileText } from "lucide-react";
import Link from "next/link";
import { AttachmentsPanel, MAX_FILE_BYTES, sizeText } from "@/features/attachments";
import { canAddClosingNotes, ProjectNotes, ReopenProjectButton, type Project } from "@/features/projects";
import type { User } from "@/shared/api/types";
import { isCeo } from "@/shared/lib/access";
import { useFmt } from "@/shared/lib/i18n";

/**
 * A completed project's page starts with this (the client, 30 November 2026: "for every project that is done, the
 * monitor can add PDFs and add notes"): a green "completed" banner, then its closing file, the project's files (the
 * monitoring officer and the CEO add the PDFs: reports, sign-offs) and the closing notes.
 */
export function ClosingFile({ project, user, users, onReopened }: { project: Project; user: User; users: User[]; onReopened: () => void }) {
  const { tr, day } = useFmt();
  const canAdd = canAddClosingNotes(user, project);
  const people = new Map(users.map((u) => [u.id, u]));

  return (
    <div className="flex flex-col gap-4">
      <div role="status" className="flex flex-wrap items-center gap-2 rounded-xl border border-(--st-done-ink)/30 bg-(--st-done) px-4 py-3 text-sm text-(--st-done-ink)">
        <CircleCheck size={18} aria-hidden="true" />
        <b>{tr("مشروع مكتمل", "Completed project")}</b>
        <span>· {project.end ? tr(`كان موعده المخطط ${day(project.end)}. `, `It was planned to end ${day(project.end)}. `) : ""}{tr(`لا يظهر في قوائم المشاريع؛ مكانه «المشاريع المكتملة».`, `It isn't in the project lists; it's under "Completed projects".`)}</span>
        <Link href="/?show=done" className="ms-auto font-semibold underline underline-offset-2">
          {tr("كل المشاريع المكتملة", "All completed projects")}
        </Link>
        <ReopenProjectButton project={project} user={user} onDone={onReopened} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <section aria-labelledby="closing-files-title" className="flex flex-col gap-3 rounded-xl border border-line bg-card p-4">
          <h2 id="closing-files-title" className="flex items-center gap-2 font-semibold">
            <FileText size={17} aria-hidden="true" className="text-(--st-done-ink)" />
            {tr("ملفات الإغلاق", "Closing files")}
          </h2>
          {canAdd && <p className="text-xs text-muted">{tr(`أضف تقارير الإغلاق ومحاضر التسليم بصيغة PDF (حتى ${sizeText(MAX_FILE_BYTES, "ar")} لكل ملف).`, `Add the closing reports and hand-over minutes as PDFs (up to ${sizeText(MAX_FILE_BYTES, "en")} each).`)}</p>}
          <AttachmentsPanel owner={{ type: "project", id: project.id }} canAdd={canAdd} canManage={isCeo(user) || user.role === "monitor"} />
        </section>
        <ProjectNotes project={project} user={user} people={people} />
      </div>
    </div>
  );
}
