// Problems get settled between the assistants. Claude says what is wrong and suggests a fix. ChatGPT uses the suggestion or solves it its own way. Claude checks again.
const Fixes = (() => {
  const ROUNDS = 3, line = s => String(s ?? '').replace(/\s*\n\s*/g, ' ').trim(), limit = free => free ? ROUNDS : 1, three = n => n ? String(n).padStart(3, '0') + ': ' : '';
  // What Claude is asked for, and how its answer is read. Older saved problems are plain text.
  const SHAPE = num => `Return: {"problems":[{${num ? '"number":2,' : ''}"problem":"what is wrong, in one sentence","suggestion":"the exact change you would make, specific enough to use as it is"}]}\nEvery problem needs a suggestion. If nothing is wrong, return an empty list.`;
  const read = v => [].concat(v ?? []).map(x => typeof x === 'string' ? { n: 0, problem: line(x), suggestion: '' } : { n: +x?.number || +x?.n || 0, problem: line(x?.problem), suggestion: line(x?.suggestion) }).filter(x => x.problem);
  const list = bad => bad.map((b, i) => `${i + 1}. ${b.n ? `Episode ${three(b.n)}` : ''}${b.problem}${b.suggestion ? `\n   Claude suggests: ${b.suggestion}` : ''}`).join('\n');
  const RULE = free => free ? 'Each problem comes with Claude’s suggestion. You have full creative freedom, so for each one either use the suggestion or fix it your own way if you see a better solution for the story. Every problem must end up fixed. Don’t leave one as it is, and don’t ask the author.' : 'Each problem comes with Claude’s suggestion. Use it, or fix the problem another way if that works better. Never settle a decision that belongs to the author.';
  const REPORT = 'After everything else, add a line that says === FIXES, then one line for each problem in the same order: its number, the word CLAUDE if you used the suggestion or OWN if you solved it your own way, a colon, and one sentence on what you changed. Example: 1 OWN: She now finds the key in the ambulance.';
  const ask = (bad, free, what) => `Correct these problems and return ${what}.\n${list(bad)}\n\n${RULE(free)}`;
  // Takes the report off the end of a text answer.
  function cut(t) { const s = String(t).replace(/\r\n/g, '\n'), at = s.search(/^[ \t*#]*===\s*FIXES/m); if (at < 0) return { text: s.trim(), did: [] }; const did = []; for (const m of s.slice(at).matchAll(/^\W*(\d+)[.):]?\s*\**(CLAUDE|OWN)\**\s*[:–—-]\s*(.+)$/gim)) did[+m[1] - 1] = { own: /own/i.test(m[2]), what: line(m[3]) }; return { text: s.slice(0, at).trim(), did }; }
  const fromJson = xs => { const did = []; for (const x of Array.isArray(xs) ? xs : []) if (+x?.problem) did[+x.problem - 1] = { own: /own/i.test(x.choice), what: line(x.what) }; return did; };
  // What Claude sees of the earlier rounds, so it judges the result and not whether its own idea was used.
  const past = (log, prior) => log.length ? `\n\nALREADY RAISED IN THIS CHECK\n${log.map(x => `- ${three(x.n)}${x.problem}${x.suggestion ? ` You suggested: ${x.suggestion}` : ''}${x.what ? ` ChatGPT ${x.own ? 'fixed it its own way' : 'used your suggestion'}: ${x.what}` : ''}`).join('\n')}\nA different fix from the one you suggested is fine if the problem is gone. Raise a problem again only if it is really still there, and give a new, more exact suggestion. Raise a new one only if a correction caused it or it clearly contradicts the notes. Leave out matters of taste.` : prior?.length ? `\n\nRAISED EARLIER AND NOT SETTLED\n${list(prior)}\nLook at each one again. Include it, with your suggestion, only if it is really a problem.` : '';
  // check(log, round) returns problems. fix(problems, round, label) corrects them and returns what ChatGPT did about each.
  async function settle({ free, check, fix }) {
    const log = [], max = limit(free); let bad = await check(log, 0);
    for (let r = 1; r <= max && bad.length; r++) { const did = await fix(bad, r, `ChatGPT is fixing ${bad.length} thing${bad.length > 1 ? 's' : ''} Claude found${r > 1 ? `, round ${r} of ${max}` : ''}`) || []; bad.forEach((b, i) => log.push({ ...b, ...(did[i] || {}), round: r })); bad = await check(log, r); }
    const key = x => x.n + x.problem.toLowerCase(), open = new Set(bad.map(key)); return { bad, log: log.filter(x => !open.has(key(x))) };
  }
  const item = x => h('li', {}, three(x.n) + x.problem, x.suggestion && h('p', { className: 'soft' }, h('b', {}, 'Claude suggests: '), x.suggestion));
  const box = (bad, free, again, run) => bad.length > 0 && h('div', { className: 'issues' }, h('b', {}, free ? 'Claude and ChatGPT haven’t settled these yet' : 'Claude still sees these problems'), h('ul', {}, bad.map(item)), h('div', { style: 'margin-top:12px' }, btn(free ? 'Have them work it out' : 'Let ChatGPT fix these', again, { className: 'main', disabled: run })));
  const did = log => log?.length > 0 && h('details', { className: 'settled' }, h('summary', {}, `${log.length} thing${log.length > 1 ? 's' : ''} Claude flagged and ChatGPT fixed`), h('ul', {}, log.map(x => h('li', {}, three(x.n) + x.problem, x.suggestion && h('p', { className: 'soft' }, h('b', {}, 'Claude suggested: '), x.suggestion), x.what && h('p', { className: 'soft' }, h('b', {}, x.own ? 'ChatGPT solved it its own way: ' : 'ChatGPT used that: '), x.what)))));
  const words = bad => bad.map(x => three(x.n) + x.problem).join(' ');
  return { SHAPE, read, ask, REPORT, cut, fromJson, past, settle, box, did, words };
})();
