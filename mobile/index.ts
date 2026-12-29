// The app's first file. The browser things that the website's code expects come first of all.
import "./src/html/loose-words";
import "./src/shared/phone/browser";
import { registerRootComponent } from "expo";

// The test bench opens the app as somebody, somewhere (scripts/lab.mjs, "as:").
if (__DEV__ || process.env.EXPO_PUBLIC_LAB === "1") {
  // It is not in Git: on another computer the app starts without it.
  try {
    require("./src/lab/as");
  } catch {}
}
registerRootComponent((require("./src/app/root") as typeof import("./src/app/root")).Root);
