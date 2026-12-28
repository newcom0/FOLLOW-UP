import { Megaphone, Plus, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { useLoad } from "@/shared/lib/use-load";
import { Avatar, Button, Dialog, ErrorBox, LinkedText, Skeleton, errorText, usePaged, useToast } from "@/shared/ui";
import { chatApi } from "../../api";
import type { Conversation } from "../../types";

/**
 * "Broadcast channels": the ones this person isn't in yet, to join and read (the busiest first), and a way to make a
 * new one. Joining opens the channel.
 */
export function BroadcastExploreDialog({
  open,
  onClose,
  people,
  onJoined,
  onNew,
}: {
  open: boolean;
  onClose: () => void;
  people: Map<number, User>;
  onJoined: (c: Conversation) => void;
  /** Opens "New broadcast channel"; left out for someone who may not make one. */
  onNew?: () => void;
}) {
  const { tr, lang, num } = useFmt();
  const toast = useToast();
  const router = useRouter();
  const load = useLoad(() => (open ? chatApi.discoverBroadcasts() : Promise.resolve([])), [open]);
  const [busy, setBusy] = useState<number | null>(null);
  // The channels in pages of 20; inside a window, so the page isn't in the address.
  const { items: shown, pager, top } = usePaged(load.data ?? [], { label: tr("صفحات قنوات البث", "Broadcast channel pages"), param: null, size: 20 });

  const join = async (id: number, name: string) => {
    setBusy(id);
    try {
      const c = await chatApi.joinBroadcast(id);
      onJoined(c);
      toast(tr(`انضممت إلى ${name}.`, `You joined ${name}.`));
      onClose();
      router.push(`/chat/${c.key}`);
    } catch (e) {
      toast(errorText(e, tr));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={tr("قنوات البث", "Broadcast channels")}
      className="max-w-2xl"
      footer={
        onNew && (
          <Button
            variant="secondary"
            onClick={() => {
              onClose();
              onNew();
            }}
          >
            <Plus size={16} aria-hidden="true" />
            {tr("قناة بث جديدة", "New broadcast channel")}
          </Button>
        )
      }
    >
      <p className="mb-4 text-sm text-muted">
        {tr("في قناة البث ينشر صاحبها ومشرفوها، ويقرأ الأعضاء ويتفاعلون مع المنشورات.", "In a broadcast channel its owner and admins post; members read and react.")}
      </p>
      {load.state.status === "error" && <ErrorBox error={load.state.error} onRetry={load.reload} />}
      {!load.data && load.state.status !== "error" && (
        <div className="flex flex-col gap-2">
          <Skeleton className="h-16 rounded-xl" />
          <Skeleton className="h-16 rounded-xl" />
        </div>
      )}
      {load.data && load.data.length === 0 && (
        <div className="flex flex-col items-center gap-2 p-8 text-center text-sm text-muted">
          <Megaphone size={26} aria-hidden="true" className="text-faint" />
          {tr("لا قنوات جديدة لتنضم إليها الآن.", "No new channels to join right now.")}
        </div>
      )}
      {load.data && load.data.length > 0 && (
        <ul ref={top} aria-label={tr("قنوات يمكنك الانضمام إليها", "Channels you can join")} className="flex flex-col overflow-hidden rounded-xl border border-line">
          {shown.map((b) => {
            const owner = people.get(b.owner_id);
            const ownerName = owner ? (lang === "en" && owner.name_en ? owner.name_en : owner.name) : "-";
            return (
              // The whole row joins (click anywhere): the button's area covers it.
              <li key={b.id} className="relative border-b border-line transition-colors last:border-b-0 hover:bg-card-2">
                <div className="flex items-center gap-3 px-3 py-3">
                  <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-ink">
                    <Megaphone size={19} />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span dir="auto" className="truncate font-semibold">
                      {b.name}
                    </span>
                    {b.description && (
                      <span dir="auto" className="line-clamp-2 text-xs text-muted">
                        <LinkedText text={b.description} linkClassName="relative z-10" />
                      </span>
                    )}
                    <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-faint">
                      <span className="flex items-center gap-1">
                        <Users size={12} aria-hidden="true" />
                        {tr(`${num(b.member_count)} عضو`, `${num(b.member_count)} members`)}
                      </span>
                      <span className="flex items-center gap-1">
                        {owner && (
                          <span aria-hidden="true">
                            <Avatar user={owner} size="sm" className="size-4 text-[8px]" />
                          </span>
                        )}
                        <span dir="auto">{tr(`صاحبها ${ownerName}`, `by ${ownerName}`)}</span>
                      </span>
                    </span>
                  </span>
                  <Button
                    onClick={() => void join(b.id, b.name)}
                    disabled={busy !== null}
                    aria-label={tr(`انضم إلى ${b.name}`, `Join ${b.name}`)}
                    className="shrink-0 after:absolute after:inset-0"
                  >
                    {tr("انضم", "Join")}
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {load.data && <div className="mt-4 empty:hidden">{pager}</div>}
    </Dialog>
  );
}
