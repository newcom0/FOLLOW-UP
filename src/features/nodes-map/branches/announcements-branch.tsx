"use client";

import { Eye, EyeOff } from "lucide-react";
import { useMemo } from "react";
import { type Announcement, announcementsApi, AnnouncementView, canHaveMedia, canHavePolls, canPostAnnouncements, HideOldDialog, AnnouncementDialog, postsByOwnRight, useHiddenAnnouncements } from "@/features/announcements";
import { authApi } from "@/features/auth";
import { arN, enN, W } from "@/shared/lib/count-words";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { useMay } from "@/shared/lib/site";
import { useLoad } from "@/shared/lib/use-load";
import { MapWindow, NearNode, type MapLevel, type MapNode } from "@/shared/ui";
import { announcementHref, announcementNode, announcementOrder } from "../announcements";
import { useAsked, useLevels, useMap, type BranchProps } from "../map-context";
import { Missing } from "../missing";

const ALL = "/announcements";
const HIDDEN = `${ALL}?tab=hidden`;
const NONE: Announcement[] = [];

/**
 * The company's announcements on the map, the unread ones first; an open one is read in a window beside its node. The old
 * ones can be put away, after a question: they wait behind a node of their own (Yasser, 2 January 2027).
 */
export function AnnouncementsBranch({ node }: BranchProps) {
  const { here, go } = useMap();
  const f = useFmt();
  const { tr } = f;
  const user = useUser();
  const may = useMay();
  const load = useLoad(async () => {
    const [list, users] = await Promise.all([announcementsApi.announcements(), authApi.users()]);
    return { list, users, people: new Map(users.map((u) => [u.id, u])) };
  });
  const id = Number(/^\/announcements\/(\d+)/.exec(here.path)?.[1]) || null;
  const inHidden = here.query.get("tab") === "hidden";
  const back = inHidden ? HIDDEN : ALL;
  const [asked, setAsked] = useAsked<"new" | "hide">();
  const mayPost = canPostAnnouncements(user) && (postsByOwnRight(user) || may(user, "post_announcement"));
  const data = load.data;
  const open = id ? data?.list.find((a) => a.id === id) : undefined;
  const { seen, away, old, hide, show } = useHiddenAnnouncements(data?.list ?? NONE);

  const levels = useMemo<MapLevel[]>(() => {
    const count = (n: number) => tr(arN(n, W.announcement), enN(n, W.announcement));
    const nodes: MapNode[] = data ? announcementOrder(seen).map((a) => announcementNode(a, data.people, user, f)) : [];
    if (old.length) nodes.push({ key: "hide-old", label: tr("أخفِ القديمة", "Hide the old ones"), note: count(old.length), weight: 0.2, face: <EyeOff />, keep: true, press: () => setAsked("hide") });
    const hiddenBox: MapNode = { key: "hidden", label: tr("المخفية", "Hidden"), href: HIDDEN, note: away.length ? count(away.length) : tr("لا شيء", "Nothing"), weight: 0.2, face: <EyeOff />, look: "done", keep: true };
    if (away.length || inHidden) nodes.push(hiddenBox);
    if (mayPost && data) nodes.push({ key: "new-announcement", label: tr("إعلان جديد", "New announcement"), note: tr("يصل إلى كل الشركة", "Goes to everyone"), weight: 0.3, look: "add", keep: true, press: () => setAsked("new") });
    const first: MapLevel = {
      node: { ...node, href: ALL },
      nodes,
      state: load.state.status,
      retry: load.reload,
      empty: away.length ? tr("كل الإعلانات في «المخفية».", "All the announcements are in “Hidden”.") : mayPost ? tr("لا إعلانات بعد. انشر أول إعلان.", "No announcements yet. Post the first one.") : tr("لا إعلانات بعد.", "No announcements yet."),
    };
    const path = [first];
    if (inHidden) {
      const put = data ? announcementOrder(away).map((a): MapNode => ({ ...announcementNode(a, data.people, user, f), href: `${announcementHref(a.id)}?tab=hidden`, weight: 0.3 })) : [];
      const showAll = () => {
        show(away);
        go(ALL);
      };
      if (away.length) put.push({ key: "show-all", label: tr("أظهرها كلها", "Show them all"), weight: 0.35, face: <Eye />, keep: true, press: showAll });
      path.push({ node: hiddenBox, nodes: put, state: load.state.status, retry: load.reload, empty: tr("لا إعلانات مخفية.", "Nothing is hidden.") });
    }
    // Open, it is one circle like the others: what it says is in its window.
    if (open && data) path.push({ node: { ...announcementNode(open, data.people, user, f), look: undefined, ring: undefined }, nodes: [], state: "ready" });
    return path;
  }, [data, seen, away, old, show, load.state.status, load.reload, node, f, tr, user, mayPost, open, inHidden, go, setAsked]);
  useLevels(1, levels);

  return (
    <>
      {open && data && (
        <MapWindow key={open.id} title={open.title} onClose={() => go(back)}>
          <AnnouncementView a={open} users={data.users} inWindow onGone={() => go(back)} />
        </MapWindow>
      )}
      {id && data && !open && (
        <Missing depth={inHidden ? 3 : 2} key={id} id={`a${id}`} label={tr("الإعلان", "The announcement")} check={() => announcementsApi.announcements()}>
          {tr("لم يُعثر على الإعلان. ربما حُذف.", "Announcement not found. It may have been removed.")}
        </Missing>
      )}
      <NearNode node="hide-old">
        <HideOldDialog open={asked === "hide"} onClose={() => setAsked(null)} old={old} hide={hide} />
      </NearNode>
      {mayPost && (
        <NearNode node="new-announcement">
          <AnnouncementDialog open={asked === "new"} onClose={() => setAsked(null)} onCreated={(a) => go(announcementHref(a.id))} polls={canHavePolls(data?.list ?? NONE)} media={canHaveMedia(data?.list ?? NONE)} />
        </NearNode>
      )}
    </>
  );
}
