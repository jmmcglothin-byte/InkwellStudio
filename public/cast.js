// Characters: built with ChatGPT through multiple-choice questions, one round at a time, then written up as a full character file.
// Later panels copy a character's art, so a wrong hand there would come back in every episode.
const HANDS = 'HANDS. Every visible human hand has four fingers and one thumb. The middle finger is the longest, the knuckles follow a gentle curve, and the fingers bend only toward the palm. A hand with nothing to do is relaxed and slightly curled. With the arms hanging, the thumbs point forward. An open hand is about as long as the face from chin to hairline, and each wrist lines up with its forearm. Where fingers overlap, or a hand is seen from the side, draw only the fingers that show. If the notes say something different about a hand, the notes win.';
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
  let pick = null, first = '', known = ''; const NOART = 'No reference art has been approved yet.';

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
  async function write(c, step, change, sort) {
    const like = await example(), ask0 = sort ? `${TELL()}\n\n${about(c)}\n\nThis is the character file so far.\n\n${SHAPE}` : change ? `${TELL()}\n\n${about(c)}\n\nCURRENT CHARACTER FILE\n=== NOTE\n${c.draft.note}\n=== FILE\n${c.draft.file}\n\nThe author wants this changed: ${change}\n\nChange only what that needs, and return both parts complete.\n\n${SHAPE}` : `${TELL()}\n\n${about(c)}\n\nThe questions are answered. Write the character file. Use every choice. Where the author chose several options for one question, combine them into one believable person.\n\n${SHAPE}${like}`, base = [{ who: 'user', text: ask0 }];
    let did = []; const get = async m => { for (let i = 0; i < 2; i++) { const x = Fixes.cut(await ask('openai', i ? [...m, { who: 'user', text: `That was incomplete. Return both parts, complete.\n\n${SHAPE}` }] : m, lore(), 'You build characters for long-running graphic novels.')), d = cut(x.text); if (whole(d)) { did = x.did; return d; } } throw new Error('The character file came back incomplete. Try again.'); };
    const prior = sort && Fixes.read(c.problems), check = async (d, log) => { const again = log.length > 0; step(again ? 'Claude is checking the corrections' : 'Claude is checking the character', again ? 'again' : 'check'); const v = await P.claudeJson(`Check this new character file for ${nameOf(c)}.\n- Flag anything that contradicts the story notes, a finished episode, or another character.\n- Flag anything the timeline keeps for later that appears under Public biography or in a chapter marked Public.\n- Flag places where the file ignores or contradicts what the author chose, or contradicts itself.\n- Flag physical details that disagree between the note and the file.\n- Don’t flag new inventions that fit, and don’t ask questions.\n\n${about(c)}\n\n=== NOTE\n${d.note}\n=== FILE\n${d.file}${Fixes.past(log, prior)}\n\n${Fixes.SHAPE()}`, [], lore()); return Fixes.read(v.problems); };
    let d = c.draft; if (!sort) { step(change ? 'ChatGPT is changing the character file' : 'ChatGPT is writing the character file', 'write'); d = await get(base); } c.draft = d; c.unchecked = true; c.at = 'file'; c.changed = true; await push();
    const r = await Fixes.settle({ free: X.free(), check: log => check(d, log), fix: async (bad, n, label) => { step(label, 'fix'); d = await get([...base, { who: 'openai', text: `=== NOTE\n${d.note}\n=== FILE\n${d.file}` }, { who: 'user', text: `${Fixes.ask(bad, X.free(), 'both parts complete')}\n\n${SHAPE}\n\n${Fixes.REPORT}` }]); c.draft = d; await push(); return did; } });
    c.fixes = r.log; c.problems = r.bad; c.unchecked = false; c.ask = '';
  }
  const sortOut = c => job(key(c), 'castfix', step => write(c, step, '', true))();
  const build = (c, change) => job(key(c), change ? 'castchange' : 'castfile', step => write(c, step, change))();
  // ChatGPT answers everything that is left with its own recommendations, then writes the file.
  const finish = c => job(key(c), 'castrest', async step => {
    for (const [k, t] of ROUNDS) { if (!c.rounds[k]) { step(`ChatGPT is deciding: ${t.toLowerCase()}`, 'rest'); c.rounds[k] = await makeRound(c, k); } for (const q of c.rounds[k].questions) if (!answered(q)) { q.on = [...q.pick]; q.gpt = true; } if (k === 'who') setName(c); await push(); }
    await write(c, step);
  })();

  /* ---------- saving ---------- */
  async function approve(c) {
    const name = clean(c.name || ''); if (!name) throw new Error('Give the character a name first.'); if (!whole(c.draft)) throw new Error('The file is missing a part. Every section needs something written in it.');
    const slug = name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, ''), st = X.st(), dir = `02 Characters/${name}`, short = `${dir}/${name}.md`, full = `${dir}/${slug === name ? `${slug}-File` : slug}.md`, tag = P.tag(), facePic = Book.face(name, S.tree.images), gal = Book.need(name, S.tree.notes).find(n => /gallery/i.test(n));
    if (S.tree.notes.includes(short) && st.notes[short] == null) throw new Error(`Your vault already has a character called ${name}. Change the name, or edit that note instead.`);
    const head = (kind) => `---\ntitle: ${name}\ncharacter_id: ${slug.toLowerCase()}\nproject: ${S.proj.name}\nstatus: approved\nversion: "1.0"\nupdated: ${P.today()}\ntags: [${tag}, character, spoilers${kind ? `, ${kind}` : ''}]\n---\n\n# ${name}\n\n`, link = full.split('/').pop().replace(/\.md$/, '');
    await P.put(st, full, `${head()}Only what is marked Public is cleared for viewers.\n\n${c.draft.file}\n`);
    await P.put(st, short, `${head()}${facePic ? `![[${facePic}|800]]\n\n` : ''}${c.draft.note}\n\n## References and authority\nFull source: [[${link}]].\n\n${gal ? `[[${Book.stem(gal)}]]` : NOART}\n`);
    if (S.tree.notes.includes(INDEX)) { const n = await api('note', null, { p: S.proj.id, path: INDEX }), t = Series.castAdd(n.text, name, link); if (t !== n.text) { const r = await api('note', { p: S.proj.id, path: INDEX, text: t, mtime: n.mtime }); st.notes[INDEX] = r.mtime; } }
    c.name = name; c.fixed = true; c.approved = true; c.changed = false; editing.delete(c.id); await push(); S.tree = await api('tree', null, { p: S.proj.id }); await load(); tools.delete(c.id); books.delete(name); await getBook(name); P.draw(); toast(`${name} is saved to your vault. Next, make their character panels.`);
  }

  /* ---------- the tab ---------- */
  function start(name, role, more) { const id = Date.now().toString(36), c = { id, name: clean(name || ''), fixed: !!clean(name || ''), role: role || '', known: more || '', rounds: {}, at: 'who' }; all()[id] = c; pick = id; first = known = ''; P.draw(); return open(c, 'who'); }
  function view() {
    const mine = Object.values(all()), cur = all()[pick] || null, done = finished(), left = waiting.filter(w => !started(w.name));
    const row = (t, sub, state, go, on) => btn([t, h('div', { className: 'soft clip' }, sub || ''), h('span', { className: 'state ' + state[0] }, state[1])], go, { 'aria-current': String(on) }), look = id => () => { pick = id; P.draw(); render(); };
    const st = c => busy.has(key(c)) ? ['working', 'ChatGPT is working'] : c.approved && !c.changed ? ['finished', 'Approved'] : c.draft ? ['review', c.unchecked ? 'Draft saved, not checked yet' : 'Ready to review'] : ['review', `Round ${Math.max(1, Object.keys(c.rounds).length)} of ${ROUNDS.length}`];
    if (shown && $('#dialog').open) queueMicrotask(() => { if (shown && $('#dialog').open) shown(); });
    return h('div', { className: 'notes rulebook' }, h('nav', { className: 'list', 'aria-label': 'Characters' }, btn('New character', look(null), { className: 'main', style: 'margin-bottom:14px;text-align:center;background:var(--fill,var(--cyan))!important;color:var(--on)' }),
      mine.some(c => !c.approved || c.changed) && [h('h3', {}, 'Being built'), mine.filter(c => !c.approved || c.changed).map(c => row(nameOf(c), '', st(c), look(c.id), c.id === pick))],
      done.length > 0 && [h('h3', {}, 'Finished characters'), done.filter(n => !(started(n)?.changed)).map(n => { const c = started(n), pic = Book.face(n, S.tree.images); return btn([h('span', { className: 'facepic', 'aria-hidden': 'true' }, pic ? h('img', { src: vaultPic(pic), alt: '', loading: 'lazy', decoding: 'async', className: Book.group(pic) === 'portrait' ? '' : 'whole' }) : n[0]), h('span', { className: 'grow' }, n, !pic && h('span', { className: 'state none' }, 'No panels yet'))], c ? look(c.id) : () => { pick = 'v:' + n; render(); }, { className: 'who', 'aria-current': String(c ? pick === c.id : pick === 'v:' + n) }); })],
      left.length > 0 && [h('h3', {}, 'Waiting for a file'), left.map(w => row(w.name, w.role, ['none', 'Not built yet'], async () => { pick = 'w:' + w.name; render(); }, pick === 'w:' + w.name))]),
      h('div', { className: 'paper scroll' }, cur ? one(cur) : /^w:/.test(pick || '') ? begin(waiting.find(w => 'w:' + w.name === pick)) : /^v:/.test(pick || '') ? inVault(pick.slice(2)) : begin()));
  }
  const inVault = n => bookPage(n);
  function begin(w) {
    return h('div', { className: 'stack' }, h('h1', {}, w ? w.name : 'New character'), h('p', {}, w ? w.role : 'ChatGPT asks multiple-choice questions, one round at a time, and recommends an answer to each. Choose one, several or all of the options, or write your own.'),
      !w && field('Name', h('input', { value: first, oninput: e => first = e.target.value }), 'Optional. Leave it blank and ChatGPT suggests some.'), field('Anything you already know?', h('textarea', { rows: 4, value: known, oninput: e => known = e.target.value }), 'Optional. A look, a role, a feeling, or who they matter to.'),
      h('div', { className: 'row' }, btn('Start the questions', () => { const n = w ? w.name : clean(first); if (n && (started(n) || finished().some(x => x.toLowerCase() === n.toLowerCase()))) throw new Error(`There is already a character called ${n}.`); return start(n, w?.role, known.trim()); }, { className: 'main' })),
      h('p', { className: 'soft' }, `There are ${ROUNDS.length} short rounds: ${ROUNDS.map(r => r[1].toLowerCase()).join(', ')}. You can hand the rest to ChatGPT at any point.`));
  }
  const tools = new Set();
  function one(c) {
    if (c.approved && !c.changed && !busy.has(key(c)) && !tools.has(c.id) && finished().includes(c.name)) return bookPage(c.name, c);
    const k = key(c), run = busy.has(k), at = c.at || 'who', here = c.rounds[at], n = ROUNDS.findIndex(r => r[0] === at), draft = at === 'file' && c.draft;
    const bar = h('section', { className: 'track', 'aria-label': 'Character progress' }, h('div', { className: 'row' }, h('b', { className: 'grow' }, draft ? 'Character file' : `Round ${n + 1} of ${ROUNDS.length}: ${ROUNDS[n][1]}`), h('span', { className: 'soft' }, `${ROUNDS.filter(([x]) => c.rounds[x]?.questions.every(answered)).length} rounds answered`)),
      h('div', { className: 'segs' }, [...ROUNDS.map(([x, t]) => [x, t, c.rounds[x] ? c.rounds[x].questions.every(answered) ? 'finished' : 'review' : 'begun']), ['file', 'Character file', c.draft ? c.approved && !c.changed ? 'finished' : 'review' : 'begun']].map(([x, t, s]) => c.rounds[x] || x === 'file' && c.draft ? h('button', { type: 'button', className: `seg ${s}${x === at ? ' here' : ''}`, title: t, 'aria-label': t, onclick: act(async () => { c.at = x; touch(); render(); }) }) : h('span', { className: `seg ${s}`, title: t }))));
    return h('div', { className: 'stack' }, h('div', { className: 'row' }, h('h1', { className: 'grow' }, nameOf(c)), tools.has(c.id) && c.approved && !c.changed && btn('Back to the book', () => { tools.delete(c.id); render(); })), c.role && h('p', { className: 'soft', style: 'margin:0' }, c.role), bar, wait(k), draft ? file(c, run) : here ? round(c, at, here, run) : !run && h('div', {}, btn('Get the questions', () => open(c, at), { className: 'main' })));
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
    return h('div', { className: 'stack' }, Fixes.box(Fixes.read(c.problems), X.free(), () => sortOut(c), run), !run && Fixes.did(c.fixes),
      !run && c.unchecked && h('div', { className: 'issues' }, h('b', {}, 'Claude hasn’t finished checking this draft'), h('p', {}, 'The draft is saved. You can read and edit it now, or finish the check.'), btn('Finish the check', () => sortOut(c), { className: 'main' })),
      field('Name', h('input', { value: c.name, disabled: run || c.approved, oninput: e => { c.name = e.target.value; c.fixed = true; change(); } }), c.approved && 'To rename a saved character, rename the notes in Obsidian.'),
      h('div', { className: 'row' }, h('h2', { className: 'grow' }, ed ? 'Production note' : 'Read it through'), btn(ed ? 'Done editing' : 'Edit', () => { ed ? editing.delete(c.id) : editing.add(c.id); render(); }, { disabled: run })),
      ed ? [h('textarea', { rows: 16, 'aria-label': 'Production note', value: d.note, oninput: e => { d.note = e.target.value; change(); } }), h('h2', {}, 'Full character file'), h('textarea', { rows: 30, 'aria-label': 'Full character file', value: d.file, oninput: e => { d.file = e.target.value; change(); } })] : pages(draftBook(c)),
      field('Ask ChatGPT to change something', h('textarea', { rows: 2, value: c.ask || '', oninput: e => { c.ask = e.target.value; touch(); } })),
      h('div', { className: 'row' }, btn('Send to ChatGPT', () => { if (!(c.ask || '').trim()) throw new Error('Say what to change first.'); return build(c, c.ask.trim()); }, { disabled: run }), btn(c.approved ? 'Save changes to vault' : 'Approve and save to vault', async () => { if (c.unchecked && !await confirmBox('Approve without Claude’s check?', 'Claude hasn’t finished checking this character for contradictions.', 'Approve anyway')) return; if (c.problems?.length && !await confirmBox('Approve with open questions?', Fixes.words(Fixes.read(c.problems)), 'Approve anyway')) return; await approve(c); }, { className: 'main', disabled: run })));
  }

  /* ---------- the book: a finished character's notes and art on one page ---------- */
  const books = new Map(); let shown = null;
  const vaultPic = path => '/api/image?' + new URLSearchParams({ p: S.proj.id, path }), bid = n => S.proj.id + '/' + n;
  async function getBook(n) {
    const tree = S.tree, read = {}; for (const f of Book.need(n, tree.notes)) read[f] = await P.note(f);
    const was = books.get(bid(n)), mark = JSON.stringify(read) + tree.images.filter(i => i.includes(`/${n}/`)).join(); books.set(bid(n), { tree, mark, book: Book.make(n, tree.notes, tree.images, read) }); return !was || was.mark !== mark;
  }
  // Edits made in Obsidian show up the next time the app looks at the vault.
  function bookOf(n) { const b = books.get(bid(n)); if (!b || b.tree !== S.tree && !b.loading) { if (b) b.loading = true; getBook(n).then(changed => { if (changed && S.view === 'cast') P.draw(); }).catch(e => { if (b) b.loading = false; toast(e.message, true); }); } return b?.book; }
  const draftBook = c => { const n = clean(c.name || '') || 'New character', a = `02 Characters/${n}/${n}.md`, b = `02 Characters/${n}/File.md`; return Book.make(n, [a, b], S.tree.images, { [a]: c.draft.note, [b]: c.draft.file }); };
  // A heading inside a chapter sits beside its text, like the side notes in a printed book.
  function prose(text) { const out = []; for (const el of md(text)) { if (/^H[34]$/.test(el.tagName)) out.push(h('section', { className: 'passage' }, el, h('div', {}))); else if (out.length && out[out.length - 1].className === 'passage') out[out.length - 1].lastChild.append(el); else out.push(el); } return out; }
  const pic = (a, cls, go) => h('button', { type: 'button', className: cls, onclick: go, 'aria-label': `See ${a.title} at full size` }, h('img', { src: vaultPic(a.path), alt: a.title, decoding: 'async' }));
  function gallery(b, a) {
    const at = b.art.indexOf(a), go = n => gallery(b, b.art[(n + b.art.length) % b.art.length]);
    show(null); P.openLook(h('a', { href: vaultPic(a.path), target: '_blank', title: 'Open at full size' }, h('img', { className: 'huge fit', src: vaultPic(a.path), alt: a.title })), h('div', { className: 'stack side' }, h('div', { className: 'row' }, h('h2', { className: 'grow' }, a.title), btn('Close', P.closeLook)), a.about && h('p', {}, a.about), h('p', { className: 'soft' }, `${at + 1} of ${b.art.length}`), b.art.length > 1 && h('div', { className: 'row' }, btn('Previous', () => go(at - 1)), btn('Next', () => go(at + 1)))));
  }
  function pages(b, c, top) {
    const hero = b.art.find(a => a.path === b.hero), jump = i => { const el = document.getElementById('chapter-' + i); el?.scrollIntoView(); };
    const parts = []; b.chapters.forEach((x, i) => { const l = parts[parts.length - 1]; if (l && l.who === x.who) l.list.push([x, i]); else parts.push({ who: x.who, list: [[x, i]] }); });
    return h('article', { className: 'book' }, h('div', { className: 'opening' + (hero ? '' : ' plain') }, hero && pic(hero, 'hero', () => gallery(b, hero)), h('div', { className: 'opener' }, h('h1', {}, b.title), top, b.lead && h('div', { className: 'lead' + (/^\p{L}/u.test(b.lead) ? ' cap' : '') }, md(b.lead)))),
      b.facts && h('section', { className: 'glance' }, h('h2', {}, 'At a glance'), md(b.facts)),
      c !== false && panelRow(b),
      b.chapters.length > 3 && h('nav', { className: 'contents', 'aria-label': 'Contents' }, h('h2', {}, 'Contents'), h('div', {}, parts.map(p => h('section', {}, p.who && h('p', { className: 'soft' }, p.who), p.list.map(([x, i]) => btn(x.title, () => jump(i))))))),
      b.chapters.map((x, i) => h('section', { className: 'chapter', id: 'chapter-' + i }, h('h2', {}, x.title), x.who && h('p', { className: 'soft' }, x.who), x.plates.map(a => h('figure', {}, pic(a, 'plate-art', () => gallery(b, a)), a.about && h('figcaption', {}, a.about))), prose(x.text))),
      (b.sources || b.intro.length > 0) && h('section', { className: 'colophon' }, h('h2', {}, 'About this file'), md([...b.intro, b.sources].filter(Boolean).join('\n\n'))));
  }
  function bookPage(n, c) {
    const b = bookOf(n); if (!b) return h('p', { className: 'soft', role: 'status' }, 'Opening the file.');
    return pages(b, null, h('div', { className: 'row' }, btn('Open the note', () => P.openNote(b.short)), b.full && btn('Open the full file', () => P.openNote(b.full)), c && btn('Edit or change', () => { c.at = 'file'; tools.add(c.id); render(); })));
  }

  /* ---------- character panels: the same set of sheets for everyone ---------- */
  const PANELS = {
    portrait: ['Portrait', '1024x1536', 'Face, hair and build. The master for likeness.', 'A finished portrait illustration of this one character, seen from the thighs up, in a place that belongs to them, with dramatic light. Fill the whole image. No lettering except what is written on their clothes.'],
    turnaround: ['Turnaround', '1536x1024', 'All eight angles, full body.', 'A turnaround sheet of this one character on a plain light background: eight full-body views in 4 columns and 2 rows, in their everyday clothes, feet visible, neutral pose, even light. No lettering except what is written on their clothes.'],
    expressions: ['Expressions', '1536x1024', 'Twelve faces for acting.', 'An expression sheet of this one character: twelve head close-ups in 4 columns and 3 rows on a plain light background, each a different expression that suits how this character behaves, with a one-word or two-word label under each.'],
    wardrobe: ['Wardrobe', '1536x1024', 'What they wear, and when.', 'A wardrobe sheet of this one character: eight full-body figures in 4 columns and 2 rows on a plain light background, each in a different outfit from the notes, with a short label under each. Show only outfits that fit the notes. Same face, hair and build every time.'],
    kit: ['Belongings', '1536x1024', 'What they carry, up close.', 'A belongings sheet for this character: the things they carry and the details of their clothes, each drawn large and separate on a plain light background, with a short label under each.'],
    marks: ['Identifiers', '1536x1024', 'Scars and marks, up close.', 'A sheet of this character’s scars and other marks: one close-up for each mark in the notes, on the exact side of the body the notes say, with a short label naming the place under each.']
  };
  const sheet = (n, k) => ((X.st().sheets ||= {})[n] ||= {})[k] ||= { drafts: [], ask: '' }, akey = (n, k) => `castart/${n}/${k}`, call = n => /^the\s|['’]s\s/i.test(n) ? n : n.split(' ')[0], slugOf = n => n.normalize('NFD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'character';
  const visible = b => [b.facts, ...b.chapters.filter(x => /audience|production/.test(x.who) || !x.who).map(x => `${x.title}\n${x.text}`)].join('\n\n').replace(/^#+\s*/gm, '').slice(0, 9000);
  const wanted = b => Object.keys(PANELS).filter(k => k !== 'marks' || Book.GROUPS.marks.test(visible(b)) || sheetHas(b.name, 'marks')), sheetHas = (n, k) => X.st().sheets?.[n]?.[k]?.drafts.length > 0, missing = b => wanted(b).filter(k => !b.art.some(a => a.group === k));
  const drawIt = (b, k, body) => job(akey(b.name, k), 'castart', async step => { step(whoDraws(`ChatGPT is drawing the ${PANELS[k][0].toLowerCase()}`), 'draw'); const s = sheet(b.name, k), x = await api('picture', { p: S.proj.id, ep: 'Characters/' + slugOf(b.name), name: 'ref_' + k, size: PANELS[k][1], quality: P.quality, ...await body() }); s.drafts.push(x.path); s.see = x.path; s.saved = ''; await push(); })();
  // Their own approved art sets the likeness. One sheet from another character shows the drawing style and layout only.
  async function makePanel(b, k) {
    const own = b.art.filter(a => a.group !== k).sort((x, y) => (y.path === b.hero) - (x.path === b.hero)).slice(0, 4), other = finished().filter(n => n !== b.name).map(n => S.tree.images.filter(i => i.startsWith(`05 References/${n}/`) && i.split('/').length === 3 && !/[-_]r\d+c\d+\./i.test(i)).find(i => Book.group(i) === k)).find(Boolean), refs = [...own.map(a => a.path), ...(other ? [other] : [])].map(path => ({ root: 'vault', path }));
    return drawIt(b, k, async () => { const rule = k === 'turnaround' ? (/## Required eight-view turnaround\n([^#]*)/.exec((await P.note('06 Production/Workflows/Visual and Anatomy Rules.md')).replace(/\r\n/g, '\n')) || [, ''])[1].trim() : '', style = Series.locks(Series.prompt(P.N.master, 1)).split(/\n\n+/).filter(x => /^STYLE/.test(x)).join('\n\n');
      return { refs, prompt: `Make ONE character panel for the graphic novel ${S.proj.name.toUpperCase()}. ${PANELS[k][3]} This is a design reference, not a story panel, so ignore any rule about 9:16 framing, camera moves and caption space.\n\nCHARACTER: ${b.title}\n${b.lead}\n\n${visible(b)}\n${rule ? `\n${rule}\n` : ''}\n${own.length ? `Images 1 to ${own.length} are this same character, already approved. Match the face, hair, build, marks and clothes exactly.\n` : ''}${other ? `Image ${refs.length} is a DIFFERENT character. Use it only for the drawing style${k === 'portrait' ? '' : ' and the layout of the sheet'}. Do not copy that person’s face, hair, build, clothes, name or belongings.\n` : ''}\nLeft and right always mean the character’s own left and right. If the character is not human, adapt the sheet to the form the notes describe. If the character is under 18, keep them fully dressed in ordinary clothes for their age, and show marks only on the face, hands or lower arms. Do not add details that the notes don’t mention. No watermarks.\n\n${['expressions', 'kit'].includes(k) ? '' : `${HANDS}\n\n`}${style}` }; });
  }
  const show = fn => { const d = $('#dialog'); shown = fn; if (fn && !d.open) d.addEventListener('close', () => { shown = null; }, { once: true }); };
  // Approving puts the picture in the character's own folder, their gallery note and the cast index.
  async function approvePanel(b, k, path) {
    const n = b.name, s = sheet(n, k), first = call(n), x = await api('savereference', { p: S.proj.id, ep: 'Characters/' + slugOf(n), who: n, title: `${first}-${PANELS[k][0]}`.replace(/\s+/g, '-'), path }), old = s.path, st = X.st(); s.saved = path; s.path = x.path;
    const change = async (p, fn) => { let c = null; try { c = await api('note', null, { p: S.proj.id, path: p }); } catch (e) { if (e.status !== 404) throw e; } const text = fn(c ? c.text.replace(/\r\n/g, '\n') : ''); if (c && text === c.text.replace(/\r\n/g, '\n')) return; const r = await api('note', { p: S.proj.id, path: p, text: c && c.text.includes('\r\n') ? text.replace(/\n/g, '\r\n') : text, mtime: c ? c.mtime : null }); if (p in st.notes) st.notes[p] = r.mtime; };
    const taken = S.tree.notes.some(m => m.endsWith(`/${first} Reference Gallery.md`) && !m.startsWith(`05 References/${n}/`)), gal = b.galleries[0] || `05 References/${n}/${taken ? n : first} Reference Gallery.md`, swap = t => old ? t.split(old).join(x.path) : t;
    await change(gal, t => old && t.includes(old) ? swap(t) : Book.intoGallery(t, first, n, { path: x.path, about: PANELS[k][2] }));
    await change(b.short, t => { t = swap(t).replace(NOART, `[[${Book.stem(gal)}]]`); return k === 'portrait' && !/!\[\[/.test(t) ? t.replace(/^(# .+\n)/m, `$1\n![[${x.path}|800]]\n`) : t; });
    if (S.tree.notes.includes(INDEX)) await change(INDEX, t => t.split('\n').map(l => l.includes(`[[${n}]]`) ? l.replace('Not made yet', `[[${Book.stem(gal)}]]`) : l).join('\n'));
    await push(); S.tree = await api('tree', null, { p: S.proj.id }); await getBook(n);
  }
  function panelBox(n, k) {
    const b = bookOf(n), s = sheet(n, k), run = busy.has(akey(n, k)), sel = s.drafts.includes(s.see) ? s.see : s.drafts[s.drafts.length - 1], [t, , about] = PANELS[k], top = $('#dialog .stack.side')?.scrollTop, noFace = k !== 'portrait' && !b.art.length;
    show(() => panelBox(n, k));
    P.openLook(sel ? h('a', { href: P.media(sel), target: '_blank', title: 'Open at full size' }, h('img', { className: 'huge fit', src: P.media(sel), alt: `${n}, ${t}` })) : h('div', { className: 'plate empty' }, 'No image yet'), h('div', { className: 'stack side' }, h('div', { className: 'row' }, h('h2', { className: 'grow' }, t), btn('Close', P.closeLook)), h('p', { className: 'soft' }, `${n}. ${about}`), wait(akey(n, k)),
      !run && sel && [s.drafts.length > 1 && h('div', { className: 'strip' }, s.drafts.map(d => btn(h('img', { src: P.media(d), alt: Book.stem(d) }), () => { s.see = d; touch(); panelBox(n, k); }, { 'aria-pressed': String(d === sel) }))),
        s.saved === sel ? h('p', { className: 'good' }, 'Approved and saved to your vault') : h('div', {}, btn('Approve and save to vault', async () => { await approvePanel(b, k, sel); P.closeLook(); P.draw(); toast(`${t} is saved to your vault and added to ${n}’s page`); }, { className: 'main' })),
        field('Ask for a change', h('textarea', { rows: 3, value: s.ask || '', oninput: e => { s.ask = e.target.value; touch(); } })), h('div', {}, btn('Send to ChatGPT', () => { const x = (s.ask || '').trim(); if (!x) throw new Error('Say what to change first.'); s.ask = ''; return drawIt(b, k, async () => ({ prompt: P.editPrompt(x), refs: [{ root: 'media', path: sel }, ...b.art.filter(a => a.group !== k).slice(0, 4).map(a => ({ root: 'vault', path: a.path }))] })); }))],
      !run && noFace && h('p', { className: 'issues' }, 'Approve the portrait first, so this panel shows the same person.'),
      !run && h('div', { className: 'row' }, btn(sel ? 'Make it again from scratch' : 'Make with ChatGPT', () => makePanel(b, k), { className: sel ? '' : 'main', disabled: noFace })), !run && !sel && h('p', { className: 'soft' }, `${cost('Each drawing is')} It is drawn from the notes marked for the audience or for production, so nothing secret goes in.`)), top);
  }
  function panelRow(b) {
    const n = b.name, inVault_ = finished().includes(n); if (!inVault_ && !b.art.length) return null;
    const need = inVault_ ? missing(b) : [], going = Object.keys(PANELS).some(k => busy.has(akey(n, k))), todo = need.filter(k => !sheetHas(n, k) && !busy.has(akey(n, k))), noFace = !b.art.length;
    const made = a => { const k = Object.keys(PANELS).find(k => X.st().sheets?.[n]?.[k]?.path === a.path); return k; };
    return h('section', { className: 'panels' }, h('div', { className: 'row' }, h('h2', { className: 'grow' }, 'Character panels'), !going && todo.length > 0 && btn(noFace ? 'Make the portrait' : `Make ${todo.length === 1 ? 'the missing panel' : `the ${todo.length} missing panels`}`, async () => { const list = noFace ? ['portrait'] : todo; if (list.length > 1 && !await confirmBox(`Make ${list.length} panels?`, `ChatGPT draws ${list.map(k => PANELS[k][0].toLowerCase()).join(', ')}, each in its own new chat. ${cost('Each drawing is')} You approve each one before it is saved.`, 'Make them')) return; for (const k of list) await makePanel(b, k); }, { className: noFace ? 'main' : '' })),
      noFace && !going && todo.includes('portrait') && h('p', { className: 'soft' }, 'Start with the portrait. Once you approve it, every other panel is drawn to match it.'),
      h('div', { className: 'sheets' }, b.art.map(a => h('figure', {}, pic(a, 'artcard', () => made(a) ? panelBox(n, made(a)) : gallery(b, a)), h('figcaption', {}, a.title))),
        need.map(k => { const s = X.st().sheets?.[n]?.[k], run = busy.has(akey(n, k)), d = s?.see; return h('figure', {}, h('button', { type: 'button', className: 'artcard blank' + (d ? ' has' : ''), onclick: act(async () => panelBox(n, k)), 'aria-label': `${PANELS[k][0]}, ${run ? 'being drawn' : d ? 'ready to review' : 'not made yet'}` }, d ? h('img', { src: P.media(d), alt: '' }) : PANELS[k][0]), h('figcaption', {}, d && PANELS[k][0], h('span', { className: 'state ' + (run ? 'working' : d ? 'review' : 'none') }, run ? 'ChatGPT is drawing' : d ? 'Ready to review' : 'Not made yet'))); })));
  }
  return { load, view, ROUNDS };
};
