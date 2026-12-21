import { Check, Lock } from "lucide-react";
import { useSession } from "@/shared/lib/session";
import { isSpecial } from "@/shared/lib/special";
import { useFmt } from "@/shared/lib/i18n";
import { isLook, PALETTES, setPalette, setTint, TINTS, usePalette, useTint, type PaletteGroup } from "@/shared/lib/theme";
import { cn } from "@/shared/lib/utils";
import { Dialog, Emoji } from "@/shared/ui";

/**
 * "Appearance" (the account menu's button): the themes as small previews of the app drawn in their own night colours
 * (a top bar, a card, a button), in three groups: the primary themes (colours), the full looks (their corners and
 * backdrop drawn in the preview too), and the special members' two. The site is always night since 19 December 2026 (the galaxy design). A press changes the site at once; the
 * window stays open so the person can compare. Saved in this browser (shared/lib/theme.ts).
 */
const GROUPS: { key: PaletteGroup; ar: string; en: string; aboutAr: string; aboutEn: string }[] = [
  { key: "primary", ar: "الأساسية", en: "Primary", aboutAr: "ألوان المنصة نفسها على سماء المجرّة.", aboutEn: "The platform's own colours on the galaxy sky." },
  {
    key: "look",
    ar: "مظاهر كاملة",
    en: "Full looks",
    aboutAr: "تغيّر الشكل كله لا الألوان فقط: الزوايا، والخلفية، والأسطح، والخط.",
    aboutEn: "They change the whole look, not only the colours: corners, backdrop, surfaces and type.",
  },
  { key: "special", ar: "للأعضاء المميّزين", en: "For special members", aboutAr: "سمتان تُفتحان للأعضاء المميّزين.", aboutEn: "Two themes open to special members." },
];

