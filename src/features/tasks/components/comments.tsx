import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { CornerDownLeft, PencilLine, Trash2 } from "lucide-react";
import { Avatar, Button, EmojiText, Field, LinkedText, Textarea, errorText, useToast, PersonName, Mention, usePaged } from "@/shared/ui";
import { CodeLink } from "@/features/search";
import { FilePicker, MAX_COMMENT_FILES, OwnerFiles, uploadFiles } from "@/features/attachments";
import { ApiError } from "@/shared/api";
import { splitCodes } from "@/shared/lib/codes";
import type { User } from "@/shared/api/types";
import { useDraft } from "@/shared/lib/draft";
import { mentionQuery, splitMentions } from "@/shared/lib/mentions";
import { editMinutesLeft, withinEditWindow } from "@/shared/lib/edit-window";
import { cn, matches } from "@/shared/lib/utils";
import { tasksApi } from "../api";
import type { TaskComment } from "../types";
import { useFmt } from "@/shared/lib/i18n";
import { LIMITS } from "../rules";

/** What is sent as the text of a comment that is only pictures or files (the server wants some text). Not shown. */
const FILES_ONLY = "📎";

/** Saves a comment or a reply, then uploads its files to it. Gives the names of the files that didn't go. */
async function postComment(taskId: number, text: string, files: File[], mentions: number[], parentId?: number) {
  const saved = await tasksApi.addComment(taskId, text.trim() ? text : FILES_ONLY, mentions, parentId);
  return files.length ? await uploadFiles({ type: "comment", id: saved.id }, files) : [];
}

/**
 * The task's comments, oldest first, and a box to add one (Ctrl+Enter sends). Typing "@" lists the project's people:
 * picking one writes their name and calls them (they get "mentioned you in a comment"); everyone else in the project
 * hears about the comment too (the client, 29 November 2026). Mentions show in colour.
 * Replies (14 December 2026): any comment can be answered; its replies are folded under it, and each reader opens or
 * folds them. The writer may edit or delete their own comment or reply for an hour after writing it.
 * Pictures and files (19 December 2026, Yasser: "make it we can put pics in the task comments too"): a comment or a
 * reply may carry up to 10, chosen, dropped on the box or pasted with Ctrl+V. The comment is saved first, then each
 * file is uploaded to it (`POST /comments/:id/attachments`), like a chat message.
 * What is written and not sent yet stays (shared/lib/draft.ts), also when the window it is in is closed: give it a `key`
 * per task.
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
  const { tr, lang } = useFmt();
  const toast = useToast();
  const [body, setBody] = useDraft(`comment/${taskId}`, "");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState<string | null>(null);
  const [mentioned, setMentioned] = useDraft<User[]>(`comment-people/${taskId}`, []);
  const [files, setFiles] = useDraft<File[]>(`comment-files/${taskId}`, []);
  const box = useRef<HTMLTextAreaElement>(null);
  const caret = useRef<number | null>(null);
  const nameOf = (u: User) => (lang === "en" && u.name_en ? u.name_en : u.name);
  const choices = query === null ? [] : mentionable.filter((u) => u.id !== me && matches(query, u.name, u.name_en)).slice(0, 6);
  // Only the comments themselves are paged, in the order they come; each one's replies stay folded under it on the same page.
  const topLevel = comments.filter((c) => c.parent_id === undefined);
  const { items: threads, pager, top } = usePaged(topLevel, { label: tr("صفحات التعليقات", "Comment pages"), param: "comments-page" });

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
    if (!body.trim() && !files.length) {
      setError(tr("اكتب التعليق أو أرفق صورة أولاً.", "Write the comment or attach a picture first."));
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      // A mention counts only if its name is still in the text.
      const failed = await postComment(
        taskId,
        body,
        files,
        mentioned.filter((u) => body.includes(`@${u.name}`)).map((u) => u.id),
      );
      setBody("");
      setMentioned([]);
      setFiles([]);
      if (failed.length) toast(tr(`أُضيف التعليق، ولم يُرفع: ${failed.join("، ")}`, `Comment added; not uploaded: ${failed.join(", ")}`), "danger");
      else toast(tr("أُضيف التعليق.", "Comment added."));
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
        <>
          <ul ref={top} className="flex flex-col gap-5">
            {threads.map((c) => (
              <CommentThread key={c.id} taskId={taskId} comment={c} replies={comments.filter((r) => r.parent_id === c.id)} people={people} me={me} canWrite={canWrite} onChanged={onAdded} />
            ))}
          </ul>
          {pager}
        </>
      )}

      {canWrite && (
        <form
          id="comment-form"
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
            hint={
              <>
                {/* The keys say nothing to a finger. */}
                <span className="pointer-coarse:hidden">{tr("Ctrl+Enter للإرسال · ", "Ctrl+Enter to send · ")}</span>
                {tr("@ لذكر زميل (يصله إشعار)", "@ to mention someone (they're notified)")}
                <span className="pointer-coarse:hidden">{tr(" · Ctrl+V للصق صورة", " · Ctrl+V to paste a picture")}</span>
              </>
            }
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
                // Escape closes the list only, not the window the comments are in.
                if (e.key === "Escape" && choices.length) {
                  e.preventDefault();
                  setQuery(null);
                }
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
          <div className="flex flex-wrap items-start justify-between gap-2">
            <FilePicker files={files} onChange={setFiles} disabled={busy} max={MAX_COMMENT_FILES} />
            <Button type="submit" disabled={busy} className="ms-auto">
              {busy ? tr("جارٍ الإرسال…", "Sending…") : tr("أرسل التعليق", "Send")}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}

