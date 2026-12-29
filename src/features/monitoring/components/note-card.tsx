import { Check, Eye, FileText, FolderKanban, HandHelping, Inbox, MessageSquareHeart, Send, TriangleAlert, User, Users, Reply } from "lucide-react";
import { useRef } from "react";
import type { StatusTone, User as Person } from "@/shared/api/types";
import { isCeo } from "@/shared/lib/access";
import { useFmt } from "@/shared/lib/i18n";
import { useSession } from "@/shared/lib/session";
import { useRoleName } from "@/shared/lib/site";
import { cn } from "@/shared/lib/utils";
import { NoteFiles } from "@/features/attachments";
import { Avatar, LinkedText, MaybeLink, Pill, PrintButton, WindowFoot } from "@/shared/ui";
import { answerGoesThroughMonitor, canDiscussRequest, ceoComments, replyWaits } from "../rules";
import type { MonitorNote, ReportFacts } from "../types";
import { RequestComments } from "./request-comments";
import { RequestSteps } from "./request-steps";
import { KIND } from "./note-dialog";

const KIND_ICON = { report: FileText, feedback: MessageSquareHeart, problem: TriangleAlert, request: HandHelping };
const ABOUT_ICON = { team: Users, person: User, project: FolderKanban, general: FileText };
const KIND_TONE: Record<MonitorNote["kind"], StatusTone> = { report: "testing", feedback: "done", problem: "blocked", request: "todo" };

/** Where a note stands: with the monitoring officer (requests), answered by her, or with the CEO. */
export function ceoStateOf(note: MonitorNote): { ar: string; en: string; tone: StatusTone } | null {
  if (note.triage === "pending") return { ar: "عند مسؤول المتابعة", en: "With the monitoring officer", tone: "todo" };
  if (note.triage === "answered") return { ar: "أجاب عنه مسؤول المتابعة", en: "Answered by the monitoring officer", tone: "done" };
  if (!note.sent_at) return null;
  if (note.ceo_state === "done") return { ar: "أنجزها المدير التنفيذي", en: "Done by the CEO", tone: "done" };
  if (note.ceo_state === "seen") return { ar: "اطّلع عليها", en: "Seen", tone: "review" };
  return { ar: "أُرسلت، لم تُفتح بعد", en: "Sent, not opened yet", tone: "progress" };
}

/**
 * When the note reached the CEO, and when the CEO opened it (or "not opened yet"), with the date and the time (Yasser,
 * 16 December 2026: "make the monitor see when the CEO received the request and when he sees it"). A server that
 * doesn't send `ceo_seen_at` yet: the "seen" pill shows alone.
 */
export function CeoTimes({ note }: { note: Pick<MonitorNote, "sent_at" | "ceo_state" | "ceo_seen_at"> }) {
  const { tr, dateTime } = useFmt();
  if (!note.sent_at) return null;
  const seen = note.ceo_state === "seen" || note.ceo_state === "done";
  return (
    <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-0.5 text-muted">
      <span className="inline-flex items-center gap-1">
        <Inbox size={12} aria-hidden="true" />
        {tr("وصلت إلى المدير التنفيذي", "Reached the CEO")}
        <time dateTime={note.sent_at} className="num text-text">
          {dateTime(note.sent_at)}
        </time>
      </span>
      {/* Not opened yet: the pill beside it already says so. */}
      {seen && note.ceo_seen_at && (
        <span className="inline-flex items-center gap-1">
          <Eye size={12} aria-hidden="true" />
          {tr("فُتحت", "Opened")}
          <time dateTime={note.ceo_seen_at} className="num text-text">
            {dateTime(note.ceo_seen_at)}
          </time>
        </span>
      )}
    </span>
  );
}

