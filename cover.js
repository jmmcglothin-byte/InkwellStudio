// Stores a picture inside an MP4 as its cover art, which Windows and other players show as the preview.
// The sound and picture of the video are copied exactly as they are.
const fs = require('fs'); const { pipeline } = require('stream/promises');
const box = (type, ...parts) => { const b = Buffer.concat(parts), h = Buffer.alloc(8); h.writeUInt32BE(b.length + 8, 0); h.write(type, 4, 'latin1'); return Buffer.concat([h, b]); };
function kids(b, from = 0) {
  const out = []; let i = from;
  while (i + 8 <= b.length) { let size = b.readUInt32BE(i), head = 8; const type = b.toString('latin1', i + 4, i + 8); if (size === 1) { size = Number(b.readBigUInt64BE(i + 8)); head = 16; } else if (size === 0) size = b.length - i; if (size < head || i + size > b.length) { if (b.subarray(i).every(x => x === 0)) break; throw new Error('damaged'); } out.push({ type, body: b.subarray(i + head, i + size), whole: b.subarray(i, i + size) }); i += size; }
  return out;
}
const hdlr = box('hdlr', Buffer.from([0, 0, 0, 0, 0, 0, 0, 0]), Buffer.from('mdirappl', 'latin1'), Buffer.alloc(9));
function newMoov(moov, jpg) {
  const data = Buffer.alloc(8); data.writeUInt32BE(13, 0); const covr = box('covr', box('data', data, jpg)), top = kids(moov); let udta = top.find(x => x.type === 'udta'), inside = udta ? kids(udta.body) : [], meta = inside.find(x => x.type === 'meta'), parts = null;
  if (meta && meta.body.length > 4 && meta.body.readUInt32BE(0) === 0) { const m = kids(meta.body, 4), h = m.find(x => x.type === 'hdlr'); if (h && h.body.toString('latin1', 8, 12) === 'mdir') { const ilst = m.find(x => x.type === 'ilst'), items = ilst ? kids(ilst.body).filter(x => x.type !== 'covr').map(x => x.whole) : []; parts = [...m.filter(x => !['ilst', 'free'].includes(x.type)).map(x => x.whole), box('ilst', ...items, covr)]; } }
  if (!parts) parts = [hdlr, box('ilst', covr)];
  const u = box('udta', ...inside.filter(x => x.type !== 'meta').map(x => x.whole), box('meta', Buffer.alloc(4), ...parts)); return [...top.filter(x => x.type !== 'udta').map(x => x.whole), u];
}
// When the index comes before the video data and changes length, every position it lists moves by the same amount.
function shift(b, after, by) {
  for (let i = 0; i + 8 <= b.length;) {
    const size = b.readUInt32BE(i), type = b.toString('latin1', i + 4, i + 8); if (size < 8 || i + size > b.length) return;
    if (['trak', 'mdia', 'minf', 'stbl'].includes(type)) shift(b.subarray(i + 8, i + size), after, by);
    else if (type === 'stco') { const n = b.readUInt32BE(i + 12); for (let k = 0; k < n; k++) { const at = i + 16 + k * 4, v = b.readUInt32BE(at); if (v >= after) { if (v + by > 0xffffffff) throw new Error('too large'); b.writeUInt32BE(v + by, at); } } }
    else if (type === 'co64') { const n = b.readUInt32BE(i + 12); for (let k = 0; k < n; k++) { const at = i + 16 + k * 8, v = b.readBigUInt64BE(at); if (v >= BigInt(after)) b.writeBigUInt64BE(v + BigInt(by), at); } }
    i += size;
  }
}
async function addCover(from, to, jpg) {
  if (jpg.readUInt16BE(0) !== 0xffd8) throw new Error('not a JPEG'); const fd = fs.openSync(from, 'r'), size = fs.fstatSync(fd).size; let at = 0, moov = null;
  try {
    const h = Buffer.alloc(16);
    while (at + 8 <= size) { fs.readSync(fd, h, 0, 16, at); let n = h.readUInt32BE(0); const type = h.toString('latin1', 4, 8); if (n === 1) n = Number(h.readBigUInt64BE(8)); else if (n === 0) n = size - at; if (n < 8 || at + n > size) throw new Error('damaged'); if (type === 'moof') throw new Error('in fragments'); if (type === 'moov') { if (moov) throw new Error('unusual'); moov = { at, n }; } at += n; }
    if (!moov || moov.n > 64e6) throw new Error('no index'); const raw = Buffer.alloc(moov.n); fs.readSync(fd, raw, 0, moov.n, moov.at); if (raw.readUInt32BE(0) !== moov.n) throw new Error('unusual');
    const fresh = Buffer.from(box('moov', ...newMoov(raw.subarray(8), jpg))), end = moov.at + moov.n; shift(fresh.subarray(8), end, fresh.length - moov.n);
    const out = fs.createWriteStream(to, { flags: 'wx' }); if (moov.at) await pipeline(fs.createReadStream(from, { start: 0, end: moov.at - 1 }), out, { end: false }); await new Promise((ok, no) => out.write(fresh, e => e ? no(e) : ok())); if (end < size) await pipeline(fs.createReadStream(from, { start: end }), out); else await new Promise((ok, no) => out.end(e => e ? no(e) : ok()));
    if (fs.statSync(to).size !== size - moov.n + fresh.length) throw new Error('incomplete');
  } finally { fs.closeSync(fd); }
}
module.exports = { addCover };
