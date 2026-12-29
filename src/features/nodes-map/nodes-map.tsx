"use client";

import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { isBirthday } from "@/shared/lib/birthday";
import { useFmt } from "@/shared/lib/i18n";
import { lazyPart } from "@/shared/lib/lazy-part";
import { useLook } from "@/shared/lib/look";
import { usePageTitle } from "@/shared/lib/page-title";
import { useUser } from "@/shared/lib/session";
import { today } from "@/shared/lib/utils";
import { MapContext, NodeMap, type MapApi, type MapEngine, type MapLevel, type MapPanel } from "@/shared/ui";
import { firstName, greeting, type NodesMapProps } from "@/shared/shell";
import { withAbout } from "./about";
import { jobOf } from "./faces";
import type { News } from "./home-news";
import { hashPart, useHashPart } from "./hash";
import { MapStateContext, type MapState } from "./map-context";
import { HomeNews, isPart } from "./branches";
import { addressOf, HOME_HREF, hereOf, OVERVIEW, sectionOf, WHOLE } from "./place";
import { Branch, useMyPages, useOtherSection, useSections } from "./sections";
import { wholeOf, withWholes } from "./whole";

const WholeWindow = lazyPart(() => import("./whole-window").then((m) => m.WholeWindow));

const TIP = "p3.nodes-tip";
const tipSeen = () => {
  try {
    return localStorage.getItem(TIP) === "1";
  } catch {
    return true;
  }
};

/**
 * The one page of the Nodes design. The address says which nodes are open (place.ts); the open section's branch
 * (branches/) loads what its nodes hold and puts it on the map (map-context.tsx), and shows the windows to read and write
 * beside the open node. Pressing a node opens it at once; the browser's address follows. `page` is the site's page at
 * this address: only a node whose tool is a whole page shows it, so nothing else is loaded behind the map.
 */
