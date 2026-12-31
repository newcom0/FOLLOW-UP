// Tablets: the app takes whatever size the person gives it. It turns with the tablet, stands beside another app, and floats
// as a small window; its pages measure their own window (src/shared/ui/nodes/phone/size.ts) and set themselves out anew.
// A phone stays upright. Android's settings file cannot tell one from the other, so the app does it as it starts.
const { withAndroidManifest, withMainActivity } = require("expo/config-plugins");

const MARK = "  // --- scripts/any-size.js";
const CODE = `${MARK}
  /** A tablet by its glass, not by its window: beside another app the window of a tablet is as narrow as a phone. */
  private fun turnsFreely(): Boolean {
    val screen = getSystemService(android.hardware.display.DisplayManager::class.java).getDisplay(android.view.Display.DEFAULT_DISPLAY) ?: return true
    return minOf(screen.mode.physicalWidth, screen.mode.physicalHeight) * 160 / android.util.DisplayMetrics.DENSITY_DEVICE_STABLE >= 600
  }
  private fun holdPhoneUpright() {
    val way = if (turnsFreely()) android.content.pm.ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED else android.content.pm.ActivityInfo.SCREEN_ORIENTATION_PORTRAIT
    if (requestedOrientation != way) requestedOrientation = way
  }
  /** A phone that is unfolded is a tablet, and folded again a phone. */
  override fun onConfigurationChanged(newConfig: android.content.res.Configuration) {
    super.onConfigurationChanged(newConfig)
    holdPhoneUpright()
  }
${MARK} end
`;

/** The same file with our part in it, once. */
function inMainActivity(text) {
  const [first, call] = ["class MainActivity : ReactActivity() {\n", "    super.onCreate(null)"];
  const before = text.replace(new RegExp(`${MARK}\\n[^]*?${MARK} end\\n\\n`), "").replace(`    holdPhoneUpright()\n${call}`, call);
  if (!before.includes(first) || !before.includes(call)) throw new Error("scripts/any-size.js no longer fits MainActivity.kt");
  return before.replace(first, () => `${first}${CODE}\n`).replace(call, () => `    holdPhoneUpright()\n${call}`);
}

const withAnySize = (config) => {
  const settings = withAndroidManifest(config, (it) => {
    const main = it.modResults.manifest.application[0].activity.find((a) => a.$["android:name"] === ".MainActivity");
    main.$["android:resizeableActivity"] = "true";
    return it;
  });
  return withMainActivity(settings, (it) => {
    it.modResults.contents = inMainActivity(it.modResults.contents);
    return it;
  });
};

module.exports = { withAnySize, inMainActivity, CODE };
