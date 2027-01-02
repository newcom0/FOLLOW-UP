// What the website's classes become on the phone (../src/html/css/compute.ts), with the real styles (sheet.json).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { makeKind, useSheet } from "../src/html/css/compute.ts";

useSheet(JSON.parse(readFileSync(new URL("../src/html/sheet.json", import.meta.url), "utf8")));

/** Boxes in each other, from the outside in, on a page (its root says how big a step is): the last one's look on a screen this wide. */
function look(vw, ...boxes) {
  const env = { vw, vh: 800, safe: { top: 0, right: 0, bottom: 0, left: 0 }, calm: false, dots: 2 };
  return [["html", "root"], ...boxes].reduce((up, [tag, classes], i) => makeKind(up, env, { key: `${i}`, tag, classes: classes.split(" "), attrs: null, states: [] }), null);
}

test("a card of full height in a list of cards is as high as its row, never as high as the page", () => {
  for (const vw of [400, 800, 1280]) {
    const card = look(vw, ["ul", "grid gap-4 sm:grid-cols-2"], ["li", "min-w-0"], ["a", "flex h-full flex-col"]);
    assert.equal(card.box.height, undefined, `${vw} wide`);
    assert.equal(card.box.flexGrow, 1, `${vw} wide`);
  }
});
test("full height stays what it is where the box around it says its own", () => {
  assert.equal(look(400, ["div", "h-28"], ["span", "block h-full"]).box.height, "100%");
  assert.equal(look(400, ["ul", "grid"], ["li", "h-28"], ["a", "flex h-full"]).box.height, "100%");
});
