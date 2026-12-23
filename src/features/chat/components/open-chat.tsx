"use client";

import { useRouter } from "next/navigation";
import { createContext, useContext } from "react";

/** Where a new or found chat opens. The Nodes map gives its own way (at once, on the map); a page goes by the router. */
export const OpenChatContext = createContext<((href: string) => void) | null>(null);

export function useOpenChat() {
  const router = useRouter();
  const open = useContext(OpenChatContext);
  return open ?? ((href: string) => router.push(href));
}
