import { Check, X } from "lucide-react";
import { useId, useState } from "react";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { useLoad } from "@/shared/lib/use-load";
import { Avatar, ErrorBox, PersonName, Skeleton, errorText, usePaged, useToast } from "@/shared/ui";
import { chatApi } from "../../../api";
import type { Server } from "../../../types";
import { SectionHead } from "./parts";

/** Join requests: the people who asked, oldest first, each accepted (in at once) or denied. */
export function RequestsSection({ server, people, onChanged }: { server: Server; people: Map<number, User>; onChanged: () => void }) {
  const { tr, ago, lang } = useFmt();
  const toast = useToast();
  const id = useId();
  const load = useLoad(() => chatApi.joinRequests(server.id), [server.id, server.requests]);
  const [busy, setBusy] = useState<number | null>(null);
  const nameOf = (u: User) => (lang === "en" && u.name_en ? u.name_en : u.name);
  // In pages of 20 (only the requests of people we know, so a page is never short); inside the settings window, so
  // the page isn't in the address.
  const { items: shown, pager, top } = usePaged((load.data ?? []).filter((r) => people.has(r.user_id)), { label: tr("صفحات طلبات الانضمام", "Join request pages"), param: null, size: 20 });

  const decide = async (requestId: number, accept: boolean, name: string) => {
    setBusy(requestId);
    try {
      await chatApi.decideRequest(requestId, accept);
      toast(accept ? tr(`قُبل ${name} في الخادم.`, `${name} is in the server.`) : tr(`رُفض طلب ${name}.`, `${name}'s request is denied.`));
      load.reload();
      onChanged();
    } catch (e) {
      toast(errorText(e, tr));
    } finally {
      setBusy(null);
    }
  };

  return (
    <section aria-labelledby={`${id}-h`} className="flex flex-col gap-5">
      <SectionHead
        id={`${id}-h`}
        title={tr("طلبات الانضمام", "Join requests")}
        body={server.access === "apply" ? tr("الزملاء الذين طلبوا الدخول بعد قراءة القواعد.", "Colleagues who asked to join after reading the rules.") : tr("الخادم لا يأخذ طلبات الآن (غيّر ذلك من «الدخول»).", "The server takes no requests now (change it in Access).")}
      />
      {load.state.status === "error" && <ErrorBox error={load.state.error} onRetry={load.reload} />}
      {!load.data && load.state.status !== "error" && <Skeleton className="h-24 rounded-xl" />}
      {load.data && load.data.length === 0 && <p className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-muted">{tr("لا طلبات تنتظر.", "No requests waiting.")}</p>}
      {load.data && load.data.length > 0 && (
        <ul ref={top} className="flex flex-col divide-y divide-line rounded-xl border border-line">
          {shown.map((r) => {
            const u = people.get(r.user_id);
            if (!u) return null;
            return (
              <li key={r.id} className="relative flex flex-wrap items-center gap-3 px-4 py-3">
                <Avatar user={u} size="md" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-medium">
                    <PersonName person={u} />
                  </span>
                  <span className="text-xs text-muted">
                    {u.title ? `${u.title} · ` : ""}
                    {ago(r.at)}
                  </span>
                </span>
                <span className="flex gap-2">
                  <button type="button" disabled={busy === r.id} onClick={() => void decide(r.id, false, nameOf(u))} aria-label={tr(`ارفض طلب ${nameOf(u)}`, `Deny ${nameOf(u)}`)} className="flex size-9 items-center justify-center rounded-full bg-chip text-muted hover:bg-danger hover:text-white">
                    <X size={18} aria-hidden="true" />
                  </button>
                  {/* A deleted account can't come in (section 14): only "deny" is left, which clears the request. */}
                  {!u.deleted_at && <button type="button" disabled={busy === r.id} onClick={() => void decide(r.id, true, nameOf(u))} aria-label={tr(`اقبل ${nameOf(u)}`, `Accept ${nameOf(u)}`)} className="flex size-9 items-center justify-center rounded-full bg-success text-on-accent hover:bg-success/90">
                    <Check size={18} aria-hidden="true" />
                  </button>}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {pager}
    </section>
  );
}
