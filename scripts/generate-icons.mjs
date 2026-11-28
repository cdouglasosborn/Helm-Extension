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

/**
 * Renders the Helm nautical wheel / compass icon at exact pixel dimensions (16, 48, 128).
 */
function renderHelmIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const cx = (size - 1) / 2;
  const cy = (size - 1) / 2;
  const rOuter = size * 0.46;
  const cornerR = size * 0.24;

  const setPixel = (x, y, r, g, b, a) => {
    const idx = (y * size + x) * 4;
    const alpha = a / 255;
    const inv = 1 - alpha;
    rgba[idx] = Math.round(r * alpha + rgba[idx] * inv);
    rgba[idx + 1] = Math.round(g * alpha + rgba[idx + 1] * inv);
    rgba[idx + 2] = Math.round(b * alpha + rgba[idx + 2] * inv);
    rgba[idx + 3] = Math.min(255, Math.round(a + rgba[idx + 3] * inv));
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Rounded square background (violet-indigo gradient)
      const dxRect = Math.max(Math.abs(x - cx) - (size * 0.48 - cornerR), 0);
      const dyRect = Math.max(Math.abs(y - cy) - (size * 0.48 - cornerR), 0);
      const distCorner = Math.hypot(dxRect, dyRect);
      if (distCorner <= cornerR + 0.6) {
        const edgeAlpha = distCorner <= cornerR - 0.5 ? 255 : Math.max(0, Math.round((cornerR + 0.6 - distCorner) * 230));
        const t = (x + y) / (2 * size);
        // Gradient from #7c3aed (124, 58, 237) to #4f46e5 (79, 70, 229)
        const r = Math.round(124 * (1 - t) + 79 * t);
        const g = Math.round(58 * (1 - t) + 70 * t);
        const b = Math.round(237 * (1 - t) + 229 * t);
        setPixel(x, y, r, g, b, edgeAlpha);
      }

      // Inner white Helm wheel ring + spokes + golden center dot
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.hypot(dx, dy);
      const ringRadius = rOuter * 0.62;
      const ringHalfWidth = Math.max(0.85, size * 0.065);

      if (Math.abs(dist - ringRadius) <= ringHalfWidth) {
        setPixel(x, y, 255, 255, 255, 245);
      }

      // 8 spokes (horizontal, vertical, diagonal)
      if (dist <= rOuter * 0.84 && dist >= rOuter * 0.16) {
        const angle = Math.atan2(dy, dx);
        const spokeAngle = Math.abs(((angle + Math.PI) % (Math.PI / 4)) - Math.PI / 8);
        const distToSpoke = Math.abs(Math.sin(Math.PI / 8 - spokeAngle)) * dist;
        const spokeHalf = Math.max(0.65, size * 0.042);
        if (distToSpoke <= spokeHalf) {
          setPixel(x, y, 255, 255, 255, 235);
        }
      }

      // Center golden Pip hub (#FBBF24)
      if (dist <= rOuter * 0.24) {
        setPixel(x, y, 251, 191, 36, 255);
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
