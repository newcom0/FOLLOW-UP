import { ChevronLeft, Hash, ImagePlus, ScrollText, UserPlus } from "lucide-react";
import Link from "next/link";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { canManageServer, serverCan } from "../../rules";
import type { Server } from "../../types";
import { ServerIcon } from "./server-icon";
import { CopyPictureButton } from "@/shared/ui";

/**
 * A server's own page (/chat/s-3), like Discord's welcome: its picture and name, then the first steps: invite people
 * and add a picture (for those allowed), and open its first channel. Its rules, when it has some, are listed under.
 */
export function ServerWelcome({ server, me, onInvite, onSettings }: { server: Server; me: User; onInvite: () => void; onSettings: () => void }) {
  const { tr } = useFmt();
  const manage = canManageServer(me, server);
  const invite = serverCan(server, "invite_members");
  const profile = serverCan(server, "manage_server");
  const first = server.channels[0];
  const step = "flex w-full items-center gap-3 rounded-xl border border-line bg-card-2 px-4 py-3 text-start text-sm font-medium transition-colors hover:bg-chip/60";
  return (
    <div className="m-auto flex w-full max-w-md flex-col items-center gap-5 overflow-y-auto p-6 text-center">
      <div className="group relative shrink-0">
        <ServerIcon server={server} className="size-20 shrink-0 rounded-3xl text-xl" />
        {server.icon_url && (
          <CopyPictureButton url={server.icon_url} name={tr(`صورة ${server.name}`, `${server.name}'s picture`)} className="absolute -end-2 -bottom-2 size-7 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100" />
        )}
      </div>
      <div>
        <h2 dir="auto" className="text-2xl font-bold">
          {tr(`أهلاً بك في ${server.name}`, `Welcome to ${server.name}`)}
        </h2>
        <p className="mt-1 text-sm text-muted">{manage ? tr("هذا خادمك. هذه خطوات تساعدك على البدء.", "This is your server. Here are some steps to help you get started.") : tr("اختر قناة من القائمة لتبدأ.", "Pick a channel from the list to start.")}</p>
      </div>
      <div className="flex w-full flex-col gap-2">
        {invite && (
          <button type="button" onClick={onInvite} className={step}>
            <UserPlus size={20} aria-hidden="true" className="text-accent" />
            <span className="flex-1">{tr("ادعُ زملاءك", "Invite your colleagues")}</span>
            <ChevronLeft size={16} aria-hidden="true" className="text-faint ltr:rotate-180" />
          </button>
        )}
        {profile && !server.icon_url && (
          <button type="button" onClick={onSettings} className={step}>
            <ImagePlus size={20} aria-hidden="true" className="text-accent" />
            <span className="flex-1">{tr("خصّص خادمك بصورة", "Personalize your server with an icon")}</span>
            <ChevronLeft size={16} aria-hidden="true" className="text-faint ltr:rotate-180" />
          </button>
        )}
        {first && (
          <Link href={`/chat/${first.key}`} className={step}>
            <Hash size={20} aria-hidden="true" className="text-accent" />
            <span className="flex-1">{tr(`اكتب أول رسالة في #${first.name}`, `Send your first message in #${first.name}`)}</span>
            <ChevronLeft size={16} aria-hidden="true" className="text-faint ltr:rotate-180" />
          </Link>
        )}
      </div>
      {server.rules.length > 0 && (
        <section aria-labelledby="server-rules" className="w-full rounded-xl border border-line p-4 text-start">
          <h3 id="server-rules" className="mb-2 flex items-center gap-2 text-sm font-semibold">
            <ScrollText size={16} aria-hidden="true" className="text-accent" />
            {tr("قواعد الخادم", "Server rules")}
          </h3>
          <ol className="flex flex-col gap-1.5 text-sm">
            {server.rules.map((r, i) => (
              <li key={i} className="flex gap-2">
                <span className="w-4 shrink-0 font-semibold text-muted">{i + 1}.</span>
                <span dir="auto">{r}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
