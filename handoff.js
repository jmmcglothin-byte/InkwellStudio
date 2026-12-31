// Production Handoff: one shared record of questions, decisions and approvals for the author, Dot (ChatGPT) and Claude.
// Every save is a new file that is never edited, so nothing can be overwritten. Two people answering at once shows up as a conflict.
// The files live in a private GitHub repository. A save lands on this computer first and is published right after.
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { spawn } = require('child_process');
const API = process.env.STUDIO_GITHUB_API || 'https://api.github.com', TEST = process.env.STUDIO_HANDOFF_BASE || '';
const BY = ['john', 'dot', 'claude'], TYPES = ['question', 'clarification', 'decision', 'implementation', 'approval', 'changes', 'resolution'], MAX = 60000;
const FILE = /^handoff\/S\d{2}E\d{3}\/[A-Z0-9]{4}-[A-Z0-9]{4,10}\/\d{4}-[a-z0-9-]{8,48}\.json$/;
const SECRET = /\b(sk-[A-Za-z0-9_-]{16,}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AKIA[0-9A-Z]{16}|xox[abprs]-[A-Za-z0-9-]{10,})\b|-----BEGIN [A-Z ]*PRIVATE KEY-----/;
// Windows keeps an app's search path from when it was opened, so Git's usual folders are tried too.
let gitAt; const GIT = () => gitAt ||= process.platform !== 'win32' || (process.env.PATH || process.env.Path || '').split(path.delimiter).some(d => d && fs.existsSync(path.join(d, 'git.exe'))) ? 'git' : [process.env.ProgramFiles, process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Programs')].filter(Boolean).map(d => path.join(d, 'Git', 'cmd', 'git.exe')).find(f => fs.existsSync(f)) || 'git';
class HandoffError extends Error { constructor(m, status = 400) { super(m); this.status = status; } }
const pad = (n, w) => String(n).padStart(w, '0'), hash = s => crypto.createHash('sha256').update(s).digest('hex'), same = s => String(s || '').replace(/\s+/g, ' ').trim();
const folderOf = r => `S${pad(r.season, 2)}E${pad(r.episode, 3)}`, fileOf = r => `handoff/${folderOf(r)}/${r.id}/${pad(r.rev, 4)}-${r.uid}.json`;

/* ---------- reading: what a pile of records adds up to ---------- */
// Returns null for a good record, or the reason it can't be used.
function wrong(r, file) {
  if (!r || typeof r !== 'object' || Array.isArray(r)) return 'it isn’t a record';
  if (r.v !== 1) return 'it has no version number'; if (!BY.includes(r.by)) return 'it doesn’t say who wrote it'; if (!TYPES.includes(r.type)) return `“${String(r.type).slice(0, 30)}” isn’t a kind of record`;
  if (!Number.isInteger(r.season) || r.season < 1 || r.season > 99 || !Number.isInteger(r.episode) || r.episode < 1 || r.episode > 999 || !Number.isInteger(r.rev) || r.rev < 1 || r.rev > 9999) return 'its episode or revision number is missing';
  if (typeof r.title !== 'string' || typeof r.body !== 'string' || !Array.isArray(r.after) || !r.after.every(x => typeof x === 'string') || !Number.isFinite(Date.parse(r.at))) return 'some of its fields are missing';
  if (!same(r.title) || r.title.length > 200 || r.body.length > MAX) return 'its title or text is empty or too long'; if (!['approval', 'resolution'].includes(r.type) && !same(r.body)) return 'it has no text';
  if ((r.type === 'approval' || r.type === 'changes' || r.type === 'resolution') && r.by !== 'john') return 'only the author can approve, ask for changes or settle a conflict';
  if (r.rev > 1 && !r.after.length) return 'it doesn’t say which revision it follows'; if (r.rev === 1 && r.after.length) return 'a first revision can’t follow another';
  let want; try { want = fileOf(r); } catch { return 'its name is wrong'; } if (!FILE.test(want) || (file && want !== file)) return 'its file name doesn’t match what is inside'; return null;
}
// valid(record): was this approval really given in the author's own copy of the app?
function view(records, valid = () => true) {
  const by = new Map(); for (const r of records) { if (!by.has(r.id)) by.set(r.id, []); by.get(r.id).push(r); }
  return [...by.values()].map(list => {
    list.sort((a, b) => a.rev - b.rev || a.at.localeCompare(b.at) || a.uid.localeCompare(b.uid));
    const ids = new Set(list.map(r => r.uid)), followed = new Set(list.flatMap(r => r.after)), heads = list.filter(r => !followed.has(r.uid)), warnings = [], first = list[0];
    let status = 'open', decision = null, approved = null, approvedAt = null, turn = 'dot';
    for (const r of list) {
      if (r.type === 'question') { status = 'open'; turn = r.to || 'dot'; }
      else if (r.type === 'clarification') { status = 'open'; turn = r.to || (r.by === 'dot' ? 'claude' : 'dot'); }
      else if (r.type === 'decision') { decision = r; status = 'directed'; turn = 'john'; }
      else if (r.type === 'changes') { status = 'changes'; turn = 'dot'; }
      else if (r.type === 'resolution') { const p = list.find(x => x.uid === r.pick); if (p && p.type === 'decision') { decision = p; status = 'directed'; turn = 'john'; } else { status = approved ? 'approved' : decision ? 'directed' : 'open'; turn = approved ? 'claude' : decision ? 'john' : 'dot'; } }
      else if (r.type === 'approval') {
        if (!valid(r)) { warnings.push(`Revision ${r.rev} says it was approved, but not in this app. It doesn’t count.`); continue; }
        const d = list.find(x => x.uid === r.of); if (!d || d.type !== 'decision') { warnings.push(`Revision ${r.rev} approves something that isn’t here.`); continue; }
        approved = d; approvedAt = r.at; if (d === decision) { status = 'approved'; turn = 'claude'; }
      } else if (r.type === 'implementation') { if (approved && approved === decision) { status = 'done'; turn = ''; } else warnings.push(`Revision ${r.rev} reports work on something you haven’t approved.`); }
    }
    if (list.some(r => r.after.some(u => !ids.has(u)))) warnings.push('An earlier revision hasn’t arrived yet.');
    const conflict = heads.length > 1; if (conflict) { status = 'conflict'; turn = 'john'; }
    if (approved && decision !== approved) warnings.push('A newer version is waiting. The approved one stays in force until you approve the new one.');
    const last = list[list.length - 1]; return { id: first.id, season: first.season, episode: first.episode, title: first.title, writersOnly: list.some(r => r.writersOnly), status, turn, rev: last.rev, at: last.at, started: first.at, heads: heads.map(r => r.uid), decision: decision && decision.uid, approved: approved && approved.uid, approvedAt, warnings, records: list };
  }).sort((a, b) => b.at.localeCompare(a.at));
}

/* ---------- one project's shared folder ---------- */
function address(s) { const m = /^(?:https:\/\/github\.com\/)?([A-Za-z0-9][A-Za-z0-9-]{0,38})\/([A-Za-z0-9._-]{1,100}?)(?:\.git)?\/?$/.exec(String(s || '').trim()); if (!m || /^\.+$/.test(m[2])) throw new HandoffError('Write the repository as owner/name, such as yourname/InkwellHandoff.'); return `${m[1]}/${m[2]}`; }
class Handoff {
  // o.home: a private folder of the app. o.settings(): { repo, every }. o.now and o.git are for tests.
  constructor(o) { this.o = o; this.dir = path.join(o.home, 'repo'); this.keyFile = path.join(o.home, 'approval.key'); this.ledgerFile = path.join(o.home, 'ledger.json'); this.queue = Promise.resolve(); this.fails = 0; this.version = 1; this.mark = ''; this.bad = []; this.sync_ = { state: 'local', pending: 0, last: null, error: '' }; this.checked = { repo: '', at: 0 }; fs.mkdirSync(o.home, { recursive: true, mode: 0o700 }); try { this.ledger = JSON.parse(fs.readFileSync(this.ledgerFile, 'utf8')); } catch { this.ledger = {}; } }
  now() { return (this.o.now || (() => new Date()))(); }
  get repo() { return this.o.settings().repo || ''; }
  url(repo = this.repo) { return TEST ? `${TEST}/${repo}.git` : `https://github.com/${repo}.git`; }
  turn(fn) { const p = this.queue.then(fn, fn); this.queue = p.catch(() => {}); return p; } // one thing at a time
  git(args, { ask = false, ok = false, minutes = 1.5 } = {}) {
    return new Promise((yes, no) => {
      const guard = TEST ? [] : ['-c', 'protocol.allow=never', '-c', 'protocol.https.allow=always'];
      const c = spawn(GIT(), [...guard, '-c', 'core.autocrlf=false', '-c', 'core.symlinks=false', '-c', 'core.quotepath=false', '-c', 'commit.gpgsign=false', '-c', 'user.name=Inkwell Studio', '-c', 'user.email=inkwell-studio@users.noreply.github.com', ...args], { cwd: fs.existsSync(this.dir) ? this.dir : this.o.home, windowsHide: true, env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: ask ? 'auto' : 'never', GIT_ASKPASS: ask ? process.env.GIT_ASKPASS || '' : 'echo', LC_ALL: 'C' }, stdio: ['ignore', 'pipe', 'pipe'] });
      let out = '', err = ''; const t = setTimeout(() => { c.kill(); err += '\ntimed out'; }, (ask ? 5 : minutes) * 60000);
      c.stdout.setEncoding('utf8'); c.stderr.setEncoding('utf8'); c.stdout.on('data', d => out += d); c.stderr.on('data', d => err += d);
      c.on('error', e => { clearTimeout(t); no(new HandoffError(e.code === 'ENOENT' ? 'Git isn’t installed on this computer. Get it from git-scm.com, then try again.' : e.message)); });
      c.on('close', code => { clearTimeout(t); if (code === 0 || ok) return yes({ code, out: out.trim(), err }); no(Object.assign(new HandoffError(err.trim().split('\n').pop().slice(0, 300) || 'Git stopped.'), { git: err })); });
    });
  }
  async ready() {
    if (!fs.existsSync(path.join(this.dir, '.git'))) { fs.mkdirSync(this.dir, { recursive: true }); await this.git(['init', '-q']); await this.git(['symbolic-ref', 'HEAD', 'refs/heads/main']); }
    if (this.repo) { const has = await this.git(['remote'], {}); await this.git(has.out ? ['remote', 'set-url', 'origin', this.url()] : ['remote', 'add', 'origin', this.url()]); }
  }
  /* reading */
  read() {
    const root = path.join(this.dir, 'handoff'), out = [], bad = [], found = new Set(); const list = d => { try { return fs.readdirSync(d, { withFileTypes: true }); } catch { return []; } };
    for (const s of list(root)) if (s.isDirectory()) for (const i of list(path.join(root, s.name))) if (i.isDirectory()) for (const f of list(path.join(root, s.name, i.name))) {
      const rel = `handoff/${s.name}/${i.name}/${f.name}`; if (!f.isFile() || !/\.json$/i.test(f.name)) continue; const full = path.join(root, s.name, i.name, f.name); let text, r, why = '';
      try { if (fs.statSync(full).size > MAX * 4) why = 'it is too large'; else { text = fs.readFileSync(full, 'utf8'); r = JSON.parse(text); } } catch { why = 'it isn’t finished or can’t be read'; }
      why ||= wrong(r, rel); if (why) { bad.push({ file: rel, why }); continue; }
      found.add(rel); const print = hash(JSON.stringify(r)), kept = this.ledger[rel];
      if (kept && kept.print !== print) { bad.push({ file: rel, why: 'it was changed after it was saved. The original is still used' }); out.push(kept.record); continue; }
      if (!kept) this.ledger[rel] = { print, record: r }; out.push(r);
    }
    for (const [rel, k] of Object.entries(this.ledger)) if (!found.has(rel) && !bad.some(b => b.file === rel)) { bad.push({ file: rel, why: 'it was removed from the shared folder. This computer’s copy is still used' }); out.push(k.record); }
    this.bad = bad; const mark = hash(out.map(r => r.uid).sort().join() + JSON.stringify(bad)); if (mark !== this.mark) { this.mark = mark; this.version++; const tmp = this.ledgerFile + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(this.ledger), { mode: 0o600 }); fs.renameSync(tmp, this.ledgerFile); }
    return out;
  }
  key() { try { return fs.readFileSync(this.keyFile); } catch { const k = crypto.randomBytes(32); fs.writeFileSync(this.keyFile, k, { mode: 0o600, flag: 'wx' }); return k; } }
  sign(r) { return crypto.createHmac('sha256', this.key()).update([r.id, r.uid, r.rev, r.of, r.ofPrint, r.at].join('|')).digest('hex'); }
  valid(r, all) { const d = all.find(x => x.uid === r.of); if (!r.sig || !d || hash(d.body) !== r.ofPrint) return false; const a = Buffer.from(String(r.sig)), b = Buffer.from(this.sign(r)); return a.length === b.length && crypto.timingSafeEqual(a, b); }
  all() { const r = this.read(); return view(r, x => this.valid(x, r)); }
  one(id) { const x = this.all().find(x => x.id === id); if (!x) throw new HandoffError('That consultation isn’t here.', 404); return x; }
  state() { const list = this.all(); return { version: this.version, sync: { ...this.sync_, repo: this.repo, conflicts: list.filter(x => x.status === 'conflict').length }, unreadable: this.bad, items: list }; }
  /* writing */
  save(b) { return this.turn(() => this.write(b)); }
  async write(b) {
    if (!BY.includes(b.by) || !TYPES.includes(b.type)) throw new HandoffError('Say who is writing, and what kind of record it is.');
    const body = String(b.body || '').replace(/\r\n/g, '\n').trim(), title = same(b.title).slice(0, 200); if (SECRET.test(body) || SECRET.test(title)) throw new HandoffError('That text contains what looks like a password or key, so it wasn’t saved. Take it out and try again.');
    await this.ready(); if (this.repo) await this.pull().catch(() => {}); // always look for newer changes first; without a connection, the save still goes through
    const list = this.all(), old = b.id ? list.find(x => x.id === b.id) : null; if (b.id && !old) throw new HandoffError('That consultation isn’t here.', 404);
    if (b.key) for (const x of list) { const r = x.records.find(r => r.key === b.key); if (r) return { record: r, repeated: true }; }
    if (old) {
      const head = old.records.find(r => r.uid === old.heads[0]); if (head && old.heads.length === 1 && head.by === b.by && head.type === b.type && same(head.body) === same(body) && !['approval', 'resolution'].includes(b.type)) return { record: head, repeated: true };
      if (b.expect && !old.heads.includes(b.expect)) throw new HandoffError('Someone added a newer revision since you opened this. Read it first, then try again.', 409);
      if (old.heads.length > 1 && b.type !== 'resolution') throw new HandoffError('This consultation has two versions that disagree. Settle that first.', 409);
    }
    const at = this.now().toISOString(), r = { v: 1, id: old ? old.id : `E${pad(b.episode, 3)}-${crypto.randomBytes(5).toString('hex').toUpperCase().slice(0, 7)}`, rev: old ? old.rev + 1 : 1, uid: `${at.slice(0, 19).replace(/[-:]/g, '').toLowerCase()}-${crypto.randomBytes(4).toString('hex')}`, after: old ? old.heads : [], at, by: b.by, type: b.type, season: old ? old.season : Number(b.season) || 1, episode: old ? old.episode : Number(b.episode), title: old ? old.title : title, body, ...(b.to && [...BY].includes(b.to) ? { to: b.to } : {}), via: b.via || 'inkwell', ...(b.writersOnly ? { writersOnly: true } : {}), ...(b.key ? { key: String(b.key).slice(0, 80) } : {}) };
    if (b.type === 'approval') {
      if (!old || !old.decision) throw new HandoffError('There is no decision to approve yet.'); if (b.of !== old.decision) throw new HandoffError('The decision changed since you opened it. Read the new one first.', 409); if (old.approved === old.decision) return { record: old.records.filter(x => x.type === 'approval').pop(), repeated: true };
      r.of = b.of; r.ofPrint = hash(old.records.find(x => x.uid === b.of).body); r.sig = this.sign(r);
    }
    if (b.type === 'resolution') { if (!old || old.heads.length < 2) throw new HandoffError('There is no conflict to settle.'); if (!old.heads.includes(b.pick)) throw new HandoffError('Choose one of the two versions.'); r.pick = b.pick; }
    const no = wrong(r); if (no) throw new HandoffError(`This can’t be saved: ${no}.`);
    const f = path.join(this.dir, fileOf(r)); fs.mkdirSync(path.dirname(f), { recursive: true }); const tmp = f + '.part'; const fd = fs.openSync(tmp, 'wx'); try { fs.writeFileSync(fd, JSON.stringify(r, null, 1) + '\n'); fs.fsyncSync(fd); } finally { fs.closeSync(fd); } fs.renameSync(tmp, f);
    await this.commit(); this.read(); this.sync_ = { ...this.sync_, state: this.repo ? 'pending' : 'local', pending: await this.waiting() }; this.version++;
    if (this.repo) setImmediate(() => this.sync().catch(() => {})); // publishing is part of a finished save, never a separate step
    return { record: r };
  }
  async commit() { if (!(await this.git(['status', '--porcelain', '--', 'handoff'], { ok: true })).out) return; await this.git(['add', '--', 'handoff']); const n = (await this.git(['diff', '--cached', '--name-only'])).out.split('\n').filter(Boolean); if (n.length) await this.git(['commit', '-q', '-m', n.length === 1 ? n[0].split('/').slice(2).join(' ').replace(/\.json$/, '') : `${n.length} records`]); }
  async waiting() { const h = await this.git(['rev-parse', '-q', '--verify', 'HEAD'], { ok: true }); if (h.code) return 0; const o = await this.git(['rev-parse', '-q', '--verify', 'refs/remotes/origin/main'], { ok: true }); return Number((await this.git(['rev-list', '--count', o.code ? 'HEAD' : 'refs/remotes/origin/main..HEAD'])).out) || 0; }
  /* the shared repository */
  // The records hold unreleased story material, so a repository anyone can open is refused. GitHub shows a private one to strangers as “not found”.
  async mustBePrivate(repo = this.repo, fresh = false) {
    if (!fresh && this.checked.repo === repo && Date.now() - this.checked.at < 1800000) return; let r;
    try { r = await fetch(`${API}/repos/${repo}`, { headers: { accept: 'application/vnd.github+json', 'user-agent': 'Inkwell-Studio' }, signal: AbortSignal.timeout(15000) }); } catch { throw Object.assign(new HandoffError('GitHub can’t be reached right now.'), { kind: 'offline' }); }
    if (r.status === 404) { this.checked = { repo, at: Date.now() }; return; } if (r.status === 200) throw Object.assign(new HandoffError(`${repo} is public, so anyone could read your story. Nothing was sent. Make it private on GitHub first.`), { kind: 'blocked' });
    if (this.checked.repo === repo && this.checked.at) return; throw Object.assign(new HandoffError('GitHub didn’t confirm that the repository is private, so nothing was sent yet.'), { kind: 'offline' });
  }
  kind(e) { if (e.kind) return e.kind; const t = `${e.git || ''} ${e.message}`; return /could not read (Username|Password)|Authentication failed|terminal prompts disabled|Invalid username|\b(401|403)\b|Permission .* denied|Repository not found|repository .* not found|interactivity has been disabled/i.test(t) ? 'signin' : 'offline'; }
  async pull() {
    await this.mustBePrivate(); const ls = (await this.git(['ls-remote', 'origin', 'refs/heads/main'])).out.split(/\s/)[0]; if (!ls) return false;
    const have = await this.git(['rev-parse', '-q', '--verify', 'refs/remotes/origin/main'], { ok: true }), h = await this.git(['rev-parse', '-q', '--verify', 'HEAD'], { ok: true }); if (have.out === ls && !h.code && !(await this.git(['merge-base', '--is-ancestor', ls, 'HEAD'], { ok: true })).code) return false;
    await this.commit(); await this.git(['fetch', '-q', 'origin', '+refs/heads/main:refs/remotes/origin/main']); const mine = await this.git(['rev-parse', '-q', '--verify', 'HEAD'], { ok: true });
    if (mine.code) await this.git(['checkout', '-q', '-f', '-B', 'main', 'refs/remotes/origin/main']); else { const r = await this.git(['rebase', '-q', 'refs/remotes/origin/main'], { ok: true }); if (r.code) { await this.git(['rebase', '--abort'], { ok: true }); throw Object.assign(new HandoffError('The shared folder was changed in a way the app can’t join up. Your records are safe on this computer.'), { kind: 'blocked' }); } }
    return true;
  }
  sync(o = {}) { return this.turn(() => this.syncNow(o)); }
  async syncNow() {
    if (!this.repo) { await this.ready(); this.read(); this.sync_ = { ...this.sync_, state: 'local', error: '' }; return this.sync_; }
    const was = this.sync_.state;
    try {
      await this.ready(); await this.commit(); await this.pull(); let n = await this.waiting();
      for (let i = 0; n && i < 4; i++) { const r = await this.git(['push', '-q', 'origin', 'HEAD:refs/heads/main'], { ok: true }); if (!r.code) { n = await this.confirm(); break; } if (!/non-fast-forward|fetch first|rejected|cannot lock ref/i.test(r.err)) throw Object.assign(new HandoffError(r.err.trim().split('\n').pop().slice(0, 300)), { git: r.err }); await new Promise(k => setTimeout(k, 300 * (i + 1))); await this.pull(); n = await this.waiting(); }
      this.read(); this.fails = 0; this.sync_ = { state: n ? 'pending' : 'synced', pending: n, last: this.now().toISOString(), error: '' };
    } catch (e) { this.fails++; try { this.read(); } catch {} let n = this.sync_.pending; try { n = await this.waiting(); } catch {} this.sync_ = { ...this.sync_, state: this.kind(e), pending: n, error: { offline: 'GitHub can’t be reached right now. Saves wait on this computer and go out by themselves.', signin: 'Git on this computer couldn’t sign in to the shared repository. Open Connection and press Connect again.' }[this.kind(e)] || e.message, detail: e.message }; }
    if (this.sync_.state !== was) this.version++; return this.sync_;
  }
  // “Synced” is only said after GitHub itself reports the same latest change.
  async confirm() { const there = (await this.git(['ls-remote', 'origin', 'refs/heads/main'])).out.split(/\s/)[0]; await this.git(['fetch', '-q', 'origin', '+refs/heads/main:refs/remotes/origin/main']); return there ? this.waiting() : 1; }
  // Tried with the author present, so Git may open its own sign-in window.
  connect(repo) {
    repo = address(repo); return this.turn(async () => {
      try { await this.git(['--version']); await this.mustBePrivate(repo, true); await this.git(['ls-remote', this.url(repo)], { ask: true }); } catch (e) { const k = this.kind(e); throw new HandoffError(k === 'signin' ? `Git couldn’t open ${repo}. Check the name, and that this computer is signed in to the GitHub account that owns it.` : e.message); }
      const old = this.repo; if (old && old.toLowerCase() !== repo.toLowerCase()) await this.git(['update-ref', '-d', 'refs/remotes/origin/main'], { ok: true }); return repo;
    });
  }
  start(minimum = 15) { this.stop(); const next = () => { const s = Math.max(minimum, Math.min(3600, Number(this.o.settings().every) || 45)); this.timer = setTimeout(async () => { if (this.repo) await this.sync().catch(() => {}); if (this.o.after) await Promise.resolve(this.o.after()).catch(() => {}); if (this.timer) next(); }, Math.min(900, s * 2 ** Math.min(this.fails, 5)) * 1000); this.timer.unref?.(); }; this.timer = true; next(); if (this.repo) this.sync().catch(() => {}); }
  stop() { if (this.timer && this.timer !== true) clearTimeout(this.timer); this.timer = null; }
}

