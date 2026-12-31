// A tablet sizes the app as it likes and a phone stays upright (./any-size.js): the change goes into Android's first file
// once, however often the Android project is made again.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const { CODE, inMainActivity } = createRequire(import.meta.url)("./any-size.js");
const FILE = `class MainActivity : ReactActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    SplashScreenManager.registerOnActivity(this)
    super.onCreate(null)
  }
}
`;
const count = (text, part) => text.split(part).length - 1;

test("the app asks for its direction before it is drawn", () => {
  const after = inMainActivity(FILE);
  assert.ok(after.includes(CODE));
  assert.match(after, /registerOnActivity\(this\)\n    holdPhoneUpright\(\)\n    super\.onCreate\(null\)/);
});
test("a second time changes nothing", () => {
  const once = inMainActivity(FILE), twice = inMainActivity(once);
  assert.equal(twice, once);
  assert.equal(count(twice, "private fun holdPhoneUpright"), 1);
});
test("an older part of ours is taken out first", () => {
  const old = inMainActivity(FILE).replace("minOf(", "maxOf(");
  assert.equal(inMainActivity(old), inMainActivity(FILE));
});
test("another MainActivity than the one we know stops the build", () => {
  assert.throws(() => inMainActivity("class MainActivity : Other() {}"), /no longer fits/);
});
