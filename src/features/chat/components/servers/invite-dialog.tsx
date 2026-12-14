import { useState } from "react";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { Button, Dialog, PeoplePicker, errorText, useToast } from "@/shared/ui";
import { chatApi } from "../../api";
import { mayJoinGroup } from "../../rules";
import type { Server } from "../../types";

/**
 * "Invite people": the server's owner picks colleagues and they are in it at once (inside one company there is no need
 * for Discord's invite links; they can come later with "apply to join").
 */
export function InviteDialog({ open, onClose, server, people, onSaved }: { open: boolean; onClose: () => void; server: Server; people: User[]; onSaved: () => void }) {
  const { tr } = useFmt();
  const toast = useToast();
  const [picked, setPicked] = useState<number[]>([]);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setPicked([]);
      setError(undefined);
    }
  }
  const outside = people.filter((u) => mayJoinGroup(u) && !server.member_ids.includes(u.id));

  const add = async () => {
    if (!picked.length) {
      setError(tr("اختر زميلاً واحداً على الأقل.", "Pick at least one person."));
      return;
    }
    setBusy(true);
    try {
      await chatApi.addServerMembers(server.id, picked);
      toast(tr(`أُضيف ${picked.length === 1 ? "زميل" : `${picked.length} زملاء`} إلى ${server.name}.`, `${picked.length} added to ${server.name}.`));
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
      open={open}
      onClose={onClose}
      title={tr(`ادعُ زملاءك إلى ${server.name}`, `Invite people to ${server.name}`)}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {tr("إلغاء", "Cancel")}
          </Button>
          <Button onClick={add} disabled={busy || !picked.length}>
            {tr("أضفهم", "Add them")}
          </Button>
        </>
      }
    >
      {outside.length ? (
        <PeoplePicker people={outside} value={picked} onChange={setPicked} error={error} legend={{ ar: "من تضيف إلى الخادم", en: "Who to add to the server" }} />
      ) : (
        <p className="text-sm text-muted">{tr("كل زملائك في هذا الخادم بالفعل.", "All your colleagues are in this server already.")}</p>
      )}
    </Dialog>
  );
}
