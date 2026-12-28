import { Camera } from "lucide-react";
import type { User } from "@/shared/api/types";
import { jobLine } from "@/shared/lib/job-line";
import { useFmt } from "@/shared/lib/i18n";
import { roleName } from "@/shared/lib/site";
import { Avatar } from "./avatar";
import { CopyText } from "./copy-text";
import { SpecialBadge } from "./special-badge";

/**
 * The top of the two windows about me, the same in both (Yasser, 28 December 2026): my picture, which the camera on it
 * changes, then my name, my job and my email, the whole of it. `inMenu`: in the account window, whose parts are a menu's.
 */
export function MeHead({ user, onPicture, inMenu = false }: { user: User; /** Without it the picture is only shown. */ onPicture?: () => void; inMenu?: boolean }) {
  const { tr, lang } = useFmt();
  const change = tr("غيّر صورتك الشخصية", "Change your picture");
  const face = <Avatar user={user} size="xl" className={inMenu ? undefined : "size-20 text-3xl"} />;
  return (
    <div className="me-head">
      {onPicture ? (
        <button type="button" role={inMenu ? "menuitem" : undefined} tabIndex={inMenu ? -1 : undefined} aria-label={change} title={change} onClick={onPicture} className="me-face">
          {face}
          <span aria-hidden="true" className="me-camera">
            <Camera size={13} />
          </span>
        </button>
      ) : (
        <span className="me-face">{face}</span>
      )}
      <div className="me-name">
        <p>
          <bdi>{lang === "en" && user.name_en ? user.name_en : user.name}</bdi>
          <SpecialBadge person={user} />
        </p>
        <p>
          {jobLine(user.title, roleName(user, lang)).map((part) => (
            <bdi key={part}>{part}</bdi>
          ))}
        </p>
        {inMenu ? <p dir="ltr">{user.email}</p> : <CopyText value={user.email} dir="ltr" />}
      </div>
    </div>
  );
}
