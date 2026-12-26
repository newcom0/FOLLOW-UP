import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Camera, Object3D } from "three";
import { warmUp } from "@/features/auth/sky/warm-up";

const scene = {} as Object3D;
const camera = {} as Camera;
const settle = () => vi.advanceTimersByTimeAsync(0);

describe("the 3D scenes are prepared before their first picture (TSK-1219)", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("draws only when every scene is ready", async () => {
    const waiting: (() => void)[] = [];
    const compileAsync = vi.fn((s: Object3D) => new Promise<Object3D>((done) => waiting.push(() => done(s))));
    const then = vi.fn();
    warmUp({ compileAsync }, () => [[scene, camera], [scene, camera]], then);
    await settle();
    expect(compileAsync).toHaveBeenCalledTimes(2);
    waiting[0]();
    await settle();
    expect(then).not.toHaveBeenCalled();
    waiting[1]();
    await settle();
    expect(then).toHaveBeenCalledTimes(1);
  });

  it("draws anyway when a device can't prepare, or takes too long, and only once", async () => {
    const failed = vi.fn();
    warmUp({ compileAsync: () => Promise.reject(new Error("no")) }, () => [[scene, camera]], failed);
    await settle();
    expect(failed).toHaveBeenCalledTimes(1);

    let done = () => {};
    const slow = vi.fn();
    warmUp({ compileAsync: (s: Object3D) => new Promise<Object3D>((ok) => (done = () => ok(s))) }, () => [[scene, camera]], slow);
    await vi.advanceTimersByTimeAsync(2499);
    expect(slow).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    done();
    await settle();
    expect(slow).toHaveBeenCalledTimes(1);
  });

  it("draws nothing after the scene was taken down", async () => {
    const compileAsync = vi.fn((s: Object3D) => Promise.resolve(s));
    const then = vi.fn();
    warmUp({ compileAsync }, () => [[scene, camera]], then)();
    await vi.advanceTimersByTimeAsync(5000);
    expect(compileAsync).not.toHaveBeenCalled();
    expect(then).not.toHaveBeenCalled();
  });
});
