// The themes to choose from, laid out for a finger on a phone and on a tablet (Yasser, 30 December 2026: "not suited for
// mobile and tabs, make it suit them"). In every group the colours stand in one row of circles, and under them the worlds
// as cards of one size; one that would be alone in its row has the whole width. What belongs to the theme in use comes
// last. (The website's own, with its columns beside each other: @web/shared/shell/look-list.tsx.)
import { Check, Lock } from "lucide-react";
import { useId, useRef } from "react";
import { autoNow, planned, saveAuto } from "@/shared/lib/auto-look";
import { useFmt } from "@/shared/lib/i18n";
import { isWorld, LOOKS, setLook, setStill, useLook, useStill, type LookInfo } from "@/shared/lib/look";
import { looksHere } from "@/shared/lib/looks-here";
import { seeLook, useNewLooks } from "@/shared/lib/new-looks";
import { cn } from "@/shared/lib/utils";
import { MusicControl, pickedTheme, PressControl } from "@/shared/music";
import { useTablet } from "@/shared/ui/nodes/phone/size";
import { SkyWord } from "@/shared/weather/sky-word";
import { AutoPanel } from "./auto-panel";
import { GlowWheel } from "./glow-wheel";
import { LookPicture } from "./look-picture";
import { choseHere, useSamePlace } from "./look-place";

const PARTS = [
  { key: "all", ar: "ثيمات الموقع", en: "The site's themes", of: (l: LookInfo) => !l.special && !l.event && !l.board },
  { key: "board", ar: "لوحة التحكم فقط", en: "Only dashboard", of: (l: LookInfo) => !!l.board },
  { key: "event", ar: "مناسبات خاصة", en: "Special events", of: (l: LookInfo) => !!l.event },
  { key: "special", ar: "للأعضاء المميّزين", en: "For special members", of: (l: LookInfo) => !!l.special },
] as const;

export function LookList({ member, locked }: { member: boolean; locked: string }) {
  const { tr } = useFmt(), look = useLook(), still = useStill(), fresh = useNewLooks(), id = useId(), across = useTablet() ? 3 : 2, list = useRef<HTMLDivElement>(null);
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
    const world = isWorld(l.key), chosen = look === l.key, isNew = fresh.includes(l.key), name = tr(l.ar, l.en), note = l.note && tr(l.note.ar, l.note.en);
    return (
      <button
        key={l.key}
        type="button"
        role="radio"
        aria-checked={chosen}
        aria-disabled={shut || undefined}
        aria-label={[name, isNew && tr("جديد", "New"), note].filter(Boolean).join(". ")}
        onClick={() => pick(l.key, shut)}
        className={cn("look-pick", world && "is-world", wide && "al-wide")}
      >
        <LookPicture look={l} />
        {isNew && (
          <span className="look-new" aria-hidden="true">
            {tr("جديد", "New")}
          </span>
        )}
        {(shut || chosen) && (
          <span className="look-mark" aria-hidden="true">
            {shut ? <Lock size={12} /> : <Check size={13} strokeWidth={3} />}
          </span>
        )}
        {world ? (
          <span className="look-foot">
            <span className="look-name">{name}</span>
            {note && <span className="look-note">{note}</span>}
          </span>
        ) : (
          <span className="look-name">{name}</span>
        )}
      </button>
    );
  };
  return (
    <div ref={list} className="al">
      <AutoPanel member={member} />
      {PARTS.map((part) => {
        const all = looksHere.filter(part.of), worlds = all.filter((l) => isWorld(l.key)), colours = all.filter((l) => !isWorld(l.key)), shut = part.key === "special" && !member;
        if (!all.length) return null;
        return (
          <section key={part.key} className="al-part">
            <div className="look-head">
              <h3 id={`${id}-${part.key}`}>{tr(part.ar, part.en)}</h3>
              {shut && <p>{locked}</p>}
            </div>
            <div role="radiogroup" aria-labelledby={`${id}-${part.key}`} className="al-part">
              {colours.length > 0 && <div className="al-colours">{colours.map((l) => one(l, shut))}</div>}
              {worlds.length > 0 && <div className="al-worlds">{worlds.map((l, i) => one(l, shut, i === 0 && worlds.length % across === 1))}</div>}
              {part.key === "board" && <GlowWheel onWear={() => look !== "glow" && pick("glow", false)} />}
            </div>
          </section>
        );
      })}
      <section aria-labelledby={`${id}-now`} className="look-now al-now">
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
  );
}
