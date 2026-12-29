import { useState } from "react";
import { useFmt } from "@/shared/lib/i18n";
import { errorText, useToast } from "@/shared/ui";
import { chatApi } from "../api";
import { useOpenChat } from "./open-chat";

/** Opens the private chat with someone, a new one or the one the two already have. `busy`: whose is being opened. */
export function useStartDirect(onOpened?: () => void) {
  const { tr } = useFmt();
  const toast = useToast();
  const openChat = useOpenChat();
  const [busy, setBusy] = useState<number>();
  const start = async (personId: number) => {
    setBusy(personId);
    try {
      const chat = await chatApi.startDirect(personId);
      onOpened?.();
      openChat(`/chat/${chat.key}`);
    } catch (e) {
      toast(errorText(e, tr), "danger");
    } finally {
      setBusy(undefined);
    }
  };
  return { start, busy };
}
