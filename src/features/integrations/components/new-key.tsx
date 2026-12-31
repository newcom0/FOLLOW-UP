import { TriangleAlert } from "lucide-react";
import { useId, useState } from "react";
import { ApiError } from "@/shared/api/errors";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { Button, Choices, Dialog, errorText, Field, Input, WindowFoot } from "@/shared/ui";
import { aiLinkApi } from "../api";
import { keyProblems, LIVES, NAME_MAX, SCOPES } from "../rules";
import type { AiKeyInput, AiScope, NewAiKey } from "../types";
import { Connect } from "./connect";
import { CopyBox } from "./copy-box";

/** What people connect most: one press writes the name. */
const NAMES = ["Claude", "Claude Code", "Cursor", "n8n"];

/** Making a key: its name, what it may do and for how long; then the key itself, the only time it is seen. */
export function NewKey({ url, onClose, onMade }: { url: string; onClose: () => void; onMade: () => void }) {
  const { tr } = useFmt();
  const [made, setMade] = useState<NewAiKey | null>(null);
  const [copied, setCopied] = useState(false);
  const [asks, setAsks] = useState(false);
  // Closing it by mistake would lose the key: it asks once, unless the key was copied.
  const leave = () => (made && !copied && !asks ? setAsks(true) : onClose());
  return (
    <Dialog open onClose={leave} title={made ? tr("مفتاحك جاهز", "Your key is ready") : tr("مفتاح جديد", "New key")} className="max-w-xl">
      {made ? (
        <div className="flex flex-col gap-5">
          <p className="flex items-start gap-2 rounded-lg border border-line-strong px-3 py-2.5 text-sm">
            <TriangleAlert size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-accent-ink" />
            {tr("انسخه الآن: لن تراه مرة أخرى. من يملكه يعمل باسمك، فلا تُرسله لأحد.", "Copy it now: you won't see it again. Whoever has it acts in your name, so send it to nobody.")}
          </p>
          <CopyBox main label={tr("المفتاح", "The key")} value={made.secret} onCopied={() => setCopied(true)} />
          <section className="flex flex-col gap-2 border-t border-line pt-4">
            <h3 className="text-sm font-semibold">{tr("اربطه بمساعد", "Connect an assistant")}</h3>
            <Connect url={url} secret={made.secret} onCopied={() => setCopied(true)} />
          </section>
          <WindowFoot>
            {asks && !copied && (
              <p role="alert" className="me-auto text-sm font-medium text-danger">
                {tr("لم تنسخ المفتاح بعد، ولن يظهر ثانيةً.", "You haven't copied the key yet, and it won't show again.")}
              </p>
            )}
            <Button variant={copied ? "primary" : "secondary"} onClick={leave}>
              {asks && !copied ? tr("أغلق على أي حال", "Close anyway") : tr("تم", "Done")}
            </Button>
          </WindowFoot>
        </div>
      ) : (
        <KeyForm
          onMade={(key) => {
            setMade(key);
            onMade();
          }}
          onClose={onClose}
        />
      )}
    </Dialog>
  );
}

function KeyForm({ onMade, onClose }: { onMade: (key: NewAiKey) => void; onClose: () => void }) {
  const { tr } = useFmt();
  const id = useId();
  // Reading is chosen at first: what changes things, the person adds knowingly.
  const [input, setInput] = useState<AiKeyInput>({ name: "", scopes: SCOPES.filter((s) => !s.changes).map((s) => s.key), expires_in_days: 90 });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const change = (patch: Partial<AiKeyInput>) => {
    setInput((v) => ({ ...v, ...patch }));
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !(k in patch) && k !== "form")));
  };
  const toggle = (scope: AiScope) => change({ scopes: input.scopes.includes(scope) ? input.scopes.filter((s) => s !== scope) : [...input.scopes, scope] });
  const life = (days: number | null) => (days === null ? tr("بلا نهاية", "Never") : days === 365 ? tr("سنة", "1 year") : tr(`${days} يوماً`, `${days} days`));

  const save = async () => {
    const problems = Object.entries(keyProblems(input)).map(([k, p]) => [k, tr(...p!)]);
    if (problems.length) return setErrors(Object.fromEntries(problems));
    setBusy(true);
    try {
      onMade(await aiLinkApi.create({ ...input, name: input.name.trim() }));
    } catch (e) {
      // One the form has no place for (the server may check more than this page knows) is said above the buttons.
      const shown = e instanceof ApiError && !!e.errors && Object.keys(e.errors).some((k) => k in input);
      setErrors(shown ? e.errors! : { form: errorText(e, tr) });
      setBusy(false);
    }
  };

  return (
    <form
      id={id}
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <Field label={tr("لأي مساعد هذا المفتاح؟", "Which assistant is it for?")} htmlFor={`${id}-name`} error={errors.name}>
        <Input id={`${id}-name`} value={input.name} maxLength={NAME_MAX} dir="auto" invalid={!!errors.name} placeholder={tr("اسم تعرفه به لاحقاً", "A name you'll know it by")} onChange={(e) => change({ name: e.target.value })} />
        <div className="flex flex-wrap gap-1.5">
          {NAMES.map((n) => (
            <Button key={n} size="sm" variant="secondary" aria-pressed={input.name === n} onClick={() => change({ name: n })} className={cn(input.name === n && "border-accent text-accent-ink")}>
              {n}
            </Button>
          ))}
        </div>
      </Field>

      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-sm font-medium">{tr("ماذا يستطيع؟", "What may it do?")}</legend>
        <div className={cn("overflow-hidden rounded-xl border border-line", errors.scopes && "border-danger")}>
          {SCOPES.map((s) => (
            <label key={s.key} className="flex cursor-pointer items-start gap-3 border-b border-line px-3.5 py-2.5 last:border-b-0 hover:bg-chip/50">
              <input type="checkbox" className="mt-1 size-4 shrink-0 accent-(--accent)" checked={input.scopes.includes(s.key)} onChange={() => toggle(s.key)} />
              <span className="flex flex-col">
                <span className="text-sm font-medium">{tr(s.ar, s.en)}</span>
                <span className="text-[13px] text-muted">{tr(...s.more)}</span>
              </span>
            </label>
          ))}
        </div>
        {errors.scopes ? <p className="text-[13px] text-danger">{errors.scopes}</p> : <p className="text-[13px] text-muted">{tr("لا يرى ولا يغيّر أكثر مما تستطيعه أنت.", "It never sees or changes more than you can.")}</p>}
      </fieldset>

      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">{tr("متى ينتهي؟", "When does it end?")}</span>
        <Choices label={tr("متى ينتهي؟", "When does it end?")} items={LIVES.map((days) => ({ key: String(days), label: life(days) }))} value={String(input.expires_in_days)} onChange={(k) => change({ expires_in_days: LIVES.find((d) => String(d) === k) ?? null })} />
        {errors.expires_in_days && <p className="text-[13px] text-danger">{errors.expires_in_days}</p>}
      </div>

      {errors.form && (
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {errors.form}
        </p>
      )}
      <WindowFoot>
        <Button type="submit" form={id} disabled={busy}>
          {tr("أنشئ المفتاح", "Create the key")}
        </Button>
        <Button variant="secondary" disabled={busy} onClick={onClose}>
          {tr("إلغاء", "Cancel")}
        </Button>
      </WindowFoot>
    </form>
  );
}
