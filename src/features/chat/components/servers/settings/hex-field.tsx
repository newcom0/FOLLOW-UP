import { useId, useState } from "react";
import { useFmt } from "@/shared/lib/i18n";
import { HEX_COLOR, Input } from "@/shared/ui";

/** The colour as "#rrggbb", to read or type: it takes the value once it is a whole colour. */
export function HexField({ value, onChange, disabled }: { value: string; onChange: (hex: string) => void; disabled?: boolean }) {
  const { tr } = useFmt();
  const id = useId();
  const [text, setText] = useState(value);
  const [seen, setSeen] = useState(value);
  // The colour square or a quick pick changed it: show the new value.
  if (value !== seen) {
    setSeen(value);
    setText(value);
  }
  return (
    <label htmlFor={id} className="flex items-center gap-2 text-sm">
      <span className="text-muted">{tr("الرمز", "Hex")}</span>
      <span aria-hidden="true" className="size-6 shrink-0 rounded-md border border-line" style={{ background: value }} />
      <Input
        id={id}
        dir="ltr"
        maxLength={7}
        spellCheck={false}
        disabled={disabled}
        value={text}
        invalid={!HEX_COLOR.test(text)}
        onChange={(e) => {
          const t = e.target.value.startsWith("#") ? e.target.value : `#${e.target.value}`;
          setText(t);
          if (HEX_COLOR.test(t)) onChange(t.toLowerCase());
        }}
        className="w-28 font-mono"
      />
    </label>
  );
}
