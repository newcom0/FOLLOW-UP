import { Check, Lock } from "lucide-react";
import { useId, useRef } from "react";
import { useFmt } from "@/shared/lib/i18n";
import { autoNow, planned, saveAuto } from "@/shared/lib/auto-look";
import { isWorld, LOOKS, setLook, setStill, useLook, useStill, type LookInfo } from "@/shared/lib/look";
import { looksHere } from "@/shared/lib/looks-here";
import { seeLook, useNewLooks } from "@/shared/lib/new-looks";
import { cn } from "@/shared/lib/utils";
import { MusicControl, pickedTheme, PressControl } from "@/shared/music";
import { SkyWord } from "@/shared/weather/sky-word";
import { AutoPanel } from "./auto-panel";
import { GlowWheel } from "./glow-wheel";
import { LookPicture } from "./look-picture";
import { choseHere, useSamePlace } from "./look-place";

const PARTS = [
  { key: "all", ar: "ثيمات الموقع", en: "The site's themes", of: (l: LookInfo) => !l.special && !l.event && !l.board },
  // Yasser, 30 December 2026: "put it in a section called only dashboard".
  { key: "board", ar: "لوحة التحكم فقط", en: "Only dashboard", of: (l: LookInfo) => !!l.board },
  { key: "event", ar: "مناسبات خاصة", en: "Special events", of: (l: LookInfo) => !!l.event },
  { key: "special", ar: "للأعضاء المميّزين", en: "For special members", of: (l: LookInfo) => !!l.special },
] as const;

/**
 * Every theme of the site to choose from (Yasser, 27 December 2026: "make the page of themes more organized"). Each group
 * is a row in the same columns: a world is a picture of it in a box with its name and what is said about it, a colour a
 * few nodes in its two colours. Beside them, or under them where there is no room, what belongs to the theme in use: does
 * it move, its music, its sounds. A press changes the site at once, and the list stays open to compare. The special
 * members' are seen by everyone and chosen only by `member`s; `locked` says to the others how they open.
 */
export function LookList({ member, locked }: { member: boolean; locked: string }) {
  const { tr } = useFmt();
  const look = useLook();
  const still = useStill();
  const fresh = useNewLooks();
  const id = useId();
  const list = useRef<HTMLDivElement>(null);
  useSamePlace(list);
  const now = LOOKS.find((l) => l.key === look) ?? LOOKS[0];
  const pick = (key: LookInfo["key"], shut: boolean) => {
    // Pressed, also by somebody it does not open for: they know of it.
    seeLook(key);
    if (shut) return;
    choseHere();
    setLook(key);
    pickedTheme(key);
    // It has its whole time from now on, and then they go on taking turns.
    if (autoNow().mode !== "off") saveAuto(planned(autoNow(), key, member));
  };
  const one = (l: LookInfo, shut: boolean, wide = false) => {
    const at = `${id}-${l.key}`, world = isWorld(l.key);
    const name = (
      <span id={`${at}-name`} className="look-name">
        {tr(l.ar, l.en)}
      </span>
    );
    return (
      <button
        key={l.key}
        type="button"
        role="radio"
        aria-checked={look === l.key}
        aria-disabled={shut || undefined}
        aria-labelledby={`${at}-name`}
        aria-describedby={cn(fresh.includes(l.key) && `${at}-new`, l.note && `${at}-note`) || undefined}
        onClick={() => pick(l.key, shut)}
        className={cn("look-pick", world && "is-world", wide && "is-wide")}
      >
        <LookPicture look={l} />
        {fresh.includes(l.key) && (
          <span id={`${at}-new`} className="look-new">
            {tr("جديد", "New")}
          </span>
        )}
        {/* On the corner of the picture, so that no name ever moves for it. */}
        {(shut || look === l.key) && (
          <span className="look-mark" aria-hidden="true">
            {shut ? <Lock size={12} /> : <Check size={13} strokeWidth={3} />}
          </span>
        )}
        {world ? (
          <span className="look-foot">
            {name}
            {/* "Connect the words to the theme, maybe put them in a box or a line" (Yasser, 27 December 2026). */}
            {l.note && (
              <span id={`${at}-note`} className="look-note">
                {tr(l.note.ar, l.note.en)}
              </span>
            )}
          </span>
        ) : (
          name
        )}
      </button>
    );
  };
  return (
    <div ref={list} className="looks">
      <AutoPanel member={member} />
      <div className="looks-in">
        <div className="look-parts">
          {PARTS.map((part) => {
            const all = looksHere.filter(part.of), worlds = all.filter((l) => isWorld(l.key)), colours = all.filter((l) => !isWorld(l.key)), first = colours.length > 0 ? 1 : 0;
            if (!all.length) return null;
            const shut = part.key === "special" && !member;
            return (
              <section key={part.key} className="look-part">
                <div className="look-head">
                  <h3 id={`${id}-${part.key}`}>{tr(part.ar, part.en)}</h3>
                  {shut && <p>{locked}</p>}
                </div>
                <div role="radiogroup" aria-labelledby={`${id}-${part.key}`} className="look-row">
                  {/* Where the list is narrow, three in a row: the first of a row that is not all pictures has the whole width, and so has one that is left alone. */}
                  {worlds.map((l, i) => one(l, shut, (i === 0 && first > 0) || (i === worlds.length - 1 && (worlds.length - first) % 3 === 1)))}
                  {part.key === "board" && <GlowWheel onWear={() => look !== "glow" && pick("glow", false)} />}
                  {colours.length > 0 && (
                    <div className="look-colours" style={{ "--many": colours.length } as React.CSSProperties}>
                      {colours.map((l) => one(l, shut))}
                    </div>
                  )}
                </div>
              </section>
            );
          })}
        </div>
        <section aria-labelledby={`${id}-now`} className="look-now">
          <h3 id={`${id}-now`}>
            <span>{tr("الثيم الآن", "The theme now")}</span>
            {tr(now.ar, now.en)}
          </h3>
          {isWorld(look) ? (
            <label className="look-moves">
              {tr("الثيم يتحرّك", "The theme moves")}
              <input type="checkbox" role="switch" checked={!still} onChange={(e) => setStill(!e.target.checked)} className="size-4.5 accent-accent" />
            </label>
          ) : (
            <p>{tr("لون هادئ، بلا حركة ولا موسيقى.", "A calm colour, without movement or music.")}</p>
          )}
          {look === "baghdad" && <SkyWord />}
          <MusicControl />
          <PressControl />
        </section>
      </div>
    </div>
  );
}
