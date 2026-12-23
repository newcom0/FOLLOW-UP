"use client";

import { useState } from "react";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { Dialog, Input } from "@/shared/ui";
import { chatMatches } from "../rules";
import type { ChatKind, Conversation } from "../types";
import { ConversationList } from "./conversation-list";
import { useOpenChat } from "./open-chat";

/** All the person's chats in a small window, to find one by its name, a member's name or its kind. */
export function FindChatDialog({ open, onClose, list, people, me }: { open: boolean; onClose: () => void; list: Conversation[]; people: Map<number, User>; me: number }) {
  const { tr } = useFmt();
  const openChat = useOpenChat();
  const [q, setQ] = useState("");
  const [only, setOnly] = useState<ChatKind | "all">("all");
  const KINDS: { kind: ChatKind | "all"; label: string }[] = [
    { kind: "all", label: tr("الكل", "All") },
    { kind: "direct", label: tr("الخاصة", "Private") },
    { kind: "group", label: tr("المجموعات", "Groups") },
    { kind: "team", label: tr("الفرق", "Teams") },
    { kind: "project", label: tr("المشاريع", "Projects") },
    { kind: "broadcast", label: tr("القنوات", "Channels") },
  ];
  // Only the kinds this person has chats of.
  const kinds = KINDS.filter((k) => k.kind === "all" || list.some((c) => c.kind === k.kind));
  const shown = list.filter((c) => (only === "all" || c.kind === only) && chatMatches(c, q, people, me));

  return (
    <Dialog open={open} onClose={onClose} title={tr("ابحث عن محادثة", "Find a chat")}>
      <div className="flex flex-col gap-3">
        <Input type="search" dir="auto" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("اكتب اسماً", "Type a name")} aria-label={tr("ابحث في المحادثات", "Search the chats")} />
        {kinds.length > 2 && (
          <div role="group" aria-label={tr("نوع المحادثة", "Kind of chat")} className="flex flex-wrap gap-1">
            {kinds.map((k) => (
              <button
                key={k.kind}
                type="button"
                aria-pressed={only === k.kind}
                onClick={() => setOnly(k.kind)}
                className={cn("min-h-9 rounded-full px-3 text-[13px] font-medium transition-colors", only === k.kind ? "bg-text text-card" : "text-muted hover:bg-chip hover:text-text")}
              >
                {k.label}
              </button>
            ))}
          </div>
        )}
        <div className="-mx-2 min-h-40">
          {shown.length > 0 ? (
            // Searched again: from its first page.
            <ConversationList
              key={`${only} ${q}`}
              list={shown}
              people={people}
              me={me}
              onOpen={(href) => {
                onClose();
                openChat(href);
              }}
            />
          ) : (
            <p className="p-6 text-center text-sm text-muted">{tr("لا محادثة تطابق البحث.", "No chat matches the search.")}</p>
          )}
        </div>
        <p role="status" className="sr-only">
          {tr(`النتائج: ${shown.length}`, `${shown.length} results`)}
        </p>
      </div>
    </Dialog>
  );
}
