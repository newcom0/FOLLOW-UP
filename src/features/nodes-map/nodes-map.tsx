"use client";

import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useFmt } from "@/shared/lib/i18n";
import { usePageTitle } from "@/shared/lib/page-title";
import { useUser } from "@/shared/lib/session";
import { MapContext, NodeMap, type MapApi, type MapEngine, type MapLevel, type MapPanel } from "@/shared/ui";
import { firstName, greeting, type NodesMapProps } from "@/shared/shell";
import { MapStateContext, type MapState } from "./map-context";
import { addressOf, HOME_HREF, hereOf, sectionOf } from "./place";
import { Branch, useSections } from "./sections";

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
  const { tr, lang } = useFmt();
  const user = useUser();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const real = addressOf(pathname, params);

  // A press shows its node at once; until the browser is there the map goes by the address that was asked for.
  const [asked, setAsked] = useState<{ to: string; from: string } | null>(null);
  const waiting = asked && asked.from === real && asked.to !== real ? asked.to : null;
  const shown = map ? HOME_HREF : (waiting ?? real);
  const here = useMemo(() => hereOf(shown), [shown]);

  const [tip, setTip] = useState(() => !tipSeen());
  const go = useCallback(
    (href: string) => {
      const to = new URL(href, location.href);
      if (to.origin !== location.origin) return void window.open(href, "_blank", "noopener");
      const address = to.pathname + to.search;
      setMap(false);
      if (address === location.pathname + location.search) return setAsked(null);
      setAsked({ to: address, from: location.pathname + location.search });
      // Another part of the same page's address needs nothing from the server.
      if (to.pathname === location.pathname) window.history.pushState(null, "", address);
      else router.push(address);
    },
    [router, setMap],
  );
  // Right after signing in, or after changing to this design, the map opens on its home, whatever the address was.
  useEffect(() => {
    if (!map) return;
    if (pathname === "/") window.history.replaceState(null, "", HOME_HREF);
    else router.replace(HOME_HREF);
    if (real === HOME_HREF) setMap(false);
  }, [map, setMap, pathname, router, real]);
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

  const sections = useSections();
  const section = sectionOf(here);
  const node = useMemo(() => (section ? (sections.find((n) => n.key === section) ?? { key: section, label: "", weight: 0.4 }) : null), [sections, section]);
  const levels = useMemo(() => {
    const hello = greeting(new Date().getHours());
    const me: MapLevel = {
      node: { key: "me", label: firstName(lang === "en" && user.name_en ? user.name_en : user.name), note: tr(hello.ar, hello.en), href: HOME_HREF },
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
  const last = levels[levels.length - 1];
  const above = levels.length > 1 ? levels[levels.length - 2].node.href : undefined;

  const [panel, setPanel] = useState<MapPanel | null>(null);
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
      node: pathsOf,
      tie: (key, to) => {
        const path = pathsOf(key)?.closest<HTMLElement>("[data-path]")?.dataset.path;
        if (path) engine.current?.tie(path, to);
      },
    }),
    [pathsOf],
  );

  // Escape closes the window, then goes back one node.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (document.querySelector("dialog[open], [aria-modal='true'], [role='menu'], [role='listbox'], [popover]:popover-open")) return;
      if (panel) return panel.close();
      if (above) go(above);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [panel, above, go]);

  usePageTitle(node ? last.node.label : tr("الرئيسية", "Home"));
  const state = useMemo<MapState>(() => ({ here, go, page: waiting ? null : page, put }), [here, go, waiting, page, put]);

  return (
    <MapStateContext value={state}>
      <MapContext value={api}>
        {row && createPortal(<Path levels={levels} onGo={go} />, row)}
        <main id="main" className="contents">
          {/* What is open, for screen readers; a whole page in a window has a title of its own. */}
          {panel?.size !== "page" && <h1 className="sr-only">{node ? last.node.label : tr("الرئيسية", "Home")}</h1>}
          <NodeMap
            levels={levels}
            panel={panel?.size ?? null}
            label={node ? tr("الخريطة", "The map") : tr("القائمة الرئيسية", "Main menu")}
            onOpen={press}
            onAgain={() => (last.again ? last.again() : above && go(above))}
            onEngine={keepEngine}
          >
            {section && node && (
              <Suspense>
                <Branch key={section} section={section} node={node} />
              </Suspense>
            )}
            {!node && tip && <p className="nd-tip">{tr("اضغط أي دائرة لترى ما بداخلها، واسحب الفراغ لتحريك الخريطة.", "Press any circle to see what is inside it. Drag the empty space to move the map.")}</p>}
          </NodeMap>
        </main>
      </MapContext>
    </MapStateContext>
  );
}

/** The open path as small nodes on one line, in the top row: a press goes back to any of them. */
function Path({ levels, onGo }: { levels: MapLevel[]; onGo: (href: string) => void }) {
  const { tr, lang } = useFmt();
  const end = useRef<HTMLLIElement>(null);
  const today = useMemo(() => new Intl.DateTimeFormat(lang === "ar" ? "ar-IQ-u-nu-latn" : "en-GB", { weekday: "long", day: "numeric", month: "long" }).format(new Date()), [lang]);
  useEffect(() => {
    const li = end.current;
    const all = li?.closest("ol");
    if (!li || !all) return;
    const a = li.getBoundingClientRect(), b = all.getBoundingClientRect();
    all.scrollBy({ left: document.documentElement.dir === "rtl" ? Math.min(0, a.left - b.left) : Math.max(0, a.right - b.right) });
  }, [levels]);
  if (levels.length < 2) return <p className="nd-today">{today}</p>;
  const press = (e: React.MouseEvent, href: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    onGo(href);
  };
  const back = levels[levels.length - 2].node;
  return (
    <nav aria-label={tr("أين أنت", "Where you are")} className="nd-path">
      <ol>
        {levels.length > 2 && back.href && (
          <li className="nd-path-back">
            <Link href={back.href} prefetch={false} onClick={(e) => press(e, back.href!)} aria-label={tr(`رجوع إلى ${back.label}`, `Back to ${back.label}`)}>
              <ChevronLeft size={18} aria-hidden="true" className="rtl:rotate-180" />
            </Link>
          </li>
        )}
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
