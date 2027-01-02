import { Pencil, Pin, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { authApi } from "@/features/auth";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { usePageTitle } from "@/shared/lib/page-title";
import { useUser } from "@/shared/lib/session";
import { useLoad } from "@/shared/lib/use-load";
import { useRouteParam } from "@/shared/lib/route-param";
import { cn } from "@/shared/lib/utils";
import { Avatar, Button, Dialog, ErrorBox, LinkedText, LoadingBlock, Pill, Skeleton, errorText, useToast, usePaged, PersonName, WindowFoot } from "@/shared/ui";
import { announcementsApi } from "../api";
import { AnnouncementDialog } from "../components/announcement-dialog";
import { HideAnnouncement } from "../components/hide-announcement";
import { canEditAnnouncement, canManageAnnouncement } from "../rules";
import type { Announcement } from "../types";

/** One announcement. Opening it marks it seen. Its author and the management also see who has and hasn't seen it. */
export function AnnouncementPage() {
  const id = Number(useRouteParam("announcements"));
  const load = useLoad(() => Promise.all([announcementsApi.announcement(id), authApi.users()]), [id]);

  if (load.state.status === "loading") {
    return (
      <LoadingBlock className="page-col is-read flex flex-col gap-4">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-10 w-full max-w-md" />
        <Skeleton className="h-40" />
      </LoadingBlock>
    );
  }
  if (load.state.status === "error") return <ErrorBox error={load.state.error} backHref="/announcements" onRetry={load.reload} />;
  const [a, users] = load.state.data;
  return <AnnouncementView a={a} users={users} />;
}

/** `inWindow`: in a window that already says its title (the Nodes map); `onGone`: where to go once it is removed, hidden or back in sight. */
export function AnnouncementView({ a, users, inWindow = false, onGone }: { a: Announcement; users: User[]; inWindow?: boolean; onGone?: () => void }) {
  const { tr, dateTime, num } = useFmt();
  const user = useUser();
  const toast = useToast();
  const router = useRouter();
  const [removing, setRemoving] = useState(false);
  const [editing, setEditing] = useState(false);
  usePageTitle(a.title);
  const people = new Map(users.map((u) => [u.id, u]));
  const author = people.get(a.author_id);
  const mine = canManageAnnouncement(user, a), editable = canEditAnnouncement(user, a);
  const seenLine = tr(`شاهده ${num(a.seen_count)} من ${num(a.audience_count)}`, `Seen by ${a.seen_count} of ${a.audience_count}`);

  // Opening the announcement is "seeing" it (once; the server ignores a second time).
  useEffect(() => {
    if (!a.seen) announcementsApi.markSeen(a.id);
  }, [a.id, a.seen]);

  const edit = editable && (
    <Button variant={inWindow ? undefined : "secondary"} size={inWindow ? undefined : "sm"} onClick={() => setEditing(true)}>
      <Pencil size={14} aria-hidden="true" />
      {tr("تعديل", "Edit")}
    </Button>
  );
  const remove = (
    <Button variant="secondary" size={inWindow ? undefined : "sm"} onClick={() => setRemoving(true)} className="text-danger">
      <Trash2 size={14} aria-hidden="true" />
      {tr("احذف الإعلان", "Remove")}
    </Button>
  );

  return (
    <div className={cn("flex flex-col gap-5", !inWindow && "page-col is-read")}>
      {!inWindow && (
        <nav aria-label={tr("مسار الصفحة", "Breadcrumb")} className="text-[13px] text-muted">
          <Link href="/announcements" className="hover:text-text hover:underline">
            {tr("الإعلانات", "Announcements")}
          </Link>
        </nav>
      )}

      <article className={cn("flex flex-col gap-4", !inWindow && "rounded-xl border border-line bg-card p-5")}>
        <div className="flex flex-col gap-2">
          {a.important && inWindow && (
            <p className="flex items-center gap-1.5 text-sm font-semibold text-danger">
              <Pin size={14} aria-hidden="true" />
              {tr("إعلان مهم", "Important")}
            </p>
          )}
          {a.important && !inWindow && (
            <span>
              <Pill tone="progress">
                <span className="flex items-center gap-1">
                  <Pin size={12} aria-hidden="true" />
                  {tr("مهم", "Important")}
                </span>
              </Pill>
            </span>
          )}
          {/* dir="auto": text people write takes its own direction, so Arabic reads right in the English site too. */}
          {!inWindow ? (
            <h1 dir="auto" className="text-2xl leading-snug font-semibold">
              <LinkedText text={a.title} />
            </h1>
          ) : (
            // The window's head has room for two lines: a longer title is whole here.
            a.title.length > 70 && (
              <p dir="auto" className="leading-snug font-semibold">
                <LinkedText text={a.title} />
              </p>
            )
          )}
          <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-muted">
            {author && <Avatar user={author} size="sm" />}
            {author ? <PersonName person={author} className="hover:text-text" /> : "-"}
            {/* Whole: on a narrow phone it goes to the next line, not half of it. */}
            <span className="whitespace-nowrap">
              <time dateTime={a.created_at}>{dateTime(a.created_at)}</time>
              {a.edited_at && <span title={dateTime(a.edited_at)}>{tr(" · عُدّل", " · edited")}</span>}
            </span>
          </p>
        </div>
        {a.body && (
          <p dir="auto" className="leading-relaxed whitespace-pre-wrap select-text">
            <LinkedText text={a.body} />
          </p>
        )}
        {inWindow ? (
          <WindowFoot>
            {edit}
            <HideAnnouncement a={a} onDone={onGone} />
            {mine && remove}
            {mine && <span className="ms-auto text-[13px] text-muted">{seenLine}</span>}
          </WindowFoot>
        ) : (
          <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
            {/* Opens the lists of who saw it and who didn't, below. */}
            {mine && (
              <a href="#reads" className="me-auto text-sm text-muted hover:text-text hover:underline">
                {seenLine}
              </a>
            )}
            {edit}
            <HideAnnouncement a={a} small />
            {mine && remove}
          </div>
        )}
      </article>

      {mine && <Reads id={a.id} people={people} inWindow={inWindow} />}

      {editable && <AnnouncementDialog open={editing} onClose={() => setEditing(false)} edit={a} />}
      <Dialog
        open={removing}
        onClose={() => setRemoving(false)}
        title={tr("حذف الإعلان", "Remove the announcement")}
        footer={
          <>
            <Button variant="secondary" onClick={() => setRemoving(false)}>
              {tr("إلغاء", "Cancel")}
            </Button>
            <Button
              className="bg-danger hover:bg-danger"
              onClick={async () => {
                try {
                  await announcementsApi.remove(a.id);
                  toast(tr("حُذف الإعلان.", "Announcement removed."));
                  if (onGone) onGone();
                  else router.replace("/announcements");
                } catch (e) {
                  toast(errorText(e, tr), "danger");
                  setRemoving(false);
                }
              }}
            >
              {tr("احذف", "Remove")}
            </Button>
          </>
        }
      >
        <p className="text-sm">{editable ? tr("يختفي الإعلان عند الجميع. لتصحيح خطأ، اضغط «تعديل» بدلاً من ذلك.", "It disappears for everyone. To fix a mistake, press “Edit” instead.") : tr("يختفي الإعلان عند الجميع. لتصحيح خطأ، احذفه وانشر إعلاناً جديداً.", "It disappears for everyone. To fix a mistake, remove it and post a new one.")}</p>
      </Dialog>
    </div>
  );
}

/** Who has seen it (with when) and who hasn't yet: the brief asks for both lists. */
function Reads({ id, people, inWindow }: { id: number; people: Map<number, User>; inWindow: boolean }) {
  const { tr, ago } = useFmt();
  const load = useLoad(() => announcementsApi.reads(id), [id]);
  if (!load.data) return load.state.status === "error" ? <ErrorBox error={load.state.error} onRetry={load.reload} /> : <Skeleton className="h-40 rounded-xl" />;
  const { seen, not_seen } = load.data;

  return (
    <div id="reads" className="grid scroll-mt-24 gap-4 sm:grid-cols-2">
      <ReadsBox title={tr("شاهدوه", "Seen")} param={inWindow ? null : "seen-page"} rows={seen.map((s) => ({ id: s.user_id, note: ago(s.at) }))} people={people} empty={tr("لم يشاهده أحد بعد.", "Nobody yet.")} />
      <ReadsBox title={tr("لم يشاهدوه بعد", "Not seen yet")} param={inWindow ? null : "unseen-page"} rows={not_seen.map((u) => ({ id: u }))} people={people} empty={tr("شاهده الجميع.", "Everyone has seen it.")} />
    </div>
  );
}

/** One of the two lists, in pages of its own (each with its own address key, as both sit on one page; none in a window). */
function ReadsBox({ title, param, rows, people, empty }: { title: string; param: string | null; rows: { id: number; note?: string }[]; people: Map<number, User>; empty: string }) {
  const { tr, lang } = useFmt();
  const nameOf = (u?: User) => (u ? (lang === "en" && u.name_en ? u.name_en : u.name) : "-");
  const { items, pager, top } = usePaged(rows, { label: tr(`صفحات «${title}»`, `"${title}" pages`), param });
  return (
    <section ref={top} aria-label={title} className="flex flex-col gap-2 rounded-xl border border-line bg-card p-4">
      <h2 className="font-semibold">
        {title} <span className="num text-sm font-normal text-muted">({rows.length})</span>
      </h2>
      {rows.length === 0 ? (
        <p className="text-sm text-faint">{empty}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((r) => {
            const u = people.get(r.id);
            return (
              // The whole row opens the person's performance, when this viewer may open it.
              <li key={r.id} className="relative flex items-center gap-2 text-sm">
                {u && <Avatar user={u} size="sm" />}
                {u ? <PersonName person={u} cover className="flex-1" /> : <span className="flex-1">{nameOf(u)}</span>}
                {r.note && <span className="text-xs text-faint">{r.note}</span>}
              </li>
            );
          })}
        </ul>
      )}
      {pager}
    </section>
  );
}
