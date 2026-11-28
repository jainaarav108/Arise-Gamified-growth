// Records the Arise demo video.
//   1. needs the dev server running:  npm run dev
//   2. node video/record.mjs
// Pass 1 plays the storyboard in video/director.html inside headless Chrome and captures frames.
// Pass 2 (video/encoder.html) replays the frames with the app's own synth music and sounds into an MP4.
// Output: video/out/arise-demo.mp4 (1080x1920, H.264 + AAC).
import { createServer, request } from 'node:http';
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { launch } from './cdp.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, 'out');
const FRAMES = resolve(process.env.ARISE_FRAMES ?? join(tmpdir(), 'arise-video-frames'));
const BASE = process.env.ARISE_DEV ?? 'http://localhost:5173';
const NAME = 'arise-demo.mp4';
const FPS = 30;
const log = (...a) => console.log(`[${new Date().toISOString().slice(11, 19)}]`, ...a);

mkdirSync(OUT, { recursive: true });
if (existsSync(join(OUT, NAME))) rmSync(join(OUT, NAME));

const ENCODE_ONLY = process.argv.includes('--encode-only');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// Slow motion: during capture the stage runs K times slower (timers, clocks, CSS and Web Animations),
// so even heavy effects get enough frames; the encoder plays the result back at normal speed.
const K = Number(process.env.ARISE_SLOW ?? 3);
const ANCHOR = Date.now();
const virt = (realSec) => ANCHOR / 1000 + (realSec - ANCHOR / 1000) / K;
const TIME_WARP = `(() => {
  const K = ${K}, A = ${ANCHOR};
  if (K === 1 || window.__timeWarp) return;
  const rd = Date.now.bind(Date), rp = performance.now.bind(performance), p0 = rp();
  Date.now = () => A + (rd() - A) / K;
  performance.now = () => p0 + (rp() - p0) / K;
  const st = window.setTimeout.bind(window), si = window.setInterval.bind(window);
  window.setTimeout = (f, d = 0, ...a) => st(f, (Number(d) || 0) * K, ...a);
  window.setInterval = (f, d = 0, ...a) => si(f, (Number(d) || 0) * K, ...a);
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => raf(() => cb(performance.now()));
  window.__timeWarp = K;
})();`;
const CAPTURE = join(FRAMES, 'capture.json');
if (!ENCODE_ONLY) {
  rmSync(FRAMES, { recursive: true, force: true });
  mkdirSync(FRAMES, { recursive: true });
}

