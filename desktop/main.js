// The Windows app: one window, the local server beside it, and updates from GitHub.
const { app, BrowserWindow, Menu, dialog, ipcMain, powerSaveBlocker, shell, utilityProcess } = require('electron');
const fs = require('fs'), path = require('path'), http = require('http');
const FIRST_PORT = Number(process.env.PORT) || 4747, SIX_HOURS = 6 * 60 * 60 * 1000;
let win, server, port = FIRST_PORT, quitting = false, installing = false, noAnswer = null, update = { state: 'idle' };
const waiting = new Map(); let ticket = 0;

if (!app.requestSingleInstanceLock()) app.quit(); else {
  app.setAppUserModelId('com.jmmcglothin.inkwellstudio');
  app.on('second-instance', () => { if (!win) return; if (win.isMinimized()) win.restore(); win.show(); win.focus(); });
  app.whenReady().then(start);
  app.on('window-all-closed', () => app.quit());
}

/* ---------- the server ---------- */
function launch() {
  return new Promise(done => {
    const child = utilityProcess.fork(path.join(__dirname, '..', 'server.js'), [], { serviceName: 'Inkwell Studio server', stdio: 'pipe', env: { ...process.env, PORT: String(port), STUDIO_NO_OPEN: '1' } }); let up = false, log = '';
    for (const s of [child.stdout, child.stderr]) s.on('data', d => { log = (log + d).slice(-4000); if (!app.isPackaged) process.stdout.write(d); });
    child.on('message', m => { if (typeof m.awake === 'boolean') return stayAwake(m.awake); if (m.ready) { up = true; server = child; done({ ok: true }); } else if (m.busy) done({ busy: true }); else if (waiting.has(m.id)) { waiting.get(m.id)(m.result); waiting.delete(m.id); } });
    child.on('exit', () => { if (!up) return done({ log }); server = null; for (const f of waiting.values()) f(null); waiting.clear(); if (installing) return; quitting = true; app.quit(); });
  });
}
// Asks the server to do something and waits for its answer. No answer in 20 seconds counts as a failure.
// The computer doesn't go to sleep while work is running. The screen still can.
let block = null; function stayAwake(on) { if (on && block === null) block = powerSaveBlocker.start('prevent-app-suspension'); if (!on && block !== null) { powerSaveBlocker.stop(block); block = null; } }
const ask = cmd => new Promise(done => { if (!server) return done(null); const id = ++ticket, t = setTimeout(() => { waiting.delete(id); done(null); }, 20000); waiting.set(id, r => { clearTimeout(t); done(r); }); server.postMessage({ id, cmd }); });
// Is the copy on this port another Inkwell Studio, such as the earlier version that ran in a browser?
const isOurs = () => new Promise(done => { const q = http.get({ host: '127.0.0.1', port, path: '/', timeout: 2000 }, r => { let t = ''; r.on('data', d => t += d); r.on('end', () => done(/Inkwell Studio|Graphic Novel Studio/.test(t))); }); q.on('error', () => done(false)); q.on('timeout', () => { q.destroy(); done(false); }); });

async function start() {
  Menu.setApplicationMenu(null);
  for (;;) {
    const r = await launch(); if (r.ok) break;
    if (r.busy && !await isOurs() && port < FIRST_PORT + 20) { port++; continue; }
    const { response } = await dialog.showMessageBox({ type: 'warning', title: 'Inkwell Studio', message: r.busy ? 'Another copy of the studio is already running' : 'Inkwell Studio couldn’t start', detail: r.busy ? 'Close the earlier version first (press Save and exit in it), then try again. Two copies at once could overwrite each other’s work.' : (r.log || 'No reason was given.'), buttons: ['Try again', 'Quit'], defaultId: 0, cancelId: 1 });
    if (response) { quitting = true; return app.quit(); }
  }
  openWindow(); updates();
}

