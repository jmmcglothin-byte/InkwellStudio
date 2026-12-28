// A character's notes and art, read as one book. Nothing is rewritten: the words come from the vault as they are.
(function (root) {
  const GROUPS = {
    portrait: /portrait/i, turnaround: /turnaround|\b360\b|eight.?view|eight angles|all angles|rotation/i, expressions: /expression|acting|faces\b|emotion/i,
    wardrobe: /wardrobe|clothes|clothing|outfit|ways to recogni/i, kit: /\bkit\b|equipment|belongings|gear\b|\bcarr(y|ies)\b|\btools\b|uniform/i, marks: /identifier|\bscars?\b|birthmark|tattoo|\bmarks\b/i
  };
  const stem = p => p.split('/').pop().replace(/\.\w+$/, ''), folder = p => p.split('/').slice(0, -1).join('/'), words = s => (String(s).toLowerCase().match(/[a-z]{4,}|\d{3}/g) || []);
  const body = t => String(t || '').replace(/\r\n/g, '\n').replace(/^---\n[\s\S]*?\n---(?:\n|$)/, '');
  const embeds = t => [...t.matchAll(/!\[\[([^\]|]+\.(?:png|jpe?g|webp|gif))(?:\|[^\]]*)?\]\]/gi)].map(m => m[1].trim());
  const tidy = t => t.replace(/!\[\[[^\]]*\]\]/g, '').replace(/^\[Artwork in Library\]\([^)]*\)\s*$/gim, '').replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]+)\]\((?:https?:)[^)]*\)/g, '$1').replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2').replace(/\[\[([^\]]+)\]\]/g, '$1').replace(/\n{3,}/g, '\n\n').trim();
  // Splits a note into its text before the first chapter, and its chapters.
  function split(text) {
    const L = body(text).split('\n'), out = [], intro = []; let c = null;
    for (const l of L) { const m = /^##\s+(.+)/.exec(l); if (m) { c = { title: m[1].replace(/\s{2,}/g, ' ').trim(), lines: [] }; out.push(c); } else if (c) c.lines.push(l); else if (!/^#\s/.test(l)) intro.push(l); }
    return { intro: intro.join('\n').trim(), chapters: out.map(({ title, lines }) => { let t = lines.join('\n').trim(), who = ''; const m = /^(\*\*?)([^*\n]{3,40})\1\s*(?:\n|$)/.exec(t); if (m) { who = m[2].trim(); t = t.slice(m[0].length).trim(); } return { title, who, art: embeds(t), text: tidy(t) }; }) };
  }
  const audience = w => /public/i.test(w) ? 'For the audience' : /production/i.test(w) ? 'For production' : /draft|proposal/i.test(w) ? 'Story draft, not settled' : /confidential|private|writer/i.test(w) ? 'For the writer only' : w;
  // A gallery note says what each image is. The heading is its name, and the line under it describes it.
  function captions(text) {
    const out = []; for (const c of split(text).chapters) { const first = c.text.split('\n')[0] || ''; for (const path of c.art) out.push({ path, title: c.title, about: first.replace(/^\*\*[^*]+\*\*\s*[—–:-]*\s*/, '').trim() }); }
    return out;
  }
  // Which notes and images belong to a character.
  function files(name, notes, images) {
    const dir = `02 Characters/${name}/`, art = `05 References/${name}/`, short = `${dir}${name}.md`;
    return { short, mine: notes.filter(n => n.startsWith(dir) && n !== short), galleries: notes.filter(n => n.startsWith(art) && /gallery/i.test(n)).sort((a, b) => a.split('/').length - b.split('/').length || (/reference gallery/i.test(b) ? 1 : 0) - (/reference gallery/i.test(a) ? 1 : 0) || a.localeCompare(b)), images: images.filter(i => i.startsWith(art) && !/[-_]r\d+c\d+\.\w+$/i.test(i)) };
  }
  const group = p => Object.keys(GROUPS).find(k => GROUPS[k].test(stem(p).replace(/[-_]/g, ' '))) || '';
  // The picture that stands for a character: their portrait, or the first one there is.
  function face(name, images, first) { const mine = files(name, [], images).images, main = mine.filter(i => folder(i) === `05 References/${name}`); if (first && group(first) === 'portrait') return first; return main.find(i => group(i) === 'portrait') || first || mine.find(i => group(i) === 'portrait') || main.find(i => group(i) === 'turnaround') || main[0] || mine[0] || ''; }
  // read is a map from a note's path to its text.
  function make(name, notes, images, read) {
    const f = files(name, notes, images), short = split(read[f.short] || ''), byName = Object.fromEntries(notes.map(n => [stem(n), n])), at = p => images.includes(p) ? p : images.find(i => i.endsWith('/' + p.split('/').pop())) || '';
    const linked = [...(read[f.short] || '').matchAll(/\[\[([^\]|#]+)/g)].map(m => byName[m[1].trim()]).filter(n => f.mine.includes(n)), top = f.mine.filter(n => folder(n) === folder(f.short)).sort((a, b) => b.localeCompare(a, undefined, { numeric: true })), full = linked.find(n => top.includes(n)) || top[0] || '';
    const extra = f.mine.filter(n => n !== full && (linked.includes(n) || folder(n) !== folder(f.short))), art = [], seen = new Set();
    const add = (path, title, about) => { path = at(path); if (!path || seen.has(path)) return; seen.add(path); art.push({ path, title: title || stem(path).replace(/[-_]/g, ' '), about: about || '', group: group(path) }); };
    for (const g of f.galleries) for (const c of captions(read[g] || '')) add(c.path, c.title, c.about);
    const inNotes = embeds(read[f.short] || ''); for (const p of inNotes) add(p); const vers = p => { const m = /^(.*?)-v(\d+)$/i.exec(stem(p)); return m ? [m[1], +m[2]] : [stem(p), 1]; }; for (const p of f.images) { const [s, v] = vers(p); if (!f.images.some(q => { const [t, w] = vers(q); return folder(q) === folder(p) && t === s && w > v; })) add(p); }
    const first = at(inNotes[0] || ''), hero = face(name, images, first), book = split(read[full] || ''), part = re => short.chapters.find(c => re.test(c.title));
    const lead = part(/^public (biography|profile)/i), facts = part(/^production continuity/i), refs = part(/^references/i), chapters = book.chapters.map(c => ({ ...c, who: audience(c.who) }));
    for (const n of extra) { const x = split(read[n] || ''); chapters.push({ title: stem(n), who: 'For production', art: [], text: [tidy(x.intro), ...x.chapters.map(c => `### ${c.title}\n\n${c.text}`)].filter(Boolean).join('\n\n') }); }
    for (const c of short.chapters) if (![lead, facts, refs].includes(c)) chapters.push({ ...c, title: /^writer/i.test(c.title) ? 'The writer’s summary' : c.title, who: /^writer/i.test(c.title) ? 'For the writer only' : audience(c.who) });
    const intro = [tidy(short.intro), tidy(book.intro)].filter(Boolean);
    // Each picture goes with the chapter it belongs to. One that fits nowhere stays in the art row at the top.
    const own = new Set(words(name)), left = new Set(art.filter(a => a.path !== hero)), pairs = [];
    chapters.forEach((c, i) => { c.plates = c.art.map(at).filter(Boolean).map(p => art.find(a => a.path === p)).filter(Boolean); c.plates.forEach(p => left.delete(p)); });
    for (const a of left) { const key = [...new Set(words(`${stem(a.path).replace(/[-_]/g, ' ')} ${a.title} ${a.about}`))].filter(w => !own.has(w) && !/^(with|from|only|this|that|reference|current|version|sheet)$/.test(w)); chapters.forEach((c, i) => { const t = new Set(words(c.title)), b = words(c.text), same = a.group && GROUPS[a.group].test(c.title); let s = same ? 6 : 0; for (const w of key) { if (t.has(w)) s += 5; s += Math.min(2, b.filter(x => x === w).length) * (words(stem(a.path)).includes(w) ? 1.5 : .5); } if (s >= 3) pairs.push({ a, c, s, i }); }); }
    for (const { a, c } of pairs.sort((x, y) => y.s - x.s || x.i - y.i)) if (left.has(a) && !c.plates.length) { left.delete(a); c.plates.push(a); }
    const title = (/^title:\s*["']?(.+?)["']?\s*$/m.exec((read[f.short] || '').split(/^---\s*$/m)[1] || '') || [, name])[1];
    return { name, title, hero, art, lead: lead?.text || '', facts: facts?.text || '', intro, chapters: chapters.filter(c => c.text || c.plates.length), sources: refs?.text || '', short: f.short, full, galleries: f.galleries, need: [f.short, full, ...extra, ...f.galleries].filter(Boolean) };
  }
  const need = (name, notes) => { const f = files(name, notes, []); return [f.short, ...f.mine, ...f.galleries]; };
  // Adds an approved picture to the character's gallery note, in the layout the galleries already use.
  const intoGallery = (text, first, name, p) => `${text ? text.trimEnd() : `# ${first} reference gallery\n\nReference art for [[${name}]], made in Inkwell Studio and approved by the author.`}\n\n## ${stem(p.path).replace(/-/g, ' ')}\n**Approved reference** — ${p.about}\n\n![[${p.path}|800]]\n`;
  root.Book = { GROUPS, make, need, face, group, split, stem, intoGallery };
})(typeof module === 'object' ? module.exports : window);
