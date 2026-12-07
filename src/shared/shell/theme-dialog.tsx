import { Check, Moon, Sun } from "lucide-react";
import { useFmt } from "@/shared/lib/i18n";
import { PALETTES, setPalette, setTheme, usePalette, useTheme } from "@/shared/lib/theme";
import { cn } from "@/shared/lib/utils";
import { Dialog } from "@/shared/ui";

/**
 * "Appearance" (the account menu's button): day or night on top, then the themes as small previews of the app drawn
 * in their own colours (a top bar, a card, a button), in the mode chosen. A press changes the site at once; the
 * window stays open so the person can compare. Saved in this browser (shared/lib/theme.ts).
 */
export function ThemeDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { tr, lang } = useFmt();
  const theme = useTheme();
  const palette = usePalette();
  const modes = [
    { key: "light" as const, ar: "نهاري", en: "Light", Icon: Sun },
    { key: "dark" as const, ar: "ليلي", en: "Dark", Icon: Moon },
  ];

  return (
    <Dialog open={open} onClose={onClose} title={tr("المظهر", "Appearance")}>
      <div className="flex flex-col gap-5">
        <div role="radiogroup" aria-label={tr("الوضع", "Mode")} className="flex rounded-full bg-chip/70 p-1 dark:bg-chip">
          {modes.map(({ key, ar, en, Icon }) => (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={theme === key}
              onClick={() => setTheme(key)}
              className={cn(
                "inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-full text-sm transition-colors",
                theme === key ? "bg-card font-semibold text-text shadow-card dark:bg-accent-soft dark:text-accent-ink" : "text-muted hover:text-text",
              )}
            >
              <Icon size={15} aria-hidden="true" />
              {tr(ar, en)}
            </button>
          ))}
        </div>

        <div role="radiogroup" aria-label={tr("السمات", "Themes")} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {PALETTES.map((p) => {
            const c = p[theme];
            const on = palette === p.key;
            return (
              <button
                key={p.key}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setPalette(p.key)}
                className={cn(
                  "group flex flex-col gap-2.5 rounded-2xl border p-2.5 text-start transition-[border-color,box-shadow]",
                  on ? "border-accent ring-2 ring-accent/30" : "border-line hover:border-line-strong",
                )}
              >
                {/* The app in small, in this theme's colours. */}
                <span aria-hidden="true" className="relative flex h-24 flex-col gap-1.5 overflow-hidden rounded-xl p-2" style={{ background: c.bg }}>
                  <span className="flex h-4 items-center gap-1 rounded-md px-1.5" style={{ background: c.card }}>
                    <span className="size-2 rounded-sm" style={{ background: c.accent }} />
                    <span className="h-1 w-8 rounded-full opacity-60" style={{ background: c.text }} />
                    <span className="ms-auto h-2 w-5 rounded-full" style={{ background: c.chip }} />
                  </span>
                  <span className="flex flex-1 gap-1.5">
                    <span className="flex flex-1 flex-col gap-1 rounded-md p-1.5" style={{ background: c.card }}>
                      <span className="h-1 w-3/4 rounded-full opacity-70" style={{ background: c.text }} />
                      <span className="h-1 w-1/2 rounded-full opacity-35" style={{ background: c.text }} />
                      <span className="mt-auto h-3 w-10 rounded-full" style={{ background: c.accent }} />
                    </span>
                    <span className="flex w-1/3 flex-col gap-1 rounded-md p-1.5" style={{ background: c.card }}>
                      <span className="h-2 rounded-sm" style={{ background: c.chip }} />
                      <span className="h-2 rounded-sm" style={{ background: c.chip }} />
                    </span>
                  </span>
                  {on && (
                    <span className="absolute end-1.5 top-1.5 flex size-5 items-center justify-center rounded-full" style={{ background: c.accent, color: c.onAccent }}>
                      <Check size={12} strokeWidth={3} />
                    </span>
                  )}
                </span>
                <span className="flex flex-col gap-0.5 px-0.5">
                  <span className="flex items-center gap-2 text-sm font-semibold">
                    {lang === "en" ? p.en : p.ar}
                    {/* Its two modes, side by side. */}
                    <span aria-hidden="true" className="ms-auto flex overflow-hidden rounded-full ring-1 ring-line">
                      <span className="size-3.5" style={{ background: p.light.accent }} />
                      <span className="size-3.5" style={{ background: p.dark.accent }} />
                    </span>
                  </span>
                  <span className="text-xs leading-relaxed text-muted">{lang === "en" ? p.aboutEn : p.aboutAr}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </Dialog>
  );
}
