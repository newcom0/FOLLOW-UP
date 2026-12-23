"use client";

import { useMemo } from "react";
import { announcementsApi, AnnouncementView, canPostAnnouncements, NewAnnouncementDialog, postsByOwnRight } from "@/features/announcements";
import { authApi } from "@/features/auth";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { useMay } from "@/shared/lib/site";
import { useLoad } from "@/shared/lib/use-load";
import { MapWindow, NearNode, type MapLevel, type MapNode } from "@/shared/ui";
import { announcementHref, announcementNode, announcementOrder } from "../announcements";
import { useAsked, useLevels, useMap, type BranchProps } from "../map-context";
import { Missing } from "../missing";

/** The company's announcements on the map, the unread ones first; an open one is read in a window beside its node. */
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
  const [asked, setAsked] = useAsked<"new">();
  const mayPost = canPostAnnouncements(user) && (postsByOwnRight(user) || may(user, "post_announcement"));
  const data = load.data;
  const open = id ? data?.list.find((a) => a.id === id) : undefined;

  const levels = useMemo<MapLevel[]>(() => {
    const nodes: MapNode[] = data ? announcementOrder(data.list).map((a) => announcementNode(a, data.people, user, f)) : [];
    if (mayPost && data) nodes.push({ key: "new-announcement", label: tr("إعلان جديد", "New announcement"), note: tr("يصل إلى كل الشركة", "Goes to everyone"), weight: 0.3, look: "add", keep: true, press: () => setAsked("new") });
    const first: MapLevel = {
      node: { ...node, href: "/announcements" },
      nodes,
      state: load.state.status,
      retry: load.reload,
      empty: mayPost ? tr("لا إعلانات بعد. انشر أول إعلان.", "No announcements yet. Post the first one.") : tr("لا إعلانات بعد.", "No announcements yet."),
    };
    // Open, it is one circle like the others: what it says is in its window.
    return open && data ? [first, { node: { ...announcementNode(open, data.people, user, f), look: undefined, ring: undefined }, nodes: [], state: "ready" }] : [first];
  }, [data, load.state.status, load.reload, node, f, tr, user, mayPost, open, setAsked]);
  useLevels(1, levels);

  return (
    <>
      {open && data && (
        <MapWindow key={open.id} title={open.title} onClose={() => go("/announcements")}>
          <AnnouncementView a={open} users={data.users} inWindow onRemoved={() => go("/announcements")} />
        </MapWindow>
      )}
      {id && data && !open && (
        <Missing key={id} id={`a${id}`} label={tr("الإعلان", "The announcement")} check={() => announcementsApi.announcements()}>
          {tr("لم يُعثر على الإعلان. ربما حُذف.", "Announcement not found. It may have been removed.")}
        </Missing>
      )}
      {mayPost && (
        <NearNode node="new-announcement">
          <NewAnnouncementDialog open={asked === "new"} onClose={() => setAsked(null)} onCreated={(a) => go(announcementHref(a.id))} />
        </NearNode>
      )}
    </>
  );
}
