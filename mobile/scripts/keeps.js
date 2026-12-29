// The release APK is made smaller: Android's R8 throws away or renames what nobody seems to call. What is only called by
// its name has to be told to it. Every package does so itself, but expo-gl forgot: its view is made by name and its C++
// part calls `flush` by name. It draws every living scene (the snow, Babylon, the galaxy), and without this the app
// closes as soon as one of them opens. A debug build shows nothing of it: look at a scene in the release APK.
const fs = require("fs");
const path = require("path");

const MARK = "# --- scripts/keeps.js";
const RULES = "-keep class expo.modules.gl.** { *; }";

const withKeeps = (config) =>
  require("expo/config-plugins").withDangerousMod(config, [
    "android",
    (it) => {
      const file = path.join(it.modRequest.platformProjectRoot, "app/proguard-rules.pro");
      const before = fs.readFileSync(file, "utf8").split(MARK)[0].trimEnd();
      fs.writeFileSync(file, `${before}\n\n${MARK}\n${RULES}\n`);
      return it;
    },
  ]);

module.exports = { withKeeps, RULES };
