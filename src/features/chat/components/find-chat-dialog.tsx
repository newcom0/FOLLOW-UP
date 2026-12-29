"use client";

import { useState } from "react";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { Dialog, Input } from "@/shared/ui";
import type { Conversation } from "../types";
import { ChatFolders, type Folder, inFolder } from "./chat-folders";
import { ConversationList } from "./conversation-list";
import { useOpenChat } from "./open-chat";
import { PeopleFound } from "./people-found";

/** All the person's chats in a small window, to find one by its name, a member's name or its kind. */
export function FindChatDialog({ open, onClose, list, people, me }: { open: boolean; onClose: () => void; list: Conversation[]; people: Map<number, User>; me: number }) {
  const { tr } = useFmt();
  const openChat = useOpenChat();
  const [q, setQ] = useState("");
  const [only, setOnly] = useState<Folder>("all");
  const shown = inFolder(list, only, q, people, me);

  return (
    <Dialog open={open} onClose={onClose} title={tr("ابحث عن محادثة", "Find a chat")}>
      <div className="flex flex-col gap-3">
        <Input type="search" dir="auto" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("اكتب اسماً", "Type a name")} aria-label={tr("ابحث في المحادثات", "Search the chats")} />
        <ChatFolders list={list} value={only} onChange={setOnly} />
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
          {(only === "all" || only === "direct") && <PeopleFound key={q} q={q} list={list} people={people} me={me} onOpened={onClose} />}
        </div>
        <p role="status" className="sr-only">
          {tr(`النتائج: ${shown.length}`, `${shown.length} results`)}
        </p>
      </div>
    </Dialog>
  );
}
