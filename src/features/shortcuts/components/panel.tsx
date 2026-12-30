import { Plus, SlidersHorizontal, Zap } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { KindIcon, type Listed } from "@/features/search";
import { tileCommand, TILE_KEYS, useCommand, useKeysOf } from "@/shared/keys";
import { activeNavKey, NAV } from "@/shared/lib/access";
import { useFmt } from "@/shared/lib/i18n";
import { lazyPart } from "@/shared/lib/lazy-part";
import { closeTiles, openTiles, useTilesOpen } from "@/shared/lib/own-shortcuts";
import { PageIcon } from "@/shared/ui";
import { type Tile, tileName, useTiles } from "../tiles";

const TilesWindow = lazyPart(() => import("./tiles-window").then((m) => m.TilesWindow));

/** A page of the menu has its own sign, everything else the sign of its kind. */
export function TileIcon({ tile }: { tile: Tile }) {
  const page = tile.kind === "page" ? NAV.find((n) => n.href === tile.href)?.key : undefined;
  return page ? <PageIcon k={page} /> : <KindIcon kind={tile.kind} strokeWidth={1.75} />;
}

/**
 * The panel of a person's own shortcuts, a flat strip under the top row of every design: one press, or its key (1 to 9),
 * opens the place. It is there from the first one on; before that a button in the top row makes it (ShortcutsButton).
 * `lists`: what can be chosen from (app/(signed-in)/lists.ts).
 */
export function ShortcutsPanel({ lists }: { lists: () => Promise<Listed[]> }) {
  const { tr } = useFmt();
  const tiles = useTiles();
  const open = useTilesOpen();
  return (
    <>
      {tiles.length > 0 && (
        <nav aria-label={tr("اختصاراتي", "My shortcuts")} className="own-panel print:hidden">
          <ul>
            {tiles.map((t, i) => (
              <li key={t.href}>
                <TileLink tile={t} at={i} />
              </li>
            ))}
          </ul>
          <button type="button" onClick={() => openTiles()} aria-label={tr("عدّل اختصاراتي", "Edit my shortcuts")} title={tr("عدّل اختصاراتي", "Edit my shortcuts")} className="own-edit">
            <SlidersHorizontal size={16} aria-hidden="true" />
          </button>
        </nav>
      )}
      {open && (
        <Suspense>
          <TilesWindow onClose={closeTiles} lists={lists} />
        </Suspense>
      )}
    </>
  );
}

function TileLink({ tile, at }: { tile: Tile; at: number }) {
  const { lang } = useFmt();
  const router = useRouter();
  const path = usePathname();
  const command = at < TILE_KEYS ? tileCommand(at) : null;
  const key = useKeysOf(command ?? "")[0];
  useCommand(command ?? "", command ? () => router.push(tile.href) : undefined);
  const name = tileName(tile, lang);
  // The page one is on: its own address, or the menu's page it belongs to. (The home of the Nodes design has the address of
  // the projects, with "at=home": it is none of them.)
  const home = useSearchParams().get("at") === "home";
  const here = !home && (tile.href.split("?")[0] === path || (tile.kind === "page" && !!activeNavKey(path) && NAV.find((n) => n.key === activeNavKey(path))?.href === tile.href));
  return (
    <Link href={tile.href} aria-current={here ? "page" : undefined} title={name} className="own-tile">
      <TileIcon tile={tile} />
      <span dir="auto">{name}</span>
      {key && (
        <kbd dir="ltr" aria-hidden="true">
          {key}
        </kbd>
      )}
    </Link>
  );
}

/** In the top row while there is no panel yet: the way to the first shortcut. (A phone has it in the account menu.) */
export function ShortcutsButton() {
  const { tr } = useFmt();
  const tiles = useTiles();
  if (tiles.length) return null;
  const says = tr("اصنع لوحة اختصاراتك", "Make your panel of shortcuts");
  return (
    <button type="button" onClick={() => openTiles()} aria-label={says} title={says} aria-haspopup="dialog" className="own-start">
      <Zap size={18} aria-hidden="true" />
      <Plus size={10} aria-hidden="true" strokeWidth={3} />
    </button>
  );
}
