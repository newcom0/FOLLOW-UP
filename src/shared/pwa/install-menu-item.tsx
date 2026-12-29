import { Download } from "lucide-react";
import { useFmt } from "@/shared/lib/i18n";
import { MenuRow } from "@/shared/ui";
import { installApp, useInstallWay } from "./install";

/**
 * "Install the app" in the account menu: only when this browser can install it now (Chrome's offer, or an iPhone/iPad),
 * never once it is installed or opened as the app. `onPick` closes the menu.
 */
export function InstallMenuItem({ onPick }: { onPick: () => void }) {
  const { tr } = useFmt();
  const way = useInstallWay();
  if (!way) return null;
  return (
    <button
      type="button"
      role="menuitem"
      tabIndex={-1}
      title={tr("على شاشتك الرئيسية، بنافذته الخاصة", "On your home screen, in its own window")}
      className="am-row"
      onClick={() => {
        onPick();
        void installApp();
      }}
    >
      <MenuRow icon={<Download />}>{tr("ثبّت التطبيق", "Install the app")}</MenuRow>
    </button>
  );
}
