import { BarChart3, Images, MessagesSquare, UserRound } from "lucide-react";
import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { User } from "@/shared/api/types";
import { canStartDirect, personHref } from "@/shared/lib/access";
import { useFmt } from "@/shared/lib/i18n";
import { useManagedProjects } from "@/shared/lib/managed-projects";
import { profileHref } from "@/shared/lib/people";
import { useUser } from "@/shared/lib/session";
import { roleName } from "@/shared/lib/site";
import { isSpecial } from "@/shared/lib/special";
import { Avatar, CopyPictureButton, Emoji, PresenceLine, ProfileBanner, SpecialBadge, TodayLine } from "@/shared/ui";
import { useStartDirect } from "./use-start-direct";

type Open = (person: User, from: HTMLElement) => void;

const CardContext = createContext<Open | null>(null);

/** Opens a person's card next to what was pressed, inside the chat. Null outside it (then names keep their old link). */
export const usePersonCard = () => useContext(CardContext);

const WIDTH = 300;

/**
 * Like Discord: pressing a person's name or picture in the chat opens their card next to it (Yasser, 14 December
 * 2026): a special member's banner and badge, their job and role, and what to do next: a private chat with them, what
 * they shared in this chat, their full profile, and their performance page (when you may open it). Escape, a click
 * outside, or scrolling closes it; focus goes back. `direct`: this is the private chat with them already.
 */
export function PersonCardProvider({ onShowFrom, direct, children }: { onShowFrom?: (id: number) => void; direct?: boolean; children: React.ReactNode }) {
  const [card, setCard] = useState<{ person: User; from: HTMLElement } | null>(null);
  const open = useCallback<Open>((person, from) => setCard((c) => (c?.person.id === person.id && c.from === from ? null : { person, from })), []);
  const close = useCallback((focusBack: boolean) => {
    setCard((c) => {
      if (focusBack) c?.from.focus();
      return null;
    });
  }, []);
  return (
    <CardContext.Provider value={open}>
      {children}
      {card && <PersonCard key={card.person.id} person={card.person} from={card.from} direct={direct} onShowFrom={onShowFrom} onClose={close} />}
    </CardContext.Provider>
  );
}

