import { Bell, BellOff, LogOut, Settings2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { Button, Dialog, IconButton, errorText, useToast } from "@/shared/ui";
import { chatApi } from "../../api";
import { canManageBroadcast, isMuted, parseKey } from "../../rules";
import type { Conversation } from "../../types";
import { BroadcastSettings } from "./broadcast-dialog";

/**
 * In a broadcast channel, for a member who doesn't post: like a Telegram channel, one wide button where the writing
 * box would be, to mute the channel or turn its sound back on (Yasser, 15 December 2026: "make it like Telegram
 * channels"). Leaving is in the header. A hidden line tells screen readers who posts here.
 */
export function BroadcastReadOnlyBar({ channel, onChanged }: { channel: Conversation; onChanged: () => void }) {
  const { tr } = useFmt();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const muted = isMuted(channel);
  const toggle = async () => {
    setBusy(true);
    setError(undefined);
    try {
      await chatApi.mute(channel.key, muted ? null : "always");
      onChanged();
    } catch (e) {
      setError(errorText(e, tr));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div role="note" aria-label={tr("قناة للقراءة", "Read-only channel")} className="border-t border-line bg-card">
      <p className="sr-only">{tr("ينشر في هذه القناة صاحبها ومشرفوها فقط. يمكنك التفاعل مع المنشورات.", "Only the owner and admins post in this channel. You can react to the posts.")}</p>
      <button
        type="button"
        onClick={toggle}
        disabled={busy}
        aria-pressed={muted}
        className="flex h-14 w-full items-center justify-center gap-2 text-sm font-semibold tracking-wide text-accent-ink uppercase transition-colors hover:bg-accent-soft/60 disabled:opacity-60"
      >
        {muted ? <Bell size={17} aria-hidden="true" /> : <BellOff size={17} aria-hidden="true" />}
        {muted ? tr("إلغاء الكتم", "Unmute") : tr("كتم", "Mute")}
      </button>
      {error && (
        <p role="alert" className="px-4 pb-2 text-center text-xs text-danger">
          {error}
        </p>
      )}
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
