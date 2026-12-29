// Hands: settled in words before anything is drawn, so ChatGPT never has to guess which hand, which side or what it touches.
const Hands = P => {
  const PLAN = 'Plan the hands', path = p => p.frame?.ok && p.frame.see || '', poses = p => P.poses.refs(p), has = p => !!p.hands?.text;
  const basis = p => JSON.stringify([P.info(p), path(p), p.frame?.asks || [], poses(p).map(x => x.path)]);
  const SHAPE = '"hands":"one short paragraph for each visible hand, written for the artist, or empty if no hand can be seen","hard":false,"tip":"if hard: one short sentence that names the pose photo that would help, otherwise empty"';
  const keep = (p, v) => { if (typeof v?.hands !== 'string') return; p.hands = { on: basis(p), text: v.hands.trim().replace(/^(none|empty|n\/a)\.?$/i, ''), hard: v.hard === true, tip: String(v.tip || '').trim() }; };
  const shot = (e, p) => `${P.info(p)}${(p.pose || []).length ? `\nPose reference: ${p.pose.map(x => x.shows || x.name).join(' ')}` : ''}${p.frame?.asks?.length ? `\nChanged by the author, so this wins: ${p.frame.asks.join(' ')}` : ''}\n${P.planPart(e, p).slice(0, 1600)}`.trim();
  // Every shot in one request, before the storyboard. Seeing them together keeps the same hand on the same job.
  async function plan(e, ps) {
    ps = ps.filter(p => p.hands?.on !== basis(p)); if (!ps.length) return;
    const v = await P.claudeJson(`PLAN THE HANDS for these shots of Episode ${e.number}, "${e.title}", before they are drawn.\n\n${P.task(PLAN)}\n\nSHOTS\n${ps.map(p => `PANEL ${P.pad(p.n)}: ${p.title}\n${shot(e, p)}`).join('\n\n')}\n\nReturn: {"panels":[{"panel":3,${SHAPE}}]}. Include every panel listed.`, []);
    for (const x of Array.isArray(v.panels) ? v.panels : []) { const p = ps.find(y => y.n === +x?.panel); if (p) keep(p, x); }
  }
  // Before the finished drawing: only asked again if the layout, pose or shot changed, and never for a shot without hands.
  const settled = p => !!p.hands && (p.hands.on === basis(p) || !p.hands.text && !p.frame?.asks?.length && JSON.parse(p.hands.on)[0] === P.info(p));
  async function settle(e, p) {
    if (settled(p)) return;
    const fr = path(p) ? [{ root: 'media', path: path(p) }] : [], how = poses(p), i = e.panels.indexOf(p), near = [e.panels[i - 1], e.panels[i + 1]].filter(x => x && has(x));
    const v = await P.claudeJson(`PLAN THE HANDS for panel ${P.pad(p.n)}, "${p.title}", before the finished art is drawn.${fr.length ? ' Image 1 is the approved storyboard sketch. It decides the layout, so describe the hands as they are placed there, but correct any mistake in how the sketch drew them.' : ''}${how.map((x, k) => ` Image ${fr.length + k + 1} is a pose reference.`).join('')}\n\n${P.task(PLAN)}\n\nSHOT\n${shot(e, p)}${near.length ? `\n\nTHE HANDS IN THE PANELS NEXT TO IT\n${near.map(x => `Panel ${P.pad(x.n)}: ${x.hands.text}`).join('\n')}` : ''}\n\nReturn: {${SHAPE}}`, await Promise.all([...fr, ...how].map(P.small)));
    keep(p, v);
  }
  const say = p => has(p) ? `\n\nHANDS. Right and left are the character's own.\n${p.hands.text}` : '';
  // What a finished drawing is checked against.
  const check = p => `\n\nHANDS\n${P.task(PLAN)}${has(p) ? `\n\nHOW THE HANDS IN THIS PANEL WERE PLANNED. If the author asked for something else, the author is right.\n${p.hands.text}` : ''}`;
  const hard = p => has(p) && p.hands.hard && !p.pose?.length, tip = p => hard(p) ? `The hands here are easy to draw wrong, so a pose photo helps most. ${p.hands.tip}`.trim() : '';
  return { plan, settle, say, check, hard, tip };
};
// For drawings with no shot behind them: character art, and image prompts in ordinary comic projects.
Hands.PLAIN = 'HANDS. Every visible human hand is relaxed and natural, with four fingers and one thumb. The middle finger is the longest, the knuckles follow a gentle curve, and the fingers bend only toward the palm. Seen from the front with the arms hanging, the thumbs point forward and toward the body. An open hand is about as long as the face from chin to hairline. Each wrist lines up with its forearm. Where fingers overlap, draw only the ones that can be seen. Anything the notes say about a hand wins over this.';
Hands.WRITE = "For each visible hand, say whose it is, whether it is their own right or left, which side of the image it is on, whether the back or the palm shows, where the thumb is, and what the fingers touch. Name only the fingers that can be seen.";
