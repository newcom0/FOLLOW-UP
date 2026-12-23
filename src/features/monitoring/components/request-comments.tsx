import { MessagesSquare, Send } from "lucide-react";
import { useId, useState } from "react";
import { useDraft } from "@/shared/lib/draft";
import { useFmt } from "@/shared/lib/i18n";
import { useSession } from "@/shared/lib/session";
import { cn } from "@/shared/lib/utils";
import { Button, Textarea, errorText } from "@/shared/ui";
import { monitoringApi } from "../api";
import { NOTE_LIMITS } from "../rules";
import type { MonitorNote, NoteComment } from "../types";

/**
 * The comments on a request between the monitoring officer and the CEO (the monitor, 15 December 2026: "comments in
 * the requests section, with Dr. Ali"). Shown only to them (canDiscussRequest); the person who asked doesn't see it.
 */
export function RequestComments({ note }: { note: MonitorNote }) {
  const { tr, lang, ago } = useFmt();
  const me = useSession()?.user;
  const id = useId();
  // What the server answered after my comment, until the page's list (reloaded) has as many.
  const [posted, setPosted] = useState<NoteComment[]>([]);
  const listed = note.comments ?? [];
  const comments = posted.length > listed.length ? posted : listed;
  const [text, setText] = useDraft(`request-comment/${note.id}`, "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const send = async () => {
    if (!text.trim()) return;
    setBusy(true);
    setError("");
    try {
      const saved = await monitoringApi.comment(note.id, text);
      setPosted(saved.comments ?? []);
      setText("");
    } catch (e) {
      setError(errorText(e, tr));
    } finally {
      setBusy(false);
    }
  };

  return (
    // Above the card's own button (which covers the card), so typing and clicking here work.
    <section aria-labelledby={`${id}-h`} className="relative z-10 flex flex-col gap-2 rounded-lg border border-line bg-card-2 p-3">
      <h4 id={`${id}-h`} className="flex items-center gap-1.5 text-xs font-medium text-muted">
        <MessagesSquare size={14} aria-hidden="true" />
        {tr(`تعليقات المتابعة والمدير التنفيذي (${comments.length})`, `Monitoring and CEO comments (${comments.length})`)}
        <span className="font-normal text-faint">· {tr("لا يراها صاحب الطلب", "the person who asked doesn't see them")}</span>
      </h4>
      {comments.length > 0 && (
        <ol aria-label={tr("التعليقات", "Comments")} className="flex flex-col gap-2">
          {comments.map((c) => {
            const mine = c.author_id === me?.id;
            return (
              <li key={c.id} className={cn("flex flex-col gap-0.5 rounded-lg px-3 py-2 text-sm", mine ? "ms-6 bg-accent-soft/60" : "me-6 border border-line bg-card")}>
                <span className="flex items-center gap-2 text-xs text-muted">
                  <b className="font-medium text-text">{lang === "en" && c.label_en ? c.label_en : c.label}</b>
                  <span>{ago(c.created_at)}</span>
                </span>
                <p dir="auto" className="whitespace-pre-line">
                  {c.body}
                </p>
              </li>
            );
          })}
        </ol>
      )}
      <form
        className="flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <label htmlFor={`${id}-box`} className="sr-only">
          {tr("اكتب تعليقاً", "Write a comment")}
        </label>
        <Textarea
          id={`${id}-box`}
          rows={2}
          maxLength={NOTE_LIMITS.reply}
          placeholder={tr("اكتب تعليقاً…", "Write a comment…")}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              void send();
            }
          }}
          className="min-h-16 flex-1"
        />
        <Button type="submit" disabled={busy || !text.trim()}>
          <Send size={15} aria-hidden="true" className="rtl:-scale-x-100" />
          {tr("علّق", "Comment")}
        </Button>
      </form>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </section>
  );
}
