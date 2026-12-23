import { LayoutDashboard, Orbit, Waypoints } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { navFor } from "@/shared/lib/access";
import { DESIGN_KEYS, setDesign, useDesign, type Design } from "@/shared/lib/design";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { hiddenNavKeys, useSiteLive } from "@/shared/lib/site";
import { MenuSwitch } from "./account-menu";

export const DESIGNS: Record<Design, { ar: string; en: string; aboutAr: string; aboutEn: string; icon: typeof Orbit }> = {
  planets: {
    ar: "الكواكب",
    en: "Planets",
    aboutAr: "كل صفحة كوكب، وما فيها كواكب صغيرة حولها.",
    aboutEn: "Every page is a planet, with what is inside it as small planets around it.",
    icon: Orbit,
  },
  dashboard: {
    ar: "لوحة التحكم",
    en: "Dashboard",
    aboutAr: "قائمة جانبية ثابتة، وصفحات واضحة بالقوائم والأرقام.",
    aboutEn: "A side menu that stays in place, and clear pages with lists and numbers.",
    icon: LayoutDashboard,
  },
  // The same word in both languages: Yasser's name for it.
  nodes: {
    ar: "Nodes",
    en: "Nodes",
    aboutAr: "دائرة كبيرة تخرج منها الصفحات، وكل صفحة تخرج منها محتوياتها.",
    aboutEn: "The pages shoot out of one big circle, and what is inside a page out of another.",
    icon: Waypoints,
  },
};

/**
 * The three designs in the top bar, as round buttons with the one in use filled (Yasser, 22 December 2026; Nodes
 * since 23 December). "Dashboard" also opens the dashboard page at once, from the map or any page (22 December);
 * someone without that page (an employee) stays on theirs. Nodes opens on its home. On a phone the bar
 * has no room for them: the account menu's switch, which keeps the page you are on, is there on every screen.
 */
export function DesignButton() {
  const { tr } = useFmt();
  const user = useUser();
  const design = useDesign();
  const router = useRouter();
  const live = useSiteLive();
  const home = design !== "dashboard" && !hiddenNavKeys(live, user).includes("dashboard") ? navFor(user.role).find((n) => n.key === "dashboard")?.href : undefined;
  // Downloaded before the press, so it opens at once.
  useEffect(() => {
    if (home) router.prefetch(home);
  }, [home, router]);
  return (
    <div role="group" aria-label={tr("التصميم", "Design")} className="design-dots">
      {DESIGN_KEYS.map((key) => {
        const { ar, en, icon: Icon } = DESIGNS[key];
        const on = key === design;
        const name = on ? tr(`التصميم الآن: ${ar}`, `The design now: ${en}`) : tr(`غيّر التصميم إلى ${ar}`, `Change the design to ${en}`);
        return (
          <button
            key={key}
            type="button"
            aria-pressed={on}
            aria-label={name}
            title={name}
            onClick={() => {
              if (on) return;
              setDesign(user.id, key);
              if (key === "dashboard" && home) router.push(home);
            }}
          >
            <Icon size={16} aria-hidden="true" />
            <span aria-hidden="true">{tr(ar, en)}</span>
          </button>
        );
      })}
    </div>
  );
}

/** The same choice in the account menu, on every screen. */
export function DesignSwitch() {
  const { tr } = useFmt();
  const user = useUser();
  const design = useDesign();
  return (
    <MenuSwitch
      icon={<Orbit size={14} aria-hidden="true" />}
      label={tr("التصميم", "Design")}
      options={DESIGN_KEYS.map((key) => ({
        key,
        on: design === key,
        label: key === "dashboard" ? tr("اللوحة", "Dashboard")  : tr(DESIGNS[key].ar, DESIGNS[key].en),
        onPick: () => setDesign(user.id, key),
      }))}
    />
  );
}
