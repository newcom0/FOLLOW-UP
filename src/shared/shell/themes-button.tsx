import { Palette } from "lucide-react";
import { useEffect, useRef } from "react";
import { useFmt } from "@/shared/lib/i18n";
import { useLook } from "@/shared/lib/look";
import { seeLook, useNewLooks } from "@/shared/lib/new-looks";
import { opened } from "@/shared/lib/opened";
import { useUser } from "@/shared/lib/session";
import { isSpecial } from "@/shared/lib/special";
import { LookDialog } from "./look-dialog";
import { ThemeReminder } from "./theme-reminder";

const looks = opened();
/** Opens the window with every theme, from anywhere (the account menu has it too). */
export const openLooks = () => looks.open(true);
/** The frame closes it when its person leaves. Not this button: a theme with another frame has a button of its own, and the window stays open while themes are tried. */
export const closeLooks = looks.close;

/**
 * The themes' round button in the top row (Yasser, 28 December 2026: "put the themes button here"). It draws the window
 * with the themes, and the reminder that there are some hangs from it. The music and the sound of the circles are in that
 * window too, so the row has no button of their own for them. A number on it says how many themes are new.
 */
export function ThemesButton() {
  const { tr, num } = useFmt();
  const user = useUser();
  const open = !!looks.useOpen();
  const button = useRef<HTMLButtonElement>(null);
  const look = useLook(), fresh = useNewLooks().length;
  // Who wears it knows it, also when the themes change by themselves.
  useEffect(() => seeLook(look), [look]);
  const name = tr("المظهر: اختر ثيماً", "Appearance: choose a theme") + (fresh ? tr(`. ثيمات جديدة: ${fresh}`, `. New themes: ${fresh}`) : "");
  return (
    <>
      <button
        ref={button}
        type="button"
        aria-haspopup="dialog"
        aria-label={name}
        title={name}
        onClick={openLooks}
        className="relative flex size-10 flex-none items-center justify-center rounded-full text-muted transition-colors before:absolute before:-inset-0.5 hover:bg-chip hover:text-text"
      >
        <Palette size={18} aria-hidden="true" />
        {fresh > 0 && (
          <span aria-hidden="true" className="num absolute -end-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-danger px-1 text-[11px] font-bold text-white">
            {num(fresh)}
          </span>
        )}
      </button>
      <LookDialog open={open} onClose={looks.close} />
      <ThemeReminder
        from={button}
        where={tr("تجدها دائماً في هذا الزر.", "Find them any time behind this button.")}
        inside
        member={isSpecial(user)}
        found={open}
        onOpen={() => {
          button.current?.focus(); // the window gives the focus back here, not to the reminder that is gone
          openLooks();
        }}
      />
    </>
  );
}
