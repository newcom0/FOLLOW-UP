import { Check, Paperclip, PencilLine, Reply, Send, X } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { ACCEPT, type Attachment, attachmentsApi, fileProblem, isImage, voiceProblem } from "@/features/attachments";
import { ApiError } from "@/shared/api";
import type { User } from "@/shared/api/types";
import { isTyping, pastedFiles, pasteIsFiles } from "@/shared/lib/clipboard";
import { editMinutesLeft } from "@/shared/lib/edit-window";
import { useFmt } from "@/shared/lib/i18n";
import { cn, matches } from "@/shared/lib/utils";
import { Avatar, emptyBoxProps, errorText, IconButton, SpecialBadge } from "@/shared/ui";
import { chatApi } from "../api";
import { draftOf, keepDraft } from "../drafts";
import { nudgeBody, withoutMark } from "../nudge";
import { startWait } from "../nudge-wait";
import { CHAT_LIMITS as L, emojiChoices, emojiQuery, longTextFile, mentionQuery } from "../rules";
import type { ServerEmoji } from "../types";
import { CustomEmoji, useServerEmoji } from "./custom-emoji";
import type { ChatKey, GifItem, Message, MessageInput } from "../types";
import { unfinished, type Unfinished } from "../unfinished";
import type { Outbox } from "./thread";
import { messageSummary, spokenDuration } from "../voice";
import { featureOn, useSiteLive } from "@/shared/lib/site";
import { useVoiceRecorder } from "./use-voice-recorder";
import { micProblemText, MicButton, PreviewBar, RecordingBar } from "./voice-recorder";
import { EmojiPicker } from "./emoji-picker";
import { GifPicker } from "./gif-picker";
import { NudgeButton } from "./nudge-button";

/**
 * Writing a message. Enter sends (Shift+Enter makes a new line). Typing "@" shows the chat's members: picking one writes
 * their name and makes them a mention (they get a notification). Files are sent with the message. While the box is
 * empty, the microphone records a voice message (hold to talk, or click to start and stop), heard before sending.
 * Ctrl+V pastes pictures and files (a screenshot, a picture copied from a page or the chat, files copied in the file
 * explorer) as files of the message, even when the cursor isn't in the box; they can be dropped on it too. The smile
 * button adds emoji, and the GIF button searches GIFs (or picks a GIF file from the computer).
 *
 * Like Telegram: what isn't sent yet is kept when the chat is left (drafts.ts); a sent message is changed here, in the
 * same box; with nothing written, the Up arrow changes the last one, and Ctrl + Up or Down chooses which to answer.
 */

/** Temporary ids for messages shown before the server has them (negative, so never a real one). */
let nextTemp = 0;
/** Taller than one line of the box (CSS pixels). */
const ONE_LINE = 50;

