import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ICONS_DIR = path.resolve(process.cwd(), 'public/icons');
fs.mkdirSync(ICONS_DIR, { recursive: true });

// CRC32 table for valid PNG chunks
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter: None
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

// Exact wave path from src/popup/popup.html (512x512 viewBox)
const WAVE_PATH_D =
  'M458.01 375.75C458.03 376.89 457.78 378.18 457.38 379.25C456.92 380.47 455.97 382.08 455.25 383.08C454.68 383.88 453.9 384.71 453.08 385.25C452 385.96 450.27 387.07 448.75 387.33C447.07 387.63 444.8 387.39 443 387.01C440 386.37 434.73 384.38 430.75 383.5C426.96 382.66 422.63 381.88 418.75 381.67C413.17 381.36 404.11 381.17 397.25 381.67C390.8 382.13 383.6 383.4 377.25 384.67C365.83 386.95 340.5 393.19 328.75 395.33C321.79 396.6 313.54 397.22 306.75 397.5C300.75 397.75 293.96 397.59 288 397.01C282.5 396.47 275.5 395.01 271 394.01C267.74 393.28 264.14 392.14 261 391.01C256.83 389.51 250.73 387.09 246 385.01C240.37 382.53 232.71 378.53 227.25 376.13C222.84 374.2 217.81 372.15 213.25 370.63C208.25 368.95 202.45 367.2 197.25 366.09C192.03 364.97 186.08 364.01 180.75 363.67C174.42 363.26 164.83 363.5 159.25 363.67C155.4 363.78 151.07 364.14 147.25 364.67C141.25 365.5 130.31 367.15 123.25 368.67C117.28 369.95 110.67 371.84 104.88 373.75C95.46 376.86 74.06 385.12 66.75 387.33C64.99 387.87 62.29 387.23 61 387.01C60.29 386.89 59.53 386.48 59 386.01C57.91 385.05 55.48 382.88 54.5 381.25C53.64 379.83 53.16 377.92 53.08 376.26C53 374.38 53.51 371.54 53.99 370C54.34 368.9 55.18 367.81 55.99 367C57.83 365.16 62.01 361.43 65 358.99C68.32 356.28 72.26 353.15 75.92 350.75C81.25 347.25 90.67 341.49 97 337.99C102.26 335.08 109.06 331.96 113.87 329.75C117.66 328.02 121.99 326.23 125.87 324.75C130.71 322.92 137.71 320.42 142.87 318.75C147.31 317.32 152.35 315.85 156.87 314.75C163.77 313.07 175.42 310.28 184.25 308.67C193.15 307.05 203.24 305.52 212.25 304.67C223.08 303.64 239.5 302.83 249.25 302.5C256.13 302.26 264.33 302.47 270.75 302.67C276.2 302.83 282.32 303.17 287.75 303.67C294.83 304.31 305.14 305.27 313.25 306.54C323.13 308.1 338.88 311.25 347 312.99C351.86 314.03 357.24 315.57 362 316.99C367.38 318.6 373.8 320.62 379.25 322.62C385.58 324.96 393.54 328.1 400 330.99C405.88 333.63 412.38 336.85 418 339.99C423.27 342.94 429.34 346.83 434 349.99C437.97 352.69 442.5 356.16 446 358.99C449 361.42 453.13 365.02 455.01 367C455.99 368.04 456.78 369.52 457.25 370.87C457.75 372.33 457.99 374.35 458.01 375.75Z';

function parseWavePolygon(d, stepsPerCurve = 12) {
  const tokens = d.match(/[MCZ]|-?\d+(?:\.\d+)?/g);
  const pts = [];
  let i = 0;
  let cx = 0;
  let cy = 0;

  while (i < tokens.length) {
    const cmd = tokens[i++];
    if (cmd === 'M') {
      cx = Number(tokens[i++]);
      cy = Number(tokens[i++]);
      pts.push([cx, cy]);
    } else if (cmd === 'C') {
      const x1 = Number(tokens[i++]);
      const y1 = Number(tokens[i++]);
      const x2 = Number(tokens[i++]);
      const y2 = Number(tokens[i++]);
      const x3 = Number(tokens[i++]);
      const y3 = Number(tokens[i++]);
      for (let s = 1; s <= stepsPerCurve; s++) {
        const t = s / stepsPerCurve;
        const mt = 1 - t;
        const x =
          mt * mt * mt * cx +
          3 * mt * mt * t * x1 +
          3 * mt * t * t * x2 +
          t * t * t * x3;
        const y =
          mt * mt * mt * cy +
          3 * mt * mt * t * y1 +
          3 * mt * t * t * y2 +
          t * t * t * y3;
        pts.push([x, y]);
      }
      cx = x3;
      cy = y3;
    }
  }
  return pts;
}

const WAVE_POLYGON = parseWavePolygon(WAVE_PATH_D);

// Precompute bounding box for fast rejection
let waveMinX = Infinity;
let waveMaxX = -Infinity;
let waveMinY = Infinity;
let waveMaxY = -Infinity;
for (const [x, y] of WAVE_POLYGON) {
  if (x < waveMinX) waveMinX = x;
  if (x > waveMaxX) waveMaxX = x;
  if (y < waveMinY) waveMinY = y;
  if (y > waveMaxY) waveMaxY = y;
}

