const $ = s => document.querySelector(s), NAMES = { claude: 'Claude', openai: 'ChatGPT' }, STATUS = ['script', 'layout', 'pencils', 'inks', 'color', 'lettering', 'final'];
const S = { logos: {}, cfg: null, proj: null, view: 'pages', tree: { notes: [], images: [] }, pages: [], page: null, panel: 0, note: null, msgs: [], who: 'openai', busy: 0, bible: true, useOpen: true, pinned: new Set(), draft: '', rail: (() => { try { return localStorage.getItem('assistants') === '1'; } catch { return false; } })(), refs: new Set(), drawing: new Set(), prompting: new Set(), size: '1536x1024', quality: 'medium', lines: true, all: false, stops: new Set() };

/* ---------- helpers ---------- */
function h(tag, a = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(a || {})) { if (v == null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (['value', 'checked', 'disabled', 'className'].includes(k)) e[k] = v; else e.setAttribute(k, v === true ? (k.startsWith('aria-') ? 'true' : '') : v); }
  e.append(...kids.flat(9).filter(x => x != null && x !== false)); return e;
}
// When a plan limit runs out, the request waits here and continues by itself after the reset. Nothing already made is lost.
const holds = new Map(); class Stopped extends Error {}
function hold(l) {
  const old = holds.get(l.who); if (old) { if (l.resetsAt) old.at = l.resetsAt * 1000 + 60000; return old.promise; }
  const x = { who: l.who, at: l.resetsAt ? l.resetsAt * 1000 + 60000 : Date.now() + 1800000, known: !!l.resetsAt }; x.promise = new Promise((ok, no) => { x.go = () => { holds.delete(l.who); showHolds(); ok(); }; x.stop = () => { holds.delete(l.who); showHolds(); no(new Stopped(`Paused at your ${NAMES[l.who]} limit. Finished work is saved. Continue whenever you like.`)); }; }); holds.set(l.who, x); showHolds(); return x.promise;
}
// Keeps the computer awake while something is running or waiting for a limit to reset. The screen may still turn off.
let awake = false; setInterval(() => { const on = holds.size > 0 || Production.running() > 0; if (on === awake) return; awake = on; api1('awake', { on }).catch(() => { awake = !on; }); }, 4000);
setInterval(() => { for (const x of [...holds.values()]) if (Date.now() >= x.at) x.go(); }, 5000);
function showHolds() {
  let el = $('#holds'); if (!el) { el = h('div', { id: 'holds', role: 'status' }); document.body.append(el); }
  el.replaceChildren(...[...holds.values()].map(x => { const d = new Date(x.at), t = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }), when = d.toDateString() === new Date().toDateString() ? `at ${t}` : `on ${d.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })} at ${t}`; return h('div', { className: 'held' }, h('div', { className: 'grow' }, h('b', {}, `Paused: your ${NAMES[x.who]} plan limit is used up for now.`), h('div', {}, x.known ? `Work continues by itself ${when}, if the app and computer are on.` : `The reset time isn’t known, so the app tries again ${when}.`)), btn('Try now', x.go), btn('Stop waiting', x.stop, { className: 'quiet' })); }));
}
const onPlan = () => S.cfg?.mode === 'plan', cost = n => onPlan() ? `This uses your ChatGPT plan’s limit, not extra money. If the limit runs out, the app pauses.` : `${n || 'It is'} charged to your OpenAI account.`;
async function api(name, body, q) { for (; ;) try { return await api1(name, body, q); } catch (e) { if (!e.limit) throw e; await hold(e.limit); } }
async function api1(name, body, q) {
  let r; try { r = await fetch('/api/' + name + (q ? '?' + new URLSearchParams(q) : ''), { method: body ? 'POST' : 'GET', headers: { 'x-studio': '1', ...(body ? { 'content-type': 'application/json' } : {}) }, body: body && JSON.stringify(body) }); }
  catch { throw new Error('The app has stopped. Start it again, then reload this page.'); }
  const d = await r.json(); if (!r.ok || d.failed) throw Object.assign(new Error(d.error), { status: d.status || r.status, limit: d.limit }); return d;
}
let toastTimer; function toast(m, bad) { const t = $('#toast'); t.textContent = m; t.className = 'on' + (bad ? ' bad' : ''); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.className = '', bad ? 9000 : 3000); }
const act = fn => async (...a) => { try { await fn(...a); } catch (e) { toast(e.message, true); } };
const btn = (t, fn, o = {}) => h('button', { type: 'button', onclick: act(fn), ...o }, t);
const base = p => p.split('/').pop().replace(/\.md$/, '');
const field = (label, input, hint) => h('label', {}, label, hint && h('div', { className: 'soft', style: 'font-weight:400' }, hint), input);
const imgUrl = rel => '/api/image?' + new URLSearchParams({ p: S.proj.id, path: rel });
const findImg = l => S.tree.images.includes(l) ? l : S.tree.images.find(i => i.endsWith('/' + l)) || l;
function dialog(...kids) { const d = $('#dialog'); d.classList.remove('big'); d.replaceChildren(h('div', { className: 'stack' }, ...kids)); if (!d.open) d.showModal(); return d; }
const closeDialog = () => { const d = $('#dialog'); d.close(); d.replaceChildren(); };
// A hidden window doesn't send its "close" event until it is drawn again, so a pressed button answers by itself.
function confirmBox(title, text, yes) { return new Promise(ok => { let said = false, over = false; const d = $('#dialog'), end = () => { if (over) return; over = true; d.removeEventListener('close', off); ok(said); }, off = () => { if (!d.open) end(); }, press = v => () => { said = v; closeDialog(); setTimeout(end, 150); }; dialog(h('h2', {}, title), h('p', {}, text), h('div', { className: 'row' }, btn(yes, press(true), { className: 'main' }), btn('Cancel', press(false)))); d.addEventListener('close', off); }); }
const dirty = () => S.page?.dirty || S.note?.dirty || S.rules?.dirty;
async function leaveOk() { if (!dirty()) return true; if (!await confirmBox('Leave without saving?', `Your changes to ${base((S.page?.dirty ? S.page : S.note?.dirty ? S.note : S.rules).path)} aren't saved to your vault yet.`, 'Discard changes')) return false; if (S.page?.dirty) S.page = null; if (S.note?.dirty) S.note = null; S.rules = null; return true; }
// ---- fail-safe: tell the server about unsaved edits as they happen, so any way of closing the app is safe
const PAGE = Math.random().toString(36).slice(2) + Date.now().toString(36); let sentUnsaved = '[]', unsavedTimer;
function unsavedItems() {
  if (!S.proj) return []; const p = S.proj.id, out = [];
  if (S.note?.dirty) out.push({ p, path: S.note.path, text: S.note.text, mtime: S.note.mtime });
  if (S.page?.dirty) out.push({ p, path: S.page.path, text: Pages.serialize(S.page.doc), mtime: S.page.mtime });
  for (const [k, t] of Object.entries(S.rules?.drafts || {})) out.push({ p, draft: Production.titleOf(k), text: t }); return out;
}
function sendUnsaved(last) { if (S.closed) return Promise.resolve(); const items = unsavedItems(), body = JSON.stringify({ page: PAGE, items }), sig = JSON.stringify(items); if (sig === sentUnsaved) return Promise.resolve(); sentUnsaved = sig; return fetch('/api/unsaved', { method: 'POST', keepalive: !!last && body.length < 60000, headers: { 'x-studio': '1', 'content-type': 'application/json' }, body }).then(r => { if (!r.ok) sentUnsaved = ''; }, () => { sentUnsaved = ''; }); }
setInterval(() => sendUnsaved(), 700);
const lastCall = () => { if (S.closed) return; sendUnsaved(true); if (S.proj?.production) Production.flush().catch(() => {}); };
addEventListener('pagehide', lastCall); addEventListener('visibilitychange', () => { if (document.hidden) lastCall(); });
(async function alive() { for (; ;) { try { const r = await fetch('/api/alive?page=' + PAGE, { headers: { 'x-studio': '1' } }), rd = r.body.getReader(); while (!(await rd.read()).done); } catch { } if (S.closed) return; await new Promise(k => setTimeout(k, 1500)); } })();
async function exitApp() {
  const jobs = (S.proj?.production ? Production.running() : 0) + (S.busy ? 1 : 0);
  if (jobs && !await confirmBox('Work is still running', `${jobs} request${jobs > 1 ? 's are' : ' is'} still in progress. If you exit now, unfinished results are lost. Everything else is saved.`, 'Save and exit anyway')) return;
  if (S.proj?.production) await Production.flush(); await sendUnsaved(); const finish = r => { S.closed = true; if (S.note) S.note.dirty = false; if (S.page) S.page.dirty = false; S.rules = null; if ($('#dialog').open) closeDialog(); $('#app').replaceChildren(h('div', { className: 'home' }, h('div', { className: 'form stack' }, h('h1', {}, r.problems.length ? 'The app is closed' : 'Everything is saved'), r.saved.length > 0 && h('p', {}, `Saved to your vault just now: ${r.saved.join(', ')}.`), r.problems.length > 0 && h('div', { className: 'issues' }, 'Kept on this computer and saved the next time you start the app: ', r.problems.join(' ')), h('p', {}, 'You can close this window. To come back, start the app again.')))); };
  const r = await api('exit', {}); if (r.closed) return finish(r);
  dialog(h('h2', {}, 'Some work isn’t in your vault yet'), h('div', { className: 'issues' }, h('ul', {}, r.problems.map(x => h('li', {}, x)))), h('p', {}, 'It is safe on this computer. Reconnect the vault and try again, or exit now and the app saves it next time.'), h('div', { className: 'row' }, btn('Try again', exitApp, { className: 'main' }), btn('Exit now', async () => finish({ ...(await api('exit', { anyway: true })), saved: [] })), btn('Keep working', closeDialog)));
}
addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); act(() => S.view === 'notes' ? S.note && saveNote() : S.page && savePage(S.page))(); } });

