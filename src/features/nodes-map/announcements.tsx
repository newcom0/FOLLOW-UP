// The company's announcements as nodes of the map. Plain functions (tests/unit/nodes-map-announcements.test.ts).
import { Megaphone } from "lucide-react";
import { canManageAnnouncement, mediaNote, pictureOf, pollNote, waitsForMyVote, type Announcement } from "@/features/announcements";
import type { User } from "@/shared/api/types";
import type { Fmt } from "@/shared/lib/format";
import type { MapNode } from "@/shared/ui";
import { nameOf } from "./faces";
import { hear } from "./words";

export const announcementHref = (id: number) => `/announcements/${id}`;

/**
 * A new one is big, one already read is grey, unless its poll still waits for this person's vote; an important one has the
 * red point until it is read. Who runs it sees how many have read it.
 */
export function announcementNode(a: Announcement, people: Map<number, User>, me: Pick<User, "id" | "role">, f: Fmt): MapNode {
  const { tr } = f;
  const author = people.get(a.author_id);
  const when = f.ago(a.created_at);
  const mine = canManageAnnouncement(me, a);
  const poll = pollNote(a, tr), asks = waitsForMyVote(a);
  const media = mediaNote(a, tr), picture = pictureOf(a);
  return {
    key: `a${a.id}`,
    label: a.title,
    href: announcementHref(a.id),
    note: [!a.seen && tr("جديد", "New"), when, poll].filter(Boolean).join(tr("، ", ", ")),
    weight: a.seen ? (a.important || asks ? 0.45 : 0.3) : a.important ? 1 : 0.75,
    // Its own picture fills its circle, like a person's.
    face: picture ? (
      <span className="nd-person">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={picture.url} alt="" draggable={false} loading="lazy" decoding="async" />
      </span>
    ) : (
      <Megaphone />
    ),
    photo: !!picture || undefined,
    look: a.seen && !asks ? "done" : undefined,
    alert: a.important && !a.seen,
    ring: mine && !a.seen && a.audience_count ? a.seen_count / a.audience_count : undefined,
    more: [...(author ? [{ label: tr("من", "By"), value: nameOf(author, f.lang) }] : []), ...(mine ? [{ label: tr("شاهده", "Seen by"), value: `${a.seen_count}/${a.audience_count}` }] : []), ...(a.poll ? [{ label: tr("صوّت", "Voted"), value: `${a.poll.voters}/${a.audience_count}` }] : []), ...(media ? [{ label: tr("معه", "With"), value: media }] : [])],
    hint: hear(f, a.important && tr("مهم", "Important"), author && nameOf(author, f.lang)),
  };
}

/** Not read yet first, then those that wait for a vote, the important ones before the others, then the newest. */
export const announcementOrder = (list: Announcement[]) =>
  [...list].sort((a, b) => Number(a.seen) - Number(b.seen) || Number(waitsForMyVote(b)) - Number(waitsForMyVote(a)) || Number(b.important) - Number(a.important) || b.created_at.localeCompare(a.created_at));
