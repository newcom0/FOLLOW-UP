// Where a person's name leads, everywhere on the site: their profile (Yasser, 28 December 2026: "profiles for every
// member when we click on one"). Every name is a real link to /people/<id>, so a new tab, "copy the link" and the
// keyboard work; a plain press opens the profile as a window over the page one is on (features/profile, MemberWindow).
// Their work in numbers is another page, for who may see it: personHref in ./access.ts.
import { useEffect } from "react";
import { opened } from "./opened";
import { paramAfter } from "./route-param";

export const profileHref = (id: number) => `/people/${id}`;

/** For a link's `prefetch`: a profile opens as a window, so its page is not fetched ahead (a list has many names). */
export const fetchAhead = (href: string) => (href.startsWith("/people/") ? false : undefined);

const shown = opened<number>();
export const openProfile = shown.open;
export const closeProfile = shown.close;
/** Whose profile is open over the page, or null. */
export const useOpenProfile = shown.useOpen;

/**
 * A press on anyone's name or picture, wherever it stands, opens their profile: one listener for the whole site, before
 * the link itself hears of the press. With Ctrl or the middle button the link opens in its own tab, as any other.
 */
export function useProfilePresses() {
  useEffect(() => {
    const press = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>("a[href]") : null;
      // A person's circle on the map opens there, like every other circle.
      if (link?.classList.contains("nd-circle")) return;
      const who = link?.origin === location.origin && !link.target ? Number(paramAfter(link.pathname, "people")) : NaN;
      if (!who) return;
      // Next.js leaves a press alone that was already answered; what else the link does (a read notification) it does.
      e.preventDefault();
      shown.open(who);
    };
    document.addEventListener("click", press, true);
    return () => document.removeEventListener("click", press, true);
  }, []);
}
