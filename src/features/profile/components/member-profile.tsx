import { BarChart3, CalendarDays, Cake, FolderKanban, Link2, Mail, MapPin, MessagesSquare, Pencil, Phone, Sparkles, SunMedium, UsersRound } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { canSeeTeam, canStartDirect, personHref } from "@/shared/lib/access";
import { birthdayOf, nextBirthday } from "@/shared/lib/birthday";
import { useFmt } from "@/shared/lib/i18n";
import { useManagedProjects } from "@/shared/lib/managed-projects";
import { usePresenceOf } from "@/shared/lib/presence";
import { useUser } from "@/shared/lib/session";
import { roleName } from "@/shared/lib/site";
import { useLoad } from "@/shared/lib/use-load";
import { today as todayIso } from "@/shared/lib/utils";
import { Avatar, Button, ButtonLink, CopyPictureButton, CopyText, ErrorBox, errorText, LoadingBlock, PresenceLine, ProfileBanner, Skeleton, SpecialBadge, usePaged, useToast, WindowFoot } from "@/shared/ui";
import { linkName } from "../about";
import { profileApi } from "../api";
import type { Profile } from "../types";
import { ProfileDialog } from "./profile-dialog";

/**
 * Someone's profile, for everyone who signs in (Yasser, 28 December 2026: "profiles for every member when we click on
 * one, with bio and birthdate and stuff"). They are one circle, and what is known about them hangs from it on one line,
 * each thing a circle of its own, like everything else in the Nodes design. In a window (member-window.tsx) and on its
 * own page (pages/member-page.tsx). What is not written is not there: no empty lines to read.
 */
export function MemberProfile({
  id,
  onLeave,
  alone = true,
  page = false,
}: {
  id: number;
  /** In a window: something here opens another place. */
  onLeave?: () => void;
  /** Their work in numbers is not beside it already (on the map it is a tab of the same window). */
  alone?: boolean;
  /** On its own page, right under the page's title: its headings are one level higher than in a window. */
  page?: boolean;
}) {
  const load = useLoad(() => profileApi.profile(id), [id]);
  if (load.state.status === "error") return <ErrorBox error={load.state.error} onRetry={load.reload} />;
  if (!load.data)
    return (
      <LoadingBlock className="flex flex-col gap-4">
        <Skeleton className="h-28 rounded-2xl" />
        <Skeleton className="h-6 w-1/2" />
        <Skeleton className="h-40" />
      </LoadingBlock>
    );
  return <Known profile={load.data} onLeave={onLeave} alone={alone} page={page} />;
}

