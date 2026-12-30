// What the two frames with pages have in common: the side menu's (dashboard-frame.tsx) and the board's (board-frame.tsx).
import { usePathname } from "next/navigation";
import { Suspense, useMemo } from "react";
import { inAccountMenu, menuOf } from "@/shared/lib/access";
import { useUser } from "@/shared/lib/session";
import { hiddenNavKeys, useSiteLive } from "@/shared/lib/site";

/**
 * The menu's pages for this person. A feature the CEO switched off leaves the menu; the account menu's own pages and the
 * bugs (opened from inside a project) are not in it. `off`: the ones that left.
 */
export function useMenuPages() {
  const user = useUser();
  const hidden = hiddenNavKeys(useSiteLive(), user).join(",");
  return useMemo(() => {
    const off = hidden.split(",");
    return { off, pages: menuOf(user).filter((n) => !off.includes(n.key) && !inAccountMenu(n, user.role) && !n.insideProjects) };
  }, [user, hidden]);
}

/** The page on its sheet. Each part of the site comes in when you move to it; moving inside a part (one chat to another) keeps it. */
export function PageSheet({ invites, children }: { invites?: React.ReactNode; children: React.ReactNode }) {
  const part = usePathname().split("/")[1] ?? "";
  return (
    <main id="main" className="nb-sheet flex min-h-0 flex-1 flex-col">
      {/* One wait round all of them: the page that is open stays until the next one is here. */}
      <Suspense>
        <div key={part} className="page-in flex min-h-0 flex-1 flex-col">
          {invites}
          {children}
        </div>
      </Suspense>
      {/* What the theme draws over the page while it comes in (app/page-in.css). */}
      <span key={`${part}-over`} aria-hidden="true" className="page-over">
        <i />
      </span>
    </main>
  );
}
