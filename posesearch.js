// Finds photos of poses in two free libraries. Only the search words leave this computer.
const COMMONS = process.env.STUDIO_COMMONS_URL || 'https://commons.wikimedia.org', OPENVERSE = process.env.STUDIO_OPENVERSE_URL || 'https://api.openverse.org';
const HOSTS = new Set(['upload.wikimedia.org', 'thumb.wikimedia.org', 'live.staticflickr.com', 'api.openverse.org']), test = [process.env.STUDIO_COMMONS_URL, process.env.STUDIO_OPENVERSE_URL].filter(Boolean).map(u => new URL(u).origin);
const UA = { 'user-agent': 'InkwellStudio/1 (https://github.com/jmmcglothin-byte/InkwellStudio)' }, MAX = 15e6, TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const allowed = u => { try { const x = new URL(u); return test.includes(x.origin) || x.protocol === 'https:' && !x.port && HOSTS.has(x.hostname); } catch { return false; } };
const plain = s => String(s ?? '').replace(/<[^>]*>/g, ' ').replace(/&(amp|quot|#0?39|lt|gt|nbsp);/g, (m, x) => ({ amp: '&', quot: '"', lt: '<', gt: '>', nbsp: ' ' }[x] || "'")).replace(/\s+/g, ' ').trim(), bare = u => String(u || '').split('?utm_')[0];
const get = async u => { const r = await fetch(u, { headers: { ...UA, accept: 'application/json' }, signal: AbortSignal.timeout(20000) }); if (!r.ok) { const e = new Error('HTTP ' + r.status); e.status = r.status; throw e; } return r.json(); };
async function commons(q) {
  const j = await get(`${COMMONS}/w/api.php?` + new URLSearchParams({ action: 'query', format: 'json', generator: 'search', gsrsearch: `${q} filetype:bitmap`, gsrnamespace: 6, gsrlimit: 20, prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata', iiextmetadatafilter: 'LicenseShortName|Artist', iiurlwidth: 640 }));
  return Object.values(j.query?.pages || {}).sort((a, b) => a.index - b.index).map(p => { const i = p.imageinfo?.[0]; if (!i || !TYPES.includes(i.mime) || Math.min(i.width, i.height) < 300) return null; const thumb = bare(i.thumburl || i.url); return { title: plain(p.title).replace(/^File:/, '').replace(/\.\w+$/, '').replace(/_/g, ' '), thumb, full: i.size < 12e6 && i.width * i.height < 3e7 ? bare(i.url) : thumb, page: i.descriptionurl, by: plain(i.extmetadata?.Artist?.value).slice(0, 80), license: plain(i.extmetadata?.LicenseShortName?.value), from: 'Wikimedia Commons' }; }).filter(Boolean);
}
async function openverse(q) {
  const j = await get(`${OPENVERSE}/v1/images/?` + new URLSearchParams({ q, page_size: 20, license_type: 'modification', mature: 'false' }));
  return (j.results || []).filter(x => x.provider !== 'wikimedia' && !x.mature && !(x.unstable__sensitivity || []).length).map(x => { const full = allowed(x.url) ? x.url : x.thumbnail; return { title: plain(x.title).slice(0, 120), thumb: full, full, page: x.foreign_landing_url, by: plain(x.creator).slice(0, 80), license: `${/^(cc0|pdm)$/.test(x.license) ? x.license.toUpperCase() : 'CC ' + String(x.license || '').toUpperCase()} ${x.license_version || ''}`.trim(), from: x.source === 'flickr' ? 'Flickr' : 'Openverse' }; });
}
// Openverse allows only ten searches a day without an account, so it gets the first search and Wikimedia Commons gets them all.
async function search(queries) {
  const qs = [...new Set((Array.isArray(queries) ? queries : []).map(q => plain(q).replace(/[^\p{L}\p{N} '-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 80)).filter(Boolean))].slice(0, 3), notes = [], lists = []; if (!qs.length) throw new Error('There is nothing to search for.');
  const extra = openverse(qs[0]).catch(e => { notes.push(e.status === 429 ? 'Openverse allows 10 free searches a day, and today’s are used up. Wikimedia Commons still works.' : 'Openverse did not answer.'); return []; });
  let failed = 0; for (const q of qs) { try { lists.push(await commons(q)); } catch (e) { failed++; if (failed === 1) notes.push(e.status === 429 ? 'Wikimedia Commons asked for a pause. Try again in a few minutes.' : 'Wikimedia Commons did not answer every search.'); } }
  lists.push(await extra); const seen = new Set(), out = [];
  for (let i = 0; i < 20; i++) for (const l of lists) { const x = l[i]; if (x && allowed(x.thumb) && allowed(x.full) && /^https?:\/\//.test(x.page || '') && !seen.has(x.full)) { seen.add(x.full); out.push(x); } }
  return { results: out.slice(0, 72), notes, searched: qs };
}
// The page never loads pictures from other websites itself. They come through here, from the libraries' own addresses only.
const cache = new Map();
async function image(u) {
  if (cache.has(u)) return cache.get(u); let at = u;
  for (let hop = 0; hop < 4; hop++) {
    if (!allowed(at)) throw new Error('That address is not one of the photo libraries.'); const r = await fetch(at, { headers: UA, redirect: 'manual', signal: AbortSignal.timeout(25000) });
    if (r.status >= 300 && r.status < 400) { at = new URL(r.headers.get('location'), at).href; continue; }
    const type = (r.headers.get('content-type') || '').split(';')[0]; if (!r.ok || !TYPES.includes(type)) throw new Error('That photo could not be loaded.'); if (+r.headers.get('content-length') > MAX) throw new Error('That photo is too large.');
    const parts = []; let n = 0; for await (const c of r.body) { n += c.length; if (n > MAX) throw new Error('That photo is too large.'); parts.push(c); }
    const out = { type, data: Buffer.concat(parts) }; cache.set(u, out); while (cache.size > 160) cache.delete(cache.keys().next().value); return out;
  }
  throw new Error('That photo could not be loaded.');
}
module.exports = { search, image };
