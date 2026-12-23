import { Paperclip, Send, X } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { ACCEPT, attachmentsApi, fileProblem, isImage, voiceProblem } from "@/features/attachments";
import type { User } from "@/shared/api/types";
import { isTyping, pastedFiles, pasteIsFiles } from "@/shared/lib/clipboard";
import { useFmt } from "@/shared/lib/i18n";
import { cn, matches } from "@/shared/lib/utils";
import { Avatar, emptyBoxProps, errorText, IconButton, SpecialBadge } from "@/shared/ui";
import { chatApi } from "../api";
import { CHAT_LIMITS as L, emojiChoices, emojiQuery, longTextFile, mentionQuery } from "../rules";
import type { ServerEmoji } from "../types";
import { CustomEmoji, useServerEmoji } from "./custom-emoji";
import type { ChatKey, GifItem, Message } from "../types";
import type { Outbox } from "./thread";
import { messageSummary, spokenDuration } from "../voice";
import { featureOn, useSiteLive } from "@/shared/lib/site";
import { useVoiceRecorder } from "./use-voice-recorder";
import { micProblemText, MicButton, PreviewBar, RecordingBar } from "./voice-recorder";
import { EmojiPicker } from "./emoji-picker";
import { GifPicker } from "./gif-picker";

/**
 * Writing a message. Enter sends (Shift+Enter makes a new line). Typing "@" shows the chat's members: picking one writes
 * their name and makes them a mention (they get a notification). Files are sent with the message. While the box is
 * empty, the microphone records a voice message (hold to talk, or click to start and stop), heard before sending.
 * Ctrl+V pastes pictures and files (a screenshot, a picture copied from a page or the chat, files copied in the file
 * explorer) as files of the message, even when the cursor isn't in the box; they can be dropped on it too. The smile
 * button adds emoji, and the GIF button searches GIFs (or picks a GIF file from the computer).
 */
/** What each person was writing in each chat and hasn't sent, for a window that may be closed meanwhile (`keepDraft`). */
const drafts = new Map<string, { text: string; mentioned: User[] }>();

/** Temporary ids for messages shown before the server has them (negative, so never a real one). */
let nextTemp = 0;

