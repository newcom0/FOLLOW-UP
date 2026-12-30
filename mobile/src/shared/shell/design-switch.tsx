// The design's button and its row in the account menu, with the app's three designs (./forms.ts). Which window is open is the
// website's (design-switch.tsx there).
import { openDesigns } from "@web/shared/shell/design-switch";
import { useFmt } from "@/shared/lib/i18n";
import { useBoard } from "@/shared/lib/look";
import { MenuRow } from "@/shared/ui";
import { FORMS, useForm } from "./forms";

export { closeDesigns, DESIGNS, openDesigns, useDesignsAsked } from "@web/shared/shell/design-switch";

export function DesignButton() {
  const { tr } = useFmt(), { ar, en, icon: Icon } = FORMS[useForm()], name = tr(`التصميم: ${ar}. غيّره`, `The design: ${en}. Change it`);
  return (
    <button type="button" aria-haspopup="dialog" aria-label={name} onClick={openDesigns} className="design-open">
      <Icon size={17} aria-hidden="true" />
      <span aria-hidden="true">{tr("التصميم", "Design")}</span>
    </button>
  );
}

export function DesignMenuItem({ onOpen }: { onOpen: (openWindow: () => void) => void }) {
  const { tr } = useFmt(), { ar, en, icon: Icon } = FORMS[useForm()];
  if (useBoard()) return null;
  return (
    <button type="button" role="menuitem" tabIndex={-1} aria-haspopup="dialog" onClick={() => onOpen(openDesigns)} className="am-row">
      <MenuRow icon={<Icon />} value={tr(ar, en)} opens>
        {tr("التصميم", "Design")}
      </MenuRow>
    </button>
  );
}