/** One comment with its replies: folded until the reader opens them, and a box to answer it. */
function CommentThread({
  taskId,
  comment,
  replies,
  people,
  me,
  canWrite,
  onChanged,
}: {
  taskId: number;
  comment: TaskComment;
  replies: TaskComment[];
  people: Map<number, User>;
  me: number;
  canWrite: boolean;
  onChanged: () => void;
}) {
  const { tr, num } = useFmt();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [text, setText] = useDraft(`reply/${comment.id}`, "");
  const [files, setFiles] = useDraft<File[]>(`reply-files/${comment.id}`, []);
  // A reply that was started and not sent is open again, so it is not forgotten.
  const [replying, setReplying] = useState(canWrite && !comment.deleted && (!!text || files.length > 0));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const send = async () => {
    if (!text.trim() && !files.length) return setError(tr("اكتب الرد أو أرفق صورة أولاً.", "Write the reply or attach a picture first."));
    setBusy(true);
    setError(undefined);
    try {
      const failed = await postComment(taskId, text, files, [], comment.id);
      setText("");
      setFiles([]);
      setReplying(false);
      setOpen(true);
      if (failed.length) toast(tr(`أُضيف الرد، ولم يُرفع: ${failed.join("، ")}`, `Reply added; not uploaded: ${failed.join(", ")}`), "danger");
      else toast(tr("أُضيف الرد.", "Reply added."));
      onChanged();
    } catch (e) {
      setError(errorText(e, tr));
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className="flex flex-col gap-2">
      <CommentItem comment={comment} people={people} me={me} onChanged={onChanged}>
        {canWrite && !comment.deleted && (
          <button type="button" onClick={() => setReplying((r) => !r)} aria-expanded={replying} className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium text-muted hover:bg-chip hover:text-text">
            <CornerDownLeft size={12} aria-hidden="true" className="rtl:-scale-x-100" />
            {tr("ردّ", "Reply")}
          </button>
        )}
      </CommentItem>

      {(replies.length > 0 || replying) && (
        <div className="ms-11 flex flex-col gap-3 border-s-2 border-line ps-4">
          {replies.length > 0 && (
            <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="self-start text-xs font-semibold text-accent-ink hover:underline">
              {open
                ? tr("إخفاء الردود", "Hide replies")
                : replies.length === 1
                  ? tr("عرض الرد", "Show the reply")
                  : tr(`عرض الردود (${num(replies.length)})`, `Show ${replies.length} replies`)}
            </button>
          )}
          {open && (
            <ul aria-label={tr("الردود", "Replies")} className="flex flex-col gap-3">
              {replies.map((r) => (
                <li key={r.id}>
                  <CommentItem comment={r} people={people} me={me} onChanged={onChanged} small />
                </li>
              ))}
            </ul>
          )}
          {replying && (
            <form
              className="flex flex-col gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                send();
              }}
            >
              <Field label={tr("ردّك", "Your reply")} htmlFor={`reply-${comment.id}`} error={error}>
                <Textarea
                  id={`reply-${comment.id}`}
                  dir="auto"
                  rows={2}
                  maxLength={LIMITS.comment}
                  value={text}
                  invalid={!!error}
                  // eslint-disable-next-line jsx-a11y/no-autofocus -- opened by pressing "Reply": the box is where the person is going
                  autoFocus
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      e.preventDefault();
                      setReplying(false);
                    }
                    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                      e.preventDefault();
                      send();
                    }
                  }}
                />
              </Field>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <FilePicker files={files} onChange={setFiles} disabled={busy} max={MAX_COMMENT_FILES} />
                <div className="ms-auto flex gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setText("");
                      setFiles([]);
                      setReplying(false);
                    }}
                  >
                    {tr("إلغاء", "Cancel")}
                  </Button>
                  <Button type="submit" size="sm" disabled={busy}>
                    {busy ? tr("جارٍ الإرسال…", "Sending…") : tr("أرسل الرد", "Send reply")}
                  </Button>
                </div>
              </div>
            </form>
          )}
        </div>
      )}
    </li>
  );
}

