import { LayoutDashboard, Orbit } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { navFor } from "@/shared/lib/access";
import { setDesign, useDesign, type Design } from "@/shared/lib/design";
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
};

/**
 * The button in the top bar that changes to the other design (Yasser, 22 December 2026). It names the design it takes
 * you to. "Dashboard" also opens the dashboard page at once, from the map or any page (Yasser, 22 December 2026);
 * someone without that page (an employee) stays on theirs. On a phone the bar has no room for this button: the account
 * menu's switch, which keeps the page you are on, is there on every screen.
 */
export function DesignButton() {
  const { tr } = useFmt();
  const user = useUser();
  const other: Design = useDesign() === "planets" ? "dashboard" : "planets";
  const { ar, en, icon: Icon } = DESIGNS[other];
  const router = useRouter();
  const live = useSiteLive();
  const home = other === "dashboard" && !hiddenNavKeys(live, user).includes("dashboard") ? navFor(user.role).find((n) => n.key === "dashboard")?.href : undefined;
  // Downloaded before the press, so it opens at once.
  useEffect(() => {
    if (home) router.prefetch(home);
  }, [home, router]);
  return (
    <button
      type="button"
      onClick={() => {
        setDesign(user.id, other);
        if (home) router.push(home);
      }}
      title={tr(`غيّر التصميم إلى ${ar}`, `Change the design to ${en}`)}
      className="hidden h-10 shrink-0 items-center gap-2 rounded-full border border-line px-3.5 text-[13px] font-medium whitespace-nowrap transition-colors hover:border-accent hover:text-accent-ink md:inline-flex"
    >
      <Icon size={16} aria-hidden="true" />
      <span className="sr-only">{tr("غيّر التصميم إلى ", "Change the design to ")}</span>
      <span className="max-lg:sr-only">{tr(ar, en)}</span>
    </button>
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
      options={(["planets", "dashboard"] as const).map((key) => ({
        key,
        on: design === key,
        label: key === "dashboard" ? tr("اللوحة", "Dashboard") : tr(DESIGNS[key].ar, DESIGNS[key].en),
        onPick: () => setDesign(user.id, key),
      }))}
    />
  );
}
