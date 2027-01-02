import { Plus, Vote, X } from "lucide-react";
import { useRef } from "react";
import { arN, enN, W } from "@/shared/lib/count-words";
import { useFmt } from "@/shared/lib/i18n";
import { today } from "@/shared/lib/utils";
import { Button, Field, IconButton, Input, OptionalDateField } from "@/shared/ui";
import { newDraft, POLL_LIMITS as L, withOption, type PollDraft } from "../poll";

const ID = "announcement-poll";

/**
 * The poll in the announcement's form: one quiet button until it is wanted. `voters`: how many have voted already; from the
 * first one on, only its last day can change.
 */
export function PollFields({ draft, onChange, errors, voters = 0 }: { draft: PollDraft | null; onChange: (d: PollDraft | null) => void; errors: Record<string, string>; voters?: number }) {
  const { tr, num } = useFmt();
  const list = useRef<HTMLOListElement>(null);
  /** The box at this place, once it is drawn. */
  const goTo = (i: number) => requestAnimationFrame(() => list.current?.querySelectorAll("input")[i]?.focus());

  if (!draft) {
    return (
      <button
        type="button"
        onClick={() => onChange(newDraft())}
        className="flex items-center gap-3 rounded-lg border border-dashed border-line-strong px-3 py-3 text-start text-sm font-medium transition-colors hover:border-accent"
      >
        <Vote size={18} aria-hidden="true" className="shrink-0" />
        <span className="flex flex-col gap-0.5">
          {tr("أضف تصويتاً", "Add a poll")}
          <span className="text-[13px] font-normal text-muted">{tr("اكتب خيارات، ويختار منها كل من في الشركة.", "Write options, and everyone in the company chooses.")}</span>
        </span>
      </button>
    );
  }

  const set = (part: Partial<PollDraft>) => onChange({ ...draft, ...part });
  const add = () => {
    onChange(withOption(draft));
    goTo(draft.options.length);
  };
  const lastDay = (
    <OptionalDateField
      id={`${ID}-end`}
      label={tr("آخر يوم للتصويت", "Last day to vote")}
      switchLabel={tr("له آخر يوم", "Has a last day")}
      offText={tr("يبقى مفتوحاً حتى تنهيه", "Open until you end it")}
      on={draft.has_end}
      onToggle={(has_end) => set({ has_end, ends_on: draft.ends_on || today(7) })}
      value={draft.ends_on}
      onChange={(ends_on) => set({ ends_on })}
      min={today()}
      error={errors.poll_ends_on}
    />
  );

  return (
    <section aria-label={tr("التصويت", "The poll")} className="flex flex-col gap-4 rounded-lg border border-line p-3">
      <div className="flex items-center justify-between gap-3">
        <p className="flex items-center gap-2 font-semibold">
          <Vote size={18} aria-hidden="true" />
          {tr("التصويت", "Poll")}
        </p>
        {voters === 0 && (
          <Button variant="ghost" size="sm" onClick={() => onChange(null)}>
            {tr("أزل التصويت", "Take it out")}
          </Button>
        )}
      </div>

      {voters > 0 ? (
        <>
          <p className="text-[13px] text-muted">
            {tr(`صوّت ${arN(voters, W.person)}، فلا يتغيّر السؤال ولا الخيارات. تستطيع تغيير آخر يوم، واليوم الجديد يفتح التصويت إن كان قد انتهى.`, `${enN(voters, W.person)} voted, so the question and the options stay as they are. You can change the last day; a new day opens the poll again if it has ended.`)}
          </p>
          <ol className="flex flex-col gap-1.5 text-sm">
            {draft.options.map((o) => (
              <li key={o.key} className="rounded-lg bg-chip px-3 py-2">
                <bdi>{o.text}</bdi>
              </li>
            ))}
          </ol>
        </>
      ) : (
        <>
          <Field label={tr("السؤال (اختياري)", "The question (optional)")} htmlFor={`${ID}-question`} error={errors.poll_question} hint={tr("إن تركته فارغاً فعنوان الإعلان هو السؤال.", "Left empty, the announcement's title is the question.")}>
            <Input id={`${ID}-question`} dir="auto" maxLength={L.question} value={draft.question} invalid={!!errors.poll_question} placeholder={tr("مثلاً: أي يوم يناسبك؟", "e.g. Which day suits you?")} onChange={(e) => set({ question: e.target.value })} />
          </Field>

          <div className="flex flex-col gap-2">
            <p id={`${ID}-options`} className="text-sm font-medium">
              {tr("الخيارات", "The options")}
            </p>
            <ol ref={list} aria-labelledby={`${ID}-options`} className="flex flex-col gap-2">
              {draft.options.map((o, i) => (
                <li key={o.key} className="flex items-center gap-2">
                  <Input
                    aria-label={tr(`الخيار ${num(i + 1)}`, `Option ${i + 1}`)}
                    dir="auto"
                    maxLength={L.option}
                    value={o.text}
                    invalid={!!errors.poll_options}
                    placeholder={tr(`الخيار ${num(i + 1)}`, `Option ${i + 1}`)}
                    onChange={(e) => set({ options: draft.options.map((x) => (x.key === o.key ? { ...x, text: e.target.value } : x)) })}
                    // Enter goes on to the next option, and does not post the announcement.
                    onKeyDown={(e) => {
                      if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
                      e.preventDefault();
                      if (i < draft.options.length - 1) goTo(i + 1);
                      else if (o.text.trim()) add();
                    }}
                  />
                  {draft.options.length > L.least && (
                    <IconButton label={tr(`احذف الخيار ${num(i + 1)}`, `Remove option ${i + 1}`)} onClick={() => set({ options: draft.options.filter((x) => x.key !== o.key) })}>
                      <X size={16} aria-hidden="true" />
                    </IconButton>
                  )}
                </li>
              ))}
            </ol>
            {errors.poll_options && (
              <p role="alert" className="text-[13px] text-danger">
                {errors.poll_options}
              </p>
            )}
            {draft.options.length < L.most && (
              <Button variant="secondary" size="sm" className="self-start" onClick={add}>
                <Plus size={14} aria-hidden="true" />
                {tr("أضف خياراً", "Add an option")}
              </Button>
            )}
          </div>

          <label className="flex cursor-pointer items-center gap-3 text-sm">
            <input type="checkbox" className="size-4 accent-[var(--accent)]" checked={draft.multiple} onChange={(e) => set({ multiple: e.target.checked })} />
            {tr("يمكن اختيار أكثر من خيار", "More than one option can be chosen")}
          </label>
        </>
      )}
      {lastDay}
    </section>
  );
}
