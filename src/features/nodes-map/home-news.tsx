"use client";

import { useEffect } from "react";
import { announcementsApi } from "@/features/announcements";
import { chatApi, isMuted } from "@/features/chat";
import { canUseCeoInbox, monitoringApi, waitsForCeo } from "@/features/monitoring";
import { countsOf, firstDay, overviewApi } from "@/features/overview";
import { usePoll } from "@/shared/lib/poll";
import { useUser } from "@/shared/lib/session";
import { useLoad } from "@/shared/lib/use-load";

/**
 * What waits, by the section it is in: the number on its circle at home. `inbox`: the requests the CEO has not answered
 * (Yasser, 31 December 2026). `done`, `updated`: the overview's (countsOf).
 */
export type News = Record<string, number>;

/** Asks for it while the home is open, and shows nothing itself. A muted chat keeps quiet here too. */
export function HomeNews({ onNews, overview }: { onNews: (news: News) => void; overview: boolean }) {
  const ceo = canUseCeoInbox(useUser());
  const load = useLoad(async () => {
    const [chats, servers, posts, notes, week] = await Promise.all([chatApi.conversations().catch(() => []), chatApi.servers().catch(() => []), announcementsApi.announcements().catch(() => []), ceo ? monitoringApi.inbox().catch(() => []) : [], overview ? overviewApi.since(firstDay()).catch(() => null) : null]);
    const talks = chats.filter((c) => c.unread > 0 && !isMuted(c)).length + servers.filter((s) => s.channels.some((c) => c.unread > 0)).length;
    const { done, updated } = countsOf(week?.happenings, null);
    return { chat: talks, announcements: posts.filter((a) => !a.seen).length, inbox: notes.filter(waitsForCeo).length, done, updated };
  }, [overview, ceo]);
  usePoll(load.reload, 30_000);
  // Told only when a number changed: the same answer every half minute must not set the map moving again.
  const { chat, announcements, inbox, done, updated } = load.data ?? {};
  useEffect(() => {
    if (chat !== undefined && announcements !== undefined && inbox !== undefined) onNews({ chat, announcements, inbox, ...(done !== undefined && updated !== undefined ? { done, updated } : {}) });
  }, [chat, announcements, inbox, done, updated, onNews]);
  return null;
}