export function Composer({
  chatKey,
  members,
  me,
  outbox,
  replyTo,
  replyName,
  onCancelReply,
  editing,
  onEdit,
  onCancelEdit,
  onEditLast,
  onStepReply,
  placeholder,
}: {
  chatKey: ChatKey;
  members: User[];
  me: User;
  /** Where a message shows at once, before the server answers. */
  outbox?: Outbox;
  replyTo?: Message;
  replyName?: string;
  onCancelReply: () => void;
  /** My message being changed: its text is in the box, and the button saves it. */
  editing?: Message;
  onEdit?: (body: string) => Promise<void>;
  onCancelEdit?: () => void;
  onEditLast?: () => void;
  /** Answer the message above the one being answered, or below it. */
  onStepReply?: (by: -1 | 1) => void;
  placeholder?: string;
}) {
  const { tr, lang } = useFmt();
  const [text, setText] = useState(() => draftOf(me.id, chatKey)?.text ?? "");
  // Who was picked from the "@" list, by id.
  const [mentioned, setMentioned] = useState<number[]>(() => draftOf(me.id, chatKey)?.mentions ?? []);
  // While a message is being changed, what was being written waits here.
  const [aside, setAside] = useState<{ text: string; mentioned: number[] } | null>(null);
  const [editId, setEditId] = useState<number>();
  if (editing?.id !== editId) {
    setEditId(editing?.id);
    if (editing) {
      if (!aside) setAside({ text, mentioned });
      setText(editing.body);
    } else {
      setText(aside?.text ?? "");
      setMentioned(aside?.mentioned ?? []);
      setAside(null);
    }
  }
  // The words of a message that is in the chat already, while its files still wait here: not a draft any more.
  const [sentWords, setSentWords] = useState("");
  const typing = editing ? (aside?.text ?? "") : text;
  const waiting = typing.trim() === sentWords ? "" : typing;
  const waitingFor = editing ? aside?.mentioned : mentioned;
  useEffect(() => {
    keepDraft(me.id, chatKey, waiting.trim() ? { text: waiting, mentions: waitingFor ?? [] } : null);
  }, [me.id, chatKey, waiting, waitingFor]);
  const [attached, setFiles] = useState<File[]>([]);
  const [query, setQuery] = useState<string | null>(null);
  // In a server's channel, ":" and a few letters suggest the server's own emoji, like Discord.
  const shelf = useServerEmoji();
  const [emojiTyped, setEmojiTyped] = useState<string | null>(null);
  const emojiList = emojiChoices(shelf?.list ?? [], emojiTyped);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const box = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const gifPicker = useRef<HTMLInputElement>(null);
  const caret = useRef<number | null>(null);
  const labelId = useId();
  const nameOf = (u: User) => (lang === "en" && u.name_en ? u.name_en : u.name);
  // The words stand between the buttons, like Telegram's box; once they need a second line they take the whole width,
  // over the buttons (15 December 2026: "more room to write"), until the box is empty again.
  const [tall, setTall] = useState(false);
  if (tall && !text) setTall(false);
  useLayoutEffect(() => {
    const el = box.current;
    if (el && text && !tall && el.scrollHeight > ONE_LINE) setTall(true);
  }, [text, tall]);
  // Answering or changing a message: the cursor goes to the box, after what is in it.
  const replyId = replyTo?.id;
  useEffect(() => {
    const el = box.current;
    if (!el || (replyId === undefined && editId === undefined)) return;
    el.focus({ preventScroll: true });
    el.selectionStart = el.selectionEnd = el.value.length;
  }, [replyId, editId]);
  /** Files chosen, pasted or dropped: the allowed ones join the message; the first one that isn't says why. */
  const addFiles = (chosen: File[]) => {
    if (!chosen.length) return;
    const bad = chosen.find((f) => fileProblem(f));
    setError(bad ? tr(`«${bad.name}»: نوع أو حجم غير مسموح.`, `"${bad.name}": type or size not allowed.`) : undefined);
    setFiles((l) => [...l, ...chosen.filter((f) => !fileProblem(f))]);
  };

  /** Puts text where the cursor is (an emoji, or text pasted while the cursor was elsewhere) and keeps typing after it. */
  const insertText = (add: string) => {
    const el = box.current;
    const start = el ? el.selectionStart : text.length;
    const end = el ? el.selectionEnd : text.length;
    const next = (text.slice(0, start) + add + text.slice(end)).slice(0, L.body);
    setText(next);
    caret.current = Math.min(start + add.length, next.length);
  };

  const rec = useVoiceRecorder();
  const live = useSiteLive();
  const [holding, setHolding] = useState(false);
  const [drag, setDrag] = useState(0);
  const voiceState = rec.state;
  // Back to the text box after a voice message was sent or thrown away.
  const wasVoice = useRef(false);
  useEffect(() => {
    if (voiceState === "recording" || voiceState === "preview") wasVoice.current = true;
    else if (voiceState === "idle" && wasVoice.current) {
      wasVoice.current = false;
      box.current?.focus({ preventScroll: true });
    }
  }, [voiceState]);
  // Ctrl+V anywhere in the chat (not only in the box): pictures and files join the message, text goes into the box.
  // Not while another box has the cursor (its own paste), a window is open over the page, or a voice message is on.
  const pasteAnywhere = useRef<(e: ClipboardEvent) => void>(() => {});
  useEffect(() => {
    pasteAnywhere.current = (e: ClipboardEvent) => {
      if (e.defaultPrevented || isTyping(e.target) || document.querySelector("dialog[open]") || voiceState !== "idle") return;
      const pasted = pastedFiles(e.clipboardData);
      const plain = e.clipboardData?.getData("text/plain") ?? "";
      if (!pasted.length && !plain) return;
      e.preventDefault();
      if (pasteIsFiles(plain, [...(e.clipboardData?.files ?? [])])) addFiles(pasted);
      else if (plain.trim().length > L.asFile) addFiles([longTextFile(plain)]);
      else insertText(plain);
      box.current?.focus({ preventScroll: true });
    };
  });
  useEffect(() => {
    const on = (e: ClipboardEvent) => pasteAnywhere.current(e);
    document.addEventListener("paste", on);
    return () => document.removeEventListener("paste", on);
  }, []);

  // Files dropped anywhere on the page while a chat is open join the message: dragged from the computer, or sent by
  // Windows' emoji and GIF panel (Win + .), which drops the GIF where the mouse is. Without this, the browser opens
  // the file in a new tab instead.
  const [dropping, setDropping] = useState(false);
  const dropAnywhere = useRef<(e: DragEvent) => void>(() => {});
  useEffect(() => {
    dropAnywhere.current = (e: DragEvent) => {
      const files = !!e.dataTransfer && [...e.dataTransfer.types].includes("Files");
      if (!files || document.querySelector("dialog[open]")) return;
      // The browser never opens the file; it is attached only when the box is ready (not while recording).
      e.preventDefault();
      const ready = voiceState === "idle";
      if (e.type === "dragover") {
        e.dataTransfer!.dropEffect = ready ? "copy" : "none";
        setDropping(ready);
      } else {
        setDropping(false);
        if (ready) addFiles(pastedFiles(e.dataTransfer));
      }
    };
  });
  useEffect(() => {
    const on = (e: DragEvent) => dropAnywhere.current(e);
    // Leaving the window hides the hint.
    const leave = (e: DragEvent) => {
      if (!e.relatedTarget) setDropping(false);
    };
    document.addEventListener("dragover", on);
    document.addEventListener("drop", on);
    document.addEventListener("dragleave", leave);
    return () => {
      document.removeEventListener("dragover", on);
      document.removeEventListener("drop", on);
      document.removeEventListener("dragleave", leave);
    };
  }, []);

  // A microphone problem shows where the other errors show, with how to fix it.
  const micError = rec.problem && micProblemText(rec.problem, tr);

  // The people who match what is typed after "@" (not me: nobody mentions themselves).
  const choices = query === null ? [] : members.filter((u) => !u.deleted_at && u.id !== me.id && matches(query, u.name, u.name_en)).slice(0, 6);

  const pick = (u: User) => {
    const cursor = box.current!.selectionStart;
    const at = text.slice(0, cursor).lastIndexOf("@");
    // Replace "@سا" with "@سارة علي " and keep typing after it.
    const next = `${text.slice(0, at)}@${u.name} ${text.slice(cursor)}`;
    setText(next);
    setMentioned((list) => (list.includes(u.id) ? list : [...list, u.id]));
    setQuery(null);
    caret.current = at + u.name.length + 2;
  };

  const pickEmoji = (e: ServerEmoji) => {
    const cursor = box.current!.selectionStart;
    const at = text.slice(0, cursor).lastIndexOf(":");
    // Replace ":lg" with ":lgtm: " and keep typing after it.
    const next = `${text.slice(0, at)}:${e.name}: ${text.slice(cursor)}`.slice(0, L.body);
    setText(next);
    setEmojiTyped(null);
    caret.current = Math.min(at + e.name.length + 3, next.length);
  };

  // After a name is picked, put the cursor right after it as soon as the new text is drawn (before the next key press).
  useLayoutEffect(() => {
    const el = box.current;
    if (caret.current === null || !el) return;
    el.focus({ preventScroll: true });
    el.selectionStart = el.selectionEnd = caret.current;
    caret.current = null;
  }, [text]);

  // Messages go to the server one after the other, in the order they were written.
  const queue = useRef<Promise<void>>(Promise.resolve());

  // A message that waits for its files, its recording or its GIF, after one of them didn't get through (unfinished.ts).
  const [parts] = useState(() => ({ files: unfinished(chatApi), voice: unfinished(chatApi), gif: unfinished(chatApi) }));
  const [gifLeft, setGifLeft] = useState<GifItem | null>(null);
  const going = useRef<Unfinished | null>(null);
  const here = useRef(false);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
      // The chat is left, and what was missing with it: a message with nothing in it goes too. One still on its way goes on.
      for (const one of Object.values(parts)) if (one !== going.current) void one.giveUp();
    };
  }, [parts]);

  /**
   * Sends a message whose files follow it. When one of them doesn't get through, sending again goes on where it stopped,
   * on the same message. `arrived`: that one is there. True when everything is.
   */
  const deliver = async (one: Unfinished, input: MessageInput, files: ((messageId: number) => Promise<Attachment>)[], arrived?: (at: number) => void) => {
    setBusy(true);
    setError(undefined);
    going.current = one;
    // Deleted in the chat meanwhile: nothing to go on with.
    if (one.now && outbox?.isGone(one.now.id)) one.end();
    try {
      outbox?.file(await one.begin(chatKey, input), "sending");
      setSentWords(input.body);
      for (const [at, put] of files.entries()) {
        await one.add(put);
        arrived?.(at);
      }
      // With its files: in the chat now, not at the next refresh.
      const whole = one.end();
      if (whole) {
        outbox?.file(whole.id, null);
        outbox?.done(null, whole);
      }
      setSentWords("");
      return true;
    } catch (e) {
      // The message isn't there any more: the next try writes a new one.
      if (e instanceof ApiError && e.status === 404) one.end();
      const left = one.now;
      if (!here.current) void one.giveUp();
      else if (left) {
        outbox?.file(left.id, "lost");
        setError(`${errorText(e, tr)} ${tr("ما لم يصل باقٍ هنا: أرسله مرة أخرى أو أزله.", "What didn't arrive is still here: send it again, or remove it.")}`);
      } else setError(errorText(e, tr));
      return false;
    } finally {
      going.current = null;
      setBusy(false);
    }
  };
  /** What is missing isn't wanted any more. Gives back the message, when something of it is in the chat. */
  const letGo = async (one: Unfinished) => {
    const id = one.now?.id;
    if (id === undefined) return null;
    setError(undefined);
    setSentWords("");
    if (outbox?.isGone(id)) one.end();
    const left = await one.giveUp();
    outbox?.file(id, null);
    if (left) outbox?.done(null, left);
    return left;
  };
  /** A file is taken out of the box. With the last one that was missing, its message is as finished as it will be. */
  const takeOut = async (at: number) => {
    const rest = attached.filter((_, i) => i !== at);
    setFiles(rest);
    if (rest.length) return;
    const left = await letGo(parts.files);
    if (!left) return;
    // Its words are in the chat already.
    setText((now) => (now.trim() === left.body ? "" : now));
    onCancelReply();
  };

  /** The changed text goes to the server; an empty one asks for words. */
  const saveEdit = async () => {
    if (busy) return;
    if (!text.trim()) return setError(tr("اكتب نص الرسالة.", "Write the message."));
    if (text.trim() === editing?.body) return onCancelEdit?.();
    setBusy(true);
    setError(undefined);
    try {
      await onEdit?.(text);
    } catch (e) {
      setError(errorText(e, tr));
    } finally {
      setBusy(false);
      box.current?.focus({ preventScroll: true });
    }
  };

  const send = async () => {
    if (editing) return saveEdit();
    // Pasted from a nudge: only its emoji. A nudge is sent by its own button, which waits between two.
    const typed = withoutMark(text).trim();
    if ((!typed && attached.length === 0) || busy) return;
    // A text longer than L.asFile goes as a file, message.txt, like Discord: the message itself is then empty.
    const long = typed.length > L.asFile;
    const body = long ? "" : typed;
    const files = long ? [...attached, longTextFile(typed)] : attached;
    // A mention counts only if its name is still in the text (it may have been deleted while typing).
    const mentions = long ? [] : members.filter((u) => mentioned.includes(u.id) && body.includes(`@${u.name}`)).map((u) => u.id);

    // Text only: it shows in the chat at once, as sent, and the box is ready for the next one. The server's answer
    // takes its place quietly; if it fails, the message goes away and its text comes back here with the reason.
    if (files.length === 0 && outbox && !parts.files.now) {
      const temp = --nextTemp;
      const reply = replyTo;
      const used = mentioned;
      outbox.add({ id: temp, chat: chatKey, author_id: me.id, body, reply_to: reply?.id, mentions, created_at: new Date().toISOString(), files: [] });
      setText("");
      setMentioned([]);
      setError(undefined);
      onCancelReply();
      box.current?.focus({ preventScroll: true });
      queue.current = queue.current.then(async () => {
        try {
          outbox.done(temp, await chatApi.send(chatKey, { body, reply_to: reply?.id, mentions }));
        } catch (e) {
          outbox.drop(temp, reply);
          setText((now) => (now.trim() ? now : body));
          setMentioned((now) => (now.length ? now : used));
          setError(errorText(e, tr));
        }
      });
      return;
    }

    const puts = files.map((f) => (id: number) => attachmentsApi.upload({ type: "message", id }, f));
    // Each file leaves the box when it is there, so the box holds what is still missing.
    if (await deliver(parts.files, { body, reply_to: replyTo?.id, mentions }, puts, (at) => setFiles((l) => l.filter((f) => f !== files[at])))) {
      setText("");
      setMentioned([]);
      onCancelReply();
    }
    box.current?.focus({ preventScroll: true });
  };

  // A private chat: the other person can be nudged (nudge.ts). It shows in the chat at once, like a text.
  const other = chatKey.startsWith("d-") ? members.find((u) => u.id !== me.id && u.active) : undefined;
  const nudge = (emoji: string) => {
    if (!other || !outbox) return;
    const temp = --nextTemp;
    const body = nudgeBody(emoji);
    const takeBack = startWait(other.id);
    outbox.add({ id: temp, chat: chatKey, author_id: me.id, body, mentions: [], created_at: new Date().toISOString(), files: [] });
    setError(undefined);
    box.current?.focus({ preventScroll: true });
    queue.current = queue.current.then(async () => {
      try {
        outbox.done(temp, await chatApi.send(chatKey, { body }));
      } catch (e) {
        outbox.drop(temp);
        takeBack();
        setError(errorText(e, tr));
      }
    });
  };

  /** A voice message: an empty message (with the reply, if any), then its recording as the message's file. */
  const sendVoice = async () => {
    const take = rec.take;
    if (!take || busy) return;
    const voice = { duration_s: take.duration_s, peaks: take.peaks };
    if (voiceProblem(take.file, voice)) {
      setError(tr("لا يمكن إرسال هذا التسجيل: نوعه أو حجمه أو مدته غير مسموح.", "This recording can't be sent: its type, size or length isn't allowed."));
      return;
    }
    if (await deliver(parts.voice, { body: "", reply_to: replyTo?.id }, [(id) => attachmentsApi.upload({ type: "message", id }, take.file, undefined, voice)])) {
      rec.discard();
      onCancelReply();
    }
  };
  /** The recording is thrown away, and its empty message with it. */
  const discardVoice = () => {
    rec.discard();
    void letGo(parts.voice);
  };

  /** A GIF from the search: sent at once, as a message of its own (with the reply, if any), like other chat apps. */
  const sendGif = async (gif: GifItem) => {
    if (busy) return;
    const sent = await deliver(parts.gif, { body: "", reply_to: replyTo?.id }, [(id) => chatApi.sendGif(id, gif.id)]);
    setGifLeft(sent || !parts.gif.now ? null : gif);
    if (sent) onCancelReply();
    box.current?.focus({ preventScroll: true });
  };
  // The CEO may switch GIF search off (advanced settings).
  const gifsOn = featureOn(live, "gifs", me.role);

  // The CEO may switch voice messages off (advanced settings): then the box only sends text and files.
  const voiceOn = featureOn(live, "voice_messages", me.role);
  const showMic = voiceOn && !editing && ((!text.trim() && attached.length === 0) || voiceState === "recording" || voiceState === "asking");

  const talking = voiceState === "recording" || (voiceState === "preview" && !!rec.take);
  // Over the box: the message being changed, or the one being answered.
  const above = editing
    ? { icon: <PencilLine size={19} aria-hidden="true" />, title: tr("تعديل الرسالة", "Edit message"), m: editing, close: tr("إلغاء التعديل", "Cancel the change"), run: onCancelEdit }
    : replyTo
      ? { icon: <Reply size={19} aria-hidden="true" className="rtl:-scale-x-100" />, title: tr(`ردّ على ${replyName}`, `Reply to ${replyName}`), m: replyTo, close: tr("إلغاء الرد", "Cancel the reply"), run: onCancelReply }
      : null;

  return (
    <div className={cn("relative flex flex-col gap-2 border-t border-line bg-card px-2.5 py-2 transition-colors", dropping && "bg-accent-soft")}>
      {dropping && (
        <p aria-hidden="true" className="pointer-events-none absolute inset-1 z-10 flex items-center justify-center rounded-xl border-2 border-dashed border-accent bg-pop/90 text-sm font-medium text-accent-ink">
          {tr("أفلت الملفات هنا لإرفاقها", "Drop the files here to attach them")}
        </p>
      )}
      {above && (
        <div role="note" aria-label={above.title} className="flex items-center gap-3 ps-2.5 text-[13px]">
          <span className="shrink-0 text-muted">{above.icon}</span>
          <span className="flex min-w-0 flex-1 flex-col border-s-[3px] border-accent ps-2.5 leading-5">
            <b className="flex items-baseline gap-2 font-semibold">
              <span className="truncate">{above.title}</span>
              {editing && (
                <span className="shrink-0 text-xs font-normal text-muted">{tr(`يمكنك تعديلها ${editMinutesLeft(editing.created_at)} دقيقة أخرى`, `${editMinutesLeft(editing.created_at)} more minutes to change it`)}</span>
              )}
            </b>
            <bdi className="max-w-full self-start truncate text-muted">{messageSummary(above.m, tr)}</bdi>
          </span>
          <IconButton label={above.close} onClick={above.run} className="shrink-0 bg-transparent">
            <X size={18} aria-hidden="true" />
          </IconButton>
        </div>
      )}
      {(attached.length > 0 || gifLeft) && !editing && (
        <ul className="flex flex-wrap gap-1.5">
          {attached.map((f, i) => (
            <FileChip key={`${f.name}-${f.size}-${i}`} file={f} busy={busy} onRemove={() => void takeOut(i)} label={tr(`أزل ${f.name}`, `Remove ${f.name}`)} />
          ))}
          {gifLeft && (
            <li className="flex items-center gap-1.5 rounded-full bg-chip py-1 ps-1 pe-1 text-xs">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={gifLeft.preview_url} alt="" className="size-8 rounded-full object-cover" />
              <button type="button" onClick={() => void sendGif(gifLeft)} disabled={busy} className="font-medium underline disabled:opacity-50">
                {tr("أرسل الصورة مرة أخرى", "Send the GIF again")}
              </button>
              <button
                type="button"
                onClick={() => {
                  setGifLeft(null);
                  void letGo(parts.gif);
                }}
                disabled={busy}
                aria-label={tr("أزل الصورة المتحركة", "Remove the GIF")}
                className="rounded-full p-0.5 hover:bg-card disabled:opacity-50"
              >
                <X size={12} aria-hidden="true" />
              </button>
            </li>
          )}
        </ul>
      )}
      {text.trim().length > L.asFile && !editing && (
        <p className="text-xs text-muted">{tr(`النص أطول من ${L.asFile} حرف، فسيُرسل كملف message.txt.`, `The text is longer than ${L.asFile} characters, so it is sent as a file, message.txt.`)}</p>
      )}
      {(error || micError) && (
        <p role="alert" className="px-1 text-xs leading-relaxed text-danger">
          {micError || error}
        </p>
      )}
      {/* Read out when recording starts and when the recording is ready to hear. */}
      <p role="status" className="sr-only">
        {voiceState === "recording" ? tr("بدأ التسجيل", "Recording started") : voiceState === "preview" && rec.take ? tr(`التسجيل جاهز، مدته ${spokenDuration(rec.take.duration_s, "ar")}`, `Recording ready, ${spokenDuration(rec.take.duration_s, "en")}`) : ""}
      </p>
      {/* One row, like Telegram's: attach, the words, emoji and GIFs in the box, and a round button to send (or the
          microphone) beside it. The lists and panels open over this row. */}
      <div className="relative flex items-end gap-2">
        {emojiList.length > 0 && (
          <ul role="listbox" aria-label={tr(`رموز الخادم المطابقة لـ :${emojiTyped}`, `Server emoji matching :${emojiTyped}`)} className="absolute start-0 bottom-full z-10 mb-1 w-64 rounded-xl border border-line bg-pop p-1 shadow-lg">
            <li aria-hidden="true" className="px-2 pt-1 pb-1.5 text-[11px] font-semibold text-muted">
              {tr("رموز تطابق", "Emoji matching")} <span dir="auto" className="text-text">:{emojiTyped}</span>
            </li>
            {emojiList.map((e, i) => (
              <li key={e.id} role="option" aria-selected={i === 0}>
                <button type="button" onClick={() => pickEmoji(e)} className={cn("flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-start text-sm hover:bg-chip", i === 0 && "bg-chip/60")}>
                  <CustomEmoji emoji={e} className="size-6 align-baseline" />
                  <span dir="auto">:{e.name}:</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {choices.length > 0 && (
          <ul role="listbox" aria-label={tr("اختر من تذكره", "Choose who to mention")} className="absolute start-0 bottom-full z-10 mb-1 w-64 rounded-xl border border-line bg-pop p-1 shadow-lg">
            {choices.map((u, i) => (
              <li key={u.id} role="option" aria-selected={i === 0}>
                <button type="button" onClick={() => pick(u)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-start text-sm hover:bg-chip">
                  <Avatar user={u} size="sm" />
                  <span className="flex min-w-0 flex-col">
                    <span className="flex items-center gap-1">
                      <span className="truncate">{nameOf(u)}</span>
                      <SpecialBadge person={u} />
                    </span>
                    {u.title && (
                      <span dir="auto" className="truncate text-[11px] text-muted">
                        {u.title}
                      </span>
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className={cn("flex min-w-0 flex-1 items-end", !talking && "rounded-[1.4rem] bg-chip px-1 transition-shadow focus-within:ring-2 focus-within:ring-accent/45", !talking && tall && "flex-wrap justify-between")}>
        {voiceState === "recording" ? (
          <RecordingBar rec={rec} holding={holding} drag={drag} />
        ) : voiceState === "preview" && rec.take ? (
          <PreviewBar rec={{ ...rec, discard: discardVoice }} busy={busy} onSend={sendVoice} />
        ) : (
          <>
            <input
              ref={picker}
              type="file"
              multiple
              accept={ACCEPT}
              className="hidden"
              onChange={(e) => {
                addFiles([...(e.target.files ?? [])]);
                e.target.value = "";
              }}
            />
            <input
              ref={gifPicker}
              type="file"
              multiple
              accept=".gif,image/gif"
              className="hidden"
              onChange={(e) => {
                addFiles([...(e.target.files ?? [])]);
                e.target.value = "";
              }}
            />
            <IconButton label={tr("أرفق ملفاً", "Attach a file")} onClick={() => picker.current?.click()} className={cn("size-11 shrink-0 bg-transparent", editing && "hidden")}>
              <Paperclip size={20} aria-hidden="true" />
            </IconButton>
            <label id={labelId} htmlFor={`${labelId}-text`} className="sr-only">
              {tr("اكتب رسالة", "Write a message")}
            </label>
            <textarea
              ref={box}
              id={`${labelId}-text`}
              {...emptyBoxProps(text, "auto")}
              rows={1}
              maxLength={L.body}
              value={text}
              placeholder={placeholder ?? tr("اكتب رسالة…", "Message…")}
              onChange={(e) => {
                setText(e.target.value);
                rec.clearProblem();
                setQuery(mentionQuery(e.target.value, e.target.selectionStart));
                setEmojiTyped(emojiQuery(e.target.value, e.target.selectionStart));
              }}
              onPaste={(e) => {
                // A picture or file on the clipboard joins the message as a file, also when its only text is its own
                // path or address (Windows' GIF panel, the file explorer). Text pastes as usual, so copying from Word,
                // which puts both text and a picture of it, pastes the text.
                const plain = e.clipboardData.getData("text/plain");
                if (pasteIsFiles(plain, [...e.clipboardData.files])) {
                  e.preventDefault();
                  addFiles(pastedFiles(e.clipboardData));
                } else if (plain.trim().length > L.asFile) {
                  // A long text pasted joins the message as message.txt, like Discord.
                  e.preventDefault();
                  addFiles([longTextFile(plain)]);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === "Tab" && emojiList.length) {
                  e.preventDefault();
                  pickEmoji(emojiList[0]);
                }
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  // With a list open (emoji or people), Enter picks its first one; otherwise it sends.
                  if (emojiList.length) pickEmoji(emojiList[0]);
                  else if (choices.length) pick(choices[0]);
                  else send();
                }
                if ((e.key === "ArrowUp" || e.key === "ArrowDown") && (e.ctrlKey || e.metaKey) && !editing) {
                  e.preventDefault();
                  onStepReply?.(e.key === "ArrowUp" ? -1 : 1);
                } else if (e.key === "ArrowUp" && !text && !editing) {
                  e.preventDefault();
                  onEditLast?.();
                }
                if (e.key === "Escape") {
                  // One thing at a time, and not the window round it: the list, then the change, then the reply.
                  const open = emojiList.length > 0 || choices.length > 0;
                  if (open || above) e.preventDefault();
                  if (!open) above?.run?.();
                  setQuery(null);
                  setEmojiTyped(null);
                }
              }}
              className={cn(
                "max-h-[min(24rem,45vh)] min-h-11 min-w-0 resize-none bg-transparent field-sizing-content px-2.5 py-2.5 max-sm:px-2 text-[15px] leading-6 outline-none placeholder:text-muted",
                tall ? "order-first basis-full pb-0.5" : "flex-1",
              )}
            />
            {/* Only while nothing is written: then the words have its room. */}
            {other && !editing && !text && attached.length === 0 && <NudgeButton person={other} onPick={nudge} />}
            <span className={cn("flex", editing && "[&>:not(:first-child)]:hidden")}>
            <EmojiPicker onPick={insertText} />
            {gifsOn ? (
              <GifPicker onPick={sendGif} onDevice={() => gifPicker.current?.click()} busy={busy} />
            ) : (
              // GIF search switched off by the CEO: the button still picks a GIF file from the computer.
              <IconButton label={tr("أضف صورة GIF متحركة", "Add an animated GIF")} onClick={() => gifPicker.current?.click()} className="hidden size-10 bg-transparent sm:flex">
                <span aria-hidden="true" className="rounded-[5px] border-[1.5px] border-current px-1 text-[10px] leading-[14px] font-bold tracking-wide">
                  GIF
                </span>
              </IconButton>
            )}
            </span>
          </>
        )}
        </div>
        {voiceState === "preview" ? null : showMic ? (
          <MicButton
            key="mic"
            rec={rec}
            holding={holding}
            onHolding={(on) => {
              setHolding(on);
              if (on) setError(undefined);
            }}
            onDrag={setDrag}
          />
        ) : (
          <IconButton key="send" label={editing ? tr("احفظ", "Save") : tr("أرسل", "Send")} onClick={send} disabled={busy || (!text.trim() && (!!editing || !attached.length))} className="size-11 shrink-0 rounded-full bg-accent text-on-accent hover:bg-accent-hover disabled:opacity-50">
            {editing ? <Check size={20} strokeWidth={2.5} aria-hidden="true" /> : <Send size={18} aria-hidden="true" className="rtl:-scale-x-100" />}
          </IconButton>
        )}
      </div>
    </div>
  );
}

/** A file waiting to be sent: a small preview for a picture (a GIF moves), the name for other files, and a remove button. */
function FileChip({ file, label, busy, onRemove }: { file: File; label: string; busy: boolean; onRemove: () => void }) {
  const picture = isImage(file.type);
  // The preview is a short-lived link to the file on this computer, made when the picture shows and freed after.
  const show = (img: HTMLImageElement | null) => {
    if (!img) return;
    const url = URL.createObjectURL(file);
    img.src = url;
    return () => URL.revokeObjectURL(url);
  };
  return (
    <li className={cn("flex items-center gap-1.5 rounded-full bg-chip py-1 pe-1 text-xs", picture ? "ps-1" : "ps-3")}>
      {/* A local picture the person just chose (a blob: link): next/image can't optimise those. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {picture && <img ref={show} alt="" className="size-8 rounded-full object-cover" />}
      <span dir="auto" className="max-w-40 truncate">
        {file.name}
      </span>
      <button type="button" onClick={onRemove} disabled={busy} aria-label={label} className="rounded-full p-0.5 hover:bg-card disabled:opacity-50">
        <X size={12} aria-hidden="true" />
      </button>
    </li>
  );
}
