import { Music2, Volume1, Volume2, VolumeX } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useFmt } from "@/shared/lib/i18n";
import { useLook } from "@/shared/lib/look";
import { cn } from "@/shared/lib/utils";
import { pickPiece, setMusic, SOFT, useMusic } from "./choice";
import { pieceOf, piecesOf } from "./pieces";
import { sound } from "./press";
import { setPress, usePress } from "./press-choice";
import { pressSoundOf } from "./press-notes";

/** Its bars stand for the music: they move beside the piece that is heard. */
const Bars = () => (
  <span className="music-bars" aria-hidden="true">
    <i />
    <i />
    <i />
  </span>
);

/** How long a piece is, as on a record: 1:46. */
const clock = (secs: number) => `${Math.floor(Math.round(secs) / 60)}:${String(Math.round(secs) % 60).padStart(2, "0")}`;

/** On or off, which of the theme's two pieces, and how loud. Nothing for a theme without music. */
export function MusicControl({ className }: { className?: string }) {
  const { tr } = useFmt();
  const look = useLook();
  const { on, volume, pieces } = useMusic();
  const piece = pieceOf(look, pieces[look]);
  const id = useId();
  if (!piece) return null;
  const percent = Math.round(volume * 100);
  const Loud = !on || !percent ? VolumeX : percent < 50 ? Volume1 : Volume2;
  return (
    <div role="group" aria-label={tr("موسيقى الثيم", "The theme's music")} className={cn("music", className)}>
      <label className="music-switch">
        <b>{tr("موسيقى الثيم", "The theme's music")}</b>
        <input type="checkbox" role="switch" checked={on} aria-label={tr("موسيقى الثيم", "The theme's music")} onChange={(e) => setMusic({ on: e.target.checked, ...(e.target.checked && !volume ? { volume: SOFT } : {}) })} className="size-4.5 accent-accent" />
      </label>
      <div role="radiogroup" aria-label={tr("المقطوعة", "The piece")} className={cn("music-pieces", (!on || !percent) && "is-off")}>
        {piecesOf(look).map((p) => (
          <label key={p.id}>
            <input type="radio" name={`${id}-piece`} checked={p.id === piece.id} onChange={() => pickPiece(look, p.id)} onClick={() => p.id === piece.id && !on && pickPiece(look, p.id)} className="sr-only" />
            <Bars />
            <span>{tr(p.ar, p.en)}</span>
            <span className="num">{clock(p.secs)}</span>
          </label>
        ))}
      </div>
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

/** Do the circles make a sound when they are pressed? Every theme has its own; turning it on lets it be heard. */
export function PressControl({ className }: { className?: string }) {
  const { tr } = useFmt();
  const look = useLook();
  const on = usePress();
  const id = useId();
  const { ar, en } = pressSoundOf(look);
  const name = tr("صوت الضغط على الدوائر", "Sound when a circle is pressed");
  return (
    <div className={cn("music", className)}>
      <label className="music-switch">
        <span>
          <b>{name}</b>
          <span id={`${id}-press`}>{tr(ar, en)}</span>
        </span>
        <input
          type="checkbox"
          role="switch"
          checked={on}
          aria-label={name}
          aria-describedby={`${id}-press`}
          onChange={(e) => {
            setPress(e.target.checked);
            if (e.target.checked) sound(look, { note: 2, back: false });
          }}
          className="size-4.5 accent-accent"
        />
      </label>
    </div>
  );
}

/**
 * The music's round button: on the sign-in page and in the top row. When the music is off a press plays it; the small panel
 * that opens has the volume and the switch. In the top row (`press`) it has the sound of the circles too, and a look
 * without music keeps the button for that alone. The panel hangs on the body, beside its button (from
 * the bottom on a phone, like the themes).
 */
export function MusicButton({ press: circles = false }: { press?: boolean }) {
  const { tr } = useFmt();
  const piece = pieceOf(useLook());
  const { on, volume } = useMusic();
  const pressing = usePress();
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
  if (!piece && !circles) return null;
  const sounds = piece ? on && volume > 0 : pressing;
  const name = piece
    ? sounds
      ? tr("موسيقى الثيم: تعمل", "The theme's music: on")
      : tr("شغّل موسيقى الثيم", "Play the theme's music")
    : pressing
      ? tr("صوت الضغط على الدوائر: يعمل", "Sound when a circle is pressed: on")
      : tr("صوت الضغط على الدوائر: متوقف", "Sound when a circle is pressed: off");
  const Icon = piece ? Music2 : pressing ? Volume2 : VolumeX;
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
          if (piece && !open && !sounds) setMusic({ on: true, ...(volume ? {} : { volume: SOFT }) });
          setOpen(!open);
        }}
        className={cn("music-open relative flex size-10 flex-none items-center justify-center rounded-full text-muted transition-colors before:absolute before:-inset-0.5 hover:bg-chip hover:text-text", piece && !sounds && "is-off")}
      >
        <Icon size={18} aria-hidden="true" />
      </button>
      {open &&
        createPortal(
          <div ref={panel} role="dialog" aria-label={piece ? tr("موسيقى الثيم", "The theme's music") : tr("الصوت", "Sound")} tabIndex={-1} className="look-panel music-panel">
            {piece && <MusicControl />}
            {circles && <PressControl />}
          </div>,
          document.body,
        )}
    </>
  );
}
