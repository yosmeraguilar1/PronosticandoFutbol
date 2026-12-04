import zlib from 'zlib';

const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type: string, data: Buffer): Buffer {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

export function generateCuotaBasePng(size: number, maskable = false): Buffer {
  const raw = Buffer.alloc(size * (size * 4 + 1));

  const setPixel = (x: number, y: number, r: number, g: number, b: number, a = 255) => {
    if (x < 0 || x >= size || y < 0 || y >= size) return;
    const rowStart = y * (size * 4 + 1);
    const offset = rowStart + 1 + x * 4;
    raw[offset] = r;
    raw[offset + 1] = g;
    raw[offset + 2] = b;
    raw[offset + 3] = a;
  };

  // Fill background (#0B111A)
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0; // filter type 0
    for (let x = 0; x < size; x++) {
      setPixel(x, y, 11, 17, 26, 255);
    }
  }

  const pad = maskable ? 0.16 : 0.08;
  const innerMin = Math.round(size * pad);
  const innerMax = Math.round(size * (1 - pad));
  const cornerR = Math.round(size * 0.12);

  // Inner surface (#111827) with subtle border (#1E293B)
  for (let y = innerMin; y < innerMax; y++) {
    for (let x = innerMin; x < innerMax; x++) {
      const dx = Math.max(innerMin + cornerR - x, 0, x - (innerMax - cornerR));
      const dy = Math.max(innerMin + cornerR - y, 0, y - (innerMax - cornerR));
      const dist = Math.hypot(dx, dy);
      if (dist <= cornerR) {
        const isBorder = dist > cornerR - Math.max(2, Math.round(size * 0.015));
        if (isBorder) {
          setPixel(x, y, 30, 41, 59, 255);
        } else {
          setPixel(x, y, 17, 24, 39, 255);
        }
      }
    }
  }

  // Draw 4 analytical bar columns inside safe area
  const bars = [
    { xFrac: 0.28, hFrac: 0.24, r: 56, g: 189, b: 248 },
    { xFrac: 0.42, hFrac: 0.36, r: 56, g: 189, b: 248 },
    { xFrac: 0.56, hFrac: 0.29, r: 56, g: 189, b: 248 },
    { xFrac: 0.70, hFrac: 0.45, r: 16, g: 185, b: 129 },
  ];

  const baseScale = maskable ? 0.8 : 1.0;
  const baselineY = Math.round(size * (0.5 + 0.22 * baseScale));
  const barWidth = Math.max(4, Math.round(size * 0.075 * baseScale));

  for (const bar of bars) {
    const cx = Math.round(size * (0.5 + (bar.xFrac - 0.5) * baseScale));
    const bh = Math.round(size * bar.hFrac * baseScale);
    const x0 = cx - Math.floor(barWidth / 2);
    const x1 = cx + Math.ceil(barWidth / 2);
    const y0 = baselineY - bh;

    for (let y = y0; y <= baselineY; y++) {
      for (let x = x0; x <= x1; x++) {
        setPixel(x, y, bar.r, bar.g, bar.b, 255);
      }
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(raw);
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}
