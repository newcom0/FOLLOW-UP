import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { useFmt } from "@/shared/lib/i18n";
import { closeProfile, useOpenProfile } from "@/shared/lib/people";
import { Dialog } from "@/shared/ui";
import { MemberProfile } from "./member-profile";

/** Whoever's name or picture was pressed (shared/lib/people.ts), over the page one is on. Once on the page, in app/. */
export function MemberWindow() {
  const { tr } = useFmt();
  const id = useOpenProfile();
  const path = usePathname();
  // Something in it was opened (their project, their team): it is behind this window.
  useEffect(() => closeProfile, [path]);
  if (id === null) return null;
  return (
    <Dialog open onClose={closeProfile} title={tr("ملف العضو", "Member profile")}>
      <MemberProfile key={id} id={id} onLeave={closeProfile} />
    </Dialog>
  );
}
