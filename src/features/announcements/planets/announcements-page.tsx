import { Megaphone, Pin, Plus } from "lucide-react";
import { useState } from "react";
import Link from "next/link";
import { authApi } from "@/features/auth";
import { useFmt } from "@/shared/lib/i18n";
import { usePageTitle } from "@/shared/lib/page-title";
import { useUser } from "@/shared/lib/session";
import { useMay } from "@/shared/lib/site";
import { useLoad } from "@/shared/lib/use-load";
import { cn } from "@/shared/lib/utils";
import { Button, EmojiText, Empty, ErrorBox, LoadingBlock, Pill, Skeleton, useGalaxyMoons, usePaged, useMoonsHomeless } from "@/shared/ui";
import { announcementsApi } from "../api";
import { NewAnnouncementDialog } from "../components/new-announcement-dialog";
import { canManageAnnouncement, canPostAnnouncements, postsByOwnRight } from "../rules";

/** The company's announcements: important ones pinned first, then the newest. Unseen ones are marked "new". */
export function AnnouncementsPage() {
  const { tr, lang, ago, num } = useFmt();
  usePageTitle(tr("الإعلانات", "Announcements"));
  const user = useUser();
  // A custom role (advanced settings) may have "post an announcement" switched off.
  const may = useMay();
  const load = useLoad(() => Promise.all([announcementsApi.announcements(), authApi.users()]));
  const [posting, setPosting] = useState(false);
  // In pages of 12 cards (the pinned ones come first, so they stay on page 1).
  const { items, pager, top } = usePaged(load.data?.[0] ?? [], { label: tr("صفحات الإعلانات", "Announcement pages"), size: 12 });
  // The announcements are the small planets round their planet, and on a wide screen the page itself (Yasser,
  // 17 December 2026): the important ones in the accent's colour, "new" beside the ones you haven't seen, the first
  // words and who posted it on the mouse.
  const homeless = useMoonsHomeless();
  // The announcements are planets round their planet; with no planet on this person's map, the page's own list.
  const sky = (load.data?.[0] ?? []).length > 0 && !homeless;
  useGalaxyMoons(
    load.data
      ? {
          label: tr("الإعلانات", "Announcements"),
          fill: sky,
          // The moons are the page on screen too, like the phone's cards (every list in pages).
          moons: items.map((a) => {
            const author = load.data![1].find((u) => u.id === a.author_id);
            const note = [a.important ? tr("مهم", "Important") : "", !a.seen ? tr("جديد", "New") : "", ago(a.created_at)].filter(Boolean).join(" · ");
            const words = a.body.replace(/\s+/g, " ").trim();
            const lines = [
              ...(words ? [words.length > 90 ? `${words.slice(0, 90)}…` : words] : []),
              ...(author ? [tr(`من ${author.name}`, `From ${author.name_en || author.name}`)] : []),
              ...(canManageAnnouncement(user, a) ? [tr(`شاهده ${num(a.seen_count)} من ${num(a.audience_count)}`, `Seen by ${a.seen_count} of ${a.audience_count}`)] : []),
            ];
            return {
              key: String(a.id),
              label: a.title,
              href: `/announcements/${a.id}`,
              tone: a.important ? 1 : 4,
              weight: (a.important ? 0.6 : 0.25) + (a.seen ? 0 : 0.4),
              note,
              card: {
                kicker: tr("إعلان", "Announcement"),
                chips: [...(a.important ? [{ text: tr("مهم", "Important"), tone: "warn" as const }] : []), ...(!a.seen ? [{ text: tr("جديد", "New"), tone: "info" as const }] : [])],
                ...(canManageAnnouncement(user, a) && a.audience_count > 0
                  ? { progress: { value: a.seen_count / a.audience_count, label: tr(`شاهده ${num(a.seen_count)} من ${num(a.audience_count)}`, `Seen by ${a.seen_count} of ${a.audience_count}`) } }
                  : {}),
                rows: [...(author ? [{ label: tr("من", "From"), value: lang === "en" && author.name_en ? author.name_en : author.name }] : []), { label: tr("نُشر", "Posted"), value: ago(a.created_at) }],
                text: words ? (words.length > 220 ? `${words.slice(0, 220)}…` : words) : undefined,
              },
              hint: ` ${note}. ${lines.join(". ")}`,
            };
          }),
        }
      : null,
  );

  return (
    <div className={cn("mx-auto flex w-full max-w-3xl flex-col gap-5", sky && "sky-page")}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className={cn("text-2xl font-semibold", sky && "md:sr-only")}>{tr("الإعلانات", "Announcements")}</h1>
        {canPostAnnouncements(user) && (postsByOwnRight(user) || may(user, "post_announcement")) && (
          <span className="sky-dock">
          <Button pill onClick={() => setPosting(true)}>
            <Plus size={16} aria-hidden="true" />
            {tr("إعلان جديد", "New announcement")}
          </Button>
          </span>
        )}
      </div>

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
          <ul ref={top} className="sky-only-phone flex flex-col gap-3">
            {items.map((a) => {
              const author = load.data?.[1].find((u) => u.id === a.author_id);
              return (
                <li key={a.id}>
                  {/* The whole card opens the announcement (click anywhere). */}
                  <Link
                    href={`/announcements/${a.id}`}
                    className={cn(
                      "flex flex-col gap-2 rounded-xl border bg-card p-4 transition-colors hover:border-accent",
                      a.important ? "border-accent/40" : "border-line",
                    )}
                  >
                    <span className="flex flex-wrap items-center gap-2">
                      {a.important && (
                        <Pill tone="progress">
                          <Pin size={12} aria-hidden="true" />
                          {tr("مهم", "Important")}
                        </Pill>
                      )}
                      {!a.seen && <Pill tone="blocked">{tr("جديد", "New")}</Pill>}
                      <span dir="auto" className={cn("text-base", a.seen ? "font-medium" : "font-semibold")}>
                        {a.title}
                      </span>
                    </span>
                    {a.body && (
                      <span dir="auto" className="line-clamp-2 text-sm text-muted">
                        <EmojiText text={a.body} />
                      </span>
                    )}
                    <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-faint">
                      <span className="flex items-center gap-1">
                        <Megaphone size={12} aria-hidden="true" />
                        {author ? (lang === "en" && author.name_en ? author.name_en : author.name) : "-"} · {ago(a.created_at)}
                      </span>
                      {canManageAnnouncement(user, a) && (
                        <span>{tr(`شاهده ${num(a.seen_count)} من ${num(a.audience_count)}`, `Seen by ${a.seen_count} of ${a.audience_count}`)}</span>
                      )}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
          <div className="sky-pager">{pager}</div>
          </>
        ))}

      <NewAnnouncementDialog open={posting} onClose={() => setPosting(false)} />
    </div>
  );
}
