import Link from "next/link";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { ButtonLink, Greeting, OrbitProgress, PageHead } from "@/shared/ui";
import { Rolling } from "@/shared/ui/animate";

export interface DashFact {
  label: string;
  value: string;
  href: string;
  alert?: boolean;
  /** A small line under it ("1 done · 0 paused"). */
  note?: string;
}

/**
 * The top of every dashboard, the same for every job: the page's name and one line about it, then one panel with the
 * greeting, the progress that matters to this person as an orbit (its planned point marked) and their numbers, each a
 * link to the list behind it (Yasser, 22 December 2026: "not confusing", so the numbers come before any big words).
 */
export function DashHeader({
  user,
  title,
  line,
  ring,
  facts,
  action,
}: {
  user: Pick<User, "name" | "name_en">;
  title: string;
  line: string;
  ring: { value: number; planned?: number; label: string; caption: string };
  facts: DashFact[];
  action?: { label: string; href: string };
}) {
  const { pct } = useFmt();
  return (
    <section aria-labelledby="dashboard-title" className="flex flex-col gap-5">
      <PageHead id="dashboard-title" title={title} note={line}>
        {action && (
          <ButtonLink href={action.href} variant="secondary" pill>
            {action.label}
          </ButtonLink>
        )}
      </PageHead>
      <div className="dash-panel">
        <div className="dash-hello">
          <OrbitProgress value={ring.value} planned={ring.planned} label={ring.label} size={104}>
            <span className="num text-xl font-semibold">{pct(ring.value)}</span>
          </OrbitProgress>
          <div className="flex min-w-0 flex-col gap-1">
            <Greeting user={user} tone="plain" size="md" />
            <span className="text-xs text-muted">{ring.caption}</span>
          </div>
        </div>
        <ul className="dash-facts">
          {facts.map((f) => (
            <li key={f.label}>
              <Link href={f.href} className={cn("dash-fact", f.alert && "is-bad")}>
                <span className="dash-fact-label">{f.label}</span>
                <span className="dash-fact-value num">
                  <Rolling>{f.value}</Rolling>
                </span>
                {f.note && <span className="dash-fact-note">{f.note}</span>}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
