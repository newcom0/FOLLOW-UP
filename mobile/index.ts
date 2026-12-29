// The app's first file. The browser things that the website's code expects come first of all.
import "./src/html/loose-words";
import "./src/shared/phone/browser";
import { registerRootComponent } from "expo";

// The test bench opens the app as somebody, somewhere (scripts/lab.mjs, "as:").
if (__DEV__ || process.env.EXPO_PUBLIC_LAB === "1") require("./src/lab/as");
registerRootComponent((require("./src/app/root") as typeof import("./src/app/root")).Root);
