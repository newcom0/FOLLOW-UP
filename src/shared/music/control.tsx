import { Music2, Volume1, Volume2, VolumeX } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useFmt } from "@/shared/lib/i18n";
import { useLook } from "@/shared/lib/look";
import { cn } from "@/shared/lib/utils";
import { setMusic, SOFT, useMusic } from "./choice";
import { pieceOf } from "./pieces";

/** On or off, how loud, and what is playing. Nothing for a theme without music. */
export function MusicControl({ className }: { className?: string }) {
  const { tr } = useFmt();
  const piece = pieceOf(useLook());
  const { on, volume } = useMusic();
  const id = useId();
  if (!piece) return null;
  const by = tr(piece.byAr ?? "", piece.byEn ?? "");
  const percent = Math.round(volume * 100);
  const Loud = !on || !percent ? VolumeX : percent < 50 ? Volume1 : Volume2;
  return (
    <div role="group" aria-label={tr("موسيقى الثيم", "The theme's music")} className={cn("music", className)}>
      <label className="music-switch">
        <span>
          <b>{tr("موسيقى الثيم", "The theme's music")}</b>
          <span id={`${id}-piece`}>{tr(piece.ar, piece.en)}</span>
          {by && <small>{by}</small>}
        </span>
        <input type="checkbox" role="switch" checked={on} aria-label={tr("موسيقى الثيم", "The theme's music")} aria-describedby={`${id}-piece`} onChange={(e) => setMusic({ on: e.target.checked, ...(e.target.checked && !volume ? { volume: SOFT } : {}) })} className="size-4.5 accent-accent" />
      </label>
      <div className={cn("music-volume", !on && "is-off")}>
        <Loud size={18} aria-hidden="true" />
        <input
          type="range"
          min={0}
          max={100}
          step={5}
          value={percent}
          aria-label={tr("مستوى الصوت", "Volume")}
          aria-valuetext={`${percent}%`}
          // Whoever moves it wants to hear it.
          onChange={(e) => setMusic({ on: true, volume: Number(e.target.value) / 100 })}
          style={{ "--part": percent / 100 } as React.CSSProperties}
        />
        <span className="num" aria-hidden="true">
          {percent}%
        </span>
      </div>
    </div>
  );
}

/**
 * The music's round button: on the sign-in page and in the top row, only in a theme that has music. When it is off a press
 * plays it; the small panel that opens has the volume and the switch. The panel hangs on the body, beside its button (from
 * the bottom on a phone, like the themes).
 */
export function MusicButton() {
  const { tr } = useFmt();
  const piece = pieceOf(useLook());
  const { on, volume } = useMusic();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!open) return;
    const put = () => {
      const at = button.current?.getBoundingClientRect(), box = panel.current;
      if (!at || !box) return;
      const wide = document.documentElement.clientWidth, half = box.offsetWidth / 2;
      box.style.setProperty("--x", `${Math.round(Math.min(wide - half * 2 - 12, Math.max(12, at.left + at.width / 2 - half)))}px`);
      const up = at.top > window.innerHeight / 2;
      box.style.setProperty("--y", `${Math.round(up ? at.top - box.offsetHeight - 10 : at.bottom + 10)}px`);
    };
    put();
    window.addEventListener("resize", put);
    window.addEventListener("scroll", put, { passive: true });
    return () => {
      window.removeEventListener("resize", put);
      window.removeEventListener("scroll", put);
    };
  }, [open]);
  useEffect(() => {
    if (!open) return;
    panel.current?.focus({ preventScroll: true });
    const press = (e: PointerEvent) => {
      const at = e.target as Node;
      if (!panel.current?.contains(at) && !button.current?.contains(at)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault(); // this panel only, not what is open under it
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", press);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", press);
      document.removeEventListener("keydown", key);
    };
  }, [open]);
  if (!piece) return null;
  const sounds = on && volume > 0;
  const name = sounds ? tr("موسيقى الثيم: تعمل", "The theme's music: on") : tr("شغّل موسيقى الثيم", "Play the theme's music");
  return (
    <>
      <button
        ref={button}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={name}
        title={name}
        onClick={() => {
          if (!open && !sounds) setMusic({ on: true, ...(volume ? {} : { volume: SOFT }) });
          setOpen(!open);
        }}
        className={cn("music-open relative flex size-10 flex-none items-center justify-center rounded-full text-muted transition-colors before:absolute before:-inset-0.5 hover:bg-chip hover:text-text", !sounds && "is-off")}
      >
        <Music2 size={18} aria-hidden="true" />
      </button>
      {open &&
        createPortal(
          <div ref={panel} role="dialog" aria-label={tr("موسيقى الثيم", "The theme's music")} tabIndex={-1} className="look-panel music-panel">
            <MusicControl />
          </div>,
          document.body,
        )}
    </>
  );
}
