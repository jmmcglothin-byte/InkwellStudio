// Runs Claude Code and Codex on this computer, signed in with the author's own Claude and ChatGPT plans.
// The app never sees a password or key. It refuses to start a job that would be billed as API use or paid from credits.
const fs = require('fs'), os = require('os'), path = require('path');
const { spawn, spawnSync } = require('child_process');
const win = process.platform === 'win32', STOP_AT = 95; // percent of a ChatGPT limit; the rest is a cushion so one job can't run over into credits
class PlanError extends Error { constructor(msg, status = 502, limit) { super(msg); this.status = status; this.limit = limit; } }
const LABEL = { claude: 'Claude Code', openai: 'Codex' };

/* ---------- finding the two programs ---------- */
// Windows gives an app the search path from when it was opened, so a program installed since then is looked up in the saved path.
let saved; function savedPath() {
  if (saved) return saved; saved = [];
  for (const k of ['HKCU\\Environment', 'HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Environment']) { const r = spawnSync('reg', ['query', k, '/v', 'Path'], { windowsHide: true, encoding: 'utf8' }), m = /REG_(?:EXPAND_)?SZ\s+(.+)/.exec(r.stdout || ''); if (m) saved.push(...m[1].trim().split(';').map(x => x.replace(/%([^%]+)%/g, (y, n) => process.env[n] || y))); }
  return saved;
}
function find(who) {
  const set = process.env[who === 'claude' ? 'STUDIO_CLAUDE_BIN' : 'STUDIO_CODEX_BIN'], name = who === 'claude' ? 'claude' : 'codex', h = os.homedir();
  if (set) return set.endsWith('.js') ? [process.execPath, set] : [set];
  const dirs = [...(process.env.PATH || process.env.Path || '').split(path.delimiter), path.join(h, '.local', 'bin'), path.join(h, '.codex', 'bin'), '/opt/homebrew/bin', '/usr/local/bin'];
  if (win) dirs.push(...savedPath(), path.join(process.env.APPDATA || path.join(h, 'AppData/Roaming'), 'npm'), path.join(process.env.LOCALAPPDATA || path.join(h, 'AppData/Local'), 'Programs/OpenAI/Codex/bin'), path.join(process.env.LOCALAPPDATA || path.join(h, 'AppData/Local'), 'Microsoft/WinGet/Links'));
  for (const d of dirs) {
    if (!d || !path.isAbsolute(d)) continue;
    if (!win) { const f = path.join(d, name); try { fs.accessSync(f, fs.constants.X_OK); if (fs.statSync(f).isFile()) return [f]; } catch {} continue; }
    if (fs.existsSync(path.join(d, name + '.exe'))) return [path.join(d, name + '.exe')];
    // Installed with npm: run the program itself rather than its .cmd shortcut, which would need a shell.
    const pkg = path.join(d, 'node_modules', ...(who === 'claude' ? ['@anthropic-ai', 'claude-code'] : ['@openai', 'codex']));
    if (fs.existsSync(path.join(d, name + '.cmd')) && fs.existsSync(pkg)) try { const b = JSON.parse(fs.readFileSync(path.join(pkg, 'package.json'), 'utf8')).bin, f = path.join(pkg, typeof b === 'string' ? b : b[name]); return /\.(c|m)?js$/.test(f) ? [process.execPath, f] : [f]; } catch {}
  }
  return null;
}
const HOW = { claude: 'Install Claude Code, open a new PowerShell window, run claude, and sign in with your Claude subscription. Then restart the app.', openai: 'Install Codex, open a new PowerShell window, run codex, and sign in with ChatGPT. Then restart the app.' };
function program(who) { const x = find(who); if (!x) throw new PlanError(`The app can't find ${LABEL[who]} on this computer. ${HOW[who]}`, 401); return x; }
// Any API key or other service set on this computer is hidden from both programs, so they can only use the plan sign-in.
function cleanEnv() {
  const e = { ...process.env };
  for (const k of Object.keys(e)) if (/^(ANTHROPIC_|OPENAI_|AZURE_OPENAI|CODEX_API_KEY|CODEX_ACCESS_TOKEN|CLAUDE_CODE_USE_|CLAUDE_CODE_OAUTH|CLAUDE_CODE_API|CLAUDE_CODE_ENTRYPOINT|CLAUDECODE)/i.test(k)) delete e[k];
  if (process.versions.electron) e.ELECTRON_RUN_AS_NODE = '1'; // the Windows app doubles as Node for a program installed with npm
  return e;
}

