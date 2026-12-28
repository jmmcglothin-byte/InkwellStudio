// Characters: built with ChatGPT through multiple-choice questions, one round at a time, then written up as a full character file.
const CastPlan = X => {
  const { P, job, wait, gptJson, lore, touch, push, busy } = X, { pad, clean } = P;
  const ROUNDS = [
    ['who', 'Who they are', 'their name if it is not settled, age, work, place in the story, how they enter it, and the one line that makes people want to know more'],
    ['look', 'Look', 'build and height, face, hair, marks or scars, how they stand and move, and what makes them recognizable in silhouette'],
    ['wear', 'Clothes and belongings', 'what they wear at work, off duty and on a hard night, the object they always carry, and which side of the body things are on'],
    ['voice', 'Voice and manner', 'how they sound, accent and rhythm, humor, how they behave under pressure, and what gives them away when they lie'],
    ['past', 'Past', 'where they come from, what shaped them, their training, what they lost, and what they have never told anyone'],
    ['mind', 'Mind and private life', 'what they want, what they fear, their ethics, their flaws, where they live, and what they do when nobody is watching'],
    ['ties', 'Relationships', 'how they are tied to the lead and to other established characters, whom they trust, whom they hurt, and where loyalty breaks'],
    ['secret', 'Secrets and abilities', 'what is hidden about them, anything beyond the ordinary and what it costs, and when the audience may learn it'],
    ['path', 'Their path', 'what changes them, their role in each arc they appear in, their worst choice, and where they are at the end']
  ];
  const all = () => X.st().people ||= {}, key = c => 'cast' + c.id, line = s => String(s || '').replace(/\s*\n\s*/g, ' ').trim(), nameOf = c => c.name || 'New character';
  let pick = null, first = '', known = '';

  /* ---------- who is already there ---------- */
  const INDEX = '02 Characters/Cast Index.md', finished = () => [...new Set(S.tree.notes.map(n => /^02 Characters\/([^/]+)\/\1\.md$/.exec(n)?.[1]).filter(Boolean))].sort();
  let waiting = [], read = '';
  async function load() { const t = S.tree.notes.includes(INDEX) ? await P.note(INDEX) : ''; read = t; const have = finished().map(x => x.toLowerCase()); waiting = Series.castWaiting(t).filter(x => !have.some(h => h === x.name.toLowerCase())); }
  const started = name => Object.values(all()).find(c => c.name.toLowerCase() === name.toLowerCase());

  /* ---------- asking ---------- */
  const TELL = () => `You are building a character with the author of ${S.proj.name}. ${X.free() ? 'You have full creative freedom to propose bold, original ideas.' : 'Propose bold, original ideas.'} Stay inside the story facts, the finished episodes and the timeline, which says what may not be revealed yet. Never repeat a trait, look, history or role another character already has. For a character under 18, keep everything suitable for their age.`;
  const chosen = q => [...(q.on || []).map(i => q.options[i]).filter(Boolean).map(o => `${o.text}${o.detail ? `: ${o.detail}` : ''}`), ...(line(q.own) ? [`In the author's own words: ${line(q.own)}`] : [])], answered = q => chosen(q).length > 0;
  const sofar = c => ROUNDS.map(([k, t]) => c.rounds[k]?.questions?.some(answered) ? `${t.toUpperCase()}\n${c.rounds[k].questions.filter(answered).map(q => `- ${q.q} ${chosen(q).join(' AND ')}`).join('\n')}` : '').filter(Boolean).join('\n\n') || 'nothing yet';
  const about = c => `THE CHARACTER\nName: ${c.name || 'not decided'}\n${c.role ? `Already established: ${c.role}\n` : ''}${c.known ? `What the author already knows or wants: ${c.known}\n` : ''}\nCHOSEN SO FAR\n${sofar(c)}`;
  function readRound(v) {
    const qs = (Array.isArray(v.questions) ? v.questions : []).map(q => { const options = (Array.isArray(q.options) ? q.options : []).map(o => typeof o === 'string' ? { text: line(o), detail: '' } : { text: line(o?.text), detail: line(o?.detail) }).filter(o => o.text).slice(0, 4); const p = [].concat(q.pick ?? []).map(n => +n - 1).filter(n => options[n]); return { id: line(q.id), q: line(q.question), options, pick: p.length ? [...new Set(p)] : [0], why: line(q.why), on: [], own: '' }; }).filter(q => q.q && q.options.length >= 3).slice(0, 6);
    if (qs.length < 3) throw new Error('ChatGPT’s questions came back incomplete. Try again.'); return qs;
  }
  async function makeRound(c, k) {
    const [, title, what] = ROUNDS.find(r => r[0] === k), v = await gptJson([{ who: 'user', text: `${TELL()}\n\n${about(c)}\n\nROUND: ${title.toUpperCase()}\nWrite 4 to 6 multiple-choice questions about ${what}.\n- Ask only what is still undecided, and build on what was chosen so far.\n- Each question has 3 or 4 options. Make them clearly different, specific to this world, and good enough that any of them could be used.\n- The author may choose one, several or all of the options, so avoid options that only repeat each other.\n- Recommend the option or options you would choose, and say why in one sentence: what it does for this character and for the whole series.\n- If an answer would reveal something the timeline keeps for later, mark it as hidden from the audience in the option itself.${k === 'who' && !c.name ? '\n- The first question asks for the name, with the id "name". Each option is a full name, and its detail says why it fits.' : ''}\n\nReturn JSON only: {"questions":[{"id":"short word","question":"","options":[{"text":"the choice in a few words","detail":"one sentence that makes it concrete"}],"pick":[1],"why":""}]}` }], lore(), '{');
    return { questions: readRound(v) };
  }
  // A question about the name sets it. If several names are chosen, the first is the name and the rest are other names they go by.
  const setName = c => { const q = c.rounds.who?.questions.find(x => x.id.toLowerCase() === 'name'); if (!q || c.fixed) return; const n = line(q.own) || (q.on[0] != null ? q.options[q.on[0]]?.text : ''); if (n) c.name = clean(n); };
  const open = (c, k) => job(key(c), 'castround', async step => { step(`ChatGPT is preparing your questions about ${ROUNDS.find(r => r[0] === k)[1].toLowerCase()}`, 'ask'); c.rounds[k] = await makeRound(c, k); c.at = k; await push(); })();
  const next = c => ROUNDS.map(r => r[0]).find(k => !c.rounds[k]);

  /* ---------- writing it up ---------- */
  const SHAPE = 'Return plain text with these two parts, each starting with its marker on its own line.\n=== NOTE\nThe short production note, with exactly these headings:\n## Public biography\n(one paragraph the audience may know)\n## Production continuity\n(bullet lines an artist and a voice actor can match exactly: height, build, face, hair, marks, clothes, what is on which side of the body, belongings, voice)\n## Writer-only\n(one paragraph of what the audience may not know yet, and when it may come out)\n=== FILE\nThe full character file. Use 9 to 14 chapters. Each chapter is a ## heading with a short evocative title, then on its own line **Public**, **Production** or **Confidential**, then two to five ### sections of two to five concrete sentences each. Cover who they are, look, clothes and belongings, acting and voice, past, mind, home and habits, each important relationship, secrets and their cost, and their path through the arcs. Include two short lines of sample dialogue. Do not use # headings, tables, links or JSON, and leave nothing blank or to be decided.';
  const cut = t => { const s = t.replace(/\r\n/g, '\n'), a = s.search(/^=== NOTE/m), b = s.search(/^=== FILE/m); if (a < 0 || b < a) return null; return { note: s.slice(a, b).replace(/^=== NOTE[^\n]*\n/, '').trim(), file: s.slice(b).replace(/^=== FILE[^\n]*\n/, '').trim() }; };
  const whole = d => d && ['Public biography', 'Production continuity', 'Writer-only'].every(x => new RegExp(`^## ${x}\\s*\\n+\\S`, 'm').test(d.note)) && (d.file.match(/^## /gm) || []).length >= 5 && !/\b(tbd|to be (decided|determined|written))\b/i.test(d.note + d.file);
  // An existing full file shows ChatGPT the level of detail to match.
  async function example() { const n = S.tree.notes.filter(x => { const m = /^02 Characters\/([^/]+)\/([^/]+)\.md$/.exec(x); return m && m[1] !== m[2] && !/gallery|continuity/i.test(m[2]); }); const lead = /\[\[([^\]|]+)/.exec(read)?.[1], f = n.find(x => x.startsWith(`02 Characters/${lead}/`)) || n[0]; return f ? `\n\nAN EXISTING CHARACTER FILE\nMatch its depth, tone and layout. Never reuse its content for this character.\n${(await P.note(f)).slice(0, 24000)}` : ''; }
  async function write(c, step, change) {
    const like = await example(), ask0 = change ? `${TELL()}\n\n${about(c)}\n\nCURRENT CHARACTER FILE\n=== NOTE\n${c.draft.note}\n=== FILE\n${c.draft.file}\n\nThe author wants this changed: ${change}\n\nChange only what that needs, and return both parts complete.\n\n${SHAPE}` : `${TELL()}\n\n${about(c)}\n\nThe questions are answered. Write the character file. Use every choice. Where the author chose several options for one question, combine them into one believable person.\n\n${SHAPE}${like}`, base = [{ who: 'user', text: ask0 }];
    const get = async m => { for (let i = 0; i < 2; i++) { const d = cut(await ask('openai', i ? [...m, { who: 'user', text: `That was incomplete. Return both parts, complete.\n\n${SHAPE}` }] : m, lore(), 'You build characters for long-running graphic novels.')); if (whole(d)) return d; } throw new Error('The character file came back incomplete. Try again.'); };
    const check = async (d, again) => { step(again ? 'Claude is checking the corrections' : 'Claude is checking the character', again ? 'again' : 'check'); const v = await P.claudeJson(`Check this new character file for ${nameOf(c)}.\n- Flag anything that contradicts the story notes, a finished episode, or another character.\n- Flag anything the timeline keeps for later that appears under Public biography or in a chapter marked Public.\n- Flag places where the file ignores or contradicts what the author chose, or contradicts itself.\n- Flag physical details that disagree between the note and the file.\n- Don’t flag new inventions that fit, and don’t ask questions.\n\n${about(c)}\n\n=== NOTE\n${d.note}\n=== FILE\n${d.file}\n\nReturn: {"problems":["what is wrong and what to do instead"]}`, [], lore()); return (Array.isArray(v.problems) ? v.problems : []).map(String).filter(Boolean); };
    step(change ? 'ChatGPT is changing the character file' : 'ChatGPT is writing the character file', 'write'); let d = await get(base); c.draft = d; c.problems = []; c.unchecked = true; c.at = 'file'; c.changed = true; await push();
    let bad = await check(d); if (bad.length) { step(`ChatGPT is correcting ${bad.length} thing${bad.length > 1 ? 's' : ''} Claude found`, 'fix'); d = await get([...base, { who: 'openai', text: `=== NOTE\n${d.note}\n=== FILE\n${d.file}` }, { who: 'user', text: `Correct these problems and return both parts complete.\n${bad.join('\n')}\n\n${SHAPE}` }]); c.draft = d; await push(); bad = await check(d, true); }
    c.problems = bad; c.unchecked = false; c.ask = '';
  }
  const build = (c, change) => job(key(c), change ? 'castchange' : 'castfile', step => write(c, step, change))();
  // ChatGPT answers everything that is left with its own recommendations, then writes the file.
  const finish = c => job(key(c), 'castrest', async step => {
    for (const [k, t] of ROUNDS) { if (!c.rounds[k]) { step(`ChatGPT is deciding: ${t.toLowerCase()}`, 'rest'); c.rounds[k] = await makeRound(c, k); } for (const q of c.rounds[k].questions) if (!answered(q)) { q.on = [...q.pick]; q.gpt = true; } if (k === 'who') setName(c); await push(); }
    await write(c, step);
  })();

  /* ---------- saving ---------- */
  async function approve(c) {
    const name = clean(c.name || ''); if (!name) throw new Error('Give the character a name first.'); if (!whole(c.draft)) throw new Error('The file is missing a part. Every section needs something written in it.');
    const slug = name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, ''), st = X.st(), dir = `02 Characters/${name}`, short = `${dir}/${name}.md`, full = `${dir}/${slug === name ? `${slug}-File` : slug}.md`, tag = P.tag();
    if (S.tree.notes.includes(short) && st.notes[short] == null) throw new Error(`Your vault already has a character called ${name}. Change the name, or edit that note instead.`);
    const head = (kind) => `---\ntitle: ${name}\ncharacter_id: ${slug.toLowerCase()}\nproject: ${S.proj.name}\nstatus: approved\nversion: "1.0"\nupdated: ${P.today()}\ntags: [${tag}, character, spoilers${kind ? `, ${kind}` : ''}]\n---\n\n# ${name}\n\n`, link = full.split('/').pop().replace(/\.md$/, '');
    await P.put(st, full, `${head()}Only what is marked Public is cleared for viewers.\n\n${c.draft.file}\n`);
    await P.put(st, short, `${head()}${c.draft.note}\n\n## References and authority\nFull source: [[${link}]].\n\nNo reference art has been approved yet.\n`);
    if (S.tree.notes.includes(INDEX)) { const n = await api('note', null, { p: S.proj.id, path: INDEX }), t = Series.castAdd(n.text, name, link); if (t !== n.text) { const r = await api('note', { p: S.proj.id, path: INDEX, text: t, mtime: n.mtime }); st.notes[INDEX] = r.mtime; } }
    c.name = name; c.fixed = true; c.approved = true; c.changed = false; await push(); S.tree = await api('tree', null, { p: S.proj.id }); await load(); P.draw(); toast(`${name} is saved to your vault. Plans and scripts will use them from now on.`);
  }

  /* ---------- the tab ---------- */
  function start(name, role, more) { const id = Date.now().toString(36), c = { id, name: clean(name || ''), fixed: !!clean(name || ''), role: role || '', known: more || '', rounds: {}, at: 'who' }; all()[id] = c; pick = id; first = known = ''; P.draw(); return open(c, 'who'); }
  function view() {
    const mine = Object.values(all()), cur = all()[pick] || null, done = finished(), left = waiting.filter(w => !started(w.name));
    const row = (t, sub, state, go, on) => btn([t, h('div', { className: 'soft clip' }, sub || ''), h('span', { className: 'state ' + state[0] }, state[1])], go, { 'aria-current': String(on) }), look = id => () => { pick = id; P.draw(); render(); };
    const st = c => busy.has(key(c)) ? ['working', 'ChatGPT is working'] : c.approved && !c.changed ? ['finished', 'Approved'] : c.draft ? ['review', c.unchecked ? 'Draft saved, not checked yet' : 'Ready to review'] : ['review', `Round ${Math.max(1, Object.keys(c.rounds).length)} of ${ROUNDS.length}`];
    return h('div', { className: 'notes rulebook' }, h('nav', { className: 'list', 'aria-label': 'Characters' }, btn('New character', look(null), { className: 'main', style: 'margin-bottom:14px;text-align:center;background:var(--cyan);color:#04121a' }),
      mine.some(c => !c.approved || c.changed) && [h('h3', {}, 'Being built'), mine.filter(c => !c.approved || c.changed).map(c => row(nameOf(c), '', st(c), look(c.id), c.id === pick))],
      left.length > 0 && [h('h3', {}, 'Waiting for a file'), left.map(w => row(w.name, w.role, ['none', 'Not built yet'], async () => { pick = 'w:' + w.name; render(); }, pick === 'w:' + w.name))],
      done.length > 0 && [h('h3', {}, 'In your vault'), done.map(n => { const c = started(n); return row(n, '', ['finished', 'Has a file'], c ? look(c.id) : () => { pick = 'v:' + n; render(); }, c ? pick === c.id : pick === 'v:' + n); })]),
      h('div', { className: 'paper scroll' }, cur ? one(cur) : /^w:/.test(pick || '') ? begin(waiting.find(w => 'w:' + w.name === pick)) : /^v:/.test(pick || '') ? inVault(pick.slice(2)) : begin()));
  }
  const inVault = n => h('div', { className: 'stack' }, h('h1', {}, n), h('p', {}, 'This character already has a file in your vault, and plans and scripts use it.'), h('div', { className: 'row' }, btn('Open the note', () => P.openNote(`02 Characters/${n}/${n}.md`), { className: 'main' })));
  function begin(w) {
    return h('div', { className: 'stack' }, h('h1', {}, w ? w.name : 'New character'), h('p', {}, w ? w.role : 'ChatGPT asks multiple-choice questions, one round at a time, and recommends an answer to each. Choose one, several or all of the options, or write your own.'),
      !w && field('Name', h('input', { value: first, oninput: e => first = e.target.value }), 'Optional. Leave it blank and ChatGPT suggests some.'), field('Anything you already know?', h('textarea', { rows: 4, value: known, oninput: e => known = e.target.value }), 'Optional. A look, a role, a feeling, or who they matter to.'),
      h('div', { className: 'row' }, btn('Start the questions', () => { const n = w ? w.name : clean(first); if (n && (started(n) || finished().some(x => x.toLowerCase() === n.toLowerCase()))) throw new Error(`There is already a character called ${n}.`); return start(n, w?.role, known.trim()); }, { className: 'main' })),
      h('p', { className: 'soft' }, `There are ${ROUNDS.length} short rounds: ${ROUNDS.map(r => r[1].toLowerCase()).join(', ')}. You can hand the rest to ChatGPT at any point.`));
  }
  function one(c) {
    const k = key(c), run = busy.has(k), at = c.at || 'who', here = c.rounds[at], n = ROUNDS.findIndex(r => r[0] === at), draft = at === 'file' && c.draft;
    const bar = h('section', { className: 'track', 'aria-label': 'Character progress' }, h('div', { className: 'row' }, h('b', { className: 'grow' }, draft ? 'Character file' : `Round ${n + 1} of ${ROUNDS.length}: ${ROUNDS[n][1]}`), h('span', { className: 'soft' }, `${ROUNDS.filter(([x]) => c.rounds[x]?.questions.every(answered)).length} rounds answered`)),
      h('div', { className: 'segs' }, [...ROUNDS.map(([x, t]) => [x, t, c.rounds[x] ? c.rounds[x].questions.every(answered) ? 'finished' : 'review' : 'begun']), ['file', 'Character file', c.draft ? c.approved && !c.changed ? 'finished' : 'review' : 'begun']].map(([x, t, s]) => c.rounds[x] || x === 'file' && c.draft ? h('button', { type: 'button', className: `seg ${s}${x === at ? ' here' : ''}`, title: t, 'aria-label': t, onclick: act(async () => { c.at = x; touch(); render(); }) }) : h('span', { className: `seg ${s}`, title: t }))));
    return h('div', { className: 'stack' }, h('h1', {}, nameOf(c)), c.role && h('p', { className: 'soft', style: 'margin:0' }, c.role), bar, wait(k), draft ? file(c, run) : here ? round(c, at, here, run) : !run && h('div', {}, btn('Get the questions', () => open(c, at), { className: 'main' })));
  }
  function round(c, k, r, run) {
    const save = () => { if (c.draft) c.stale = true; touch(); }, open_ = r.questions.filter(q => !answered(q)), nk = next(c), i = ROUNDS.findIndex(x => x[0] === k), after = ROUNDS[i + 1]?.[0];
    const go = async () => { const m = r.questions.filter(q => !answered(q)).length; if (m) throw new Error(`${m} question${m > 1 ? 's are' : ' is'} still open. Answer ${m > 1 ? 'them' : 'it'}, or use ChatGPT’s picks.`); if (k === 'who') setName(c); if (after && c.rounds[after]) { c.at = after; touch(); return render(); } if (nk) return open(c, nk); if (c.draft && !c.stale) { c.at = 'file'; touch(); return render(); } c.stale = false; return build(c); };
    const card = (q, j) => { const box = h('section', { 'aria-label': q.q }), paint = () => { const ok = answered(q); box.className = `beat quiz${ok ? '' : ' needs'}`; const set = f => { f(); q.gpt = false; save(); paint(); count(); };
      box.replaceChildren(h('div', { className: 'top' }, h('span', { className: 'num' }, String(j + 1)), h('h3', { className: 'grow' }, q.q), h('span', { className: 'state ' + (ok ? 'finished' : 'review') }, ok ? q.gpt ? 'ChatGPT’s pick' : q.on.length > 1 ? `${q.on.length} chosen` : 'Answered' : 'Choose one or more')),
        h('div', { className: 'options' }, q.options.map((o, x) => h('button', { type: 'button', className: 'option', 'aria-pressed': String(q.on.includes(x)), disabled: run, onclick: () => set(() => { q.on = q.on.includes(x) ? q.on.filter(y => y !== x) : [...q.on, x]; }) }, h('span', { className: 'tick', 'aria-hidden': 'true' }), h('span', { className: 'grow' }, h('b', {}, o.text), q.pick.includes(x) && h('span', { className: 'pickme' }, 'ChatGPT recommends'), o.detail && h('span', { className: 'soft' }, o.detail))))),
        q.why && h('p', { className: 'why' }, h('b', {}, 'Why: '), q.why),
        h('div', { className: 'row' }, btn('Use ChatGPT’s pick', () => set(() => { q.on = [...q.pick]; }), { disabled: run }), btn(`Use all ${q.options.length}`, () => set(() => { q.on = q.options.map((_, x) => x); }), { disabled: run })),
        h('div', {}, own)); }, own = h('input', { value: q.own, disabled: run, placeholder: 'Or write your own, or add to your choice', 'aria-label': `Your own answer: ${q.q}`, oninput: e => { q.own = e.target.value; q.gpt = false; save(); }, onchange: () => { paint(); count(); } }); paint(); return box; };
    const tally = h('span', { className: 'soft', role: 'status' }), count = () => { const m = r.questions.filter(q => !answered(q)).length; tally.textContent = m ? `${r.questions.length - m} of ${r.questions.length} answered` : 'All answered'; }; count();
    const forward = after ? c.rounds[after] ? `Next: ${ROUNDS[i + 1][1].toLowerCase()}` : `Continue to ${ROUNDS.find(x => x[0] === nk)[1].toLowerCase()}` : c.draft && !c.stale ? 'See the character file' : c.draft ? 'Write the file again' : 'Write the character file';
    return h('div', { className: 'stack' }, h('div', { className: 'beats' }, r.questions.map(card)), h('div', { className: 'row' }, btn(forward, go, { className: 'main', disabled: run }), open_.length > 0 && btn('Use ChatGPT’s picks for the open ones', () => { r.questions.forEach(q => { if (!answered(q)) { q.on = [...q.pick]; q.gpt = true; } }); save(); render(); }, { disabled: run }), btn('New questions', async () => { if (await confirmBox('Ask different questions?', 'This round’s questions and your answers to them are replaced.', 'Ask again')) await open(c, k); }, { className: 'quiet', disabled: run }), tally),
      !c.draft && h('div', { className: 'yours calm' }, h('b', {}, 'Rather not answer the rest?'), h('p', {}, 'ChatGPT answers every open question with its own recommendation, keeps everything you chose, and writes the character file.'), h('div', {}, btn('Let ChatGPT finish the character', () => finish(c), { disabled: run }))),
      h('div', {}, btn('Remove this character', () => drop(c), { className: 'quiet', disabled: run })));
  }
  async function drop(c) { if (!await confirmBox(`Remove ${nameOf(c)}?`, 'The questions, your answers and any draft here are deleted. Notes already saved in your vault stay.', 'Remove')) return; delete all()[c.id]; pick = null; await push(); render(); }
  const editing = new Set();
  function file(c, run) {
    const d = c.draft, ed = editing.has(c.id), change = () => { c.changed = true; touch(); };
    return h('div', { className: 'stack' }, c.problems?.length > 0 && h('div', { className: 'issues' }, h('b', {}, 'Claude still has questions about these'), h('ul', {}, c.problems.map(x => h('li', {}, x))), h('div', { style: 'margin-top:12px' }, btn('Let ChatGPT fix these', () => build(c, `Fix these problems:\n${c.problems.join('\n')}`), { disabled: run }))),
      !run && c.unchecked && h('div', { className: 'issues' }, h('b', {}, 'Claude hasn’t finished checking this draft'), h('p', {}, 'The draft is saved. You can read and edit it now, or have it written and checked again.'), btn('Write and check it again', () => build(c), { className: 'main' })),
      field('Name', h('input', { value: c.name, disabled: run || c.approved, oninput: e => { c.name = e.target.value; c.fixed = true; change(); } }), c.approved && 'To rename a saved character, rename the notes in Obsidian.'),
      h('div', { className: 'row' }, h('h2', { className: 'grow' }, 'Production note'), btn(ed ? 'Done editing' : 'Edit', () => { ed ? editing.delete(c.id) : editing.add(c.id); render(); }, { disabled: run })), ed ? h('textarea', { rows: 16, 'aria-label': 'Production note', value: d.note, oninput: e => { d.note = e.target.value; change(); } }) : h('div', { className: 'read' }, md(d.note)),
      h('h2', {}, 'Full character file'), ed ? h('textarea', { rows: 30, 'aria-label': 'Full character file', value: d.file, oninput: e => { d.file = e.target.value; change(); } }) : h('div', { className: 'read' }, md(d.file)),
      field('Ask ChatGPT to change something', h('textarea', { rows: 2, value: c.ask || '', oninput: e => { c.ask = e.target.value; touch(); } })),
      h('div', { className: 'row' }, btn('Send to ChatGPT', () => { if (!(c.ask || '').trim()) throw new Error('Say what to change first.'); return build(c, c.ask.trim()); }, { disabled: run }), btn(c.approved ? 'Save changes to vault' : 'Approve and save to vault', async () => { if (c.unchecked && !await confirmBox('Approve without Claude’s check?', 'Claude hasn’t finished checking this character for contradictions.', 'Approve anyway')) return; if (c.problems?.length && !await confirmBox('Approve with open questions?', c.problems.join(' '), 'Approve anyway')) return; await approve(c); }, { className: 'main', disabled: run })));
  }
  return { load, view, ROUNDS };
};
