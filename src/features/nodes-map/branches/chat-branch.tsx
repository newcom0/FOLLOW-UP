"use client";

import { Compass, FolderClosed, Info, Radio, Search, Settings } from "lucide-react";
import { useMemo } from "react";
import { authApi } from "@/features/auth";
import {
  BroadcastExploreDialog,
  canCreateBroadcast,
  canCreateGroupChat,
  canCreateServer,
  canOpenServerSettings,
  canUseBroadcasts,
  ChannelDialog,
  channelChat,
  chatApi,
  ConversationPane,
  CreateBroadcastDialog,
  CreateServerDialog,
  ExploreDialog,
  FindChatDialog,
  GroupDialog,
  NameDialog,
  NewDirectDialog,
  OpenChatContext,
  SERVER_LIMITS,
  ServerAbout,
  serverCan,
  serverKey,
  serverOf,
  serverSettings,
  ServerSettingsPart,
  serverWithoutDeleted,
  withoutDeleted,
  type ServerSection,
} from "@/features/chat";
import { arN, enN, W } from "@/shared/lib/count-words";
import { useFmt } from "@/shared/lib/i18n";
import { usePoll } from "@/shared/lib/poll";
import { useUser } from "@/shared/lib/session";
import { featureOn, roleAllows, useSiteLive } from "@/shared/lib/site";
import { useLoad } from "@/shared/lib/use-load";
import { MapWindow, NearNode, useToast, type MapLevel, type MapNode } from "@/shared/ui";
import { channelNode, channelNodes, chatHref, chatNode, chatPlace, serverNode, talkHref, talkNode, talkNodes, talkOf, TALKS, type Talk } from "../chat";
import { useAsked, useLevels, useMap, type BranchProps } from "../map-context";
import { Missing } from "../missing";

/** From this many chats on, one is easier found by its name. */
const MANY = 8;
const nothing = () => {};

/** The small windows of this part, each beside the node it was pressed on. */
type Asked = "direct" | "find" | "group" | "server" | "broadcast" | "join-server" | "join-broadcast" | "channel" | "category" | `cat${number}`;

/**
 * The chats on the map: a circle for each kind (people, projects, servers, channels), and inside it the chats themselves,
 * the ones with new messages first and with their number; a server holds its channels. An open chat is a window with the
 * whole conversation, at its own address (/chat/p-1), so its alerts keep quiet while it is read. A new one is made, or
 * joined, beside its "+" node, inside its own kind.
 */
