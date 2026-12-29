// The website's usePoll: a page that is under another one asks for nothing, as a hidden tab, and asks at once when it is
// seen again.
import { useEffect, useRef } from "react";
import { useOnTop } from "@/shared/phone/address";
import { usePoll as useWebPoll } from "@web/shared/lib/poll";

export { SOCKET_POLL_MS } from "@web/shared/lib/poll";

export function usePoll(fn: () => void, ms: number, enabled = true) {
  const seen = useOnTop(), last = useRef(seen), ask = useRef(fn);
  useEffect(() => {
    ask.current = fn;
  });
  useWebPoll(fn, ms, enabled && seen);
  useEffect(() => {
    if (seen && !last.current && enabled) ask.current();
    last.current = seen;
  }, [seen, enabled]);
}