export function Composer({
  chatKey,
  members,
  me,
  outbox,
  replyTo,
  replyName,
  onCancelReply,
  placeholder,
  keepDraft = false,
}: {
  chatKey: ChatKey;
  members: User[];
  me: User;
  /** Where a message shows at once, before the server answers. */
  outbox?: Outbox;
  replyTo?: Message;
  replyName?: string;
  onCancelReply: () => void;
  placeholder?: string;
  /** Text not sent yet is here again when the chat is opened again (until the page is reloaded). */
  keepDraft?: boolean;
}) {
  const { tr, lang } = useFmt();
  const draftKey = `${me.id}/${chatKey}`;
  const [text, setText] = useState(() => (keepDraft && drafts.get(draftKey)?.text) || "");
  const [mentioned, setMentioned] = useState<User[]>(() => (keepDraft && drafts.get(draftKey)?.mentioned) || []);
  useEffect(() => {
    if (!keepDraft) return;
    if (text.trim()) drafts.set(draftKey, { text, mentioned });
    else drafts.delete(draftKey);
  }, [keepDraft, draftKey, text, mentioned]);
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
    setMentioned((list) => (list.some((x) => x.id === u.id) ? list : [...list, u]));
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

  const send = async () => {
    const typed = text.trim();
    if ((!typed && attached.length === 0) || busy) return;
    // A text longer than L.asFile goes as a file, message.txt, like Discord: the message itself is then empty.
    const long = typed.length > L.asFile;
    const body = long ? "" : typed;
    const files = long ? [...attached, longTextFile(typed)] : attached;
    // A mention counts only if its name is still in the text (it may have been deleted while typing).
    const mentions = long ? [] : mentioned.filter((u) => body.includes(`@${u.name}`)).map((u) => u.id);

    // Text only: it shows in the chat at once, as sent, and the box is ready for the next one. The server's answer
    // takes its place quietly; if it fails, the message goes away and its text comes back here with the reason.
    if (files.length === 0 && outbox) {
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

    setBusy(true);
    setError(undefined);
    try {
      const message = await chatApi.send(chatKey, { body, reply_to: replyTo?.id, mentions });
      const sentFiles = [];
      for (const f of files) sentFiles.push(await attachmentsApi.upload({ type: "message", id: message.id }, f));
      // With its files: in the chat now, not at the next refresh.
      outbox?.done(null, { ...message, files: sentFiles });
      setText("");
      setMentioned([]);
      setFiles([]);
      onCancelReply();
    } catch (e) {
      setError(errorText(e, tr));
    } finally {
      setBusy(false);
      box.current?.focus({ preventScroll: true });
    }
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
    setBusy(true);
    setError(undefined);
    try {
      const message = await chatApi.send(chatKey, { body: "", reply_to: replyTo?.id });
      const file = await attachmentsApi.upload({ type: "message", id: message.id }, take.file, undefined, voice);
      outbox?.done(null, { ...message, files: [file] });
      rec.discard();
      onCancelReply();
    } catch (e) {
      setError(errorText(e, tr));
    } finally {
      setBusy(false);
    }
  };

  /** A GIF from the search: sent at once, as a message of its own (with the reply, if any), like other chat apps. */
  const sendGif = async (gif: GifItem) => {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try {
      const message = await chatApi.send(chatKey, { body: "", reply_to: replyTo?.id });
      const file = await chatApi.sendGif(message.id, gif.id);
      outbox?.done(null, { ...message, files: [file] });
      onCancelReply();
    } catch (e) {
      setError(errorText(e, tr));
    } finally {
      setBusy(false);
      box.current?.focus({ preventScroll: true });
    }
  };
  // The CEO may switch GIF search off (advanced settings).
  const gifsOn = featureOn(live, "gifs", me.role);

  // The CEO may switch voice messages off (advanced settings): then the box only sends text and files.
  const voiceOn = featureOn(live, "voice_messages", me.role);
  const showMic = voiceOn && ((!text.trim() && attached.length === 0) || voiceState === "recording" || voiceState === "asking");

  return (
    <div className={cn("relative flex flex-col gap-2 px-3 pt-1 pb-3 transition-colors", dropping && "bg-accent-soft")}>
      {dropping && (
        <p aria-hidden="true" className="pointer-events-none absolute inset-1 z-10 flex items-center justify-center rounded-xl border-2 border-dashed border-accent bg-pop/90 text-sm font-medium text-accent-ink">
          {tr("أفلت الملفات هنا لإرفاقها", "Drop the files here to attach them")}
        </p>
      )}
      {replyTo && (
        <div className="flex items-center gap-2 rounded-lg bg-chip px-3 py-1.5 text-xs">
          <span className="flex-1 truncate">
            {tr("ردّ على", "Replying to")} <b>{replyName}</b>: <bdi>{messageSummary(replyTo, tr)}</bdi>
          </span>
          <button type="button" onClick={onCancelReply} aria-label={tr("إلغاء الرد", "Cancel the reply")} className="rounded p-0.5 hover:bg-card">
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      )}
      {attached.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {attached.map((f, i) => (
            <FileChip key={`${f.name}-${f.size}-${i}`} file={f} onRemove={() => setFiles((l) => l.filter((_, j) => j !== i))} label={tr(`أزل ${f.name}`, `Remove ${f.name}`)} />
          ))}
        </ul>
      )}
      {text.trim().length > L.asFile && (
        <p className="text-xs text-muted">{tr(`النص أطول من ${L.asFile} حرف، فسيُرسل كملف message.txt.`, `The text is longer than ${L.asFile} characters, so it is sent as a file, message.txt.`)}</p>
      )}
      {(error || micError) && (
        <p role="alert" className="text-xs leading-relaxed text-danger">
          {micError || error}
        </p>
      )}
      {/* Read out when recording starts and when the recording is ready to hear. */}
      <p role="status" className="sr-only">
        {voiceState === "recording" ? tr("بدأ التسجيل", "Recording started") : voiceState === "preview" && rec.take ? tr(`التسجيل جاهز، مدته ${spokenDuration(rec.take.duration_s, "ar")}`, `Recording ready, ${spokenDuration(rec.take.duration_s, "en")}`) : ""}
      </p>
      {/* One bar, like Discord's: the buttons, the text and the send button (or the microphone) inside it. */}
      {/*
        The writing box (TSK-1058, 15 December 2026: "more room to write"): the text takes the whole width on top and
        grows up to 16 lines; the buttons sit on a slim row under it, the send (or mic) button at the far end. Done with
        wrapping (the text is first and full width), so the voice bars still fill one row when recording.
      */}
      <div className="relative flex flex-wrap items-end gap-x-0.5 rounded-2xl border border-line bg-card-2 p-1.5 transition-colors focus-within:border-accent/60 focus-within:bg-card">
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
        {voiceState === "recording" ? (
          <RecordingBar rec={rec} holding={holding} drag={drag} />
        ) : voiceState === "preview" && rec.take ? (
          <PreviewBar rec={rec} busy={busy} onSend={sendVoice} />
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
            <IconButton label={tr("أرفق ملفاً", "Attach a file")} onClick={() => picker.current?.click()} className="size-10 bg-transparent">
              <Paperclip size={18} aria-hidden="true" />
            </IconButton>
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
              placeholder={placeholder ?? tr("اكتب رسالة… استخدم @ لذكر زميل", "Write a message… use @ to mention someone")}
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
                if (e.key === "Escape") {
                  if (emojiList.length || choices.length) e.preventDefault(); // the list only, not the window round it
                  setQuery(null);
                  setEmojiTyped(null);
                }
              }}
              className="order-first max-h-[min(24rem,45vh)] min-h-12 min-w-0 basis-full resize-none bg-transparent field-sizing-content px-2.5 pt-2.5 pb-1 text-[15px] leading-relaxed outline-none placeholder:text-faint"
            />
          </>
        )}
        {voiceState === "preview" ? null : showMic ? (
          <span className="ms-auto flex">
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
          </span>
        ) : (
          <IconButton key="send" label={tr("أرسل", "Send")} onClick={send} disabled={busy || (!text.trim() && !attached.length)} className="ms-auto size-10 shrink-0 rounded-full bg-accent text-on-accent shadow-sm hover:bg-accent-hover disabled:opacity-50">
            <Send size={17} aria-hidden="true" className="rtl:-scale-x-100" />
          </IconButton>
        )}
      </div>
    </div>
  );
}

/** A file waiting to be sent: a small preview for a picture (a GIF moves), the name for other files, and a remove button. */
function FileChip({ file, label, onRemove }: { file: File; label: string; onRemove: () => void }) {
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
      <button type="button" onClick={onRemove} aria-label={label} className="rounded-full p-0.5 hover:bg-card">
        <X size={12} aria-hidden="true" />
      </button>
    </li>
  );
}