/* ---------- loading ---------- */
async function refresh() { S.tree = await api('tree', null, { p: S.proj.id }); if (S.proj.production) { S.pages = []; return Production.load(); } S.pages = (await api('pages', null, { p: S.proj.id })).pages.map(p => ({ ...p, doc: Pages.parse(p.text) })).filter(p => p.doc.panels.length || p.doc.number).sort((a, b) => (a.doc.number || 1e9) - (b.doc.number || 1e9)); }
async function openProject(p) {
  S.stops.forEach(s => s.abort()); Production.close(); Object.assign(S, { proj: p, page: null, note: null, view: p.production ? 'episodes' : 'pages', pinned: new Set(), refs: new Set(), draft: '' });
  try { await refresh(); S.msgs = (await api('thread', null, { p: p.id })).messages; } catch (e) { S.proj = null; render(); throw e; }
  render();
}
async function go(view) { if (!await leaveOk()) return; if (S.proj?.production) { await Production.flush(); if (view === 'episodes' && S.view === 'episodes') Production.close(); } S.page = null; S.view = view; if (S.proj && view !== 'settings') await refresh(); render(); }

/* ---------- shell ---------- */
function render() {
  if (S.proj?.production && ['pages', 'print'].includes(S.view)) S.view = 'episodes';
  Look.scene(S.proj?.production ? Production.scene() : ''); const app = $('#app'); const oldTalk = $('.talk')?.scrollTop;
  if (!S.proj && S.view !== 'settings') return app.replaceChildren(topbar(), h('div', { className: 'shell' }, header(), home()));
  const view = { pages: S.page ? pageEditor : planView, notes: notesView, print: printView, settings: settingsView, episodes: () => Production.view(), rules: () => Production.rules(), sources: () => Production.sources(), plan: () => Production.plan.view(), cast: () => Production.cast(), poses: () => Production.poses(), handoff: () => Relay.view() }[S.view];
  app.replaceChildren(topbar(), h('div', { className: 'shell' }, header(), h('div', { className: 'work' }, h('main', { className: 'main-area' }, view()), S.proj && S.rail && !['settings', 'print', 'rules', 'plan', 'cast', 'poses', 'sources', 'handoff'].includes(S.view) && rail())));
  if (oldTalk != null && $('.talk')) $('.talk').scrollTop = oldTalk;
}
const logoUrl = p => { const l = S.logos[p.id]; return l && '/api/image?' + new URLSearchParams({ p: p.id, path: l.path, v: l.mtime }); };
async function readLogos() { const { logos } = await api('logos'); const changed = JSON.stringify(logos) !== JSON.stringify(S.logos); S.logos = logos; return changed; }
// A logo saved in Obsidian appears as soon as you come back to the app.
addEventListener('focus', () => readLogos().then(c => { if (c) for (const e of document.querySelectorAll('[data-logo]')) { const p = S.cfg.projects.find(x => x.id === e.dataset.logo); if (p) e.replaceWith(logo(p, e.dataset.big === '1')); } }).catch(() => {}));
function logo(p, big) {
  const src = logoUrl(p), inner = src ? h('img', { src, alt: p.name, onerror: e => e.target.replaceWith(h('span', { className: 'wordmark' }, p.name)) }) : h('span', { className: 'wordmark' }, p.name);
  return big ? h('button', { type: 'button', className: 'logo', 'data-logo': p.id, 'data-big': '1', onclick: act(() => logoForm(p)), 'aria-label': `${p.name} logo. ${src ? 'Change it' : 'Add one'}` }, inner, !src && h('span', { className: 'soft' }, 'Add logo')) : h('div', { className: 'logo', 'data-logo': p.id }, inner);
}
function logoForm(p) {
  const l = S.logos[p.id], file = `${p.name.replace(/[\\/:*?"<>|#^\[\]]/g, '').trim()} Logo.png`;
  dialog(h('h2', {}, 'Project logo'), l && h('div', { className: 'logo preview' }, h('img', { src: logoUrl(p), alt: '' })), h('p', {}, l ? `Using ${l.path}.` : 'No logo found in this vault yet.'), h('p', {}, 'Save an image anywhere in the vault with this name, and it appears here by itself:'), h('p', { className: 'quote' }, file), h('p', { className: 'soft' }, 'SVG, PNG, WebP and JPG all work. A wide image on a clear background looks best. If there are several, the newest is used.'),
    field('Or add one now', h('input', { type: 'file', accept: '.png,.svg,.webp,.jpg,.jpeg,.gif', onchange: act(async e => { const f = e.target.files[0]; if (!f) return; const b64 = await new Promise((y, n) => { const x = new FileReader(); x.onload = () => y(x.result.split(',')[1]); x.onerror = () => n(new Error("Couldn't read that image.")); x.readAsDataURL(f); }); S.logos[p.id] = await api('logo', { p: p.id, file: f.name, b64 }); closeDialog(); render(); toast('Logo saved to your vault'); }) })), h('div', { className: 'row' }, btn('Close', closeDialog)));
}
// Line icons, drawn on a 24-unit grid.
const ICONS = { handoff: 'M4 8h13M13.5 4.500 17 8l-3.500 3.500M20 16H7M10.500 12.500 7 16l3.500 3.500', poses: 'M12 3a2.200 2.200 0 1 1 0 4.400A2.200 2.200 0 0 1 12 3zM4.500 9.500 12 11l7.500-1.500M12 11v4.500M12 15.500 7.500 21M12 15.500l4.500 5.500', cast: 'M12 4.2a3.9 3.9 0 1 1 0 7.8 3.9 3.9 0 0 1 0-7.8zM4.5 20.5c.4-4.6 3.4-6.6 7.500-6.600s7.100 2 7.500 6.600', sources: 'M6 3h9l4 4v14H6zM15 3v4h4M9.5 12h6M9.5 16h6', plan: 'M4 6h16M4 12h10M4 18h13M18.5 10.5 21 13l-2.5 2.5', episodes: 'M4 5h16v14H4zM8.5 5v14M15.5 5v14M4 12h4.5M15.5 12H20', rules: 'M12 6.5C10 5 7 4.6 3.5 5v13.5c3.5-.4 6.5 0 8.5 1.5 2-1.5 5-1.9 8.5-1.5V5C17 4.6 14 5 12 6.5zM12 6.5V20', notes: 'M5 4h14v16H5zM9 4v16M12.5 9H16M12.5 13H16', settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5', pages: 'M5 3.5h14v17H5zM5 10h14M12 10v10.5', print: 'M7 9V3.5h10V9M7 17H4V9h16v8h-3M7 14h10v6.5H7z', projects: 'M4 4.5h6.5V11H4zM13.5 4.5H20V11h-6.5zM4 14h6.5v6H4zM13.5 14H20v6h-6.5z', exit: 'M14 4H5v16h9M10 12h10.5M17 8.5l3.5 3.5-3.5 3.5' };
function icon(n) { const v = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); v.setAttribute('viewBox', '0 0 24 24'); v.setAttribute('class', 'i'); v.setAttribute('aria-hidden', 'true'); p.setAttribute('d', ICONS[n]); v.append(p); return v; }
// Turns a note into headings, lists and tables. It only ever creates plain elements, so nothing in a note can run.
function md(text) {
  const out = [], L = String(text || '').replace(/\r\n/g, '\n').split('\n'); let i = 0;
  const inline = t => { const n = []; let at = 0; for (const m of t.matchAll(/\*\*(.+?)\*\*|`([^`]+)`|\[\[([^\]|]+)(?:\|([^\]]+))?\]\]|(?<![*\w])\*([^*\s][^*]*)\*(?![*\w])/g)) { if (m.index > at) n.push(t.slice(at, m.index)); n.push(m[1] ? h('b', {}, m[1]) : m[2] ? h('code', {}, m[2]) : m[3] ? h('b', {}, m[4] || m[3]) : h('em', {}, m[5])); at = m.index + m[0].length; } if (at < t.length) n.push(t.slice(at)); return n; };
  const cells = l => l.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(x => x.trim().replace(/\\\|/g, '|'));
  while (i < L.length) {
    const l = L[i]; let m; if (!l.trim()) { i++; continue; }
    if (/^```/.test(l)) { const b = []; i++; while (i < L.length && !/^```/.test(L[i])) b.push(L[i++]); i++; out.push(h('pre', {}, b.join('\n'))); continue; }
    if ((m = /^(#{1,6})\s+(.*)/.exec(l))) { out.push(h(m[1].length < 3 ? 'h3' : 'h4', {}, inline(m[2]))); i++; continue; }
    if (/^\s*\|/.test(l) && /^\s*\|?[\s:|-]+$/.test(L[i + 1] || '') && (L[i + 1] || '').includes('-')) { const head = cells(l), rows = []; i += 2; while (i < L.length && /^\s*\|/.test(L[i])) rows.push(cells(L[i++])); out.push(h('div', { className: 'tablewrap' }, h('table', {}, h('thead', {}, h('tr', {}, head.map(c => h('th', {}, inline(c))))), h('tbody', {}, rows.map(r => h('tr', {}, r.map(c => h('td', {}, inline(c))))))))); continue; }
    if (/^\s*([-*]|\d+\.)\s+/.test(l)) { const num = /^\s*\d+\./.test(l), items = []; while (i < L.length && /^\s*([-*]|\d+\.)\s+/.test(L[i])) { let t = L[i++].replace(/^\s*([-*]|\d+\.)\s+/, ''); while (i < L.length && /^\s{2,}\S/.test(L[i]) && !/^\s*([-*]|\d+\.)\s+/.test(L[i])) t += ' ' + L[i++].trim(); items.push(t); } const o = h(num ? 'ol' : 'ul', {}, items.map(t => h('li', {}, inline(t)))); if (num) o.start = +/\d+/.exec(l)[0]; out.push(o); continue; }
    if (/^\s*(-{3,}|\*{3,})\s*$/.test(l)) { i++; continue; }
    const b = []; while (i < L.length && L[i].trim() && !/^(#{1,6}\s|```|\s*\||\s*([-*]|\d+\.)\s)/.test(L[i])) b.push(L[i++].replace(/^>\s?/, '')); if (!b.length) b.push(L[i++]); out.push(h('p', {}, b.flatMap((x, k) => k ? [h('br'), ...inline(x)] : inline(x))));
  }
  return out;
}
const read = (text, more = '') => h('div', { className: 'doc read' + more }, md(text));
// The strip across the top. In the Windows app it is also the title bar.
const desk = window.inkwell || null; let upd = { state: 'idle' };
if (desk) { document.documentElement.classList.add('desk'); desk.onUpdate(u => { upd = u; const b = $('.bar'); if (b) b.replaceWith(topbar()); const s = $('#updates'); if (s) s.replaceWith(updates()); }); desk.onClosing(act(exitApp)); }
function setRail(on) { S.rail = on; try { localStorage.setItem('assistants', on ? '1' : '0'); } catch {} render(); }
function topbar() {
  const p = S.proj, chat = p && ['pages', 'notes', 'episodes'].includes(S.view);
  return h('div', { className: 'bar' }, h('img', { src: '/icon.png', alt: '' }), h('span', { className: 'name' }, 'Inkwell Studio'), p && h('span', { className: 'where' }, p.name), h('span', { className: 'grow' }), Look.look !== 'ink' && btn(Look.light() ? 'Dark mode' : 'Light mode', () => { Look.set('mode', Look.light() ? 'dark' : 'light'); render(); }), upd.state === 'ready' && btn('Restart to update', restartToUpdate, { className: 'fresh' }), chat && btn(S.rail ? 'Hide assistants' : 'Show assistants', () => setRail(!S.rail), { 'aria-pressed': S.rail }));
}
async function restartToUpdate() {
  const jobs = (S.proj?.production ? Production.running() : 0) + (S.busy ? 1 : 0);
  if (!await confirmBox(`Update to version ${upd.version}?`, `${jobs ? `${jobs} request${jobs > 1 ? 's are' : ' is'} still in progress, and unfinished results are lost. ` : ''}Everything is saved to your vault first. Then the app closes, updates and opens again.`, 'Save and restart')) return;
  if (S.proj?.production) await Production.flush(); await sendUnsaved(); const r = await desk.restart(false); if (r.ok) return;
  dialog(h('h2', {}, 'Some work isn’t in your vault yet'), h('div', { className: 'issues' }, h('ul', {}, r.problems.map(x => h('li', {}, x)))), h('p', {}, 'It is safe on this computer. Reconnect the vault and try again, or update now and the app saves it next time.'), h('div', { className: 'row' }, btn('Try again', restartToUpdate, { className: 'main' }), btn('Update now', () => desk.restart(true)), btn('Keep working', closeDialog)));
}
function updates() {
  const say = { idle: '', checking: 'Checking for updates…', none: 'You have the newest version.', loading: `Downloading version ${upd.version || ''}${upd.percent ? `, ${Math.round(upd.percent)}%` : ''}…`, ready: `Version ${upd.version} is ready to install.`, error: `Couldn’t check for updates. ${upd.message || ''}`, off: 'Updates work in the installed app.' }[upd.state] || '';
  return h('section', { id: 'updates', className: 'block stack' }, h('div', {}, h('h2', {}, 'Updates'), h('p', { className: 'soft', style: 'margin-top:4px' }, `Version ${desk.version}. The app checks when it opens and every few hours, and saves your work before it restarts.`)), say && h('p', { role: 'status', className: upd.state === 'error' ? 'issues' : upd.state === 'none' ? 'good' : '' }, say), h('div', {}, upd.state === 'ready' ? btn('Save and restart', restartToUpdate, { className: 'main' }) : btn('Check for updates', () => desk.check(), { disabled: ['checking', 'loading'].includes(upd.state) })));
}
function header() {
  const p = S.proj, link = (id, t, fn, on) => h('button', { type: 'button', onclick: act(fn), 'aria-current': on }, icon(id), t), tab = (id, t) => link(id, t, () => go(id), S.view === id);
  return h('header', {}, p && logo(p, true),
    h('nav', { 'aria-label': 'Project' }, p ? (p.production ? [tab('episodes', 'Episodes'), tab('plan', 'Series plan'), tab('cast', 'Characters'), tab('poses', 'Poses'), tab('handoff', 'Handoff'), tab('sources', 'Project notes'), tab('rules', 'Prompts and rules'), tab('notes', 'Notes')] : [tab('pages', 'Pages'), tab('notes', 'Notes'), tab('print', 'Print')]) : link('projects', 'Projects', () => { S.view = 'pages'; render(); }, S.view !== 'settings')),
    h('nav', { className: 'end', 'aria-label': 'App' }, p && link('projects', 'All projects', async () => { if (await leaveOk()) { if (p.production) await Production.flush(); S.stops.forEach(s => s.abort()); Object.assign(S, { proj: null, view: 'pages', page: null, note: null }); await readLogos(); render(); } }, false), tab('settings', 'Settings'), link('exit', 'Save and exit', exitApp, false)));
}
function home() {
  const ps = S.cfg.projects;
  return h('div', { className: 'home' }, h('div', { className: 'form stack' }, h('h1', {}, ps.length ? 'Your graphic novels' : 'Start your graphic novel'),
    !ps.length && h('p', {}, 'Each project saves to an Obsidian vault you choose. Scripts, pages and art are ordinary notes and images there.'),
    ps.map(p => h('div', { className: 'proj' }, logo(p), h('div', { className: 'grow' }, h('h2', {}, p.name), h('div', { className: 'soft' }, p.production ? `${p.vault}. Media in ${p.media}` : `${p.vault}, in ${p.folder}`)), btn('Open', () => openProject(p), { className: 'main' }), btn('Project settings', () => projectForm(p)))),
    h('div', { className: 'row' }, ps.some(p => p.production) && btn('Start a new series', seriesForm), btn(ps.some(p => p.production) ? 'Add an existing vault' : 'New project', () => projectForm(), { className: ps.length ? '' : 'main' })),
    !(S.cfg.hasClaude && S.cfg.hasOpenai) && h('p', { className: 'soft' }, 'Open Settings to connect Claude and ChatGPT. You can write and plan pages without them.')));
}
async function projectForm(p) {
  const { vaults } = await api('vaults'); let vault = p?.vault || (vaults.length === 1 ? vaults[0].path : ''), touched = !!p;
  if (vault && !vaults.some(v => v.path === vault)) vaults.push({ path: vault, name: vault.split(/[\\/]/).pop() });
  const name = h('input', { value: p?.name || '', oninput: () => { if (!touched) folder.value = 'Graphic Novels/' + (name.value.replace(/[\\/:*?"<>|#^\[\]]/g, '').replace(/^\.+/, '').trim() || 'Untitled'); } });
  const folder = h('input', { value: p?.folder || 'Graphic Novels/Untitled', oninput: () => touched = true }), list = h('div'), browser = h('div'), place = h('div');
  const media = h('input', { value: p?.media || '', oninput: () => mediaTouched = true }); let mediaTouched = !!p?.media, prod = false, standard = null; const more = h('div'), extra = () => [standard?.on ? field('Media folder, outside the vault', media, 'Pictures, voice takes and hand-off files go here.') : field('Project folder in the vault', folder, "It's created if it doesn't exist.")];
  const { home, sep } = await api('vaults');
  const setKind = async () => { prod = vault ? (await api('kind', null, { dir: vault })).production : false; if (prod && !name.value) name.value = vault.split(/[\\/]/).pop(); if (prod && !mediaTouched) media.value = [home, 'Graphic Novel Media', name.value.replace(/[\\/:*?"<>|]/g, '').trim() || 'Project'].join(sep); const like = S.cfg.projects.filter(x => x.production && x.vault !== vault); standard = !prod && !p && like.length > 0 && vault ? { from: like[0], on: standard?.on ?? true } : null; if (standard && !mediaTouched) media.value = [home, 'Graphic Novel Media', (name.value || vault.split(/[\\/]/).pop()).replace(/[\\/:*?"<>|]/g, '').trim() || 'Project'].join(sep); place.replaceChildren(standard ? h('div', { className: 'stack' }, h('label', { className: 'choice' }, h('input', { type: 'checkbox', checked: standard.on, onchange: e => { standard.on = e.target.checked; more.replaceChildren(...extra()); } }), h('span', {}, h('b', {}, `Set it up like ${like[0].name}`), h('div', { className: 'soft' }, 'Adds the same folders, rules and lessons learned. Notes already in the vault are never changed.'))), like.length > 1 && field('Copy from', h('select', { onchange: e => standard.from = like.find(x => x.id === e.target.value) }, like.map(x => h('option', { value: x.id }, x.name)))), (more.replaceChildren(...extra()), more)) : prod ? h('div', { className: 'stack' }, h('p', {}, 'This vault has its own production rules and master prompt. The app will follow them and use your existing folders.'), field('Media folder, outside the vault', media, 'Pictures, voice takes and hand-off files go here.')) : field('Project folder in the vault', folder, p ? 'Changing this does not move existing files.' : "It's created if it doesn't exist.")); };
  const showVaults = () => list.replaceChildren(...vaults.map(v => h('label', { className: 'choice' }, h('input', { type: 'radio', name: 'vault', checked: v.path === vault, onchange: act(async () => { vault = v.path; await setKind(); }) }), h('span', {}, h('b', {}, v.name), h('div', { className: 'soft' }, v.path)))));
  const browse = async dir => { const b = await api('browse', null, dir ? { dir } : {});
    browser.replaceChildren(h('div', { className: 'soft' }, b.dir), h('div', { className: 'browse' }, b.parent !== b.dir && btn('Up one folder', () => browse(b.parent)), b.folders.map(f => btn(f.name + (f.isVault ? ' (vault)' : ''), () => browse(f.path)))), h('div', { className: 'row', style: 'margin-top:8px' }, btn(b.isVault ? 'Use this vault' : 'Use this folder', () => { vault = b.dir; if (!vaults.some(v => v.path === vault)) vaults.push({ path: vault, name: vault.split(/[\\/]/).pop() || vault }); showVaults(); browser.replaceChildren(); return setKind(); }), !b.isVault && h('span', { className: 'soft' }, "Obsidian hasn't opened this folder as a vault yet."))); };
  showVaults(); await setKind();
  dialog(h('h2', {}, p ? 'Project settings' : 'New project'), field('Name', name), h('div', {}, h('h3', {}, 'Obsidian vault'), !vaults.length && h('p', { className: 'soft' }, 'No vaults found automatically. Find yours by browsing.'), list, btn('Browse for a folder', () => browse(vault)), browser),
    place,
    h('div', { className: 'row' }, btn(p ? 'Save project' : 'Create project', async () => { if (!vault) throw new Error('Choose a vault for this project.'); const std = standard?.on; if (std) { if (!name.value.trim()) throw new Error('Give the project a name.'); if (!media.value.trim()) throw new Error('Choose a media folder.'); await api('setup', { vault, files: await Series.starter(workflowOf(standard.from), { name: name.value.trim(), source: standard.from.name, day: new Date().toLocaleDateString('en-CA') }) }); } const np = await api('projects', { id: p?.id, name: name.value, vault, folder: folder.value, media: prod || std ? media.value : undefined }); S.cfg = await api('state'); await readLogos(); closeDialog(); p ? render() : await openProject(np); }, { className: 'main' }), btn('Cancel', closeDialog),
      p && btn('Remove from app', async () => { if (await confirmBox('Remove this project from the app?', 'Your vault and its files stay exactly as they are.', 'Remove from app')) { await api('forget', { p: p.id }); S.cfg = await api('state'); render(); } }, { className: 'quiet' })));
}

/* ---------- pages ---------- */
function sheet(doc, cell) { let i = 0; return h('div', { className: 'sheet' }, Pages.rows(doc).map(n => h('div', { className: 'tier' }, Array.from({ length: n }, () => cell(doc.panels[i], i++))))); }
const pic = p => p.art && h('img', { src: imgUrl(findImg(p.art)), alt: '', loading: 'lazy', onerror: e => e.target.remove() });
function planView() {
  const leaf = p => btn([sheet(p.doc, (x, i) => h('div', { className: 'cell' + (x.art ? ' drawn' : '') }, i + 1, pic(x))), h('span', { className: 'cap' }, h('b', {}, p.doc.number || base(p.path)), h('span', {}, p.doc.status))], () => { S.page = { ...p, doc: Pages.parse(p.text) }; S.panel = 0; render(); }, { className: 'leaf', 'aria-label': `Open page ${p.doc.number}, ${p.doc.status}` });
  const spreads = []; for (const p of S.pages) { const last = spreads[spreads.length - 1]; if (p.doc.number % 2 && last?.length === 1 && last[0].doc.number === p.doc.number - 1 && p.doc.number > 1) last.push(p); else spreads.push([p]); }
  const done = S.pages.filter(p => p.doc.status === 'final').length;
  return h('div', {}, h('div', { className: 'row' }, h('div', { className: 'grow' }, h('h1', {}, 'Pages'), S.pages.length > 0 && h('div', { className: 'soft' }, `${done} of ${S.pages.length} final`)), btn('Break script into pages', breakdown, { className: 'main' }), btn('Add page', async () => { const n = nextPage(); const path = pagePath(n); await api('note', { p: S.proj.id, path, text: Pages.serialize(Pages.create(n, [{}, {}, {}, {}])) }); await refresh(); S.page = S.pages.find(p => p.path === path); S.panel = 0; render(); })),
    S.pages.length ? h('div', { className: 'plan' }, spreads.map(s => h('div', { className: 'spread' + (s.length === 1 && s[0].doc.number === 1 ? ' solo-right' : '') }, s.map(leaf)))) : h('p', { style: 'margin-top:24px' }, 'No pages yet. Write your script in Notes, then break it into pages, or add a blank page.'));
}
const nextPage = () => Math.max(0, ...S.pages.map(p => p.doc.number)) + 1;
const pagePath = n => `${S.proj.folder}/Pages/Page ${String(n).padStart(3, '0')}.md`;
async function savePage(pg) {
  try { const r = await api('note', { p: S.proj.id, path: pg.path, text: Pages.serialize(pg.doc), mtime: pg.mtime }); pg.mtime = r.mtime; pg.text = Pages.serialize(pg.doc); pg.dirty = false; toast('Page saved to your vault'); markSaved(); }
  catch (e) { if (e.status === 409) return conflict(e, pg.path, Pages.serialize(pg.doc), async () => { const n = await api('note', null, { p: S.proj.id, path: pg.path }); S.page = { ...n, doc: Pages.parse(n.text) }; S.panel = 0; render(); }); throw e; }
}
function conflict(e, path, text, reload) {
  dialog(h('h2', {}, 'Nothing was overwritten'), h('p', {}, e.message + ' Load the vault version, or keep yours as a separate note.'), h('div', { className: 'row' },
    btn('Keep mine as a copy', async () => { const copy = path.replace(/^(.*\/)?([^/]*)\.md$/, (_, d, n) => `${S.proj.production ? '00 Inbox' : S.proj.folder + '/Copies'}/${n} ${new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-')}.md`); await api('note', { p: S.proj.id, path: copy, text }); closeDialog(); await reload(); toast('Your version is saved as ' + copy); }, { className: 'main' }),
    btn('Load the vault version', async () => { closeDialog(); await reload(); }), btn('Keep editing', closeDialog)));
}
function markSaved() { const b = $('#save'); if (b) { const d = S.view === 'notes' ? S.note?.dirty : S.page?.dirty; b.disabled = !d; b.textContent = d ? 'Save' : 'Saved'; } }
const touch = x => { x.dirty = true; markSaved(); };
const obsidianLink = path => h('a', { href: 'obsidian://open?path=' + encodeURIComponent(S.proj.vault.replace(/[\\/]$/, '') + (S.proj.vault.includes('\\') ? '\\' + path.replace(/\//g, '\\') : '/' + path)) }, 'Open in Obsidian');
function pageEditor() {
  const pg = S.page, d = pg.doc, p = d.panels[S.panel] || (S.panel = 0, d.panels[0]);
  const text = (k, label, rows, hint) => field(label, h('textarea', { rows, value: p[k], oninput: e => { p[k] = e.target.value; touch(pg); if (k === 'prompt') { const b = $('#draw'); if (b) b.disabled = !p.prompt.trim() || S.drawing.has(p); } } }), hint);
  const imgs = p ? [p.art, ...p.older].filter(Boolean) : [];
  return h('div', {}, h('div', { className: 'row' }, btn('All pages', () => go('pages')), h('h1', { className: 'grow' }, d.number ? `Page ${d.number}` : base(pg.path)), obsidianLink(pg.path), h('button', { id: 'save', className: 'main', disabled: !pg.dirty, onclick: act(() => savePage(pg)) }, pg.dirty ? 'Save' : 'Saved')),
    h('div', { className: 'editor' }, h('div', { className: 'stack' },
      sheet(d, (x, i) => btn([i + 1, pic(x)], () => { S.panel = i; render(); }, { className: 'cell' + (x.art ? ' drawn' : ''), 'aria-pressed': i === S.panel, 'aria-label': `Panel ${i + 1}` })),
      field('Stage', h('select', { onchange: e => { d.status = e.target.value; touch(pg); } }, [...new Set([...STATUS, d.status])].map(s => h('option', { value: s, selected: s === d.status }, s)))),
      field('Panels per row', h('input', { value: d.layout, placeholder: Pages.rows(d).join('-'), onchange: e => { const v = e.target.value.trim(); if (v && v.split(/[^0-9]+/).reduce((a, b) => a + +b, 0) !== d.panels.length) { e.target.value = d.layout; return toast(`Rows must add up to ${d.panels.length} panels, such as ${Pages.rows(d).join('-')}.`, true); } d.layout = v; touch(pg); render(); } }), 'Top to bottom, such as 1-3-2'),
      h('div', { className: 'row' }, btn('Add panel', () => { d.panels.push(Pages.blank()); d.layout = ''; S.panel = d.panels.length - 1; touch(pg); render(); }), p && btn('Delete panel', async () => { if (await confirmBox(`Delete panel ${S.panel + 1}?`, 'Its art files stay in your vault.', 'Delete panel')) { d.panels.splice(S.panel, 1); d.layout = ''; S.panel = Math.max(0, S.panel - 1); touch(pg); render(); } })),
      p && h('div', { className: 'row' }, btn('Move earlier', () => move(-1), { disabled: !S.panel }), btn('Move later', () => move(1), { disabled: S.panel >= d.panels.length - 1 }))),
    p ? h('div', { className: 'stack' }, h('h2', {}, `Panel ${S.panel + 1}`), text('shot', 'Shot', 1), text('action', 'Action', 3), text('dialogue', 'Dialogue and captions', 3, 'One line per balloon, such as MARA: Who’s there?'), text('prompt', 'Image prompt', 5),
      h('div', { className: 'row' }, S.prompting.has(p) ? h('span', { className: 'soft', role: 'status' }, 'Writing the prompt…') : ['claude', 'openai'].map(w => btn(`Write prompt with ${NAMES[w]}`, () => writePrompt(w, pg, p)))),
      h('h3', {}, 'Art'), p.art && h('img', { className: 'art', src: imgUrl(findImg(p.art)), alt: `Art for panel ${S.panel + 1}` }),
      imgs.length > 1 && h('div', {}, h('div', { className: 'soft' }, 'Choose which version the page uses'), h('div', { className: 'strip' }, imgs.map((a, i) => btn(h('img', { src: imgUrl(findImg(a)), alt: base(a) }), () => { p.art = a; p.older = imgs.filter(x => x !== a); touch(pg); render(); }, { 'aria-pressed': i === 0 })))),
      h('div', { className: 'row' }, h('label', { className: 'grow' }, 'Shape', h('select', { onchange: e => S.size = e.target.value }, [['1536x1024', 'Wide'], ['1024x1024', 'Square'], ['1024x1536', 'Tall']].map(([v, t]) => h('option', { value: v, selected: v === S.size }, t)))), h('label', { className: 'grow' }, 'Quality', h('select', { onchange: e => S.quality = e.target.value }, ['low', 'medium', 'high'].map(v => h('option', { value: v, selected: v === S.quality }, v))))),
      h('details', { open: S.refs.size > 0 }, h('summary', {}, `Reference images (${S.refs.size} of 8)`), h('div', { className: 'checks' }, S.tree.images.length ? S.tree.images.map(i => h('label', {}, h('input', { type: 'checkbox', checked: S.refs.has(i), onchange: e => { if (e.target.checked && S.refs.size >= 8) { e.target.checked = false; return toast('Choose up to 8 reference images.', true); } S.refs[e.target.checked ? 'add' : 'delete'](i); e.target.closest('details').querySelector('summary').textContent = `Reference images (${S.refs.size} of 8)`; } }), i)) : h('p', { className: 'soft' }, 'Images in your vault appear here. Character sheets work best.'))),
      h('div', { className: 'row' }, h('button', { id: 'draw', className: 'main', disabled: S.drawing.has(p) || !p.prompt.trim(), onclick: act(() => drawPanel(pg, p)) }, S.drawing.has(p) ? 'Drawing, up to a few minutes…' : 'Draw with OpenAI'), h('label', { style: 'font-weight:400' }, h('span', { className: 'soft' }, 'Or add your own art'), h('input', { type: 'file', accept: '.png,.jpg,.jpeg,.webp,.gif', onchange: act(e => uploadArt(e.target.files[0], pg, p)) }))),
      h('p', { className: 'soft' }, `${cost('Each drawing is')} New art saves the page too.`), text('notes', 'Notes', 2)) : h('p', {}, 'This page has no panels. Add one to start.')));
  function move(n) { const a = d.panels, i = S.panel;[a[i], a[i + n]] = [a[i + n], a[i]]; S.panel += n; touch(pg); render(); }
}
const stem = (pg, p) => `page-${String(pg.doc.number || 0).padStart(3, '0')}-panel-${pg.doc.panels.indexOf(p) + 1}`;
async function attachArt(proj, pg, p, idx, path) {
  const add = x => { if (x.art) x.older.unshift(x.art); x.art = path; };
  if (S.proj?.id === proj && S.page === pg && pg.doc.panels.includes(p)) { S.tree = await api('tree', null, { p: proj }); add(p); pg.dirty = true; await savePage(pg); render(); return; }
  // The page was closed while the drawing ran, so update the saved note instead.
  const n = await api('note', null, { p: proj, path: pg.path }), doc = Pages.parse(n.text), target = doc.panels[idx];
  if (S.page?.path === pg.path || !target) return toast(`The new art is in your vault at ${path}. Add it to the panel from there.`);
  add(target); await api('note', { p: proj, path: pg.path, text: Pages.serialize(doc), mtime: n.mtime });
  if (S.proj?.id === proj) { await refresh(); if (S.view === 'pages' && !S.page) render(); }
  toast(`${base(pg.path)}, panel ${idx + 1} has new art`);
}
async function drawPanel(pg, p) {
  const proj = S.proj.id, idx = pg.doc.panels.indexOf(p); S.drawing.add(p); render();
  try { const r = await api('draw', { p: proj, prompt: p.prompt, size: S.size, quality: S.quality, refs: [...S.refs], stem: stem(pg, p) }); S.drawing.delete(p); await attachArt(proj, pg, p, idx, r.path); }
  finally { S.drawing.delete(p); if (S.page === pg) render(); }
}
async function uploadArt(file, pg, p) {
  if (!file) return; const proj = S.proj.id, idx = pg.doc.panels.indexOf(p);
  const b64 = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = () => no(new Error("Couldn't read that image.")); r.readAsDataURL(file); });
  await attachArt(proj, pg, p, idx, (await api('upload', { p: proj, name: file.name, b64, stem: stem(pg, p) })).path);
}
const bibleNotes = () => S.proj.production ? Production.core() : S.tree.notes.filter(n => n.startsWith(S.proj.folder + '/Story Bible/'));
async function writePrompt(who, pg, p) {
  S.prompting.add(p); render();
  try {
    const before = p.prompt, t = await ask(who, [{ who: 'user', text: `Write an image prompt for this panel.\nShot: ${p.shot || 'your choice'}\nAction: ${p.action}\nDialogue, for mood only: ${p.dialogue}\n${before ? `Current prompt to improve: ${before}` : ''}` }], bibleNotes(), 'Reply with only the image prompt, in one paragraph under 150 words. Describe each visible character by their fixed look from the notes, then the setting, camera angle, lighting and mood. No lettering or balloons.');
    if (p.prompt !== before) return toast('You edited the prompt in the meantime, so yours was kept.');
    p.prompt = t.trim(); if (S.page === pg) touch(pg); else toast('The page was closed before the prompt was ready, so it was not saved.', true);
  } finally { S.prompting.delete(p); if (S.page === pg) render(); }
}
function breakdown() {
  const notes = S.tree.notes.filter(n => n.startsWith(S.proj.folder + '/') && !n.includes('/Pages/')); const script = S.proj.folder + '/Script.md';
  const src = h('select', {}, notes.map(n => h('option', { value: n, selected: n === script }, n.slice(S.proj.folder.length + 1)))), who = h('select', {}, Object.entries(NAMES).map(([k, v]) => h('option', { value: k }, v))), count = h('input', { type: 'number', min: 1, max: 60, placeholder: 'Let the assistant decide' }), status = h('div', { className: 'soft', role: 'status' });
  const run = btn('Plan pages', async () => {
    const note = await api('note', null, { p: S.proj.id, path: src.value }), body = note.text.replace(/^#.*$/m, '').trim(); if (!body) throw new Error('That note is empty. Write some of the script first.');
    run.disabled = true; status.textContent = 'Planning pages. A long script can take a few minutes.'; const proj = S.proj.id;
    try {
      const t = await ask(who.value, [{ who: 'user', text: `Break this script into graphic novel pages${count.value ? `, about ${count.value}` : ''}. Keep the author's dialogue word for word. Use 3 to 7 panels on most pages and end right-hand pages on a hook where the story allows. Page numbering starts at ${nextPage()}.\n\n<script>\n${body}\n</script>` }], bibleNotes(), 'Reply with only JSON, no other text: [{"title":"short title","panels":[{"shot":"","action":"","dialogue":"NAME: line\\nNAME: line"}]}]', n => status.textContent = `Planning pages. ${n.toLocaleString()} characters so far.`);
      let pages; try { pages = JSON.parse(t.slice(t.indexOf('['), t.lastIndexOf(']') + 1)); } catch { throw new Error('The plan came back incomplete. Try a shorter section of the script.'); }
      const str = v => (Array.isArray(v) ? v.join('\n') : v == null ? '' : String(v)).replace(/^## /gm, '');
      pages = pages.filter(x => Array.isArray(x?.panels) && x.panels.length).map(x => ({ title: str(x.title).replace(/\n/g, ' '), panels: x.panels.map(q => ({ shot: str(q.shot), action: str(q.action), dialogue: str(q.dialogue) })) }));
      if (!pages.length) throw new Error('The plan had no pages in it. Try again.');
      if (S.proj?.id !== proj || !$('#dialog').open) return; const first = nextPage();
      dialog(h('h2', {}, `${pages.length} pages planned`), h('p', { className: 'soft' }, 'Nothing is saved yet. New pages go after your existing ones.'), h('div', { className: 'checks', style: 'max-height:45vh' }, pages.map((x, i) => h('details', {}, h('summary', {}, `Page ${first + i}: ${x.title} (${x.panels.length} panels)`), x.panels.map((q, j) => h('p', { className: 'soft', style: 'white-space:pre-wrap;margin:6px 0 6px 14px' }, `${j + 1}. ${q.shot}. ${q.action}${q.dialogue ? '\n' + q.dialogue : ''}`))))),
        h('div', { className: 'row' }, btn('Create pages', async () => { for (let i = 0; i < pages.length; i++) await api('note', { p: proj, path: pagePath(first + i), text: Pages.serialize(Pages.create(first + i, pages[i].panels, pages[i].title)) }); closeDialog(); await refresh(); render(); toast(`${pages.length} pages created in your vault`); }, { className: 'main' }), btn('Cancel', closeDialog)));
    } catch (e) { status.textContent = ''; throw e; } finally { run.disabled = false; }
  }, { className: 'main' });
  dialog(h('h2', {}, 'Break script into pages'), field('Script note', src), field('Planned by', who), field('Number of pages', count), status, h('div', { className: 'row' }, run, btn('Cancel', closeDialog)));
}

/* ---------- notes ---------- */
let findTimer;
function notesView() {
  const list = h('div', { className: 'list' }); const item = (n, sub) => btn([base(n), sub && h('div', { className: 'soft' }, sub)], () => openNote(n), { 'aria-current': S.note?.path === n });
  const fill = () => { const own = S.proj.folder ? S.proj.folder + '/' : '', notes = S.all ? S.tree.notes : S.tree.notes.filter(n => n.startsWith(own)), g = {}; for (const n of notes) (g[n.split('/').slice(0, -1).join('/')] ??= []).push(n); list.replaceChildren(...Object.entries(g).flatMap(([d, ns]) => [h('h3', {}, d === S.proj.folder ? S.proj.name : own && d.startsWith(own) ? d.slice(own.length) : d || 'Vault'), ...ns.map(n => item(n))])); };
  fill();
  const search = h('input', { type: 'search', placeholder: 'Search the whole vault', 'aria-label': 'Search the whole vault', oninput: () => { clearTimeout(findTimer); findTimer = setTimeout(act(async () => { const q = search.value.trim(); if (!q) return fill(); const { hits } = await api('search', null, { p: S.proj.id, q }); if (search.value.trim() !== q) return; list.replaceChildren(...(hits.length ? hits.map(x => item(x.path, x.snippet)) : [h('p', { className: 'soft', style: 'padding:8px' }, 'No notes match.')])); }), 250); } });
  const n = S.note;
  return h('div', { className: 'notes' }, h('div', { className: 'paper' }, btn('New note', () => newNote('', ''), {}), search, S.proj.folder && h('label', { style: 'font-weight:400' }, h('input', { type: 'checkbox', checked: S.all, onchange: e => { S.all = e.target.checked; fill(); } }), ' Show the whole vault'), list),
    n ? h('div', { className: 'paper' }, h('div', { className: 'row' }, h('div', { className: 'grow' }, h('h2', {}, base(n.path)), h('div', { className: 'soft' }, n.path)), obsidianLink(n.path), h('button', { id: 'save', className: 'main', disabled: !n.dirty, onclick: act(saveNote) }, n.dirty ? 'Save' : 'Saved')), h('textarea', { id: 'note', 'aria-label': 'Note text', value: n.text, oninput: e => { n.text = e.target.value; touch(n); } })) : h('p', {}, 'Choose a note to read or edit it.'));
}
async function openNote(path) { if (!await leaveOk()) return; S.note = await api('note', null, { p: S.proj.id, path }); S.view = 'notes'; render(); }
async function saveNote() { const n = S.note; try { const sent = n.text, r = await api('note', { p: S.proj.id, path: n.path, text: sent, mtime: n.mtime }); n.mtime = r.mtime; n.dirty = n.text !== sent; markSaved(); toast('Saved to your vault'); } catch (e) { if (e.status === 409) return conflict(e, n.path, n.text, async () => { S.note = null; await refresh(); if (S.tree.notes.includes(n.path)) S.note = await api('note', null, { p: S.proj.id, path: n.path }); render(); }); throw e; } }
function newNote(text, suggested) {
  const prod = S.proj.production, own = prod ? '00 Inbox' : S.proj.folder, dirs = [...new Set([...(prod ? [own, '06 Production', '04 Episodes'] : [own, own + '/Story Bible', own + '/Drafts']), ...S.tree.notes.map(n => n.split('/').slice(0, -1).join('/'))])].filter(Boolean).sort();
  const name = h('input', { value: suggested }), dir = h('select', {}, dirs.map(d => h('option', { value: d, selected: d === (text && !prod ? own + '/Drafts' : own) }, d)));
  dialog(h('h2', {}, text ? 'Save as note' : 'New note'), field('Name', name), field('Folder', dir), h('div', { className: 'row' }, btn(text ? 'Save note' : 'Create note', async () => { const n = name.value.replace(/[\\/:*?"<>|#^\[\]]/g, '').replace(/^\.+/, '').trim(); if (!n) throw new Error('Give the note a name.'); const path = `${dir.value}/${n}.md`; await api('note', { p: S.proj.id, path, text: text || `# ${n}\n\n` }); closeDialog(); S.tree = await api('tree', null, { p: S.proj.id }); toast('Saved to ' + path); if (!text) await openNote(path); else render(); }, { className: 'main' }), btn('Cancel', closeDialog)));
}

/* ---------- assistants ---------- */
async function ask(who, ...a) { for (; ;) try { return await ask1(who, ...a); } catch (e) { if (!e.limit) throw e; await hold(e.limit); } }
async function ask1(who, messages, attach, instructions, progress, onText, onNote, signal) {
  const r = await fetch('/api/chat', { method: 'POST', signal, headers: { 'x-studio': '1', 'content-type': 'application/json' }, body: JSON.stringify({ p: S.proj.id, who, messages, attach, instructions }) }).catch(e => { throw e.name === 'AbortError' ? e : new Error('The app has stopped. Start it again, then reload this page.'); });
  if (!r.ok) throw new Error((await r.json()).error);
  const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '', out = '';
  for (; ;) { const { done, value } = await rd.read(); if (done) break; buf += dec.decode(value, { stream: true }); let i; while ((i = buf.indexOf('\n')) >= 0) { const o = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1); if (o.text) { out += o.text; onText?.(out); progress?.(out.length); } if (o.note) onNote ? onNote(o.note) : toast(o.note, true); if (o.error) throw Object.assign(new Error(o.error), { limit: o.limit }); } }
  if (!out.trim()) throw new Error(`${NAMES[who]} sent an empty reply. Try again.`); return out;
}
function attached() { const a = S.bible ? bibleNotes() : [], o = S.view === 'notes' ? S.note?.path : S.page?.path; if (S.useOpen && o) a.push(o); return [...new Set([...a, ...S.pinned])]; }
async function send(targets, text) {
  if (!text.trim() || S.busy) return; if (dirty() && S.useOpen) toast('The assistants read the saved version of your open note. Save to include your latest edits.');
  const proj = S.proj.id, msgs = S.msgs; msgs.push({ who: 'user', text: text.trim(), to: targets }); const history = msgs.map(m => ({ who: m.who, text: m.text })), attach = attached();
  const replies = targets.map(who => ({ who, text: '', live: true })); msgs.push(...replies); S.busy = targets.length; S.draft = ''; render(); const t = $('.talk'); if (t) t.scrollTop = 1e9;
  await Promise.all(replies.map(async m => {
    const stop = new AbortController(); S.stops.add(stop);
    try { await ask(m.who, history, attach, m.who === 'claude' && S.proj?.production ? Production.always() : '', null, x => { m.text = x; const el = m.el; if (el?.isConnected) { const near = t => t.scrollHeight - t.scrollTop - t.clientHeight < 80, k = $('.talk'), n = near(k); el.textContent = x; if (n) k.scrollTop = 1e9; } }, n => m.note = n, stop.signal); }
    catch (e) { m.error = e.name === 'AbortError' ? 'Stopped.' : e.message; }
    finally { S.stops.delete(stop); m.live = false; S.busy--; if (S.msgs === msgs) redrawTalk(); }
  }));
  await api('thread', { p: proj, messages: msgs.map(({ el, live, ...m }) => m) });
}
function talkItems() {
  if (!S.msgs.length) return [h('p', {}, 'Claude and ChatGPT share this conversation, so either can build on or challenge the other.'), h('p', { className: 'soft' }, 'Nothing they write goes into your vault until you save it.')];
  return S.msgs.map(m => { const other = m.who === 'claude' ? 'openai' : 'claude', b = h('div', { className: 'body' }, m.text || (m.live ? 'Thinking…' : '')); m.el = b;
    return h('div', { className: 'msg ' + m.who }, h('div', { className: 'who' }, m.who === 'user' ? `You, to ${(m.to || []).map(x => NAMES[x]).join(' and ')}` : NAMES[m.who]), b, m.note && h('p', { className: 'soft' }, m.note), m.error && h('p', { className: 'err' }, m.error),
      m.who !== 'user' && !m.live && m.text && h('div', { className: 'row' }, btn('Save as note', () => newNote(m.text, ''), { className: 'quiet' }), S.view === 'notes' && S.note && btn('Add to open note', () => { S.note.text = S.note.text.replace(/\s*$/, '\n\n') + m.text + '\n'; touch(S.note); $('#note').value = S.note.text; toast('Added at the end. Save when it looks right.'); }, { className: 'quiet' }), btn(`Ask ${NAMES[other]} to critique`, () => send([other], `Critique ${NAMES[m.who]}'s reply that begins "${m.text.slice(0, 60).replace(/\s+/g, ' ')}". Say what works, what doesn't, and suggest a stronger version.`), { className: 'quiet', disabled: S.busy > 0 })));
  });
}
function redrawTalk() { const t = $('.talk'); if (!t) return; const y = t.scrollTop; t.replaceChildren(...talkItems()); t.scrollTop = y; $('.ask')?.replaceWith(askBox()); }
function rail() { return h('aside', { className: 'rail', 'aria-label': 'Assistants' }, h('div', { className: 'talk' }, talkItems()), askBox()); }
function askBox() {
  const sel = S.who === 'both' ? ['claude', 'openai'] : [S.who], box = h('textarea', { rows: 3, 'aria-label': 'Message', placeholder: 'Ask about your story', value: S.draft, oninput: e => S.draft = e.target.value, onkeydown: act(async e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); await send(sel, box.value); } }) });
  const check = (label, on, fn) => h('label', {}, h('input', { type: 'checkbox', checked: on, onchange: e => { fn(e.target.checked); count.textContent = `Notes to include (${attached().length})`; } }), label), count = h('summary', {}, `Notes to include (${attached().length})`);
  return h('div', { className: 'ask' }, h('div', { className: 'pick', role: 'group', 'aria-label': 'Who answers' }, [['openai', 'ChatGPT'], ['claude', 'Claude'], ['both', 'Both']].map(([k, t]) => btn(t, () => { S.who = k; $('.ask').replaceWith(askBox()); }, { 'aria-pressed': S.who === k }))),
    h('details', {}, count, h('div', { className: 'checks' }, check(S.proj.production ? 'Production rules, visual rules and open decisions' : 'Everything in Story Bible', S.bible, v => S.bible = v), check('The page or note I have open', S.useOpen, v => S.useOpen = v), S.tree.notes.map(n => check(n, S.pinned.has(n), v => S.pinned[v ? 'add' : 'delete'](n))))), box,
    h('div', { className: 'row' }, S.busy ? btn('Stop', () => S.stops.forEach(s => s.abort())) : btn('Send', () => send(sel, box.value), { className: 'main' }), h('span', { className: 'grow' }),
      S.msgs.length > 0 && !S.busy && [btn('Save chat', () => newNote(S.msgs.map(m => `## ${m.who === 'user' ? 'Me' : NAMES[m.who]}\n\n${m.text}`).join('\n\n'), 'Chat ' + new Date().toLocaleDateString('en-CA')), { className: 'quiet' }), btn('New chat', async () => { if (await confirmBox('Start a new chat?', 'This one leaves the screen. Save it first if you want it in your vault.', 'Start new chat')) { await api('thread', { p: S.proj.id, archive: true }); S.msgs = []; render(); } }, { className: 'quiet' })]));
}

/* ---------- print and settings ---------- */
function printView() {
  return h('div', {}, h('div', { className: 'row no-print' }, h('div', { className: 'grow' }, h('h1', {}, 'Print'), h('p', { className: 'soft' }, 'Choose “Save as PDF” in the print window. Pages are 6.625 × 10.25 inches, a standard comic size.')), h('label', { style: 'font-weight:400' }, h('input', { type: 'checkbox', checked: S.lines, onchange: e => { S.lines = e.target.checked; render(); } }), ' Show dialogue'), btn('Print or save PDF', () => print(), { className: 'main', disabled: !S.pages.length })),
    S.pages.length ? h('div', { className: 'prints' }, S.pages.map(p => h('section', { className: 'print-page', 'aria-label': `Page ${p.doc.number}` }, sheet(p.doc, x => { const im = pic(x); if (im) im.loading = 'eager'; return h('div', { className: 'cell' + (x.art ? ' drawn' : '') }, !x.art && h('span', { style: 'padding:8px;font-weight:400' }, x.action.slice(0, 160)), im, S.lines && x.dialogue && h('div', { className: 'lines' }, x.dialogue)); })))) : h('p', { className: 'no-print' }, 'Pages you create appear here, ready to print.'));
}
// Which models work on this, and how hard they think. Shown on the Images page and in Settings.
const CLAUDES = [['claude-haiku-5-5', 'Haiku 5.5', 'Fastest, and lightest on your limit'], ['claude-sonnet-5-6', 'Sonnet 5.6', 'A balance of care and limit use'], ['claude-opus-5-6', 'Opus 5.6', 'Most careful, and uses your limit fastest']], LEVELS = [['low', 'Low', 'Quickest, and lightest on your limit'], ['medium', 'Medium', 'A little more care'], ['high', 'High', 'More careful, and uses more of your limit'], ['xhigh', 'Extra high', 'Slowest, and uses the most']]; let gpts = null;
function slider(label, steps, value, save) {
  let at = steps.findIndex(s => s[0] === value); const known = at >= 0; if (!known) at = steps.length - 1;
  const name = h('b', {}, known ? steps[at][1] : value), why = h('div', { className: 'soft' }, known ? steps[at][2] : 'Chosen in your settings'), show = i => { name.textContent = steps[i][1]; why.textContent = steps[i][2]; bar.setAttribute('aria-valuetext', steps[i][1]); };
  const bar = h('input', { type: 'range', min: 0, max: steps.length - 1, step: 1, value: at, 'aria-label': label, 'aria-valuetext': known ? steps[at][1] : value, oninput: e => show(+e.target.value), onchange: act(e => save(steps[+e.target.value][0])) });
  return h('div', { className: 'slide' }, h('div', { className: 'row' }, h('span', { className: 'grow' }, label), name), bar, h('div', { className: 'ticks', 'aria-hidden': 'true' }, steps.map(s => h('span', {}, s[1]))), why);
}
function aiPanel() {
  const c = S.cfg, save = async x => { S.cfg = await api('settings', x); toast('Saved. Used from the next request on.'); }, pick = h('div'), think = h('div');
  const fill = () => { const list = gpts?.length ? gpts : [{ id: c.openaiModel, name: c.openaiModel, efforts: LEVELS.map(l => l[0]) }], cur = () => list.find(m => m.id === S.cfg.openaiModel), effort = () => think.replaceChildren(slider('ChatGPT thinking', LEVELS.filter(l => (cur()?.efforts?.length ? cur().efforts : LEVELS.map(x => x[0])).includes(l[0])), S.cfg.openaiEffort, v => save({ openaiEffort: v })));
    const about = h('div', { className: 'soft' }, cur()?.about || ''); pick.replaceChildren(h('label', {}, 'ChatGPT model', h('select', { onchange: act(async e => { await save({ openaiModel: e.target.value }); about.textContent = cur()?.about || ''; effort(); }) }, !cur() && h('option', { value: c.openaiModel, selected: true }, c.openaiModel), list.map(m => h('option', { value: m.id, selected: m.id === S.cfg.openaiModel }, m.name)))), about); effort(); };
  fill(); if (!gpts) api('models', null, { who: 'openai' }).then(r => { gpts = r.models; if (pick.isConnected) fill(); }).catch(() => {});
  return h('div', { className: 'ais' }, h('section', { className: 'stack' }, h('h3', {}, 'ChatGPT'), pick, think), h('section', { className: 'stack' }, h('h3', {}, 'Claude'), slider('Claude model', CLAUDES, c.claudeModel, v => save({ claudeModel: v })), slider('Claude thinking', LEVELS, c.claudeEffort, v => save({ claudeEffort: v }))));
}
// Who draws. ComfyUI runs on this computer, so its pictures are free and use none of the ChatGPT plan.
const ARTISTS = [['openai', 'ChatGPT draws everything', 'Uses your ChatGPT plan.'], ['mixed', 'ChatGPT draws, Comfy changes', 'ChatGPT makes new pictures. Comfy makes changes and parallax layers.'], ['comfy', 'Comfy draws everything', 'Fastest. Uses none of your ChatGPT plan for pictures.']];
// Progress notes name whoever is really drawing.
const byComfy = t => S.cfg?.artist === 'comfy' || S.cfg?.artist === 'mixed' && /changing the sketch|correcting|your change|Claude’s change|layer|second position/.test(t);
const whoDraws = t => /^ChatGPT is (sketching|drawing|correcting|changing the sketch|making (the .* layer|your change|Claude’s change))/.test(t) && byComfy(t) ? t.replace('ChatGPT', 'Comfy').replace(' in a new chat', '') : t;
let comfySeen = null;
function artistPanel() {
  const c = S.cfg, save = async x => { S.cfg = await api('settings', x); toast('Saved. Used from the next picture on.'); }, box = h('div', { className: 'stack' }), more = h('div', { className: 'stack' });
  const show = () => {
    const r = comfySeen, cur = S.cfg.artist; more.hidden = cur === 'openai'; if (cur === 'openai') return;
    const say = !r ? 'Looking for ComfyUI…' : !r.found ? r.error : r.ready ? `ComfyUI ${r.version} is ready${r.card ? ` on your ${r.card}` : ''}. Drawing with FLUX 3 Klein.` : `ComfyUI is running, but it’s missing ${r.missing.join(' and ')}. In Comfy, open Templates and choose “FLUX 3 Klein: Image Edit”.`;
    const takes = h('select', { onchange: act(e => save({ comfyTakes: +e.target.value })) }, [1, 2, 3, 4].map(n => h('option', { value: n, selected: n === S.cfg.comfyTakes }, n === 1 ? '1, the quickest' : `${n}, and Claude picks the best`)));
    const mine = f => S.cfg.comfyLoras.find(l => l.file === f), trained = (r?.loras || []).map(f => { const l = mine(f) || {}, name = h('input', { value: l.name || '', placeholder: 'Character name', 'aria-label': `Character in ${f}` }), word = h('input', { value: l.trigger || '', placeholder: 'Trigger word', 'aria-label': `Trigger word for ${f}` }), keep = act(async () => { const rest = S.cfg.comfyLoras.filter(x => x.file !== f); await save({ comfyLoras: name.value.trim() ? [...rest, { file: f, name: name.value, trigger: word.value, strength: l.strength || .5 }] : rest }); }); name.onchange = keep; word.onchange = keep; return h('div', { className: 'stack' }, h('b', {}, f.replace(/\.safetensors$/, '')), h('div', { className: 'row' }, name, word)); });
    more.replaceChildren(h('p', { className: r && !(r.found && r.ready) ? 'err' : 'soft', role: 'status' }, say), h('div', {}, btn('Check ComfyUI again', look, { className: 'quiet' })), h('label', {}, 'Takes of each new picture', takes), ...(trained.length ? [h('details', {}, h('summary', {}, 'Trained characters'), h('p', { className: 'soft' }, 'Name the character, and Comfy uses their training whenever that name is in the shot. Leave the name empty to switch one off.'), ...trained)] : []));
  };
  const look = async () => { comfySeen = null; show(); comfySeen = await api('comfy'); show(); };
  const about = h('p', { className: 'soft' }), say = () => about.textContent = ARTISTS.find(a => a[0] === S.cfg.artist)?.[2] || '';
  box.append(h('label', {}, 'Who draws', h('select', { onchange: act(async e => { await save({ artist: e.target.value }); say(); show(); if (S.cfg.artist !== 'openai' && !comfySeen?.ready) await look(); }) }, ARTISTS.map(([v, t]) => h('option', { value: v, selected: v === c.artist }, t)))), about, more); say(); show(); if (c.artist !== 'openai' && !comfySeen) look().catch(() => {});
  return box;
}
function settingsView() {
  const c = S.cfg, key = (k, has, label, url) => { const i = h('input', { type: 'password', autocomplete: 'off', placeholder: has ? 'Saved. Paste a new key to replace it.' : 'Paste your key' }); return [field(label, i, h('span', {}, 'Create one at ', h('a', { href: 'https://' + url, target: '_blank', rel: 'noreferrer' }, url))), h('div', { className: 'row' }, btn('Save key', async () => { if (!i.value.trim()) throw new Error('Paste a key first.'); S.cfg = await api('settings', { [k]: i.value }); render(); toast('Key saved on this computer'); }), has && btn('Remove key', async () => { S.cfg = await api('settings', { [k]: '' }); render(); }, { className: 'quiet' }))]; };
  const model = (k, label, who) => { const id = 'list-' + k, l = h('datalist', { id }), i = h('input', { value: c[k], list: id, onchange: act(async () => { S.cfg = await api('settings', { [k]: i.value }); toast('Model saved'); }) }); return [field(label, i), l, h('div', {}, btn('Load models from my account', async () => { const { models } = await api('models', null, { who }); l.replaceChildren(...models.filter(m => k !== 'imageModel' || m.includes('image')).map(m => h('option', { value: m }))); toast(`Connected. ${models.length} models found. Clear the box to see them.`); }, { className: 'quiet' }))]; };
  const pick = h('select', { onchange: act(async e => { const m = e.target.value; if (m === 'api' && !await confirmBox('Switch to API keys?', 'Every script, picture and review is then charged to your API accounts, on top of your subscriptions.', 'Use API keys')) return render(); S.cfg = await api('settings', { mode: m }); render(); }) }, [['plan', 'My Claude and ChatGPT subscriptions'], ['api', 'API keys, paid per use']].map(([v, t]) => h('option', { value: v, selected: v === c.mode }, t)));
  const block = (...x) => h('section', { className: 'block stack' }, ...x), looks = block(h('div', {}, h('h2', {}, 'Appearance'), h('p', { className: 'soft', style: 'margin-top:4px' }, 'Changes right away, for this computer only.')), h('div', { className: 'options looks' }, Look.LOOKS.map(([k, t, why]) => h('button', { type: 'button', className: 'option', 'aria-pressed': String(Look.look === k), onclick: () => { Look.set('look', k); render(); } }, h('span', { className: 'grow' }, h('span', { className: `lookpic pic-${k}`, 'aria-hidden': 'true' }, h('i'), h('i'), h('i')), h('b', {}, t), h('span', { className: 'soft' }, why))))), Look.look !== 'ink' && h('div', { className: 'pick', role: 'group', 'aria-label': 'Light or dark' }, Look.MODES.map(([k, t]) => btn(t, () => { Look.set('mode', k); render(); }, { 'aria-pressed': String(Look.mode === k) })))), voice = block(h('h2', {}, 'ElevenLabs'), key('elevenKey', c.hasEleven, 'ElevenLabs API key', 'elevenlabs.io'), h('p', { className: 'soft' }, 'Used to record voice takes with your approved voices. Uses the credits in your ElevenLabs plan.'));
  if (c.mode === 'plan') {
    const box = h('div', { className: 'pair' }), bar = w => h('div', {}, h('div', { className: 'soft' }, `${w.mins >= 1440 ? `Weekly limit${w.name ? ` for ${w.name}` : ''}` : `${Math.round((w.mins || 300) / 60)}-hour limit`}: ${Math.max(0, 100 - w.used)}% left${w.resetsAt ? `, resets ${new Date(w.resetsAt * 1000).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}` : ''}`), h('div', { className: 'meter' }, h('i', { style: `width:${Math.max(0, 100 - w.used)}%` })));
    const say = (x, name, cmd) => x.error ? h('div', { className: 'issues' }, x.error) : !x.found ? h('div', { className: 'issues' }, `${name} isn’t installed on this computer, or the app can’t find it.`) : !x.signedIn ? h('div', { className: 'issues' }, `${name} is installed but not signed in. Open PowerShell, run ${cmd}, and sign in with your subscription.`) : !x.byPlan ? h('div', { className: 'issues' }, `${name} is signed in with an API account, which is billed separately. The app won’t use it. Sign out in PowerShell and sign in with your subscription.`) : h('p', { className: 'good' }, `Connected through your ${x.plan ? x.plan[0].toUpperCase() + x.plan.slice(1) + ' ' : ''}plan`);
    const check = async () => { box.replaceChildren(h('p', { className: 'soft', role: 'status' }, 'Checking both sign-ins…')); try { const r = await api('plans'); box.replaceChildren(block(h('h2', {}, 'Claude'), say(r.claude, 'Claude Code', 'claude'), ...(r.claude.windows || []).map(bar), r.claude.byPlan && !r.claude.windows?.length && h('p', { className: 'soft' }, r.claude.why === 'old' ? 'Claude Code didn’t say how much is left. Updating it usually fixes this: open PowerShell, run claude update, then check again.' : 'Claude Code couldn’t get your remaining limit just now. Check again in a minute.'), r.claude.extra && h('div', { className: 'issues' }, 'Extra usage is turned on in your Claude account, so work past a limit can cost money. The app stops if it sees that happen. To rule it out, turn extra usage off in your Claude account settings.'), h('p', { className: 'soft' }, `Shared with your Claude chats. If a limit runs out, the app pauses and carries on after the reset.${r.claude.extra ? '' : ' Keep extra usage turned off in your Claude account settings, so reaching a limit can’t cost money.'}`)), block(h('h2', {}, 'ChatGPT'), say(r.openai, 'Codex', 'codex'), ...(r.openai.windows || []).map(bar), h('p', { className: 'soft' }, `Shared with your other Codex work. The app pauses at 5% left, so a job doesn’t run over into credits${r.openai.credits ? ` (you have ${r.openai.credits})` : ''}.`))); } catch (e) { box.replaceChildren(h('div', { className: 'issues' }, e.message)); } };
    check();
    return h('div', { className: 'form stack' }, h('h1', {}, 'Settings'), looks, field('Claude and ChatGPT run on', pick), box, h('div', {}, btn('Check both plans again', check)), block(h('div', {}, h('h2', {}, 'Models'), h('p', { className: 'soft', style: 'margin-top:4px' }, 'These apply to every project, and are also on the Images page.')), aiPanel(), h('h2', {}, 'Pictures'), artistPanel()), voice, Control.settings(), desk && updates());
  }
  return h('div', { className: 'form stack' }, h('h1', {}, 'Settings'), looks, field('Claude and ChatGPT run on', pick), h('p', { className: 'soft' }, `Keys are stored in ${c.dataFolder} on this computer, never in your vault. API use is charged by each company, separately from a Claude or ChatGPT subscription.`),
    h('h2', {}, 'Claude'), key('claudeKey', c.keyClaude, 'Claude API key', 'platform.claude.com'), model('claudeModel', 'Writing model', 'claude'), h('h2', {}, 'ChatGPT'), key('openaiKey', c.keyOpenai, 'OpenAI API key', 'platform.openai.com'), model('openaiModel', 'Writing model', 'openai'), model('imageModel', 'Drawing model', 'openai'), h('h2', {}, 'Pictures'), artistPanel(),
    voice, Control.settings(), desk && updates());
}
act(async () => { S.cfg = await api('state'); await readLogos(); render(); })();
