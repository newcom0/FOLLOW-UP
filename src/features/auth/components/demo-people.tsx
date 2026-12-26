import { useEffect, useState } from "react";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { roleName } from "@/shared/lib/site";
import { Avatar } from "@/shared/ui";

interface Demo {
  accounts: User[];
  password: string;
}

/**
 * The demo build's one-tap accounts. They are loaded from the demo data, and only in a demo build: the check is
 * written out in full so the real build drops it, and no demo email or password is in the real site's files.
 */
function useDemoAccounts() {
  const [demo, setDemo] = useState<Demo | null>(null);
  useEffect(() => {
    // Written as an `if` block on purpose: the bundler removes the whole block (and the demo file) from the real build.
    if (process.env.NEXT_PUBLIC_USE_MOCK === "true") {
      import("@/mock/seed").then((m) => setDemo({ accounts: m.demoAccounts(), password: m.DEMO_PASSWORD }));
    }
  }, []);
  return demo;
}

/** One person of each job as a circle, tied on one line like the map's: a press signs in as them. */
export function DemoPeople({ busy, onPick }: { busy: boolean; onPick: (email: string, password: string) => void }) {
  const { tr, lang } = useFmt();
  const demo = useDemoAccounts();
  if (process.env.NEXT_PUBLIC_USE_MOCK !== "true") return null;
  return (
    <section aria-labelledby="demo-title" className="door-demo">
      <h2 id="demo-title" data-dry="line">{tr("نسخة تجريبية: سجّل الدخول بأي وظيفة بضغطة واحدة", "Demo: sign in as any job with one tap")}</h2>
      {demo ? (
        <ul data-dry="line">
          {demo.accounts.map((d) => (
            <li key={d.email}>
              <button type="button" disabled={busy} onClick={() => onPick(d.email, demo.password)}>
                <Avatar user={d} size="xl" />
                <span className="door-name">{lang === "en" && d.name_en ? d.name_en : d.name}</span>
                <span className="door-job">{roleName(d, lang)}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        // Seven empty circles hold the place while the accounts load, so nothing jumps when they arrive.
        <ul aria-hidden="true">
          {[0, 1, 2, 3, 4, 5, 6].map((i) => (
            <li key={i}>
              <span className="door-empty" />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
