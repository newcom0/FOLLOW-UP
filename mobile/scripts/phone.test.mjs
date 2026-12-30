// The Nodes design as pages (src/shared/ui/nodes/phone): what of an open circle goes where, and which page lies under a
// window. node --test scripts/phone.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { inWindow, levelUnder, partsOf, pathOf, tabsOf } from "../src/shared/ui/nodes/phone/parts.ts";

const n = (key, more = {}) => ({ key, label: key, ...more });
const keys = (nodes) => nodes.map((x) => x.key);

test("a project: its tracks are the rows, what is always there a branch, the new one a button, the search in the head", () => {
  const p = partsOf([n("t1"), n("t2"), n("done", { keep: true, takes: true }), n("chat", { keep: true }), n("find", { keep: true, press() {} }), n("new-track", { keep: true, look: "add" })]);
  assert.deepEqual([keys(p.rows), keys(p.side), keys(p.adds), p.find?.key, p.takes], [["t1", "t2"], ["done", "chat"], ["new-track"], "find", "done"]);
});
test("with nothing but what is always there, that is the page", () => {
  const p = partsOf([n("board", { keep: true }), n("files", { keep: true })]);
  assert.deepEqual([keys(p.rows), keys(p.side)], [["board", "files"], []]);
});
test("nothing is lost, whatever the circles are", () => {
  const all = [n("a"), n("b", { keep: true }), n("c", { look: "add" }), n("find", { href: "/x" }), n("d", { look: "done" })], p = partsOf(all);
  assert.deepEqual([...keys(p.rows), ...keys(p.side), ...keys(p.adds), ...(p.find ? ["find"] : [])].sort(), keys(all).sort());
});
test("the bar holds the four that weigh most, in one order, with the colour they have at home", () => {
  const all = [n("a", { href: "/a", weight: 0.4 }), n("b", { href: "/b", weight: 1 }), n("no-page", { weight: 2 }), n("c", { href: "/c", weight: 0.4 }), n("d", { href: "/d", weight: 0.9 }), n("e", { href: "/e", weight: 0.1 })];
  assert.deepEqual(tabsOf(all).map((t) => [t.key, t.tone]), [["b", 1], ["d", 4], ["a", 0], ["c", 3]]);
  assert.deepEqual(keys(tabsOf(all.slice(0, 2))), ["b", "a"]);
  // Their own shortcuts stand beside the ring at home and in the bar at the top: not here too.
  assert.deepEqual(keys(tabsOf([...all.slice(0, 2), { key: "mine", label: "mine", href: "/?at=shortcuts", weight: 5, left: true }])), ["b", "a"]);
});
test("under a window lies the page it was opened from; without one, the open page", () => {
  const levels = ["me", "projects", "p1", "t9"].map((key) => ({ node: n(key), nodes: [], state: "ready" }));
  assert.equal(pathOf(levels, levelUnder(levels, false)), "me/projects/p1/t9");
  assert.equal(pathOf(levels, levelUnder(levels, true)), "me/projects/p1");
  assert.equal(levelUnder(levels.slice(0, 1), true), 0);
});
test("a task's window shows its steps itself; a person's keeps the way to their circles", () => {
  assert.deepEqual(inWindow([n("s1", { checked: false }), n("done", { takes: true }), n("comments"), n("new-step", { look: "add" })]), []);
  assert.deepEqual(keys(inWindow([n("tasks"), n("ratings"), n("find")])), ["tasks", "ratings"]);
  assert.deepEqual(inWindow([]), []);
});