/** The time now, a little later every 30 seconds: the "edit / delete" buttons go when the hour is over. */
function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

/** One comment or reply: who, when, "edited", the text (or "deleted"), and for its writer edit and delete in the hour. */
function CommentItem({ comment: c, people, me, onChanged, small, children }: { comment: TaskComment; people: Map<number, User>; me: number; onChanged: () => void; small?: boolean; children?: React.ReactNode }) {
  const { tr, ago, dateTime, num } = useFmt();
  const toast = useToast();
  const now = useNow();
  const [asking, setAsking] = useState(false);
  // What was changed in it and not saved yet; null: nothing.
  const [draft, setDraft] = useDraft<string | null>(`comment-edit/${c.id}`, null);
  const text = draft ?? (c.body === FILES_ONLY ? "" : c.body);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const author = people.get(c.author_id);
  const mine = c.author_id === me && !c.deleted && withinEditWindow(c.created_at, now);
  const left = editMinutesLeft(c.created_at, now);
  const [editing, setEditing] = useState(mine && draft !== null);
  // Mentions are written with the Arabic name (as typed), so both names are looked for.
  const names = (c.mentions ?? []).flatMap((id) => [people.get(id)?.name ?? "", people.get(id)?.name_en ?? ""]);

  const save = async () => {
    if (!text.trim() && c.body !== FILES_ONLY) return setError(tr("اكتب التعليق أولاً.", "Write the comment first."));
    setBusy(true);
    setError(undefined);
    try {
      // Mentions it had stay if their names are still in the text.
      await tasksApi.editComment(c.id, text.trim() ? text : FILES_ONLY, (c.mentions ?? []).filter((id) => text.includes(`@${people.get(id)?.name}`)));
      setDraft(null);
      setEditing(false);
      toast(tr("عُدّل التعليق.", "Comment edited."));
      onChanged();
    } catch (e) {
      setError(errorText(e, tr));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await tasksApi.deleteComment(c.id);
      toast(tr("حُذف التعليق.", "Comment deleted."));
      onChanged();
    } catch (e) {
      toast(errorText(e, tr), "danger");
      setAsking(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex gap-3">
      {author && <Avatar user={author} size={small ? "sm" : "md"} />}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
          <b className="font-semibold">{author ? <PersonName person={author} /> : "-"}</b>
          <time dateTime={c.created_at} title={dateTime(c.created_at)} className="text-xs text-faint">
            {ago(c.created_at)}
          </time>
          {c.edited_at && !c.deleted && (
            <span title={dateTime(c.edited_at)} className="text-xs text-faint">
              {tr("(عُدّل)", "(edited)")}
            </span>
          )}
        </p>
        {c.deleted ? (
          <p className="text-sm text-faint italic">{tr("حذف كاتبه هذا التعليق.", "Its writer deleted this comment.")}</p>
        ) : editing ? (
          <form
            className="flex flex-col gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            <Field label={tr("عدّل التعليق", "Edit the comment")} htmlFor={`edit-${c.id}`} error={error} hint={tr(`يمكنك تعديله ${num(left)} دقيقة أخرى.`, `You can change it for ${left} more minutes.`)}>
              <Textarea
                id={`edit-${c.id}`}
                dir="auto"
                rows={2}
                maxLength={LIMITS.comment}
                value={text}
                invalid={!!error}
                // eslint-disable-next-line jsx-a11y/no-autofocus -- opened by pressing "Edit"
                autoFocus
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    e.preventDefault();
                    setEditing(false);
                  }
                  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                    e.preventDefault();
                    save();
                  }
                }}
              />
            </Field>
            <div className="flex justify-end gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setDraft(null);
                  setEditing(false);
                }}
              >
                {tr("إلغاء", "Cancel")}
              </Button>
              <Button type="submit" size="sm" disabled={busy}>
                {busy ? tr("جارٍ الحفظ…", "Saving…") : tr("احفظ", "Save")}
              </Button>
            </div>
          </form>
        ) : c.body === FILES_ONLY ? null : (
          <p dir="auto" className="text-sm leading-relaxed break-words whitespace-pre-wrap select-text">
            {splitMentions(c.body, names).map((part, i) =>
              typeof part === "string" ? (
                // Web addresses open in a new tab; "TSK-104", "BUG-3", "PRJ-1" in the comment open what they name.
                <LinkedText key={i} text={part} rest={(t) => splitCodes(t).map((x, k) => (typeof x === "string" ? <EmojiText key={k} text={x} /> : <CodeLink key={k} {...x} />))} />
              ) : (
                <Mention key={i} name={part.mention} people={people} />
              ),
            )}
          </p>
        )}
        {/* Its pictures (the viewer, copy) and files. */}
        {!c.deleted && <OwnerFiles owner={{ type: "comment", id: c.id }} given={c.attachments} bare />}
        {!editing && (children || mine) && (
          <div className="flex flex-wrap items-center gap-1">
            {children}
            {mine && !asking && (
              <>
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  title={tr(`متاح ${num(left)} دقيقة أخرى`, `For ${left} more minutes`)}
                  className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium text-muted hover:bg-chip hover:text-text"
                >
                  <PencilLine size={12} aria-hidden="true" />
                  {tr("عدّل", "Edit")}
                </button>
                <button type="button" onClick={() => setAsking(true)} title={tr(`متاح ${num(left)} دقيقة أخرى`, `For ${left} more minutes`)} className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium text-muted hover:bg-danger-soft hover:text-danger">
                  <Trash2 size={12} aria-hidden="true" />
                  {tr("احذف", "Delete")}
                </button>
              </>
            )}
            {mine && asking && (
              <span role="group" aria-label={tr("تأكيد الحذف", "Confirm deleting")} className={cn("inline-flex items-center gap-1 rounded-lg bg-danger-soft px-2 py-0.5 text-xs")}>
                <span className="font-medium text-danger">{tr("تحذفه؟", "Delete it?")}</span>
                <button type="button" onClick={remove} disabled={busy} className="rounded px-1.5 font-semibold text-danger hover:underline">
                  {tr("نعم، احذف", "Yes, delete")}
                </button>
                <button type="button" onClick={() => setAsking(false)} className="rounded px-1.5 text-muted hover:underline">
                  {tr("لا", "No")}
                </button>
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
