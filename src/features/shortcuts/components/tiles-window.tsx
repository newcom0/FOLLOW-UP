import { ArrowDown, ArrowUp, Check, GripVertical, MapPin, Pencil, Plus, Search, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { inPieces, KindIcon, useSearch, type Listed, type Row, type RowKind } from "@/features/search";
import { Caps, openKeys, tileCommand, TILE_KEYS, useKeysOf } from "@/shared/keys";
import { BRAND } from "@/shared/lib/brand";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { Button, Dialog, errorText, useToast, WindowFoot, WindowLead } from "@/shared/ui";
import { changeTiles, MOST, moved, renamed, type Tile, tileName, useTiles, withoutTile, withTile } from "../tiles";
import { TileIcon } from "./panel";

/** So many to choose from at once: more words find the rest. */
const SHOWN = 8;
const KIND_AT: [RegExp, RowKind][] = [[/^\/projects\/\d/, "project"], [/^\/tasks\/\d/, "task"], [/^\/bugs\/\d/, "bug"], [/^\/teams\/\d/, "team"], [/^\/(people|performance)\/\d/, "person"], [/^\/chat\/./, "chat"]];

/**
 * A person's own shortcuts: what is on the panel, in their order and with their names, and a search over the whole site to
 * put more on it. Every change is there at once; nothing to save.
 */
export function TilesWindow({ onClose, lists }: { onClose: () => void; lists: () => Promise<Listed[]> }) {
  const { tr, lang, num } = useFmt();
  const toast = useToast();
  const path = usePathname();
  const tiles = useTiles();
  const [q, setQ] = useState("");
  const [naming, setNaming] = useState<string | null>(null);
  const [dragged, setDragged] = useState<string | null>(null);
  const line = useRef<HTMLInputElement>(null);
  const { rows, more } = useSearch(q, lists, true);
  const full = tiles.length >= MOST;
  const has = (href: string) => tiles.some((t) => t.href === href);
  const add = (tile: Tile) => changeTiles((now) => withTile(now, tile));

  /** The page behind this window, with what is chosen on it (a track, a filter). */
  const here = (): Tile => {
    const href = location.pathname + location.search;
    const title = document.title.split(" · ")[0].trim();
    return { href, kind: KIND_AT.find(([at]) => at.test(path))?.[1] ?? "page", title: title || tr(BRAND.ar, BRAND.en) };
  };
  const tileOf = (row: Row): Tile => ({ href: row.href, kind: row.kind, title: row.names[0], title_en: row.names[1] });
  const addChat = async (row: Row) => {
    try {
      const key = typeof row.chat === "string" ? row.chat : await row.chat!();
      add({ href: `/chat/${key}`, kind: "chat", title: row.names[0], title_en: row.names[1] });
    } catch (e) {
      toast(errorText(e, tr), "danger");
    }
  };

  return (
    <Dialog open onClose={onClose} title={tr("اختصاراتي", "My shortcuts")} className="max-w-xl">
      <WindowLead>{tr("ما تفتحه كثيراً، بضغطة واحدة من أي صفحة. لك وحدك.", "What you open often, one press away from any page. Yours alone.")}</WindowLead>
      <WindowFoot>
        <Button variant="secondary" disabled={full || has(here().href)} onClick={() => add(here())}>
          <MapPin size={15} aria-hidden="true" />
          {tr("أضف الصفحة التي خلف هذه النافذة", "Add the page behind this window")}
        </Button>
      </WindowFoot>

      {tiles.length > 0 && (
        <section aria-labelledby="own-mine" className="own-mine">
          <h3 id="own-mine">{tr(`على اللوحة (${num(tiles.length)} من ${num(MOST)})`, `On the panel (${tiles.length} of ${MOST})`)}</h3>
          <ol>
            {tiles.map((t, i) => (
              <li
                key={t.href}
                draggable={naming !== t.href}
                onDragStart={() => setDragged(t.href)}
                onDragEnd={() => setDragged(null)}
                onDragOver={(e) => dragged && e.preventDefault()}
                onDragEnter={() => dragged && dragged !== t.href && changeTiles((now) => moved(now, dragged, i))}
                className={cn(dragged === t.href && "is-dragged")}
              >
                <GripVertical size={15} aria-hidden="true" className="own-grip" />
                <TileIcon tile={t} />
                {naming === t.href ? (
                  <NameLine
                    name={tileName(t, lang)}
                    onDone={(name) => {
                      if (name !== null) changeTiles((now) => renamed(now, t.href, name));
                      setNaming(null);
                    }}
                  />
                ) : (
                  <span dir="auto" className="own-name">
                    {tileName(t, lang)}
                  </span>
                )}
                {i < TILE_KEYS && <TileKey at={i} />}
                {naming !== t.href && (
                  <span className="own-tools">
                    <button type="button" onClick={() => setNaming(t.href)} aria-label={tr(`سمِّ «${tileName(t, lang)}» باسم آخر`, `Rename “${tileName(t, lang)}”`)} title={tr("اسم آخر", "Rename")}>
                      <Pencil size={15} aria-hidden="true" />
                    </button>
                    <button type="button" disabled={i === 0} onClick={() => changeTiles((now) => moved(now, t.href, i - 1))} aria-label={tr(`قدّم «${tileName(t, lang)}»`, `Move “${tileName(t, lang)}” earlier`)} title={tr("قدّمه", "Earlier")}>
                      <ArrowUp size={15} aria-hidden="true" />
                    </button>
                    <button type="button" disabled={i === tiles.length - 1} onClick={() => changeTiles((now) => moved(now, t.href, i + 1))} aria-label={tr(`أخّر «${tileName(t, lang)}»`, `Move “${tileName(t, lang)}” later`)} title={tr("أخّره", "Later")}>
                      <ArrowDown size={15} aria-hidden="true" />
                    </button>
                    <button type="button" onClick={() => changeTiles((now) => withoutTile(now, t.href))} aria-label={tr(`أزل «${tileName(t, lang)}»`, `Remove “${tileName(t, lang)}”`)} title={tr("أزله", "Remove")}>
                      <X size={16} aria-hidden="true" />
                    </button>
                  </span>
                )}
              </li>
            ))}
          </ol>
          <button
            type="button"
            className="own-keys"
            onClick={() => {
              onClose();
              openKeys();
            }}
          >
            {tr("غيّر مفاتيحها", "Change their keys")}
          </button>
        </section>
      )}

      <section aria-labelledby="own-more" className="own-more">
        <h3 id="own-more">{tr("أضف إلى اللوحة", "Put on the panel")}</h3>
        <label className="own-line">
          <Search size={17} aria-hidden="true" />
          <span className="sr-only">{tr("ابحث عمّا تضيفه", "Search for what to add")}</span>
          <input ref={line} value={q} onChange={(e) => setQ(e.target.value)} dir="auto" placeholder={tr("فريق، مشروع، شخص، محادثة، صفحة…", "A team, project, person, chat, page…")} autoComplete="off" />
          {q && (
            <button
              type="button"
              aria-label={tr("امسح البحث", "Clear the search")}
              onClick={() => {
                setQ("");
                line.current?.focus();
              }}
            >
              <X size={15} aria-hidden="true" />
            </button>
          )}
        </label>
        {full && <p className="own-says">{tr(`اللوحة ممتلئة (${num(MOST)}). أزل واحداً لتضيف غيره.`, `The panel is full (${MOST}). Remove one to add another.`)}</p>}
        <ul>
          {rows.slice(0, SHOWN).map((r) => {
            const chat = typeof r.chat === "string" ? `/chat/${r.chat}` : null;
            return (
              <li key={r.key}>
                {r.kind === "page" ? <TileIcon tile={tileOf(r)} /> : <KindIcon kind={r.kind} strokeWidth={1.75} />}
                <span dir="auto" className="own-name">
                  {inPieces(r.title, r.marks).map((p, n) => (p.on ? <mark key={n} className="qs-mark">{p.text}</mark> : p.text))}
                  {r.context && <small>{r.context}</small>}
                </span>
                {r.chat && r.kind !== "chat" && (
                  <AddButton on={!!chat && has(chat)} off={full} onAdd={() => void addChat(r)} says={tr(`أضف محادثة ${r.title}`, `Add the chat of ${r.title}`)}>
                    <KindIcon kind="chat" size={15} />
                    {tr("المحادثة", "Chat")}
                  </AddButton>
                )}
                <AddButton on={has(r.href)} off={full} onAdd={() => add(tileOf(r))} says={tr(`أضف ${r.title}`, `Add ${r.title}`)}>
                  {r.chat && r.kind !== "chat" ? tr("صفحته", "Page") : tr("أضف", "Add")}
                </AddButton>
              </li>
            );
          })}
        </ul>
        <p role="status" className="own-says">
          {rows.length === 0 ? tr("لا نتائج. جرّب كلمة أخرى، أو أول حرف من كل كلمة.", "No results. Try another word, or the first letter of each word.") : rows.length + more > SHOWN ? tr("اكتب لتجد غيرها.", "Type to find others.") : null}
        </p>
      </section>
    </Dialog>
  );
}

function AddButton({ on, off, onAdd, says, children }: { on: boolean; off: boolean; onAdd: () => void; says: string; children: React.ReactNode }) {
  return (
    <button type="button" className="own-add" disabled={on || off} onClick={onAdd} aria-label={says} data-on={on || undefined}>
      {on ? <Check size={14} aria-hidden="true" /> : <Plus size={14} aria-hidden="true" />}
      {children}
    </button>
  );
}

function TileKey({ at }: { at: number }) {
  const key = useKeysOf(tileCommand(at))[0];
  return key ? <Caps combo={key} className="own-key" /> : null;
}

function NameLine({ name, onDone }: { name: string; onDone: (name: string | null) => void }) {
  const { tr } = useFmt();
  const [text, setText] = useState(name);
  const line = useRef<HTMLInputElement>(null);
  useEffect(() => line.current?.select(), []);
  return (
    <form
      className="own-naming"
      onSubmit={(e) => {
        e.preventDefault();
        onDone(text === name ? null : text);
      }}
    >
      <input
        ref={line}
        value={text}
        dir="auto"
        maxLength={40}
        aria-label={tr("اسم الاختصار", "The shortcut's name")}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => onDone(text === name ? null : text)}
        onKeyDown={(e) => {
          if (e.key !== "Escape") return;
          e.preventDefault();
          e.stopPropagation();
          onDone(null);
        }}
      />
    </form>
  );
}