/* ---------- running them ---------- */
const live = new Set();
function kill(c) { if (c.exitCode != null) return; if (win) spawnSync('taskkill', ['/pid', String(c.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' }); else try { process.kill(-c.pid, 'SIGTERM'); } catch { try { c.kill(); } catch {} } }
const stopAll = () => { for (const c of live) kill(c); };
function run(who, args, { input, cwd, signal, minutes = 10, onLine }) {
  const [cmd, ...pre] = program(who);
  return new Promise((ok, no) => {
    if (signal?.aborted) return no(Object.assign(new Error('Stopped'), { name: 'AbortError' }));
    let err = '', buf = '', failed, over = false; const c = spawn(cmd, [...pre, ...args], { cwd, env: cleanEnv(), windowsHide: true, detached: !win, stdio: ['pipe', 'pipe', 'pipe'] }); live.add(c);
    const quit = e => { failed ||= e; kill(c); }, abort = () => quit(Object.assign(new Error('Stopped'), { name: 'AbortError' }));
    signal?.addEventListener('abort', abort, { once: true });
    const timer = setTimeout(() => quit(new PlanError(`${LABEL[who]} took more than ${minutes} minutes, so the app stopped it. Try again.`, 504)), minutes * 60000);
    const line = l => { if (!l.trim() || failed) return; try { onLine?.(l, quit, c); } catch (e) { quit(e); } };
    c.stdout.setEncoding('utf8'); c.stderr.setEncoding('utf8');
    c.stdout.on('data', d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { line(buf.slice(0, i).replace(/\r$/, '')); buf = buf.slice(i + 1); } });
    c.stderr.on('data', d => { err = (err + d).slice(-4000); });
    const end = (e, code) => { if (over) return; over = true; clearTimeout(timer); signal?.removeEventListener('abort', abort); live.delete(c); if (!e) line(buf); if (failed || e) return no(failed || new PlanError(`The app couldn't start ${LABEL[who]}: ${e.message}`)); ok({ code, err }); };
    c.on('error', e => end(e)); c.on('close', code => end(null, code));
    c.stdin.on('error', () => {}); if (input === undefined) return; c.stdin.end(input);
  });
}
// Codex works on one job at a time and Claude on two, so a long episode doesn't burn through a limit all at once.
const room = { claude: 2, openai: 1 }, queues = { claude: [], openai: [] };
async function turn(who, fn) { if (room[who] > 0) room[who]--; else await new Promise(k => queues[who].push(k)); try { return await fn(); } finally { const n = queues[who].shift(); if (n) n(); else room[who]++; } }
const clock = s => { const d = new Date(s * 1000), t = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); return d.toDateString() === new Date().toDateString() ? t : `${d.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })}, ${t}`; };
const limitError = (who, resetsAt, why = '') => new PlanError(`Your ${who === 'claude' ? 'Claude' : 'ChatGPT'} plan limit is used up for now.${why ? ' ' + why : ''}${resetsAt ? ` It resets at ${clock(resetsAt)}.` : ''}`, 429, { who, resetsAt: resetsAt || null });

/* ---------- sign-in and limits ---------- */
let lastClaude = null; // what Claude Code last reported about its limits
async function claudeStatus() {
  if (!find('claude')) return { found: false };
  let out = ''; await run('claude', ['auth', 'status', '--json'], { input: '', minutes: .5, onLine: l => { out += l + '\n'; } }); let j; try { j = JSON.parse(out); } catch { throw new PlanError("Claude Code didn't say whether it is signed in. Open it once in PowerShell, then try again."); }
  return { found: true, signedIn: !!j.loggedIn, plan: j.loggedIn && j.subscriptionType || null, byPlan: !!j.loggedIn && j.authMethod === 'claude.ai', limit: lastClaude };
}
// What is left of the Claude plan. Claude Code answers this itself without sending a message, so asking uses none of the plan.
async function claudeUsage() {
  let got, refused = false; const dir = scratch();
  try { await run('claude', ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--tools', '', '--strict-mcp-config', '--safe-mode', '--no-session-persistence'], { cwd: dir, minutes: .5, input: JSON.stringify({ type: 'control_request', request_id: 'usage', request: { subtype: 'get_usage', skip_behaviors: true } }) + '\n', onLine: l => { let e; try { e = JSON.parse(l); } catch { return; } if (e.type !== 'control_response') return; if (e.response?.subtype === 'success') got = e.response.response; else refused = true; } }); } catch { } finally { tidy(dir); }
  const l = got?.rate_limits, w = (x, mins, name) => x && Number.isFinite(x.utilization) ? { used: Math.round(x.utilization), resetsAt: x.resets_at ? Math.round(Date.parse(x.resets_at) / 1000) || null : null, mins, name } : null;
  if (!l) return { windows: null, why: refused || !got ? 'old' : 'none' };
  return { windows: [w(l.five_hour, 300), w(l.seven_day, 10080), w(l.seven_day_opus, 10080, 'Opus'), w(l.seven_day_sonnet, 10080, 'Sonnet'), ...(l.model_scoped || []).map(m => w(m, 10080, m.display_name))].filter((x, i, a) => x && a.findIndex(y => y && y.mins === x.mins && y.name === x.name) === i), extra: l.extra_usage ? !!l.extra_usage.is_enabled : null };
}
// Asks Codex's own local service a few questions, then closes it.
async function codexAsk(asks) {
  const got = {}, send = (c, o) => c.stdin.write(JSON.stringify(o) + '\n'), [cmd, ...pre] = program('openai'); let over = false;
  await new Promise((ok, no) => {
    const c = spawn(cmd, [...pre, 'app-server'], { env: cleanEnv(), windowsHide: true, detached: !win, stdio: ['pipe', 'pipe', 'ignore'] }); live.add(c); let buf = ''; const t = setTimeout(() => done(), 25000);
    const done = e => { clearTimeout(t); if (over) return; over = true; live.delete(c); kill(c); e ? no(new PlanError(`The app couldn't start Codex: ${e.message}`)) : ok(); };
    c.on('error', done); c.on('close', () => done()); c.stdin.on('error', () => {}); c.stdout.setEncoding('utf8');
    c.stdout.on('data', d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { let m; try { m = JSON.parse(buf.slice(0, i)); } catch {} buf = buf.slice(i + 1); if (!m) continue; if (m.id === 1) { send(c, { method: 'initialized' }); asks.forEach(([method, params], k) => send(c, { id: k + 2, method, ...(params ? { params } : {}) })); } else if (m.id > 1) { got[asks[m.id - 2][0]] = m.result || {}; if (Object.keys(got).length === asks.length) done(); } } });
    send(c, { id: 1, method: 'initialize', params: { clientInfo: { name: 'graphic-novel-studio', title: null, version: '2' }, capabilities: null } });
  });
  return got;
}
async function codexStatus() {
  if (!find('openai')) return { found: false };
  const got = await codexAsk([['account/read', { refreshToken: false }], ['account/rateLimits/read']]), limits = got['account/rateLimits/read'];
  const a = got['account/read']?.account, r = limits?.rateLimits, w = x => x && { used: Math.round(x.usedPercent), resetsAt: x.resetsAt, mins: x.windowDurationMins };
  return { found: true, signedIn: !!a, byPlan: a?.type === 'chatgpt', plan: a?.planType || null, allowed: limits?.ordinaryUsageAllowed ?? null, windows: r ? [w(r.primary), w(r.secondary)].filter(Boolean) : null, credits: r?.credits?.balance ?? null };
}
// The ChatGPT models this account can choose, and how hard each one can think.
const EFFORTS = ['low', 'medium', 'high', 'xhigh']; let models = null;
async function codexModels() {
  if (models) return models; const d = (await codexAsk([['model/list', {}]]))['model/list']?.data || [];
  const list = d.filter(m => !m.hidden).map(m => ({ id: m.model, name: String(m.displayName || m.model).replace(/-/g, ' ').replace(/^GPT /, 'GPT-'), about: m.description || '', efforts: EFFORTS.filter(e => (m.supportedReasoningEfforts || []).some(x => x.reasoningEffort === e)) })); if (list.length) models = list; return list;
}
async function codexReady() {
  const s = await codexStatus();
  if (!s.found || !s.signedIn) throw new PlanError(`Codex isn't signed in. ${HOW.openai}`, 401);
  if (!s.byPlan) throw new PlanError('Codex is signed in with an API key, which is billed separately, so the app stopped. In PowerShell, run codex logout, then codex, and choose Sign in with ChatGPT.', 401);
  if (!s.windows?.length) throw new PlanError("The app couldn't read your remaining ChatGPT limit, so it stopped rather than risk using credits. Try again in a minute.");
  const full = s.windows.filter(x => x.used >= STOP_AT), at = Math.max(0, ...(full.length ? full : s.allowed === false ? s.windows : []).map(x => x.resetsAt || 0));
  if (full.length || s.allowed === false) throw limitError('openai', at, 'The app stops here so it does not spend your credits.');
}
let claudeOk = 0;
async function claudeReady() {
  if (Date.now() - claudeOk < 600000) return; const s = await claudeStatus();
  if (!s.found || !s.signedIn) throw new PlanError(`Claude Code isn't signed in. ${HOW.claude}`, 401);
  if (!s.byPlan) throw new PlanError('Claude Code is signed in with an API or Console account, which is billed separately, so the app stopped. In PowerShell, run claude auth logout, then claude, and choose your Claude subscription.', 401);
  claudeOk = Date.now();
}

/* ---------- jobs ---------- */
const scratch = () => fs.mkdtempSync(path.join(os.tmpdir(), 'graphic-novel-studio-')), tidy = d => { try { fs.rmSync(d, { recursive: true, force: true, maxRetries: 3 }); } catch {} };
// One message holding the whole conversation, because each job is a new chat.
function flatten(messages, who) {
  const ms = messages.filter(m => m.text), images = ms.flatMap(m => m.who === 'user' ? m.images || [] : []); if (ms.length === 1) return { text: ms[0].text, images };
  const n = m => m.who === 'user' ? 'AUTHOR' : m.who === who ? 'YOU' : m.who === 'claude' ? 'CLAUDE' : 'CHATGPT';
  return { images, text: `The conversation so far:\n\n${ms.map(m => `=== ${n(m)}\n${m.text}`).join('\n\n')}\n\n=== END\nWrite your next reply to the author's last message. Return only the reply.` };
}
const picture = u => { const m = /^data:(image\/(jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(u); if (!m) throw new PlanError("One of the attached pictures couldn't be read.", 400); return { type: m[1], ext: m[2] === 'jpeg' ? '.jpg' : '.' + m[2], data: m[3] }; };
const claudeText = (o) => turn('claude', async () => {
  // On Pro, Fable is paid for with credits instead of the plan.
  if (/fable|mythos/i.test(o.model)) throw new PlanError('That Claude model can use paid credits instead of your plan, so the app stopped. Choose Haiku, Sonnet or Opus.', 400);
  await claudeReady(); const { text, images } = flatten(o.messages, 'claude'), dir = scratch(); let out = '', result, shown = false;
  try {
    fs.writeFileSync(path.join(dir, 'instructions.txt'), o.system);
    const content = [...images.map(picture).map(p => ({ type: 'image', source: { type: 'base64', media_type: p.type, data: p.data } })), { type: 'text', text }];
    const r = await run('claude', ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--include-partial-messages', '--system-prompt-file', path.join(dir, 'instructions.txt'), '--tools', '', '--strict-mcp-config', '--safe-mode', '--no-session-persistence', '--model', o.model, ...(EFFORTS.includes(o.effort) ? ['--effort', o.effort] : [])], {
      cwd: dir, signal: o.signal, minutes: 20, input: JSON.stringify({ type: 'user', message: { role: 'user', content } }) + '\n', onLine: (l, quit) => {
        let e; try { e = JSON.parse(l); } catch { return; }
        if (e.type === 'system' && e.subtype === 'init' && e.apiKeySource && !/^(none|oauth)$/i.test(e.apiKeySource)) { claudeOk = 0; quit(new PlanError('Claude Code was about to use an API key, which is billed separately, so the app stopped it. Sign in with your Claude subscription instead.', 401)); }
        else if (e.type === 'rate_limit_event') { lastClaude = e.rate_limit_info || null; if (lastClaude?.isUsingOverage) quit(limitError('claude', lastClaude.resetsAt, 'The app stopped before using more paid extra usage.')); }
        else if (e.type === 'stream_event' && e.event?.type === 'content_block_delta' && e.event.delta?.type === 'text_delta') { shown = true; out += e.event.delta.text; o.onText(e.event.delta.text); }
        else if (e.type === 'stream_event' && e.event?.type === 'message_delta' && e.event.delta?.stop_reason === 'refusal') o.onNote('Claude declined to continue this reply.');
        else if (e.type === 'result') result = e;
      }
    });
    if (!result) throw new PlanError(`Claude Code stopped without an answer.${r.err.trim() ? ' ' + r.err.trim().slice(-300) : ''}`);
    if (result.is_error) {
      const m = String(result.result || result.errors?.join(' ') || ''), limited = result.api_error_status === 429 || lastClaude?.status === 'rejected' || /limit (reached|will reset)|hit your .*limit|\(429\)/i.test(m);
      if (limited) throw limitError('claude', lastClaude?.status === 'rejected' ? lastClaude.resetsAt : 0); claudeOk = 0; throw new PlanError(`Claude Code stopped: ${m.slice(0, 400) || 'unknown error'}`);
    }
    if (!shown && result.result) o.onText(result.result);
  } finally { tidy(dir); }
});
const CODEX = ['--json', '--ephemeral', '--skip-git-repo-check', '--no-subagents', '--web-search', 'disabled', '-c', 'approval_policy="never"'];
async function codex(args, input, o) {
  let thread = '', last = '', bad = '';
  const r = await run('openai', ['exec', ...args, '-'], { ...o, input, onLine: l => { let e; try { e = JSON.parse(l); } catch { return; } if (e.type === 'thread.started') thread = e.thread_id; else if (e.type === 'item.completed' && e.item?.type === 'agent_message') last = e.item.text; else if (e.type === 'turn.failed') bad = e.error?.message || 'unknown error'; else if (e.type === 'error') bad ||= e.message || ''; else if (e.type === 'turn.completed') bad = ''; } });
  if (bad || r.code) { const m = bad || r.err.trim().slice(-300); if (/usage limit|limit reached|out of credits|\b429\b/i.test(m)) { const s = await codexStatus().catch(() => null); throw limitError('openai', Math.max(0, ...(s?.windows || []).filter(w => w.used >= STOP_AT).map(w => w.resetsAt || 0))); } throw new PlanError(`Codex stopped: ${m.slice(0, 400) || 'unknown error'}`); }
  return { thread, last };
}
const codexText = o => turn('openai', async () => {
  await codexReady(); const { text, images } = flatten(o.messages, 'openai'), dir = scratch();
  try {
    const files = images.map(picture).map((p, i) => { const f = path.join(dir, `image-${i + 1}${p.ext}`); fs.writeFileSync(f, Buffer.from(p.data, 'base64')); return f; });
    const { last } = await codex([...files.flatMap(f => ['-i', f]), ...CODEX, '-s', 'read-only', '-C', dir, '-m', o.model, ...(EFFORTS.includes(o.effort) ? ['--effort', o.effort] : [])], `This is a writing task, not a coding task. Do not run commands, open files or make images. Answer in one message with only what is asked for.\n\n<instructions>\n${o.system}\n</instructions>\n\n${text}`, { cwd: dir, signal: o.signal, minutes: 20 });
    if (last) o.onText(last);
  } finally { tidy(dir); }
});
const SHAPE = s => { const [w, h] = String(s).split('x').map(Number); return w === h ? 'square, 1:1' : w * 16 === h * 9 ? 'vertical, 9:16' : w * 9 === h * 16 ? 'wide, 16:9' : w > h ? 'wide, 3:2' : 'vertical, 2:3'; };
const isImage = b => b.length > 1000 && (b.readUInt32BE(0) === 0x89504e47 || b.readUInt16BE(0) === 0xffd8 || b.toString('latin1', 8, 12) === 'WEBP');
// files: full paths of the reference pictures, in order. Returns the finished picture's bytes.
const codexImage = o => turn('openai', async () => {
  await codexReady(); const dir = scratch();
  try {
    const names = o.files.map((f, i) => { const n = `image-${i + 1}${path.extname(f).toLowerCase()}`; fs.copyFileSync(f, path.join(dir, n)); return n; });
    const ask = `$imagegen Make exactly one picture with the built-in image tool. Do not use an API key, a script that calls an API, or a drawing made with code.\n\nShape: ${SHAPE(o.size)}, as large as the tool allows.${names.length ? `\nThe attached pictures are Image 1 to Image ${names.length}, in order. They are also in this folder as ${names.join(', ')}. Use them as the request says.\nIf the request is an edit of Image 1: keep the exact pixel size of Image 1, then place only the changed area back over the original, so every part that was not meant to change stays pixel for pixel the same.` : ''}\nSave the finished picture in this folder as result.png. Do not change the attached files. Do not ask questions.\n\nREQUEST\n${o.prompt}`;
    const { thread, last } = await codex([...names.flatMap(n => ['-i', path.join(dir, n)]), ...CODEX, '-s', 'workspace-write', '-C', dir, '-m', o.model, ...(EFFORTS.includes(o.effort) ? ['--effort', o.effort] : [])], ask, { cwd: dir, minutes: 20 });
    const tries = [path.join(dir, 'result.png')], made = path.join(process.env.CODEX_HOME || path.join(os.homedir(), '.codex'), 'generated_images', thread || '-');
    // If Codex couldn't copy the picture into the folder, take it from where Codex keeps this chat's pictures.
    if (thread && fs.existsSync(made)) tries.push(...fs.readdirSync(made).filter(f => /\.(png|jpe?g|webp)$/i.test(f)).map(f => path.join(made, f)).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs));
    for (const f of tries) if (fs.existsSync(f)) { const b = fs.readFileSync(f); if (isImage(b)) return b; }
    throw new PlanError(`ChatGPT finished without making a picture.${last ? ' It said: ' + last.slice(0, 300) : ' Try again.'}`);
  } finally { tidy(dir); }
});
module.exports = { EFFORTS, codexModels, find, claudeStatus, claudeUsage, codexStatus, claudeText, codexText, codexImage, stopAll, PlanError };
