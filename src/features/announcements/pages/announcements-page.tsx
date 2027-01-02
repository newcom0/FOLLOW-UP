import { Eye, EyeOff, Megaphone, Pin, Plus, Vote } from "lucide-react";
import { useState } from "react";
import Link from "next/link";
import { authApi } from "@/features/auth";
import { useFmt } from "@/shared/lib/i18n";
import { usePageTitle } from "@/shared/lib/page-title";
import { useQueryParam } from "@/shared/lib/query-param";
import { useUser } from "@/shared/lib/session";
import { useMay } from "@/shared/lib/site";
import { useLoad } from "@/shared/lib/use-load";
import { cn } from "@/shared/lib/utils";
import { Button, Empty, ErrorBox, LinkedText, LoadingBlock, Pill, Skeleton, PageHead, usePaged } from "@/shared/ui";
import { announcementsApi } from "../api";
import { MediaCover } from "../components/media-gallery";
import { HideOldDialog } from "../components/hide-old-dialog";
import { AnnouncementDialog } from "../components/announcement-dialog";
import { useHiddenAnnouncements } from "../hidden";
import { canHaveMedia, mediaNote } from "../media";
import { canHavePolls, pollNote, waitsForMyVote } from "../poll";
import { canManageAnnouncement, canPostAnnouncements, postsByOwnRight } from "../rules";
import type { Announcement } from "../types";

const NONE: Announcement[] = [];
const TABS = ["all", "hidden"] as const;

/**
 * The company's announcements: important ones pinned first, then the newest. Unseen ones are marked "new". The old ones can
 * be put out of one's own sight, all together after a question; they wait under "Hidden" (Yasser, 2 January 2027).
 */
