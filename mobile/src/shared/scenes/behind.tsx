// What stands still behind a page that scrolls (the website's `position: fixed`). In a list of the phone everything scrolls
// along and is as tall as the whole page, so the page has a place behind its list, as large as the window. The page writes
// its picture where the website does; <Behind> has it drawn there. The keyboard, a longer page and scrolling leave it as it is.
import { createContext, Fragment, use, useId, useLayoutEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { makeRoom } from "@/html/portal";

const PlaceBehind = createContext<ReturnType<typeof makeRoom> | null>(null);

/** Round the page's list: what is behind it, and the page over that. */
export function WithBehind({ children }: { children: ReactNode }) {
  const [room] = useState(makeRoom), behind = useSyncExternalStore(room.watch, room.all);
  return (
    <View style={styles.page}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {behind.map(([id, body]) => <Fragment key={id}>{body}</Fragment>)}
      </View>
      <PlaceBehind value={room}>{children}</PlaceBehind>
    </View>
  );
}

/** Drawn behind the page; where it is written when the page has no such place. */
export function Behind({ children }: { children: ReactNode }) {
  const room = use(PlaceBehind), id = useId();
  useLayoutEffect(() => room?.put(id, children), [room, id, children]);
  useLayoutEffect(() => () => room?.take(id), [room, id]);
  return room ? null : children;
}
const styles = StyleSheet.create({ page: { flex: 1 } });
