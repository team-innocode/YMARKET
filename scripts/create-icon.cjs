const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const size = 256;
const pixels = Buffer.alloc(size * size * 4);
const setPixel = (x, y, r, g, b, a = 255) => {
  if (x < 0 || y < 0 || x >= size || y >= size) return;
  const i = (y * size + x) * 4;
  pixels[i] = r; pixels[i + 1] = g; pixels[i + 2] = b; pixels[i + 3] = a;
};

for (let y = 0; y < size; y++) {
  for (let x = 0; x < size; x++) {
    const dx = x - 128, dy = y - 128;
    const radius = Math.sqrt(dx * dx + dy * dy);
    if (radius <= 118) setPixel(x, y, 34, 34, 34);
    else setPixel(x, y, 0, 0, 0, 0);
  }
}

// عربة تسوق واضحة، حتى تظهر هوية المتجر في الاختصارات وملف التثبيت.
const orange = [195, 198, 187];
const green = [178, 183, 175];
const line = (x1, y1, x2, y2, width, color) => {
  const steps = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1));
  for (let i = 0; i <= steps; i++) {
    const t = steps ? i / steps : 0;
    const x = Math.round(x1 + (x2 - x1) * t);
    const y = Math.round(y1 + (y2 - y1) * t);
    for (let yy = -width; yy <= width; yy++) {
      for (let xx = -width; xx <= width; xx++) {
        if (xx * xx + yy * yy <= width * width) setPixel(x + xx, y + yy, ...color);
      }
    }
  }
};
line(62, 78, 88, 78, 8, orange);
line(88, 78, 105, 171, 8, orange);
line(105, 171, 191, 171, 8, orange);
line(100, 105, 195, 105, 8, orange);
line(105, 105, 116, 157, 8, orange);
line(195, 105, 181, 157, 8, orange);
line(116, 157, 181, 157, 8, orange);
for (const [x, y] of [[119, 194], [174, 194]]) {
  for (let yy = y - 12; yy <= y + 12; yy++) for (let xx = x - 12; xx <= x + 12; xx++) {
    if ((xx - x) ** 2 + (yy - y) ** 2 <= 12 ** 2) setPixel(xx, yy, ...green);
  }
}

const crc32 = (buffer) => {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  const out = Buffer.alloc(4);
  out.writeUInt32BE((crc ^ 0xffffffff) >>> 0);
  return out;
};
const chunk = (type, data) => {
  const t = Buffer.from(type);
  const length = Buffer.alloc(4); length.writeUInt32BE(data.length);
  return Buffer.concat([length, t, data, crc32(Buffer.concat([t, data]))]);
};
const rows = [];
for (let y = 0; y < size; y++) rows.push(Buffer.concat([Buffer.from([0]), pixels.subarray(y * size * 4, (y + 1) * size * 4)]));
const header = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
ihdr[8] = 8; ihdr[9] = 6;
const png = Buffer.concat([header, chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(Buffer.concat(rows), { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
const output = path.join(__dirname, "..", "assets", "icon.png");
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(output, png);
