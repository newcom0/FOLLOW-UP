import { useEffect, useMemo, useRef, useState } from "react";
import { menuOf, navName } from "@/shared/lib/access";
import { useDesign } from "@/shared/lib/design";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { searchApi } from "./api";
import { askedFor, asksServer, rowsFor } from "./rules";
import type { Listed, SearchHit } from "./types";

const NONE: Listed[] = [];

/**
 * What the search finds for `q`: the pages of this person's menu and `lists` (what the site has a list of already) at
 * once, and the server's answers a moment after typing stops. `on`: the line is in sight; the lists are asked for then.
 */
export function useSearch(q: string, lists: (() => Promise<Listed[]>) | undefined, on: boolean) {
  const { lang } = useFmt();
  const user = useUser();
  const design = useDesign();
  const [here, setHere] = useState<Listed[]>(NONE);
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [loading, setLoading] = useState(false);
  const asking = useRef("");

  useEffect(() => {
    if (!on) return;
    let gone = false;
    lists?.().then((all) => gone || setHere(all), () => {});
    return () => {
      gone = true;
      setHits([]);
    };
  }, [on, lists]);

  const asked = useMemo(() => askedFor(q), [q]);
  const { text } = asked;
  const far = on && asksServer(asked);
  // An older answer never replaces a newer one.
  useEffect(() => {
    if (!far) return; // Too short, or nothing of the server's: its results are hidden (rowsFor).
    const t = setTimeout(() => {
      setLoading(true);
      asking.current = text;
      searchApi
        .search(text)
        .then((r) => {
          // A server answer of another shape must never break the page: no list, no results.
          if (asking.current === r.q) setHits(Array.isArray(r?.hits) ? r.hits : []);
        })
        .catch(() => setHits([]))
        .finally(() => {
          if (asking.current === text) setLoading(false);
        });
    }, 160);
    return () => clearTimeout(t);
  }, [text, far]);

  const pages = useMemo(
    () =>
      menuOf(user)
        // The menu pages; the bugs are found inside their projects and tasks, and each bug by its code or title.
        .filter((n) => n.ready && !n.insideProjects)
        .map((n) => {
          const now = navName(n, design);
          return { key: n.key, href: n.href, names: [[now.ar, now.en], [n.ar, n.en]] as [string, string][] };
        }),
    [user, design],
  );
  const { rows, more } = useMemo(() => rowsFor(asked, { pages, lists: here, hits, lang }), [asked, pages, here, hits, lang]);
  return { asked, rows, more, loading };
}
