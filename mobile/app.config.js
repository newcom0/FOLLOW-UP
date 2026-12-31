// app.json, and what is worked out: which updates this app may take (scripts/native.js) and where it asks for them.
// The website's own build puts them there each time `main` changes (scripts/publish-update.mjs).
const { withAnySize } = require("./scripts/any-size");
const { withKeeps } = require("./scripts/keeps");
const { nativeName, UPDATES } = require("./scripts/native");

module.exports = ({ config }) => {
  const runtimeVersion = nativeName();
  const app = {
    ...config,
    runtimeVersion,
    updates: {
      url: `${UPDATES}/${runtimeVersion}/manifest.json`,
      // The app asks by itself once it is open (src/shared/pwa/new-version.tsx), so that asking never slows its start.
      // Only an app whose last update can't start asks at once, for a better one.
      checkAutomatically: "ON_ERROR_RECOVERY",
      fallbackToCacheTimeout: 0,
      enableBsdiffPatchSupport: false,
    },
  };
  return withKeeps(withAnySize(app));
};