function Known({ profile, onLeave, alone, page }: { profile: Profile; onLeave?: () => void; alone: boolean; page: boolean }) {
  const { tr, lang } = useFmt();
  const me = useUser();
  const { person } = profile;
  const mine = person.id === me.id;
  const [editing, setEditing] = useState<"about" | "view" | null>(null);
  const Name = page ? "h2" : "h3";
  const nameOf = (x: { name: string; name_en?: string }) => (lang === "en" && x.name_en ? x.name_en : x.name);
  return (
    <div className="pf">
      <ProfileBanner person={person} className="h-24 rounded-2xl sm:h-28" copyable />
      <div className="pf-top">
        <div className="pf-face group relative">
          <Avatar user={person} size="xxl" presence />
          {person.avatar_url && (
            <CopyPictureButton url={person.avatar_url} name={tr(`صورة ${person.name}`, `${nameOf(person)}'s picture`)} className="absolute end-0 bottom-0 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100" />
          )}
        </div>
        <div className="pf-name">
          <Name>
            <bdi>{nameOf(person)}</bdi>
            <SpecialBadge person={person} />
          </Name>
          <p>
            {person.title && person.title !== roleName(person, lang) && <span dir="auto">{person.title}</span>}
            <span>{roleName(person, lang)}</span>
          </p>
          <PresenceLine id={person.id} />
        </div>
      </div>
      {!person.active && <p className="mt-3 text-sm text-muted">{tr("هذا الحساب موقوف: عمله القديم باقٍ، ولا يدخل صاحبه الآن.", "This account is stopped: the old work stays, and its owner can't sign in now.")}</p>}
      <Thread profile={profile} mine={mine} label={page ? "h3" : "h4"} onWrite={() => setEditing("about")} />
      <Doing profile={profile} mine={mine} alone={alone} onEdit={() => setEditing("about")} onSettings={() => setEditing("view")} onLeave={onLeave} />
      {editing && <ProfileDialog start={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

/** What is known about them, one circle under the other on the line that starts at their picture. */
function Thread({ profile, mine, label: Label, onWrite }: { profile: Profile; mine: boolean; label: "h3" | "h4"; onWrite: () => void }) {
  const { tr, lang, day, due } = useFmt();
  const me = useUser();
  const { person, bio, city, skills, links, team } = profile;
  const works = usePresenceOf(person.id)?.projects ?? [];
  const nameOf = (x: { name: string; name_en?: string }) => (lang === "en" && x.name_en ? x.name_en : x.name);
  const born = birthdayOf(person);
  const next = born ? nextBirthday(born, todayIso()) : null;
  const dateF = (iso: string, year: boolean) => new Intl.DateTimeFormat(lang === "ar" ? "ar-IQ-u-nu-latn" : "en-GB", { day: "numeric", month: "long", ...(year && { year: "numeric" }) }).format(new Date(`${iso}T00:00:00`));
  let i = 0;
  const node = (key: string, Icon: typeof Cake, label: string, value: React.ReactNode, lit?: boolean) => (
    <li key={key} data-lit={lit || undefined} style={{ "--i": i++ } as React.CSSProperties}>
      <span aria-hidden="true" className="pf-dot">
        <Icon size={17} />
      </span>
      <div>
        <Label>{label}</Label>
        <div className="pf-value">{value}</div>
      </div>
    </li>
  );
  return (
    <ul className="pf-thread" aria-label={tr("عن العضو", "About the member")}>
      {bio ? (
        <li className="pf-bio" style={{ "--i": i++ } as React.CSSProperties}>
          <p dir="auto">{bio}</p>
        </li>
      ) : (
        mine && (
          <li className="pf-bio" style={{ "--i": i++ } as React.CSSProperties}>
            <button type="button" onClick={onWrite} className="text-start font-medium underline underline-offset-4">
              {tr("اكتب نبذة عنك ليعرفك زملاؤك", "Write a few words, so your colleagues know you")}
            </button>
          </li>
        )
      )}
      {works.length > 0 &&
        node(
          "today",
          SunMedium,
          tr("يعمل اليوم على", "Working today on"),
          works.map((p) => (
            <Link key={p.id} href={`/projects/${p.id}`} className="underline-offset-4 hover:underline">
              <bdi>{nameOf(p)}</bdi>
            </Link>
          )),
        )}
      {next &&
        node(
          "birthday",
          Cake,
          tr("عيد الميلاد", "Birthday"),
          <>
            <span>{person.birth_date ? dateF(person.birth_date, true) : day(next.date)}</span>
            <span className="text-muted">{next.days === 0 ? tr("اليوم عيد الميلاد!", "It is today!") : due(next.days)}</span>
          </>,
          next.days === 0,
        )}
      {team &&
        node(
          "team",
          UsersRound,
          tr("الفريق", "Team"),
          <>
            {canSeeTeam(me, { id: team.id }) ? (
              <Link href={`/teams/${team.id}`} className="underline-offset-4 hover:underline">
                <bdi>{nameOf(team)}</bdi>
              </Link>
            ) : (
              <bdi>{nameOf(team)}</bdi>
            )}
            {team.leads && <span className="text-muted">{tr("قائد الفريق", "Leads it")}</span>}
          </>,
        )}
      {city && node("city", MapPin, tr("المدينة", "City"), <span dir="auto">{city}</span>)}
      {!!skills?.length &&
        node(
          "skills",
          Sparkles,
          tr("المهارات", "Skills"),
          <ul className="pf-skills">
            {skills.map((s) => (
              <li key={s} dir="auto">
                {s}
              </li>
            ))}
          </ul>,
        )}
      {profile.projects.length > 0 && node("projects", FolderKanban, mine ? tr("مشاريعي", "My projects") : tr("المشاريع", "Projects"), <Projects list={profile.projects} nameOf={nameOf} />)}
      {node("email", Mail, tr("البريد", "Email"), <CopyText value={person.email} dir="ltr" />)}
      {person.phone &&
        node(
          "phone",
          Phone,
          tr("الهاتف", "Phone"),
          <>
            <CopyText value={person.phone} dir="ltr" />
            {mine && !profile.show_phone && <span className="text-muted">{tr("لا يراه زملاؤك", "Your colleagues don't see it")}</span>}
          </>,
        )}
      {!!links?.length &&
        node(
          "links",
          Link2,
          tr("روابط", "Links"),
          links.map((l) => (
            <a key={l} href={l} target="_blank" rel="noopener noreferrer nofollow" dir="ltr" className="max-w-full truncate underline underline-offset-4">
              {linkName(l)}
            </a>
          )),
        )}
      {person.created_at && node("joined", CalendarDays, tr("انضمّ إلى المنصة", "Joined"), dateF(person.created_at.slice(0, 10), true))}
    </ul>
  );
}

function Projects({ list, nameOf }: { list: Profile["projects"]; nameOf: (x: { name: string; name_en?: string }) => string }) {
  const { tr } = useFmt();
  const { items, pager } = usePaged(list, { label: tr("صفحات المشاريع", "Project pages"), param: null, size: 6 });
  return (
    <div className="flex w-full flex-col gap-1">
      <ul className="flex flex-col gap-1">
        {items.map((p) => (
          <li key={p.id} className="flex flex-wrap items-baseline gap-x-2">
            <Link href={`/projects/${p.id}`} className="underline-offset-4 hover:underline">
              <bdi>{nameOf(p)}</bdi>
            </Link>
            {(p.leads || p.done) && <span className="text-[13px] font-normal text-muted">{[p.leads && tr("مسؤوله", "Leads it"), p.done && tr("منتهٍ", "Finished")].filter(Boolean).join(tr("، ", ", "))}</span>}
          </li>
        ))}
      </ul>
      {pager}
    </div>
  );
}

/** What can be done from here: write to them, see their work in numbers, or (on one's own) change it. */
function Doing({ profile, mine, alone, onEdit, onSettings, onLeave }: { profile: Profile; mine: boolean; alone: boolean; onEdit: () => void; onSettings: () => void; onLeave?: () => void }) {
  const { tr } = useFmt();
  const toast = useToast();
  const router = useRouter();
  const me = useUser();
  const managed = useManagedProjects();
  const { person } = profile;
  const [busy, setBusy] = useState(false);
  const work = alone ? personHref(me, person, managed) : undefined;
  const writes = !mine && person.active && canStartDirect(me, person);

  const message = async () => {
    setBusy(true);
    try {
      // The chat's own code, only when it is needed.
      const { chatApi } = await import("@/features/chat");
      const chat = await chatApi.startDirect(person.id);
      onLeave?.();
      router.push(`/chat/${chat.key}`);
    } catch (e) {
      toast(errorText(e, tr), "danger");
    } finally {
      setBusy(false);
    }
  };

  if (!mine && !writes && !work) return null;
  return (
    <WindowFoot>
      {mine && (
        <>
          <Button onClick={onEdit}>
            <Pencil size={15} aria-hidden="true" />
            {tr("عدّل ملفي", "Edit my profile")}
          </Button>
          <Button variant="secondary" onClick={onSettings}>
            {tr("الصورة والاسم", "Picture and name")}
          </Button>
        </>
      )}
      {writes && (
        <Button onClick={() => void message()} disabled={busy}>
          <MessagesSquare size={16} aria-hidden="true" />
          {busy ? tr("تُفتح المحادثة…", "Opening the chat…") : tr("رسالة خاصة", "Private message")}
        </Button>
      )}
      {work && (
        <ButtonLink href={work} variant="secondary" onClick={onLeave}>
          <BarChart3 size={15} aria-hidden="true" />
          {mine ? tr("أدائي", "My performance") : tr("صفحة الأداء", "Performance page")}
        </ButtonLink>
      )}
    </WindowFoot>
  );
}
