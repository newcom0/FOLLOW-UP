import { NAV, navFor } from "./access";
import { useDesign } from "./design";
import { useBoard } from "./look";
import { useUser } from "./session";
import { hiddenNavKeys, useSiteLive } from "./site";

/** The map's home: only the person and the site's sections. */
export const MAP_HOME = "/?at=home";
/** The address is the map's home or one of the map's own parts, which no other frame has. */
export const onMapPart = () => new URLSearchParams(location.search).has("at");

/**
 * The dashboard's first page for this person: the dashboard page, for those who have one; else the projects. A theme that
 * is only a dashboard has one for everybody.
 */
export function useFirstPage(): string {
  const user = useUser(), live = useSiteLive(), board = useBoard();
  return hiddenNavKeys(live, user).includes("dashboard") ? "/" : ((board ? NAV : navFor(user.role)).find((n) => n.key === "dashboard")?.href ?? "/");
}

/** The main page in the design this person uses: the map's home, or the dashboard's first page. */
export function useMainPage(): string {
  const first = useFirstPage();
  return useDesign() === "nodes" ? MAP_HOME : first;
}
