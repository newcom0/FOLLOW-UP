import { Trash2 } from "lucide-react";
import { useState } from "react";
import { useFmt } from "@/shared/lib/i18n";
import { Button, Dialog, errorText, useToast } from "@/shared/ui";
import { adminApi } from "../api";
import type { AdminUser } from "../types";

/**
 * "Delete the account" for a stopped account (the monitor, 15 December 2026: "able to delete users"; canDeleteUser).
 * It asks once more, in plain words, because it can't be undone; then the account leaves every list.
 */
export function DeleteUserButton({ user, onDeleted, size }: { user: AdminUser; onDeleted: () => void; size?: "sm" }) {
  const { tr, lang } = useFmt();
  const toast = useToast();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const name = lang === "en" && user.name_en ? user.name_en : user.name;

  const run = async () => {
    setBusy(true);
    setError("");
    try {
      await adminApi.deleteUser(user.id);
      toast(tr(`حُذف حساب ${user.name}.`, `${name}'s account is deleted.`));
      setAsking(false);
      onDeleted();
    } catch (e) {
      setError(errorText(e, tr));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button variant="secondary" size={size} className="text-danger" onClick={() => setAsking(true)}>
        <Trash2 size={15} aria-hidden="true" />
        {tr("احذف الحساب", "Delete the account")}
      </Button>
      <Dialog
        open={asking}
        onClose={() => !busy && setAsking(false)}
        title={tr(`حذف حساب ${user.name} نهائياً؟`, `Delete ${name}'s account for good?`)}
        className="max-w-md"
        footer={
          <>
            <Button variant="secondary" disabled={busy} onClick={() => setAsking(false)}>
              {tr("إلغاء", "Cancel")}
            </Button>
            <Button disabled={busy} className="bg-danger text-card hover:bg-danger hover:opacity-90" onClick={run}>
              <Trash2 size={16} aria-hidden="true" />
              {tr("نعم، احذفه", "Yes, delete it")}
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">
          {tr(
            "يختفي الحساب من قائمة المستخدمين ومن كل الاختيارات، ولا يمكن إعادته بعد ذلك. يبقى اسمه على مهامه وتعليقاته ورسائله القديمة، ويصير بريده متاحاً لحساب جديد. يُسجَّل الحذف في سجل العمليات.",
            "The account leaves the users list and every picker, and can't be brought back. Its name stays on its old tasks, comments and messages, and its email is free for a new account. The audit log records it.",
          )}
        </p>
        {error && (
          <p role="alert" className="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
            {error}
          </p>
        )}
      </Dialog>
    </>
  );
}