function PersonCard({
  person,
  from,
  direct,
  onShowFrom,
  onClose,
}: {
  person: User;
  from: HTMLElement;
  direct?: boolean;
  onShowFrom?: (id: number) => void;
  onClose: (focusBack: boolean) => void;
}) {
  const { tr, lang } = useFmt();
  const viewer = useUser();
  const managed = useManagedProjects();
  const box = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const [place, setPlace] = useState<{ top: number; left: number } | null>(null);
  const name = lang === "en" && person.name_en ? person.name_en : person.name;
  const href = personHref(viewer, person, managed);
  const special = isSpecial(person);
  const { start, busy } = useStartDirect(() => onClose(false));
  const writes = !direct && person.id !== viewer.id && person.active && canStartDirect(viewer, person);

  // Next to what was pressed: below it (above when there is no room), on its reading side, kept inside the window.
  const put = useCallback(() => {
    const r = from.getBoundingClientRect();
    const h = box.current?.offsetHeight ?? 320;
    const rtl = document.documentElement.dir === "rtl";
    const left = Math.min(window.innerWidth - WIDTH - 8, Math.max(8, rtl ? r.right - WIDTH : r.left));
    const below = r.bottom + 8 + h <= window.innerHeight;
    const top = below ? r.bottom + 8 : Math.max(8, r.top - 8 - h);
    setPlace({ top, left });
  }, [from]);
  useLayoutEffect(() => {
    put();
    box.current?.focus();
  }, [put]);

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!box.current?.contains(t) && !from.contains(t)) onClose(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault(); // this card only, not the window under it
      onClose(true);
    };
    // The list scrolling moves the name away from the card: close it. Not in its first moment: a chat still sliding to
    // its newest message would close it as it opens, so the card goes with the name.
    const openedAt = performance.now();
    const onScroll = (e: Event) => {
      if (box.current?.contains(e.target as Node)) return;
      if (e.type === "scroll" && performance.now() - openedAt < 700) put();
      else onClose(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onScroll);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onScroll);
    };
  }, [from, onClose, put]);

  return createPortal(
    <div
      ref={box}
      role="dialog"
      aria-labelledby={titleId}
      tabIndex={-1}
      style={{
        width: WIDTH,
        top: place?.top ?? -9999,
        left: place?.left ?? -9999,
      }}
      className="fixed z-50 overflow-hidden rounded-2xl border border-line bg-pop shadow-[0_18px_50px_-12px_rgba(0,0,0,0.45)] menu-pop outline-none"
    >
      <ProfileBanner person={person} className="h-[100px]" copyable />
      <div className="relative px-4 pb-4">
        <div className="-mt-9 flex items-end justify-between">
          <div className="group relative">
            <Avatar user={person} size="xl" className="size-[72px] text-2xl ring-[5px] ring-card" presence />
            {/* Their picture can be copied (19 December 2026: pictures can be copied everywhere). */}
            {person.avatar_url && (
              <CopyPictureButton url={person.avatar_url} name={tr(`صورة ${person.name}`, `${person.name_en ?? person.name}'s picture`)} className="absolute -end-1 -bottom-1 size-7 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100" />
            )}
          </div>
          {special && (
            <span className="mb-1 inline-flex items-center gap-1 rounded-full bg-accent px-2 py-0.5 text-[11px] font-bold text-on-accent">
              <Emoji emoji="💎" className="size-3" />
              {tr("عضو مميّز", "Special member")}
            </span>
          )}
        </div>
        <div className="mt-2 rounded-xl bg-card-2 p-3">
          <h2 id={titleId} className="flex items-center gap-1.5 text-base font-bold">
            <span dir="auto" className="truncate">
              {name}
            </span>
            <SpecialBadge person={person} />
          </h2>
          {person.title && (
            <p dir="auto" className="text-sm text-muted">
              {person.title}
            </p>
          )}
          <PresenceLine id={person.id} className="mt-1" />
          <TodayLine id={person.id} className="mt-1" />
          <p className="mt-2 border-t border-line pt-2 text-xs">
            <span className="font-semibold text-muted">{tr("الدور", "Role")}</span>
            <span className="ms-2 inline-flex rounded-md bg-chip px-1.5 py-0.5 font-medium">{roleName(person, lang)}</span>
          </p>
          <div className="mt-3 flex flex-col gap-1.5">
            {writes && (
              <button type="button" disabled={busy !== undefined} onClick={() => void start(person.id)} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-start text-sm font-medium transition-colors hover:bg-chip disabled:opacity-60">
                <MessagesSquare size={15} aria-hidden="true" className="text-muted" />
                {tr("محادثة خاصة", "Private chat")}
              </button>
            )}
            {onShowFrom && (
              <button
                type="button"
                onClick={() => {
                  onClose(false);
                  onShowFrom(person.id);
                }}
                className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-start text-sm font-medium transition-colors hover:bg-chip"
              >
                <Images size={15} aria-hidden="true" className="text-muted" />
                {tr("ما شاركه في هذه المحادثة", "What they shared in this chat")}
              </button>
            )}
            {!person.deleted_at && (
              <Link href={profileHref(person.id)} onClick={() => onClose(false)} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-medium transition-colors hover:bg-chip">
                <UserRound size={15} aria-hidden="true" className="text-muted" />
                {tr("الملف الشخصي كاملاً", "Full profile")}
              </Link>
            )}
            {href && (
              <Link href={href} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-medium transition-colors hover:bg-chip">
                <BarChart3 size={15} aria-hidden="true" className="text-muted" />
                {tr("صفحة أدائه", "Their performance page")}
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** A name or picture in the chat that opens the person's card (or `fallback` outside a card provider). */
export function PersonCardButton({
  person,
  label,
  className,
  children,
  fallback,
}: {
  person: User;
  label?: string;
  className?: string;
  children: React.ReactNode;
  fallback: React.ReactNode;
}) {
  const open = usePersonCard();
  const { tr, lang } = useFmt();
  const name = useMemo(() => (lang === "en" && person.name_en ? person.name_en : person.name), [lang, person]);
  if (!open) return <>{fallback}</>;
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-label={label ?? tr(`بطاقة ${name}`, `${name}'s card`)}
      onClick={(e) => open(person, e.currentTarget)}
      className={className}
    >
      {children}
    </button>
  );
}
