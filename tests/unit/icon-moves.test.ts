// The menu's icons move by the number of their lines (shared/ui/animate/icon-moves.ts): a new version of lucide that draws
// one of them another way fails here, not on the page.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ICON_MOVES } from "@/shared/ui/animate/icon-moves";
import { PageIcon } from "@/shared/ui/page-icon";

const linesOf = (page: string) => {
  const svg = renderToStaticMarkup(createElement(PageIcon, { k: page }));
  return [...svg.slice(svg.indexOf(">") + 1).matchAll(/<(?!\/)[a-z]+ ([^>]*?)\/?>/g)].map((m) => Object.fromEntries([...m[1].matchAll(/([\w-]+)="([^"]*)"/g)].map((a) => [a[1], a[2]])));
};

describe("the moving icons", () => {
  it.each(Object.keys(ICON_MOVES))("%s: every movement has its line, and starts and ends as it is drawn", (page) => {
    const lines = linesOf(page);
    expect(lines.length).toBeGreaterThan(0);
    for (const { part, way, times } of ICON_MOVES[page]) {
      if (part !== "all") expect(lines[part], `line ${part}`).toBeDefined();
      for (const [name, values] of Object.entries(way)) {
        if (times) expect(values).toHaveLength(times.length);
        const [first, last] = [values[0], values.at(-1)];
        if (name === "d" || name === "height") {
          expect([String(first), String(last)], `${name} of line ${part}`).toEqual([lines[part as number][name], lines[part as number][name]]);
        } else if (["x", "y"].includes(name)) expect([first, last]).toEqual([0, 0]);
        else if (["opacity", "pathLength", "scale"].includes(name)) expect(last).toBe(1);
        else if (name === "rotate") expect(Number(last) % 180).toBe(0);
        else if (name === "pathOffset") expect(last).toBe(0);
        else throw new Error(`not checked: ${name}`);
      }
    }
  });
});
