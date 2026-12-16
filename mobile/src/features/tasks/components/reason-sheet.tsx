// Asks for a short reason before an action that needs one (blocking a task, sending a completion back). The reason is
// required; the server's refusal shows under the box, and the sheet stays open to fix it.
import { useEffect, useState } from "react";
import { View } from "react-native";
import { LIMITS } from "@/features/tasks";
import { useFmt } from "~/shared/lib/i18n";
import { Button, Field, Sheet, Txt } from "~/shared/ui";

interface Props {
  open: boolean;
  title: string;
  label: string;
  hint: string;
  submitLabel: string;
  onClose: () => void;
  /** Returns an error message to show, or nothing when it worked (the sheet then closes). */
  onSubmit: (reason: string) => Promise<string | void>;
}

export function ReasonSheet({ open, title, label, hint, submitLabel, onClose, onSubmit }: Props) {
  const { tr } = useFmt();
  const [text, setText] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) {
      setText("");
      setError(undefined);
    }
  }, [open]);

  const send = async () => {
    if (!text.trim()) return setError(tr("اكتب السبب أولاً.", "Write the reason first."));
    setBusy(true);
    const problem = await onSubmit(text.trim());
    setBusy(false);
    if (problem) setError(problem);
    else onClose();
  };

  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <View style={{ gap: 12 }}>
        <Field label={label} value={text} onChangeText={setText} multiline maxLength={LIMITS.reason} error={error} style={{ height: 110, paddingTop: 12, textAlignVertical: "top" }} autoFocus />
        <Txt size={12} tone="muted">
          {hint}
        </Txt>
        <Button label={submitLabel} busy={busy} onPress={send} />
      </View>
    </Sheet>
  );
}
