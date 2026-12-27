import { Check, Lock } from "lucide-react";
import { useId } from "react";
import { useFmt } from "@/shared/lib/i18n";
import { isWorld, LOOKS, setLook, setStill, useLook, useStill, type LookInfo } from "@/shared/lib/look";
import { cn } from "@/shared/lib/utils";
import { MusicControl, pickedTheme, PressControl } from "@/shared/music";
import { LookPicture } from "./look-picture";

const PARTS = [
  { key: "all", ar: "ثيمات الموقع", en: "The site's themes", of: (l: LookInfo) => !l.special && !l.event && !l.space },
  { key: "space", ar: "الفضاء", en: "Space", of: (l: LookInfo) => !!l.space },
  { key: "event", ar: "مناسبات خاصة", en: "Special events", of: (l: LookInfo) => !!l.event },
  { key: "special", ar: "للأعضاء المميّزين", en: "For special members", of: (l: LookInfo) => !!l.special },
] as const;

/**
 * Every theme of the site to choose from: a colour drawn as a few nodes in its two colours, a world as a small picture of
 * it. A press changes the site at once, and the list stays open to compare. The special members' are seen by everyone and
 * chosen only by `member`s; `locked` says to the others how they open.
 */
export function LookList({ member, locked }: { member: boolean; locked: string }) {
  const { tr } = useFmt();
  const look = useLook();
  const still = useStill();
  const id = useId();
  const pick = (key: LookInfo["key"], shut: boolean) => {
    if (shut) return;
    setLook(key);
    pickedTheme(key);
  };
  return (
    <div className="flex flex-col gap-5">
      {PARTS.map((part) => {
        const all = LOOKS.filter(part.of);
        // The worlds first, then the colours.
        const rows = [all.filter((l) => isWorld(l.key)), all.filter((l) => !isWorld(l.key))].filter((r) => r.length);
        const shut = part.key === "special" && !member;
        return (
          <section key={part.key} className="flex flex-col gap-3">
            <h3 id={`${id}-${part.key}`} className="text-[13px] text-muted">
              {tr(part.ar, part.en)}
            </h3>
            <div role="radiogroup" aria-labelledby={`${id}-${part.key}`} className="flex flex-col gap-4">
              {rows.map((row) => (
                <div key={row[0].key} className={cn("look-list", isWorld(row[0].key) && "is-wide", isWorld(row[0].key) && row.length === 1 && "is-one")}>
                  {row.map((l) => (
                    <button key={l.key} type="button" role="radio" aria-checked={look === l.key} aria-disabled={shut || undefined} aria-describedby={l.note && `${id}-${l.key}-note`} onClick={() => pick(l.key, shut)} className="look-pick">
                      <LookPicture look={l} wide={row.length === 1} />
                      <span>
                        {look === l.key && <Check size={14} aria-hidden="true" />}
                        {shut && <Lock size={13} aria-hidden="true" />}
                        {tr(l.ar, l.en)}
                      </span>
                    </button>
                  ))}
                </div>
              ))}
            </div>
            {all.map((l) => l.note && (
              <p key={l.key} id={`${id}-${l.key}-note`} className="-mt-1.5 text-center text-[13px] leading-relaxed text-muted">
                {tr(l.note.ar, l.note.en)}
              </p>
            ))}
            {shut && <p className="text-[13px] leading-relaxed text-muted">{locked}</p>}
          </section>
        );
      })}
      {isWorld(look) && (
        <label className="look-moves">
          {tr("الثيم يتحرّك", "The theme moves")}
          <input type="checkbox" role="switch" checked={!still} onChange={(e) => setStill(!e.target.checked)} className="size-4.5 accent-accent" />
        </label>
      )}
      <MusicControl />
      <PressControl />
    </div>
  );
}
