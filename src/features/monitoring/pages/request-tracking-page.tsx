import { Check, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { authApi } from "@/features/auth";
import { useFmt } from "@/shared/lib/i18n";
import { usePageTitle } from "@/shared/lib/page-title";
import { useQueryParam } from "@/shared/lib/query-param";
import { useSession, useUser } from "@/shared/lib/session";
import { useRoleName } from "@/shared/lib/site";
import { useLoad } from "@/shared/lib/use-load";
import { cn, matches } from "@/shared/lib/utils";
import { Avatar, ButtonLink, Dialog, Empty, ErrorBox, Input, LoadingBlock, Skeleton, usePaged } from "@/shared/ui";
import { monitoringApi } from "../api";
import { NoteCard } from "../components/note-card";
import { hasRequestButtons, RequestButtons } from "../components/request-buttons";
import { RequestDialog, type RequestMode } from "../components/request-dialog";
import { canTrackRequests, REQUEST_STAGES, requestStage, requestSteps, type RequestStage, type RequestStep } from "../rules";
import type { MonitorNote } from "../types";

type Filter = "all" | RequestStage;
const FILTERS = ["all", "waiting", "with_ceo", "to_send", "done"] as const;

/** How each stage looks: a coloured dot and a soft badge, from the theme's status colours. */
const STAGE_TONE: Record<RequestStage, string> = {
  waiting: "bg-(--st-review) text-(--st-review-ink)",
  with_ceo: "bg-(--st-progress) text-(--st-progress-ink)",
  to_send: "bg-accent-soft text-accent-ink",
  done: "bg-(--st-done) text-(--st-done-ink)",
};

/**
 * Following every request (Yasser, 21 December 2026: "the monitor does not have a page to see who sent a request and
 * what is happening with that request"). One row a request: who sent it, what about, when, where it stands, and its way
 * step by step. The whole row opens it: the steps with their times, and the request itself. She acts on it here too, on
 * its row or in its window (23 December 2026: "the monitor should be able to send it to the CEO; the button is on
 * another page").
 */
export function RequestTrackingPage() {
  const { tr, num, ago, lang } = useFmt();
  usePageTitle(tr("طلبات الموظفين", "Employee requests"));
  const user = useUser();
  const roleOf = useRoleName();
  const allowed = canTrackRequests(user);
  const load = useLoad(() => (allowed ? Promise.all([monitoringApi.notes(), authApi.users()]) : Promise.resolve(null)), [allowed]);
  const [filter, setFilter] = useQueryParam<Filter>("stage", "all", FILTERS);
  const [q, setQ] = useQueryParam<string>("q", "");
  const [opened, setOpened] = useState<number | null>(null);
  // Sending it to the CEO, answering it, or sending the CEO's answer on. The list is loaded again after each (useLoad).
  const [handling, setHandling] = useState<{ note: MonitorNote; mode: RequestMode } | null>(null);
  const handle = (note: MonitorNote, mode: RequestMode) => {
    setOpened(null); // one window at a time
    setHandling({ note, mode });
  };

  const people = useMemo(() => new Map((load.data?.[1] ?? []).map((p) => [p.id, p])), [load.data]);
  const nameOf = (id: number) => {
    const p = people.get(id);
    return p ? (lang === "en" && p.name_en ? p.name_en : p.name) : "-";
  };
  // Everyone's requests but her own (hers go straight to the CEO and are on «طلباتي»), newest first.
  const requests = useMemo(
    () => (load.data?.[0] ?? []).filter((n) => n.kind === "request" && n.author_id !== user.id).sort((a, b) => b.created_at.localeCompare(a.created_at)),
    [load.data, user.id],
  );
  const found = requests.filter((n) => {
    const p = people.get(n.author_id);
    return matches(q, n.title, n.subject, p?.name, p?.name_en);
  });
  const shown = filter === "all" ? found : found.filter((n) => requestStage(n) === filter);
  const { items, pager, top } = usePaged(shown, { label: tr("صفحات الطلبات", "Request pages"), size: 15, resetOn: `${filter}|${q}` });
  const open = requests.find((n) => n.id === opened) ?? null;

  if (!allowed) return <Empty title={tr("طلبات الموظفين لمسؤول المتابعة والتقييم", "Employee requests are for the monitoring officer")} />;
  if (load.state.status === "loading") {
    return (
      <LoadingBlock className="mx-auto flex w-full max-w-5xl flex-col gap-3">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-9 w-full" />
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </LoadingBlock>
    );
  }
  if (load.state.status === "error") return <ErrorBox error={load.state.error} onRetry={load.reload} />;

  const count = (f: Filter) => (f === "all" ? found.length : found.filter((n) => requestStage(n) === f).length);
  const chips: { key: Filter; ar: string; en: string }[] = [{ key: "all", ar: "الكل", en: "All" }, ...REQUEST_STAGES];

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold">{tr("طلبات الموظفين", "Employee requests")}</h1>
          <p className="text-sm text-muted">{tr("كل طلب أرسله الموظفون، وأين وصل الآن، حتى ما ينتظر رد المدير التنفيذي.", "Every request the staff sent and where it is now, also those waiting for the CEO's answer.")}</p>
        </div>
        <ButtonLink href="/monitoring?show=requests" variant="secondary" pill>
          {tr("الطلبات الواردة", "Incoming requests")}
        </ButtonLink>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label={tr("مراحل الطلبات", "Request stages")} className="flex flex-wrap gap-1.5">
          {chips.map((c) => (
            <button
              key={c.key}
              type="button"
              role="tab"
              aria-selected={filter === c.key}
              onClick={() => setFilter(c.key)}
              className={cn("flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm", filter === c.key ? "border-accent bg-accent-soft font-medium text-accent-ink" : "border-line text-muted hover:text-text")}
            >
              {c.key !== "all" && <span aria-hidden="true" className={cn("size-2 rounded-full", STAGE_TONE[c.key].split(" ")[0])} />}
              {tr(c.ar, c.en)}
              <span className="num text-xs">{num(count(c.key))}</span>
            </button>
          ))}
        </div>
        <label className="relative ms-auto w-full sm:w-64">
          <span className="sr-only">{tr("ابحث في الطلبات", "Search the requests")}</span>
          <Search size={15} aria-hidden="true" className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-faint" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("الاسم أو العنوان", "Name or title")} className="ps-9" />
        </label>
      </div>

      {shown.length === 0 ? (
        <Empty
          title={requests.length === 0 ? tr("لم يصلك طلب بعد", "No request has reached you yet") : tr("لا طلبات هنا", "No requests here")}
          body={requests.length === 0 ? tr("عندما يرسل أحد طلباً يظهر هنا، مع مكانه خطوة بخطوة.", "When someone sends a request it shows here, with where it stands step by step.") : undefined}
        />
      ) : (
        <ul ref={top} aria-label={tr("الطلبات", "Requests")} className="flex flex-col gap-2">
          {items.map((n) => {
            const sender = people.get(n.author_id);
            const stage = requestStage(n);
            const waitsSince = stage === "with_ceo" ? (n.sent_at ?? n.created_at) : undefined;
            const label = REQUEST_STAGES.find((s) => s.key === stage)!;
            return (
              <li key={n.id} className="relative flex w-full flex-col gap-3 rounded-xl border border-line bg-card p-3.5 transition-colors hover:border-accent sm:p-4">
                <div className="flex w-full flex-wrap items-center gap-3">
                  {sender && <Avatar user={sender} size="sm" />}
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm">
                      <b className="font-semibold">{nameOf(n.author_id)}</b>
                      {sender && <span className="text-muted"> · {roleOf(sender)}</span>}
                    </span>
                    {/* The button covers the whole row (click anywhere); the row's other buttons sit above it. */}
                    <button type="button" onClick={() => setOpened(n.id)} className="self-start text-start font-medium after:absolute after:inset-0 after:rounded-xl">
                      <span dir="auto" className="line-clamp-2">
                        {n.title}
                      </span>
                    </button>
                  </span>
                  <span className="flex flex-col items-end gap-1">
                    <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium", STAGE_TONE[stage])}>{tr(label.ar, label.en)}</span>
                    {/* Waiting for the CEO: since when it is there; otherwise when it was written. */}
                    <time dateTime={waitsSince ?? n.created_at} className="text-xs text-faint">
                      {waitsSince ? tr(`وصله ${ago(waitsSince)}`, `Reached the CEO ${ago(waitsSince)}`) : ago(n.created_at)}
                    </time>
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
                  <Steps steps={requestSteps(n)} compact />
                  {hasRequestButtons(user, n) && (
                    <div className="relative z-10 ms-auto flex flex-wrap justify-end gap-2">
                      <RequestButtons note={n} onPick={(mode) => handle(n, mode)} />
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {pager}

      <Dialog open={!!open} onClose={() => setOpened(null)} title={open?.title ?? ""} className="max-w-2xl">
        {open && <Opened note={open} writer={people.get(open.author_id)} nameOf={nameOf} onPick={(mode) => handle(open, mode)} />}
      </Dialog>
      <RequestDialog note={handling?.note ?? null} mode={handling?.mode ?? "forward"} onClose={() => setHandling(null)} onDone={load.reload} />
    </div>
  );
}

/** The window: the way step by step with times, and the request itself with what she may do now. */
function Opened({ note, writer, nameOf, onPick }: { note: MonitorNote; writer?: Parameters<typeof NoteCard>[0]["writer"]; nameOf: (id: number) => string; onPick: (mode: RequestMode) => void }) {
  const viewer = useSession()?.user;
  return (
    <div className="flex flex-col gap-4">
      <Steps steps={requestSteps(note)} />
      <NoteCard note={note} author={note.author_id !== viewer?.id ? nameOf(note.author_id) : undefined} writer={writer} actions={<RequestButtons note={note} onPick={onPick} />} />
    </div>
  );
}

/**
 * A request's way: done steps filled, the next one outlined. `compact` (in a row): one line of dots and short names;
 * otherwise a list with the time of each step.
 */
function Steps({ steps, compact }: { steps: RequestStep[]; compact?: boolean }) {
  const { tr, dateTime } = useFmt();
  const next = steps.findIndex((s) => !s.done);
  if (compact) {
    return (
      <ol aria-label={tr("مراحل الطلب", "The request's steps")} className="flex flex-wrap items-center gap-x-1 gap-y-1.5 text-xs">
        {steps.map((s, i) => (
          <li key={s.key} className="flex items-center gap-1">
            {i > 0 && <span aria-hidden="true" className={cn("h-px w-4 sm:w-6", s.done ? "bg-(--st-done-ink)/50" : "bg-line-strong")} />}
            <span
              aria-hidden="true"
              className={cn("flex size-4 items-center justify-center rounded-full", s.done ? "bg-(--st-done-ink) text-card" : i === next ? "border-2 border-accent" : "border border-line-strong")}
            >
              {s.done && <Check size={10} strokeWidth={3} />}
            </span>
            <span className={cn(s.done ? "text-text" : i === next ? "font-medium text-accent-ink" : "text-faint")}>
              {tr(s.ar, s.en)}
              <span className="sr-only">{s.done ? tr(" (تم)", " (done)") : tr(" (لم يحدث بعد)", " (not yet)")}</span>
            </span>
          </li>
        ))}
      </ol>
    );
  }
  return (
    <ol aria-label={tr("مراحل الطلب", "The request's steps")} className="flex flex-col">
      {steps.map((s, i) => (
        <li key={s.key} className="relative flex gap-3 pb-3 last:pb-0">
          {i < steps.length - 1 && <span aria-hidden="true" className={cn("absolute start-[9px] top-5 bottom-0 w-px", steps[i + 1].done ? "bg-(--st-done-ink)/50" : "bg-line-strong")} />}
          <span
            aria-hidden="true"
            className={cn("relative mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full", s.done ? "bg-(--st-done-ink) text-card" : i === next ? "border-2 border-accent bg-card" : "border border-line-strong bg-card")}
          >
            {s.done && <Check size={12} strokeWidth={3} />}
          </span>
          <span className="flex flex-col">
            <span className={cn("text-sm", s.done ? "font-medium" : i === next ? "font-medium text-accent-ink" : "text-faint")}>{tr(s.ar, s.en)}</span>
            <span className="text-xs text-muted">{s.done ? (s.at ? dateTime(s.at) : tr("تم", "Done")) : i === next ? tr("الخطوة التالية", "Next step") : tr("لم يحدث بعد", "Not yet")}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}
