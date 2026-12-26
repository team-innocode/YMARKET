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
    if (radius <= 118) setPixel(x, y, 24, 42, 56);
    else setPixel(x, y, 0, 0, 0, 0);
  }
}

// هندسة حرف «ي» بشكل واضح حتى في أحجام الأيقونة الصغيرة.
for (let y = 62; y < 188; y++) {
  for (let x = 58; x < 198; x++) {
    const left = Math.abs(x - (128 - (y - 62) * 0.47)) < 13;
    const right = Math.abs(x - (128 + (y - 62) * 0.47)) < 13;
    const stem = y > 120 && Math.abs(x - 128) < 13;
    if (left || right || stem) setPixel(x, y, 238, 185, 74);
  }
}
for (let x = 77; x < 180; x++) {
  for (let y = 178; y < 193; y++) setPixel(x, y, 111, 190, 132);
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
