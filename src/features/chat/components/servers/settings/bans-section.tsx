import { useId } from "react";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { useLoad } from "@/shared/lib/use-load";
import { Avatar, Button, ErrorBox, LinkedText, Skeleton, errorText, usePaged, useToast } from "@/shared/ui";
import { chatApi } from "../../../api";
import type { Server } from "../../../types";
import { SectionHead } from "./parts";

/** Bans: who may not come back, why, and by whom; "Revoke ban" lets them be invited or ask again. */
export function BansSection({ server, people, onChanged }: { server: Server; people: Map<number, User>; onChanged: () => void }) {
  const { tr, ago, lang } = useFmt();
  const toast = useToast();
  const id = useId();
  const load = useLoad(() => chatApi.bans(server.id), [server.id, server.member_ids.length]);
  const nameOf = (u: User | undefined) => (u ? (lang === "en" && u.name_en ? u.name_en : u.name) : "—");
  // In pages of 20; inside the settings window, so the page isn't in the address.
  const { items: shown, pager, top } = usePaged(load.data ?? [], { label: tr("صفحات المحظورين", "Ban pages"), param: null, size: 20 });

  const lift = async (userId: number) => {
    try {
      await chatApi.unban(server.id, userId);
      toast(tr(`رُفع الحظر عن ${nameOf(people.get(userId))}.`, `${nameOf(people.get(userId))} is no longer banned.`));
      load.reload();
      onChanged();
    } catch (e) {
      toast(errorText(e, tr));
    }
  };

  return (
    <section aria-labelledby={`${id}-h`} className="flex flex-col gap-5">
      <SectionHead id={`${id}-h`} title={tr("المحظورون", "Bans")} body={tr("المحظور لا يعود إلى الخادم ولا يطلب الانضمام حتى يُرفع الحظر.", "A banned person can't come back or ask to join until the ban is lifted.")} />
      {load.state.status === "error" && <ErrorBox error={load.state.error} onRetry={load.reload} />}
      {!load.data && load.state.status !== "error" && <Skeleton className="h-24 rounded-xl" />}
      {load.data && load.data.length === 0 && <p className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-muted">{tr("لا أحد محظور.", "Nobody is banned.")}</p>}
      {load.data && load.data.length > 0 && (
        <ul ref={top} className="flex flex-col divide-y divide-line rounded-xl border border-line">
          {shown.map((b) => {
            const u = people.get(b.user_id);
            return (
              <li key={b.user_id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                {u && <Avatar user={u} size="md" />}
                <span className="flex min-w-0 flex-1 flex-col">
                  <span dir="auto" className="truncate font-medium">
                    {nameOf(u)}
                  </span>
                  <span className="text-xs text-muted">
                    {b.reason ? <span dir="auto"><LinkedText text={b.reason} /></span> : tr("بلا سبب مكتوب", "No reason written")}
                    {" · "}
                    {tr(`حظره ${nameOf(people.get(b.by))} ${ago(b.at)}`, `banned by ${nameOf(people.get(b.by))} ${ago(b.at)}`)}
                  </span>
                </span>
                <Button variant="secondary" onClick={() => void lift(b.user_id)}>
                  {tr("ارفع الحظر", "Revoke ban")}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      {pager}
    </section>
  );
}