/* ---------- the window ---------- */
// The window frame follows the look chosen in Settings, and starts in the same color next time.
const tintFile = () => path.join(app.getPath('userData'), 'look.json'); let tint = { color: '#11151d', symbolColor: '#e9edf5' };
ipcMain.on('bar', (e, color, symbolColor) => { if (![color, symbolColor].every(x => /^#[0-9a-f]{6}$/i.test(x || ''))) return; tint = { color, symbolColor }; try { win?.setTitleBarOverlay({ ...tint, height: 43 }); win?.setBackgroundColor(color); fs.writeFileSync(tintFile(), JSON.stringify(tint)); } catch {} });
function openWindow() {
  try { const t = JSON.parse(fs.readFileSync(tintFile(), 'utf8')); if ([t.color, t.symbolColor].every(x => /^#[0-9a-f]{6}$/i.test(x || ''))) tint = { color: t.color, symbolColor: t.symbolColor }; } catch {}
  win = new BrowserWindow({ width: 1440, height: 920, minWidth: 900, minHeight: 620, show: false, backgroundColor: tint.color, title: 'Inkwell Studio', icon: path.join(__dirname, '..', 'public', 'icon.png'), titleBarStyle: 'hidden', titleBarOverlay: { ...tint, height: 43 }, webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false, additionalArguments: [`--inkwell-version=${app.getVersion()}`] } });
  const home = `http://localhost:${port}`, w = win.webContents;
  win.once('ready-to-show', () => { win.maximize(); win.show(); });
  // Links to other sites open in the normal browser. This window only ever shows the app.
  const outside = url => { if (/^https:\/\//.test(url)) shell.openExternal(url); };
  w.setWindowOpenHandler(({ url }) => { outside(url); return { action: 'deny' }; });
  w.on('will-navigate', (e, url) => { if (new URL(url).origin !== home) { e.preventDefault(); outside(url); } });
  w.on('before-input-event', (e, k) => { if (k.type === 'keyDown' && (k.key === 'F5' || (k.control && k.key.toLowerCase() === 'r'))) e.preventDefault(); });
  w.on('render-process-gone', () => { if (!quitting) win.loadURL(home); }); // edits are kept as you type, so reopening loses nothing
  // The close button saves everything first, through the same steps as Save and exit.
  win.on('close', e => {
    if (quitting || !server) return; e.preventDefault(); if (noAnswer) return;
    noAnswer = setTimeout(forceQuit, 6000); w.send('closing'); // a frozen page can't hold the app open; its edits are already with the server
  });
  win.on('session-end', () => { if (server) server.postMessage({ id: 0, cmd: 'save' }); }); // Windows is shutting down
  win.loadURL(home);
}
ipcMain.on('closing-seen', () => { clearTimeout(noAnswer); noAnswer = null; });
async function forceQuit() { await ask('save'); quitting = true; app.quit(); }
app.on('before-quit', e => { if (quitting || installing || !server || !win) return; e.preventDefault(); win.close(); });
app.on('will-quit', () => { if (server) server.kill(); });

/* ---------- updates ---------- */
let updater; const tell = u => { update = u; if (win && !win.isDestroyed()) win.webContents.send('update', update); };
const plain = e => /ENOTFOUND|ETIMEDOUT|ECONN|EAI_AGAIN|net::/.test(String(e?.message)) ? 'Check your internet connection and try again.' : /404|No published versions|latest\.yml/.test(String(e?.message)) ? 'No release has been published yet.' : String(e?.message || e).split('\n')[0].slice(0, 200);
function updates() {
  if (!app.isPackaged) return tell({ state: 'off' });
  updater = require('electron-updater').autoUpdater; updater.autoDownload = true; updater.autoInstallOnAppQuit = true;
  if (/^http:\/\/127\.0\.0\.1:\d+$/.test(process.env.INKWELL_FEED || '')) updater.setFeedURL({ provider: 'generic', url: process.env.INKWELL_FEED });
  updater.on('checking-for-update', () => tell({ state: 'checking' }));
  updater.on('update-not-available', () => tell({ state: 'none' }));
  updater.on('update-available', i => tell({ state: 'loading', version: i.version }));
  updater.on('download-progress', p => tell({ ...update, state: 'loading', percent: p.percent }));
  updater.on('update-downloaded', i => tell({ state: 'ready', version: i.version }));
  updater.on('error', e => { if (update.state !== 'ready') tell({ state: 'error', message: plain(e) }); });
  check(); setInterval(check, SIX_HOURS);
}
const check = () => { if (updater && !['ready', 'loading', 'checking'].includes(update.state)) updater.checkForUpdates().catch(() => {}); };
ipcMain.handle('check', check);
ipcMain.handle('update-state', () => update);
// Saves first. If something couldn't be saved, the page is told and nothing restarts unless the person says so.
ipcMain.handle('restart', async (e, anyway) => {
  if (update.state !== 'ready') return { ok: false, problems: ['No update is ready to install.'] };
  const r = await ask('save'); if (!anyway && (!r || r.problems.length)) return { ok: false, problems: r ? r.problems : ['The app didn’t answer when asked to save.'] };
  installing = true; await ask('stop'); updater.quitAndInstall(true, true); return { ok: true };
});
