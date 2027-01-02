// Builds the Android app (an APK file) from a copy in a folder with a short name. Windows allows 260 letters in the
// address of a file, and the C++ parts of the app's packages (Skia, Reanimated) go over that in a deep folder.
//   node scripts/build-android.mjs debug      for the test phone: its code comes from `npx expo start`
//   node scripts/build-android.mjs release    the file to send: all code inside, for real phones
// Options: --abi=arm64-v8a (which processors), --workers=6 (how much of this computer), --to=C:/p3m (the short folder),
// --task=… (another task of Gradle).
// The copy is only for building; what is committed is here. Only what changed is copied the next time.
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const mobile = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const root = path.dirname(mobile);
const kind = process.argv[2] === "release" ? "release" : "debug";
const option = (name, or) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1] ?? or;
const windows = process.platform === "win32";
const to = path.resolve(option("to", windows ? "C:/p3m" : path.join(os.homedir(), "p3m")));
const abi = option("abi", kind === "release" ? "arm64-v8a" : "x86_64");
const workers = option("workers", "6");

const run = (what, args, cwd, env = {}) => {
  const done = spawnSync(what, args, { cwd, stdio: "inherit", shell: what.endsWith(".bat"), env: { ...process.env, ...env } });
  return done.status ?? 1;
};
/** Makes the copy equal to what is here (robocopy answers 8 or more when something went wrong). */
const copy = (from, dest, { without = [], how = "/MIR" } = {}) => {
  if (run("robocopy", [from, dest, how, "/MT:16", "/NFL", "/NDL", "/NJH", "/NJS", "/NP", "/XD", ...without], root) >= 8) throw new Error(`Could not copy ${from}`);
};

// The Android project, from app.json and app.config.js as they are now.
if (run(process.execPath, [path.join(mobile, "node_modules/expo/bin/cli"), "prebuild", "--platform", "android", "--no-install"], mobile, { CI: "1" })) process.exit(1);
// The website's styles as they are now.
if (run(process.execPath, ["--no-warnings", path.join(mobile, "scripts/make-styles.mjs")], mobile)) process.exit(1);
console.log(`Copying to ${to}`);
mkdirSync(to, { recursive: true });
copy(path.join(root, "src"), path.join(to, "src"));
copy(path.join(root, "public"), path.join(to, "public"));
// The two of the website's packages that its own files bring along (metro.config.js).
for (const name of ["clsx", "tailwind-merge"]) copy(path.join(root, "node_modules", name), path.join(to, "node_modules", name));
copy(mobile, path.join(to, "mobile"), { without: ["node_modules", "android", ".expo", "dist"] });
// What the build makes stays in the copy, so that the next build is short.
copy(path.join(mobile, "android"), path.join(to, "mobile/android"), { without: [".cxx", "build", ".gradle", "emoji-apple"] });
// The emoji pictures: plain files of the app (src/shared/phone/public.ts).
copy(path.join(root, "public/emoji-apple"), path.join(to, "mobile/android/app/src/main/assets/emoji-apple"));
// Only for trying it on the test phone, with a server on this computer: Android refuses plain http otherwise.
if ([process.env.EXPO_PUBLIC_API_URL, process.env.APP_UPDATES_FROM].some((at) => at?.startsWith("http://"))) {
  const manifest = path.join(to, "mobile/android/app/src/main/AndroidManifest.xml");
  writeFileSync(manifest, readFileSync(manifest, "utf8").replace("<application ", '<application android:usesCleartextTraffic="true" '));
}
// The line under a link stands a little lower than the font says, as on the website: Arabic letters keep their feet.
const fonts = path.join(to, "mobile/android/app/src/main/res/font");
for (const name of existsSync(fonts) ? readdirSync(fonts).filter((f) => f.endsWith(".ttf")) : []) {
  const font = readFileSync(path.join(fonts, name)), tables = Array.from({ length: font.readUInt16BE(4) }, (_, i) => 12 + i * 16);
  const at = (table) => font.readUInt32BE(tables.find((t) => font.toString("latin1", t, t + 4) === table) + 8);
  font.writeInt16BE(Math.round(font.readUInt16BE(at("head") + 18) * -0.26), at("post") + 8);
  writeFileSync(path.join(fonts, name), font);
}
// The packages are many small files: only when they are others than last time.
const lock = readFileSync(path.join(mobile, "package-lock.json"), "utf8"), mark = path.join(to, "packages.txt");
if (!existsSync(mark) || readFileSync(mark, "utf8") !== lock) {
  copy(path.join(mobile, "node_modules"), path.join(to, "mobile/node_modules"), { how: "/E" });
  writeFileSync(mark, lock);
}

// The names of the C++ parts' own files: in a folder beside the copy, and cut where they are too long.
if (windows) {
  const gradle = path.join(to, "mobile/android/app/build.gradle");
  const text = readFileSync(gradle, "utf8").replace(/\n\/\/ short names[\s\S]*$/, "");
  writeFileSync(gradle, `${text}
// short names (scripts/build-android.mjs)
android.externalNativeBuild.cmake.buildStagingDirectory = file("${to.split(path.sep).join("/")}/x")
android.defaultConfig.externalNativeBuild.cmake.arguments "-DCMAKE_OBJECT_PATH_MAX=240"
`);
}

const sdk = process.env.ANDROID_HOME ?? path.join(os.homedir(), "AppData/Local/Android/Sdk");
const java = process.env.JAVA_HOME ?? "C:/Program Files/Android/Android Studio/jbr";
const task = option("task", kind === "release" ? "app:assembleRelease" : "app:assembleDebug");
// The file to send talks to the live server, as the website does (public addresses: docs/deploy-cloudflare.md). With
// --demo it has the demo people and their data instead, and calls nobody.
const live = kind === "release" && !process.argv.includes("--demo");
const server = live ? { EXPO_PUBLIC_USE_MOCK: "false", EXPO_PUBLIC_API_URL: "https://followapi.newcom0.dev", EXPO_PUBLIC_WS_URL: "wss://followapi.newcom0.dev/api/v1/ws" } : { EXPO_PUBLIC_USE_MOCK: "true" };
const env = { ANDROID_HOME: sdk, JAVA_HOME: java, NODE_ENV: kind === "release" ? "production" : "development", EXPO_PUBLIC_LAB: "0", ...server, ...Object.fromEntries(Object.entries(process.env).filter(([k]) => k.startsWith("EXPO_PUBLIC_"))) };
// The app's own code is packed anew every time. Gradle only asks whether a script in mobile/ has changed, not one of the
// website's, the styles or the server it is for, and would put the code of the last time in the file without a word.
rmSync(path.join(to, "mobile/android/app/build/generated/assets"), { recursive: true, force: true });
const failed = run(path.join(to, "mobile/android/gradlew.bat"), [task, `-PreactNativeArchitectures=${abi}`, `--max-workers=${workers}`, "--console=plain"], path.join(to, "mobile/android"), env);
if (failed || option("task")) process.exit(failed);

const made = path.join(to, `mobile/android/app/build/outputs/apk/${kind}/app-${kind}.apk`);
const out = path.join(mobile, `dist/followup-${kind}.apk`);
mkdirSync(path.dirname(out), { recursive: true });
copyFileSync(made, out);
console.log(`${out} (${(statSync(out).size / 1048576).toFixed(1)} MB)`);
