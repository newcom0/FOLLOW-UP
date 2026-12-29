import { useFmt } from "@/shared/lib/i18n";
import { useSession } from "@/shared/lib/session";
import { isSpecial } from "@/shared/lib/special";
import { Dialog } from "@/shared/ui";
import { LookList } from "./look-list";

/** "Appearance" (the account menu's button): every theme of the site. A press changes it at once. */
export function LookDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { tr } = useFmt();
  const user = useSession()?.user;
  return (
    <Dialog open={open} onClose={onClose} title={tr("المظهر", "Appearance")} className="max-w-4xl">
      <LookList member={!!user && isSpecial(user)} locked={tr("تُفتح حين يقيّمك زملاؤك بأربع نجوم أو أكثر.", "They open when your colleagues rate you four stars or more.")} />
    </Dialog>
  );
}