function pointInWave(px, py) {
  if (px < waveMinX || px > waveMaxX || py < waveMinY || py > waveMaxY) {
    return false;
  }
  let inside = false;
  const n = WAVE_POLYGON.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const [xi, yi] = WAVE_POLYGON[i];
    const [xj, yj] = WAVE_POLYGON[j];
    const intersects =
      yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

// Distance from point (px, py) to line segment (x1, y1)-(x2, y2)
function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

// Exact clipPath arc: M0 0H512V353.22A480 480 0 0 0 0 353.22Z
// Circle of radius 480 passing through (0, 353.22) and (512, 353.22)
const CLIP_R = 480;
const CLIP_CX = 256;
const CLIP_CY = 353.22 + Math.sqrt(CLIP_R * CLIP_R - 256 * 256);

const WHEEL_SPOKES = [
  [82, 272.25, 430, 272.25],
  [256, 96.25, 256, 272.25],
  [133.85, 150.1, 256, 272.25],
  [378.15, 150.1, 256, 272.25],
];

function pointInWheel(vx, vy, strokeScale = 1) {
  // Check clipPath
  if (vy > 353.22 || Math.hypot(vx - CLIP_CX, vy - CLIP_CY) <= CLIP_R) {
    return false;
  }
  // Ring: cx=256, cy=272.25, r=126.25, stroke-width=32
  const ringDist = Math.abs(Math.hypot(vx - 256, vy - 272.25) - 126.25);
  if (ringDist <= 16 * strokeScale) return true;

  // Spokes: stroke-width=30.25 with round caps
  const spokeHalf = 15.125 * strokeScale;
  for (const [x1, y1, x2, y2] of WHEEL_SPOKES) {
    if (distToSegment(vx, vy, x1, y1, x2, y2) <= spokeHalf) return true;
  }
  return false;
}

/**
 * Renders the latest Helm logo (golden rising helm wheel + dark navy wave on a
 * crisp white rounded-square badge) at exact pixel dimensions (16, 48, 128).
 */
function renderHelmIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const ss = size <= 16 ? 8 : size <= 48 ? 6 : 4; // supersampling grid per axis
  const invSamples = 1 / (ss * ss);

  // Badge geometry in normalized [0, 1] space
  const pad = 0.025;
  const half = 0.5 - pad;
  const cornerR = 0.22;
  const borderWidth = size <= 16 ? 0.035 : 0.018;

  // Slightly boost stroke at 16px so the wheel spokes stay crisp and legible
  const strokeScale = size <= 16 ? 1.12 : 1.0;

  // Map normalized [0, 1] into SVG viewBox [0, 512] with optical centering
  // Logo content spans roughly x:[53..458] (center 255.5), y:[81..398] (center 239.5)
  const logoZoom = size <= 16 ? 1.04 : 0.96;
  const viewOffsetY = -16.5; // vertically center the rising wheel + wave

  // Colors matching the Helm brand & popup logo
  const BG_R = 255, BG_G = 255, BG_B = 255;       // #ffffff
  const BORDER_R = 214, BORDER_G = 211, BORDER_B = 209; // #d6d3d1 subtle stone border
  const GOLD_R = 224, GOLD_G = 161, GOLD_B = 27;  // #e0a11b
  const WAVE_R = 30, WAVE_G = 41, WAVE_B = 59;    // #1e293b

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let accR = 0;
      let accG = 0;
      let accB = 0;
      let accA = 0;

      for (let sy = 0; sy < ss; sy++) {
        const ny = (y + (sy + 0.5) / ss) / size;
        const vy = 256 + ((ny - 0.5) / logoZoom) * 512 + viewOffsetY;

        for (let sx = 0; sx < ss; sx++) {
          const nx = (x + (sx + 0.5) / ss) / size;

          // Signed distance to rounded-square badge
          const qx = Math.abs(nx - 0.5) - (half - cornerR);
          const qy = Math.abs(ny - 0.5) - (half - cornerR);
          const sdf =
            Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) +
            Math.min(Math.max(qx, qy), 0) -
            cornerR;

          if (sdf > 0) {
            // Outside badge (transparent)
            continue;
          }

          const vx = 256 + ((nx - 0.5) / logoZoom) * 512;

          let r = BG_R;
          let g = BG_G;
          let b = BG_B;

          if (sdf > -borderWidth) {
            r = BORDER_R;
            g = BORDER_G;
            b = BORDER_B;
          } else if (pointInWave(vx, vy)) {
            r = WAVE_R;
            g = WAVE_G;
            b = WAVE_B;
          } else if (pointInWheel(vx, vy, strokeScale)) {
            r = GOLD_R;
            g = GOLD_G;
            b = GOLD_B;
          }

          accR += r;
          accG += g;
          accB += b;
          accA += 255;
        }
      }

      const idx = (y * size + x) * 4;
      if (accA > 0) {
        // Un-premultiply RGB by sample alpha coverage
        const cov = accA / 255;
        rgba[idx] = Math.round(accR / cov);
        rgba[idx + 1] = Math.round(accG / cov);
        rgba[idx + 2] = Math.round(accB / cov);
        rgba[idx + 3] = Math.round(accA * invSamples);
      }
    }
  }

  return encodePng(size, size, rgba);
}

for (const size of [16, 48, 128]) {
  const png = renderHelmIcon(size);
  const outPath = path.join(ICONS_DIR, `icon-${size}.png`);
  fs.writeFileSync(outPath, png);
  console.log(`Generated ${outPath} (${png.length} bytes)`);
}
