import { ChevronLeft, LayoutDashboard, type LucideIcon, Waypoints } from "lucide-react";
import { useSyncExternalStore } from "react";
import { useDesign, type Design } from "@/shared/lib/design";
import { useFmt } from "@/shared/lib/i18n";

/** Each design's name, and in two short sentences what it looks like and who it suits (design-choice.tsx). */
export const DESIGNS: Record<Design, { ar: string; en: string; aboutAr: string; aboutEn: string; icon: LucideIcon }> = {
  // "Nodes" is the same word in both languages: Yasser's name for it.
  nodes: {
    ar: "خريطة Nodes",
    en: "Nodes map",
    aboutAr: "صفحة بيضاء واحدة وكل ما فيها دوائر موصولة: اضغط دائرة فتخرج منها محتوياتها. الأبسط والأسهل من أول يوم.",
    aboutEn: "One white page, and everything on it is a circle. Press a circle and what is inside it grows out. The simplest from day one.",
    icon: Waypoints,
  },
  dashboard: {
    ar: "لوحة تحكم Nodes",
    en: "Nodes dashboard",
    aboutAr: "الألوان والدوائر نفسها، مع قائمة ثابتة على الجانب وصفحات كاملة بالقوائم والأرقام. الأقرب إلى البرامج التي تعرفها.",
    aboutEn: "The same colours and circles, with a menu that stays at the side and full pages of lists and numbers. The closest to the programs you know.",
    icon: LayoutDashboard,
  },
};

// The window with the two designs, opened from the top bar or the account menu. It is drawn once, by the frame that both
// share (app-frame.tsx), so it is kept here and not in the button.
let asked = false;
const listeners = new Set<() => void>();
function ask(open: boolean) {
  asked = open;
  listeners.forEach((l) => l());
}
export const openDesigns = () => ask(true);
export const closeDesigns = () => ask(false);
export const useDesignsAsked = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => asked,
    () => false,
  );

/**
 * The design's button in the top bar: it opens the same window as the first sign-in, each design drawn small with what it
 * is (Yasser, 23 December 2026; before, three small buttons changed it at once). On a phone the bar has no room for it:
 * the account menu has the same.
 */
export function DesignButton() {
  const { tr } = useFmt();
  const { ar, en, icon: Icon } = DESIGNS[useDesign()];
  const name = tr(`التصميم: ${ar}. غيّره`, `The design: ${en}. Change it`);
  return (
    <button type="button" aria-haspopup="dialog" aria-label={name} title={name} onClick={openDesigns} className="design-open">
      <Icon size={17} aria-hidden="true" />
      <span aria-hidden="true">{tr("التصميم", "Design")}</span>
    </button>
  );
}

/** The same in the account menu, on every screen. `onOpen` closes the menu first. */
export function DesignMenuItem({ onOpen }: { onOpen: () => void }) {
  const { tr } = useFmt();
  const { ar, en, icon: Icon } = DESIGNS[useDesign()];
  return (
    <button
      type="button"
      role="menuitem"
      tabIndex={-1}
      aria-haspopup="dialog"
      onClick={() => {
        onOpen();
        openDesigns();
      }}
      className="-mx-1.5 flex items-center gap-2 rounded-xl px-1.5 py-1.5 text-[13px] transition-colors hover:bg-chip/60 focus-visible:bg-chip/60"
    >
      <span className="flex items-center gap-2 text-muted">
        <Icon size={14} aria-hidden="true" />
        {tr("التصميم", "Design")}
      </span>
      <span className="ms-auto flex items-center gap-1.5 font-medium">
        {tr(ar, en)}
        <ChevronLeft size={15} aria-hidden="true" className="text-muted ltr:rotate-180" />
      </span>
    </button>
  );
}
