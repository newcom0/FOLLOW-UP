import { Ellipsis, MessagesSquare, Paperclip, Plus, Settings } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { canManageProject, ChangeLeaderButton, EndProjectButton, MarkButton, MembersButton, OverwatchButton, PROJECT_STATE, ProjectVideoButton, RenameProjectButton, TrialMark, type Project } from "@/features/projects";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { featureOn, useSiteLive } from "@/shared/lib/site";
import { Button, ButtonLink, CopyText, OrbitProgress, Pill } from "@/shared/ui";

/**
 * A project's header in one line (Yasser, 29 December 2026: "I want this better UX, it's messy"): its name, its star and
 * state on one side; how far it is, where one goes from it (chat, files, bugs) and "New task" on the other. What is done
 * once in a while (Overwatch, the video, the leader, ending it, its settings) waits behind "More".
 */
export function BoardHead({
  project,
  user,
  users,
  ratio,
  bugs,
  onAdd,
  reload,
}: {
  project: Project;
  user: User;
  users: User[];
  /** How much of it is done (0–1). */
  ratio: number;
  /** The project's Bugs button (from the bugs feature, through app/). */
  bugs?: React.ReactNode;
  /** Absent for someone who may not add tasks. */
  onAdd?: () => void;
  reload: () => void;
}) {
  const { tr, lang, pct, day } = useFmt();
  const live = useSiteLive();
  const name = lang === "en" && project.name_en ? project.name_en : project.name;
  const state = PROJECT_STATE[project.state];
  return (
    <header className="bd-head" data-project={project.id}>
      <div className="bd-head-name">
        <nav aria-label={tr("مسار الصفحة", "Breadcrumb")} className="gx-kicker">
          <Link href="/" className="hover:text-text hover:underline">
            {tr("المشاريع", "Projects")}
          </Link>
          <span aria-hidden="true"> / </span>
          <CopyText value={project.code} dir="ltr" />
          <span className="bd-end">{project.end ? tr(`ينتهي ${day(project.end)}`, `Ends ${day(project.end)}`) : tr("بلا موعد نهائي", "No deadline")}</span>
        </nav>
        <h1 className="bd-title">
          <span>{name}</span>
          <MarkButton project={project} small />
          <Pill tone={state.tone}>{tr(state.ar, state.en)}</Pill>
          {project.trial && <TrialMark kind="project" />}
        </h1>
      </div>

      <OrbitProgress value={ratio} size={56} label={tr(`إنجاز ${name}`, `${name} progress`)} className="bd-progress">
        <b className="num">{pct(ratio)}</b>
      </OrbitProgress>

      <div className="bd-actions">
        {/* The project's chat: its members, the CEO and M&E are in it (not the system admin). On a phone only the icons show. */}
        {user.role !== "admin" && featureOn(live, "chat", user.role) && (
          <ButtonLink href={`/chat/p-${project.id}`} variant="ghost" pill>
            <MessagesSquare size={16} aria-hidden="true" />
            <span className="sr-only sm:not-sr-only">{tr("المحادثة", "Chat")}</span>
          </ButtonLink>
        )}
        <ButtonLink href={`/projects/${project.id}/files`} variant="ghost" pill>
          <Paperclip size={16} aria-hidden="true" />
          <span className="sr-only sm:not-sr-only">{tr("الملفات", "Files")}</span>
        </ButtonLink>
        {bugs}
        <More>
          <OverwatchButton project={project} user={user} onDone={reload} full />
          <ProjectVideoButton key={project.video?.url ?? ""} project={project} />
          <MembersButton project={project} user={user} users={users} />
          <RenameProjectButton project={project} user={user} onDone={reload} full />
          <ChangeLeaderButton project={project} user={user} users={users} onDone={reload} full />
          {canManageProject(user, project) && (
            <ButtonLink href={`/projects/${project.id}/settings`} variant="secondary" pill>
              <Settings size={15} aria-hidden="true" />
              {tr("الإعدادات", "Settings")}
            </ButtonLink>
          )}
          <EndProjectButton project={project} user={user} onDone={reload} full />
        </More>
        {onAdd && (
          <Button pill onClick={onAdd}>
            <Plus size={16} aria-hidden="true" />
            {tr("مهمة جديدة", "New task")}
          </Button>
        )}
      </div>
    </header>
  );
}

/** The rest of a project's tools, in a small window under its button. Their own windows open over it. */
function More({ children }: { children: React.ReactNode }) {
  const { tr } = useFmt();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    // While one of its tools has a window open, a press or Escape is for that window.
    const busy = () => !!document.querySelector("dialog[open]");
    const onDown = (e: PointerEvent) => {
      if (!busy() && !box.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || busy()) return;
      e.preventDefault();
      setOpen(false);
      box.current?.querySelector("button")?.focus();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <div ref={box} className="relative">
      <Button variant="ghost" pill aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)}>
        <Ellipsis size={17} aria-hidden="true" />
        <span className="sr-only sm:not-sr-only">{tr("المزيد", "More")}</span>
      </Button>
      {open && (
        <div id={id} role="group" aria-label={tr("أدوات المشروع", "Project tools")} className="bd-more">
          {children}
        </div>
      )}
    </div>
  );
}
