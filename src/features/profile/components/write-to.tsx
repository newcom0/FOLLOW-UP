import { MessagesSquare } from "lucide-react";
import { useRouter } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import type { User } from "@/shared/api/types";
import { canStartDirect } from "@/shared/lib/access";
import { useFmt } from "@/shared/lib/i18n";
import { lazyPart } from "@/shared/lib/lazy-part";
import { useUser } from "@/shared/lib/session";
import { featureOn, useSiteLive } from "@/shared/lib/site";
import { cn } from "@/shared/lib/utils";
import { Button, errorText, useToast } from "@/shared/ui";

// The chat's own code, only when a person is open.
const NudgePerson = lazyPart(() => import("@/features/chat").then((m) => m.NudgePerson));

/**
 * Talking to someone, wherever they are open (the CEO, 29 December 2026: "when I open any person, the option to chat with
 * them shows"): their private chat, and a nudge. Someone this person may not write to first (the CEO): only the chat the
 * two already have ("there should be a button that takes me to our chat", 30 December 2026). Nothing for oneself, for a
 * stopped account, or while the CEO has the chat switched off.
 */
export function WriteTo({ person, onLeave, className }: { person: User; /** In a window: the chat opens another place. */ onLeave?: () => void; className?: string }) {
  const { tr } = useFmt();
  const toast = useToast();
  const router = useRouter();
  const me = useUser();
  const live = useSiteLive();
  const [busy, setBusy] = useState(false);
  const none = person.id === me.id || !person.active || !featureOn(live, "chat", me.role);
  const first = canStartDirect(me, person);
  const ours = useOurs(person.id, !none && !first);
  if (none || (!first && !ours)) return null;

  const open = async () => {
    setBusy(true);
    try {
      const key = ours ?? (await (await import("@/features/chat")).chatApi.startDirect(person.id)).key;
      onLeave?.();
      router.push(`/chat/${key}`);
    } catch (e) {
      toast(errorText(e, tr), "danger");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={cn("write-to", className)}>
      <Button onClick={() => void open()} disabled={busy}>
        <MessagesSquare size={16} aria-hidden="true" />
        {busy ? tr("تُفتح المحادثة…", "Opening the chat…") : tr("محادثة", "Chat")}
      </Button>
      {first && (
        <Suspense>
          <NudgePerson person={person} />
        </Suspense>
      )}
    </div>
  );
}

/** The chat this person already has with someone, asked for only when it is the only one they may write in. */
function useOurs(personId: number, ask: boolean) {
  const [found, setFound] = useState<{ id: number; key: string }>();
  useEffect(() => {
    if (!ask) return;
    let gone = false;
    import("@/features/chat")
      .then(async ({ chatApi, oursWith }) => {
        const chat = oursWith(await chatApi.conversations(), personId);
        if (chat && !gone) setFound({ id: personId, key: chat.key });
      })
      // No list, no button: as it was.
      .catch(() => {});
    return () => void (gone = true);
  }, [personId, ask]);
  return ask && found?.id === personId ? found.key : undefined;
}
