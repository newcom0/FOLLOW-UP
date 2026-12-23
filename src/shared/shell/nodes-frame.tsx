import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef } from "react";
import type { User } from "@/shared/api/types";
import { activeNavKey, inAccountMenu, navFor, type NavItem } from "@/shared/lib/access";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { hiddenNavKeys, useSiteLive } from "@/shared/lib/site";
import { cn } from "@/shared/lib/utils";
import { avatarClass, NodesMark, NodeSpace, PageIcon, useMoons, type GalaxyMoon, type SpaceNode } from "@/shared/ui";
import { setMoonsHomeless } from "@/shared/ui/galaxy/moons";
import { AccountMenu } from "./account-menu";
import type { FrameProps } from "./app-frame";
import { DesignButton } from "./design-switch";
import { SiteNotices } from "./site-notices";
import { firstName, greeting } from "./welcome-splash";

/** How big a page's node is beside the others: what people open many times a day is bigger. */
const WEIGHT: Record<string, number> = { dashboard: 1, "my-tasks": 1, projects: 1, chat: 0.9, announcements: 0.6, performance: 0.6, inbox: 0.6, monitoring: 0.5, reports: 0.5 };

/** What a page hangs round its planet (projects, tasks, teams, people), as nodes. */
function moonNode(m: GalaxyMoon, pct: (x: number) => string): SpaceNode {
  const done = m.ring?.value ?? m.card?.progress?.value;
  const stats = m.card?.stats;
  const first = stats?.[0]?.value;
  const person = m.look === "avatar" ? m.face : undefined;
  return {
    key: m.key,
    label: m.label,
    href: m.href,
    note: m.note,
    weight: m.weight ?? 0.5,
    badge: m.badge,
    active: m.active,
    hint: m.hint,
    ring: done,
    photo: !!person,
    alert: m.ring?.late || stats?.some((s) => s.tone === "bad") || m.card?.chips?.some((c) => c.tone === "bad" && m.weight === 1),
    // Its numbers, or what the number in it means ("seen by 2 of 6").
    more: stats?.map((s) => ({ label: s.label, value: s.value, bad: s.tone === "bad" })) ?? (m.card?.progress && [{ label: m.card.progress.label, value: "" }]),
    face: person ? (
      <span className={cn("nd-person", avatarClass(person.id))}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {person.src ? <img src={person.src} alt="" draggable={false} loading="lazy" decoding="async" /> : person.letter}
      </span>
    ) : done !== undefined ? (
      pct(done)
    ) : first && first.length < 4 ? (
      first
    ) : undefined,
  };
}

/**
 * The Nodes design (Yasser, 23 December 2026: "separate, like we have planets and dashboard… very dynamic circles in a
 * whitish space, all circles", then dribbble.com/shots/2234864: "make it like this, and rename it to Nodes"). Black on a
 * whitish page, and two places only: home, where every page is a node on an arm of the big circle, and the page a node
 * opens, with all the pages as a line of small nodes above it (along the bottom on a phone). What a page is about
 * (projects, tasks, teams, people) shoots out of a big circle of its own.
 */