/* ---------- words for people and assistants ---------- */
const NAMES = { john: 'John', dot: 'Dot', claude: 'Claude' }, KINDS = { question: 'Question', clarification: 'Clarification', decision: 'Decision', implementation: 'Implementation', approval: 'Approved', changes: 'Changes asked', resolution: 'Conflict settled' };
function text(x) { return `CONSULTATION ${x.id}: ${x.title}\nSeason ${x.season}, Episode ${pad(x.episode, 3)}\n\n${x.records.map(r => `--- Revision ${r.rev}. ${KINDS[r.type]}, from ${NAMES[r.by]}\n${r.body || ''}`).join('\n\n')}`; }
// The reply has to carry its closing line. One that was cut off is never saved.
const ASK = `You are Dot, the creative director of this series. John, the author, is the final authority and approves or rejects what you direct. Claude handles production.\n\nAnswer the consultation. Follow the approved decisions in the notes, and say so if the question conflicts with one. Be specific enough to produce from. Don't say John approved anything.\n\nWrite your reply in exactly this form:\nTYPE: DECISION\n(or TYPE: QUESTION, if you can't decide without one more fact)\n\nYour answer in plain Markdown.\n\nEND OF REPLY`;
function parseReply(t) { const m = /^\s*TYPE:\s*(DECISION|QUESTION)\s*\n([\s\S]*?)\n\s*END OF REPLY\s*$/i.exec(String(t || '').replace(/\r\n/g, '\n').replace(/^\s*```\w*\n|\n```\s*$/g, '')); if (!m || !same(m[2])) return null; return { type: m[1].toUpperCase() === 'DECISION' ? 'decision' : 'clarification', body: m[2].trim() }; }
module.exports = { Handoff, HandoffError, view, wrong, address, text, parseReply, ASK, NAMES, KINDS, fileOf };
