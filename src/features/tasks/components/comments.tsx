import { useLayoutEffect, useRef, useState } from "react";
import { Avatar, Button, EmojiText, Field, Textarea, errorText, useToast, PersonName, Mention } from "@/shared/ui";
import { CodeLink } from "@/features/search";
import { ApiError } from "@/shared/api";
import { splitCodes } from "@/shared/lib/codes";
import type { User } from "@/shared/api/types";
import { mentionQuery, splitMentions } from "@/shared/lib/mentions";
import { matches } from "@/shared/lib/utils";
import { tasksApi } from "../api";
import type { TaskComment } from "../types";
import { useFmt } from "@/shared/lib/i18n";
import { LIMITS } from "../rules";

/**
 * The task's comments, oldest first, and a box to add one (Ctrl+Enter sends). Typing "@" lists the project's people:
 * picking one writes their name and calls them (they get "mentioned you in a comment"); everyone else in the project
 * hears about the comment too (the client, 29 November 2026). Mentions show in colour.
 */
export function Comments({
  taskId,
  comments,
  people,
  me,
  mentionable,
  canWrite,
  onAdded,
}: {
  taskId: number;
  comments: TaskComment[];
  people: Map<number, User>;
  /** The person writing (not offered in the @ list). */
  me: number;
  /** Who can be called with @: the project's PM and members. */
  mentionable: User[];
  canWrite: boolean;
  onAdded: () => void;
}) {
  const { tr, ago, dateTime, lang } = useFmt();
  const toast = useToast();
  const [body, setBody] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState<string | null>(null);
  const [mentioned, setMentioned] = useState<User[]>([]);
  const box = useRef<HTMLTextAreaElement>(null);
  const caret = useRef<number | null>(null);
  const nameOf = (u: User) => (lang === "en" && u.name_en ? u.name_en : u.name);
  const choices = query === null ? [] : mentionable.filter((u) => u.id !== me && matches(query, u.name, u.name_en)).slice(0, 6);

  const pick = (u: User) => {
    const cursor = box.current?.selectionStart ?? body.length;
    const at = body.slice(0, cursor).lastIndexOf("@");
    setBody(`${body.slice(0, at)}@${u.name} ${body.slice(cursor)}`);
    setMentioned((list) => (list.some((x) => x.id === u.id) ? list : [...list, u]));
    setQuery(null);
    caret.current = at + u.name.length + 2;
  };

  // After a name is picked, the cursor goes right after it.
  useLayoutEffect(() => {
    const el = box.current;
    if (caret.current === null || !el) return;
    el.focus({ preventScroll: true });
    el.selectionStart = el.selectionEnd = caret.current;
    caret.current = null;
  }, [body]);

  const send = async () => {
    if (!body.trim()) {
      setError(tr("اكتب التعليق أولاً.", "Write the comment first."));
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      // A mention counts only if its name is still in the text.
      await tasksApi.addComment(
        taskId,
        body,
        mentioned.filter((u) => body.includes(`@${u.name}`)).map((u) => u.id),
      );
      setBody("");
      setMentioned([]);
      toast(tr("أُضيف التعليق.", "Comment added."));
      onAdded();
    } catch (e) {
      setError(e instanceof ApiError && e.errors?.body ? e.errors.body : errorText(e, tr));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {comments.length === 0 ? (
        <p className="text-sm text-muted">{tr("لا توجد تعليقات بعد.", "No comments yet.")}</p>
      ) : (
        <ul className="flex flex-col gap-4">
          {comments.map((c) => {
            const author = people.get(c.author_id);
            // Mentions are written with the Arabic name (as typed), so both names are looked for.
            const names = (c.mentions ?? []).flatMap((id) => [people.get(id)?.name ?? "", people.get(id)?.name_en ?? ""]);
            return (
              <li key={c.id} className="flex gap-3">
                {author && <Avatar user={author} size="md" />}
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
                    <b className="font-semibold">{author ? <PersonName person={author} /> : "-"}</b>
                    <time dateTime={c.created_at} title={dateTime(c.created_at)} className="text-xs text-faint">
                      {ago(c.created_at)}
                    </time>
                  </p>
                  <p dir="auto" className="text-sm leading-relaxed break-words whitespace-pre-wrap select-text">
                    {splitMentions(c.body, names).map((part, i) =>
                      typeof part === "string" ? (
                        // "TSK-104", "BUG-3", "PRJ-1" in the comment open what they name.
                        splitCodes(part).map((c, k) => (typeof c === "string" ? <EmojiText key={`t-${i}-${k}`} text={c} /> : <CodeLink key={`${i}-${k}`} {...c} />))
                      ) : (
                        <Mention key={i} name={part.mention} people={people} />
                      ),
                    )}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {canWrite && (
        <form
          className="relative flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <Field
            label={tr("أضف تعليقاً", "Add a comment")}
            htmlFor="comment-body"
            error={error}
            hint={tr("Ctrl+Enter للإرسال · @ لذكر زميل (يصله إشعار)", "Ctrl+Enter to send · @ to mention someone (they're notified)")}
          >
            <Textarea
              ref={box}
              id="comment-body"
              dir="auto"
              maxLength={LIMITS.comment}
              value={body}
              invalid={!!error}
              onChange={(e) => {
                setBody(e.target.value);
                setQuery(mentionQuery(e.target.value, e.target.selectionStart));
              }}
              onKeyDown={(e) => {
                // With the list of people open, Enter picks the first one.
                if (e.key === "Enter" && !e.ctrlKey && !e.metaKey && choices.length) {
                  e.preventDefault();
                  pick(choices[0]);
                  return;
                }
                if (e.key === "Escape") setQuery(null);
                if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                  e.preventDefault();
                  send();
                }
              }}
            />
          </Field>
          {choices.length > 0 && (
            <ul role="listbox" aria-label={tr("اختر من تذكره", "Choose who to mention")} className="absolute start-0 top-8 z-10 w-64 rounded-xl border border-line bg-card p-1 shadow-lg">
              {choices.map((u, i) => (
                <li key={u.id} role="option" aria-selected={i === 0}>
                  <button type="button" onClick={() => pick(u)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-start text-sm hover:bg-chip">
                    <Avatar user={u} size="sm" />
                    {nameOf(u)}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <Button type="submit" disabled={busy} className="self-end">
            {busy ? tr("جارٍ الإرسال…", "Sending…") : tr("أرسل التعليق", "Send")}
          </Button>
        </form>
      )}
    </div>
  );
}
