// What a signed-in page has a moment after it is there. LiveAlerts rings and shows a system notification when something
// new arrives; LiveCelebrations shows, once, a team celebrated by the monitoring officer and the birthday moments.
// LiveSocket keeps the server's live updates open when the build has a WebSocket address (docs/backend.md section 25).
// LivePresence says that this tab is open and hears who else is online (section 30). KeptWithAccount brings the person's
// folders and priorities from their account (section 33).
import { useEffect } from "react";
import { LiveCelebrations } from "@/features/celebrations";
import { LiveAlerts } from "@/features/notifications";
import { LivePresence } from "@/features/presence";
import { ActiveMenu, FolderMenu, KeptWithAccount } from "@/features/projects";
import { TrackMenu } from "@/features/tasks";
import { LiveSocket } from "@/shared/lib/socket";
import { AfterDesignChoice, SiteMenu } from "@/shared/shell";
import { warmMoves } from "@/shared/ui/animate";
import { MemberWindow, ProfileDialog, StatusMenu } from "./parts";
import { WarmLinks } from "./warm";

export function Background() {
  // The account menu's windows and anyone's profile, so they open at once; and the small movements of the menu, tabs and
  // numbers.
  useEffect(() => {
    void StatusMenu.warm();
    void ProfileDialog.warm();
    void MemberWindow.warm();
    warmMoves();
  }, []);
  return (
    <>
      {/* The site's own right-click menu, and links without the browser's address box (shared/shell/site-menu.tsx). */}
      <SiteMenu />
      <FolderMenu />
      <ActiveMenu />
      <TrackMenu />
      <WarmLinks />
      <LiveSocket />
      <LivePresence />
      <KeptWithAccount />
      <LiveAlerts />
      {/* Never on top of the first sign-in's question. */}
      <AfterDesignChoice>
        <LiveCelebrations />
      </AfterDesignChoice>
    </>
  );
}
