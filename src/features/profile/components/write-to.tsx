import { MessagesSquare } from "lucide-react";
import { useRouter } from "next/navigation";
import { Suspense, useState } from "react";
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
 * them shows"): their private chat, and a nudge. Nothing for oneself, for a stopped account, for someone this person may
 * not write to first, or while the CEO has the chat switched off.
 */
export function WriteTo({ person, onLeave, className }: { person: User; /** In a window: the chat opens another place. */ onLeave?: () => void; className?: string }) {
  const { tr } = useFmt();
  const toast = useToast();
  const router = useRouter();
  const me = useUser();
  const live = useSiteLive();
  const [busy, setBusy] = useState(false);
  if (person.id === me.id || !person.active || !canStartDirect(me, person) || !featureOn(live, "chat", me.role)) return null;

  const open = async () => {
    setBusy(true);
    try {
      const { chatApi } = await import("@/features/chat");
      const chat = await chatApi.startDirect(person.id);
      onLeave?.();
      router.push(`/chat/${chat.key}`);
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
      <Suspense>
        <NudgePerson person={person} />
      </Suspense>
    </div>
  );
}
