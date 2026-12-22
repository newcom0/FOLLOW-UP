// The chat feature's front door: other parts of the app import only from here.
import { byDesign } from "@/shared/lib/design";
import { ChatPage as ChatPageBoard } from "./pages/chat-page";
export { chatApi, type ChatApi } from "./api";
export const ChatPage = /*#__PURE__*/ byDesign(ChatPageBoard, () => import("./planets/chat-page").then((m) => m.ChatPage));
export { chatTitle, isMuted } from "./rules";
export type * from "./types";
