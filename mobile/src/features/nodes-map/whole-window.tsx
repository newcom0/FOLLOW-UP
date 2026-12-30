// A page of the site in the wide window. On a phone's pages (shared/ui/nodes/phone) one chat is a page of its own, over the
// list it was opened from: the list and the chat in one window need the room of a computer.
import { useMemo, type ComponentProps } from "react";
import { MapStateContext, useMap } from "@web/features/nodes-map/map-context";
import { WholeWindow as WebWindow } from "@web/features/nodes-map/whole-window";
import { useWay } from "@/shared/ui/nodes/phone/way";

const ONE_CHAT = /^\/chat\/[^/?]+\?full=1$/;

export function WholeWindow(p: ComponentProps<typeof WebWindow>) {
  const map = useMap(), line = useWay() === "line";
  const one = useMemo(() => (line ? { ...map, go: (href: string) => map.go(ONE_CHAT.test(href) ? href.slice(0, href.indexOf("?")) : href) } : map), [line, map]);
  return (
    <MapStateContext value={one}>
      <WebWindow {...p} />
    </MapStateContext>
  );
}
