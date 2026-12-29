// The website's nudge stands in the browser's top layer, over any window. A window of the phone covers all that the page
// draws under it: so the one on top draws the nudge, and when that one closes, whatever is on top then.
import { useEffect, type ComponentProps } from "react";
import { OnTop } from "@/shared/phone/layers";
import { shakePage } from "@/shared/phone/shake";
import { NudgePop as Pop } from "@web/features/chat/components/nudge-pop";

export type { Nudged } from "@web/features/chat/components/nudge-pop";

export function NudgePop(props: ComponentProps<typeof Pop>) {
  useEffect(shakePage, []);
  return (
    <OnTop>
      <Pop {...props} />
    </OnTop>
  );
}