export function NodesFrame({ children, search, actions, profile, switches, badge, map, setMap }: FrameProps) {
  const { tr, pct } = useFmt();
  const user = useUser();
  const live = useSiteLive();
  const path = usePathname();
  const hidden = hiddenNavKeys(live, user).join(",");
  const active = activeNavKey(path);
  const pages = useMemo(() => {
    const off = hidden.split(",");
    return navFor(user.role).filter((n) => !off.includes(n.key) && !inAccountMenu(n, user.role) && !n.insideProjects);
  }, [user.role, hidden]);

  // The rest of the site reads this too (tests, a project's orbit): "open" is home here.
  useEffect(() => {
    document.documentElement.dataset.galaxyMap = map ? "open" : "closed";
    if (map) window.scrollTo({ top: 0 });
  }, [map]);
  // Every page's things have a place here: they are nodes on the page itself, whoever opens it.
  useEffect(() => setMoonsHomeless(false), []);
  useEffect(() => {
    if (!map) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !document.querySelector("dialog[open], [aria-modal='true']") && setMap(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [map, setMap]);

  const moons = useMoons();
  const things = useMemo(() => moons?.moons.map((m) => moonNode(m, pct)) ?? [], [moons, pct]);
  const query = useSearchParams().toString();
  const part = path.split("/")[1] ?? "";

  return (
    <div className={cn("galaxy-panel nodes-panel relative flex min-h-dvh flex-col", map && "is-home")}>
      <header className="nd-top print:hidden">
        <button type="button" data-nodes-home onClick={() => setMap(!map)} aria-expanded={map} className="nd-home" title={map ? tr("العودة إلى الصفحة", "Back to the page") : tr("كل الصفحات", "All pages")}>
          <NodesMark size={46} />
          <span className="sr-only">{map ? tr("أغلق كل الصفحات", "Close all pages") : tr("كل الصفحات", "All pages")}</span>
        </button>
        {map ? <Today /> : <Strip items={pages} active={active} />}
        <div className="nd-controls">
          {search}
          <DesignButton />
          {actions}
          <AccountMenu user={user} profile={profile} switches={switches} badge={badge} />
        </div>
      </header>
      {map && <Home user={user} pages={pages} active={active} onLeave={() => setMap(false)} />}
      <div className={cn("contents", map && "hidden")}>
        <SiteNotices user={user} />
      </div>
      <main id="main" className={cn("flex min-h-0 flex-1 flex-col px-4 pt-3 pb-10 sm:px-7", map && "hidden")}>
        <div key={part} className="nd-page flex min-h-0 flex-1 flex-col">
          {children}
          {!map && moons && things.length > 0 && (
            <NodeSpace
              // Another step of the same page (its teams, then one team's people) is a new space.
              key={`${path}?${moons.fill ? query : ""}`}
              nodes={things}
              label={moons.label}
              quiet={moons.quiet}
              className={moons.fill ? "is-page" : "is-band"}
              hub={
                <>
                  {active && <PageIcon k={active} />}
                  <span aria-hidden="true" className="nd-hub-name">
                    {moons.label}
                  </span>
                </>
              }
            />
          )}
        </div>
      </main>
    </div>
  );
}

/** Home: every page a node, and in the big circle a hello. */
function Home({ user, pages, active, onLeave }: { user: User; pages: NavItem[]; active: string | undefined; onLeave: () => void }) {
  const { tr, lang } = useFmt();
  const hello = greeting(new Date().getHours());
  const nodes = useMemo<SpaceNode[]>(
    () => pages.map((p) => ({ key: p.key, label: tr(p.ar, p.en), href: p.href, weight: WEIGHT[p.key] ?? 0.2, face: <PageIcon k={p.key} />, active: p.key === active })),
    [pages, active, tr],
  );
  return (
    <>
      <NodeSpace
        home
        nodes={nodes}
        label={tr("القائمة الرئيسية", "Main menu")}
        onLeave={onLeave}
        hub={
          <>
            <span className="nd-hub-hello">{tr(hello.ar, hello.en)}</span>
            <span dir="auto" className="nd-hub-name">
              {firstName(lang === "en" && user.name_en ? user.name_en : user.name)}
            </span>
          </>
        }
      />
      <button type="button" onClick={onLeave} className="nd-back">
        <ArrowLeft size={18} aria-hidden="true" className="ltr:rotate-180" />
        {tr("العودة إلى الصفحة", "Back to the page")}
      </button>
    </>
  );
}

function Today() {
  const { lang } = useFmt();
  const today = useMemo(() => new Intl.DateTimeFormat(lang === "ar" ? "ar-IQ-u-nu-latn" : "en-GB", { weekday: "long", day: "numeric", month: "long" }).format(new Date()), [lang]);
  return <p className="nd-today">{today}</p>;
}

/** All the pages as small nodes on one line, with their names: above the page on a computer, along the bottom on a phone. */
function Strip({ items, active }: { items: NavItem[]; active: string | undefined }) {
  const { tr } = useFmt();
  const here = useRef<HTMLAnchorElement>(null);
  // The page you are on is always in sight, however many there are.
  useEffect(() => {
    const a = here.current;
    const row = a?.closest("ul");
    if (!a || !row) return;
    const at = a.getBoundingClientRect(), all = row.getBoundingClientRect();
    row.scrollBy({ left: at.left + at.width / 2 - (all.left + all.width / 2) });
  }, [active]);
  return (
    <nav aria-label={tr("القائمة الرئيسية", "Main menu")} className="nd-strip">
      <ul>
        {items.map((p) => (
          <li key={p.key}>
            <Link ref={p.key === active ? here : undefined} href={p.href} aria-current={p.key === active ? "page" : undefined} className="nd-tab">
              <span className="nd-dot">
                <PageIcon k={p.key} />
              </span>
              <span className="nd-tab-name">{tr(p.ar, p.en)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
