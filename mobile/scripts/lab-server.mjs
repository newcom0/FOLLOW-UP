// The test bench: Metro (the app's bundler) behind a small door on port 8081, where the test phone asks for its code.
// Metro answers only its own name (localhost), and the phone calls this computer 10.0.2.2: the door changes that too.
// The door gives it one test page (src/lab/<name>.tsx) with only what that page uses, so a half-written file somewhere
// else in the app does not stop it. `node scripts/lab.mjs <name>` says which page; with no page it is the whole app.
import { spawn } from "node:child_process";
import http from "node:http";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const mobile = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const METRO = 8082, DOOR = 8081;
let page = "";

const metro = spawn(process.execPath, [path.join(mobile, "node_modules/expo/bin/cli"), "start", "--port", String(METRO), "--localhost"], {
  cwd: mobile,
  stdio: ["ignore", "inherit", "inherit"],
  env: { ...process.env, EXPO_PUBLIC_USE_MOCK: process.env.EXPO_PUBLIC_USE_MOCK ?? "true", EXPO_PUBLIC_LAB: "1", CI: process.env.LAB_WATCH === "0" ? "1" : "", EXPO_NO_TELEMETRY: "1", BROWSER: "none" },
});
metro.on("exit", (code) => process.exit(code ?? 1));

const url = (from) => {
  if (!page || !/virtual-metro-entry\.bundle/.test(from)) return from;
  return from.replace(/^\/[^?]*\.bundle/, `/src/lab/${page}.bundle`);
};
const door = http.createServer((req, res) => {
  if (req.url.startsWith("/__lab")) {
    page = new URL(req.url, "http://x").searchParams.get("page") ?? "";
    return res.end(page);
  }
  const out = http.request({ host: "127.0.0.1", port: METRO, path: url(req.url), method: req.method, headers: { ...req.headers, host: `localhost:${METRO}` } }, (back) => {
    res.writeHead(back.statusCode, back.headers);
    back.pipe(res);
  });
  out.on("error", () => res.writeHead(502).end("Metro is not ready"));
  req.pipe(out);
});
door.on("upgrade", (req, socket, head) => {
  const to = net.connect(METRO, "127.0.0.1", () => {
    to.write(`${req.method} ${req.url} HTTP/1.1\r\n${req.rawHeaders.reduce((all, h, i) => all + (i % 2 ? `: ${/^host$/i.test(req.rawHeaders[i - 1]) ? `localhost:${METRO}` : /^origin$/i.test(req.rawHeaders[i - 1]) ? `http://localhost:${METRO}` : h}\r\n` : h), "")}\r\n`);
    to.write(head);
    socket.pipe(to).pipe(socket);
  });
  to.on("error", () => socket.destroy());
  socket.on("error", () => to.destroy());
});
door.listen(DOOR, () => console.log(`Lab on ${DOOR}, Metro on ${METRO}`));
