/* Cuts the layers out of finished art, away from the page so nothing freezes.
   ChatGPT's background picture shows what is behind an object, so the difference between the two pictures is the object.
   A loose outline from Claude keeps its shadow, reflection and light out of the cut-out. */
importScripts('/lib/opencv.js');
let ready; const start = () => ready ||= (async () => { let c = self.cv; if (c instanceof Promise) c = await c; else if (!c.Mat) await new Promise(r => c.onRuntimeInitialized = r); self.cv = c; })();
onmessage = async e => { const { id, job, data } = e.data; try { await start(); const r = JOBS[job](data); postMessage({ id, result: r.out }, r.move || []); } catch (x) { postMessage({ id, error: typeof x === 'number' ? 'The cut-out ran out of memory.' : x.message || String(x) }); } };
// The library can move its memory whenever something new is made, so anything read later is copied first.
const own = m => m.data.slice(), own32 = m => m.data32F.slice();
// Everything made inside one job is released when it ends.
let bin = []; const M = m => (bin.push(m), m), free = () => { for (const m of bin) try { m.delete(); } catch {} bin = []; };
// Lets go of everything a step made, apart from what it hands back. Big pictures would fill the memory otherwise.
const scope = f => (...a) => { const was = bin; bin = []; let out; try { out = f(...a); } finally { const keep = new Set(out && !out.delete ? Object.values(out) : [out]), mine = bin; bin = was; for (const m of mine) if (keep.has(m)) bin.push(m); else try { m.delete(); } catch {} } return out; };
const mat = (h, w, t, v) => M(v === undefined ? new cv.Mat(h, w, t) : new cv.Mat(h, w, t, new cv.Scalar(...[].concat(v)))), odd = n => { n = Math.max(1, Math.round(n)); return n | 1; };
const K = n => M(cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(odd(n), odd(n)))), blur = (a, s) => { const o = M(new cv.Mat()); cv.GaussianBlur(a, o, new cv.Size(0, 0), s, s, cv.BORDER_REPLICATE); return o; };
const f32 = a => { const o = M(new cv.Mat()); a.convertTo(o, cv.CV_32F); return o; }, u8 = (a, k = 1) => { const o = M(new cv.Mat()); a.convertTo(o, cv.CV_8U, k); return o; };
const resize = (a, w, h, i = cv.INTER_LINEAR) => { const o = M(new cv.Mat()); cv.resize(a, o, new cv.Size(w, h), 0, 0, i); return o; };
function morph_(a, op, n) { const p = Math.ceil(n), b = M(new cv.Mat()), o = M(new cv.Mat()); cv.copyMakeBorder(a, b, p, p, p, p, cv.BORDER_REPLICATE); cv.morphologyEx(b, o, op, K(n)); const r = M(o.roi(new cv.Rect(p, p, a.cols, a.rows))), c = M(new cv.Mat()); r.copyTo(c); return c; }
const morph = scope(morph_), fill = scope(fill_), biggest = scope(biggest_), difference = scope(difference_), outline = scope(outline_), snap = scope(snap_), guess = scope(guess_), cut = scope(cut_), plate = scope(plate_), clean = scope(clean_);
const dilate = (a, n) => morph(a, cv.MORPH_DILATE, n), erode = (a, n) => morph(a, cv.MORPH_ERODE, n);
const each = (n, f) => { for (let i = 0; i < n; i++) f(i); };
// Holes that can't be reached from the edge of the picture belong to the object.
function fill_(a) { const h = a.rows, w = a.cols, b = mat(h + 2, w + 2, cv.CV_8U, 0), r = M(b.roi(new cv.Rect(1, 1, w, h))); a.copyTo(r); const m = mat(h + 4, w + 4, cv.CV_8U, 0); cv.floodFill(b, m, new cv.Point(0, 0), new cv.Scalar(7)); const c = M(new cv.Mat()); r.copyTo(c); const d = c.data; each(d.length, i => d[i] = d[i] === 7 ? 0 : 1); return c; }
function biggest_(a, share, floor = 0) { const l = M(new cv.Mat()), s = M(new cv.Mat()), c = M(new cv.Mat()), n = cv.connectedComponentsWithStats(a, l, s, c); let top = 1; for (let i = 1; i < n; i++) top = Math.max(top, s.intAt(i, 4)); const ok = Array.from({ length: n }, (_, i) => i > 0 && s.intAt(i, 4) > Math.max(top * share, floor)), o = mat(a.rows, a.cols, cv.CV_8U, 0), d = o.data, L = l.data32S; each(d.length, i => d[i] = ok[L[i]] ? 1 : 0); return o; }
const rgb = (im, w, h) => { const a = M(cv.matFromImageData(im)), b = M(new cv.Mat()); cv.cvtColor(a, b, cv.COLOR_RGBA2RGB); return b.cols === w && b.rows === h ? b : resize(b, w, h, cv.INTER_AREA); };

