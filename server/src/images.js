// Checks uploads by content and removes metadata (photos often carry GPS coordinates).
// Keeps only what is needed to draw the picture; anything after the image end is dropped.
const PNG_SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const bad = () => { throw Object.assign(new Error('Upload a valid JPEG, PNG or WebP image'), { status: 400, expose: true }); };

function jpeg(b) {
  const out = [b.subarray(0, 2)];
  let i = 2, scanned = false;
  while (i + 1 < b.length) {
    if (b[i] !== 0xff) bad();
    const m = b[i + 1];
    if (m === 0xff) { i++; continue; }
    if (m === 0xd9) { if (!scanned) bad(); out.push(b.subarray(i, i + 2)); return Buffer.concat(out); }
    if (i + 4 > b.length) bad();
    const len = b.readUInt16BE(i + 2);
    let end = i + 2 + len;
    if (len < 2 || end > b.length) bad();
    if (m === 0xda) { // skip the compressed data that follows a scan header
      scanned = true;
      while (end + 1 < b.length && !(b[end] === 0xff && b[end + 1] !== 0 && !(b[end + 1] >= 0xd0 && b[end + 1] <= 0xd7))) end++;
    }
    // drop APP1–APP15 (EXIF, XMP, etc.) and comments; keep APP0 (JFIF) and Adobe APP14 (colour)
    if (!((m >= 0xe1 && m <= 0xef && m !== 0xee) || m === 0xfe)) out.push(b.subarray(i, end));
    i = end;
  }
  bad();
}

function png(b) {
  const keep = new Set(['IHDR', 'PLTE', 'IDAT', 'IEND', 'tRNS', 'gAMA', 'cHRM', 'sRGB']);
  const out = [PNG_SIG];
  let i = 8, data = false;
  while (i + 12 <= b.length) {
    const end = i + 12 + b.readUInt32BE(i), type = b.toString('latin1', i + 4, i + 8);
    if (end > b.length || (i === 8 && type !== 'IHDR')) bad();
    if (keep.has(type)) out.push(b.subarray(i, end));
    if (type === 'IDAT') data = true;
    if (type === 'IEND') { if (!data) bad(); return Buffer.concat(out); }
    i = end;
  }
  bad();
}

function webp(b) {
  const size = b.readUInt32LE(4) + 8;
  if (size > b.length) bad();
  const keep = new Set(['VP8 ', 'VP8L', 'VP8X', 'ALPH', 'ANIM', 'ANMF']);
  const chunks = [];
  let i = 12, data = false;
  while (i + 8 <= size) {
    const n = b.readUInt32LE(i + 4), end = i + 8 + n + (n & 1), type = b.toString('latin1', i, i + 4);
    if (end > size) bad();
    if (keep.has(type)) {
      const chunk = Buffer.from(b.subarray(i, end));
      if (type === 'VP8X') chunk[8] &= ~0x2c; // clear the ICC, EXIF and XMP flags
      chunks.push(chunk);
    }
    if (['VP8 ', 'VP8L', 'ANMF'].includes(type)) data = true;
    i = end;
  }
  if (!data) bad();
  const body = Buffer.concat([Buffer.from('WEBP'), ...chunks]);
  const head = Buffer.alloc(8); head.write('RIFF'); head.writeUInt32LE(body.length, 4);
  return Buffer.concat([head, body]);
}

export function cleanImage(b) {
  if (!Buffer.isBuffer(b) || b.length < 16) bad();
  if (b[0] === 0xff && b[1] === 0xd8) return { type: 'image/jpeg', data: jpeg(b) };
  if (b.subarray(0, 8).equals(PNG_SIG)) return { type: 'image/png', data: png(b) };
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return { type: 'image/webp', data: webp(b) };
  bad();
}
