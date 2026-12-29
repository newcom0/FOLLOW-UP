import { Check, Hash } from "lucide-react";
import { useState } from "react";
import type { User } from "@/shared/api/types";
import { arN, enN, G } from "@/shared/lib/count-words";
import { useFmt } from "@/shared/lib/i18n";
import { useLoad } from "@/shared/lib/use-load";
import { cn, matches } from "@/shared/lib/utils";
import { Button, Dialog, ErrorBox, errorText, Input, LoadingBlock, Skeleton, usePaged, useToast } from "@/shared/ui";
import { chatApi } from "../api";
import { canForwardTo, chatMatches, chatTitle } from "../rules";
import { channelChat } from "../servers";
import type { ChatKey, Message } from "../types";
import { messageSummary } from "../voice";
import { ChatFace } from "./chat-face";

/** Pass messages on to other chats (docs/backend.md section 11h): choose one or several, and each gets its own copy. */
export function ForwardDialog({ list, people, me, onClose, onDone }: { list: Message[]; people: Map<number, User>; me: User; onClose: () => void; onDone: () => void }) {
  const { tr, lang, num } = useFmt();
  const toast = useToast();
  const load = useLoad(async () => {
    const [chats, servers] = await Promise.all([chatApi.conversations(), chatApi.servers()]);
    return [
      ...chats.filter((c) => canForwardTo(me, c, people)).map((chat) => ({ chat, title: chatTitle(chat, people, me.id, lang), under: "" })),
      ...servers.flatMap((s) => s.channels.map((c) => ({ chat: channelChat(s, c), title: c.name, under: s.name }))),
    ];
  }, [me.id, lang]);
  const [q, setQ] = useState("");
  const [to, setTo] = useState<ChatKey[]>([]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const shown = load.data?.filter((x) => matches(q, x.title, x.under) || (!x.under && chatMatches(x.chat, q, people, me.id))) ?? [];
  const { items, pager, top } = usePaged(shown, { label: tr("صفحات المحادثات", "Chat pages"), param: null, size: 8, resetOn: q });
  const one = list.length === 1;

  const send = async () => {
    setBusy(true);
    setProblem(undefined);
    try {
      for (const key of to) await chatApi.forward(list.map((m) => m.id), key);
      const title = load.data?.find((x) => x.chat.key === to[0])?.title ?? "";
      toast(
        to.length === 1
          ? one
            ? tr(`حُوّلت الرسالة إلى «${title}»`, `Message forwarded to "${title}"`)
            : tr(`حُوّلت الرسائل إلى «${title}»`, `Messages forwarded to "${title}"`)
          : tr(`حُوّلت إلى ${arN(to.length, G.chat)}`, `Forwarded to ${enN(to.length, G.chat)}`),
      );
      onDone();
    } catch (e) {
      setProblem(errorText(e, tr));
      setBusy(false);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={one ? tr("تحويل الرسالة إلى…", "Forward the message to…") : tr(`تحويل ${arN(list.length, G.message)} إلى…`, `Forward ${enN(list.length, G.message)} to…`)}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {tr("إلغاء", "Cancel")}
          </Button>
          <Button onClick={send} disabled={busy || !to.length}>
            {busy ? tr("جارٍ التحويل…", "Forwarding…") : to.length > 1 ? tr(`حوّل إلى ${num(to.length)}`, `Forward to ${to.length}`) : tr("حوّل", "Forward")}
          </Button>
        </>
      }
    >
      <div className="flex min-h-80 flex-col gap-3">
        {one && (
          <p dir="auto" className="truncate border-s-[3px] border-accent bg-chip px-3 py-1.5 text-[13px] text-muted">
            {messageSummary(list[0], tr)}
          </p>
        )}
        <Input type="search" dir="auto" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("ابحث عن شخص أو محادثة", "Find a person or a chat")} aria-label={tr("ابحث عن شخص أو محادثة", "Find a person or a chat")} />
        {problem && (
          <p role="alert" className="text-sm text-danger">
            {problem}
          </p>
        )}
        {load.state.status === "error" && <ErrorBox error={load.state.error} onRetry={load.reload} />}
        {load.state.status === "loading" && (
          <LoadingBlock className="flex flex-col gap-2">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-12 rounded-xl" />
            ))}
          </LoadingBlock>
        )}
        {load.data && !shown.length && <p className="p-6 text-center text-sm text-muted">{tr("لا محادثة تطابق البحث.", "No chat matches the search.")}</p>}
        <ul ref={top} aria-label={tr("المحادثات", "Chats")} className="-mx-2 flex flex-col">
          {items.map(({ chat, title, under }) => {
            const on = to.includes(chat.key);
            return (
              <li key={chat.key}>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  onClick={() => setTo((l) => (on ? l.filter((k) => k !== chat.key) : [...l, chat.key]))}
                  className="flex min-h-13 w-full items-center gap-3 rounded-xl px-2 py-1.5 text-start transition-colors hover:bg-chip"
                >
                  {under ? (
                    <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-chip text-muted">
                      <Hash size={18} />
                    </span>
                  ) : (
                    <ChatFace chat={chat} people={people} me={me.id} className="size-10" />
                  )}
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span dir="auto" className="truncate text-sm font-medium">
                      {title}
                    </span>
                    {under && (
                      <span dir="auto" className="truncate text-xs text-muted">
                        {under}
                      </span>
                    )}
                  </span>
                  <span aria-hidden="true" className={cn("grid size-5.5 shrink-0 place-items-center rounded-full border-2", on ? "border-accent bg-accent text-on-accent" : "border-line-strong text-transparent")}>
                    <Check size={13} strokeWidth={3} />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        {pager}
      </div>
    </Dialog>
  );
}
