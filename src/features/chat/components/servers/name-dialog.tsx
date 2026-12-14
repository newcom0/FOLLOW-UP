import { useId, useState } from "react";
import { ApiError } from "@/shared/api";
import { useFmt } from "@/shared/lib/i18n";
import { Button, Dialog, Field, Input, errorText } from "@/shared/ui";

/** A small window with one name to write: a new category, or a new name for one. `onSave` does the saving. */
export function NameDialog({
  open,
  onClose,
  title,
  label,
  initial = "",
  saveLabel,
  max,
  onSave,
  onDelete,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  label: string;
  initial?: string;
  saveLabel: string;
  max: number;
  onSave: (name: string) => Promise<void>;
  /** Shown as a red "Delete" at the bottom when given (a category's settings). */
  onDelete?: () => Promise<void>;
}) {
  const { tr } = useFmt();
  const id = useId();
  const [name, setName] = useState(initial);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setName(initial);
      setError(undefined);
    }
  }

  const save = async () => {
    if (!name.trim()) {
      setError(tr("اكتب الاسم.", "Write the name."));
      return;
    }
    setBusy(true);
    try {
      await onSave(name.trim());
      onClose();
    } catch (e) {
      setError(e instanceof ApiError && e.errors?.name ? e.errors.name : errorText(e, tr));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {tr("إلغاء", "Cancel")}
          </Button>
          <Button onClick={save} disabled={busy || !name.trim()}>
            {saveLabel}
          </Button>
        </>
      }
    >
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <Field label={label} htmlFor={`${id}-name`} error={error}>
          {/* eslint-disable-next-line jsx-a11y/no-autofocus -- a dialog moves focus into itself when it opens (WAI-ARIA dialog pattern) */}
          <Input id={`${id}-name`} autoFocus dir="auto" maxLength={max} value={name} invalid={!!error} onChange={(e) => setName(e.target.value)} />
        </Field>
        {onDelete && (
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onDelete();
                onClose();
              } catch (e) {
                setError(errorText(e, tr));
              } finally {
                setBusy(false);
              }
            }}
            className="mt-4 rounded-lg px-2 py-1.5 text-sm font-medium text-danger hover:bg-danger-soft"
          >
            {tr("احذف", "Delete")}
          </button>
        )}
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}
