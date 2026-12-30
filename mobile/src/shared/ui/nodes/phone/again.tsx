// A list pulled down asks the server again. Every open page does (@web/shared/lib/live.ts), and what is there stays until the
// new is there.
import { useEffect, useState } from "react";
import { RefreshControl } from "react-native";
import { serverChanged } from "@/shared/lib/live";
import { useTheme } from "@/shared/theme/theme";

/** At most so long: the same answer again, or none without a connection, is not waited for. */
const MOST = 2500;

/** `of`: what the page shows; new, the wait is over. */
export function useAgain(of: unknown) {
  const { c } = useTheme();
  const [waits, setWaits] = useState<{ of: unknown } | null>(null);
  const on = waits !== null && waits.of === of;
  useEffect(() => {
    if (!waits) return;
    const t = setTimeout(() => setWaits(null), MOST);
    return () => clearTimeout(t);
  }, [waits]);
  return (
    <RefreshControl
      refreshing={on}
      onRefresh={() => {
        setWaits({ of });
        serverChanged();
      }}
      colors={[c.text]}
      tintColor={c.text}
      progressBackgroundColor={c.card}
    />
  );
}
