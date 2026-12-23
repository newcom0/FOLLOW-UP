"use client";

import { useEffect } from "react";
import { announcementsApi } from "@/features/announcements";
import { chatApi, isMuted } from "@/features/chat";
import { usePoll } from "@/shared/lib/poll";
import { useLoad } from "@/shared/lib/use-load";

/** What waits to be read, by the section it is in: the number on its circle at home. */
export type News = Record<string, number>;

/** Asks for it while the home is open, and shows nothing itself. A muted chat keeps quiet here too. */
export function HomeNews({ onNews }: { onNews: (news: News) => void }) {
  const load = useLoad(async () => {
    const [chats, servers, posts] = await Promise.all([chatApi.conversations().catch(() => []), chatApi.servers().catch(() => []), announcementsApi.announcements().catch(() => [])]);
    const talks = chats.filter((c) => c.unread > 0 && !isMuted(c)).length + servers.filter((s) => s.channels.some((c) => c.unread > 0)).length;
    return { chat: talks, announcements: posts.filter((a) => !a.seen).length };
  });
  usePoll(load.reload, 30_000);
  // Told only when a number changed: the same answer every half minute must not set the map moving again.
  const { chat, announcements } = load.data ?? {};
  useEffect(() => {
    if (chat !== undefined && announcements !== undefined) onNews({ chat, announcements });
  }, [chat, announcements, onNews]);
  return null;
}
