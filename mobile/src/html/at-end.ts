// What the code sent to its end (a chat: its last message) stays at its end until a finger moves it: when more comes into it,
// when a picture in it gets its height, and when its room gets smaller under a keyboard. A browser tells of these in an order
// that the website's chat counts on; the phone tells of the old place first, and the chat thought that someone had moved it.
import { useState } from "react";
import type { NativeScrollEvent } from "react-native";

interface Box {
  scrollHeight: number;
  clientHeight: number;
  getScrollResponder?: () => { scrollToEnd(o: { animated: boolean }): void } | null | undefined;
}
/** So near to the end is at the end. */
const NEAR = 2;
/** So long after a change the list may still be on its way, and what is told may be of before; so long a slow way there takes. */
const SOON = 150, LATE = 850, EASED = 700;

class AtEnd {
  private on = false;
  /** Touched since the code sent it. */
  private hand = false;
  private all = 0;
  private room = 0;
  private until = 0;
  private eased = 0;
  private later?: ReturnType<typeof setTimeout>;
  /** (`onWatch`: from now on it has to be told of every move.) */
  constructor(
    private box: () => Box | null,
    private onWatch: () => void,
  ) {}
  sent = (y: number, smooth: boolean) => {
    const el = this.box();
    if (!el) return;
    this.on = y >= el.scrollHeight - el.clientHeight - NEAR;
    this.hand = false;
    this.eased = smooth ? performance.now() + EASED : 0;
    if (this.on) this.onWatch();
  };
  touched = () => {
    this.hand = true;
  };
  sized = (all: number | null, room: number | null) => {
    if (all !== null) this.all = all;
    if (room !== null) this.room = room;
    if (!this.on) return;
    this.until = performance.now() + SOON;
    this.go();
    // (Asked before the phone has laid out what came, it goes to the end there was.)
    clearTimeout(this.later);
    this.later = setTimeout(() => this.on && this.go(), SOON);
  };
  /** Is this for the page to hear? Not when it only grew: it is on its way to its end again. */
  moved = ({ contentSize: all, layoutMeasurement: room, contentOffset: at }: NativeScrollEvent) => {
    const now = performance.now(), below = all.height - room.height - at.y;
    // It tells of another size than the one we just heard of: of a moment ago.
    const grew = now < this.until + LATE && (Math.abs(all.height - this.all) > 1 || Math.abs(room.height - this.room) > 1);
    if (this.on && now > this.eased && (grew || (below >= NEAR && (!this.hand || now < this.until)))) {
      this.go();
      return false;
    }
    if (this.hand && !grew) this.on = below < NEAR;
    return true;
  };
  private go = () => {
    if (performance.now() > this.eased) this.box()?.getScrollResponder?.()?.scrollToEnd({ animated: false });
  };
}

export function useAtEnd(box: () => unknown) {
  const [watched, setWatched] = useState(false);
  const [end] = useState(() => new AtEnd(box as () => Box | null, () => setWatched(true)));
  return { end, watched };
}
