import { arN, enN, W } from "@/shared/lib/count-words";
import { ArrowRight, Megaphone, MessageSquarePlus, MessagesSquare, Pin, Radio, Search, Settings, Users, UsersRound, X } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { authApi } from "@/features/auth";
import { useFmt } from "@/shared/lib/i18n";
import { usePageTitle } from "@/shared/lib/page-title";
import { useUser } from "@/shared/lib/session";
import { featureOn, roleAllows, useSiteLive } from "@/shared/lib/site";
import { usePoll } from "@/shared/lib/poll";
import { useLoad } from "@/shared/lib/use-load";
import { cn } from "@/shared/lib/utils";
import { useRouteParam } from "@/shared/lib/route-param";
import { AvatarStack, Empty, ErrorBox, IconButton, LoadingBlock, Skeleton, SpecialBadge, useGalaxyMoons } from "@/shared/ui";
import { chatApi } from "../api";
import { BroadcastActions, BroadcastReadOnlyBar } from "../components/broadcasts/broadcast-bar";
import { CreateBroadcastDialog } from "../components/broadcasts/broadcast-dialog";
import { BroadcastExploreDialog } from "../components/broadcasts/broadcast-explore";
import { ChatInfo } from "../components/chat-info";
import { MuteButton } from "../components/mute-button";
import { ConversationList } from "../components/conversation-list";
import { ChatSkyTools } from "./chat-sky-tools";
import { chatMoons } from "./conversation-sky";
import { GroupActions } from "../components/group-actions";
import { GroupDialog } from "../components/group-dialog";
import { NewDirectDialog } from "../components/new-direct-dialog";
import { Thread } from "../components/thread";
import { ChannelDialog } from "../components/servers/channel-dialog";
import { ChannelIcon } from "../components/servers/channel-icon";
import { ServerEmojiProvider } from "../components/custom-emoji";
import { CreateServerDialog } from "../components/servers/create-server-dialog";
import { ExploreDialog } from "../components/servers/explore-dialog";
import { InviteDialog } from "../components/servers/invite-dialog";
import { MembersPanel } from "../components/servers/members-panel";
import { PersonCardProvider } from "../components/person-card";
import { rememberChannel, ServerRail } from "../components/servers/server-rail";
import { ServerSky } from "./server-sky";
import { ServerSettings } from "../components/servers/server-settings";
import { ServerSidebar } from "../components/servers/server-sidebar";
import { ServerWelcome } from "../components/servers/server-welcome";
import { canCreateBroadcast, canPostInBroadcast, canUseBroadcasts } from "../rules";
import { canCreateGroupChat, canCreateServer, canDeleteForEveryone, canOpenServerSettings, canPinMessages, chatMatches, chatTitle, serverCan, serverOf, serverWithoutDeleted, withoutDeleted } from "../rules";
import { channelChat } from "../servers";
import type { Channel, ChatKind, Conversation, Server } from "../types";

// A computer's screen (768 px and up): the chat as a sky. Read from the browser only (the first HTML is the phone's).
const WIDE = "(min-width: 768px)";
const onWidth = (done: () => void) => {
  const m = window.matchMedia(WIDE);
  m.addEventListener("change", done);
  return () => m.removeEventListener("change", done);
};
const useWide = () => useSyncExternalStore(onWidth, () => window.matchMedia(WIDE).matches, () => false);

/**
 * The internal chat, laid out like Discord (Yasser, 14 December 2026). On a computer, side by side: the servers (with
 * "Home" on top), the open server's channels or Home's chats (/chat), the open channel or chat (/chat/c-12, /chat/p-3),
 * and on a wide screen the channel's members. A server's own page (/chat/s-3) welcomes. On a phone: the servers with
 * the list, or the open chat with a way back.
 */
