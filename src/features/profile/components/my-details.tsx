import { useEffect, useId, useState } from "react";
import { ApiError } from "@/shared/api";
import { birthDateRange } from "@/shared/lib/birthday";
import { useFmt } from "@/shared/lib/i18n";
import { updateSessionUser, useUser } from "@/shared/lib/session";
import { useLoad } from "@/shared/lib/use-load";
import { today as todayIso } from "@/shared/lib/utils";
import { Button, ErrorBox, errorText, Field, Input, LoadingBlock, Skeleton, Textarea, useShowFirstError, useToast, WindowFoot } from "@/shared/ui";
import { ABOUT, aboutProblems, linksOf, skillsOf } from "../about";
import { profileApi } from "../api";
import { NAME_MAX, nameProblems } from "../rules";
import type { AboutChange, Profile } from "../types";

/**
 * "My details" in one's own profile: the name in both languages (the CEO, 15 December 2026, TSK-1061), a few words, the
 * birth date, the city, the skills, links, and whether colleagues see the phone number. One form with one button; the
 * job, the team and the email stay with the admin.
 */
export function MyDetails(props: FormProps) {
  const me = useUser();
  const load = useLoad(() => profileApi.profile(me.id), [me.id]);
  // What was saved, and how many times: the form then starts again from it, and nothing in it counts as "not saved".
  const [saved, setSaved] = useState<{ profile: Profile; times: number } | null>(null);
  const profile = saved?.profile ?? load.data;
  if (profile) return <DetailsForm key={saved?.times ?? 0} {...props} profile={profile} onSaved={(p) => setSaved({ profile: p, times: (saved?.times ?? 0) + 1 })} />;
  return load.state.status === "error" ? (
    <ErrorBox error={load.state.error} onRetry={load.reload} />
  ) : (
    <LoadingBlock className="flex flex-col gap-4">
      <Skeleton className="h-16" />
      <Skeleton className="h-24" />
      <Skeleton className="h-16" />
    </LoadingBlock>
  );
}

interface FormProps {
  /** Its button is at the foot of the window: not while another part of the window is open. */
  inSight: boolean;
  /** What stands beside the button. */
  also: React.ReactNode;
  /** Something in it is, or no longer is, waiting to be saved. */
  onUnsaved: (unsaved: boolean) => void;
}

function DetailsForm({ profile, inSight, also, onUnsaved, onSaved }: FormProps & { profile: Profile; onSaved: (profile: Profile) => void }) {
  const { tr } = useFmt();
  const toast = useToast();
  const me = useUser();
  const id = useId();
  const [name, setName] = useState(me.name);
  const [nameEn, setNameEn] = useState(me.name_en ?? "");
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
  // All of it as one text, to see whether anything differs from what it opened with.
  const all = [name, nameEn, bio, birth, city, skills, links, showPhone].join("\n");
  const [opened] = useState(all);
  const unsaved = all !== opened;
  useEffect(() => onUnsaved(unsaved), [unsaved, onUnsaved]);

  /** The name is saved by itself, and only when it changed. */
  const saveName = async () => {
    if (name.trim() === me.name && nameEn.trim() === (me.name_en ?? "")) return me;
    try {
      const mine = await profileApi.updateMyName({ name: name.trim(), name_en: nameEn.trim() });
      updateSessionUser(mine);
      return mine;
    } catch (e) {
      // A server without this call yet (404/405): say so plainly, instead of a technical error.
      if (e instanceof ApiError && (e.status === 404 || e.status === 405))
        throw new Error(tr("الخادم لا يدعم تغيير الاسم بعد. اطلبه من مدير النظام إلى أن يُضاف.", "The server can't change names yet. Ask the system admin until it does."));
      throw e;
    }
  };

  const save = async () => {
    const change: AboutChange = { bio, city, skills: skillsOf(skills), links: linksOf(links), show_phone: showPhone, birth_date: birth || null };
    const problems = { ...nameProblems(name, nameEn), ...aboutProblems(change, todayIso()) };
    setErrors(Object.fromEntries(Object.entries(problems).map(([k, p]) => [k, tr(p.ar, p.en)])));
    if (Object.keys(problems).length) return;
    setBusy(true);
    try {
      const mine = await saveName();
      const now = await profileApi.updateMyAbout(change);
      updateSessionUser({ ...mine, birth_date: now.person.birth_date, birthday: now.person.birthday });
      toast(tr("حُفظ ملفك.", "Your profile is saved."), "success");
      onSaved(now);
    } catch (e) {
      setErrors(e instanceof ApiError && e.errors ? e.errors : { form: errorText(e, tr) });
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
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={tr("الاسم", "Name (Arabic)")} htmlFor="my-name" error={errors.name}>
          <Input id="my-name" dir="auto" maxLength={NAME_MAX} value={name} invalid={!!errors.name} autoComplete="name" onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label={tr("الاسم بالإنجليزية", "Name in English")} htmlFor="my-name-en" error={errors.name_en}>
          <Input id="my-name-en" dir="ltr" maxLength={NAME_MAX} value={nameEn} invalid={!!errors.name_en} onChange={(e) => setNameEn(e.target.value)} />
        </Field>
      </div>
      <Field label={tr("نبذة", "A few words about you")} htmlFor="my-bio" error={errors.bio} hint={bio.trim().length > ABOUT.bio * 0.6 && tr(`${bio.trim().length} من ${ABOUT.bio} حرف`, `${bio.trim().length} of ${ABOUT.bio} letters`)}>
        <Textarea id="my-bio" dir="auto" rows={2} value={bio} invalid={!!errors.bio} placeholder={tr("ماذا تعمل، وما الذي تحبه في عملك؟", "What do you do, and what do you like about it?")} onChange={(e) => setBio(e.target.value)} className="field-sizing-content min-h-16" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={tr("تاريخ الميلاد", "Birth date")} htmlFor="my-birth" error={errors.birth_date} hint={tr("يرى زملاؤك اليوم والشهر فقط", "Colleagues see only the day and month")}>
          <Input id="my-birth" type="date" min={range.min} max={range.max} value={birth} invalid={!!errors.birth_date} onChange={(e) => setBirth(e.target.value)} />
        </Field>
        <Field label={tr("المدينة", "City")} htmlFor="my-city" error={errors.city}>
          <Input id="my-city" dir="auto" autoComplete="address-level2" value={city} invalid={!!errors.city} onChange={(e) => setCity(e.target.value)} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={tr("المهارات", "Skills")} htmlFor="my-skills" error={errors.skills} hint={tr("افصل بينها بفاصلة", "Put a comma between them")}>
          <Input id="my-skills" dir="auto" value={skills} invalid={!!errors.skills} onChange={(e) => setSkills(e.target.value)} />
        </Field>
        <Field label={tr("روابط", "Links")} htmlFor="my-links" error={errors.links} hint={tr("رابط في كل سطر", "One on each line")}>
          <Textarea id="my-links" dir="ltr" rows={2} value={links} invalid={!!errors.links} onChange={(e) => setLinks(e.target.value)} className="min-h-0" />
        </Field>
      </div>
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
      {inSight && (
        <WindowFoot>
          <Button type="submit" form={id} disabled={busy}>
            {busy ? tr("جارٍ الحفظ…", "Saving…") : tr("احفظ", "Save")}
          </Button>
          {also}
        </WindowFoot>
      )}
    </form>
  );
}
