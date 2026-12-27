/* Words, timing and the timeline: what is on screen, and what is heard, at every moment of an episode. */
window.Show = (() => {
  const COLORS = { narrator: '#f2ecdd', character: '#ffb84d', radio: '#7fe0f0' }, KEY = '#ffb84d';
  const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  // The approved caption look: marker letters that lean a little, ink behind them, one word in amber.
  async function letters(engine, lines, who, size = 86) {
    await document.fonts.load('80px Marker', 'A'); const W = 1080, c = document.createElement('canvas'), g = c.getContext('2d'), font = s => `${s}px Marker`, bare = l => l.replace(/\*/g, ''); g.font = font(size); while (Math.max(...lines.map(l => g.measureText(bare(l)).width)) > W - 150 && size > 40) g.font = font(size -= 2);
    c.width = W; c.height = Math.round(size * 1.16) * lines.length + 120; const r = rng(4), draw = []; g.font = font(size); let y = 60 + size * .82;
    for (const l of lines) { let x = (W - g.measureText(bare(l)).width) / 2; l.split('*').forEach((part, i) => { [...part].forEach((ch, j) => draw.push({ ch, x: x + g.measureText(part.slice(0, j)).width + g.measureText(ch).width / 2, y: y + Math.floor(r() * 5) - 2, a: (r() - .5) * .0628, key: i % 2 === 1 })); x += g.measureText(part).width; }); y += Math.round(size * 1.16); }
    const each = f => { for (const d of draw) { g.save(); g.translate(d.x, d.y); g.rotate(d.a); f(d); g.restore(); } }; g.font = font(size); g.textAlign = 'center'; g.lineJoin = 'round';
    g.strokeStyle = g.fillStyle = 'rgb(3,6,11)'; g.lineWidth = 24; g.shadowColor = 'rgba(3,6,11,.9)'; g.shadowBlur = 26; g.shadowOffsetY = 8; each(d => g.strokeText(d.ch, 0, 0)); g.shadowColor = 'transparent'; each(d => g.strokeText(d.ch, 0, 0)); each(d => { g.fillStyle = d.key ? KEY : COLORS[who] || COLORS.narrator; g.fillText(d.ch, 0, 0); });
    const d = g.getImageData(0, 0, c.width, c.height), p = new Uint8Array(d.data.length); for (let i = 0; i < p.length; i += 4) { const a = d.data[i + 3] / 255; p[i] = d.data[i] * a; p[i + 1] = d.data[i + 1] * a; p[i + 2] = d.data[i + 2] * a; p[i + 3] = d.data[i + 3]; } return { tex: engine.texture(p, c.width, c.height), h: c.height };
  }

  /* ---------- when each word is said ---------- */
  const syllables = w => { const x = w.toLowerCase().replace(/[^a-z0-9]/g, ''); if (/^\d+$/.test(x)) return x.length * 1.6; const n = (x.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').match(/[aeiouy]+/g) || ['']).length; return Math.max(1, n) + x.length * .09; };
  const spoken = text => text.replace(/\[[^\]]*\]/g, ' ').split(/\s+/).filter(w => /[\p{L}\p{N}]/u.test(w) || /^[—–-]+$/.test(w)).reduce((a, w) => { if (/^[—–-]+$/.test(w)) { if (a.length) a[a.length - 1].stop = Math.max(a[a.length - 1].stop, 2); } else a.push({ w, stop: /[.!?…]["”']?$/.test(w) ? 3 : /[,;:—–]["”']?$/.test(w) ? 2 : 0 }); return a; }, []);
  // Loudness every 10 ms, and the stretches where someone is speaking.
  function speech(x, sr) { const n = Math.floor(sr / 100), e = new Float32Array(Math.floor(x.length / n)); for (let i = 0; i < e.length; i++) { let s = 0; for (let j = 0; j < n; j++) { const v = x[i * n + j]; s += v * v; } e[i] = Math.sqrt(s / n); } const top = [...e].sort((a, b) => a - b)[Math.floor(e.length * .95)] || 1, on = Array.from(e, v => v > top * .07), runs = []; let s = -1; on.push(false); on.forEach((v, i) => { if (v && s < 0) s = i; if (!v && s >= 0) { if (runs.length && s - runs[runs.length - 1][1] < 9) runs[runs.length - 1][1] = i; else runs.push([s, i]); s = -1; } }); return { e, runs: runs.filter(r => r[1] - r[0] > 4) }; }
  // Splits the line over the spoken stretches. Pauses should fall at the punctuation, and longer words should take longer.
  function words(x, sr, text) {
    const W = spoken(text), { runs } = speech(x, sr); if (!W.length || !runs.length) return []; while (runs.length > W.length) { let k = 1; for (let i = 1; i < runs.length; i++) if (runs[i][0] - runs[i - 1][1] < runs[k][0] - runs[k - 1][1]) k = i; runs[k - 1][1] = runs[k][1]; runs.splice(k, 1); }
    const cost = W.map(w => syllables(w.w)), sum = [0]; cost.forEach(c => sum.push(sum[sum.length - 1] + c)); const total = runs.reduce((a, r) => a + r[1] - r[0], 0), per = total / sum[W.length], R = runs.length, N = W.length, best = Array.from({ length: R + 1 }, () => Array(N + 1).fill(Infinity)), from = Array.from({ length: R + 1 }, () => Array(N + 1).fill(0)); best[0][0] = 0;
    for (let r = 1; r <= R; r++) { const len = runs[r - 1][1] - runs[r - 1][0], gap = r < R ? runs[r][0] - runs[r - 1][1] : 0; for (let j = r; j <= N - (R - r); j++) for (let i = r - 1; i < j; i++) { if (best[r - 1][i] === Infinity) continue; const want = (sum[j] - sum[i]) * per; let c = best[r - 1][i] + ((len - want) / 28) ** 2; if (r < R) c += W[j - 1].stop ? -Math.min(gap, 60) / 25 * W[j - 1].stop / 2 : Math.min(gap, 60) / 14; for (let k = i; k < j - 1; k++) c += W[k].stop * .35; if (c < best[r][j]) { best[r][j] = c; from[r][j] = i; } } }
    const out = []; let j = N; for (let r = R; r > 0; r--) { const i = from[r][j], [s, e] = runs[r - 1], u = (e - s) / (sum[j] - sum[i]); for (let k = j - 1; k >= i; k--) out.unshift({ w: W[k].w, s: (s + (sum[k] - sum[i]) * u) / 100, e: (s + (sum[k + 1] - sum[i]) * u) / 100 }); j = i; } return out;
  }

  /* ---------- the timeline ---------- */
  // items: panels and the logo, in order. Each has seconds. A cut sits between two of them and overlaps both.
  function timeline(items, cuts, ending) { let t = 0; const at = items.map(i => { const s = t; t += i.seconds; return s; }); return { items, at, cuts, ending, body: t, total: t + (ending.black || 0) }; }
  function frame(E, T, line) {
    const { items, at, cuts, ending, body } = line; let i = items.length - 1; while (i > 0 && T < at[i]) i--; let hit = null;
    for (const [n, side] of [[i, 0], [i - 1, 1]]) { const c = cuts[n]; if (!c || n < 0 || n >= items.length - 1 || !(c.length > 0)) continue; const s = at[n + 1] - c.length / 2, e = at[n + 1] + c.length / 2; if (T >= s && T < e) hit = { n, k: (T - s) / c.length, c }; }
    if (T >= body) E.clear(); else if (hit) E.blend(items[hit.n].scene, T - at[hit.n], items[hit.n + 1].scene, T - at[hit.n + 1], hit.c.fx, hit.c.set, hit.k, T); else if (items[i].scene) E.draw(items[i].scene, T - at[i]); else E.clear();
    if (T < body && T > body - ending.fade) { const u = (body - T) / ending.fade; E.dim(u * u * (3 - 2 * u)); }
    for (const w of line.words || []) if (T >= w.s && T < w.e) { const k = Math.min(1, (T - w.s) / .1 + .34, (w.e - T) / .1); if (k > 0) E.words(w.art, w.y, k); }
  }
  return { letters, words, spoken, speech, timeline, frame, COLORS };
})();
