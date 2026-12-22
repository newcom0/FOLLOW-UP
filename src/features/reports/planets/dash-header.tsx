import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { Greeting, OrbitProgress } from "@/shared/ui";

export interface DashFact {
  label: string;
  value: string;
  href: string;
  alert?: boolean;
  /** A small line under it ("1 done · 0 paused"). */
  note?: string;
}

/**
 * The top of every dashboard, one look for every job (Yasser, 17 December 2026: "this whole dashboard, change it and
 * make it suit our site, for all users"): no banner or box, the page's words straight on the sky. On the start side the
 * kicker, the greeting with the clock, one line that says what this person's dashboard is about, a row of lit readouts
 * (each a link) and the way to the reports; on the end side the progress that matters to them as an orbit, its
 * planned point marked.
 */
export function DashHeader({
  user,
  kicker,
  line,
  ring,
  facts,
  action,
}: {
  user: Pick<User, "name" | "name_en">;
  kicker: string;
  line: string;
  ring: { value: number; planned?: number; label: string; caption: string };
  facts: DashFact[];
  action?: { label: string; href: string };
}) {
  const { pct } = useFmt();
  return (
    <section aria-labelledby="dashboard-title" className="dash-head grid items-center gap-8 md:grid-cols-[minmax(0,1fr)_auto]">
      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-col gap-2">
          <h1 id="dashboard-title" className="gx-kicker hero-in">
            {kicker}
          </h1>
          <Greeting user={user} tone="plain" size="md" />
          <p className="gx-title hero-in max-w-2xl">{line}</p>
        </div>
        <ul className="hero-in flex flex-wrap gap-x-8 gap-y-3">
          {facts.map((f) => (
            <li key={f.label}>
              <Link href={f.href} className={cn("dash-fact", f.alert && "is-bad")}>
                <span className="dash-fact-value num">{f.value}</span>
                <span className="dash-fact-label">{f.label}</span>
                {f.note && <span className="dash-fact-note">{f.note}</span>}
              </Link>
            </li>
          ))}
        </ul>
        {action && (
          <Link href={action.href} className="dash-action hero-in self-start">
            {action.label}
            <ChevronLeft size={15} aria-hidden="true" className="ltr:rotate-180" />
          </Link>
        )}
      </div>
      <div className="hero-in flex flex-col items-center gap-2 justify-self-center">
        <OrbitProgress value={ring.value} planned={ring.planned} label={ring.label} size={176}>
          <span className="flex flex-col items-center">
            <span className="num text-3xl font-light">{pct(ring.value)}</span>
            <span className="text-[11px] text-muted">{ring.caption}</span>
          </span>
        </OrbitProgress>
      </div>
    </section>
  );
}
