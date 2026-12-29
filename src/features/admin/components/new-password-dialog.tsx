import { useState } from "react";
import { ApiError } from "@/shared/api";
import { useFmt } from "@/shared/lib/i18n";
import { PASSWORD_MIN_DEFAULT, passwordProblem } from "@/shared/lib/password";
import { useSiteLive } from "@/shared/lib/site";
import { Button, Dialog, errorText, Field, PasswordInput, useToast } from "@/shared/ui";
import { adminApi } from "../api";
import type { AdminUser } from "../types";

/** A new password for someone who forgot theirs, and nothing else of the account's form. */
export function NewPasswordDialog({ user, onClose }: { user: AdminUser; onClose: () => void }) {
  const { tr, lang } = useFmt();
  const toast = useToast();
  const min = useSiteLive().password_min ?? PASSWORD_MIN_DEFAULT;
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const name = lang === "en" && user.name_en ? user.name_en : user.name;

  const save = async () => {
    const problem = passwordProblem(password, min);
    if (problem) return setError(tr(problem.ar, problem.en));
    setBusy(true);
    setError("");
    try {
      await adminApi.updateUser(user.id, { password });
      toast(tr("حُفظت كلمة المرور الجديدة. أعطها لصاحبها.", "The new password is saved. Give it to its owner."));
      onClose();
    } catch (e) {
      setError(e instanceof ApiError && e.errors?.password ? e.errors.password : errorText(e, tr));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={tr(`كلمة مرور جديدة لـ ${name}`, `A new password for ${name}`)}
      className="max-w-md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {tr("إلغاء", "Cancel")}
          </Button>
          <Button onClick={save} disabled={busy || !password}>
            {tr("احفظها", "Save it")}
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
        <Field
          label={tr("كلمة المرور الجديدة", "New password")}
          hint={tr(`${min} أحرف على الأقل. أعطها للشخص، ويغيّرها من ملفه الشخصي.`, `At least ${min} characters. Give it to the person; they change it in their profile.`)}
          htmlFor="np-password"
          error={error}
        >
          <PasswordInput
            id="np-password"
            value={password}
            onChange={(v) => {
              setPassword(v);
              setError("");
            }}
            invalid={!!error}
            generate
          />
        </Field>
      </form>
    </Dialog>
  );
}