export function NodesMap({ page, row, map, setMap }: NodesMapProps) {
  const f = useFmt();
  const { tr, lang } = f;
  const user = useUser();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const real = addressOf(pathname, params);
  useHashPart(real);

  const shown = map ? HOME_HREF : real;
  const pages = useMyPages();
  const keys = useMemo(() => pages.map((p) => p.key), [pages]);
  // One of the site's pages in the wide window (whole.tsx): behind it the map is as if it were not open, so what is
  // typed or chosen in the page, which it keeps in the address, moves nothing on the map.
  const found = useMemo(() => wholeOf(hereOf(shown), user, keys), [shown, user, keys]);
  const whole = found?.whole ?? null;
  const at = found?.here ?? shown;
  const here = useMemo(() => hereOf(at), [at]);

  const [tip, setTip] = useState(() => !tipSeen());
  // In the galaxy one travels from planet to planet.
  const space = useLook() === "galaxy";
  // Where a node of another section was opened from (a chat from its project, a note from "Today"): closing it goes back there.
  const came = useRef(new Map<string, string>());
  const closing = useRef(false);
  // The last change of the address went back (something was closed, or Back was pressed).
  const left = useRef(false);
  const go = useCallback(
    (href: string) => {
      const url = new URL(href, location.href);
      if (url.origin !== location.origin) return void window.open(href, "_blank", "noopener");
      hashPart(url);
      const from = addressOf(location.pathname, new URLSearchParams(location.search));
      const back = closing.current ? came.current.get(from) : undefined;
      left.current = closing.current;
      const to = back ?? addressOf(url.pathname, url.searchParams);
      setMap(false);
      if (to === from) return;
      const [was, next] = [sectionOf(hereOf(from)), sectionOf(hereOf(to))];
      if (back) came.current.delete(from);
      else if (!closing.current && was && next && was !== next) came.current.set(to, from);
      // The map draws its parts itself, so the address only has to change: at once, and Back knows every step. Only an
      // address that the map has no part for needs its page from the site.
      if (isPart(next)) window.history.pushState(null, "", to);
      else router.push(to);
    },
    [router, setMap],
  );
  // Something opened from a page in the wide window (a task from its board): closing it goes back to that page.
  const last = useRef(real);
  useEffect(() => {
    const onBack = () => void (left.current = true);
    window.addEventListener("popstate", onBack);
    return () => window.removeEventListener("popstate", onBack);
  }, []);
  useEffect(() => {
    const from = last.current;
    last.current = real;
    const back = left.current;
    left.current = false;
    if (back || from === real || hereOf(from).query.get(WHOLE) !== "1" || hereOf(real).query.get(WHOLE) === "1") return;
    came.current.set(real, from);
  }, [real]);
  /** Closing something: `close` says where to, unless it was opened from somewhere else. */
  const leave = useCallback(
    (close: () => void) => {
      const back = came.current.get(addressOf(location.pathname, new URLSearchParams(location.search)));
      closing.current = true;
      // Opened from a page in the wide window: straight back to it, also where closing only hides the window.
      if (back && hereOf(back).query.get(WHOLE) === "1") go(back);
      else close();
      closing.current = false;
    },
    [go],
  );
  // Right after signing in, or after changing to this design, the map opens on its home, whatever the address was.
  useEffect(() => {
    if (!map) return;
    if (real === HOME_HREF) setMap(false);
    else window.history.replaceState(null, "", HOME_HREF);
  }, [map, setMap, real]);
  // The way home in the top row is the frame's: its press is taken here, so it opens at once like any node.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
      if (!(e.target instanceof Element) || !e.target.closest("[data-nodes-home]")) return;
      e.preventDefault();
      go(HOME_HREF);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [go]);
  const press = useCallback(
    (href: string) => {
      go(href);
      if (!tip) return;
      setTip(false);
      try {
        localStorage.setItem(TIP, "1");
      } catch {}
    },
    [go, tip],
  );

  // What the branches put on the map, by the depth it starts at.
  const [parts, setParts] = useState<Map<string, { depth: number; levels: MapLevel[] }>>(new Map());
  const put = useCallback<MapState["put"]>((owner, depth, levels) => {
    setParts((old) => {
      if (!levels && !old.has(owner)) return old;
      const next = new Map(old);
      if (levels) next.set(owner, { depth, levels });
      else next.delete(owner);
      return next;
    });
  }, []);

  const [news, setNews] = useState<News>({});
  const sections = useSections(news);
  const section = sectionOf(here);
  const other = useOtherSection(section);
  const node = useMemo(() => {
    const at = sections.find((n) => n.key === section);
    // Its number is for the home: open, what is new in it is there to see.
    return at ? { ...at, badge: undefined, hint: undefined } : other;
  }, [sections, section, other]);
  const open = useMemo(() => {
    const hello = greeting(new Date().getHours());
    const me: MapLevel = {
      node: { key: "me", label: firstName(lang === "en" && user.name_en ? user.name_en : user.name), note: isBirthday(user, today()) ? tr("عيد ميلاد سعيد", "Happy birthday") : tr(hello.ar, hello.en), href: HOME_HREF, more: [{ label: tr("الوظيفة", "Job"), value: jobOf(user, lang) }] },
      nodes: sections,
      state: "ready",
    };
    const all = [me];
    if (!node) return all;
    const put = [...parts.values()].sort((a, b) => a.depth - b.depth);
    for (const part of put) if (part.depth <= all.length) all.splice(part.depth, all.length, ...part.levels);
    // The section's own part is on its way (or still another section's): its node, with the dots of waiting round it.
    if (all[1]?.node.key !== node.key) return [me, { node, nodes: [], state: "loading" as const }];
    return all;
  }, [sections, node, parts, tr, lang, user]);
  const levels = useMemo(() => withAbout(withWholes(open, whole, user, keys, f), f), [open, whole, user, keys, f]);
  const top = levels[levels.length - 1];
  const above = levels.length > 1 ? levels[levels.length - 2].node.href : undefined;

  // On a phone the open path takes a line of its own under the buttons (app/nodes.css).
  const deep = levels.length > 1;
  useLayoutEffect(() => void row.toggleAttribute("data-full", deep), [row, deep]);

  const [panel, setPanel] = useState<MapPanel | null>(null);
  const [form, setForm] = useState<Element | null>(null);
  const engine = useRef<MapEngine | null>(null);
  const keepEngine = useCallback((e: MapEngine | null) => void (engine.current = e), []);
  const pathsOf = useCallback((key?: string) => {
    const at = key === undefined ? '.nd-node[data-role="hub"] > .nd-circle' : `.nd-circle[data-node="${CSS.escape(key)}"]`;
    const all = [...document.querySelectorAll<HTMLElement>(at)];
    return all[all.length - 1] ?? null;
  }, []);
  const api = useMemo<MapApi>(
    () => ({
      setPanel,
      leave,
      node: pathsOf,
      room: () => engine.current?.room() ?? null,
      tie: (key, to) => {
        setForm(to);
        const path = pathsOf(key)?.closest<HTMLElement>("[data-path]")?.dataset.path;
        if (path) engine.current?.tie(path, to);
      },
    }),
    [pathsOf, leave],
  );
  const behind = useMemo<MapApi>(() => ({ ...api, setPanel: () => {}, behind: true }), [api]);

  // Escape closes the window, then goes back one node. In a line that something is written in it only leaves the line.
  const byKey = useRef(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (document.querySelector("dialog[open], [aria-modal='true'], [role='menu'], [role='listbox'], [popover]:not([role='status']):popover-open")) return;
      const at = (e.target instanceof HTMLInputElement && !["checkbox", "radio"].includes(e.target.type)) || e.target instanceof HTMLTextAreaElement ? e.target : null;
      const window = at?.closest<HTMLElement>("[data-map-window]");
      if (window && at?.value.trim()) return window.focus({ preventScroll: true });
      byKey.current = true;
      if (panel) return panel.close();
      if (above) leave(() => go(above));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [panel, above, go, leave]);
  // The keyboard's place goes with it: to the node that is open now.
  useEffect(() => {
    if (!byKey.current) return;
    byKey.current = false;
    if (document.activeElement === document.body) pathsOf()?.focus({ preventScroll: true });
  }, [levels, panel, pathsOf]);

  usePageTitle(node ? top.node.label : tr("الرئيسية", "Home"));
  const state = useMemo<MapState>(() => ({ here, go, page, put }), [here, go, page, put]);

  return (
    <MapStateContext value={state}>
      <MapContext value={api}>
        {createPortal(<Path levels={levels} onGo={go} onBack={(href) => leave(() => go(href))} />, row)}
        <main id="main" className="contents">
          {/* What is open, for screen readers; a page of the site in a window has a title of its own. */}
          {!panel?.ownTitle && <h1 className="sr-only">{node ? top.node.label : tr("الرئيسية", "Home")}</h1>}
          <NodeMap
            levels={levels}
            panel={panel?.size ?? null}
            low={panel?.low}
            form={!!form}
            label={node ? tr("الخريطة", "The map") : tr("القائمة الرئيسية", "Main menu")}
            onOpen={press}
            onAgain={() => (top.again ? top.again() : above && leave(() => go(above)))}
            onEngine={keepEngine}
          >
            {section && node && (
              <MapContext value={whole ? behind : api}>
                <Suspense>
                  <Branch key={section} section={section} node={node} />
                </Suspense>
              </MapContext>
            )}
            {whole && (
              <Suspense>
                <WholeWindow key={whole.key} whole={whole} back={at} />
              </Suspense>
            )}
            {!node && (
              <Suspense>
                <HomeNews onNews={setNews} overview={keys.includes(OVERVIEW)} />
              </Suspense>
            )}
          </NodeMap>
          {!node && tip && <p className="nd-tip">{space ? tr("مرّر العجلة أو اسحب لتسافر إلى الكوكب التالي، واضغط الكوكب لتدخله.", "Scroll or swipe to travel to the next planet. Press a planet to go into it.") : tr("اضغط أي دائرة لترى ما بداخلها، واسحب الفراغ لتحريك الخريطة.", "Press any circle to see what is inside it. Drag the empty space to move the map.")}</p>}
        </main>
      </MapContext>
    </MapStateContext>
  );
}

