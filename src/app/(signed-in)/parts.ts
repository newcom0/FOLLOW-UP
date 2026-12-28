"use client";

// The parts of the signed-in site that nobody sees on arrival: files of their own, downloaded a moment after the page is
// there, so the first page is ready sooner.
import { lazyPart } from "@/shared/lib/lazy-part";

/** What listens in the background, and what may open by itself. */
export const Background = lazyPart(() => import("./background").then((m) => m.Background));
/** What the account menu opens. */
export const ProfileDialog = lazyPart(() => import("@/features/profile").then((m) => m.ProfileDialog));
/** Anyone's profile, over the page one is on. */
export const MemberWindow = lazyPart(() => import("@/features/profile").then((m) => m.MemberWindow));
export const StatusMenu = lazyPart(() => import("@/features/presence").then((m) => m.StatusMenu));
