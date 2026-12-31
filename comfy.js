// Drawing with ComfyUI on this computer: free, and it uses none of the ChatGPT plan. The app only ever talks to this computer.
const fs = require('fs'), path = require('path');
class ComfyError extends Error { constructor(m, status = 502) { super(m); this.status = status; } }
const HOME = 'http://127.0.0.1:8188', MAX = 6, wait = ms => new Promise(r => setTimeout(r, ms));
// Nothing the author has drawn may leave this computer, so any other address is refused.
function address(u) {
  let x; try { x = new URL(String(u || HOME).trim()); } catch { throw new ComfyError('That is not a web address. ComfyUI is usually at http://127.0.0.1:8188.', 400); }
  if (x.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(x.hostname) || x.username || x.password) throw new ComfyError('Inkwell Studio only draws with ComfyUI on this same computer, such as http://127.0.0.1:8188.', 400);
  return x.origin;
}
async function ask(base, p, o = {}) {
  let r; try { r = await fetch(base + p, { ...o, signal: o.signal || AbortSignal.timeout(20000) }); }
  catch (e) { if (o.signal?.aborted) throw new ComfyError('Drawing was stopped.', 499); throw new ComfyError('ComfyUI isn’t answering. Open Comfy Desktop and start ComfyUI, then try again. You can also choose ChatGPT under Settings, Who draws.', 503); }
  if (r.ok) return r;
  let m = ''; try { const j = await r.json(); m = [j.error?.message || j.error, ...Object.values(j.node_errors || {}).flatMap(n => (n.errors || []).map(e => `${n.class_type}: ${e.message} ${e.details || ''}`))].filter(x => typeof x === 'string').join(' '); } catch {}
  throw new ComfyError(`ComfyUI refused the drawing.${m ? ' ' + m.slice(0, 400) : ''}`);
}
const json = async (...a) => (await ask(...a)).json();
/* ---------- what is installed ---------- */
const pick = (list, ...tests) => { for (const t of tests) { const x = list.find(n => t.test(n)); if (x) return x; } return ''; };
async function status(url) {
  const base = address(url), list = async k => { try { const x = await json(base, '/models/' + k); return Array.isArray(x) ? x.filter(n => typeof n === 'string') : []; } catch (e) { if (e.status === 503) throw e; return []; } };
  const s = await json(base, '/system_stats'), [units, texts, vaes, loras] = await Promise.all(['diffusion_models', 'text_encoders', 'vae', 'loras'].map(list));
  // The quick version is wanted: the "base" model is for training.
  const quick = units.filter(n => /flux.?3/i.test(n) && /klein/i.test(n) && !/base/i.test(n)), model = pick(quick, /int8/i, /nvfp4/i, /fp8/i, /./), text = pick(texts, /qwen3vl.*4b.*int8/i, /qwen3vl.*4b/i), vae = pick(vaes, /flux.?2.*vae/i, /flux.?3.*vae/i);
  const missing = [!model && 'the FLUX 3 Klein drawing model', !text && 'its text encoder (qwen3vl 4b)', !vae && 'its VAE (flux2-vae)'].filter(Boolean), d = s.devices?.[0] || {};
  return { base, version: s.system?.comfyui_version || '', card: String(d.name || '').replace(/^cuda:\d+\s*/, '').replace(/\s*:.*$/, ''), memory: d.vram_total ? Math.round(d.vram_total / 2 ** 30) : 0, model, text, vae, missing, ready: !missing.length, loras: loras.filter(n => !/wan|ltx|lightx2v|video/i.test(n)) };
}
/* ---------- one drawing ---------- */
function graph(s, o) {
  const g = {
    model: { class_type: 'UNETLoader', inputs: { unet_name: s.model, weight_dtype: 'default' } }, clip: { class_type: 'CLIPLoader', inputs: { clip_name: s.text, type: 'flux3', device: 'default' } }, vae: { class_type: 'VAELoader', inputs: { vae_name: s.vae } },
    say: { class_type: 'CLIPTextEncode', inputs: { text: o.prompt, clip: ['clip', 0] } }, none: { class_type: 'ConditioningZeroOut', inputs: { conditioning: ['say', 0] } }, size: { class_type: 'EmptyFlux2LatentImage', inputs: { width: o.w, height: o.h, batch_size: 1 } },
    draw: { class_type: 'KSampler', inputs: { seed: o.seed, steps: 16, cfg: 1, sampler_name: 'euler', scheduler: 'simple', denoise: 1, model: ['model', 0], positive: ['say', 0], negative: ['none', 0], latent_image: ['size', 0] } },
    open: { class_type: 'VAEDecode', inputs: { samples: ['draw', 0], vae: ['vae', 0] } }, out: { class_type: 'PreviewImage', inputs: { images: ['open', 0] } },
    // A smaller copy for Claude, so choosing between takes is light on the plan.
    less: { class_type: 'ImageScale', inputs: { image: ['open', 0], upscale_method: 'lanczos', width: Math.round(o.w * 960 / Math.max(o.w, o.h)), height: Math.round(o.h * 960 / Math.max(o.w, o.h)), crop: 'disabled' } }, small: { class_type: 'PreviewImage', inputs: { images: ['less', 0] } }
  };
  let last = 'model'; for (const [i, l] of (o.loras || []).entries()) { g['lora' + i] = { class_type: 'LoraLoaderModelOnly', inputs: { model: [last, 0], lora_name: l.file, strength_model: l.strength } }; last = 'lora' + i; } g.draw.inputs.model = [last, 0];
  if (o.images.length) {
    // An edit sees its picture at full detail. References for a new drawing are a little smaller, which is quicker.
    g.refs = { class_type: 'ReferenceMultiLatent', inputs: { resolution: 'resize', 'resolution.megapixels': o.edit || o.images.length < 3 ? 1.5 : 1, positive: ['say', 0], negative: ['none', 0], vae: ['vae', 0] } };
    o.images.forEach((n, i) => { g['image' + i] = { class_type: 'LoadImage', inputs: { image: n } }; g.refs.inputs['images.image' + i] = ['image' + i, 0]; });
    g.draw.inputs.positive = ['refs', 0]; g.draw.inputs.negative = ['refs', 1];
  }
  return g;
}
const sizeOf = (s, draft) => { const [w, h] = String(s).split('x').map(Number), r = x => Math.max(256, Math.round((x || 1024) / 16) * 16), k = Math.min(1, Math.sqrt((draft ? 1.1e6 : 2.4e6) / ((w || 1024) * (h || 1024)))); return { w: r(w * k), h: r(h * k) }; };
async function upload(base, file, i) {
  const f = new FormData(), kind = { '.png': 'image/png', '.webp': 'image/webp' }[path.extname(file).toLowerCase()] || 'image/jpeg';
  f.append('image', new Blob([fs.readFileSync(file)], { type: kind }), `inkwell-reference-${i + 1}${path.extname(file).toLowerCase()}`); f.append('type', 'temp'); f.append('subfolder', `inkwell-${process.pid}-${Date.now().toString(36)}`);
  const r = await json(base, '/upload/image', { method: 'POST', body: f, signal: AbortSignal.timeout(60000) }); return `${r.subfolder ? r.subfolder + '/' : ''}${r.name} [${r.type || 'temp'}]`;
}
const view = async (base, i) => Buffer.from(await (await ask(base, '/view?' + new URLSearchParams({ filename: i.filename, subfolder: i.subfolder || '', type: i.type || 'temp' }), { signal: AbortSignal.timeout(60000) })).arrayBuffer());
// Queues one job and waits until ComfyUI has finished it.
async function finish(s, g, pause = 700) {
  const { prompt_id: id } = await json(s.base, '/prompt', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ prompt: g, client_id: 'inkwell-studio' }) }); if (!id) throw new ComfyError('ComfyUI didn’t accept the drawing.');
  for (const end = Date.now() + 15 * 60000; Date.now() < end; await wait(pause)) {
    const x = (await json(s.base, '/history/' + encodeURIComponent(id)))[id]; if (!x) continue;
    if (x.status?.status_str === 'error') { const m = (x.status.messages || []).find(y => y[0] === 'execution_error')?.[1]?.exception_message || ''; throw new ComfyError(`ComfyUI stopped: ${/memory/i.test(m) ? 'the graphics card ran out of memory. Close games or other AI apps and try again.' : String(m || 'it was interrupted.').slice(0, 300)}`); }
    if (x.status?.completed || Object.keys(x.outputs || {}).length) return x;
  }
  await ask(s.base, '/queue', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ delete: [id] }) }).catch(() => {}); throw new ComfyError('ComfyUI took more than 15 minutes, so the app stopped waiting.', 504);
}
async function take(s, o) { const x = await finish(s, graph(s, o), o.pause), big = x.outputs?.out?.images?.[0], small = x.outputs?.small?.images?.[0]; if (!big || !small) throw new ComfyError('ComfyUI finished without a picture. Try again.'); return { data: await view(s.base, big), small: await view(s.base, small) }; }
// One job at a time, so two panels never fight over the graphics card.
let line = Promise.resolve(); const turn = fn => { const r = line.then(fn, fn); line = r.catch(() => {}); return r; };
/* ---------- the words ---------- */
// The app's prompts are written for ChatGPT. This model wants one plain description, and few references.
const BRIEF = `You prepare drawing jobs for FLUX 3 Klein, an image model that runs on the author's computer. You are given a job written for another artist, and its attached images. Return only JSON: {"use":[1,2],"prompt":"..."}.

"use" lists the attached images the model should see, most important first, at most ${MAX}. For an edit, the picture being changed is always first. An approved sketch that sets the structure is always included. The main portrait of every character in view is always included. After those, include only what changes how this picture looks.

"prompt" is one description in plain, positive English, in flowing sentences, without headings, lists or Markdown. Call the images <ref_image_1>, <ref_image_2> and so on, by the number they have in the job, and say what each is for.
For an EDIT: begin with "Edit <ref_image_1>." Say exactly what changes, where it is in the picture and how it looks afterwards. Then say that everything else stays exactly the same: faces, hair, clothing, lettering, background, light, ink style and framing. Keep it under 130 words.
For a LAYER that asks for a flat color: say what stays, in exactly the same place, size and style. Then say that everything else becomes one completely flat, even, solid color, and give its exact hex code. Keep the job's own list of what stays and what goes.
For a NEW picture: say who is in it and which image shows them, the camera, where each person is in the frame, the pose, the expression, the clothes with exact lettering, the objects, the place, the light, and the art style with the image to match. Give every visible hand one place and one job, by its side of the image, and say how many hands are visible in all. Match build and proportions to the portrait, but always state the expression, because the model otherwise copies the one in the portrait. Say that a portrait is for the person and the drawing style, that a room picture is for the place, and that a pose photo is for the body and hands only. Begin with "An entirely new graphic novel panel." and give a camera of its own, so no reference's composition is copied. Prefer portraits, empty room pictures and pose photos over finished panels, which pull the new picture toward their layout. Describe the drawing style in one sentence taken from the job, and end by saying the picture fills the whole frame with no border. If an approved sketch sets the structure, say the drawing keeps its camera, poses, hands and positions exactly, in full color and finished ink. Keep it under 450 words.
The job holds the author's own rules, lessons, approved plan and approved sketch, and they decide. Go through every one of them. Whatever can be seen in this picture, such as anatomy, hand size, build, age, wardrobe, equipment, which side things are worn on, medical technique, the layout of the place and the light, must be in your description, said as what to draw. Never settle such a detail yourself when the job settles it. Never invent story facts, people, objects or lettering. Leave out only rules about process, file sizes, chats and collages.`;
function readJson(t) { const a = t.indexOf('{'), b = t.lastIndexOf('}'); if (a < 0 || b <= a) throw new Error('no JSON'); return JSON.parse(t.slice(a, b + 1)); }
// Numbers in the job count every attached image. The model only sees the chosen ones, counted from zero.
function place(v, count, edit, least = 20) {
  let use = [...new Set((Array.isArray(v.use) ? v.use : []).map(Number).filter(n => Number.isInteger(n) && n >= 1 && n <= count))]; const text = String(v.prompt || '').trim(); if (text.length < least) throw new Error('no prompt');
  for (const m of text.matchAll(/<ref_image_(\d+)>/g)) { const n = +m[1]; if (n >= 1 && n <= count && !use.includes(n)) use.push(n); }
  if (edit && count) use = [1, ...use.filter(n => n !== 1)]; use = use.slice(0, MAX);
  return { use, prompt: text.replace(/<ref_image_(\d+)>/g, (_, n) => use.includes(+n) ? `<ref_image_${use.indexOf(+n)}>` : 'the references') };
}
// If Claude can't help, the job's own words still work, only less well.
const plain = (prompt, count, edit) => place({ use: Array.from({ length: Math.min(MAX, count) }, (_, i) => i + 1), prompt: (edit && !/^edit/i.test(prompt) ? 'Edit <ref_image_1>. ' : '') + prompt.replace(/\bImage (\d+)\b/g, '<ref_image_$1>') }, count, edit, 1);
const CHOOSE = n => `You are given ${n} takes of the same graphic novel picture, Image 1 to Image ${n}, and what was asked for. Choose the best one. Rule out takes that break one of the author's rules in the job, and takes with a wrong number of arms, hands or fingers, a hand that belongs to nobody, bodies that merge or bend wrongly, wrong lettering, or a missing or added person. For an edit, rule out takes that did not make the change. Among the rest, prefer correct story action and contact, then likeness, then beauty. Return only JSON: {"best":1,"why":"one short sentence","wrong":["any real mistake that is still in the best take"]}.`;
// Small copies of the references, made by ComfyUI, so Claude can see them without sending huge files.
async function thumbs(s, images) {
  const g = {}; images.forEach((n, i) => { g['in' + i] = { class_type: 'LoadImage', inputs: { image: n } }; g['less' + i] = { class_type: 'ImageScale', inputs: { image: ['in' + i, 0], upscale_method: 'area', width: 0, height: 768, crop: 'disabled' } }; g['small' + i] = { class_type: 'PreviewImage', inputs: { images: ['less' + i, 0] } }; });
  const x = await finish(s, g, 200), out = []; for (let i = 0; i < images.length; i++) { const p = x.outputs?.['small' + i]?.images?.[0]; if (!p) throw new ComfyError('ComfyUI couldn’t open one of the reference pictures.'); out.push(await view(s.base, p)); } return out;
}
const png = b => `data:image/png;base64,${b.toString('base64')}`;
/* One whole job: Claude writes the description, ComfyUI draws the takes, Claude picks. `think(system, text, images)` asks Claude and returns its words. */
const make = (url, o) => turn(async () => {
  const s = await status(url); if (!s.ready) throw new ComfyError(`ComfyUI is running, but it’s missing ${s.missing.join(' and ')}. In Comfy, open Templates, choose “FLUX 3 Klein: Image Edit”, and let it download what it asks for.`, 409);
  const names = []; for (const [i, f] of o.files.entries()) names.push(await upload(s.base, f, i));
  const seen = names.length ? await thumbs(s, names) : [], limited = e => e.status === 429 || e.status === 401; let job;
  try { job = place(readJson(await o.think(BRIEF, `THIS JOB IS ${o.kind === 'edit' ? 'AN EDIT' : o.kind === 'layer' ? 'A LAYER, made by editing Image 1' : 'A NEW PICTURE'}. ${names.length ? `Image 1 to Image ${names.length} are attached in order.` : 'There are no attached images.'}\n\nTHE JOB\n${o.prompt}`, seen.map(png))), names.length, o.kind !== 'new'); }
  catch (e) { if (limited(e)) throw e; job = plain(o.prompt, names.length, o.kind !== 'new'); }
  const loras = o.kind === 'new' ? (o.loras || []).filter(l => s.loras.includes(l.file)) : [], { w, h } = sizeOf(o.size, o.draft), images = job.use.map(n => names[n - 1]), takes = [], prompt = [...loras.map(l => l.trigger).filter(Boolean), job.prompt].join('. ');
  for (let i = 0; i < Math.max(1, o.takes || 1); i++) takes.push(await take(s, { prompt, images, w, h, loras, edit: o.kind !== 'new', seed: Math.floor(Math.random() * 2 ** 48), pause: o.pause }));
  let best = 0, why = ''; if (takes.length > 1) try { const first = o.kind !== 'new' && seen[0], v = readJson(await o.think(CHOOSE(takes.length), `${first ? `Image ${takes.length + 1} is the picture before the edit.\n\n` : ''}THE WHOLE JOB, WITH THE AUTHOR'S RULES\n${o.prompt}\n\nWHAT THE ARTIST WAS TOLD\n${job.prompt}`, [...takes.map(t => t.small), ...(first ? [first] : [])].map(png))), n = Number(v.best); if (Number.isInteger(n) && n >= 1 && n <= takes.length) { best = n - 1; why = String(v.why || '').slice(0, 300); } } catch (e) { why = 'Claude couldn’t compare the takes, so the first one was used.'; }
  return { data: takes[best].data, others: takes.filter((_, i) => i !== best).map(t => t.data), takes: takes.length, best: best + 1, why, prompt, use: job.use };
});
module.exports = { make, HOME, address, status, sizeOf, graph, place, plain, readJson, BRIEF, CHOOSE, ComfyError };
