// Opens one test page (src/lab/<name>.tsx) or the whole app (`app`) on the test phone, does what it is told, and takes
// pictures. One at a time: a second one waits for its turn.
//   node scripts/lab.mjs map wait:2 shot:C:/tmp/a.jpg tap:540,1200 swipe:900,1200,200,1200,300 shot:C:/tmp/b.jpg
// Steps: wait:<seconds>  shot:<file.jpg>[@<width>]  tap:x,y  hold:x,y[,ms]  swipe:x1,y1,x2,y2[,ms]  text:<latin letters>
//        key:BACK  link:<followup:// address>  fps:<seconds> (how smooth the last seconds were)  dark:yes|no  js:<file>
//        as:who=lead,look=night,lang=en,design=dashboard,path=/tasks/12   (the app, opened by them, there)
//        size:<w>x<h>@<dpi> | size:reset   keep (do not start it again: go on from where it is)   clear (forget its data)
// Places are in the phone's own points (1080 × 2400). Prints the app's errors and warnings.
import { execFileSync, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdirSync, rmSync, statSync, writeFileSync, mkdirSync as make, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const mobile = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sharp = createRequire(path.join(mobile, "../package.json"))("sharp");
const SDK = process.env.ANDROID_HOME ?? path.join(os.homedir(), "AppData/Local/Android/Sdk");
const ADB = path.join(SDK, "platform-tools/adb.exe"), APP = "com.newcom.followup";
const serial = process.env.LAB_SERIAL ?? "emulator-5554";
const adb = (...a) => execFileSync(ADB, ["-s", serial, ...a], { maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "pipe"] });
const sh = (cmd) => adb("shell", cmd).toString();
const sleep = (s) => new Promise((r) => setTimeout(r, s * 1000));

const [name, ...steps] = process.argv.slice(2);
if (!name) throw new Error("Which page?");
const lock = path.join(os.tmpdir(), "p3-lab.lock");
const until = Date.now() + 15 * 60_000;
// The one that puts the parts together goes first (LAB_FIRST=1): the others let it pass.
const first = path.join(os.tmpdir(), "p3-lab.first"), mine = !!process.env.LAB_FIRST;
const letPass = () => {
  try {
    return !mine && Date.now() - statSync(first).mtimeMs < 3 * 60_000;
  } catch {
    return false;
  }
};
/** The one that had it was stopped before it could give it back. */
const left = () => {
  const who = Number(readFileSync(path.join(lock, "who"), "utf8"));
  try {
    return !(who && process.kill(who, 0));
  } catch (e) {
    return e.code === "ESRCH";
  }
};
if (mine) writeFileSync(first, String(process.pid));
for (;;) {
  if (letPass()) {
    await sleep(1.5);
    continue;
  }
  try {
    make(lock);
    writeFileSync(path.join(lock, "who"), String(process.pid));
    if (mine) rmSync(first, { force: true });
    break;
  } catch {
    try {
      if (Date.now() - statSync(lock).mtimeMs > 4 * 60_000 || left()) rmSync(lock, { recursive: true, force: true });
    } catch {}
    if (Date.now() > until) throw new Error("The test phone stayed busy for 15 minutes.");
    // Still waiting: still first.
    if (mine) writeFileSync(first, String(process.pid));
    await sleep(1.5);
  }
}
const free = () => rmSync(lock, { recursive: true, force: true });
process.on("exit", free);
for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => process.exit(1));

