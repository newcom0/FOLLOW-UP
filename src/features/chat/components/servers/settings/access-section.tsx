import { Check, Compass, Inbox, Lock, Plus, Trash2 } from "lucide-react";
import { useId, useState } from "react";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { errorText, useToast } from "@/shared/ui";
import { chatApi } from "../../../api";
import { SERVER_LIMITS as S } from "../../../rules";
import type { Server, ServerAccess } from "../../../types";
import { SaveBar, SectionHead } from "./parts";

/**
 * Access, like Discord's: how people come in (only those its staff add, people who ask and are accepted, or anyone in
 * the company from "Explore"), and the server's rules, shown to people before they ask or join.
 */
export function AccessSection({ server, onChanged }: { server: Server; onChanged: () => void }) {
  const { tr } = useFmt();
  const toast = useToast();
  const id = useId();
  const [access, setAccess] = useState<ServerAccess>(server.access);
  const [rules, setRules] = useState<string[]>(server.rules);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const clean = rules.map((r) => r.trim()).filter(Boolean);
  const dirty = access !== server.access || clean.join("\n") !== server.rules.join("\n");

  const OPTIONS: { key: ServerAccess; icon: React.ReactNode; title: string; body: string }[] = [
    { key: "invite", icon: <Lock size={20} aria-hidden="true" />, title: tr("بالدعوة فقط", "Invite only"), body: tr("يدخل من يضيفهم أصحاب صلاحية الدعوة فقط. لا يظهر الخادم في الاستكشاف.", "Only people added by members who may invite. The server isn't shown in Explore.") },
    { key: "apply", icon: <Inbox size={20} aria-hidden="true" />, title: tr("طلب الانضمام", "Apply to join"), body: tr("يظهر في الاستكشاف، ويطلب الزملاء الانضمام بعد قراءة القواعد، ثم يُقبلون أو يُرفضون.", "Shown in Explore; colleagues ask to join after reading the rules, and are accepted or denied.") },
    { key: "open", icon: <Compass size={20} aria-hidden="true" />, title: tr("مفتوح للجميع", "Discoverable"), body: tr("يظهر في الاستكشاف، ويدخله أي زميل في الشركة مباشرة.", "Shown in Explore; anyone in the company joins at once.") },
  ];

  const save = async () => {
    setBusy(true);
    setError(undefined);
    try {
      await chatApi.updateServer(server.id, { access, rules: clean });
      setRules(clean);
      toast(tr("حُفظت إعدادات الدخول.", "The access settings are saved."));
      onChanged();
    } catch (e) {
      setError(errorText(e, tr));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby={`${id}-h`} className="flex flex-col gap-8">
      <SectionHead id={`${id}-h`} title={tr("الدخول", "Access")} body={tr("اختر كيف يدخل الزملاء خادمك.", "Choose how colleagues join your server.")} />
      <div role="radiogroup" aria-label={tr("طريقة الدخول", "How people join")} className="grid gap-3 sm:grid-cols-3">
        {OPTIONS.map((o) => (
          <button
            key={o.key}
            type="button"
            role="radio"
            aria-checked={access === o.key}
            onClick={() => setAccess(o.key)}
            className={cn(
              "relative flex flex-col items-start gap-2 rounded-xl border-2 p-4 text-start transition-colors",
              access === o.key ? "border-accent bg-accent-soft/30" : "border-line hover:border-line-strong hover:bg-card-2",
            )}
          >
            <span className={cn("flex size-10 items-center justify-center rounded-full", access === o.key ? "bg-accent text-on-accent" : "bg-chip text-muted")}>{o.icon}</span>
            <span className="font-semibold">{o.title}</span>
            <span className="text-xs leading-relaxed text-muted">{o.body}</span>
            {access === o.key && (
              <span className="absolute end-3 top-3 flex size-5 items-center justify-center rounded-full bg-accent text-on-accent">
                <Check size={13} aria-hidden="true" />
              </span>
            )}
          </button>
        ))}
      </div>
      <fieldset className="flex flex-col gap-3 border-t border-line pt-6">
        <legend className="sr-only">{tr("قواعد الخادم", "Server rules")}</legend>
        <h4 aria-hidden="true" className="font-semibold">
          {tr("قواعد الخادم", "Server rules")}
        </h4>
        <p className="-mt-2 text-sm text-muted">{tr("تظهر لمن يطلب الانضمام أو يدخل، وفي صفحة الخادم.", "Shown to people who ask to join or join, and on the server's page.")}</p>
        <ol className="flex flex-col gap-2">
          {rules.map((r, i) => (
            <li key={i} className="flex items-center gap-2">
              <span className="w-6 shrink-0 text-center text-sm font-semibold text-muted">{i + 1}</span>
              <input
                dir="auto"
                value={r}
                maxLength={S.rule}
                aria-label={tr(`القاعدة ${i + 1}`, `Rule ${i + 1}`)}
                onChange={(e) => setRules(rules.map((x, j) => (j === i ? e.target.value : x)))}
                placeholder={tr("اكتب القاعدة", "Write the rule")}
                className="h-10 min-w-0 flex-1 rounded-lg border border-line bg-card-2 px-3 text-sm outline-none focus:border-accent focus:bg-card focus:ring-2 focus:ring-accent-soft"
              />
              <button type="button" onClick={() => setRules(rules.filter((_, j) => j !== i))} aria-label={tr(`احذف القاعدة ${i + 1}`, `Delete rule ${i + 1}`)} className="rounded-lg p-2 text-muted hover:bg-danger-soft hover:text-danger">
                <Trash2 size={16} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ol>
        {rules.length < S.rules && (
          <button type="button" onClick={() => setRules([...rules, ""])} className="flex items-center gap-2 self-start rounded-lg border border-dashed border-line-strong px-3 py-2 text-sm font-medium text-muted hover:border-accent hover:text-accent">
            <Plus size={16} aria-hidden="true" />
            {tr("أضف قاعدة", "Add a rule")}
          </button>
        )}
      </fieldset>
      {error && (
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}
      {dirty && (
        <SaveBar
          label={tr("انتبه، لديك تغييرات لم تُحفظ!", "Careful, you have unsaved changes!")}
          resetLabel={tr("تراجع", "Reset")}
          saveLabel={tr("احفظ التغييرات", "Save changes")}
          busy={busy}
          onReset={() => {
            setAccess(server.access);
            setRules(server.rules);
          }}
          onSave={save}
        />
      )}
    </section>
  );
}
