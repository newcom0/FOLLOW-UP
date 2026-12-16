// Loads what the signed-in person must obey (the CEO's feature switches, the banner, read-only mode, custom roles) and
// hands it to the website's shared store that the bar and the pages read (shared/lib/site.ts), like the website's
// SiteRules. It loads again whenever data changes. If an admin changed the person's job since they signed in, the
// signed-in person is updated too. Draws nothing.
import { useEffect } from "react";
import { advancedApi } from "@/features/advanced";
import { setSiteLive } from "@/shared/lib/site";
import { setSession, useSession } from "~/shared/lib/session";
import { useLoad } from "~/shared/lib/use-load";

export function SiteRules() {
  const session = useSession();
  const id = session?.user.id;
  const { data } = useLoad(() => advancedApi.live(), [id]);
  useEffect(() => {
    if (!data) return;
    setSiteLive(data);
    const me = data.me;
    if (session && me && (me.role !== session.user.role || (me.custom_role ?? null) !== (session.user.custom_role ?? null))) {
      const { custom_role: _old, ...rest } = session.user;
      void _old;
      setSession({ ...session, user: { ...rest, role: me.role, ...(me.custom_role ? { custom_role: me.custom_role } : {}) } });
    }
  }, [data, session]);
  return null;
}