export function AnnouncementsPage() {
  const { tr, lang, ago, num } = useFmt();
  usePageTitle(tr("الإعلانات", "Announcements"));
  const user = useUser();
  // A custom role (advanced settings) may have "post an announcement" switched off.
  const may = useMay();
  const load = useLoad(() => Promise.all([announcementsApi.announcements(), authApi.users()]));
  const [posting, setPosting] = useState(false);
  const [tab, setTab] = useQueryParam<(typeof TABS)[number]>("tab", "all", TABS);
  const [asking, setAsking] = useState(false);
  const { seen, away, old, hide, show } = useHiddenAnnouncements(load.data?.[0] ?? NONE);
  const shown = tab === "hidden" ? away : seen;
  // In pages of 12 cards (the pinned ones come first, so they stay on page 1).
  const { items, pager, top } = usePaged(shown, { label: tr("صفحات الإعلانات", "Announcement pages"), size: 12, resetOn: tab });
  return (
    <div className="page-col is-read flex flex-col gap-5">
      <PageHead title={tr("الإعلانات", "Announcements")} note={tr("ما تنشره الإدارة لكل الشركة، المهم أولاً.", "What the management posts to the whole company, the important ones first.")}>
        {canPostAnnouncements(user) && (postsByOwnRight(user) || may(user, "post_announcement")) && (
          <Button pill onClick={() => setPosting(true)}>
            <Plus size={16} aria-hidden="true" />
            {tr("إعلان جديد", "New announcement")}
          </Button>
        )}
      </PageHead>

      {load.state.status === "loading" && (
        <LoadingBlock className="flex flex-col gap-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-28 rounded-xl" />
          ))}
        </LoadingBlock>
      )}
      {load.state.status === "error" && <ErrorBox error={load.state.error} onRetry={load.reload} />}

      {load.data &&
        (load.data[0].length === 0 ? (
          <Empty title={tr("لا توجد إعلانات بعد", "No announcements yet")} body={tr("تظهر هنا إعلانات الإدارة لكل الشركة.", "The management's announcements to everyone show here.")} />
        ) : (
          <>
          {(away.length > 0 || old.length > 0 || tab === "hidden") && (
            <div className="flex flex-wrap items-center gap-2">
              {(away.length > 0 || tab === "hidden") && (
                <div role="tablist" aria-label={tr("اعرض", "Show")} className="flex gap-1 rounded-full bg-chip p-1">
                  {(
                    [
                      { key: "all", ar: "الإعلانات", en: "Announcements", icon: Megaphone, n: seen.length },
                      { key: "hidden", ar: "المخفية", en: "Hidden", icon: EyeOff, n: away.length },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.key}
                      type="button"
                      role="tab"
                      aria-selected={tab === t.key}
                      onClick={() => setTab(t.key)}
                      className={cn("flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-sm whitespace-nowrap", tab === t.key ? "bg-card font-semibold shadow-card" : "text-muted hover:text-text")}
                    >
                      <t.icon size={14} aria-hidden="true" />
                      {tr(t.ar, t.en)}
                      <span className="num text-muted">{num(t.n)}</span>
                    </button>
                  ))}
                </div>
              )}
              {tab === "all" && old.length > 0 && (
                <Button variant="secondary" size="sm" pill onClick={() => setAsking(true)}>
                  <EyeOff size={14} aria-hidden="true" />
                  {tr(`أخفِ القديمة (${num(old.length)})`, `Hide the old ones (${old.length})`)}
                </Button>
              )}
              {tab === "hidden" && away.length > 0 && (
                <Button variant="secondary" size="sm" pill onClick={() => show(away)}>
                  <Eye size={14} aria-hidden="true" />
                  {tr("أظهرها كلها", "Show them all")}
                </Button>
              )}
            </div>
          )}
          {shown.length === 0 &&
            (tab === "hidden" ? (
              <Empty title={tr("لا إعلانات مخفية", "Nothing is hidden")} body={tr("ما تخفيه من الإعلانات القديمة تجده هنا.", "The old announcements you hide are kept here.")} />
            ) : (
              <Empty title={tr("كل الإعلانات مخفية", "All announcements are hidden")} body={tr("تجدها في «المخفية».", "They are in “Hidden”.")} />
            ))}
          <ul ref={top} className="flex flex-col gap-3">
            {items.map((a) => {
              const author = load.data?.[1].find((u) => u.id === a.author_id);
              return (
                <li
                  key={a.id}
                  className={cn("relative flex items-start gap-3 rounded-xl border bg-card p-4 transition-colors hover:border-accent", a.important ? "border-accent/40" : "border-line")}
                >
                  <div className="flex min-w-0 flex-1 flex-col gap-2">
                    {/* The link covers the card (click anywhere opens the announcement); web addresses in its text sit above it. */}
                    <Link href={`/announcements/${a.id}`} className="flex flex-wrap items-center gap-2 after:absolute after:inset-0 after:rounded-xl">
                      {a.important && (
                        <Pill tone="progress">
                          <span className="flex items-center gap-1">
                            <Pin size={12} aria-hidden="true" />
                            {tr("مهم", "Important")}
                          </span>
                        </Pill>
                      )}
                      {!a.seen && <Pill tone="blocked">{tr("جديد", "New")}</Pill>}
                      <span dir="auto" className={cn("text-base", a.seen ? "font-medium" : "font-semibold")}>
                        {a.title}
                      </span>
                    </Link>
                    {a.body && (
                      <p dir="auto" className="line-clamp-2 text-sm text-muted">
                        <LinkedText text={a.body} linkClassName="relative z-10" />
                      </p>
                    )}
                    <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-faint">
                      <span className="flex items-center gap-1">
                        <Megaphone size={12} aria-hidden="true" />
                        {author ? (lang === "en" && author.name_en ? author.name_en : author.name) : "-"} · {ago(a.created_at)}
                        {a.edited_at && tr(" · عُدّل", " · edited")}
                      </span>
                      {a.poll && (
                        <span className={cn("flex items-center gap-1", waitsForMyVote(a) && "font-semibold text-text")}>
                          <Vote size={12} aria-hidden="true" />
                          {pollNote(a, tr)}
                        </span>
                      )}
                      {canManageAnnouncement(user, a) && (
                        <span>{tr(`شاهده ${num(a.seen_count)} من ${num(a.audience_count)}`, `Seen by ${a.seen_count} of ${a.audience_count}`)}</span>
                      )}
                      {!!a.media?.length && <span className="sr-only">{mediaNote(a, tr)}</span>}
                    </span>
                  </div>
                  {!!a.media?.length && <MediaCover media={a.media} />}
                </li>
              );
            })}
          </ul>
          {pager}
          </>
        ))}

      <AnnouncementDialog open={posting} onClose={() => setPosting(false)} polls={canHavePolls(load.data?.[0] ?? NONE)} media={canHaveMedia(load.data?.[0] ?? NONE)} />
      <HideOldDialog open={asking} onClose={() => setAsking(false)} old={old} hide={hide} />
    </div>
  );
}
