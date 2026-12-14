import { ChevronLeft, Hash, ImagePlus, UserPlus } from "lucide-react";
import Link from "next/link";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { canManageServer } from "../../rules";
import type { Server } from "../../types";
import { ServerIcon } from "./server-icon";

/**
 * A server's own page (/chat/s-3), like Discord's welcome: its picture and name, then the first steps: invite people
 * and add a picture (for its owner), and open its first channel.
 */
export function ServerWelcome({ server, me, onInvite, onSettings }: { server: Server; me: User; onInvite: () => void; onSettings: () => void }) {
  const { tr } = useFmt();
  const manage = canManageServer(me, server);
  const first = server.channels[0];
  const step = "flex w-full items-center gap-3 rounded-xl border border-line bg-card-2 px-4 py-3 text-start text-sm font-medium transition-colors hover:bg-chip/60";
  return (
    <div className="m-auto flex w-full max-w-md flex-col items-center gap-5 p-6 text-center">
      <ServerIcon server={server} className="size-20 rounded-3xl text-xl" />
      <div>
        <h2 dir="auto" className="text-2xl font-bold">
          {tr(`أهلاً بك في ${server.name}`, `Welcome to ${server.name}`)}
        </h2>
        <p className="mt-1 text-sm text-muted">{manage ? tr("هذا خادمك الجديد. هذه خطوات تساعدك على البدء.", "This is your brand new server. Here are some steps to help you get started.") : tr("اختر قناة من القائمة لتبدأ.", "Pick a channel from the list to start.")}</p>
      </div>
      <div className="flex w-full flex-col gap-2">
        {manage && (
          <>
            <button type="button" onClick={onInvite} className={step}>
              <UserPlus size={20} aria-hidden="true" className="text-accent" />
              <span className="flex-1">{tr("ادعُ زملاءك", "Invite your colleagues")}</span>
              <ChevronLeft size={16} aria-hidden="true" className="text-faint ltr:rotate-180" />
            </button>
            {!server.icon_url && (
              <button type="button" onClick={onSettings} className={step}>
                <ImagePlus size={20} aria-hidden="true" className="text-accent" />
                <span className="flex-1">{tr("خصّص خادمك بصورة", "Personalize your server with an icon")}</span>
                <ChevronLeft size={16} aria-hidden="true" className="text-faint ltr:rotate-180" />
              </button>
            )}
          </>
        )}
        {first && (
          <Link href={`/chat/${first.key}`} className={step}>
            <Hash size={20} aria-hidden="true" className="text-accent" />
            <span className="flex-1">{tr(`اكتب أول رسالة في #${first.name}`, `Send your first message in #${first.name}`)}</span>
            <ChevronLeft size={16} aria-hidden="true" className="text-faint ltr:rotate-180" />
          </Link>
        )}
      </div>
    </div>
  );
}
