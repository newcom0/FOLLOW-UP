"use client";

import { useState } from "react";
import { useFmt } from "@/shared/lib/i18n";
import { cn, matches } from "@/shared/lib/utils";
import { Dialog, Input, type MapNode, usePaged } from "@/shared/ui";
import { useMap } from "./map-context";

/** Something to find: its node, and the other words it may be asked for by. */
export interface Findable {
  node: MapNode;
  words?: (string | undefined)[];
}

/** From how many things on a list the map offers to search them. */
export const FIND_FROM = 10;

/** Search a list that is too long to look through: a small window beside its "find" node; a row opens the thing on the map. */
export function FindDialog({ list, label, placeholder, onClose }: { list: Findable[]; label: string; placeholder: string; onClose: () => void }) {
  const { tr } = useFmt();
  const { go } = useMap();
  const [q, setQ] = useState("");
  const found = list.filter(({ node, words }) => matches(q, node.label, node.note, ...(words ?? [])));
  const { items, pager } = usePaged(found, { size: 8, param: null, label: tr("صفحات النتائج", "Pages of results"), resetOn: q });
  return (
    <Dialog open onClose={onClose} title={label}>
      <div className="flex flex-col gap-3">
        <Input type="search" aria-label={label} placeholder={placeholder} value={q} onChange={(e) => setQ(e.target.value)} />
        {found.length === 0 && <p className="py-4 text-center text-sm text-muted">{tr("لا شيء بهذه الكلمة. جرّب كلمة أخرى.", "Nothing with this word. Try another.")}</p>}
        <ul className="flex flex-col divide-y divide-line">
          {items.map(({ node }) => (
            <li key={node.key}>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  if (node.href) go(node.href);
                }}
                className="flex w-full items-baseline gap-3 rounded-lg px-2 py-2.5 text-start hover:bg-chip"
              >
                <span dir="auto" className={cn("min-w-0 flex-1 truncate text-sm font-medium", node.look === "done" && "text-muted")}>
                  {node.label}
                </span>
                {node.note && <span className="shrink-0 text-xs text-muted">{node.note}</span>}
              </button>
            </li>
          ))}
        </ul>
        {pager}
      </div>
    </Dialog>
  );
}
