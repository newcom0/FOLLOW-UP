import { LogOut, Megaphone, Settings2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { Button, Dialog, IconButton, errorText, useToast } from "@/shared/ui";
import { chatApi } from "../../api";
import { canManageBroadcast, parseKey } from "../../rules";
import type { Conversation } from "../../types";
import { BroadcastSettings } from "./broadcast-dialog";

/**
 * In a broadcast channel, for a member who doesn't post: a calm bar where the writing box would be. It says who
 * writes here and that they can react, with a way to leave.
 */
export function BroadcastReadOnlyBar({ channel, onLeft }: { channel: Conversation; onLeft: () => void }) {
  const { tr } = useFmt();
  const [leaving, setLeaving] = useState(false);
  return (
    <div role="note" aria-label={tr("قناة للقراءة", "Read-only channel")} className="flex items-center gap-3 border-t border-line bg-card-2 px-4 py-3">
      <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-card text-muted ring-1 ring-line">
        <Megaphone size={16} />
      </span>
      <p className="min-w-0 flex-1 text-sm text-muted">
        {tr("ينشر في هذه القناة صاحبها ومشرفوها فقط. يمكنك التفاعل مع المنشورات.", "Only the owner and admins post in this channel. You can react to the posts.")}
      </p>
      <Button variant="ghost" size="sm" onClick={() => setLeaving(true)} className="hover:text-danger">
        <LogOut size={15} aria-hidden="true" className="rtl:-scale-x-100" />
        {tr("غادر", "Leave")}
      </Button>
      <LeaveBroadcastDialog open={leaving} onClose={() => setLeaving(false)} channel={channel} onLeft={onLeft} />
    </div>
  );
}

/** The buttons in a broadcast channel's header: settings for its owner (and the CEO), leave for its other members. */
export function BroadcastActions({ channel, me, people, onChanged }: { channel: Conversation; me: User; people: Map<number, User>; onChanged: () => void }) {
  const { tr } = useFmt();
  const [settings, setSettings] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const owner = channel.created_by === me.id;
  return (
    <>
      {canManageBroadcast(me, channel) && (
        <IconButton label={tr("إعدادات القناة", "Channel settings")} onClick={() => setSettings(true)} className="size-9 bg-transparent">
          <Settings2 size={17} aria-hidden="true" />
        </IconButton>
      )}
      {!owner && channel.member_ids.includes(me.id) && (
        <IconButton label={tr("مغادرة القناة", "Leave the channel")} onClick={() => setLeaving(true)} className="size-9 bg-transparent text-muted hover:text-danger">
          <LogOut size={17} aria-hidden="true" className="rtl:-scale-x-100" />
        </IconButton>
      )}
      <BroadcastSettings open={settings} onClose={() => setSettings(false)} channel={channel} people={people} onChanged={onChanged} />
      <LeaveBroadcastDialog open={leaving} onClose={() => setLeaving(false)} channel={channel} onLeft={onChanged} />
    </>
  );
}

/** "Leave the channel?": they stop seeing it, and can join again from "Broadcast channels". */
function LeaveBroadcastDialog({ open, onClose, channel, onLeft }: { open: boolean; onClose: () => void; channel: Conversation; onLeft: () => void }) {
  const { tr } = useFmt();
  const toast = useToast();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const leave = async () => {
    setBusy(true);
    setError(undefined);
    try {
      await chatApi.leaveBroadcast(parseKey(channel.key)?.id ?? 0);
      onClose();
      toast(tr(`غادرت ${channel.title}.`, `You left ${channel.title}.`));
      onLeft();
      router.push("/chat");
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
      title={tr("مغادرة القناة؟", "Leave the channel?")}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {tr("إلغاء", "Cancel")}
          </Button>
          <Button onClick={leave} disabled={busy} className="bg-danger text-white hover:bg-danger/90">
            {busy ? tr("جارٍ المغادرة…", "Leaving…") : tr("غادر القناة", "Leave the channel")}
          </Button>
        </>
      }
    >
      <p className="text-sm">
        {tr("لن تصلك منشوراتها بعد الآن. يمكنك الانضمام إليها مجدداً من «قنوات البث».", "You will stop getting its posts. You can join it again from Broadcast channels.")}
      </p>
      {error && (
        <p role="alert" className="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}
    </Dialog>
  );
}
