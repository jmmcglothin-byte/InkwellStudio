// Turns a page note into panels and back. The note stays readable and editable in Obsidian.
(function (root) {
  const FIELDS = [['shot', 'Shot'], ['action', 'Action'], ['dialogue', 'Dialogue'], ['prompt', 'Image prompt'], ['art', 'Art'], ['older', 'Other versions'], ['notes', 'Notes']];
  const blank = () => ({ shot: '', action: '', dialogue: '', prompt: '', art: '', older: [], notes: '' });
  const links = s => [...s.matchAll(/\[\[([^\]|#]+)[^\]]*\]\]/g)].map(m => m[1].trim());
  function parse(text) {
    text = text.replace(/\r\n/g, '\n');
    let front = [], body = text;
    const fm = text.match(/^---\n([\s\S]*?)\n---(?:\n|$)/);
    if (fm) { front = fm[1].split('\n'); body = text.slice(fm[0].length); }
    const meta = k => (front.find(l => l.startsWith(k + ':')) || '').slice(k.length + 1).trim().replace(/^["']|["']$/g, '');
    const intro = [], tail = [], panels = []; let cur = null, field = null, buf = null;
    for (const line of body.split('\n')) {
      if (/^## /.test(line)) {
        if (/^## Panel\b/i.test(line)) { cur = { raw: { notes: [] } }; panels.push(cur); buf = cur.raw.notes; }
        else { cur = null; buf = tail; tail.push(line); }
        continue;
      }
      if (cur) {
        const m = line.match(/^\*\*([^*:]+):\*\*\s?(.*)$/), f = m && FIELDS.find(x => x[1].toLowerCase() === m[1].trim().toLowerCase());
        if (f) { field = f[0]; buf = cur.raw[field] = cur.raw[field] || []; buf.push(m[2]); continue; }
        buf.push(line);
      } else (buf === tail ? tail : intro).push(line);
    }
    const t = a => (a || []).join('\n').trim();
    return {
      front, intro: t(intro), tail: t(tail), status: meta('status') || 'script', layout: meta('layout'), number: parseInt(meta('page')) || 0,
      panels: panels.map(({ raw }) => {
        const p = blank(); for (const k of ['shot', 'action', 'dialogue', 'prompt', 'notes']) p[k] = t(raw[k]);
        const a = links(t(raw.art)); p.art = a[0] || ''; p.older = [...a.slice(1), ...links(t(raw.older))];
        // An image dropped straight into the panel in Obsidian counts as its art.
        for (const k of ['notes', 'action', 'dialogue', 'shot']) if (!p.art) { const m = p[k].match(/!\[\[([^\]|#]+\.(?:png|jpe?g|webp|gif))[^\]]*\]\]/i); if (m) { p.art = m[1].trim(); p[k] = p[k].replace(m[0], '').trim(); } }
        return p;
      })
    };
  }
  function serialize(d) {
    const front = d.front.slice(), set = (k, v) => { const i = front.findIndex(l => l.startsWith(k + ':')); if (i >= 0) { if (v === '') front.splice(i, 1); else front[i] = `${k}: ${v}`; } else if (v !== '') front.push(`${k}: ${v}`); };
    if (d.number) set('page', d.number); set('status', d.status); set('layout', d.layout ? `"${d.layout}"` : '');
    const out = ['---', ...front, '---', d.intro || `# Page ${d.number}`, ''];
    d.panels.forEach((p, i) => {
      out.push(`## Panel ${i + 1}`, '');
      for (const [k, label] of FIELDS) {
        const v = k === 'art' ? (p.art ? `![[${p.art}]]` : '') : k === 'older' ? p.older.map(x => `[[${x}]]`).join(' ') : p[k];
        if (v) out.push(`**${label}:** ${v}`, '');
      }
    });
    if (d.tail) out.push(d.tail, '');
    return out.join('\n');
  }
  const AUTO = { 1: [1], 2: [1, 1], 3: [1, 2], 4: [2, 2], 5: [2, 1, 2], 6: [2, 2, 2], 7: [2, 3, 2], 8: [2, 3, 3], 9: [3, 3, 3] };
  function rows(d) {
    const n = d.panels.length, want = (d.layout || '').split(/[^0-9]+/).map(Number).filter(Boolean);
    if (want.reduce((a, b) => a + b, 0) === n && n) return want;
    if (AUTO[n]) return AUTO[n];
    const r = []; for (let left = n; left > 0; left -= 3) r.push(Math.min(3, left)); return r;
  }
  const create = (number, panels, title) => ({ front: ['type: comic-page'], intro: `# Page ${number}${title ? ': ' + title : ''}`, tail: '', status: 'script', layout: '', number, panels: panels.map(p => ({ ...blank(), ...p })) });
  root.Pages = { parse, serialize, rows, create, blank };
})(typeof module === 'object' ? module.exports : window);
