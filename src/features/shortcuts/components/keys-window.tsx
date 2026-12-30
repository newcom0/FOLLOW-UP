import { RotateCcw } from "lucide-react";
import { useEffect, useState } from "react";
import { KINDS } from "@/features/search";
import { canBeUsed, Caps, COMMANDS, comboOf, keysOf, resetKeys, setKeys, takenBy, tileCommand, TILE_KEYS, useChosenKeys, type Combo, type Command } from "@/shared/keys";
import { useFmt } from "@/shared/lib/i18n";
import { openTiles } from "@/shared/lib/own-shortcuts";
import { cn } from "@/shared/lib/utils";
import { Button, Dialog, tabPanel, WindowFoot, WindowLead, WindowTabs } from "@/shared/ui";
import { tileName, useTiles } from "../tiles";

type Tab = "keys" | "search";
/** After a first plain key, so long for a second one ("G" then "P"). */
const SECOND = 900;

/** What a new press came to: ready to be used, or why it can't be, or whose it is now. */
type Pressed = { combo: Combo; refused?: true; from?: Command[] };

/**
 * All the shortcuts, and the keys of each: a press on one and then the new keys changes it, for this person alone (the
 * CEO, 30 December 2026, TSK-1557: "I can customize it for me, for each user").
 */
export function KeysWindow({ onClose, pages }: { onClose: () => void; pages: { command: string; ar: string; en: string }[] }) {
  const { tr } = useFmt();
  const chosen = useChosenKeys();
  const keys = keysOf(chosen);
  const [tab, setTab] = useState<Tab>("keys");
  const [editing, setEditing] = useState<string | null>(null);
  const [pressed, setPressed] = useState<Pressed | null>(null);
  const edit = (command: string | null) => {
    setEditing(command);
    setPressed(null);
  };
  // The panel's places by their own names; those that are not there have no keys to show.
  const tiles = useTiles();
  const named = new Map([...pages, ...tiles.slice(0, TILE_KEYS).map((t, i) => ({ command: tileCommand(i), ar: tileName(t, "ar"), en: tileName(t, "en") }))].map((p) => [p.command, p]));
  const nameOf = (c: Pick<Command, "key" | "ar" | "en">) => tr((named.get(c.key) ?? c).ar, (named.get(c.key) ?? c).en);

  // While a shortcut waits for its new keys, every press is that, wherever it would have gone.
  useEffect(() => {
    if (!editing || pressed) return;
    let first: Combo | null = null, wait = 0;
    const finish = (combo: Combo) => {
      clearTimeout(wait);
      const from = takenBy(chosen, editing, combo);
      if (!canBeUsed(combo)) return setPressed({ combo, refused: true });
      if (from.length) return setPressed({ combo, from });
      setKeys(editing, combo);
      setEditing(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (["Shift", "Control", "Alt", "Meta", "Tab"].includes(e.key)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.key === "Escape") return setEditing(null);
      const combo = comboOf(e);
      if (!combo) return;
      const plain = /^[A-Z\d]$/.test(combo);
      if (first) return finish(plain ? `${first} ${combo}` : combo);
      if (!plain) return finish(combo);
      first = combo;
      wait = window.setTimeout(() => finish(combo), SECOND);
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      clearTimeout(wait);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [editing, pressed, chosen]);

  const row = (c: Command) => {
    const on = editing === c.key, mine = keys[c.key];
    return (
      <li key={c.key} className={cn("key-row", on && "is-on")}>
        <button type="button" onClick={() => edit(on ? null : c.key)} aria-label={tr(`${nameOf(c)}: غيّر الاختصار`, `${nameOf(c)}: change the shortcut`)}>
          <span>{nameOf(c)}</span>
          {on ? (
            <em role="status">{pressed ? <Caps combo={pressed.combo} /> : tr("اضغط المفاتيح الجديدة…", "Press the new keys…")}</em>
          ) : mine.length ? (
            <span className="key-row-caps">
              {mine.map((k) => (
                <Caps key={k} combo={k} />
              ))}
            </span>
          ) : (
            <em>{tr("بلا مفتاح", "No key")}</em>
          )}
        </button>
        {!on && chosen[c.key] && (
          <button type="button" className="key-back" onClick={() => resetKeys(c.key)} aria-label={tr(`أعد اختصار ${nameOf(c)} كما كان`, `Put back the shortcut of ${nameOf(c)}`)} title={tr("أعده كما كان", "Put it back")}>
            <RotateCcw size={15} aria-hidden="true" />
          </button>
        )}
        {on && pressed && (
          <div className="key-ask">
            <p>
              {pressed.refused
                ? tr("المتصفح يحتفظ بهذه المفاتيح لنفسه، أو هي للكتابة. اختر غيرها.", "The browser keeps these keys for itself, or they are for writing. Choose others.")
                : tr(`هي الآن لـ «${pressed.from!.map(nameOf).slice(0, 2).join("» و«")}»${pressed.from!.length > 2 ? " وغيرها" : ""}، وستبقى بلا مفتاح.`, `They now belong to “${pressed.from!.map(nameOf).slice(0, 2).join("” and “")}”${pressed.from!.length > 2 ? " and others" : ""}, left without keys if you take them.`)}
            </p>
            {!pressed.refused && (
              <Button
                size="sm"
                onClick={() => {
                  setKeys(c.key, pressed.combo);
                  edit(null);
                }}
              >
                {tr("استعملها هنا", "Use them here")}
              </Button>
            )}
            <Button size="sm" variant="secondary" onClick={() => setPressed(null)}>
              {tr("مفاتيح أخرى", "Other keys")}
            </Button>
          </div>
        )}
      </li>
    );
  };

  const mine = COMMANDS.filter((c) => (c.group !== "pages" && c.group !== "own") || named.has(c.key));
  const groups = [
    { key: "everywhere", title: tr("في كل مكان", "Everywhere") },
    { key: "own", title: tr("لوحة اختصاراتي", "My panel of shortcuts") },
    { key: "pages", title: tr("اذهب إلى", "Go to") },
    { key: "board", title: tr("في لوحة مهام المشروع", "On a project's task board") },
  ] as const;
  const fixed: { keys: Combo[]; ar: string; en: string }[] = [
    { keys: ["Esc"], ar: "أغلق النافذة، أو ارجع دائرة", en: "Close the window, or go back one circle" },
    { keys: ["↑", "↓", "←", "→"], ar: "تنقّل بين الدوائر أو النتائج", en: "Move between the circles or the results" },
    { keys: ["Enter"], ar: "افتح", en: "Open" },
    { keys: ["Tab"], ar: "إلى الزر التالي", en: "To the next button" },
  ];
  const examples = [
    { typed: "tm:ai", ar: "الفريق الذي اسمه AI", en: "The team named AI" },
    { typed: "pro:fu", ar: "مشروع Follow Up، بأول حرف من كل كلمة", en: "The project Follow Up, by the first letter of each word" },
    { typed: "aha", ar: "Ali Hameed Abdulhakeem، بأول حرف من كل اسم", en: "Ali Hameed Abdulhakeem, by the first letter of each name" },
    { typed: "tm:", ar: "كل الفرق", en: "All the teams" },
  ];
  return (
    <Dialog open onClose={onClose} title={tr("اختصارات لوحة المفاتيح", "Keyboard shortcuts")} className="max-w-2xl">
      <WindowLead>{tab === "keys" ? tr("اضغط أي اختصار لتغييره. ما تختاره لك وحدك.", "Press any shortcut to change it. What you choose is yours alone.") : tr("اكتب هذا في البحث.", "Write these in the search.")}</WindowLead>
      <WindowTabs
        id="keys"
        label={tr("أقسام الاختصارات", "Parts of the shortcuts")}
        tabs={[
          { key: "keys", label: tr("المفاتيح", "Keys") },
          { key: "search", label: tr("البحث الذكي", "Smart search") },
        ]}
        value={tab}
        onChange={(t) => {
          edit(null);
          setTab(t);
        }}
      />
      {tab === "keys" && Object.keys(chosen).length > 0 && (
        <WindowFoot>
          <Button variant="secondary" onClick={() => resetKeys()}>
            <RotateCcw size={15} aria-hidden="true" />
            {tr("أعد كل الاختصارات كما كانت", "Put all the shortcuts back")}
          </Button>
        </WindowFoot>
      )}
      <div {...tabPanel("keys", tab)} className="key-lists">
        {tab === "keys" ? (
          <>
            {groups.map((g) => (
              <section key={g.key} aria-labelledby={`keys-${g.key}`} className={`is-${g.key}`}>
                <h3 id={`keys-${g.key}`}>{g.title}</h3>
                <ul>{mine.filter((c) => c.group === g.key).map(row)}</ul>
                {/* One window at a time: this one closes, that one opens. */}
                {g.key === "own" && (
                  <button
                    type="button"
                    className="own-keys"
                    onClick={() => {
                      onClose();
                      openTiles();
                    }}
                  >
                    {tiles.length ? tr("عدّل اللوحة", "Edit the panel") : tr("اصنع لوحة بما تفتحه كثيراً", "Make a panel of what you open often")}
                  </button>
                )}
              </section>
            ))}
            <section aria-labelledby="keys-fixed" className="is-fixed">
              <h3 id="keys-fixed">{tr("في كل نافذة وقائمة", "In every window and list")}</h3>
              <ul>
                {fixed.map((x) => (
                  <li key={x.en} className="key-row">
                    <div>
                      <span>{tr(x.ar, x.en)}</span>
                      <span className="key-row-caps" dir="ltr">
                        {x.keys.map((k) => (
                          <Caps key={k} combo={k} />
                        ))}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          </>
        ) : (
          <>
            <section aria-labelledby="keys-kinds">
              <h3 id="keys-kinds">{tr("نوع واحد فقط", "One kind only")}</h3>
              <ul>
                {KINDS.map((k) => (
                  <li key={k.key} className="key-row">
                    <div>
                      <span>{tr(k.ar, k.en)}</span>
                      <code dir="ltr">{k.short}:</code>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
            <section aria-labelledby="keys-examples">
              <h3 id="keys-examples">{tr("أمثلة", "Examples")}</h3>
              <ul>
                {examples.map((x) => (
                  <li key={x.typed} className="key-row">
                    <div>
                      <span>{tr(x.ar, x.en)}</span>
                      <code dir="ltr">{x.typed}</code>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          </>
        )}
      </div>
    </Dialog>
  );
}
