import { ChevronLeft, KeyRound } from "lucide-react";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { Avatar, usePaged } from "@/shared/ui";
import { stateOf } from "../rules";
import type { AiKey } from "../types";
import { KeyTimes } from "./key-times";
import { Scopes } from "./scopes";

/** The keys, newest first: the whole row opens one. With `people` each says whose it is. */
export function KeyList({ keys, people, onOpen }: { keys: AiKey[]; people?: Map<number, User>; onOpen: (key: AiKey) => void }) {
  const { tr, lang } = useFmt();
  const { items, pager, top } = usePaged(keys, { label: tr("صفحات المفاتيح", "Key pages"), param: "keys-page" });
  return (
    <div className="flex flex-col gap-3">
      <ul ref={top} className="scroll-mt-24 overflow-hidden rounded-2xl border border-line bg-card">
        {items.map((k) => {
          const owner = people?.get(k.user_id), ended = stateOf(k) === "ended";
          const name = owner && (lang === "en" && owner.name_en ? owner.name_en : owner.name);
          return (
            <li key={k.id} className="border-b border-line last:border-b-0">
              <button type="button" onClick={() => onOpen(k)} className="flex w-full items-center gap-3 px-4 py-3.5 text-start transition-colors hover:bg-chip/50 sm:gap-4 sm:px-5">
                {owner ? (
                  <Avatar user={owner} />
                ) : (
                  <span aria-hidden="true" className={cn("flex size-9 shrink-0 items-center justify-center rounded-full border", ended ? "border-line text-faint" : "border-accent/40 text-accent-ink")}>
                    <KeyRound size={16} />
                  </span>
                )}
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="flex flex-wrap items-baseline gap-x-2">
                    <bdi className={cn("font-semibold [overflow-wrap:anywhere]", ended && "text-muted")}>{k.name}</bdi>
                    <span dir="ltr" className="num text-xs text-faint">
                      fup_…{k.hint}
                    </span>
                    {name && <span className="text-[13px] text-muted">{name}</span>}
                  </span>
                  <Scopes scopes={k.scopes} />
                  <KeyTimes of={k} />
                </span>
                <ChevronLeft size={16} aria-hidden="true" className="shrink-0 text-faint ltr:rotate-180" />
              </button>
            </li>
          );
        })}
      </ul>
      {pager}
    </div>
  );
}
