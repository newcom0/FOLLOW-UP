// The chat feature's front door: other parts of the app import only from here.
import { byDesign } from "@/shared/lib/design";
import { ChatPage as ChatPageBoard } from "./pages/chat-page";
export { chatApi, type ChatApi } from "./api";
export const ChatPage = /*#__PURE__*/ byDesign(ChatPageBoard, () => import("./planets/chat-page").then((m) => m.ChatPage));
export { chatTitle, isMuted } from "./rules";
export type * from "./types";
// For the Nodes map: the rules, windows and forms its chat branch opens beside the nodes.
export { canCreateBroadcast, canCreateGroupChat, canCreateServer, canOpenServerSettings, canUseBroadcasts, SERVER_LIMITS, serverCan, serverInitials, serverKey, serverOf, serverWithoutDeleted, withoutDeleted } from "./rules";
export { channelChat } from "./servers";
export { messageSummary } from "./voice";
export { OpenChatContext } from "./components/open-chat";
export { ConversationPane } from "./components/conversation-pane";
export { FindChatDialog } from "./components/find-chat-dialog";
export { NewDirectDialog } from "./components/new-direct-dialog";
export { GroupDialog } from "./components/group-dialog";
export { CreateBroadcastDialog } from "./components/broadcasts/broadcast-dialog";
export { BroadcastExploreDialog } from "./components/broadcasts/broadcast-explore";
export { CreateServerDialog } from "./components/servers/create-server-dialog";
export { ExploreDialog } from "./components/servers/explore-dialog";
export { ChannelDialog } from "./components/servers/channel-dialog";
export { NameDialog } from "./components/servers/name-dialog";
export { ServerAbout } from "./components/servers/server-about";
export { serverSettings, ServerSettingsPart, type ServerSection, type ServerSetting } from "./components/servers/server-settings";
