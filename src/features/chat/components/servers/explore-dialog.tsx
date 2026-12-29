import { Clock, Compass, ScrollText, Users } from "lucide-react";
import { useState } from "react";
import { useFmt } from "@/shared/lib/i18n";
import { useLoad } from "@/shared/lib/use-load";
import { Button, Dialog, ErrorBox, Skeleton, errorText, usePaged, useToast } from "@/shared/ui";
import { chatApi } from "../../api";
import { bannerBg } from "../../servers";
import type { DiscoverableServer } from "../../types";
import { ServerIcon } from "./server-icon";
import { useOpenChat } from "../open-chat";

/**
 * "Explore servers", like Discord's discovery inside the company: the servers open to everyone (join at once) and those
 * taking requests (read the rules, then ask). Invite-only servers never show here.
 */
export function ExploreDialog({ open, onClose, onJoined, className = "max-w-3xl" }: { open: boolean; onClose: () => void; onJoined: () => void; className?: string }) {
  const { tr } = useFmt();
  const toast = useToast();
  const openChat = useOpenChat();
  const load = useLoad(() => (open ? chatApi.discoverServers() : Promise.resolve([])), [open]);
  const [asking, setAsking] = useState<DiscoverableServer | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState<number | null>(null);
  // The server cards in pages of 12; inside a window, so the page isn't in the address. The hook lives here, not in the
  // list, so "Back" from a server's rules returns to the same page.
  const { items: shown, pager, top } = usePaged(load.data ?? [], { label: tr("صفحات الخوادم", "Server pages"), param: null, size: 12 });

  const join = async (s: DiscoverableServer) => {
    setBusy(s.id);
    try {
      const { joined } = await chatApi.joinServer(s.id);
      onJoined();
      if (joined) {
        toast(tr(`دخلت ${s.name}.`, `You joined ${s.name}.`));
        onClose();
        openChat(`/chat/s-${s.id}`);
      } else {
        toast(tr(`أُرسل طلبك إلى ${s.name}.`, `Your request was sent to ${s.name}.`));
        setAsking(null);
        load.reload();
      }
    } catch (e) {
      toast(errorText(e, tr));
    } finally {
      setBusy(null);
    }
  };

  const cancel = async (s: DiscoverableServer) => {
    setBusy(s.id);
    try {
      await chatApi.cancelJoinRequest(s.id);
      load.reload();
    } catch (e) {
      toast(errorText(e, tr));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={() => (asking ? setAsking(null) : onClose())}
      title={asking ? tr(`طلب الانضمام إلى ${asking.name}`, `Apply to join ${asking.name}`) : tr("استكشف الخوادم", "Explore servers")}
      className={className}
      footer={
        asking ? (
          <>
            <Button variant="secondary" onClick={() => setAsking(null)}>
              {tr("رجوع", "Back")}
            </Button>
            <Button onClick={() => void join(asking)} disabled={!agreed || busy === asking.id}>
              {tr("أرسل الطلب", "Submit")}
            </Button>
          </>
        ) : undefined
      }
    >
      {asking ? (
        <div className="flex flex-col gap-4">
          <p className="text-sm text-muted">{tr("اقرأ قواعد الخادم قبل أن تطلب الانضمام. يقبل طلبك أو يرفضه من يدير الخادم.", "Read the server's rules before asking to join. Its staff accept or deny your request.")}</p>
          {asking.rules.length > 0 ? (
            <ol className="flex flex-col gap-2 rounded-xl border border-line bg-card-2 p-4 text-sm">
              {asking.rules.map((r, i) => (
                <li key={i} className="flex gap-2">
                  <span className="w-4 shrink-0 font-semibold text-muted">{i + 1}.</span>
                  <span dir="auto">{r}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="rounded-xl border border-dashed border-line p-4 text-sm text-muted">{tr("ليس للخادم قواعد مكتوبة.", "The server has no written rules.")}</p>
          )}
          <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
            <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="size-4 accent-[var(--accent)]" />
            {tr("قرأت القواعد وأوافق عليها", "I have read and agree to the rules")}
          </label>
        </div>
      ) : (
        <>
          {load.state.status === "error" && <ErrorBox error={load.state.error} onRetry={load.reload} />}
          {!load.data && load.state.status !== "error" && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Skeleton className="h-48 rounded-xl" />
              <Skeleton className="h-48 rounded-xl" />
            </div>
          )}
          {load.data && load.data.length === 0 && (
            <div className="flex flex-col items-center gap-2 p-8 text-center text-sm text-muted">
              <Compass size={28} aria-hidden="true" className="text-faint" />
              {tr("لا خوادم مفتوحة لك الآن. الخوادم بالدعوة فقط لا تظهر هنا.", "No servers open to you now. Invite-only servers don't show here.")}
            </div>
          )}
          {load.data && load.data.length > 0 && (
            <ul ref={top} className="grid gap-3 sm:grid-cols-2">
              {shown.map((s) => (
                <li key={s.id} className="flex flex-col overflow-hidden rounded-xl border border-line bg-card-2">
                  <div className="h-16" style={{ background: bannerBg(s.banner) }} />
                  <div className="-mt-7 flex flex-1 flex-col gap-2 px-4 pb-4">
                    <div className="w-fit rounded-2xl border-4 border-card-2">
                      <ServerIcon server={s} className="size-12 rounded-xl" />
                    </div>
                    <p dir="auto" className="truncate font-semibold">
                      {s.name}
                    </p>
                    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                      <span className="flex items-center gap-1">
                        <Users size={13} aria-hidden="true" />
                        {tr(`${s.member_count} عضو`, `${s.member_count} members`)}
                      </span>
                      <span className="flex items-center gap-1">
                        {s.access === "open" ? <Compass size={13} aria-hidden="true" /> : <ScrollText size={13} aria-hidden="true" />}
                        {s.access === "open" ? tr("مفتوح للجميع", "Open to everyone") : tr("بطلب انضمام", "Apply to join")}
                      </span>
                    </p>
                    <div className="mt-auto pt-1">
                      {s.requested ? (
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-1.5 text-sm font-medium text-muted">
                            <Clock size={15} aria-hidden="true" />
                            {tr("طلبك ينتظر", "Request pending")}
                          </span>
                          <Button variant="ghost" onClick={() => void cancel(s)} disabled={busy === s.id}>
                            {tr("اسحب الطلب", "Withdraw")}
                          </Button>
                        </div>
                      ) : (
                        <Button
                          className="w-full"
                          disabled={busy === s.id}
                          onClick={() => {
                            if (s.access === "open") return void join(s);
                            setAgreed(false);
                            setAsking(s);
                          }}
                        >
                          {s.access === "open" ? tr(`ادخل ${s.name}`, `Join ${s.name}`) : tr("اطلب الانضمام", "Apply to join")}
                        </Button>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {load.data && <div className="mt-4 empty:hidden">{pager}</div>}
        </>
      )}
    </Dialog>
  );
}
