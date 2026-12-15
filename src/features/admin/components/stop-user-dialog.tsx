import { UserMinus, UserCheck } from "lucide-react";
import { useState } from "react";
import { useFmt } from "@/shared/lib/i18n";
import { roleName } from "@/shared/lib/site";
import { Avatar, Button, Dialog, errorText, useToast } from "@/shared/ui";
import { adminApi } from "../api";
import type { AdminUser } from "../types";
import { DeleteUserButton } from "./delete-user";

/**
 * The monitor's window for one account: she can't change it, but she can remove the person from the platform (stop the
 * account) or bring them back. It asks first, says what stopping does, and shows the server's reason when it refuses
 * (for example a project manager who still runs unfinished projects). A stopped account can also be deleted from here.
 */
export function StopUserDialog({ user, onClose, onSaved }: { user: AdminUser; onClose: () => void; onSaved: () => void }) {
  const { tr, lang } = useFmt();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const name = lang === "en" && user.name_en ? user.name_en : user.name;

  const run = async () => {
    setBusy(true);
    setError("");
    try {
      await adminApi.updateUser(user.id, { active: !user.active });
      toast(user.active ? tr(`أُزيل ${user.name} من المنصة.`, `${name} was removed from the platform.`) : tr(`عاد ${user.name} إلى المنصة.`, `${name} is back on the platform.`));
      onSaved();
      onClose();
    } catch (e) {
      setError(errorText(e, tr));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={user.active ? tr(`إزالة ${user.name} من المنصة؟`, `Remove ${name} from the platform?`) : tr(`إعادة ${user.name} إلى المنصة؟`, `Bring ${name} back to the platform?`)}
      className="max-w-md"
      footer={
        <>
          <Button variant="secondary" disabled={busy} onClick={onClose}>
            {tr("إلغاء", "Cancel")}
          </Button>
          {user.active ? (
            <Button disabled={busy} className="bg-danger text-card hover:bg-danger hover:opacity-90" onClick={run}>
              <UserMinus size={16} aria-hidden="true" />
              {tr("أزله من المنصة", "Remove from the platform")}
            </Button>
          ) : (
            <Button disabled={busy} onClick={run}>
              <UserCheck size={16} aria-hidden="true" />
              {tr("أعده إلى المنصة", "Bring back")}
            </Button>
          )}
        </>
      }
    >
      <div className="flex items-center gap-3 rounded-xl border border-line p-3">
        <Avatar user={user} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-medium">{name}</span>
          <span dir="ltr" className="truncate text-start text-xs text-muted">
            {user.email}
          </span>
        </span>
        <span className="text-xs text-muted">{roleName(user, lang)}</span>
      </div>
      <p className="mt-3 text-sm text-muted">
        {user.active
          ? tr(
              "لن يستطيع الدخول بعد الآن، ويُخرَج من كل أجهزته فوراً. لا يُحذف شيء: مهامه وتعليقاته وسجله تبقى، ويُسجَّل ذلك في سجل العمليات.",
              "They can't sign in any more and are signed out everywhere at once. Nothing is deleted: their tasks, comments and history stay, and the audit log records it.",
            )
          : tr("يستطيع الدخول من جديد بكلمة مروره نفسها، ويجد مهامه كما تركها.", "They can sign in again with the same password and find their tasks as they left them.")}
      </p>
      {!user.active && (
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4">
          <DeleteUserButton
            user={user}
            onDeleted={() => {
              onSaved();
              onClose();
            }}
          />
          <span className="text-xs text-muted">{tr("لا يعود بعد الحذف.", "There is no way back after deleting.")}</span>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}
    </Dialog>
  );
}
