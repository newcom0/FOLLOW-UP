import { arN, W } from "@/shared/lib/count-words";
import { useId, useState } from "react";
import { ApiError } from "@/shared/api";
import { useFmt } from "@/shared/lib/i18n";
import { PASSWORD_MIN_DEFAULT, passwordProblem } from "@/shared/lib/password";
import { useSiteLive } from "@/shared/lib/site";
import { Button, errorText, Field, PasswordInput, useToast, WindowFoot } from "@/shared/ui";
import { profileApi } from "../api";

/**
 * "Change my password", for everyone, in their profile: the current password, the new one (as long as the CEO's
 * setting asks, at least), and the new one again. `also`: what stands beside its button.
 */
export function ChangePassword({ also }: { also: React.ReactNode }) {
  const { tr } = useFmt();
  const toast = useToast();
  const min = useSiteLive().password_min ?? PASSWORD_MIN_DEFAULT;
  const id = useId();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const reset = () => {
    setCurrent("");
    setNext("");
    setAgain("");
    setErrors({});
  };

  const save = async () => {
    const problems: Record<string, string> = {};
    if (!current) problems.current_password = tr("اكتب كلمة مرورك الحالية.", "Enter your current password.");
    const p = passwordProblem(next, min);
    if (p) problems.password = tr(p.ar, p.en);
    else if (next === current) problems.password = tr("اختر كلمة مرور غير الحالية.", "Choose a password other than the current one.");
    if (!problems.password && next !== again) problems.password_again = tr("كلمتا المرور غير متطابقتين.", "The two don't match.");
    if (Object.keys(problems).length) return setErrors(problems);
    setBusy(true);
    try {
      await profileApi.changeMyPassword(current, next);
      toast(tr("تغيّرت كلمة المرور.", "Your password was changed."));
      reset();
    } catch (e) {
      if (e instanceof ApiError && e.errors) setErrors(e.errors);
      else setErrors({ form: errorText(e, tr) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      id={id}
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <Field label={tr("كلمة المرور الحالية", "Current password")} htmlFor="pw-current" error={errors.current_password}>
        <PasswordInput id="pw-current" value={current} onChange={setCurrent} invalid={!!errors.current_password} autoComplete="current-password" />
      </Field>
      <Field label={tr("كلمة المرور الجديدة", "New password")} hint={tr(`${arN(min, W.letter)} على الأقل`, `At least ${min} characters`)} htmlFor="pw-new" error={errors.password}>
        <PasswordInput id="pw-new" value={next} onChange={setNext} invalid={!!errors.password} />
      </Field>
      <Field label={tr("تأكيد كلمة المرور الجديدة", "The new one again")} htmlFor="pw-again" error={errors.password_again}>
        <PasswordInput id="pw-again" value={again} onChange={setAgain} invalid={!!errors.password_again} />
      </Field>
      {errors.form && (
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {errors.form}
        </p>
      )}
      <WindowFoot>
        <Button type="submit" form={id} disabled={busy}>
          {busy ? tr("جارٍ الحفظ…", "Saving…") : tr("احفظ كلمة المرور", "Save the password")}
        </Button>
        {also}
      </WindowFoot>
    </form>
  );
}