export function ThemeDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { tr, lang } = useFmt();
  const palette = usePalette();
  const tint = useTint();
  // The colour every full look wears now (its own when none is chosen): drawn in their small previews too.
  const tintHex = TINTS.find((t) => t.key === tint)?.hex;
  const lookOn = isLook(palette);
  const user = useSession()?.user;
  const member = !!user && isSpecial(user);

  return (
    <Dialog open={open} onClose={onClose} title={tr("المظهر", "Appearance")}>
      <div className="flex flex-col gap-6">
        {GROUPS.map((g) => (
        <section key={g.key} className="flex flex-col gap-2.5">
          <header className="flex flex-col gap-0.5">
            <h3 className="text-sm font-semibold">{tr(g.ar, g.en)}</h3>
            <p className="text-xs text-muted">{tr(g.aboutAr, g.aboutEn)}</p>
          </header>
        <div role="radiogroup" aria-label={tr(g.ar, g.en)} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {PALETTES.filter((p) => p.group === g.key).map((p) => {
            // Night only: the site is a galaxy (19 December 2026); each theme is its night colours.
            const c = p.dark;
            const accent = p.group === "look" && tintHex ? tintHex : c.accent;
            const r = p.look?.radius;
            const corner = r === undefined ? undefined : { borderRadius: r };
            const on = palette === p.key;
            // The special members' themes: shown to everyone, chosen only by members.
            const locked = !!p.special && !member;
            return (
              <button
                key={p.key}
                type="button"
                role="radio"
                aria-checked={on}
                aria-disabled={locked || undefined}
                onClick={() => !locked && setPalette(p.key)}
                className={cn(
                  "group flex flex-col gap-2.5 rounded-2xl border p-2.5 text-start transition-[border-color,box-shadow]",
                  on ? "border-accent ring-2 ring-accent/30" : "border-line hover:border-line-strong",
                  locked && "cursor-not-allowed hover:border-line",
                )}
              >
                {/* The app in small, in this theme's colours. */}
                <span aria-hidden="true" className="relative flex h-24 flex-col gap-1.5 overflow-hidden rounded-xl p-2" style={{ background: p.look?.backdrop ?? c.bg }}>
                  <span className="flex h-4 items-center gap-1 rounded-md px-1.5" style={{ background: c.card, ...corner }}>
                    <span className="size-2 rounded-sm" style={{ background: accent }} />
                    <span className="h-1 w-8 rounded-full opacity-60" style={{ background: c.text }} />
                    <span className="ms-auto h-2 w-5 rounded-full" style={{ background: c.chip }} />
                  </span>
                  <span className="flex flex-1 gap-1.5">
                    <span className="flex flex-1 flex-col gap-1 rounded-md p-1.5" style={{ background: c.card, ...corner }}>
                      <span className="h-1 w-3/4 rounded-full opacity-70" style={{ background: c.text }} />
                      <span className="h-1 w-1/2 rounded-full opacity-35" style={{ background: c.text }} />
                      <span className="mt-auto h-3 w-10 rounded-full" style={{ background: accent, ...corner, ...(p.look ? { boxShadow: `0 0 10px -2px ${accent}` } : {}) }} />
                    </span>
                    <span className="flex w-1/3 flex-col gap-1 rounded-md p-1.5" style={{ background: c.card, ...corner }}>
                      <span className="h-2 rounded-sm" style={{ background: c.chip }} />
                      <span className="h-2 rounded-sm" style={{ background: c.chip }} />
                    </span>
                  </span>
                  {locked && (
                    <span className="absolute inset-0 flex items-center justify-center bg-black/35">
                      <span className="flex size-8 items-center justify-center rounded-full bg-black/55 text-white">
                        <Lock size={15} />
                      </span>
                    </span>
                  )}
                  {on && (
                    <span className="absolute end-1.5 top-1.5 flex size-5 items-center justify-center rounded-full" style={{ background: accent, color: c.onAccent }}>
                      <Check size={12} strokeWidth={3} />
                    </span>
                  )}
                </span>
                <span className="flex flex-col gap-0.5 px-0.5">
                  <span className="flex items-center gap-2 text-sm font-semibold">
                    {lang === "en" ? p.en : p.ar}
                    {p.special && (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-gradient-to-l from-[#e6c36a] to-[#b08a2e] px-2 py-0.5 text-[10px] font-bold whitespace-nowrap text-[#2a1d00]">
                        <Emoji emoji="💎" className="size-3" />
                        {tr("مميّز", "Special")}
                      </span>
                    )}
                  </span>
                  <span className="text-xs leading-relaxed text-muted">{lang === "en" ? p.aboutEn : p.aboutAr}</span>
                </span>
              </button>
            );
          })}
        </div>
        {/* The full looks wear any of our colours: first the look, then its colour. */}
        {g.key === "look" && (
          <div className="flex flex-col gap-2 rounded-2xl border border-line p-3">
            <p className="text-xs font-semibold">
              {tr("لون المظهر", "The look's colour")}
              {!lookOn && <span className="ms-1.5 font-normal text-muted">{tr("· اختر مظهراً كاملاً أولاً", "· choose a full look first")}</span>}
            </p>
            <div role="radiogroup" aria-label={tr("لون المظهر", "The look's colour")} className="flex flex-wrap gap-2">
              {TINTS.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  role="radio"
                  aria-checked={tint === t.key}
                  aria-disabled={!lookOn || undefined}
                  title={tr(t.ar, t.en)}
                  onClick={() => lookOn && setTint(t.key)}
                  className={cn("tint-chip", tint === t.key && "is-on", !lookOn && "cursor-not-allowed opacity-45")}
                >
                  <span
                    aria-hidden="true"
                    className="tint-dot"
                    style={t.hex ? { background: t.hex } : { background: `conic-gradient(${PALETTES.filter((x) => x.group === "look").map((x) => x.dark.accent).join(",")})` }}
                  />
                  <span>{tr(t.ar, t.en)}</span>
                </button>
              ))}
            </div>
          </div>
        )}
        </section>
        ))}
      </div>
    </Dialog>
  );
}
