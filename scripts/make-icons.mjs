// Generates the PNG app icons with no image libraries: a glowing "Λ" sigil on a dark field.
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, px) {
  const raw = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const [r, g, b] = px(x / size, y / size);
      const o = y * (size * 3 + 1) + 1 + x * 3;
      raw[o] = r; raw[o + 1] = g; raw[o + 2] = b;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}
const mix = (a, b, t) => a + (b - a) * t;

function pixel(u, v) {
  // background: deep navy with a soft radial glow
  const r0 = Math.hypot(u - 0.5, v - 0.45);
  let r = 5, g = 7, b = 15;
  const halo = Math.max(0, 1 - r0 / 0.55) ** 2;
  r = mix(r, 20, halo); g = mix(g, 50, halo); b = mix(b, 110, halo);
  // sigil: chevron + crossbar + small diamond on top
  const d = Math.min(
    segDist(u, v, 0.27, 0.76, 0.5, 0.26),
    segDist(u, v, 0.5, 0.26, 0.73, 0.76),
    segDist(u, v, 0.38, 0.58, 0.62, 0.58) + 0.004,
  );
  const dia = Math.abs(u - 0.5) + Math.abs(v - 0.14) - 0.045;
  const dd = Math.min(d - 0.035, dia);
  const core = Math.max(0, Math.min(1, (0.012 - dd) / 0.012));
  const glow = Math.exp(-Math.max(0, dd) / 0.05) * 0.8;
  r = mix(r, 79, glow); g = mix(g, 168, glow); b = mix(b, 255, glow);
  r = mix(r, 225, core); g = mix(g, 242, core); b = mix(b, 255, core);
  return [Math.round(Math.min(255, r)), Math.round(Math.min(255, g)), Math.round(Math.min(255, b))];
}

for (const [name, size] of [['pwa-192.png', 192], ['pwa-512.png', 512], ['apple-touch-icon.png', 180]]) {
  writeFileSync(new URL(`../public/${name}`, import.meta.url), png(size, pixel));
  console.log('wrote', name);
}
