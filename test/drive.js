// Drives the installed app the way a person would, through its debugging port.
const fs = require('fs'), wait = ms => new Promise(r => setTimeout(r, ms)), job = process.argv[2];
async function page() {
  for (let i = 0; i < 60; i++) { try { const t = (await (await fetch('http://127.0.0.1:9333/json')).json()).find(x => x.type === 'page' && x.url.startsWith('http://localhost')); if (t) return t; } catch {} await wait(1000); }
  throw new Error('The app window never opened.');
}
(async () => {
  const ws = new WebSocket((await page()).webSocketDebuggerUrl); await new Promise((y, n) => { ws.onopen = y; ws.onerror = n; }); let id = 0; const open = new Map();
  ws.onmessage = m => { const d = JSON.parse(m.data); if (open.has(d.id)) { open.get(d.id)(d); open.delete(d.id); } };
  const send = (method, params = {}) => new Promise(r => { const k = ++id; open.set(k, r); ws.send(JSON.stringify({ id: k, method, params })); });
  const run = async code => { const r = await send('Runtime.evaluate', { expression: code, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 600)); return r.result?.result?.value; };
  const until = async (code, what, tries = 60) => { for (let i = 0; i < tries; i++) { if (await run(code)) return; await wait(1000); } throw new Error('Waited too long for ' + what); };
  const press = t => run(`(() => { const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === ${JSON.stringify(t)}); if (!b) throw new Error('No button: ' + ${JSON.stringify(t)}); b.click(); return true; })()`);
  const photo = async n => { const s = await send('Page.captureScreenshot', { format: 'png' }); fs.mkdirSync('shots', { recursive: true }); fs.writeFileSync(`shots/${n}.png`, Buffer.from(s.result.data, 'base64')); };
  const type = async text => { await press('Open'); await wait(1500); await press('Notes'); await wait(800); await press('First note'); await wait(800); await run(`document.querySelector('.paper textarea').focus()`); await send('Input.insertText', { text }); await wait(1200); };
  await until(job === 'video' ? `!!document.querySelector('.bar')` : `!!document.querySelector('.proj')`, 'the projects page'); console.log('Running version', await run('inkwell.version'));
  if (job === 'update') {
    await photo('1-projects'); await type('TYPED BEFORE UPDATE '); await photo('2-note');
    await until(`[...document.querySelectorAll('button')].some(b => b.textContent === 'Restart to update')`, 'the update to download', 180); await photo('3-update-ready');
    await press('Restart to update'); await wait(800); await photo('4-update-question'); await press('Save and restart'); await wait(1500);
  } else if (job === 'video') {
    const r = await run('VideoStage({ pad: String, busy: new Map() }).selfTest()'); console.log(JSON.stringify(r)); if (r.errors || r.effects < 25 || Math.abs(r.cut - .125) > .06 || r.bytes < 20000) throw new Error('The video self-test failed.');
  } else if (job === 'type') { await type('TYPED BEFORE CLOSING '); }
  console.log('Done: ' + job); process.exit(0);
})().catch(e => { console.error(e.message); process.exit(1); });
