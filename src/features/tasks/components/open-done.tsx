import { useFmt } from "@/shared/lib/i18n";

/** Two buttons that sort a list: what is still open, and the place of the completed ones (Yasser, 27 December 2026). */
export function OpenDone({ label, open, done, showsDone, onChange }: { /** What is sorted, for screen readers. */ label: string; open: number; done: number; showsDone: boolean; onChange: (done: boolean) => void }) {
  const { tr, num } = useFmt();
  return (
    <div role="group" aria-label={label} className="choices self-start">
      {[false, true].map((which) => (
        <button key={String(which)} type="button" className="choice" aria-pressed={showsDone === which} onClick={() => onChange(which)}>
          {which ? tr("المكتملة", "Completed") : tr("المفتوحة", "Open")}
          <span className="choice-count num">{num(which ? done : open)}</span>
        </button>
      ))}
    </div>
  );
}
