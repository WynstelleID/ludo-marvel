import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const outDir = path.resolve(process.cwd(), 'public/icons');
fs.mkdirSync(outDir, { recursive: true });

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n += 1) {
  let c = n;
  for (let k = 0; k < 8; k += 1) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buffer) {
  let c = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) {
    c = CRC_TABLE[(c ^ buffer[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeBuffer = Buffer.from(type, 'ascii');
  const crcBuffer = Buffer.alloc(4);
  crcBuffer.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])), 0);
  return Buffer.concat([length, typeBuffer, data, crcBuffer]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const scanlines = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (width * 4 + 1);
    scanlines[rowStart] = 0;
    rgba.subarray(y * width * 4, (y + 1) * width * 4).copy(scanlines, rowStart + 1);
  }
  const idat = zlib.deflateSync(scanlines, { level: 9 });
  return Buffer.concat([
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function hexToRgb(hex) {
  const value = parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function mix(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function inRoundedRect(x, y, left, top, width, height, radius) {
  const cx = Math.max(left + radius, Math.min(x, left + width - radius));
  const cy = Math.max(top + radius, Math.min(y, top + height - radius));
  const dx = x - cx;
  const dy = y - cy;
  if (x < left || x > left + width || y < top || y > top + height) return false;
  return (
    dx * dx + dy * dy <= radius * radius ||
    (x >= left + radius && x <= left + width - radius) ||
    (y >= top + radius && y <= top + height - radius)
  );
}

function rotatePoint([x, y], angle) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return [x * cos - y * sin, x * sin + y * cos];
}

function pointInPolygon(x, y, points) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
    const [xi, yi] = points[i];
    const [xj, yj] = points[j];
    const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

const BASE_PETAL = [
  [0, -0.84],
  [0.34, -0.29],
  [0, -0.075],
  [-0.34, -0.29],
];
const PETALS = [
  { color: '#3ddc97', points: BASE_PETAL },
  { color: '#ff4f6d', points: BASE_PETAL.map((p) => rotatePoint(p, Math.PI / 2)) },
  { color: '#4f93ff', points: BASE_PETAL.map((p) => rotatePoint(p, Math.PI)) },
  { color: '#ffc354', points: BASE_PETAL.map((p) => rotatePoint(p, -Math.PI / 2)) },
];
const HALO_PETAL = BASE_PETAL.map(([x, y]) => [x * 1.18, y * 1.18]);

const BG_CENTER = hexToRgb('#13213f');
const BG_MID = hexToRgb('#081021');
const BG_EDGE = hexToRgb('#03060d');
const HALO = hexToRgb('#0a1020');
const HUB = hexToRgb('#050912');
const RING = hexToRgb('#eef4ff');
const DOT = hexToRgb('#9dc4ff');

function sample(x, y, maskable) {
  // x, y normalized to [-1, 1]
  const radius = Math.sqrt(x * x + y * y);
  const t = Math.min(1, radius / 1.42);
  let bg =
    t < 0.5 ? mix(BG_CENTER, BG_MID, t / 0.5) : mix(BG_MID, BG_EDGE, (t - 0.5) / 0.5);
  // subtle radial glow
  const glow = Math.max(0, 1 - radius / 0.95) ** 2 * 0.22;
  bg = mix(bg, [90, 140, 255], glow);

  const scale = maskable ? 0.72 : 0.94;
  const ex = x / scale;
  const ey = y / scale;

  let color = null;

  if (pointInPolygon(ex, ey, HALO_PETAL)) {
    color = HALO;
  }
  for (const petal of PETALS) {
    if (pointInPolygon(ex, ey, petal.points)) {
      const petalRgb = hexToRgb(petal.color);
      const dotRadius = Math.sqrt(ex * ex + ey * ey);
      const sheen = Math.max(0, 1 - dotRadius / 0.85) * 0.22;
      color = mix(petalRgb, [255, 255, 255], sheen);
    }
  }
  const centerRadius = Math.sqrt(ex * ex + ey * ey);
  if (centerRadius < 0.255) color = HUB;
  if (centerRadius >= 0.255 && centerRadius < 0.31) color = RING;
  if (centerRadius < 0.105) color = DOT;

  const finalColor = color ?? bg;
  return finalColor;
}

function renderIcon(size, { maskable = false, opaque = false } = {}) {
  const rgba = Buffer.alloc(size * size * 4);
  const supersample = 2;
  const samples = supersample * supersample;
  const cornerRadius = maskable || opaque ? 0 : size * 0.225;

  for (let py = 0; py < size; py += 1) {
    for (let px = 0; px < size; px += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let sy = 0; sy < supersample; sy += 1) {
        for (let sx = 0; sx < supersample; sx += 1) {
          const fx = px + (sx + 0.5) / supersample;
          const fy = py + (sy + 0.5) / supersample;
          const inside =
            opaque || maskable
              ? true
              : inRoundedRect(fx, fy, 0, 0, size, size, cornerRadius);
          if (!inside) continue;
          const nx = (fx / size) * 2 - 1;
          const ny = (fy / size) * 2 - 1;
          const [cr, cg, cb] = sample(nx, ny, maskable);
          r += cr;
          g += cg;
          b += cb;
          a += 255;
        }
      }
      const index = (py * size + px) * 4;
      rgba[index] = Math.round(r / samples);
      rgba[index + 1] = Math.round(g / samples);
      rgba[index + 2] = Math.round(b / samples);
      rgba[index + 3] = Math.round(a / samples);
    }
  }
  return encodePng(size, size, rgba);
}

const targets = [
  { file: 'icon-192.png', size: 192, options: {} },
  { file: 'icon-512.png', size: 512, options: {} },
  { file: 'maskable-512.png', size: 512, options: { maskable: true } },
  { file: 'apple-touch-icon.png', size: 180, options: { opaque: true } },
];

for (const target of targets) {
  const png = renderIcon(target.size, target.options);
  fs.writeFileSync(path.join(outDir, target.file), png);
  console.log(
    `generated icons/${target.file} (${target.size}x${target.size}, ${png.length} bytes)`,
  );
}
