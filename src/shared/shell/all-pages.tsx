import Link from "next/link";
import type { NavItem } from "@/shared/lib/access";
import { useFmt } from "@/shared/lib/i18n";
import { Dialog, PageNode } from "@/shared/ui";
import { inGroups } from "./menu-groups";

/** The window with every page of the menu, for a menu that has room for some of them (a phone's bar, the board's pill). */
export function AllPages({ items, active, open, onClose }: { items: NavItem[]; active: string | undefined; open: boolean; onClose: () => void }) {
  const { tr } = useFmt();
  return (
    <Dialog open={open} onClose={onClose} title={tr("كل الصفحات", "All pages")}>
      <nav aria-label={tr("كل الصفحات", "All pages")} className="flex flex-col gap-5">
        {inGroups(items).map((g) => (
          <section key={g.key} className="flex flex-col gap-3">
            <h3 className="nb-tag self-start">{tr(g.ar, g.en)}</h3>
            <ul className="grid grid-cols-3 gap-x-2 gap-y-4">
              {g.items.map((i) => (
                <li key={i.key}>
                  <Link href={i.href} aria-current={i.key === active ? "page" : undefined} onClick={onClose} className="nb-tab">
                    <PageNode k={i.key} />
                    <span>{tr(i.ar, i.en)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </nav>
    </Dialog>
  );
}
