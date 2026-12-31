import { Keyboard, Languages, LogOut, Plug, RotateCcw, ScrollText, ServerCog, ShieldCheck, SlidersHorizontal, TrendingUp, UserRound, UsersRound, Zap, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { Avatar, MeHead, MenuChoice, MenuRow } from "@/shared/ui";
import { inAccountMenu, menuOf } from "@/shared/lib/access";
import { hiddenNavKeys, useSiteLive } from "@/shared/lib/site";
import { resetDemoData } from "@/shared/api";
import type { User } from "@/shared/api/types";
import { signOut as endSession } from "@/shared/lib/session";
import { USE_MOCK } from "@/shared/lib/config";
import { setLang, useFmt } from "@/shared/lib/i18n";
import { openKeys } from "@/shared/keys";
import { openTiles } from "@/shared/lib/own-shortcuts";
import { isSpecialLook, LOOKS, setLook, useLook } from "@/shared/lib/look";
import { isSpecial, keepMemberHere } from "@/shared/lib/special";
import { DesignMenuItem } from "./design-switch";
import { LookPicture } from "./look-picture";
import { openLooks } from "./themes-button";
import { InstallMenuItem } from "@/shared/pwa";

/**
 * The profile window, drawn by the profile feature. `app/` passes it in (through the frame), so this shared menu never
 * imports a feature. `start: "pick"` opens it straight on choosing a new picture (the camera on the big avatar).
 */
export type ProfileSlot = (o: { start: "view" | "pick"; onClose: () => void }) => React.ReactNode;

/** My own status (online, do not disturb…), drawn by the presence feature under my name. `close` closes the menu. */
export type StatusSlot = (o: { close: () => void }) => React.ReactNode;

/** The icons of the pages that open from this menu. */
const PAGE_ICONS: Record<string, LucideIcon> = {
  users: UsersRound,
  permissions: ShieldCheck,
  integrations: Plug,
  admin: ServerCog,
  audit: ScrollText,
};

/** Draws the profile window that app/ passed in. */
function SlotHost({ slot, ...o }: { slot: ProfileSlot; start: "view" | "pick"; onClose: () => void }) {
  return slot(o);
}

function StatusHost({ slot, close }: { slot: StatusSlot; close: () => void }) {
  return slot({ close });
}

/**
 * The avatar at the end of the top bar opens my account (Yasser, 28 December 2026: its layout, one kind of row
 * for everything). I am the circle at its top (the camera on it changes my picture), and everything hangs from it on one line,
 * every row the same: my status, my pages, then the site as I like it, and the way out at the end of the line. A menu
 * (role="menu"): the arrows move between its items, Escape closes it and gives the focus back to the avatar.
 */
export function AccountMenu({
  user,
  profile,
  status,
  switches,
  badge,
}: {
  user: User;
  profile?: ProfileSlot;
  status?: StatusSlot;
  /** More settings under the language (from app/). */
  switches?: React.ReactNode;
  /** A small button sitting on the avatar's lower corner (the special membership badge, from app/). */
  badge?: React.ReactNode;
}) {
  const { tr, lang } = useFmt();
  const lookKey = useLook();
  // A special member's look stays only while the person is one (someone else may have chosen it in this browser).
  useEffect(() => {
    keepMemberHere(isSpecial(user));
    if (isSpecialLook(lookKey) && !isSpecial(user)) setLook("ink");
  }, [lookKey, user]);
  const look = LOOKS.find((l) => l.key === lookKey) ?? LOOKS[0];
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [profileStart, setProfileStart] = useState<"view" | "pick" | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  /** Opened from the keyboard: the first item takes the focus (from a mouse, nothing looks chosen). */
  const fromKeyboard = useRef(false);
  const menuId = useId();

  // Closes on a click outside it, and on Escape (focus goes back to the avatar button).
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        // Only the menu: the Nodes map behind it stays where it is.
        e.preventDefault();
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // On opening: the first item from the keyboard, else the menu itself (so the arrows work, with no ring).
  useEffect(() => {
    if (!open) return;
    const first = menu.current?.querySelector<HTMLElement>("[role^=menuitem]");
    (fromKeyboard.current ? first : menu.current)?.focus();
  }, [open]);

  /** The arrows, Home and End move between the items (all of them, in the order they are drawn). */
  const onMenuKey = (e: React.KeyboardEvent) => {
    // Only those in sight: some rows are for a phone alone, and the focus can't stand on a hidden one.
    const items = [...(menu.current?.querySelectorAll<HTMLElement>("[role^=menuitem]") ?? [])].filter((item) => item.offsetParent);
    if (!items.length) return;
    const at = items.indexOf(document.activeElement as HTMLElement);
    const go: Record<string, number> = { ArrowDown: at + 1, ArrowUp: at < 0 ? items.length - 1 : at - 1, Home: 0, End: items.length - 1 };
    if (!(e.key in go)) return;
    e.preventDefault();
    items[(go[e.key] + items.length) % items.length].focus();
  };

  const signOut = () => {
    setOpen(false);
    endSession();
    router.replace("/login");
  };

  /** Closes the menu and opens a window: that gives the focus back to what had it, the avatar, since the menu is gone. */
  const leaveFor = (openWindow: () => void) => {
    setOpen(false);
    button.current?.focus();
    openWindow();
  };

  const openProfile = (start: "view" | "pick") => {
    setOpen(false);
    setProfileStart(start);
  };

  /** The profile window closed: the focus goes back to the avatar button. */
  const closeProfile = () => {
    setProfileStart(null);
    button.current?.focus();
  };

  // "My performance": the jobs whose own work is counted (not the CEO, not the system admin).
  const hasOwnPerformance = user.role !== "ceo" && user.role !== "admin";
  // Pages that open from here instead of the top bar (the CEO's advanced settings).
  const hidden = hiddenNavKeys(useSiteLive(), user);
  const settings = menuOf(user).filter((n) => inAccountMenu(n, user.role) && n.ready && !hidden.includes(n.key));

  return (
    <div ref={box} className="relative">
      <button
        ref={button}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={tr(`حسابي: ${user.name}`, `My account: ${user.name_en ?? user.name}`)}
        onClick={(e) => {
          fromKeyboard.current = e.detail === 0;
          setOpen((o) => !o);
        }}
        className="flex rounded-full transition-shadow hover:ring-4 hover:ring-accent-soft"
      >
        <Avatar user={user} size="lg" presence />
      </button>
      {/* TSK-1142 (17 December 2026): "merge the badge circle with the picture, smaller, at the bottom right": one circle
          less in the bar. A sibling of the avatar button (a button can't hold another), placed on its corner, far enough out
          that both stay at least 24 px to press (Lighthouse "touch targets"). */}
      {badge && <div className="absolute -start-2.5 -bottom-2.5 z-10">{badge}</div>}
      {open && (
        // The keys are handled for the whole menu here; each item is a real button or link.
        <div
          ref={menu}
          id={menuId}
          role="menu"
          tabIndex={-1}
          aria-label={tr("حسابي", "My account")}
          onKeyDown={onMenuKey}
          className="am menu-pop account-card absolute end-0 top-[calc(100%+0.6rem)] z-40 origin-top-right rounded-2xl border border-line bg-card rtl:origin-top-left"
        >
          <div className="am-top">
            <MeHead user={user} inMenu onPicture={profile && (() => openProfile("pick"))} />
          </div>

          <div className="am-list">
            {status && <StatusHost slot={status} close={() => setOpen(false)} />}

            {(profile || hasOwnPerformance || settings.length > 0) && (
              <div role="group" aria-label={tr("صفحاتي", "My pages")} className="am-group">
                {profile && (
                  <button type="button" role="menuitem" tabIndex={-1} aria-haspopup="dialog" className="am-row" onClick={() => openProfile("view")}>
                    <MenuRow icon={<UserRound />} opens>
                      {tr("ملفي الشخصي", "My profile")}
                    </MenuRow>
                  </button>
                )}
                {hasOwnPerformance && (
                  <Link href={`/performance/${user.id}`} role="menuitem" tabIndex={-1} className="am-row" onClick={() => setOpen(false)}>
                    <MenuRow icon={<TrendingUp />} opens>
                      {tr("أدائي", "My performance")}
                    </MenuRow>
                  </Link>
                )}
                {settings.map((n) => {
                  const Icon = PAGE_ICONS[n.key] ?? SlidersHorizontal;
                  return (
                    <Link key={n.key} href={n.href} role="menuitem" tabIndex={-1} className="am-row" onClick={() => setOpen(false)}>
                      <MenuRow icon={<Icon />} opens>
                        {tr(n.ar, n.en)}
                      </MenuRow>
                    </Link>
                  );
                })}
              </div>
            )}

            <div role="group" aria-label={tr("الموقع كما أحبه", "The site, my way")} className="am-group">
              {/* Appearance: a button into the looks (the client, 7 December 2026), its circle the one in use. */}
              <button type="button" role="menuitem" tabIndex={-1} aria-haspopup="dialog" className="am-row" onClick={() => leaveFor(openLooks)}>
                <MenuRow icon={<LookPicture look={look} />} picture value={tr(look.ar, look.en)} opens>
                  {tr("المظهر", "Appearance")}
                </MenuRow>
              </button>
              <DesignMenuItem onOpen={leaveFor} />
              {/* The CEO, 30 December 2026 (TSK-1558): the panel of what one opens often. */}
              <button type="button" role="menuitem" tabIndex={-1} aria-haspopup="dialog" className="am-row" onClick={() => leaveFor(openTiles)}>
                <MenuRow icon={<Zap />} opens>
                  {tr("لوحة اختصاراتي", "My panel of shortcuts")}
                </MenuRow>
              </button>
              {/* The CEO, 30 December 2026 (TSK-1557): the shortcuts, to see them and to choose one's own. A phone has no keys. */}
              <button type="button" role="menuitem" tabIndex={-1} aria-haspopup="dialog" className="am-row am-keys" onClick={() => leaveFor(openKeys)}>
                <MenuRow icon={<Keyboard />} opens>
                  {tr("اختصارات لوحة المفاتيح", "Keyboard shortcuts")}
                </MenuRow>
              </button>
              <MenuChoice
                icon={<Languages />}
                label={tr("اللغة", "Language")}
                options={[
                  { key: "ar", on: lang === "ar", lang: "ar", label: "العربية", onPick: () => setLang("ar") },
                  { key: "en", on: lang === "en", lang: "en", label: "English", onPick: () => setLang("en") },
                ]}
              />
              {switches}
              <InstallMenuItem onPick={() => setOpen(false)} />
            </div>
          </div>

          <div className="am-foot">
            {USE_MOCK && (
              <button
                type="button"
                role="menuitem"
                tabIndex={-1}
                className="am-reset"
                title={tr("إعادة ضبط البيانات التجريبية", "Reset demo data")}
                onClick={() => {
                  setOpen(false);
                  resetDemoData();
                }}
              >
                <RotateCcw size={13} aria-hidden="true" />
                {tr("إعادة ضبط البيانات", "Reset demo data")}
              </button>
            )}
            <button type="button" role="menuitem" tabIndex={-1} className="am-row" onClick={signOut}>
              <MenuRow icon={<LogOut className="rtl:-scale-x-100" />}>{tr("تسجيل الخروج", "Sign out")}</MenuRow>
            </button>
          </div>
        </div>
      )}
      {profileStart && profile && <SlotHost slot={profile} start={profileStart} onClose={closeProfile} />}
    </div>
  );
}