const log = () => sh("logcat -d -v raw -s ReactNativeJS:V ReactNative:E AndroidRuntime:E libc:F DEBUG:F SurfaceMountingManager:E MountItemDispatcher:E ReactHost:E");
/** The lines of a mistake, by the files they were written in: the way through React and the bundler is left out. */
async function placed(lines) {
  const at = /^\s*(?:at )?(.*?)[ (@]*https?:\/\/[^\s)]*?:(\d+):(\d+)\)?\s*$/;
  const all = lines.flatMap((l) => l.split("\\n")).map((l) => ({ l, m: at.exec(l) }));
  const stack = all.filter((x) => x.m).map(({ m }) => ({ file: `http://127.0.0.1:8081/${name === "app" ? ".expo/.virtual-metro-entry" : `src/lab/${name}`}.bundle?platform=android&dev=true&lazy=true&minify=false&app=${APP}&modulesOnly=false&runModule=true&excludeSource=true&sourcePaths=url-server&transform.routerRoot=app&transform.engine=hermes&transform.bytecode=1&unstable_transformProfile=hermes-stable`, lineNumber: Number(m[2]), column: Number(m[3]), methodName: m[1] }));
  if (!stack.length) return lines;
  let said = [];
  try {
    said = (await (await fetch("http://127.0.0.1:8082/symbolicate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ stack }) })).json()).stack;
  } catch {}
  let i = 0, shown = 0;
  return all.flatMap(({ l, m }) => {
    if (!m) return ((shown = 0), [l]);
    const s = said[i++];
    if (!s?.file) return shown++ < 6 ? [l.replace(/https?:\/\/\S*?:(\d+:\d+)/, "$1")] : [];
    if (/node_modules|metro-runtime|virtual/.test(s.file) || shown++ > 9) return [];
    return [`   at ${s.methodName} ${path.relative(mobile, s.file).replace(/\\/g, "/")}:${s.lineNumber}:${s.column}`];
  });
}
let failed = false;
const prod = steps.includes("prod");
// (Never changed by a file that is saved while it runs: half a change would look like a mistake.)
const dev = (on) => sh(`am force-stop ${APP}; run-as ${APP} sh -c "echo '<map><boolean name=\\\"${on ? "hot_module_replacement" : "js_dev_mode_debug"}\\\" value=\\\"false\\\" /></map>' > shared_prefs/${APP}_preferences.xml"`);
/** The test phone may be starting (it sometimes starts itself again): waited for, and its size put right. */
async function awake() {
  const up = () => {
    try {
      return adb("shell", "getprop sys.boot_completed; service check activity; service check package").toString();
    } catch {
      return "";
    }
  };
  const ok = (t) => /^1/.test(t) && (t.match(/: found/g) ?? []).length === 2;
  if (ok(up())) return;
  console.log("The phone is starting…");
  for (let i = 0; i < 40 && !ok(up()); i++) await sleep(2);
  await sleep(6);
  sh("wm size reset; wm density reset");
}
/** Who opens it, in what theme, and where (src/lab/as.ts). */
const as = steps.find((s) => s.startsWith("as:"));
function openAs(step) {
  const o = Object.fromEntries(step.slice(3).split(",").map((p) => [p.slice(0, p.indexOf("=")), p.slice(p.indexOf("=") + 1)]));
  // Git Bash turns "/tasks/1" into a Windows path: turned back.
  if (o.path) o.path = o.path.replace(/^[A-Z]:\/Program Files\/Git/i, "") || "/";
  sh(`run-as ${APP} sh -c 'echo ${Buffer.from(JSON.stringify(o)).toString("base64")} | base64 -d > files/lab-as.json'`);
}
const starts = () => (log().match(/Running "main"/g) ?? []).length;
async function start(times = 1) {
  sh(`am start -W -n ${APP}/.MainActivity`);
  for (let i = 0; i < 25 && starts() < times; i++) await sleep(1);
  await sleep(1.2);
}
try {
  await awake();
  const keep = steps.includes("keep");
  if (!keep) {
    if (steps.includes("clear")) sh(`run-as ${APP} sh -c "rm -rf files/kept files/kept-next cache/* shared_prefs/SecureStore.xml shared_prefs/*ecure*"`);
    sh(`cmd statusbar collapse; am force-stop ${APP}`);
    if (as) openAs(as);
    // "prod": the code as the finished app runs it, without React's own checks: for measuring how fast it is.
    dev(!prod);
    adb("reverse", "tcp:8081", "tcp:8081");
    sh("logcat -c");
    const page = name === "app" ? "" : name;
    await fetch(`http://127.0.0.1:8081/__lab?page=${page}`);
    // Asked for first from here: what is wrong with the code is said at once, in words.
    const entry = page ? `src/lab/${page}` : ".expo/.virtual-metro-entry";
    const from = Date.now();
    const answer = await fetch(`http://127.0.0.1:8081/${entry}.bundle?platform=android&dev=${!prod}&lazy=true&minify=false&app=${APP}&modulesOnly=false&runModule=true&excludeSource=true&sourcePaths=url-server&transform.routerRoot=app&transform.engine=hermes&transform.bytecode=1&unstable_transformProfile=hermes-stable`);
    const code = await answer.text();
    if (!answer.ok) {
      let said = code;
      try {
        const e = JSON.parse(code);
        said = e.message ?? code;
      } catch {}
      console.log(`The code could not be put together:\n${said.replace(/\u001b\[[0-9;]*m/g, "").slice(0, 3000)}`);
      process.exit(2);
    }
    console.log(`code: ${(code.length / 1048576).toFixed(1)} MB in ${((Date.now() - from) / 1000).toFixed(1)} s`);
    await start();
  }
  for (const step of steps) {
    const at = step.indexOf(":"), what = at < 0 ? step : step.slice(0, at), with_ = at < 0 ? "" : step.slice(at + 1);
    const n = with_.split(",").map(Number);
    if (what === "wait") await sleep(Number(with_));
    // Again from the beginning, as somebody else or in another theme.
    else if (what === "as" && step !== as) {
      sh(`am force-stop ${APP}`);
      openAs(step);
      await start(starts() + 1);
    }
    else if (what === "tap") sh(`input tap ${n[0]} ${n[1]}`);
    // Another measure, while the phone is held: "run:<a command of this computer>".
    else if (what === "run") console.log(execFileSync("bash", ["-c", with_]).toString());
    else if (what === "log") writeFileSync(with_, log());
    else if (what === "hold") sh(`input swipe ${n[0]} ${n[1]} ${n[0]} ${n[1]} ${n[2] || 700}`);
    else if (what === "swipe") sh(`input swipe ${n[0]} ${n[1]} ${n[2]} ${n[3]} ${n[4] || 250}`);
    else if (what === "text") sh(`input text '${with_.replace(/ /g, "%s")}'`);
    else if (what === "key") sh(`input keyevent KEYCODE_${with_}`);
    else if (what === "link") sh(`am start -W -a android.intent.action.VIEW -d '${with_}' ${APP}`);
    // A line between two pages in what the app said.
    else if (what === "say") sh(`log -t ReactNativeJS '${with_}'`);
    else if (what === "dark") sh(`cmd uimode night ${with_}`);
    else if (what === "size") {
      if (with_ === "reset") sh("wm size reset; wm density reset");
      else {
        const [size, dpi] = with_.split("@");
        sh(`wm size ${size}${dpi ? `; wm density ${dpi}` : ""}`);
      }
    } else if (what === "fps") {
      sh(`dumpsys gfxinfo ${APP} reset`);
      await sleep(Number(with_) || 3);
      const said = sh(`dumpsys gfxinfo ${APP}`);
      console.log(["Total frames rendered", "Janky frames:", "50th percentile", "90th percentile", "99th percentile"].map((k) => said.split("\n").find((l) => l.includes(k))?.trim()).join(" | "));
    } else if (what === "shot") {
      const [file, wide = "480"] = with_.split("@");
      make(path.dirname(file), { recursive: true });
      await sharp(adb("exec-out", "screencap", "-p")).resize({ width: Number(wide) }).jpeg({ quality: 82 }).toFile(file);
      console.log(`picture: ${file}`);
    }
  }
  const said = log().split("\n").map((l) => l.trimEnd()).filter((l) => l && !/^Running "main"|^---------|Download the React DevTools/.test(l));
  const seen = [...new Set(said)];
  if (seen.length) console.log(`\nthe app said:\n${(await placed(seen)).slice(0, 80).map((l) => l.slice(0, 700)).join("\n")}`);
} catch (e) {
  failed = true;
  console.log(String(e.stderr ?? e.message ?? e).slice(0, 2000));
}
if (prod)
  try {
    dev(true);
  } catch {}
process.exit(failed ? 1 : 0);
