import { Check } from "lucide-react";
import { useState } from "react";
import { useFmt } from "@/shared/lib/i18n";
import { Button } from "./button";
import { Dialog } from "./dialog";
import { errorText } from "./error-text";
import { usePaged } from "./use-paged";

export interface WindowChoice {
  id: number;
  name: string;
  /** Before its name: its colour, or a person's picture. */
  sign: React.ReactNode;
  note?: string;
}

/** A small window with a list of which one is chosen now: a press on another saves it and closes the window. */
export function ChoiceWindow({ title, about, label, list, now, failed, retry, empty, children, onChoose, onClose }: { title: string; about: string; label: string; /** Undefined: still loading. */ list: WindowChoice[] | undefined; now: number; failed?: unknown; retry?: () => void; /** A line under the list. */ empty?: string; /** Under it all: another way to choose. */ children?: React.ReactNode; onChoose: (id: number) => Promise<void> | void; onClose: () => void }) {
  const { tr } = useFmt();
  const [saving, setSaving] = useState<number | null>(null);
  const [error, setError] = useState("");
  const { items, pager, top } = usePaged(list ?? [], { size: 8, param: null, label });

  const choose = async (id: number) => {
    if (id === now) return onClose();
    setSaving(id);
    setError("");
    try {
      await onChoose(id);
      onClose();
    } catch (e) {
      setError(errorText(e, tr));
      setSaving(null);
    }
  };

  return (
    <Dialog open onClose={onClose} title={title} className="max-w-md">
      <div className="win-stack">
        <p dir="auto" className="text-sm font-medium">
          {about}
        </p>
        {failed ? (
          <div role="alert" className="flex flex-col items-start gap-3 text-sm">
            <p className="text-danger">{errorText(failed, tr)}</p>
            <Button variant="secondary" onClick={retry}>
              {tr("أعد المحاولة", "Try again")}
            </Button>
          </div>
        ) : !list ? (
          <p className="py-4 text-sm text-muted">{tr("يُحمَّل…", "Loading…")}</p>
        ) : (
          <>
            <ul ref={top} aria-label={label} className="pm-picks">
              {items.map((c) => (
                <li key={c.id}>
                  <button type="button" className="tw-pick" aria-pressed={c.id === now} disabled={saving !== null} data-saving={saving === c.id || undefined} onClick={() => void choose(c.id)}>
                    {c.sign}
                    <span dir="auto" className="min-w-0 flex-1 text-start font-medium">
                      {c.name}
                    </span>
                    {c.note && <span className="text-xs text-muted num">{c.note}</span>}
                    {c.id === now && <Check size={17} aria-hidden="true" />}
                  </button>
                </li>
              ))}
            </ul>
            {pager}
            {empty && <p className="text-sm text-muted">{empty}</p>}
            {children}
          </>
        )}
        {error && (
          <p role="alert" className="text-sm font-medium text-danger">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  );
}
