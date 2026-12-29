// The orbit view's geometry (features/tasks/orbit-layout.ts): the cards stack in the middle, the tasks lie on an arc
// that bulges away from them, the curves leave and arrive level, and the arc is paged.
import { describe, expect, it } from "vitest";
import { arcPoints, arcRange, cardCenters, curve, ORBIT, ORBIT_PAGE, pageOf, pages, stageHeight } from "@/features/tasks/orbit-layout";

describe("orbit layout", () => {
  it("stacks the cards around the stage's middle, evenly", () => {
    const ys = cardCenters(5, 560);
    expect(ys).toHaveLength(5);
    expect(ys[2]).toBe(280);
    expect(ys[1] - ys[0]).toBe(ys[4] - ys[3]);
    expect(cardCenters(0, 560)).toEqual([]);
  });

  it("grows the stage when many cards need room, and the cards never overlap", () => {
    expect(stageHeight(4)).toBe(560);
    const h = stageHeight(14);
    expect(h).toBeGreaterThan(560);
    const ys = cardCenters(14, h);
    for (let i = 1; i < ys.length; i++) expect(ys[i] - ys[i - 1]).toBeGreaterThanOrEqual(ORBIT.cardH);
  });

  it("puts the middle task furthest out and the ends nearest, top to bottom", () => {
    const pts = arcPoints(9, 560, 500, 760);
    expect(pts[4].x).toBe(760);
    expect(pts[0].x).toBeLessThan(pts[2].x);
    expect(pts[8].x).toBe(pts[0].x);
    for (let i = 1; i < pts.length; i++) expect(pts[i].y).toBeGreaterThan(pts[i - 1].y);
    expect(pts[0].y).toBeGreaterThanOrEqual(34);
    expect(pts[8].y).toBeLessThanOrEqual(560 - 34);
  });

  it("keeps a few tasks close together instead of spread over the whole height", () => {
    const pts = arcPoints(2, 560, 500, 760);
    expect(pts[1].y - pts[0].y).toBeLessThan(200);
    expect(arcPoints(1, 560, 500, 760)).toEqual([{ x: 760, y: 280 }]);
    expect(arcPoints(0, 560, 500, 760)).toEqual([]);
  });

  it("leaves room for the labels on a narrow stage", () => {
    const { x0, x1 } = arcRange(900);
    expect(x0).toBe(ORBIT.cardX + ORBIT.cardW + ORBIT.arcGap);
    expect(x1 + ORBIT.label).toBeLessThanOrEqual(900);
    expect(arcRange(300).x1).toBe(x0 + 40);
    expect(arcRange(3000).x1).toBe(x0 + 150);
  });

  it("spaces the tasks evenly, a title and its chips apart", () => {
    const pts = arcPoints(7, 560, 500, 650);
    const gaps = pts.slice(1).map((p, i) => p.y - pts[i].y);
    for (const g of gaps) expect(Math.abs(g - ORBIT.step)).toBeLessThanOrEqual(1);
  });

  it("draws curves that leave and arrive level", () => {
    expect(curve({ x: 0, y: 10 }, { x: 100, y: 50 })).toBe("M0 10 C50 10 50 50 100 50");
  });

  it("pages the arc", () => {
    expect(pages(0)).toBe(1);
    expect(pages(ORBIT_PAGE)).toBe(1);
    expect(pages(ORBIT_PAGE + 1)).toBe(2);
    expect(pageOf(ORBIT_PAGE)).toBe(1);
  });
});
