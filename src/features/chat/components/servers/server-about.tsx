"use client";

import { LogOut, UserPlus } from "lucide-react";
import { useState } from "react";
import type { User } from "@/shared/api/types";
import { arN, enN, W } from "@/shared/lib/count-words";
import { useFmt } from "@/shared/lib/i18n";
import { Button, CopyPictureButton, Dialog, errorText, useToast } from "@/shared/ui";
import { chatApi } from "../../api";
import { serverCan } from "../../rules";
import type { Server } from "../../types";
import { useOpenChat } from "../open-chat";
import { PersonCardProvider } from "../person-card";
import { InviteDialog } from "./invite-dialog";
import { MembersPanel } from "./members-panel";
import { ServerIcon } from "./server-icon";

const nothing = () => {};

/** A server in a window of its own: its picture, its rules, who is in it (a name opens their card), inviting people and leaving it. */
export function ServerAbout({ server, me, people }: { server: Server; me: User; people: Map<number, User> }) {
  const { tr } = useFmt();
  const toast = useToast();
  const openChat = useOpenChat();
  const [inviting, setInviting] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const leaves = server.owner_id !== me.id && server.member_ids.includes(me.id);

  const leave = async () => {
    setBusy(true);
    try {
      await chatApi.leaveServer(server.id);
      toast(tr(`غادرت ${server.name}.`, `You left ${server.name}.`));
      setLeaving(false);
      openChat("/chat");
    } catch (e) {
      toast(errorText(e, tr), "danger");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-3">
        <span className="group relative shrink-0">
          <ServerIcon server={server} className="size-14 rounded-full text-base" />
          {server.icon_url && (
            <CopyPictureButton url={server.icon_url} name={tr(`صورة ${server.name}`, `${server.name}'s picture`)} className="absolute -end-1 -bottom-1 size-7 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100" />
          )}
        </span>
        <p className="min-w-0 flex-1 text-sm text-muted">{tr(arN(server.member_ids.length, W.member), enN(server.member_ids.length, W.member))}</p>
        {serverCan(server, "invite_members") && (
          <Button variant="secondary" onClick={() => setInviting(true)}>
            <UserPlus size={16} aria-hidden="true" />
            {tr("ادعُ زملاءك", "Invite people")}
          </Button>
        )}
      </div>

      {server.rules.length > 0 && (
        <section aria-labelledby="server-rules">
          <h3 id="server-rules" className="mb-2 font-semibold">
            {tr("قواعد الخادم", "Server rules")}
          </h3>
          <ol className="flex flex-col gap-1.5 text-sm leading-relaxed">
            {server.rules.map((r, i) => (
              <li key={i} className="flex gap-2">
                <span className="num w-4 shrink-0 font-semibold text-muted">{i + 1}.</span>
                <span dir="auto">{r}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      <PersonCardProvider>
        <MembersPanel ids={server.member_ids} server={server} people={people} className="relative -mx-2" />
      </PersonCardProvider>

      {leaves && (
        <Button variant="secondary" onClick={() => setLeaving(true)} className="self-start text-danger">
          <LogOut size={16} aria-hidden="true" className="rtl:-scale-x-100" />
          {tr("غادر الخادم", "Leave server")}
        </Button>
      )}

      <InviteDialog open={inviting} onClose={() => setInviting(false)} server={server} people={[...people.values()]} onSaved={nothing} />
      <Dialog
        open={leaving}
        onClose={() => setLeaving(false)}
        title={tr("مغادرة الخادم؟", "Leave the server?")}
        footer={
          <>
            <Button variant="secondary" onClick={() => setLeaving(false)}>
              {tr("إلغاء", "Cancel")}
            </Button>
            <Button onClick={() => void leave()} disabled={busy} className="bg-danger text-white hover:bg-danger/90">
              {busy ? tr("جارٍ المغادرة…", "Leaving…") : tr("غادر", "Leave")}
            </Button>
          </>
        }
      >
        <p className="text-sm leading-relaxed">
          {server.access === "invite"
            ? tr("لن ترى قنواته ورسائله بعد الآن، ولا يعيدك إليه إلا من يديره.", "You will no longer see its channels and messages. Only the people who run it can add you back.")
            : tr("لن ترى قنواته ورسائله بعد الآن. يمكنك طلب العودة من «انضم إلى خادم».", "You will no longer see its channels and messages. You can come back from Join a server.")}
        </p>
      </Dialog>
    </div>
  );
}