export function ChatBranch({ node }: BranchProps) {
  const { here, go } = useMap();
  const f = useFmt();
  const { tr } = f;
  const me = useUser();
  const live = useSiteLive();
  const toast = useToast();
  const load = useLoad(() => Promise.all([chatApi.conversations(), authApi.users(), chatApi.servers()]));
  // Other people's messages show here too (the open chat asks more often by itself).
  usePoll(load.reload, 10_000);
  const { key, open } = chatPlace(here);

  const data = useMemo(() => {
    if (!load.data) return null;
    const [chats, users, servers] = load.data;
    // A deleted account is in no list any more; its name stays on its old messages.
    const gone = new Set(users.filter((u) => u.deleted_at).map((u) => u.id));
    return { chats: chats.map((c) => withoutDeleted(c, gone)), servers: servers.map((s) => serverWithoutDeleted(s, gone)), users, people: new Map(users.map((u) => [u.id, u])) };
  }, [load.data]);
  const server = data && key ? serverOf(data.servers, key) : undefined;
  const channel = server?.channels.find((c) => c.key === key);
  const chat = useMemo(() => (server ? channel && channelChat(server, channel) : data?.chats.find((c) => c.key === key)), [server, channel, data, key]);
  const missing = !!data && !!key && !server && !chat;

  const [what, setAsked] = useAsked<Asked>();
  const done = () => setAsked(null);

  const mayGroup = canCreateGroupChat(me) && featureOn(live, "group_chats", me.role) && roleAllows(live, me, "create_group_chat");
  const mayServer = canCreateServer(me);
  const mayBroadcast = canCreateBroadcast(me);
  const settings = useMemo(() => (server ? serverSettings(server, me, tr) : []), [server, me, tr]);
  const part = settings.find((s) => s.key === open);

  const levels = useMemo<MapLevel[]>(() => {
    const ask = (w: Asked) => () => setAsked(w);
    const joining = (n: number | undefined) => (n ? tr(`طلبات الانضمام: ${n}`, `${n} asking to join`) : undefined);
    const root: MapNode = { ...node, href: "/chat" };
    if (!data) return [{ node: root, nodes: [], state: load.state.status === "error" ? "error" : "loading", retry: load.reload }];

    const inside = Object.fromEntries(TALKS.map((t) => [t, talkNodes(t, data.chats, data.servers, data.people, me.id, f)])) as Record<Talk, MapNode[]>;
    // The system admin has no broadcast channels.
    const nodes = TALKS.filter((t) => t !== "channels" || canUseBroadcasts(me) || inside.channels.length).map((t) => talkNode(t, inside[t], f));
    if (data.chats.length >= MANY) nodes.push({ key: "find", label: tr("ابحث عن محادثة", "Find a chat"), weight: 0.25, face: <Search />, keep: true, press: ask("find") });
    const first: MapLevel = { node: root, nodes, state: "ready" };

    const talk = server ? "servers" : chat ? talkOf(chat.kind) : key ? undefined : TALKS.find((t) => t === open);
    if (!talk) return [first];
    // What makes or joins one stands with its own kind.
    const adds: Record<Talk, (MapNode | false)[]> = {
      people: [
        { key: "new-direct", label: tr("محادثة جديدة", "New chat"), weight: 0.3, look: "add", keep: true, press: ask("direct") },
        mayGroup && { key: "new-group", label: tr("مجموعة جديدة", "New group"), note: tr("محادثة لعدة أشخاص", "A chat for several"), weight: 0.3, look: "add", keep: true, press: ask("group") },
      ],
      teams: [],
      projects: [],
      servers: [
        mayServer && { key: "new-server", label: tr("خادم جديد", "New server"), note: tr("مكان بقنوات كثيرة", "Many channels"), weight: 0.3, look: "add", keep: true, press: ask("server") },
        { key: "join-server", label: tr("انضم إلى خادم", "Join a server"), weight: 0.3, face: <Compass />, keep: true, press: ask("join-server") },
      ],
      channels: [
        mayBroadcast && { key: "new-broadcast", label: tr("قناة بث جديدة", "New broadcast"), note: tr("تنشر وهم يقرؤون", "You post, they read"), weight: 0.3, look: "add", keep: true, press: ask("broadcast") },
        canUseBroadcasts(me) && { key: "join-broadcast", label: tr("انضم إلى قناة بث", "Join a broadcast"), weight: 0.3, face: <Radio />, keep: true, press: ask("join-broadcast") },
      ],
    };
    const empty: Record<Talk, string> = {
      people: tr("لا محادثات بعد. ابدأ محادثة مع زميل.", "No chats yet. Start one with a colleague."),
      teams: tr("لا محادثات فرق بعد. لكل فريق محادثة تجمع أعضاءه.", "No team chats yet. Every team has one with its people."),
      projects: tr("لا محادثات مشاريع بعد. لكل مشروع محادثة تجمع أعضاءه.", "No project chats yet. Every project has one with its people."),
      servers: tr("لست في أي خادم بعد.", "You are in no server yet."),
      channels: tr("لا تتابع أي قناة بعد.", "You follow no channel yet."),
    };
    const kind: MapLevel = { node: { ...talkNode(talk, inside[talk], f), badge: undefined }, nodes: [...inside[talk], ...adds[talk].filter((n) => !!n)], state: "ready", empty: empty[talk] };
    if (chat && !server) return [first, kind, { node: { ...chatNode(chat, data.people, me.id, f), badge: undefined }, nodes: [], state: "ready" }];
    if (!server) return [first, kind];

    const manage = serverCan(server, "manage_channels");
    const base = chatHref(serverKey(server.id));
    const about: MapNode = { key: "about", label: tr("عن الخادم", "About the server"), href: `${base}?open=about`, note: tr("الأعضاء والقواعد", "People and rules"), weight: 0.3, face: <Info />, keep: true };
    const tools: MapNode = { key: "settings", label: tr("إعدادات الخادم", "Server settings"), href: `${base}?open=settings`, weight: 0.3, face: <Settings />, keep: true, badge: serverCan(server, "invite_members") ? server.requests || undefined : undefined, hint: serverCan(server, "invite_members") ? joining(server.requests) : undefined };
    const groups: MapNode = { key: "categories", label: tr("فئات القنوات", "Channel categories"), href: `${base}?open=categories`, note: String(server.categories.length), weight: 0.4, face: <FolderClosed /> };
    const rooms = [...channelNodes(server, f), about];
    if (manage || canOpenServerSettings(server)) rooms.push(tools);
    if (manage) rooms.push({ key: "new-channel", label: tr("قناة جديدة", "New channel"), weight: 0.3, look: "add", keep: true, press: ask("channel") });
    const all: MapLevel[] = [first, kind, { node: { ...serverNode(server, f), badge: undefined }, nodes: rooms, state: "ready", empty: tr("لا قنوات بعد.", "No channels yet.") }];
    if (channel) return [...all, { node: { ...channelNode(channel, server, f), badge: undefined }, nodes: [], state: "ready" }];
    if (open === "about") return [...all, { node: about, nodes: [], state: "ready" }];

    const parts: MapNode[] = (canOpenServerSettings(server) ? settings : []).map((s) => ({ key: s.key, label: s.label, href: `${base}?open=${s.key}`, weight: s.danger ? 0.25 : 0.4, face: s.icon, badge: s.badge || undefined, hint: joining(s.badge) }));
    if (manage) parts.splice(1, 0, groups);
    const settle: MapLevel = { node: { ...tools, badge: undefined }, nodes: parts, state: "ready" };
    if (open === "settings") return [...all, settle];
    if (open === "categories" && manage) {
      const cats: MapNode[] = server.categories.map((c) => {
        const n = server.channels.filter((x) => x.category_id === c.id).length;
        return { key: `cat${c.id}`, label: c.name, note: tr(arN(n, W.channel), enN(n, W.channel)), weight: 0.4, face: <FolderClosed />, press: ask(`cat${c.id}`) };
      });
      cats.push({ key: "new-category", label: tr("فئة جديدة", "New category"), weight: 0.3, look: "add", keep: true, press: ask("category") });
      return [...all, settle, { node: groups, nodes: cats, state: "ready", empty: tr("لا فئات بعد.", "No categories yet.") }];
    }
    const picked = parts.find((p) => p.key === open);
    return picked ? [...all, settle, { node: picked, nodes: [], state: "ready" }] : all;
  }, [data, load.state.status, load.reload, node, f, tr, me, setAsked, key, open, chat, channel, server, settings, mayGroup, mayServer, mayBroadcast]);
  useLevels(1, levels);

  if (!data) return null;
  const { users, people } = data;
  const base = server && chatHref(serverKey(server.id));
  const category = server?.categories.find((c) => `cat${c.id}` === what);

  return (
    <OpenChatContext value={go}>
      {chat && (
        <MapWindow key={chat.key} title={levels[levels.length - 1].node.label} onClose={() => go(base ?? talkHref(talkOf(chat.kind)))} bare>
          <ConversationPane chat={chat} server={server} people={people} me={me} />
        </MapWindow>
      )}
      {missing && (
        <Missing key={key} id={key!} label={tr("المحادثة", "The chat")} check={() => Promise.all([chatApi.conversations(), chatApi.servers()])}>
          {tr("لم يُعثر على المحادثة. قد لا تكون عضواً فيها.", "Chat not found. You may not be one of its members.")}
        </Missing>
      )}

      {server && !channel && open === "about" && (
        <MapWindow title={server.name} onClose={() => go(base!)}>
          <ServerAbout server={server} me={me} people={people} />
        </MapWindow>
      )}
      {server && !channel && part && canOpenServerSettings(server) && (
        // Each part says its own name inside: the window says whose it is.
        <MapWindow key={part.key} title={server.name} onClose={() => go(`${base}?open=settings`)} size={part.key === "members" || part.key === "audit" ? "page" : "side"}>
          <ServerSettingsPart section={part.key as ServerSection} server={server} me={me} people={people} onChanged={nothing} onDone={nothing} />
        </MapWindow>
      )}

      <NearNode node="find">
        <FindChatDialog open={what === "find"} onClose={done} list={data.chats} people={people} me={me.id} />
      </NearNode>
      <NearNode node="new-direct">
        <NewDirectDialog open={what === "direct"} onClose={done} people={users} me={me.id} />
      </NearNode>
      <NearNode node="new-group">
        <GroupDialog open={what === "group"} onClose={done} people={users} me={me.id} />
      </NearNode>
      <NearNode node="new-server">
        <CreateServerDialog open={what === "server"} onClose={done} me={me} onCreated={nothing} />
      </NearNode>
      <NearNode node="new-broadcast">
        <CreateBroadcastDialog open={what === "broadcast"} onClose={done} />
      </NearNode>
      <NearNode node="join-server">
        <ExploreDialog open={what === "join-server"} onClose={done} onJoined={nothing} className="max-w-xl" />
      </NearNode>
      <NearNode node="join-broadcast">
        <BroadcastExploreDialog open={what === "join-broadcast"} onClose={done} people={people} onJoined={nothing} />
      </NearNode>
      {server && (
        <>
          <NearNode node="new-channel">
            <ChannelDialog open={what === "channel"} onClose={done} server={server} categoryId={server.categories[0]?.id ?? null} pickCategory people={people} onSaved={nothing} />
          </NearNode>
          <NearNode node={category ? `cat${category.id}` : "new-category"}>
            <NameDialog
              key={category?.id ?? "new"}
              open={what === "category" || !!category}
              onClose={done}
              title={category ? tr("إعدادات الفئة", "Category settings") : tr("فئة جديدة", "New category")}
              label={tr("اسم الفئة", "Category name")}
              initial={category?.name}
              saveLabel={category ? tr("احفظ", "Save") : tr("أنشئ الفئة", "Create category")}
              max={SERVER_LIMITS.category}
              onSave={async (name) => {
                if (category) await chatApi.renameCategory(category.id, name);
                else await chatApi.createCategory(server.id, name);
              }}
              onDelete={
                category &&
                (async () => {
                  await chatApi.deleteCategory(category.id);
                  toast(tr("حُذفت الفئة، وبقيت قنواتها.", "The category is deleted; its channels stay."));
                })
              }
            />
          </NearNode>
        </>
      )}
    </OpenChatContext>
  );
}
