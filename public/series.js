// Reads the series' own notes and checks work against them. No page code here, so it can be tested alone.
(function (root) {
  const norm = s => String(s || '').replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim();
  const bare = s => norm(s).replace(/^"(.*)"$/, '$1');
  // Prompt N is the first code block under the heading "## Prompt N".
  function prompt(note, n) { const m = new RegExp('^## Prompt ' + n + '\\b[^\\n]*\\n([\\s\\S]*?)(?=^## |$(?![\\s\\S]))', 'm').exec(note.replace(/\r\n/g, '\n')); const c = m && /```[^\n]*\n([\s\S]*?)\n```/.exec(m[1]); if (!c) throw new Error(`Couldn't find Prompt ${n} in your master prompt note. It needs a "## Prompt ${n}" heading with the prompt in a code block below it.`); return c[1]; }
  function fence(note, heading) { const i = note.indexOf(heading); const c = i >= 0 && /```[^\n]*\n([\s\S]*?)\n```/.exec(note.slice(i).replace(/\r\n/g, '\n')); return c ? c[1] : ''; }
  function fill(text, values) {
    for (const [k, v] of Object.entries(values)) { const re = new RegExp('^' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ': \\[.*\\]$', 'm'); if (!re.test(text)) throw new Error(`Your master prompt no longer has the line "${k}: [...]". Put it back, or the app can't fill it in.`); text = text.replace(re, () => `${k}: ${v}`); }
    return text;
  }
  const version = note => (/^version:\s*["']?([^"'\n]+)/m.exec(note) || [])[1] || '';
  // Facts may be in one list, or in one list per episode.
  const FACTS = /^STORY FACTS[^\n]*\n(?:- [^\n]*(?:\n|$))+/gm;
  function storyFacts(p1) { return (p1.match(FACTS) || []).map(x => x.trim()).join('\n\n'); }
  function addFacts(note, facts, label) {
    const nl = note.includes('\r\n') ? '\r\n' : '\n', lf = note.replace(/\r\n/g, '\n'), all = [...lf.matchAll(FACTS)], rows = facts.map(f => '- ' + f.replace(/^[-*]\s*/, '').trim()).join('\n') + '\n'; if (!all.length) throw new Error("Couldn't find the STORY FACTS list in Prompt 1.");
    const last = all[all.length - 1], at = last.index + last[0].length, old = last[0], blank = /^- None yet\.$/m.test(old), head = old.split('\n')[0], want = label ? `STORY FACTS, established in ${label}` : head;
    const next = blank ? (label ? want : head) + '\n' + rows : head === want ? old.replace(/\n*$/, '\n') + rows : old.replace(/\n*$/, '\n') + '\n' + want + '\n' + rows;
    return (lf.slice(0, last.index) + next + lf.slice(at)).replace(/\n/g, nl);
  }
  // The locks for characters, places and style come after the last STAGE block, however many stages the prompt has.
  function lastStage(p1) { const all = [...p1.matchAll(/^STAGE \d/gm)]; if (!all.length) throw new Error("Couldn't find the STAGE steps in Prompt 1."); const at = p1.indexOf('\n\n', all[all.length - 1].index); if (at < 0) throw new Error("Couldn't find the character, place and style lists after the last STAGE in Prompt 1."); return at; }
  function locks(p1) { return p1.slice(lastStage(p1)).replace(/^Begin with Stage 1[\s\S]*$/m, '').trim(); }
  // One numbered governing rule, such as the anatomy rule, so it can go with every picture.
  function governing(p1, re) { const g = /^GOVERNING RULES[^\n]*\n([\s\S]*?)(?=\n\n|$(?![\s\S]))/m.exec(p1); return g ? (g[1].split(/^(?=\d+\. )/m).find(x => re.test(x.split('\n')[0])) || '').replace(/^\d+\. /, '').trim() : ''; }
  // ---- the lessons note
  const cells = l => /^\|/.test(l) && !/^\|[\s:|-]+\|?\s*$/.test(l), lessonHeads = note => note.replace(/\r\n/g, '\n').split(/^(?=## )/m).filter(b => /^## /.test(b) && /^\|.*Do this instead/mi.test(b)).map(b => b.split('\n')[0].slice(3).trim());
  function lessonCount(note) { return note.replace(/\r\n/g, '\n').replace(/^---\n[\s\S]*?\n---\n/, '').split(/^(?=## )/m).filter(b => !/^## (Still open|Keeping)/i.test(b)).reduce((n, b) => { const L = b.split('\n'); return n + Math.max(0, L.filter(cells).length - L.filter(l => /^\|[\s:|-]+\|?\s*$/.test(l)).length) + L.filter(l => /^(\d+\.|-) /.test(l)).length; }, 0); }
  const cell = t => String(t || '').replace(/\s+/g, ' ').replace(/\|/g, '/').trim();
  function addLessons(note, items, day) {
    const crlf = note.includes('\r\n'); let t = note.replace(/\r\n/g, '\n').trimEnd() + '\n';
    for (const x of items) {
      const row = `| ${cell(x.wrong)} | ${cell(x.fix)} |`; if (!cell(x.wrong) || !cell(x.fix) || t.includes(row)) continue; const L = t.split('\n'), want = lessonHeads(t).find(q => q.toLowerCase() === String(x.where || '').trim().toLowerCase()) || lessonHeads(t).find(q => q === 'New lessons');
      if (want) { let i = L.findIndex(l => l.trim() === '## ' + want), end = L.findIndex((l, k) => k > i && /^## /.test(l)); if (end < 0) end = L.length; let last = i; for (let k = i; k < end; k++) if (/^\|/.test(L[k])) last = k; L.splice(last + 1, 0, row); }
      else { let k = L.findIndex(l => /^## (Still open|Keeping)/i.test(l)); if (k < 0) k = L.length; L.splice(k, 0, '## New lessons', '', '| What went wrong | Do this instead |', '|---|---|', row, ''); }
      t = L.join('\n');
    }
    if (day) t = t.replace(/^updated:.*$/m, `updated: ${day}`); return crlf ? t.replace(/\n/g, '\r\n') : t;
  }
  const blankLessons = (name, day) => `---\ntitle: Lessons Learned\nproject: ${name}\nstatus: active\ncreated: ${day}\nupdated: ${day}\n---\n\n# Lessons Learned\n\nWhat went wrong on ${name}, and what to do instead. If this note and [[Panel Production Rules]] disagree, the rules win.\n\n## New lessons\n\n| What went wrong | Do this instead |\n|---|---|\n`;
  // A new project starts with everything already learned. Notes about the old project's own files stay behind.
  function copyLessons(note, o) { if (!note.trim()) return blankLessons(o.name, o.day); return note.replace(/\r\n/g, '\n').replace(/^## Still open\n[\s\S]*?(?=^## |$(?![\s\S]))/m, '').replace(/^project:.*$/m, `project: ${o.name}`).replace(/^created:.*$/m, `created: ${o.day}\nupdated: ${o.day}`).replace(/^covers:.*\n/m, '').replace(/^updated:.*\n(?=[\s\S]*^updated:)/m, '').replace(/^(# .*\n)/m, (_, a) => `${a}\n> Copied from ${o.source} on ${o.day}. The lessons apply here too. People, places, panels and episodes named in the examples belong to ${o.source}, not to ${o.name}.\n`); }
  function voices(note) { return note.split(/\r?\n/).filter(l => /^\|/.test(l) && /Approved/i.test(l)).map(l => { const c = l.replace(/\\\|/g, '/').split('|').map(x => x.trim()), id = /ID `([A-Za-z0-9]+)`/.exec(l); return id && { id: id[1], role: c[1].replace(/\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/g, '$1') }; }).filter(Boolean); }
  function voiceSettings(rules) { const m = /Stability \/ similarity \|\s*(\d+)%\s*\/\s*(\d+)%/.exec(rules), k = /\| Model \| `([^`]+)`/.exec(rules); return { stability: m ? m[1] / 100 : .55, similarity: m ? m[2] / 100 : .85, model: k ? k[1] : 'eleven_v4' }; }
  const words = s => norm(s).split(' ').filter(w => /[A-Za-z0-9]/.test(w)).length;
  const maxWords = len => Math.floor((len - 1) * 2.5 + 1e-6);
  const spoken = s => norm(s.replace(/\[[^\]]*\]/g, ' ')).toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const sameWords = (a, b) => spoken(a) === spoken(b);
  function section(brief, n) { const m = new RegExp('^\\W*' + n + '\\. [^\\n]*\\n([\\s\\S]*?)(?=^\\W*' + (n + 1) + '\\. [A-Z]|^\\W*IMAGES\\b|$(?![\\s\\S]))', 'm').exec(brief); return m ? m[1].trim() : null; }
  function line(sec, label) { const m = new RegExp('^\\W*' + label + '[^:\\n]*:[ \\t*]*(.*(?:\\n(?!\\s*[-*•]).+)*)', 'mi').exec(sec || ''); return m ? m[1].replace(/\*+$/, '').trim() : ''; }
  function checkBrief(brief, panel) {
    const out = [], miss = []; for (let i = 1; i <= 12; i++) if (section(brief, i) === null) miss.push(i); if (miss.length) out.push(`Missing section${miss.length > 1 ? 's' : ''} ${miss.join(', ')}.`);
    const said = line(section(brief, 2), 'Exact words'), t = section(brief, 10) || '', len = Number((/(\d+(?:\.\d+)?)\s*(?:seconds|second|sec|s)\b/i.exec(line(t, 'Shot length') || t) || [])[1]) || 5;
    if (panel.narration && bare(said) !== bare(panel.narration)) out.push(`The narration isn't word for word. The brief says: ${said || 'nothing'}`);
    if (/PROPOSED/.test(section(brief, 2) || '')) out.push('The narration is marked PROPOSED, so it needs your approval before recording.');
    if (panel.narration && words(panel.narration) > maxWords(len)) out.push(`${words(panel.narration)} words is long for a ${len}-second shot. About ${maxWords(len)} fit. Use a longer shot, or split the line across two panels.`);
    if (len < 4 || len > 7) out.push(`The shot is ${len} seconds. Your rules allow 4 to 7.`);
    const mv = section(brief, 8); if (mv !== null) { const main = line(mv, 'Main movement'); if (!main || /^none\b/i.test(main)) out.push('No main movement inside the scene. Your first rule is no still frames.'); }
    const push = Number((/(\d+(?:\.\d+)?)\s*%/.exec(line(section(brief, 5), 'Push-in')) || /(\d+(?:\.\d+)?)/.exec(line(section(brief, 5), 'Push-in')) || [])[1]); if (push && (push < 5 || push > 9)) out.push(`The camera push is ${push}%. Your range is 5 to 9%.`);
    return { problems: out, length: len };
  }
  function checkShots(panels, script) {
    const out = [], src = norm(script);
    panels.forEach((p, i) => { const n = String(p.n).padStart(2, '0'); if (p.n !== i + 1) out.push(`Panel ${n}: the numbering skips.`); if (p.narration && !src.includes(bare(p.narration))) out.push(`Panel ${n}: this narration isn't in your script word for word.`); if (p.layers.length < 3) out.push(`Panel ${n}: only ${p.layers.length} depth layers. Your rules need three.`); if (!p.move || /^none\b/i.test(p.move)) out.push(`Panel ${n}: nothing moves inside the scene.`); });
    return out;
  }
  // Roadmap rows: | 001–020 | [[Arc 01 - Title]] | beats |
  function arcs(note) { const out = []; for (const l of note.split(/\r?\n/)) { const c = /^\|/.test(l) && l.replace(/\\\|/g, '/').replace(/\[\[([^\]|]+)\|[^\]]*\]\]/g, '[[$1]]').split('|').map(x => x.trim()), m = c && /^0*(\d+)\s*[–—-]\s*0*(\d+)$/.exec(c[1] || ''); if (m && c[2]) out.push({ n: out.length + 1, from: +m[1], to: +m[2], title: c[2].replace(/^\[\[|\]\]$/g, '').replace(/^Arc \d+\s*[-:]\s*/i, ''), beats: (c[3] || '').replace(/\[\[|\]\]/g, '') }); } return out; }
  const arcLines = t => String(t).split('\n').map(l => /^\W*0*(\d+)\s*[–—-]\s*0*(\d+)\s*\|\s*([^|]+?)\s*(?:\|\s*(.*))?$/.exec(l.trim())).filter(Boolean).map(m => ({ from: +m[1], to: +m[2], title: m[3].replace(/\*+/g, ''), beats: m[4] || '' }));
  const LABELS = [['beat', 'What happens'], ['reveal', 'What is revealed'], ['who', 'Who appears'], ['end', 'How it ends'], ['ask', 'Your call'], ['answer', 'Your decision'], ['reason', 'Why ChatGPT chose this'], ['idea', 'Your suggestion']], flat = s => String(s || '').replace(/\s*\n\s*/g, ' ').trim();
  function writePlan(a, entries, o) { return `---\ntitle: "${a.title.replace(/"/g, "'")}: episode plan"\nproject: ${o.project}\narc: ${a.n}\nstatus: approved\nupdated: ${o.day}\ntags: [${o.tag}, series-plan]\n---\n\n# ${a.title}: episode plan\n\nEpisodes ${String(a.from).padStart(3, '0')} to ${String(a.to).padStart(3, '0')}. You can edit this note. Keep the headings and the bold labels.\n\n${entries.map(e => `## Episode ${String(e.n).padStart(3, '0')}: ${flat(e.title)}\n\n${o.finished.includes(e.n) ? '**Status:** Finished\n\n' : ''}${LABELS.filter(([k]) => flat(e[k])).map(([k, l]) => `**${l}:** ${flat(e[k])}`).join('\n\n')}\n`).join('\n')}`; }
  function readPlan(note) { return note.replace(/\r\n/g, '\n').split(/^## /m).slice(1).map(b => { const m = /^Episode 0*(\d+):?\s*(.*)$/m.exec(b.split('\n')[0]); if (!m) return null; const e = { n: +m[1], title: m[2].trim() }; for (const [k, l] of LABELS) { const x = new RegExp('^\\*\\*' + l + ':\\*\\*[ \\t]*([\\s\\S]*?)(?=\\n\\s*\\n\\*\\*[A-Z]|$(?![\\s\\S]))', 'm').exec(b); e[k] = x ? flat(x[1]) : ''; } return e; }).filter(Boolean); }
  // ---- the cast index: who has a file, and who is only mentioned so far
  const tables = t => t.replace(/\r\n/g, '\n').split('\n').map((l, i) => ({ i, l, cells: /^\s*\|/.test(l) ? l.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(x => x.trim()) : null })), rule = c => c.every(x => /^:?-{2,}:?$/.test(x));
  function castWaiting(t) { const L = tables(t), out = []; L.forEach((x, i) => { if (!x.cells || rule(x.cells) || L[i + 1]?.cells && rule(L[i + 1].cells) || /\[\[/.test(x.cells[0]) || x.cells.length < 2) return; for (const n of x.cells[0].split(/,\s*|\s+and\s+|\s*;\s*/)) { const name = n.replace(/\*/g, '').trim(); if (name && name.length < 60) out.push({ name, role: x.cells.slice(1).join(' ').replace(/\*/g, '').trim() }); } }); return out; }
  function castAdd(t, name, file) {
    if (t.includes(`[[${name}]]`)) return t; const nl = t.includes('\r\n') ? '\r\n' : '\n', L = tables(t), same = x => x.replace(/\*/g, '').trim().toLowerCase() === name.toLowerCase(), at = L.filter(x => x.cells && /^\[\[/.test(x.cells[0])).pop(), keep = L.filter(x => !(x.cells && x.cells.length > 1 && same(x.cells[0]))).map(x => x.l === at?.l && x.i === at.i ? [x.l, `| [[${name}]] | [[${file}]] |${' Not made yet |'.repeat(Math.max(0, at.cells.length - 2))}`] : [x.l]).flat();
    return (at ? keep.join('\n') : `${keep.join('\n').trimEnd()}\n\n- [[${name}]]: [[${file}]]\n`).replace(/\n/g, nl);
  }
  // ---- a new series: the workflow stays word for word, and everything about the old story comes out
  const bullets = t => String(t).split('\n').map(l => l.replace(/^\s*[-*•]\s*/, '').trim()).filter(Boolean).map(l => '- ' + l).join('\n');
  function setLocks(note, o) {
    let p1 = prompt(note, 1), p2 = prompt(note, 2); const line = flat(o.line).replace(/[.,]+$/, ''), who = t => t.replace(/^(You are the [a-z ]+ for )[^,\n]+, .*? made as /m, (_, a) => `${a}${o.name.toUpperCase()}, ${line} made as `); p1 = who(p1); p2 = who(p2);
    const at = lastStage(p1) + 2, end = p1.search(/^Begin with Stage 1/m), blocks = p1.slice(at, end).trim().split(/\n\n+/), keep = (blocks.find(b => /^PLACES/.test(b)) || '').split('\n').filter(l => /^- Within a scene/.test(l)), style = (blocks.find(b => /^STYLE/.test(b)) || 'STYLE').split('\n').slice(1).filter(l => !/^- (Look:|Match the references: |Not photorealistic)/.test(l));
    p1 = p1.slice(0, at) + ['CHARACTERS, THE SAME IN EVERY PANEL\n' + bullets(o.people), 'PLACES AND OBJECTS, THE SAME EVERY TIME\n' + bullets(o.places) + (keep.length ? '\n' + keep.join('\n') : ''), 'STYLE\n' + bullets(o.style).replace(/^- /gm, '- Look: ') + '\n' + style.join('\n')].join('\n\n') + '\n\n' + p1.slice(end);
    return setPrompt(setPrompt(note, 1, p1), 2, p2);
  }
  async function starter(get, o) {
    const slug = o.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'series', oldTag = o.source.toLowerCase().replace(/[^a-z0-9]+/g, '-'), esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), re = new RegExp(esc(o.source), 'g'), F = '```';
    const rename = t => t.replace(re, () => o.name).replace(new RegExp(esc(oldTag), 'g'), slug), notice = `> Copied from ${o.source} on ${o.day}. Examples that name a panel, an episode or a version come from that series, where this workflow was first approved.\n`, withNotice = t => t.replace(/^(# .*\n)/m, (_, a) => `${a}\n${notice}`);
    const master = (await get('06 Production/ChatGPT Panel Brief Prompt.md')).replace(/\r\n/g, '\n'), rules = (await get('06 Production/Panel Production Rules.md')).replace(/\r\n/g, '\n'); if (!master || !rules) throw new Error('That series is missing its master prompt or production rules.');
    let seen = 0, p1 = prompt(master, 1).replace(FACTS, () => seen++ ? '' : 'STORY FACTS\n- None yet.\n').replace(/\n{3,}/g, '\n\n'); // Bullet lines about the old series' own characters come out, and its name is changed.
    const people = [...p1.matchAll(/^([A-Z][A-Z' -]+), THE SAME IN EVERY PANEL/gm)].map(m => m[1].trim()).filter(x => x !== 'CHARACTERS'), own = t => t.split('\n').filter(l => !(/^\s*- /.test(l) && people.some(n => new RegExp('\\b' + esc(n) + '\\b', 'i').test(l)))).join('\n').replace(new RegExp(esc(o.source.toUpperCase()), 'g'), () => o.name.toUpperCase()), cut = p1.slice(0, lastStage(p1)); p1 = own(cut) + p1.slice(cut.length);
    const p2 = own(prompt(master, 2)), p3 = own(prompt(master, 3)), how = ((/^## How to use this[^\n]*\n([\s\S]*?)(?=^## )/m.exec(master) || [])[1] || '').replace(/[A-Z][a-z]+'s character art/g, 'the main character art').trim();
    const note = `---\ntitle: ChatGPT Panel Brief Prompt\nproject: ${o.name}\nstatus: series standard\nversion: "1.0"\ncreated: ${o.day}\ntags: [${slug}, production, prompt]\n---\n\n# ChatGPT Panel Brief Prompt\n\n**Version 1.0 (${o.day}):** workflow copied from ${o.source}.\n\n## How to use this, every episode\n\n${how}\n\n## Prompt 1: Plan the episode and make the images\n\n${F}\n${p1}\n${F}\n\n## Prompt 2: Panel brief\n\n${F}\n${p2}\n${F}\n\n## Prompt 3: Plan the transitions\n\n${F}\n${p3}\n${F}\n`;
    const out = { '06 Production/ChatGPT Panel Brief Prompt.md': setLocks(note, { name: o.name, line: 'an original graphic novel', people: 'Not decided yet.', places: 'Not decided yet.', style: 'Not decided yet.' }) };
    out['06 Production/Panel Production Rules.md'] = withNotice(rename(rules).replace(/ · \[\[Panel \d+[^\]]*\]\]/g, '').replace(/^based_on:.*\n/m, '').replace(/^### [^\n]*'s voice$/m, '### Character voices').replace(/^\| Voice \|.*$/m, '| Voice | The approved voice for that character in [[Voice Cast]] |'));
    for (const p of ['06 Production/Workflows/Parallax Production Baseline.md', '06 Production/Workflows/Parallax Layer Prompt Instructions.md', '06 Production/Subtitles.md']) { const t = await get(p); if (t) out[p] = withNotice(rename(t.replace(/\r\n/g, '\n')).replace(/original \w+ portrait/g, "main character's approved art").replace(/^!\[\[Subtitles\.png\]\]\n/m, '')); }
    out['06 Production/Lessons Learned.md'] = copyLessons(await get('06 Production/Lessons Learned.md'), o);
    const mine = await get('06 Production/Claude Instructions.md'); if (mine) out['06 Production/Claude Instructions.md'] = rename(mine);
    const vis = (await get('06 Production/Workflows/Visual and Anatomy Rules.md')).replace(/\r\n/g, '\n'), turn = (/^## Required eight-view turnaround\n([\s\S]*?)(?=^## |$(?![\s\S]))/m.exec(vis) || [])[1]; out['06 Production/Workflows/Visual and Anatomy Rules.md'] = `# Visual and anatomy rules\n\n## Image style\n\nSee the style section of Prompt 1 in [[ChatGPT Panel Brief Prompt]].\n${turn ? `\n## Required eight-view turnaround\n${turn.trim()}\n` : ''}`;
    out['06 Production/Voices/Voice Cast.md'] = `# Voice cast\n\nOnly voices marked Approved, with an ElevenLabs ID, can be used in the app. Write an approved voice like this: **Approved ${o.day}.** Voice name, ID, then the voice ID between backticks. Never put an API key in the vault.\n\n| Role | Direction | Voice ID / status |\n|---|---|---|\n| Main character | Not decided yet | Pending |\n`;
    for (const p of ['07 Templates/Character.md', '07 Templates/Episode.md', '07 Templates/Location.md']) { const t = await get(p); if (t) out[p] = t; }
    out['01 Series/Open Decisions.md'] = '# Open Decisions\n\nNothing yet.\n'; out['START HERE.md'] = `# ${o.name}\n\nCreated ${o.day} with Inkwell Studio, using the production workflow from ${o.source}.\n\n- [[Series Bible]] · [[Timeline and Reveal Gates]] · [[Cast Index]] · [[Places]] · [[Open Decisions]] · [[Series Roadmap]]\n- [[Panel Production Rules]] · [[Lessons Learned]] · [[ChatGPT Panel Brief Prompt]] · [[Voice Cast]]\n`;
    return out;
  }
  function setPrompt(note, n, text) { const old = prompt(note, n), lf = note.replace(/\r\n/g, '\n'), crlf = note.includes('\r\n'), at = lf.indexOf('```', lf.search(new RegExp('^## Prompt ' + n + '\\b', 'm'))), i = lf.indexOf(old, at); const out = lf.slice(0, i) + text.replace(/\r\n/g, '\n').replace(/^```/gm, "'''").trim() + lf.slice(i + old.length); return crlf ? out.replace(/\n/g, '\r\n') : out; }
  function raiseVersion(note, why, day) { const v = version(note).trim(), m = /^(\d+)\.(\d+)$/.exec(v); if (!m) return { note, version: v }; const next = `${m[1]}.${+m[2] + 1}`, line = `**Version ${next} (${day}):** ${why.trim().replace(/\s+/g, ' ')}`; let out = note.replace(/^(version:\s*["']?)[^"'\r\n]+/m, (_, a) => a + next); out = /^\*\*Version \d/m.test(out) ? out.replace(/^\*\*Version \d/m, x => line + (note.includes('\r\n') ? '\r\n' : '\n') + x) : out; return { note: out, version: next }; }
  function part(note, title) { const lf = String(note || '').replace(/\r\n/g, '\n'), i = lf.split('\n').findIndex(l => l.trim().toLowerCase() === '## ' + title.toLowerCase()); if (i < 0) return null; const rest = lf.split('\n').slice(i + 1), j = rest.findIndex(l => /^## /.test(l)); return (j < 0 ? rest : rest.slice(0, j)).join('\n').trim(); }
  root.Series = { castWaiting, castAdd, governing, lessonHeads, lessonCount, addLessons, blankLessons, copyLessons, arcs, arcLines, writePlan, readPlan, setLocks, starter, setPrompt, raiseVersion, part, norm, bare, prompt, fence, fill, version, storyFacts, addFacts, locks, voices, voiceSettings, words, maxWords, sameWords, section, line, checkBrief, checkShots };
})(typeof module === 'object' ? module.exports : window);