export function ChatPage() {
  const { tr, lang, num } = useFmt();
  const me = useUser();
  // The CEO may switch new group chats off (advanced settings).
  const live = useSiteLive();
  const key = useRouteParam("chat");
  const load = useLoad(() => Promise.all([chatApi.conversations(), authApi.users(), chatApi.servers()]));
  // The list keeps up with other people's messages while it is shown (the open chat asks more often, thread.tsx).
  usePoll(load.reload, 10_000);
  const [starting, setStarting] = useState(false);
  const [grouping, setGrouping] = useState(false);
  // The chat's details window: closed, or open on a tab (a person's picture opens it on what they shared).
  const [info, setInfo] = useState<{ tab?: "members" | "media"; from?: number } | null>(null);
  // The chat whose pinned messages are open (section 11g).
  const [pinsOf, setPinsOf] = useState<string>();
  // The list's search box and kind filter: with many chats, one is found by its name, a member's name, or its kind.
  const [search, setSearch] = useState("");
  const [only, setOnly] = useState<ChatKind | "all">("all");
  const KIND: Record<ChatKind, string> = {
    project: tr("محادثة المشروع", "Project chat"),
    team: tr("محادثة الفريق", "Team chat"),
    direct: tr("محادثة خاصة", "Private chat"),
    group: tr("مجموعة", "Group chat"),
    channel: tr("قناة", "Channel"),
    broadcast: tr("قناة بث", "Broadcast channel"),
  };
  // The servers' windows: a new server, inviting people, the settings, a new or changed channel.
  const [creating, setCreating] = useState(false);
  const [exploring, setExploring] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [settings, setSettings] = useState(false);
  const [channelEdit, setChannelEdit] = useState<{ categoryId?: number | null; channel?: Channel } | null>(null);
  const [membersShown, setMembersShown] = useState(true);
  const [madeServer, setMadeServer] = useState<Server>();
  // Broadcast channels (section 11f): a new one, and the list of the ones to join.
  const [newBroadcast, setNewBroadcast] = useState(false);
  const [findingBroadcasts, setFindingBroadcasts] = useState(false);
  const broadcasts = canUseBroadcasts(me);

  const users = load.data?.[1] ?? [];
  // A deleted account is in no member list any more (TSK-1240); its name stays on its old messages.
  const deleted = new Set(users.filter((u) => u.deleted_at).map((u) => u.id));
  const list = load.data?.[0].map((c) => withoutDeleted(c, deleted));
  const loadedServers = load.data?.[2].map((s) => serverWithoutDeleted(s, deleted));
  // A server made a moment ago shows at once, before the list has loaded again with it.
  const servers = loadedServers && madeServer && !loadedServers.some((x) => x.id === madeServer.id) ? [...loadedServers, madeServer] : loadedServers;
  // In a server: its own page ("s-3") or one of its channels ("c-12").
  const inServer = !!key && /^[sc]-/.test(key);
  const server = servers ? serverOf(servers, key) : undefined;
  const channel = server?.channels.find((c) => c.key === key);
  // On a phone the list shows when nothing is open, and on a server's own page (its channels).
  const listOnPhone = !key || key.startsWith("s-");
  const people = new Map(users.map((u) => [u.id, u]));
  // A group made a moment ago shows at once, before the list has loaded again with it.
  const [made, setMade] = useState<Conversation>();
  if (made && list?.some((c) => c.key === made.key)) setMade(undefined); // the list has it now
  // Left with its pinned messages open (Back): they don't open by themselves the next time.
  if (pinsOf && pinsOf !== key) setPinsOf(undefined);
  const open = inServer ? (server && channel ? channelChat(server, channel) : undefined) : (list?.find((c) => c.key === key) ?? (list && made?.key === key ? made : undefined));
  // Going back to a server opens the channel last read there.
  useEffect(() => {
    if (server && channel) rememberChannel(server.id, channel.key);
  }, [server, channel]);
  const title = open ? chatTitle(open, people, me.id, lang) : undefined;
  const other = open?.kind === "direct" ? people.get(open.member_ids.find((id) => id !== me.id) ?? me.id) : undefined;
  const FILTERS: { kind: ChatKind | "all"; label: string }[] = [
    { kind: "all", label: tr("الكل", "All") },
    { kind: "group", label: tr("المجموعات", "Groups") },
    { kind: "team", label: tr("الفرق", "Teams") },
    { kind: "project", label: tr("المشاريع", "Projects") },
    { kind: "direct", label: tr("الخاصة", "Private") },
    { kind: "broadcast", label: tr("القنوات", "Channels") },
  ];
  // Only the kinds this person has chats of.
  const filters = FILTERS.filter((f) => f.kind === "all" || list?.some((c) => c.kind === f.kind));
  const shownList = list?.filter((c) => (only === "all" || c.kind === only) && chatMatches(c, search, people, me.id));
  const searching = !!search.trim() || only !== "all";
  usePageTitle(channel ? `#${channel.name} · ${server!.name}` : server ? server.name : (title ?? tr("المحادثات", "Chats")));
  const manage = !!server && serverCan(server, "manage_channels");
  const wide = useWide();
  // On a computer the chats are small planets round the Chat planet (the galaxy design): the chat list's links.
  // The page keeps its tools' column on the start side and, with a chat open, its window on the end side.
  const popWide = channel && membersShown ? 48 * 16 : 30 * 16;
  // A chat made a moment ago is a new small planet at once (Yasser: "when I create a new chat a new planet should
  // appear"), before the list has loaded again with it.
  const moonList = made && shownList && !shownList.some((c) => c.key === made.key) ? [...shownList, made] : shownList;
  useGalaxyMoons(
    wide && moonList
      ? {
          label: tr("قائمة المحادثات", "Chat list"),
          moons: inServer ? [] : chatMoons(moonList, people, me.id, key, tr, lang),
          reserve: { start: 340, end: key ? popWide + 60 : 40, top: 250 },
        }
      : null,
  );

  // The list's tools: how many, new chats, the search and the kind filter.
  const tools = (
    <>
  <div className="flex items-center justify-between gap-2 border-b border-line px-3 py-2">
    <span className="flex-1 text-sm font-medium text-muted">{list ? tr(`${num(list.length)} محادثة`, `${num(list.length)} chats`) : " "}</span>
    {canCreateGroupChat(me) && featureOn(live, "group_chats", me.role) && roleAllows(live, me, "create_group_chat") && (
      <IconButton label={tr("مجموعة جديدة", "New group")} onClick={() => setGrouping(true)} className="bg-transparent">
        <UsersRound size={18} aria-hidden="true" />
      </IconButton>
    )}
    <IconButton label={tr("محادثة خاصة جديدة", "New private chat")} onClick={() => setStarting(true)} className="bg-transparent">
      <MessageSquarePlus size={18} aria-hidden="true" />
    </IconButton>
    {broadcasts && (
      <IconButton label={tr("قنوات البث", "Broadcast channels")} onClick={() => setFindingBroadcasts(true)} className="bg-transparent">
        <Radio size={18} aria-hidden="true" />
      </IconButton>
    )}
  </div>
  {list && list.length > 0 && (
    <div className="flex flex-col gap-2 border-b border-line px-3 py-2.5">
      <label className="relative block">
        <span className="sr-only">{tr("ابحث في المحادثات", "Search the chats")}</span>
        <Search size={15} aria-hidden="true" className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-faint" />
        <input
          type="search"
          dir="auto"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") setSearch("");
          }}
          placeholder={tr("ابحث في المحادثات", "Search the chats")}
          className="h-9 w-full rounded-lg border border-line bg-card-2 ps-9 pe-3 text-sm outline-none placeholder:text-faint focus:border-accent focus:bg-card focus:ring-2 focus:ring-accent-soft"
        />
      </label>
      {filters.length > 2 && (
        <div role="group" aria-label={tr("نوع المحادثة", "Kind of chat")} className="-mx-1 flex gap-1 overflow-x-auto px-1">
          {filters.map((f) => (
            <button
              key={f.kind}
              type="button"
              aria-pressed={only === f.kind}
              onClick={() => setOnly(f.kind)}
              className={cn(
                "shrink-0 rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                only === f.kind ? "bg-text text-card" : "text-muted hover:bg-chip hover:text-text",
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )}
    </>
  );
  // What the chat's part shows: a server's welcome, a hint, the open chat with its header, or that it was not found.
  const sectionBody = (
    <>
  {server && key?.startsWith("s-") && <ServerWelcome server={server} me={me} onInvite={() => setInviting(true)} onSettings={() => setSettings(true)} />}
  {!key && (
    <div className="m-auto p-6">
      <Empty
        title={tr("اختر محادثة", "Choose a chat")}
        body={tr("محادثات مشاريعك وفريقك ومجموعاتك والمحادثات الخاصة تظهر في القائمة.", "Your projects', your team's, your groups' and your private chats are in the list.")}
      />
    </div>
  )}
  {key && !key.startsWith("s-") && list && servers && !open && (
    <div className="m-auto p-6">
      <Empty
        title={tr("لم يُعثر على المحادثة", "Chat not found")}
        body={tr("قد لا تكون عضواً فيها.", "You may not be one of its members.")}
        action={
          <Link href="/chat" className="text-sm font-medium text-accent hover:underline">
            {tr("كل المحادثات", "All chats")}
          </Link>
        }
      />
    </div>
  )}
  {open && (
    <>
      <header className="flex min-h-12 items-center gap-2 border-b border-line px-3 py-2">
        <Link
          href={server ? `/chat/s-${server.id}` : "/chat"}
          aria-label={server ? tr(`رجوع إلى قنوات ${server.name}`, `Back to ${server.name}'s channels`) : tr("رجوع إلى المحادثات", "Back to the chats")}
          className="rounded-lg p-1.5 text-muted hover:bg-chip md:hidden"
        >
          <ArrowRight size={18} aria-hidden="true" className="ltr:-scale-x-100" />
        </Link>
        {/* The name and the faces are one button: the chat's details and its members (and from there its
            project, team or person). */}
        {channel ? (
          <button
            type="button"
            onClick={() => setInfo({})}
            aria-label={tr(`معلومات القناة #${channel.name}`, `About #${channel.name}`)}
            className="-my-1 flex min-w-0 flex-1 items-center gap-2 rounded-xl px-2 py-1 text-start transition-colors hover:bg-chip/60"
          >
            <ChannelIcon channel={channel} size={20} className="shrink-0 text-faint" />
            <span dir="auto" className="min-w-0 truncate font-semibold">
              {channel.name}
            </span>
            {channel.topic && (
              <>
                <span aria-hidden="true" className="h-5 w-px shrink-0 bg-line-strong max-sm:hidden" />
                <span dir="auto" className="min-w-0 shrink-[9999] truncate text-sm text-muted max-sm:hidden">
                  {channel.topic}
                </span>
              </>
            )}
          </button>
        ) : (
        <button
          type="button"
          onClick={() => setInfo({})}
          aria-label={tr(`معلومات المحادثة وأعضاؤها: ${title}`, `About this chat and its members: ${title}`)}
          className="@container -my-1 flex min-w-0 flex-1 items-center gap-3 rounded-xl px-2 py-1 text-start transition-colors hover:bg-chip/60"
        >
          {open.kind === "broadcast" && (
            // A broadcast channel's own round picture, like Telegram's channel header.
            <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-on-accent shadow-sm max-sm:hidden">
              <Megaphone size={19} className="rtl:-scale-x-100" />
            </span>
          )}
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="flex min-w-0 items-center gap-1.5 font-semibold">
              <span dir="auto" className="truncate">
                {title}
              </span>
              {other && <SpecialBadge person={other} />}
            </span>
            <span className="truncate text-xs text-muted">
              {/* A private chat: what the other person does. */}
              {open.kind === "direct" && other?.title ? (
                <span dir="auto">{other.title}</span>
              ) : (
                <>
                  {/* A broadcast channel on a phone: its number of subscribers, which says what it is too. */}
                  <span className={cn(open.kind === "broadcast" && "max-sm:hidden")}>
                    {KIND[open.kind]}
                    {" · "}
                  </span>
                  {/* A broadcast channel counts subscribers, like Telegram. */}
                  {open.kind === "broadcast"
                    ? tr(arN(open.member_ids.length, W.subscriber), enN(open.member_ids.length, W.subscriber))
                    : tr(`${arN(open.member_ids.length, W.member)}`, `${num(open.member_ids.length)} members`)}
                </>
              )}
            </span>
          </span>
          {/* Where this button itself is wide enough, whatever the window's width: the name comes first. */}
          <span className={cn("hidden", open.kind !== "broadcast" && "@sm:block")}>
            <AvatarStack users={open.member_ids.flatMap((id) => people.get(id) ?? [])} max={4} />
          </span>
        </button>
        )}
        {/* Only when the server can pin: it then sends the number, 0 included. */}
        {open.pins !== undefined && (
          <IconButton label={open.pins ? tr(`الرسائل المثبّتة: ${num(open.pins)}`, `Pinned messages: ${open.pins}`) : tr("الرسائل المثبّتة", "Pinned messages")} onClick={() => setPinsOf(open.key)} className="bg-transparent">
            <Pin size={18} aria-hidden="true" />
          </IconButton>
        )}
        <MuteButton chat={open} onChanged={load.reload} />
        {open.kind === "group" && <GroupActions group={open} people={users} me={me} />}
        {open.kind === "broadcast" && <BroadcastActions channel={open} me={me} people={people} onChanged={load.reload} />}
        {channel && manage && (
          <IconButton label={tr(`إعدادات #${channel.name}`, `#${channel.name} settings`)} onClick={() => setChannelEdit({ channel })} className="bg-transparent">
            <Settings size={18} aria-hidden="true" />
          </IconButton>
        )}
        {channel && (
          <IconButton
            label={membersShown ? tr("أخفِ قائمة الأعضاء", "Hide the member list") : tr("اعرض قائمة الأعضاء", "Show the member list")}
            aria-pressed={membersShown}
            onClick={() => setMembersShown(!membersShown)}
            className={cn("bg-transparent max-lg:hidden", membersShown && "text-text")}
          >
            <Users size={18} aria-hidden="true" />
          </IconButton>
        )}
      </header>
      {info && <ChatInfo key={`info-${open.key}`} start={info} onClose={() => setInfo(null)} chat={open} title={title ?? ""} kindLabel={KIND[open.kind]} people={people} me={me} />}
      {/* A name or picture in the messages or the member list opens the person's card (Discord). */}
      <PersonCardProvider onShowFrom={(id) => setInfo({ tab: "media", from: id })}>
        <div className="flex min-h-0 flex-1">
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <ServerEmojiProvider server={server}>
            <Thread
              key={open.key}
              chatKey={open.key}
              people={people}
              members={open.member_ids.flatMap((id) => people.get(id) ?? [])}
              me={me}
              canDeleteAll={server ? serverCan(server, "manage_messages") : canDeleteForEveryone(me, open)}
              onShowFrom={(id) => setInfo({ tab: "media", from: id })}
              placeholder={channel ? tr(`اكتب في #${channel.name}`, `Message #${channel.name}`) : open.kind === "broadcast" ? tr(`انشر في ${title}`, `Post in ${title}`) : undefined}
              posts={open.kind === "broadcast"}
              pins={
                open.pins === undefined
                  ? undefined
                  : {
                      can: server ? serverCan(server, "manage_messages") : canPinMessages(me, open),
                      open: pinsOf === open.key,
                      setOpen: (on) => setPinsOf(on ? open.key : undefined),
                      onChanged: load.reload,
                    }
              }
              readOnlyBar={open.kind === "broadcast" && !canPostInBroadcast(me, open) ? <BroadcastReadOnlyBar channel={open} onChanged={load.reload} /> : undefined}
            />
          </ServerEmojiProvider>
        </div>
        {server && channel && membersShown && <MembersPanel ids={open.member_ids} server={server} people={people} />}
        </div>
      </PersonCardProvider>
    </>
  )}
  {key && (!list || !servers) && !open && (
    <div className="m-auto text-faint">
      <MessagesSquare size={28} aria-hidden="true" />
    </div>
  )}
    </>
  );
  // The list itself (the phone's rows), or how it is loading, or that nothing matches.
  // relative: the screen-reader words in the list ("new messages"…) are placed absolutely; without a placed box here
  // they escaped the list's scroll clip and stretched the whole page by the list's length (TSK-1138).
  const listBody = (
  <div className="relative min-h-0 flex-1 overflow-y-auto">
    {!list && (
      <LoadingBlock className="flex flex-col gap-2 p-2">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-14 rounded-xl" />
        ))}
      </LoadingBlock>
    )}
    {list && list.length === 0 && <p className="p-6 text-center text-sm text-muted">{tr("لا محادثات بعد.", "No chats yet.")}</p>}
    {shownList && shownList.length > 0 && !wide && <ConversationList list={shownList} people={people} me={me.id} active={key} />}
    {list && list.length > 0 && shownList?.length === 0 && (
      <div className="flex flex-col items-center gap-2 p-6 text-center text-sm text-muted">
        <p>{tr("لا محادثة تطابق البحث.", "No chat matches the search.")}</p>
        <button
          type="button"
          onClick={() => {
            setSearch("");
            setOnly("all");
          }}
          className="font-medium text-accent-ink hover:underline"
        >
          {tr("اعرض كل المحادثات", "Show all chats")}
        </button>
      </div>
    )}
    <p role="status" className="sr-only">
      {searching && shownList ? tr(`النتائج: ${num(shownList.length)}`, `${shownList.length} results`) : ""}
    </p>
  </div>
  );

  return (
    <div className={cn("chat-page mx-auto flex h-[calc(100dvh-10.75rem)] md:h-[calc(100dvh-6.75rem)] min-h-[28rem] w-full max-w-[110rem] flex-col gap-3", wide && "is-sky")}>
      <h1 className="sr-only">{tr("المحادثات", "Chats")}</h1>

      {load.state.status === "error" && <ErrorBox error={load.state.error} onRetry={load.reload} />}

      {/* On a computer the chat is a sky (Yasser, 17 December 2026): the servers as bright stars along the top, the
          chats as named stars, the tools in a slim glass column, and the open chat in a small glass window floating
          over the stars, which close to let you pick another. */}
      {load.state.status !== "error" && wide && (
        <div className="chat-space relative flex min-h-0 flex-1 flex-col">
          <ServerSky servers={servers ?? []} active={server?.id} home={!inServer} onAdd={canCreateServer(me) ? () => setCreating(true) : undefined} onNewBroadcast={canCreateBroadcast(me) ? () => setNewBroadcast(true) : undefined} onExplore={() => setExploring(true)} />
          {inServer ? (
            <div className="chat-free relative flex min-h-0 flex-1">
              <div className="chat-glass flex max-h-full w-72 shrink-0 flex-col self-start overflow-hidden rounded-2xl">
                {server && (
                  <ServerSidebar
                    server={server}
                    me={me}
                    active={key}
                    onChanged={load.reload}
                    onInvite={() => setInviting(true)}
                    onSettings={() => setSettings(true)}
                    onNewChannel={(categoryId) => setChannelEdit({ categoryId })}
                    onEditChannel={(c) => setChannelEdit({ channel: c })}
                  />
                )}
                {!server && (
                  <div className="m-auto p-6 text-center text-sm text-muted">
                    {servers ? tr("لم يُعثر على الخادم.", "Server not found.") : <MessagesSquare size={24} aria-hidden="true" className="text-faint" />}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <section aria-label={tr("أدوات المحادثات", "Chat tools")} className="chat-free relative flex min-h-0 flex-1">
              <div className="chat-glass flex max-h-full w-76 shrink-0 flex-col self-start overflow-hidden rounded-2xl">
                <ChatSkyTools
                  list={list}
                  shown={shownList}
                  filters={filters}
                  only={only}
                  onOnly={setOnly}
                  search={search}
                  onSearch={setSearch}
                  onGroup={canCreateGroupChat(me) && featureOn(live, "group_chats", me.role) && roleAllows(live, me, "create_group_chat") ? () => setGrouping(true) : undefined}
                  onDirect={() => setStarting(true)}
                  onBroadcasts={broadcasts ? () => setFindingBroadcasts(true) : undefined}
                  people={people}
                  me={me.id}
                  active={key}
                  empty={listBody}
                />
              </div>
            </section>
          )}
          {!key && list && list.length > 0 && (
            <p aria-hidden="true" className="chat-hint pointer-events-none absolute bottom-3 start-1/2 text-sm text-muted">
              {tr("اضغط على كوكب محادثة لتبدأ الحديث", "Press a chat's planet to start talking")}
            </p>
          )}
          {key && (
            <section
              key={key}
              aria-label={channel ? `#${channel.name}` : (title ?? server?.name ?? tr("المحادثة", "Chat"))}
              className={cn("chat-pop absolute end-0 bottom-0 top-20 z-10 flex min-h-0 flex-col", channel && membersShown ? "w-[min(48rem,calc(100%-19rem))]" : "w-[min(30rem,calc(100%-19rem))]")}
            >
              <Link
                href={server && !key?.startsWith("s-") ? `/chat/s-${server.id}` : "/chat"}
                aria-label={tr("أغلق المحادثة", "Close the chat")}
                className="chat-pop-close"
              >
                <X size={16} aria-hidden="true" />
              </Link>
              {sectionBody}
            </section>
          )}
        </div>
      )}

      {load.state.status !== "error" && !wide && (
        <div className="flex min-h-0 flex-1 overflow-hidden rounded-2xl border border-line bg-card">
          {/* The servers' column and, beside it, Home's chats or the open server's channels: always on a computer; on
              a phone only when no chat or channel is open. min-w-0: on a phone its chip row scrolls instead of widening the page. */}
          <div className={cn("flex min-h-0 min-w-0 shrink-0 border-line bg-card-2 max-md:flex-1 md:w-[calc(4.5rem+17rem)] md:border-e", !listOnPhone && "max-md:hidden")}>
            <ServerRail servers={servers ?? []} active={server?.id} home={!inServer} onAdd={canCreateServer(me) ? () => setCreating(true) : undefined} onNewBroadcast={canCreateBroadcast(me) ? () => setNewBroadcast(true) : undefined} onExplore={() => setExploring(true)} />
            <div className="flex min-h-0 min-w-0 flex-1 flex-col rounded-ss-2xl border-s border-t border-line bg-card max-md:rounded-ss-none max-md:border-t-0">
          {inServer && server && (
            <ServerSidebar
              server={server}
              me={me}
              active={key}
              onChanged={load.reload}
              onInvite={() => setInviting(true)}
              onSettings={() => setSettings(true)}
              onNewChannel={(categoryId) => setChannelEdit({ categoryId })}
              onEditChannel={(c) => setChannelEdit({ channel: c })}
            />
          )}
          {inServer && !server && (
            <div className="m-auto p-6 text-center text-sm text-muted">
              {servers ? tr("لم يُعثر على الخادم.", "Server not found.") : <MessagesSquare size={24} aria-hidden="true" className="text-faint" />}
            </div>
          )}
          {!inServer && (
          <nav aria-label={tr("قائمة المحادثات", "Chat list")} className="flex min-h-0 flex-1 flex-col">
            {tools}
            {listBody}
          </nav>
          )}
            </div>
          </div>

          {/* The open chat or channel, or a server's welcome page. */}
          <section aria-label={channel ? `#${channel.name}` : (title ?? server?.name ?? tr("المحادثة", "Chat"))} className={cn("flex min-h-0 min-w-0 flex-1 flex-col", listOnPhone && "max-md:hidden")}>
            {sectionBody}
          </section>
        </div>
      )}

      <NewDirectDialog open={starting} onClose={() => setStarting(false)} people={users} me={me.id} />
      <GroupDialog open={grouping} onClose={() => setGrouping(false)} people={users} me={me.id} onCreated={setMade} />
      <CreateBroadcastDialog open={newBroadcast} onClose={() => setNewBroadcast(false)} onCreated={setMade} />
      <BroadcastExploreDialog open={findingBroadcasts} onClose={() => setFindingBroadcasts(false)} people={people} onJoined={(c) => (setMade(c), load.reload())} onNew={canCreateBroadcast(me) ? () => setNewBroadcast(true) : undefined} />
      <ExploreDialog open={exploring} onClose={() => setExploring(false)} onJoined={load.reload} />
      <CreateServerDialog open={creating} onClose={() => setCreating(false)} me={me} onCreated={(s) => (setMadeServer(s), load.reload())} />
      {server && (
        <>
          <InviteDialog open={inviting} onClose={() => setInviting(false)} server={server} people={users} onSaved={load.reload} />
          <ChannelDialog
            open={!!channelEdit}
            onClose={() => setChannelEdit(null)}
            server={server}
            categoryId={channelEdit?.categoryId}
            channel={channelEdit?.channel}
            people={people}
            onSaved={load.reload}
          />
          {canOpenServerSettings(server) && <ServerSettings key={server.id} server={server} me={me} people={people} open={settings} onClose={() => setSettings(false)} onChanged={load.reload} />}
        </>
      )}
    </div>
  );
}
