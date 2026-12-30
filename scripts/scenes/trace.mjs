// Follows the light of a theme's scene, one light at a time (trace.glsl, and the scene's own .glsl file):
//   node scripts/scenes/trace.mjs baghdad --size 1920x1080 --name wide --samples 200 --to <a folder for the raw numbers>
// It needs a graphics card and runs in Chrome. What it writes is only numbers, in two halves, so that mix.mjs can see how
// much of them is noise; a second run adds to the first. mix.mjs makes the pictures of public/scenes from them.
//   --layers lamp,street   only these     --each 4   looks in one go
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { SCENES } from "./scenes.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const [scene, ...rest] = process.argv.slice(2);
const flag = (name, or) => { const i = rest.indexOf(`--${name}`); return i < 0 ? or : (rest[i + 1] ?? "").startsWith("--") || rest[i + 1] === undefined ? true : rest[i + 1]; };
const [W, H] = flag("size", "960x540").split("x").map(Number);
const name = flag("name", "wide"), samples = Number(flag("samples", 64)), to = path.resolve(flag("to", "raw"));
const { views, layers } = SCENES[scene];
const wanted = String(flag("layers", Object.keys(layers).join())).split(",");
const shader = readFileSync(path.join(here, "trace.glsl"), "utf8").replace("//SCENE", () => readFileSync(path.join(here, `${scene}.glsl`), "utf8"));

const browser = await chromium.launch({ channel: "chrome", args: [`--use-angle=${flag("angle", "vulkan")}`, "--enable-gpu", "--ignore-gpu-blocklist", "--force_high_performance_gpu", "--disable-gpu-watchdog"] });
const page = await browser.newPage();
page.on("console", (m) => console.log(m.text()));
await page.goto("about:blank");
await page.evaluate(({ W, H }) => {
  const canvas = Object.assign(document.createElement("canvas"), { width: 8, height: 8 });
  const gl = canvas.getContext("webgl2", { powerPreference: "high-performance" });
  if (!gl.getExtension("EXT_color_buffer_float")) throw new Error("no float pictures here");
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  console.log(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
  const part = (kind, text) => {
    const s = gl.createShader(kind);
    gl.shaderSource(s, text);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader");
    return s;
  };
  let p;
  window.program = (shader) => {
    const t0 = performance.now();
    p = gl.createProgram();
    gl.attachShader(p, part(gl.VERTEX_SHADER, "#version 300 es\nvoid main(){gl_Position=vec4(vec2(gl_VertexID%2,gl_VertexID/2)*4.0-1.0,0.0,1.0);}"));
    gl.attachShader(p, part(gl.FRAGMENT_SHADER, shader));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? "link");
    gl.useProgram(p);
    return (performance.now() - t0) / 1000;
  };
  gl.bindVertexArray(gl.createVertexArray());
  const sums = [0, 1].map(() => {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, W, H);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    const frame = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    return { texture, frame };
  });
  const at = (n) => gl.getUniformLocation(p, n);
  let seed = 0, turn = 0;
  window.seedFrom = (n) => { seed = n; };
  const TILE = 64;
  window.start = (view) => {
    gl.disable(gl.SCISSOR_TEST);
    for (const s of sums) { gl.bindFramebuffer(gl.FRAMEBUFFER, s.frame); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
    gl.viewport(0, 0, W, H);
    gl.uniform2f(at("uSize"), W, H);
    gl.uniform3fv(at("uEye"), view.eye);
    gl.uniform3fv(at("uAim"), view.aim);
    gl.uniform1f(at("uZoom"), view.zoom);
    gl.uniform2fv(at("uLens"), view.lens);
    gl.uniform1i(at("uSum"), 0);
    turn = 0;
  };
  // One pass over the whole picture, in pieces: a card that is asked for too much at once stops.
  window.pass = async (each) => {
    const from = sums[turn % 2], to = sums[(turn + 1) % 2];
    turn++;
    gl.uniform1i(at("uEach"), each);
    gl.uniform1i(at("uSeed"), ++seed);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, from.texture);
    gl.bindFramebuffer(gl.FRAMEBUFFER, to.frame);
    gl.enable(gl.SCISSOR_TEST);
    const waits = [];
    const done = async (left) => {
      while (waits.length > left) {
        while (gl.clientWaitSync(waits[0], 0, 0) === gl.TIMEOUT_EXPIRED) await new Promise((r) => setTimeout(r, 0));
        gl.deleteSync(waits.shift());
      }
    };
    for (let y = 0; y < H; y += TILE)
      for (let x = 0; x < W; x += TILE) {
        gl.scissor(x, y, TILE, TILE);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        waits.push(gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0));
        gl.flush();
        await done(6);
      }
    await done(0);
    if (gl.isContextLost()) throw new Error("the graphics card stopped");
  };
  /** What was gathered so far, and an empty sheet for the next half. */
  window.take = () => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, sums[turn % 2].frame);
    const all = new Float32Array(W * H * 4);
    gl.readPixels(0, 0, W, H, gl.RGBA, gl.FLOAT, all);
    const bytes = new Uint8Array(all.buffer);
    let text = "";
    for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
    return btoa(text);
  };
}, { W, H });

mkdirSync(to, { recursive: true });
await page.evaluate((n) => window.seedFrom(n), Math.floor(Math.random() * 60000));
for (const file of wanted) {
  const { id, few } = layers[file], n = few ? Math.min(few, samples) : samples, each = Math.min(Number(flag("each", 4)), Math.ceil(n / 2));
  const ready = await page.evaluate((s) => window.program(s), `#version 300 es\n#define uLight ${id}\n${shader}`);
  const from = Date.now(), raw = path.join(to, `${scene}-${name}-${W}x${H}-${file}.raw`), sum = new Float32Array(W * H * 8);
  if (existsSync(raw)) { const old = readFileSync(raw); sum.set(new Float32Array(old.buffer.slice(old.byteOffset, old.byteOffset + old.length))); }
  for (let half = 0; half < 2; half++) {
    await page.evaluate((v) => window.start(v), views[name]);
    for (let i = 0; i < n / 2; i += each) {
      await page.evaluate((e) => window.pass(e), each);
      if (i === 0 && half === 0) console.log(`${file}: program ready in ${ready.toFixed(1)} s; ${((Date.now() - from) / 1000).toFixed(1)} s for the first ${each} of ${n}`);
    }
    const got = Buffer.from(await page.evaluate(() => window.take()), "base64"), add = new Float32Array(got.buffer.slice(got.byteOffset, got.byteOffset + got.length));
    for (let i = 0; i < add.length; i++) sum[half * add.length + i] += add[i];
  }
  writeFileSync(raw, Buffer.from(sum.buffer));
  console.log(`${file}: ${sum[3] + sum[W * H * 4 + 3]} looks at each point so far, ${((Date.now() - from) / 1000).toFixed(0)} s`);
}
await browser.close();