const browser = await launch({ width: 540, height: 960 });
try {
  let frames, result;
  if (ENCODE_ONLY) ({ frames, result } = JSON.parse(readFileSync(CAPTURE, 'utf8')));
  else {
  // ---- 0. a real screenshot of Embarko's "Deploy it" step for the hosting scene
  if (!existsSync(join(OUT, 'embarko-step2.png')) || process.argv.includes('--fresh-shot')) {
    log('capturing the Embarko step');
    const pg = await browser.newPage();
    await pg.goto('https://embarko.ai/challenge');
    await new Promise((r) => setTimeout(r, 2500));
    const rect = await pg.evaluate(`(async () => {
      const b = [...document.querySelectorAll('button')].find((x) => /copy embarko prompt/i.test(x.textContent));
      if (!b) return null;
      let el = b;
      for (let i = 0; i < 8 && el.parentElement; i++) { el = el.parentElement; const r = el.getBoundingClientRect(); if (r.height > 260 && r.width > 300) break; }
      el.scrollIntoView({ block: 'center' });
      await new Promise((r) => setTimeout(r, 600));
      const r = el.getBoundingClientRect();
      return { x: r.left + scrollX, y: r.top + scrollY, width: r.width, height: r.height };
    })()`);
    if (rect) {
      const { data } = await pg.send('Page.captureScreenshot', { format: 'png', clip: { ...rect, scale: 1 }, captureBeyondViewport: true });
      writeFileSync(join(OUT, 'embarko-step2.png'), Buffer.from(data, 'base64'));
      log('saved embarko-step2.png', Math.round(rect.width), 'x', Math.round(rect.height));
    } else log('could not find the Embarko step; the scene runs without it');
    await browser.send('Target.closeTarget', { targetId: pg.targetId });
  }

  // ---- 1. play the storyboard and capture frames
  const stage = await browser.newPage();
  await stage.send('Runtime.addBinding', { name: '__cdp' });
  const mouse = (type, x, y, extra = {}) => stage.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, pointerType: 'mouse', ...extra });
  stage.on('Runtime.bindingCalled', async ({ name, payload }) => {
    if (name !== '__cdp') return;
    const c = JSON.parse(payload);
    try {
      if (c.type === 'click') {
        await stage.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: c.x, y: c.y, buttons: 0 });
        await mouse('mousePressed', c.x, c.y);
        await wait(60 * K);
        await mouse('mouseReleased', c.x, c.y);
      } else if (c.type === 'drag') {
        await stage.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: c.x, y: c.y, buttons: 0 });
        await mouse('mousePressed', c.x, c.y);
        const steps = Math.max(8, Math.round((c.ms * K) / 16));
        for (let i = 1; i <= steps; i++) {
          const e = i / steps;
          const k = e < 0.5 ? 2 * e * e : 1 - (-2 * e + 2) ** 2 / 2;
          await stage.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: c.x + c.dx * k, y: c.y, button: 'left', buttons: 1 });
          await wait((c.ms * K) / steps);
        }
        await mouse('mouseReleased', c.x + c.dx, c.y);
      } else if (c.type === 'hold') {
        await stage.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: c.x, y: c.y, buttons: 0 });
        await mouse('mousePressed', c.x, c.y);
        await wait(c.ms * K);
        await mouse('mouseReleased', c.x, c.y);
      }
      // park the pointer off the phone so no hover state lingers
      await stage.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 4, y: 4, buttons: 0 });
    } finally {
      await stage.send('Runtime.evaluate', { expression: `__cdpDone(${c.id})` }).catch(() => {});
    }
  });
  log(`opening the stage (slow motion ×${K})`);
  await stage.send('Page.addScriptToEvaluateOnNewDocument', { source: TIME_WARP });
  await stage.send('Animation.enable');
  await stage.goto(`${BASE}/video/director.html`);
  await stage.send('Animation.setPlaybackRate', { playbackRate: 1 / K });
  log('pre-roll:', await stage.evaluate('prepare()'));
  await stage.send('Animation.setPlaybackRate', { playbackRate: 1 / K });

  frames = [];
  let writing = Promise.resolve();
  let lastV = -1;
  let raw = 0;
  stage.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    stage.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
    raw++;
    const real = Math.abs(metadata.timestamp - Date.now() / 1000) < 5 ? metadata.timestamp : Date.now() / 1000;
    const v = virt(real);
    if (v - lastV < 1 / FPS - 0.003) return;
    lastV = v;
    const n = frames.length;
    const file = `f${String(n).padStart(6, '0')}.jpg`;
    frames.push({ file, ts: v });
    const buf = Buffer.from(data, 'base64');
    writing = writing.then(() => writeFile(join(FRAMES, file), buf));
  });
  await stage.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: 1080, maxHeight: 1920, everyNthFrame: 1 });
  await wait(400);
  log('recording the storyboard…');
  result = await stage.evaluate('run()');
  await wait(300);
  await stage.send('Page.stopScreencast');
  await wait(300);
  await writing;
  log(`captured ${raw} frames, kept ${frames.length}, film length ${(result.t1 - result.t0).toFixed(1)}s`);
  writeFileSync(CAPTURE, JSON.stringify({ frames, result }));
  await browser.send('Target.closeTarget', { targetId: stage.targetId });
  }

  // keep one frame per 1/FPS window from t0 on; times relative to t0
  const kept = [];
  let last = -1;
  const lastBefore = [...frames].reverse().find((f) => f.ts <= result.t0);
  for (const f of frames) {
    const t = f.ts - result.t0;
    if (t < 0) continue;
    if (kept.length === 0 && lastBefore) kept.push({ file: lastBefore.file, t: 0 });
    if (t - last >= 1 / FPS - 0.004) {
      kept.push({ file: f.file, t });
      last = t;
    }
  }
  const duration = result.t1 - result.t0;
  const cues = result.cues.map((c) => ({ name: c.name, t: Math.max(0, c.t - result.t0) }));
  log(`using ${kept.length} frames (${(kept.length / duration).toFixed(1)} fps), ${cues.length} sound cues`);

  // ---- 2. encode with sound
  const dev = new URL(BASE);
  const server = createServer((req, res) => {
    if (req.url.startsWith('/__frames/')) {
      const f = join(FRAMES, decodeURIComponent(req.url.slice('/__frames/'.length)));
      if (!f.startsWith(FRAMES) || !existsSync(f)) return res.writeHead(404).end();
      res.writeHead(200, { 'content-type': 'image/jpeg', 'cache-control': 'no-store' });
      return res.end(readFileSync(f));
    }
    const up = request({ host: dev.hostname, port: dev.port, path: req.url, method: req.method, headers: { ...req.headers, host: dev.host } }, (r) => {
      res.writeHead(r.statusCode, r.headers);
      r.pipe(res);
    });
    up.on('error', () => res.writeHead(502).end());
    req.pipe(up);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;

  const enc = await browser.newPage();
  await browser.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: OUT, eventsEnabled: true });
  await enc.goto(`http://127.0.0.1:${port}/video/encoder.html`);
  for (let i = 0; i < 100 && !(await enc.evaluate('!!window.encoderReady')); i++) await wait(100);
  log('encoding (plays in real time)…');
  const job = {
    name: NAME,
    duration,
    cues,
    frames: kept.map((f) => ({ u: `/__frames/${f.file}`, t: f.t })),
  };
  const stats = await enc.evaluate(`encode(${JSON.stringify(job)})`);
  log('encoder:', JSON.stringify(stats));

  const file = join(OUT, NAME);
  let size = -1;
  for (let i = 0; i < 120; i++) {
    await wait(500);
    if (existsSync(file)) {
      const s = statSync(file).size;
      if (s > 0 && s === size) break;
      size = s;
    }
  }
  server.close();
  if (!existsSync(file)) throw new Error('the MP4 was not saved');
  log(`saved ${file} (${(statSync(file).size / 1e6).toFixed(1)} MB)`);
  writeFileSync(join(OUT, 'timeline.json'), JSON.stringify({ duration, cues, frames: kept.length, stats }, null, 2));
} finally {
  await browser.close();
  if (!process.argv.includes('--keep-frames')) rmSync(FRAMES, { recursive: true, force: true });
}
