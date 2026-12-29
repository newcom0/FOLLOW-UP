import { NotebookPen, Trash2 } from "lucide-react";
import { useState } from "react";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { useLoad } from "@/shared/lib/use-load";
import { cn } from "@/shared/lib/utils";
import { Avatar, Button, ErrorBox, errorText, LinkedText, PersonName, Skeleton, Textarea, usePaged, useToast } from "@/shared/ui";
import { projectsApi } from "../api";
import { canAddClosingNotes, canDeleteClosingNote } from "../rules";
import type { Project } from "../types";

const MAX = 2000;

/**
 * The notes on a completed project (the client, 30 November 2026: "the monitor can add PDFs and notes to the completed
 * projects"): everyone who may see the project reads them; the monitoring officer and the CEO write them. Its writer (or
 * the CEO) can take one away.
 */
export function ProjectNotes({ project, user, people, inWindow }: { project: Pick<Project, "id" | "state" | "pm_id" | "member_ids">; user: User; people: Map<number, User>; /** Its title is the window's. */ inWindow?: boolean }) {
  const { tr, dateTime, ago } = useFmt();
  const toast = useToast();
  const load = useLoad(() => projectsApi.notes(project.id), [project.id]);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const canAdd = canAddClosingNotes(user, project);
  // Its own address key: it sits on the board page beside the project's files ("files-page").
  const { items, pager, top } = usePaged(load.data ?? [], { label: tr("صفحات ملاحظات الإغلاق", "Closing notes pages"), param: "notes-page" });

  const add = async () => {
    if (!body.trim()) return setError(tr("اكتب الملاحظة أولاً.", "Write the note first."));
    setBusy(true);
    setError(undefined);
    try {
      await projectsApi.addNote(project.id, body);
      setBody("");
      toast(tr("أُضيفت الملاحظة.", "Note added."));
      load.reload();
    } catch (e) {
      setError(errorText(e, tr));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: number) => {
    try {
      await projectsApi.deleteNote(id);
      toast(tr("حُذفت الملاحظة.", "Note removed."));
      load.reload();
    } catch (e) {
      toast(errorText(e, tr), "danger");
    }
  };

  return (
    <section aria-labelledby="closing-notes-title" className={cn("flex flex-col gap-3", !inWindow && "rounded-xl border border-line bg-card p-4")}>
      <h2 ref={top} id="closing-notes-title" className={inWindow ? "sr-only" : "flex scroll-mt-24 items-center gap-2 font-semibold"}>
        <NotebookPen size={17} aria-hidden="true" className="text-(--st-done-ink)" />
        {tr("ملاحظات الإغلاق", "Closing notes")}
      </h2>
      {load.state.status === "error" ? (
        <ErrorBox error={load.state.error} onRetry={load.reload} />
      ) : !load.data ? (
        <Skeleton className="h-16" />
      ) : load.data.length === 0 ? (
        <p className="text-sm text-muted">{canAdd ? tr("لا ملاحظات بعد. اكتب أول ملاحظة عن المشروع.", "No notes yet. Write the first note about the project.") : tr("لا ملاحظات بعد.", "No notes yet.")}</p>
      ) : (
        <ol className="flex flex-col gap-3">
          {items.map((n) => {
            const author = people.get(n.author_id);
            return (
              <li key={n.id} className="flex gap-3">
                {author && <Avatar user={author} size="sm" className="mt-0.5" />}
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
                    <b className="font-semibold">{author ? <PersonName person={author} /> : "-"}</b>
                    <time dateTime={n.created_at} title={dateTime(n.created_at)} className="text-xs text-faint">
                      {ago(n.created_at)}
                    </time>
                    {canDeleteClosingNote(user, n) && (
                      <button type="button" onClick={() => remove(n.id)} aria-label={tr("احذف الملاحظة", "Remove the note")} className="ms-auto rounded-md p-1 text-muted hover:bg-chip hover:text-danger">
                        <Trash2 size={14} aria-hidden="true" />
                      </button>
                    )}
                  </p>
                  <p dir="auto" className="text-sm leading-relaxed break-words whitespace-pre-wrap">
                    <LinkedText text={n.body} />
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      )}
      {pager}
      {canAdd && (
        <div className="flex flex-col gap-2 border-t border-line pt-3">
          <Textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            maxLength={MAX}
            rows={3}
            placeholder={tr("ملاحظة عن المشروع المكتمل: النتائج، ما نجح، ما يُتابَع…", "A note on the completed project: results, what worked, what to follow up…")}
            aria-label={tr("ملاحظة جديدة", "New note")}
          />
          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-faint tabular-nums">{`${body.length}/${MAX}`}</span>
            <Button size="sm" onClick={add} disabled={busy}>
              {busy ? tr("جارٍ الحفظ…", "Saving…") : tr("أضف الملاحظة", "Add the note")}
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
