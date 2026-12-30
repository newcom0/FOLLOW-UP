// The frame round every signed-in page. The quick search (Ctrl+K), the keyboard's shortcuts, the special membership button and the bell come from
// their features, the profile window (the account menu's "My profile" and picture) from the profile feature, and the
// CEO's site-wide switches (features, banner, read-only mode) are loaded by the advanced feature; app/ is the one place
// that may put features together. Pages are downloaded when they are drawn (pages.tsx), so each frame draws them inside
// <Suspense>, which Next.js also wants round what reads the address (useQueryParam, useSearchParams) for the plain-files
// build. Above the page, once, the invitations to turn alerts on and (on a phone) to install the app.
import { Suspense } from "react";
import { SiteRules } from "@/features/advanced";
import { RequireAuth } from "@/features/auth";
import { CelebrationsSwitch } from "@/features/celebrations";
import { NodesMap } from "@/features/nodes-map";
import { AlertsInvite, AlertsSwitch, NotificationBell } from "@/features/notifications";
import { TodayProjects } from "@/features/presence";
import { projectsApi } from "@/features/projects";
import { MembershipButton } from "@/features/ratings";
import { QuickSearch } from "@/features/search";
import { Shortcuts, ShortcutsButton, ShortcutsPanel } from "@/features/shortcuts";
import { registerProjectsLoader } from "@/shared/lib/managed-projects";
import { useOpenProfile, useProfilePresses } from "@/shared/lib/people";
import { Later } from "@/shared/lib/started";
import { InstallHint } from "@/shared/pwa";
import { AppFrame } from "@/shared/shell";
import { chatHere, mayHaveChat, searchLists } from "./lists";
import { Background, MemberWindow, ProfileDialog, StatusMenu } from "./parts";

// A department manager's projects, so a person's name opens their page anywhere on the site (shared/lib/managed-projects.ts).
registerProjectsLoader(() => projectsApi.projects());

/** Anyone's name opens their profile over the page, from the first moment; the window itself comes when it is needed. */
function Profiles() {
  useProfilePresses();
  return useOpenProfile() === null ? null : (
    <Suspense>
      <MemberWindow />
    </Suspense>
  );
}

export function Site({ children }: { children: React.ReactNode }) {
  return (
    <RequireAuth>
      <SiteRules />
      {/* Nothing to see on arrival: drawn a moment after the page (shared/lib/started.tsx). */}
      <Later>
        <Suspense>
          <Background />
        </Suspense>
      </Later>
      <Profiles />
      <Shortcuts chatHere={chatHere} mayHaveChat={mayHaveChat} />
      <AppFrame
        search={<QuickSearch lists={searchLists} />}
        panel={<ShortcutsPanel lists={searchLists} />}
        actions={
          <>
            <ShortcutsButton />
            <TodayProjects />
            <NotificationBell />
          </>
        }
        profile={(o) => (
          <Suspense>
            <ProfileDialog {...o} />
          </Suspense>
        )}
        status={(o) => (
          // Its room is kept while it comes, so nothing in the menu moves.
          <Suspense fallback={<div className="am-group"><div className="am-row" /><div className="am-row is-phone" /></div>}>
            <StatusMenu onLeave={o.close} />
          </Suspense>
        )}
        badge={<MembershipButton />}
        switches={
          <>
            <AlertsSwitch />
            <CelebrationsSwitch />
          </>
        }
        invites={
          <>
            <InstallHint />
            <AlertsInvite />
          </>
        }
        nodesMap={(o) => <NodesMap {...o} />}
      >
        {children}
      </AppFrame>
    </RequireAuth>
  );
}
