import { useFmt } from "@/shared/lib/i18n";
import { useGalaxyFlat } from "@/shared/ui";

/** Under the open galaxy map: 3D planets or 2D circles, and the way back to the page. */
export function MapButtons({ onClose }: { onClose: () => void }) {
  const { tr } = useFmt();
  const [flat, setFlat] = useGalaxyFlat();
  return (
    <div className="fixed bottom-6 start-1/2 z-20 flex -translate-x-1/2 items-center gap-3 rtl:translate-x-1/2">
      {/* 3D planets or 2D circles with icons (Yasser, 19 December 2026); the choice stays on this device. */}
      <div role="group" aria-label={tr("شكل الخريطة", "Map style")} className="galaxy-dim">
        {([false, true] as const).map((on) => (
          <button key={String(on)} type="button" aria-pressed={flat === on} onClick={() => setFlat(on)} title={on ? tr("دوائر بأيقونات", "Circles with icons") : tr("كواكب مجسّمة", "Planets in 3D")}>
            {on ? "2D" : "3D"}
          </button>
        ))}
      </div>
      <button type="button" onClick={onClose} className="galaxy-back">
        {tr("العودة إلى الصفحة", "Back to the page")}
      </button>
    </div>
  );
}