// How much each point really differs, after allowing for a slow change of tone and a shift of up to 3 pixels.
function difference_(F, B) {
  const w = F.cols, h = F.rows, n = w * h, f = f32(F), b = f32(B), f3 = own32(blur(f, 3)), b3 = own32(blur(b, 3)), d0 = new Float32Array(n); each(n, i => { const j = i * 3; d0[i] = Math.max(Math.abs(f3[j] - b3[j]), Math.abs(f3[j + 1] - b3[j + 1]), Math.abs(f3[j + 2] - b3[j + 2])); });
  const some = []; for (let i = 0; i < n; i += 37) some.push(d0[i]); some.sort((x, y) => x - y); const lim = some[Math.floor(some.length * .45)] + 6, ok = mat(h, w, cv.CV_32F), D = mat(h, w, cv.CV_32FC3), od = ok.data32F, dd = D.data32F, fd = own32(f), bd = own32(b);
  each(n, i => { const k = od[i] = d0[i] < lim ? 1 : 0, j = i * 3; dd[j] = (fd[j] - bd[j]) * k; dd[j + 1] = (fd[j + 1] - bd[j + 1]) * k; dd[j + 2] = (fd[j + 2] - bd[j + 2]) * k; });
  const qw = w >> 3, qh = h >> 3, s = qw / 9, w8 = own32(blur(resize(ok, qw, qh, cv.INTER_AREA), s)), dr = blur(resize(D, qw, qh, cv.INTER_AREA), s), r = dr.data32F; each(qw * qh, i => { for (let c = 0; c < 3; c++) r[i * 3 + c] /= w8[i] + .03; }); const back = own32(resize(dr, w, h)), bw = b.data32F; each(n * 3, i => bw[i] += back[i]);
  const a = own32(blur(f, 1)), q = own32(blur(b, 1)), out = mat(h, w, cv.CV_32F, 1e9), o = out.data32F;
  for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) { if (x * x + y * y > 10) continue; for (let v = 0; v < h; v++) { const v2 = Math.min(h - 1, Math.max(0, v + y)) * w; for (let u = 0; u < w; u++) { const i = v * w + u; if (o[i] < 3) continue; const j = i * 3, k = (v2 + Math.min(w - 1, Math.max(0, u + x))) * 3, m = Math.max(Math.abs(a[j] - q[k]), Math.abs(a[j + 1] - q[k + 1]), Math.abs(a[j + 2] - q[k + 2])); if (m < o[i]) o[i] = m; } } }
  return { d: out, fixed: b };
}
const over = (d, t) => { const o = mat(d.rows, d.cols, cv.CV_8U), a = d.data32F, b = o.data; each(b.length, i => b[i] = a[i] > t ? 1 : 0); return o; };
function outline_(polys, w, h) { const m = mat(h, w, cv.CV_8U, 0); for (const p of polys) { if (p.length < 3) continue; const t = M(cv.matFromArray(p.length, 1, cv.CV_32SC2, p.flatMap(([x, y]) => [Math.round(x * w), Math.round(y * h)]))), v = M(new cv.MatVector()); v.push_back(t); cv.fillPoly(m, v, new cv.Scalar(1)); } return m; }
function snap_(F, g, rounds) { const a = M(new cv.Mat()), b = M(new cv.Mat()); cv.grabCut(F, g, new cv.Rect(0, 0, 1, 1), a, b, rounds, cv.GC_INIT_WITH_MASK); const o = mat(g.rows, g.cols, cv.CV_8U), x = g.data, y = o.data; each(y.length, i => y[i] = x[i] === 1 || x[i] === 3 ? 1 : 0); return o; }
// Without an outline: whatever clearly changed.
function guess_(F, d) { const w = F.cols, h = F.rows, u = w / 941; let k = morph(over(d, 9), cv.MORPH_OPEN, 3 * u); k = fill(morph(k, cv.MORPH_CLOSE, 17 * u)); k = morph(k, cv.MORPH_OPEN, 9 * u); return biggest(k, .06, .0015 * w * h); }
function cut_(F, B, polys) {
  const w = F.cols, h = F.rows, u = w / 941, { d, fixed } = difference(F, B); let P = polys?.length ? outline(polys, w, h) : guess(F, d); if (!cv.countNonZero(P)) return null;
  const near = dilate(P, 62 * u), inn = erode(P, 50 * u); let k = over(d, 9), kd = k.data; const nd = own(near), id = own(inn); each(kd.length, i => { if (!nd[i]) kd[i] = 0; });
  k = morph(k, cv.MORPH_OPEN, 3 * u); kd = k.data; each(kd.length, i => { if (id[i]) kd[i] = 1; }); k = fill(morph(k, cv.MORPH_CLOSE, 15 * u)); kd = own(k);
  // A shadow, reflection or glow runs right up to the limit of the outline instead of stopping at an edge. There the colors decide.
  const e = own(erode(near, 9 * u)), lk = mat(h, w, cv.CV_8U, 0), ld = lk.data; each(ld.length, i => { if (kd[i] && nd[i] && !e[i]) ld[i] = 1; }); const leak = own(dilate(lk, 60 * u)), dd = own32(d), pd = own(P), g = mat(h, w, cv.CV_8U, 0), gd = g.data;
  each(gd.length, i => { const strip = nd[i] && !id[i]; gd[i] = kd[i] ? strip ? leak[i] && !pd[i] ? 2 : 3 : 1 : strip && dd[i] > 5 ? 2 : 0; }); const gc = own(snap(F, g, 4)), o = mat(h, w, cv.CV_8U), od = o.data; each(od.length, i => od[i] = leak[i] ? gc[i] : kd[i]);
  let m = biggest(fill(morph(morph(o, cv.MORPH_CLOSE, 7 * u), cv.MORPH_OPEN, 5 * u)), .03);
  // Loose hair and thin edges: fade by how different they are, but only where nothing leaks.
  const soft = own(blur(u8(m, 255), .8 * u)), reach = own(dilate(m, 26 * u)), md = own(m), wisps = own(biggest(over(d, 20), 0, 0)), joined = (() => { const t = mat(h, w, cv.CV_8U), q = t.data; each(q.length, i => q[i] = md[i] || wisps[i] && reach[i] && nd[i] && !leak[i] ? 1 : 0); const l = M(new cv.Mat()), s = M(new cv.Mat()), c = M(new cv.Mat()), n = cv.connectedComponentsWithStats(t, l, s, c), hit = new Uint8Array(n), L = l.data32S.slice(); each(L.length, i => { if (md[i]) hit[L[i]] = 1; }); return Uint8Array.from(L, x => x && hit[x] ? 1 : 0); })(), al = mat(h, w, cv.CV_8U), ad = al.data;
  each(ad.length, i => ad[i] = joined[i] && !md[i] ? Math.max(soft[i], Math.min(255, Math.max(0, (dd[i] - 18) / 34 * 255))) : soft[i]);
  return { al, fixed, share: cv.countNonZero(m) / (w * h) };
}
// The art with an object taken out, and the picture behind it matched in tone so the join doesn't show.
function plate_(F, B, al, u, grow = 9) {
  const w = F.cols, h = F.rows, hard = mat(h, w, cv.CV_8U), a = al.data, hd = hard.data; each(hd.length, i => hd[i] = a[i] > 4 ? 255 : 0); const hole = dilate(hard, grow * u), hs = own(blur(hole, 1.4 * u)), qw = w >> 2, qh = h >> 2, f = f32(F), b = f32(B), W = mat(h, w, cv.CV_32F), D = mat(h, w, cv.CV_32FC3), fd = own32(f), bd = own32(b), ho = own(hole);
  const wd = W.data32F, dd = D.data32F; each(wd.length, i => { const k = wd[i] = ho[i] ? 0 : 1, j = i * 3; for (let c = 0; c < 3; c++) dd[j + c] = (fd[j + c] - bd[j + c]) * k; }); const s = 6 * u, w4 = own32(blur(resize(W, qw, qh, cv.INTER_AREA), s)), dr = blur(resize(D, qw, qh, cv.INTER_AREA), s), r = dr.data32F; each(qw * qh, i => { for (let c = 0; c < 3; c++) r[i * 3 + c] /= w4[i] + .02; }); const back = own32(resize(dr, w, h)), src = own(F), o = mat(h, w, cv.CV_8UC3), od = o.data;
  each(w * h, i => { const k = hs[i] / 255, j = i * 3; for (let c = 0; c < 3; c++) od[j + c] = src[j + c] * (1 - k) + Math.min(255, Math.max(0, bd[j + c] + back[j + c])) * k + .5; }); return o;
}
// Half-clear hair still holds some of the old background. Take that color out.
function clean_(F, B, al) { const f = own(F), a = own(al), b = own32(B), o = M(F.clone()), d = o.data; each(a.length, i => { const k = a[i] / 255; if (k > .05 && k < .98) for (let c = 0; c < 3; c++) { const j = i * 3 + c; d[j] = Math.min(255, Math.max(0, b[j] + (f[j] - b[j]) / Math.max(k, .4))); } }); return o; }
const image = scope((m, w, h) => { const o = M(new cv.Mat()); cv.cvtColor(m, o, cv.COLOR_RGB2RGBA); return new ImageData(new Uint8ClampedArray(o.data), w, h); });
const alpha = m => new Uint8ClampedArray(m.data);
const JOBS = {
  // full, and what ChatGPT made: bg has no subject and no front object, nofg has no front object.
  layers({ full, bg, nofg, subject, front, masks = {}, flat }) {
    try {
      const w = full.width, h = full.height, u = w / 941, F = rgb(full, w, h), B = rgb(bg, w, h), N = nofg ? rgb(nofg, w, h) : null, given = m => { const x = mat(h, w, cv.CV_8U); x.data.set(m); return x; };
      if (flat) { const b = image(F, w, h); return { out: { w, h, base: b, subject: null, front: null }, move: [b.data.buffer] }; }
      let fr = null, su = null, S = F, cf = null; if (N) { fr = masks.front ? { al: given(masks.front), fixed: f32(N) } : cut(F, N, front); if (fr) { S = plate(F, N, fr.al, u); cf = clean(F, fr.fixed, fr.al); } }
      su = masks.subject ? { al: given(masks.subject), fixed: f32(B) } : cut(S, B, subject); if (!su && !fr) throw new Error('The background picture looks the same as the finished art, so there is nothing to cut out.');
      const base = su ? plate(S, B, su.al, u) : S, out = { w, h, base: image(base, w, h), subject: su && { art: image(clean(S, su.fixed, su.al), w, h), mask: alpha(su.al), share: su.share }, front: fr && { art: image(cf, w, h), mask: alpha(fr.al), share: fr.share } };
      return { out, move: [out.base.data.buffer, ...[out.subject, out.front].filter(Boolean).flatMap(x => [x.art.data.buffer, x.mask.buffer])] };
    } finally { free(); }
  }
};
