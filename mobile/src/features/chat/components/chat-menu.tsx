// The chat's menu, the website's own: there it opens in the browser's top layer, over everything. Here it is drawn by the
// page (or the window) it belongs to, after all of its own parts, or the messages under it would stand on it.
import type { ComponentProps } from "react";
import { createPortal } from "@/html";
import { ChatMenu as WebMenu } from "@web/features/chat/components/chat-menu";

export { spotAt, spotUnder, type MenuItem, type Spot } from "@web/features/chat/components/chat-menu";
export const ChatMenu = (p: ComponentProps<typeof WebMenu>) => createPortal(<WebMenu {...p} />, document.body);
