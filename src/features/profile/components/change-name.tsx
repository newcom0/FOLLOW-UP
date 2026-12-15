import { UserPen } from "lucide-react";
import { useState } from "react";
import { ApiError } from "@/shared/api";
import { useFmt } from "@/shared/lib/i18n";
import { updateSessionUser, useUser } from "@/shared/lib/session";
import { Button, errorText, Field, Input, useToast } from "@/shared/ui";
import { profileApi } from "../api";
import { NAME_MAX, nameProblems } from "../rules";

/**
 * "Change my name", for everyone, in their profile (the CEO, 15 December 2026, TSK-1061: "how can I update my name?"):
 * the Arabic name and the English one. Closed until pressed, like the password, so the profile stays short. The job,
 * team and email stay with the admin.
 */
export function ChangeName() {
  const { tr } = useFmt();
  const toast = useToast();
  const me = useUser();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(me.name);
  const [nameEn, setNameEn] = useState(me.name_en ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const start = () => {
    setName(me.name);
    setNameEn(me.name_en ?? "");
    setErrors({});
    setOpen(true);
  };

  const save = async () => {
    const problems = Object.fromEntries(Object.entries(nameProblems(name, nameEn)).map(([k, p]) => [k, tr(p.ar, p.en)]));
    if (Object.keys(problems).length) return setErrors(problems);
    if (name.trim() === me.name && nameEn.trim() === (me.name_en ?? "")) return setOpen(false);
    setBusy(true);
    try {
      updateSessionUser(await profileApi.updateMyName({ name: name.trim(), name_en: nameEn.trim() }));
      toast(tr("تغيّر اسمك.", "Your name was changed."));
      setOpen(false);
    } catch (e) {
      if (e instanceof ApiError && e.errors) setErrors(e.errors);
      // A server without this call yet (404/405): say so plainly, instead of a technical error.
      else if (e instanceof ApiError && (e.status === 404 || e.status === 405))
        setErrors({ form: tr("الخادم لا يدعم تغيير الاسم بعد. اطلبه من مدير النظام إلى أن يُضاف.", "The server can't change names yet. Ask the system admin until it does.") });
      else setErrors({ form: errorText(e, tr) });
    } finally {
      setBusy(false);
    }
  };

  if (!open) {
    return (
      <button type="button" onClick={start} className="flex w-full items-center gap-3 rounded-xl border border-line bg-card-2 p-4 text-start transition-colors hover:border-accent">
        <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent-ink">
          <UserPen size={17} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-medium">{tr("غيّر اسمك", "Change your name")}</span>
          <span dir="auto" className="truncate text-xs text-muted">
            {me.name_en ? `${me.name} · ${me.name_en}` : me.name}
          </span>
        </span>
      </button>
    );
  }

  return (
    <section aria-labelledby="change-name-h" className="flex flex-col gap-3 rounded-xl border border-line bg-card-2 p-4">
      <h3 id="change-name-h" className="flex items-center gap-2 font-medium">
        <UserPen size={16} aria-hidden="true" className="text-accent" />
        {tr("غيّر اسمك", "Change your name")}
      </h3>
      <form
        noValidate
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <Field label={tr("الاسم", "Name (Arabic)")} htmlFor="my-name" error={errors.name}>
          {/* eslint-disable-next-line jsx-a11y/no-autofocus -- it opens on the person's own press, to type at once */}
          <Input id="my-name" autoFocus maxLength={NAME_MAX} value={name} invalid={!!errors.name} autoComplete="name" onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field
          label={tr("الاسم بالإنجليزية", "Name in English")}
          hint={tr("يظهر لمن يستخدم الموقع بالإنجليزية. فارغاً: يظهر الاسم العربي.", "Shown to people using the site in English. Empty: the Arabic name shows.")}
          htmlFor="my-name-en"
          error={errors.name_en}
        >
          <Input id="my-name-en" dir="ltr" maxLength={NAME_MAX} value={nameEn} invalid={!!errors.name_en} onChange={(e) => setNameEn(e.target.value)} />
        </Field>
        {errors.form && (
          <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
            {errors.form}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setOpen(false)}>
            {tr("إلغاء", "Cancel")}
          </Button>
          <Button type="submit" disabled={busy}>
            {busy ? tr("جارٍ الحفظ…", "Saving…") : tr("احفظ الاسم", "Save the name")}
          </Button>
        </div>
      </form>
    </section>
  );
}