/** The open path as small nodes on one line, in the top row: a press goes back to any of them. */
function Path({ levels, onGo, onBack }: { levels: MapLevel[]; onGo: (href: string) => void; onBack: (href: string) => void }) {
  const { tr, weekday } = useFmt();
  const end = useRef<HTMLLIElement>(null);
  const today = useMemo(() => weekday(new Date()), [weekday]);
  useEffect(() => {
    const li = end.current;
    const all = li?.closest("ol");
    if (!li || !all) return;
    // The browser calls this once it has laid the page out: asking before that would make it do so twice.
    const placed = new ResizeObserver(() => {
      placed.disconnect();
      const a = li.getBoundingClientRect(), b = all.getBoundingClientRect();
      all.scrollBy({ left: document.documentElement.dir === "rtl" ? Math.min(0, a.left - b.left) : Math.max(0, a.right - b.right) });
    });
    placed.observe(li);
    return () => placed.disconnect();
  }, [levels]);
  if (levels.length < 2) return <p className="nd-today">{today}</p>;
  const press = (e: React.MouseEvent, href: string, to = onGo) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    to(href);
  };
  const back = levels[levels.length - 2].node;
  return (
    <nav aria-label={tr("أين أنت", "Where you are")} className="nd-path">
      {levels.length > 2 && back.href && (
        <Link href={back.href} prefetch={false} onClick={(e) => press(e, back.href!, onBack)} aria-label={tr("رجوع", "Back")} className="nd-path-back">
          <ChevronLeft size={20} aria-hidden="true" className="rtl:rotate-180" />
        </Link>
      )}
      <ol>
        {levels.slice(1).map(({ node }, i, all) => (
          <li key={node.key} ref={i === all.length - 1 ? end : undefined}>
            <Link href={node.href ?? "#"} prefetch={false} aria-current={i === all.length - 1 ? "page" : undefined} onClick={(e) => press(e, node.href ?? location.href)}>
              <span dir="auto">{node.label || "…"}</span>
            </Link>
          </li>
        ))}
      </ol>
    </nav>
  );
}
