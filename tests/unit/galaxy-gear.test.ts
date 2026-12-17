import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { buildGear, LOOK } from "@/shared/ui/galaxy/gear";

// Every page planet's gear can be built and moved, with nothing broken in its shapes (no WebGL needed for this).
describe("page planet gear", () => {
  const made: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => (made.push(x), x);
  const face = (o: THREE.Object3D) => o.quaternion.identity();

  it.each(Object.entries(LOOK))("%s builds and moves", (_key, look) => {
    const gear = buildGear(look.gear, 0.4, keep);
    expect(gear.group.children.length).toBeGreaterThan(0);
    expect(gear.mats.length).toBeGreaterThan(0);
    for (const t of [0, 1.3, 12, 100]) gear.tick(t, t % 2 ? 1 : 0, face);
    gear.group.traverse((o) => {
      expect(Number.isFinite(o.position.x + o.position.y + o.position.z)).toBe(true);
      expect(Number.isFinite(o.scale.x + o.scale.y + o.scale.z)).toBe(true);
      if (o instanceof THREE.Mesh) {
        const pos = (o.geometry as THREE.BufferGeometry).getAttribute("position");
        expect(pos.count).toBeGreaterThan(0);
      }
    });
  });

  it("every look uses one of the six colours and a known surface", () => {
    for (const look of Object.values(LOOK)) {
      expect(look.tone).toBeGreaterThanOrEqual(0);
      expect(look.tone).toBeLessThan(6);
      expect([0, 1, 2]).toContain(look.kind);
    }
  });
});
