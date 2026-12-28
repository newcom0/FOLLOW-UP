import { NotebookPen } from "lucide-react";
import { useState } from "react";
import { ApiError } from "@/shared/api";
import { birthDateRange } from "@/shared/lib/birthday";
import { useFmt } from "@/shared/lib/i18n";
import { updateSessionUser, useUser } from "@/shared/lib/session";
import { useLoad } from "@/shared/lib/use-load";
import { today as todayIso } from "@/shared/lib/utils";
import { Button, ErrorBox, errorText, Field, Input, LoadingBlock, Skeleton, Textarea, useShowFirstError, useToast } from "@/shared/ui";
import { ABOUT, aboutProblems, linksOf, skillsOf } from "../about";
import { profileApi } from "../api";
import type { AboutChange, Profile } from "../types";

/**
 * "About me" in one's own profile: a few words, the birth date, the city, the skills, links, and whether colleagues see
 * the phone number. Closed until pressed, like the name and the password; `open`: it was asked for by name.
 */
export function ChangeAbout({ open: asked = false }: { open?: boolean }) {
  const { tr } = useFmt();
  const me = useUser();
  const [open, setOpen] = useState(asked);
  const load = useLoad(() => profileApi.profile(me.id), [me.id]);
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="flex w-full items-center gap-3 rounded-xl border border-line bg-card-2 p-4 text-start transition-colors hover:border-accent">
        <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent-ink">
          <NotebookPen size={17} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-medium">{tr("نبذة عني وتاريخ ميلادي", "About me and my birthday")}</span>
          <span dir="auto" className="truncate text-xs text-muted">
            {load.data?.bio ?? tr("المدينة والمهارات والروابط أيضاً", "City, skills and links too")}
          </span>
        </span>
      </button>
    );
  return (
    <section aria-labelledby="about-me-h" className="flex flex-col gap-4 rounded-xl border border-line bg-card-2 p-4">
      <h3 id="about-me-h" className="flex items-center gap-2 font-medium">
        <NotebookPen size={16} aria-hidden="true" className="text-accent" />
        {tr("نبذة عني", "About me")}
      </h3>
      {load.data ? (
        <AboutForm profile={load.data} onDone={() => setOpen(false)} />
      ) : load.state.status === "error" ? (
        <ErrorBox error={load.state.error} onRetry={load.reload} />
      ) : (
        <LoadingBlock>
          <Skeleton className="h-40" />
        </LoadingBlock>
      )}
    </section>
  );
}

function AboutForm({ profile, onDone }: { profile: Profile; onDone: () => void }) {
  const { tr } = useFmt();
  const toast = useToast();
  const me = useUser();
  const [bio, setBio] = useState(profile.bio ?? "");
  const [birth, setBirth] = useState(profile.person.birth_date ?? "");
  const [city, setCity] = useState(profile.city ?? "");
  const [skills, setSkills] = useState((profile.skills ?? []).join(tr("، ", ", ")));
  const [links, setLinks] = useState((profile.links ?? []).join("\n"));
  const [showPhone, setShowPhone] = useState(!!profile.show_phone);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  useShowFirstError(errors);
  const range = birthDateRange(todayIso());

  const save = async () => {
    const change: AboutChange = { bio, city, skills: skillsOf(skills), links: linksOf(links), show_phone: showPhone, birth_date: birth || null };
    const problems = Object.fromEntries(Object.entries(aboutProblems(change, todayIso())).map(([k, p]) => [k, tr(p.ar, p.en)]));
    setErrors(problems);
    if (Object.keys(problems).length) return;
    setBusy(true);
    try {
      const { person } = await profileApi.updateMyAbout(change);
      updateSessionUser({ ...me, birth_date: person.birth_date, birthday: person.birthday });
      toast(tr("حُفظ ملفك.", "Your profile is saved."), "success");
      onDone();
    } catch (e) {
      setErrors(e instanceof ApiError && e.errors ? e.errors : { form: errorText(e, tr) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <Field label={tr("نبذة", "A few words about you")} htmlFor="my-bio" error={errors.bio} hint={tr(`${bio.trim().length} من ${ABOUT.bio} حرف`, `${bio.trim().length} of ${ABOUT.bio} letters`)}>
        <Textarea id="my-bio" dir="auto" rows={3} value={bio} invalid={!!errors.bio} placeholder={tr("ماذا تعمل، وما الذي تحبه في عملك؟", "What do you do, and what do you like about it?")} onChange={(e) => setBio(e.target.value)} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={tr("تاريخ الميلاد", "Birth date")} htmlFor="my-birth" error={errors.birth_date} hint={tr("يرى زملاؤك اليوم والشهر فقط", "Colleagues see only the day and month")}>
          <Input id="my-birth" type="date" min={range.min} max={range.max} value={birth} invalid={!!errors.birth_date} onChange={(e) => setBirth(e.target.value)} />
        </Field>
        <Field label={tr("المدينة", "City")} htmlFor="my-city" error={errors.city}>
          <Input id="my-city" dir="auto" autoComplete="address-level2" value={city} invalid={!!errors.city} onChange={(e) => setCity(e.target.value)} />
        </Field>
      </div>
      <Field label={tr("المهارات", "Skills")} htmlFor="my-skills" error={errors.skills} hint={tr("افصل بينها بفاصلة", "Put a comma between them")}>
        <Input id="my-skills" dir="auto" value={skills} invalid={!!errors.skills} onChange={(e) => setSkills(e.target.value)} />
      </Field>
      <Field label={tr("روابط", "Links")} htmlFor="my-links" error={errors.links} hint={tr("رابط في كل سطر", "One on each line")}>
        <Textarea id="my-links" dir="ltr" rows={2} value={links} invalid={!!errors.links} onChange={(e) => setLinks(e.target.value)} className="min-h-0" />
      </Field>
      {profile.person.phone && (
        <label className="flex cursor-pointer items-start gap-2.5 text-sm">
          <input type="checkbox" className="mt-0.5 size-4 accent-[var(--accent)]" checked={showPhone} onChange={(e) => setShowPhone(e.target.checked)} />
          <span>
            {tr("يرى زملائي رقم هاتفي", "My colleagues see my phone number")} <bdi dir="ltr" className="text-muted">{profile.person.phone}</bdi>
          </span>
        </label>
      )}
      {errors.form && (
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {errors.form}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onDone}>
          {tr("إلغاء", "Cancel")}
        </Button>
        <Button type="submit" disabled={busy}>
          {busy ? tr("جارٍ الحفظ…", "Saving…") : tr("احفظ", "Save")}
        </Button>
      </div>
    </form>
  );
}
