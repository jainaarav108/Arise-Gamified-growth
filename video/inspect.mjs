// Makes a contact sheet of stills from the rendered video, to review it without a player.
//   node video/inspect.mjs [every-seconds=3] [out=video/out/contact.png]
import { writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch } from './cdp.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
// a number = a still every N seconds; a list like 2.8,20.3 = those moments at half size
const arg = process.argv[2] ?? '3';
const list = arg.includes(',') ? arg.split(',').map(Number) : null;
const every = list ? 0 : Number(arg);
const out = process.argv[3] ?? join(HERE, 'out', 'contact.png');
const BASE = process.env.ARISE_DEV ?? 'http://localhost:5173';

const b = await launch({ width: 540, height: 960 });
try {
  const p = await b.newPage();
  await p.goto(`${BASE}/video/encoder.html`);
  const res = await p.evaluate(`(async () => {
    const v = document.createElement('video');
    v.src = '/video/out/arise-demo.mp4?' + Date.now();
    v.muted = true;
    await new Promise((r, j) => { v.onloadedmetadata = r; v.onerror = () => j(new Error('video error ' + v.error?.code)); });
    const list = ${JSON.stringify(list)};
    const times = list ?? [];
    if (!list) for (let t = 0.3; t < v.duration; t += ${every}) times.push(t);
    const cols = list ? Math.min(4, list.length) : 6, w = list ? 540 : 180, h = list ? 960 : 320, rows = Math.ceil(times.length / cols);
    const cv = document.createElement('canvas'); cv.width = cols * w; cv.height = rows * (h + 22);
    const g = cv.getContext('2d'); g.fillStyle = '#111'; g.fillRect(0, 0, cv.width, cv.height);
    for (let i = 0; i < times.length; i++) {
      v.currentTime = times[i];
      await new Promise((r) => (v.onseeked = r));
      const x = (i % cols) * w, y = Math.floor(i / cols) * (h + 22);
      g.drawImage(v, x, y, w, h);
      g.fillStyle = '#fff'; g.font = '14px monospace'; g.fillText(times[i].toFixed(1) + 's', x + 6, y + h + 16);
    }
    return { duration: v.duration, w: v.videoWidth, h: v.videoHeight, png: cv.toDataURL('image/png').split(',')[1] };
  })()`);
  writeFileSync(out, Buffer.from(res.png, 'base64'));
  console.log(JSON.stringify({ duration: res.duration, size: `${res.w}x${res.h}`, sheet: out }));
} finally {
  await b.close();
}
