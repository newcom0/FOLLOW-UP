// The tiles that are for more than one job: who is here, today's projects, the news, what waits, the birthdays.
import { Cake, FolderCheck, Inbox, Megaphone, Radio } from "lucide-react";
import Link from "next/link";
import { type Announcement, mediaNote, pollNote, useHiddenAnnouncements } from "@/features/announcements";
import type { MonitorNote } from "@/features/monitoring";
import { openToday } from "@/features/presence";
import type { User } from "@/shared/api/types";
import { upcomingBirthdays } from "@/shared/lib/birthday";
import { useFmt } from "@/shared/lib/i18n";
import { usePresence } from "@/shared/lib/presence";
import { cn } from "@/shared/lib/utils";
import { Avatar, MaybeLink, PersonName, usePaged } from "@/shared/ui";
import { Big, Tile } from "./tile";

/** Who is on the site now, with their pictures: each opens that person's profile. */
export function Here({ users, wide }: { users: User[]; wide: number }) {
  const { tr, num } = useFmt();
  const now = usePresence();
  if (!now) return null;
  const here = new Set(now.people.filter((p) => p.status !== "offline").map((p) => p.user_id));
  const staff = users.filter((u) => u.active && !u.deleted_at);
  const faces = staff.filter((u) => here.has(u.id));
  return (
    <Tile icon={Radio} title={tr("على الموقع الآن", "Here now")} wide={wide} className="gl-small">
      <Big of={tr(`من ${num(staff.length)}`, `/ ${staff.length}`)}>{num(faces.length)}</Big>
      <ul className="gl-faces">
        {faces.slice(0, 7).map((u) => (
          <li key={u.id}>
            <PersonName person={u} className="gl-face">
              <Avatar user={u} size="md" presence />
            </PersonName>
          </li>
        ))}
        {faces.length > 7 && <li className="gl-more">+{num(faces.length - 7)}</li>}
      </ul>
    </Tile>
  );
}

/** The projects I said I work on today; the lit button opens the window that asks. */
export function MyToday({ wide }: { wide: number }) {
  const { tr, lang } = useFmt();
  const now = usePresence();
  if (!now) return null;
  const chosen = now.me.project_ids;
  const names = new Map(now.people.flatMap((p) => p.projects.map((x) => [x.id, lang === "en" && x.name_en ? x.name_en : x.name] as const)));
  const known = (chosen ?? []).filter((id) => names.has(id));
  return (
    <Tile icon={FolderCheck} title={tr("مشاريعي اليوم", "My projects today")} wide={wide} className="gl-first">
      {known.length > 0 ? (
        <ul className="gl-chips">
          {known.map((id) => (
            <li key={id}>
              <Link href={`/projects/${id}`} dir="auto">
                {names.get(id)}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="gl-quiet">{chosen ? tr("لا مشاريع مختارة لهذا اليوم.", "No projects chosen for today.") : tr("لم تقل بعد على ماذا تعمل اليوم. يراها فريقك.", "You haven't said yet what you work on today. Your team sees it.")}</p>
      )}
      <button type="button" aria-haspopup="dialog" onClick={openToday} className="gl-lit">
        {known.length > 0 ? tr("غيّرها", "Change") : tr("اخترها", "Choose")}
      </button>
    </Tile>
  );
}

/** What waits for an answer: the CEO's new notes, or the requests that reached the monitor. */
export function Waiting({ notes, href, title, wide }: { notes: MonitorNote[]; href: string; title: string; wide: number }) {
  const { tr, num } = useFmt();
  return (
    <Tile icon={Inbox} title={title} href={href} wide={wide} className="gl-first">
      <Big of={notes.length ? tr("بانتظار ردّك", "for you") : tr("لا شيء ينتظرك", "nothing waits")}>{num(notes.length)}</Big>
      {notes.length > 0 && (
        <ul className="gl-rows">
          {notes.slice(0, 2).map((n) => (
            <li key={n.id}>
              <Link href={href} className="gl-row">
                <span dir="auto" className="gl-row-name">
                  {n.title}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Tile>
  );
}

/** The news, without what this person hid. */
export function News({ news: all, wide }: { news: Announcement[]; wide: number }) {
  const { tr, num, ago } = useFmt();
  const { seen: news } = useHiddenAnnouncements(all);
  const fresh = news.filter((a) => !a.seen).length;
  const { items, pager, top } = usePaged(news, { size: 3, param: null, label: tr("صفحات الإعلانات", "Announcements pages") });
  return (
    <Tile icon={Megaphone} title={tr("الإعلانات", "Announcements")} href="/announcements" note={fresh > 0 ? tr(`جديدة ${num(fresh)}`, `${fresh} new`) : undefined} wide={wide}>
      {news.length === 0 && <p className="gl-quiet">{all.length ? tr("لا جديد.", "Nothing new.") : tr("لا إعلانات بعد.", "No announcements yet.")}</p>}
      <ul ref={top} className="gl-rows">
        {items.map((a) => (
          <li key={a.id}>
            <Link href={`/announcements/${a.id}`} className="gl-row">
              <span aria-hidden="true" className={cn("gl-dot", !a.seen && "is-new")} />
              <span className="gl-row-words">
                <span dir="auto" className="gl-row-name">
                  {a.title}
                </span>
                <span className="gl-row-note">
                  {a.important && tr("مهم · ", "important · ")}
                  {ago(a.created_at)}
                  {a.poll && ` · ${pollNote(a, tr)}`}
                  {!!a.media?.length && ` · ${mediaNote(a, tr)}`}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {news.length > 3 && <div className="gl-pager">{pager}</div>}
    </Tile>
  );
}

/** The next birthdays, for the monitor (the client: she is told about them): the day and the month only. */
export function Birthdays({ users, day, wide }: { users: User[]; day: string; wide: number }) {
  const { tr, day: dayName, due } = useFmt();
  const next = upcomingBirthdays(users, day);
  const { items, pager, top } = usePaged(next, { size: 3, param: null, label: tr("صفحات أعياد الميلاد", "Birthdays pages") });
  return (
    <Tile icon={Cake} title={tr("أعياد الميلاد القادمة", "Upcoming birthdays")} wide={wide}>
      {next.length === 0 && <p className="gl-quiet">{tr("لا أعياد ميلاد خلال الأيام الثلاثين القادمة.", "No birthdays in the next 30 days.")}</p>}
      <ul ref={top} className="gl-rows">
        {items.map(({ person, date, days }) => (
          <li key={person.id}>
            <span className="gl-row relative">
              <Avatar user={person} size="sm" />
              <span className="gl-row-words">
                <MaybeLink href={`/people/${person.id}`} cover className="gl-row-name">
                  {tr(person.name, person.name_en ?? person.name)}
                </MaybeLink>
                <span className="gl-row-note">{dayName(date)}</span>
              </span>
              <span className="gl-when">{due(days)}</span>
            </span>
          </li>
        ))}
      </ul>
      {next.length > 3 && <div className="gl-pager">{pager}</div>}
    </Tile>
  );
}
