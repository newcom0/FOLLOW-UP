import { Check, Vote } from "lucide-react";
import { useRef, useState } from "react";
import { useFmt } from "@/shared/lib/i18n";
import { arN, enN, W } from "@/shared/lib/count-words";
import { cn } from "@/shared/lib/utils";
import { Button, Dialog, errorText, useToast } from "@/shared/ui";
import { announcementsApi } from "../api";
import { afterPress, ahead, shareOf, withMyVote } from "../poll";
import type { Announcement, Poll } from "../types";

/**
 * The poll in an open announcement. Pressing an option is voting: it counts at once, another press changes it or takes it
 * back. How the others voted shows once one has voted, so nobody is led; its author and the management (`manages`) see it
 * from the start.
 */
export function PollBox({ a, poll: kept, manages }: { a: Announcement; poll: Poll; manages: boolean }) {
  const { tr, num, pct, day } = useFmt();
  const toast = useToast();
  /** What I pressed, until the server has answered; and its answer, until the page has loaded the announcement again. */
  const [pressed, setPressed] = useState<number[] | null>(null);
  const [answer, setAnswer] = useState<{ to: Poll; poll: Poll } | null>(null);
  const [ending, setEnding] = useState(false);
  const next = useRef<number[] | null>(null), busy = useRef(false);

  const known = answer && answer.to === kept ? answer.poll : kept;
  const poll = pressed ? withMyVote(known, pressed) : known;
  const open = !poll.ended, voted = poll.mine.length > 0;
  const shows = voted || !open || manages;
  const first = ahead(poll);

  // One answer at a time: pressed again while it is on its way, the last press is sent after it.
  const vote = async (mine: number[]) => {
    setPressed(mine);
    next.current = mine;
    if (busy.current) return;
    busy.current = true;
    try {
      while (next.current) {
        const sent: number[] = next.current;
        next.current = null;
        const { poll: now } = await announcementsApi.vote(a.id, sent);
        if (now) setAnswer({ to: kept, poll: now });
      }
    } catch (e) {
      next.current = null;
      toast(errorText(e, tr), "danger");
    } finally {
      busy.current = false;
      setPressed(null);
    }
  };
  const end = async () => {
    try {
      const { poll: now } = await announcementsApi.endPoll(a.id);
      if (now) setAnswer({ to: kept, poll: now });
      toast(tr("انتهى التصويت، والنتيجة يراها الجميع.", "The poll has ended, and everyone sees the result."));
    } catch (e) {
      toast(errorText(e, tr), "danger");
    }
    setEnding(false);
  };

  const how = poll.multiple ? tr("اختر ما تشاء من الخيارات", "Choose as many as you like") : tr("اختر خياراً واحداً", "Choose one option");
  const until = poll.ends_on && tr(`حتى ${day(poll.ends_on)}`, `until ${day(poll.ends_on)}`);
  return (
    <section aria-label={tr("التصويت", "Poll")} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        {poll.question && (
          <h2 dir="auto" className="leading-snug font-semibold">
            {poll.question}
          </h2>
        )}
        <p className="flex flex-wrap items-center gap-x-1.5 text-[13px] text-muted">
          <Vote size={14} aria-hidden="true" />
          {open ? [how, until].filter(Boolean).join(tr("، ", ", ")) : tr("انتهى التصويت", "The poll has ended")}
        </p>
      </div>

      <ul aria-busy={!!pressed} className="flex flex-col gap-2">
        {poll.options.map((o) => {
          const mine = poll.mine.includes(o.id), share = shareOf(o.votes, poll.voters);
          const row = (
            <>
              {/* How much of the people chose it: the row itself fills, from where one begins to read. */}
              {shows && <span aria-hidden="true" className={cn("absolute inset-y-0 start-0 transition-[width] duration-500", mine ? "bg-accent/20" : "bg-text/10")} style={{ width: pct(share) }} />}
              <span aria-hidden="true" className={cn("relative flex size-5 shrink-0 items-center justify-center border", poll.multiple ? "rounded-[5px]" : "rounded-full", mine ? "border-accent bg-accent text-on-accent" : "border-line-strong bg-card", !open && !mine && "invisible")}>
                {mine && <Check size={13} strokeWidth={3} />}
              </span>
              <span className={cn("relative min-w-0 flex-1 text-sm leading-snug [overflow-wrap:anywhere]", (mine || (!open && first.has(o.id))) && "font-semibold")}>
                <bdi>{o.text}</bdi>
              </span>
              {shows && (
                <span className="relative flex shrink-0 items-baseline gap-2 text-sm">
                  <span className="text-xs text-muted">{o.votes ? tr(arN(o.votes, W.vote), enN(o.votes, W.vote)) : tr("لا أصوات", "no votes")}</span>
                  <span className={cn("num min-w-10 text-end", first.has(o.id) && "font-semibold")}>{pct(share)}</span>
                </span>
              )}
            </>
          );
          const look = cn("relative flex min-h-12 w-full items-center gap-3 overflow-hidden rounded-lg border px-3 py-2.5 text-start", mine ? "border-accent" : "border-line");
          return (
            <li key={o.id}>
              {open ? (
                <button type="button" aria-pressed={mine} onClick={() => vote(afterPress(poll, o.id))} className={cn(look, "transition-colors hover:border-accent")}>
                  {row}
                </button>
              ) : (
                <div className={look}>{row}</div>
              )}
            </li>
          );
        })}
      </ul>

      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 text-[13px] text-muted">
        <span>
          {tr(`صوّت ${num(poll.voters)} من ${num(a.audience_count)}`, `${poll.voters} of ${a.audience_count} voted`)}
          {open && voted && tr("، ويمكنك تغيير صوتك", ", and you can change your vote")}
        </span>
        {open && manages && (
          <Button variant="secondary" size="sm" onClick={() => setEnding(true)}>
            {tr("أنهِ التصويت", "End the poll")}
          </Button>
        )}
      </div>
      {/* Said before anybody votes: a vote is not secret. */}
      {open && !manages && <p className="text-xs text-faint">{tr("يرى كاتب الإعلان والإدارة من اختار ماذا.", "The announcement's author and the management see who chose what.")}</p>}

      <Dialog
        open={ending}
        onClose={() => setEnding(false)}
        title={tr("إنهاء التصويت", "End the poll")}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEnding(false)}>
              {tr("إلغاء", "Cancel")}
            </Button>
            <Button onClick={end}>{tr("أنهِ التصويت", "End the poll")}</Button>
          </>
        }
      >
        <p className="text-sm leading-relaxed">{tr("لا يستطيع أحد أن يصوّت بعد الآن، ويرى الجميع النتيجة. لتفتحه من جديد، غيّر آخر يوم للتصويت من «تعديل».", "Nobody can vote any more, and everyone sees the result. To open it again, change its last day under “Edit”.")}</p>
      </Dialog>
    </section>
  );
}