/** A report's counted numbers, small, on its card (the monitoring officer's list and the CEO's inbox). `rows`: one under the other, in a window. */
function ReportFigures({ facts: f, rows }: { facts: ReportFacts; rows?: boolean }) {
  const { tr, num, pct, day } = useFmt();
  const items: { k: string; v: string; bad?: boolean }[] = [
    { k: tr("الفترة", "Period"), v: `${day(f.period.from)} – ${day(f.period.to)}` },
    { k: tr("المنجزة", "Done"), v: `${num(f.done)}/${num(f.assigned)} (${pct(f.completion)})` },
    { k: tr("المتأخرة", "Late"), v: num(f.late), bad: f.late > 0 },
    { k: tr("المتوقفة", "Blocked"), v: num(f.blocked), bad: f.blocked > 0 },
    ...(f.planned !== null ? [{ k: tr("المتوقع حسب الخطة", "Planned"), v: pct(f.planned) }] : []),
    { k: tr("أخطاء مفتوحة", "Open bugs"), v: num(f.bugs_open) },
  ];
  return (
    <dl aria-label={tr("أرقام التقرير", "The report's numbers")} className={rows ? "flex flex-col divide-y divide-line text-sm" : "flex flex-wrap gap-2 text-xs"}>
      {items.map((i) => (
        <div key={i.k} className={cn("flex", rows ? "justify-between gap-4 py-1.5" : "gap-1.5 rounded-lg bg-card-2 px-2 py-1")}>
          <dt className="text-muted">{i.k}</dt>
          <dd className={cn("num font-medium", i.bad && "text-danger")}>{i.v}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * One note: its kind, what it is about, its text, where it stands with the CEO, and the CEO's answer. With `onToggle`,
 * the title is a button that opens and closes the text, and a click anywhere on the card does the same.
 */
export function NoteCard({
  note,
  author,
  writer,
  forwardedBy,
  actions,
  open = true,
  onToggle,
  inWindow,
  way,
  children,
}: {
  note: MonitorNote;
  author?: string;
  /** Who wrote a request: shown plainly on it, with the photo and the job, to the monitoring officer and the CEO. */
  writer?: Person;
  /** Who passed the request on to the CEO (the CEO sees it under the writer). */
  forwardedBy?: string;
  actions?: React.ReactNode;
  open?: boolean;
  onToggle?: () => void;
  /** In a window that has its title already (the Nodes design): no frame, and the title only on paper. */
  inWindow?: boolean;
  /** Where a request is, step by step with the times, instead of in one word (for who follows the requests). */
  way?: boolean;
  /** In a window: what is written back (the CEO's answer), before the comments on it. */
  children?: React.ReactNode;
}) {
  const { tr, lang, ago, dateTime } = useFmt();
  const roleOf = useRoleName();
  const Icon = KIND_ICON[note.kind];
  const AboutIcon = ABOUT_ICON[note.about.type];
  const about = note.about.type === "general" ? tr("عام", "General") : lang === "en" && note.about.label_en ? note.about.label_en : note.about.label;
  const state = ceoStateOf(note);
  // Notes are read by their writer and the CEO; the CEO and M&E may open anyone's work and every project.
  const viewer = useSession()?.user;
  const opensAll = !!viewer && (isCeo(viewer) || viewer.role === "monitor");
  const aboutHref = !opensAll || !note.about.id ? undefined : note.about.type === "project" ? `/projects/${note.about.id}` : note.about.type === "person" ? `/performance/${note.about.id}` : note.about.type === "team" ? `/teams/${note.about.id}` : undefined;
  // Above the card's own button (which covers the card), so these links get the click.
  const inner = "relative z-10";
  // A request says plainly who sent it (Yasser, 16 December 2026: "show the monitor who sends it, and also after it
  // passed to the CEO let him know who wrote it"); not on the writer's own copy.
  const showWriter = note.kind === "request" && !!writer && viewer?.id !== note.author_id;
  const writerName = writer && (lang === "en" && writer.name_en ? writer.name_en : writer.name);
  const box = useRef<HTMLElement>(null);
  const mine = viewer?.id === note.author_id;
  // Who it went to, with who opened it: for its writer and the CEO.
  const showRecipients = !!note.shared_with?.length && (mine || (!!viewer && isCeo(viewer)));
  // When it reached the CEO and when it was opened: for the monitoring officer, the CEO and its writer.
  const showCeoTimes = !!note.sent_at && (mine || opensAll);
  // What someone wrote back: in a window, a plain line beside it.
  const quote = cn("text-sm", inWindow ? "border-s-2 ps-3" : "rounded-lg border-s-4 bg-card-2 px-3 py-2");
  // In a window the state is said only to who follows it: not to the CEO reading it, nor to who it was only sent to, nor
  // over the answer itself.
  const sayState = !inWindow || way || (mine && note.triage !== "answered") || (!mine && opensAll && !!viewer && !isCeo(viewer));
  const comments = open && viewer && canDiscussRequest(viewer, note) && <RequestComments note={note} />;
  return (
    <article ref={box} className={cn("relative flex flex-col", inWindow ? "gap-4" : "gap-3 rounded-xl border border-line bg-card p-4", onToggle && "hover:border-accent")}>
      <header className="flex flex-wrap items-center gap-2 text-xs text-muted">
        {inWindow ? (
          <span className="inline-flex items-center gap-1.5">
            <Icon size={14} aria-hidden="true" />
            {tr(KIND[note.kind].ar, KIND[note.kind].en)}
            {note.tone && ` · ${note.tone === "praise" ? tr("ثناء", "Praise") : tr("يحتاج إلى تحسين", "To improve")}`}
          </span>
        ) : (
          <>
            <span className={cn("flex size-8 items-center justify-center rounded-lg bg-accent-soft text-accent-ink")}>
              <Icon size={16} aria-hidden="true" />
            </span>
            <Pill tone={KIND_TONE[note.kind]}>{tr(KIND[note.kind].ar, KIND[note.kind].en)}</Pill>
            {note.tone && <Pill tone={note.tone === "praise" ? "done" : "review"}>{note.tone === "praise" ? tr("ثناء", "Praise") : tr("يحتاج إلى تحسين", "To improve")}</Pill>}
          </>
        )}
        {!(inWindow && note.about.type === "general") && (
          <span className="inline-flex items-center gap-1">
            <AboutIcon size={13} aria-hidden="true" />
            <MaybeLink href={aboutHref} className={inner}>
              <span dir="auto">{about}</span>
            </MaybeLink>
          </span>
        )}
        <span className="ms-auto">
          {author && !showWriter && `${author} · `}
          {ago(note.sent_at ?? note.created_at)}
          {/* Changed by its writer after sending (the CEO sees it too). */}
          {note.edited_at && <span title={dateTime(note.edited_at)}>{tr(" · عُدّل", " · edited")}</span>}
        </span>
        <PrintButton compact target={() => box.current} className={inner} />
      </header>
      {showWriter && writer && (
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
          <Avatar user={writer} size="sm" />
          <span className="text-muted">{tr("مقدّم الطلب:", "From:")}</span>
          <MaybeLink href={opensAll ? `/performance/${writer.id}` : undefined} className={cn(inner, "font-semibold")}>
            <span dir="auto">{writerName}</span>
          </MaybeLink>
          <span className="text-xs text-muted">{roleOf(writer)}</span>
          {forwardedBy && <span className="text-xs text-muted">{tr(`· حوّله إليك: ${forwardedBy}`, `· passed on by ${forwardedBy}`)}</span>}
        </p>
      )}
      {(note.subject || note.people?.length) && (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
          {note.subject && (
            <span>
              {tr("الموضوع", "Subject")}: <b dir="auto" className="font-medium text-text"><LinkedText text={note.subject} linkClassName={inner} /></b>
            </span>
          )}
          {!!note.people?.length && (
            <span>
              {tr("المعنيون", "Involved")}:{" "}
              <b className="font-medium text-text">
                {note.people.map((p, i) => (
                  <span key={p.id}>
                    {i > 0 && tr("، ", ", ")}
                    <MaybeLink href={opensAll ? `/performance/${p.id}` : undefined} className={inner}>
                      {lang === "en" && p.label_en ? p.label_en : p.label}
                    </MaybeLink>
                  </span>
                ))}
              </b>
            </span>
          )}
        </p>
      )}
      <h3 dir="auto" className={cn("text-base font-semibold", inWindow && "hidden print:block")}>
        {onToggle ? (
          // The button covers the whole card (click anywhere), and is what keyboards and screen readers use.
          <button type="button" aria-expanded={open} onClick={onToggle} className="text-start after:absolute after:inset-0 after:rounded-xl">
            {note.title}
          </button>
        ) : (
          note.title
        )}
      </h3>
      {note.facts && <ReportFigures facts={note.facts} rows={inWindow} />}
      {open && (
        <p dir="auto" className={cn("whitespace-pre-line", inWindow ? "text-[15px] leading-relaxed" : "text-sm leading-relaxed text-muted")}>
          <LinkedText text={note.body} linkClassName={inner} />
        </p>
      )}
      {/* Above the card's whole-card button, or a tap on a file closes the card instead of opening it (TSK-1146). */}
      {open && (
        <div className={inner}>
          <NoteFiles noteId={note.id} />
        </div>
      )}
      {/* The monitoring officer's note to the CEO when she forwarded a request (not for the person who asked). */}
      {note.forward_note && !mine && (
        <div className={cn(quote, "border-line-strong")}>
          <b className="text-xs font-medium text-muted">{tr("ملاحظة مسؤول المتابعة للمدير التنفيذي", "The monitoring officer's note to the CEO")}</b>
          <p dir="auto" className="mt-1 whitespace-pre-line">
            <LinkedText text={note.forward_note} linkClassName={inner} />
          </p>
        </div>
      )}
      {note.monitor_reply && (
        <div className={cn(quote, "border-accent")}>
          <b className="text-xs font-medium text-accent-ink">{tr("رد مسؤول المتابعة", "The monitoring officer's answer")}</b>
          <p dir="auto" className="mt-1 whitespace-pre-line">
            <LinkedText text={note.monitor_reply} linkClassName={inner} />
          </p>
        </div>
      )}
      {showRecipients && (
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
          <span>{tr("أُرسلت أيضاً إلى", "Also sent to")}:</span>
          {note.shared_with!.map((s) => (
            <span key={s.id} className="inline-flex items-center gap-1 rounded-md border border-line px-1.5 py-0.5">
              <span dir="auto" className="text-text">
                {lang === "en" && s.label_en ? s.label_en : s.label}
              </span>
              {s.seen_at ? (
                <span title={tr("فتحها", "Opened it")} className="inline-flex items-center text-success">
                  <Check size={12} aria-hidden="true" />
                  <span className="sr-only">{tr("فتحها", "opened it")}</span>
                </span>
              ) : (
                <span className="text-faint">{tr("لم تُفتح", "not opened")}</span>
              )}
            </span>
          ))}
        </p>
      )}
      {note.ceo_reply && (
        <div className={cn(quote, "border-accent")}>
          <b className="text-xs font-medium text-accent-ink">{tr("رد المدير التنفيذي", "The CEO's answer")}</b>
          <p dir="auto" className="mt-1 whitespace-pre-line">
            <LinkedText text={note.ceo_reply} linkClassName={inner} />
          </p>
        </div>
      )}
      {/* A request she sent on: the CEO's answer comes back to her, and she sends it to the person who asked (19 December
          2026). She and the CEO see whether it went; the person who asked sees her word with it. An answer only in the
          comments goes the same way (23 December 2026). */}
      {(note.ceo_reply || note.returned_at || ceoComments(note).length > 0) && answerGoesThroughMonitor(note) && opensAll && (
        <p className="flex items-center gap-1.5 text-xs text-muted">
          <Reply size={13} aria-hidden="true" className="rtl:-scale-x-100" />
          {!note.returned_at
            ? note.ceo_reply
              ? tr("لم يُرسل الرد إلى صاحب الطلب بعد", "The answer was not sent to the person who asked yet")
              : tr("ردّ المدير التنفيذي في التعليقات، ولم يصل ردّه إلى صاحب الطلب بعد", "The CEO answered in the comments; the person who asked hasn't got it yet")
            : replyWaits(note)
              ? tr("تغيّر الرد بعد إرساله، ولم يُرسل الجديد إلى صاحب الطلب بعد", "The answer changed after it was sent; the new one was not sent yet")
              : tr(`أُرسل إلى صاحب الطلب ${dateTime(note.returned_at)}`, `Sent to the person who asked ${dateTime(note.returned_at)}`)}
        </p>
      )}
      {note.return_note && (
        <div className={cn(quote, "border-line-strong")}>
          <b className="text-xs font-medium text-muted">{tr("كلمة مسؤول المتابعة", "A word from the monitoring officer")}</b>
          <p dir="auto" className="mt-1 whitespace-pre-line">
            <LinkedText text={note.return_note} linkClassName={inner} />
          </p>
        </div>
      )}
      {!inWindow && comments}
      {inWindow && actions && <WindowFoot>{actions}</WindowFoot>}
      {((state && sayState) || (actions && !inWindow)) && (
        <footer className={cn("relative flex border-t border-line pt-3 text-xs", inWindow ? "flex-col gap-3" : "flex-wrap items-center gap-2")}>
          {!sayState ? null : way ? (
            <RequestSteps note={note} />
          ) : state ? (
            <span className="inline-flex flex-wrap items-center gap-1.5">
              <Send size={13} aria-hidden="true" className="text-muted" />
              {inWindow ? <span className="text-sm font-medium">{tr(state.ar, state.en)}</span> : <Pill tone={state.tone}>{tr(state.ar, state.en)}</Pill>}
              {showCeoTimes && <CeoTimes note={note} />}
            </span>
          ) : (
            <span className="text-muted">{tr("لم تُرسل بعد", "Not sent yet")}</span>
          )}
          {/* The buttons wrap onto a second line on a narrow phone instead of running off the screen. */}
          {!inWindow && <span className="ms-auto flex flex-wrap justify-end gap-2">{actions}</span>}
        </footer>
      )}
      {children}
      {/* In a window what to do with it comes first. */}
      {inWindow && comments}
    </article>
  );
}
