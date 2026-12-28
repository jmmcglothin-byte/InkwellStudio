// The look of the app: Spatial, Soft or the original, in light or dark. Remembered on this computer, and set before anything is drawn.
const Look = (() => {
  const LOOKS = [['glass', 'Spatial', 'Smoked glass panels floating over your own finished art.'], ['soft', 'Neomorphism', 'Smooth raised and pressed shapes on one soft surface.'], ['ink', 'Original', 'The first Inkwell Studio design. Dark only.']], MODES = [['dark', 'Dark'], ['light', 'Light'], ['auto', 'Match Windows']], BAR = { glassdark: ['#11151d', '#e9edf5'], glasslight: ['#e6ebf3', '#1b2436'], softdark: ['#262c39', '#e9edf5'], softlight: ['#e2ebf9', '#1b2745'], inkdark: ['#04081a', '#fbeee0'] };
  const get = (k, xs) => { let v; try { v = localStorage.getItem(k); } catch {} return xs.some(x => x[0] === v) ? v : xs[0][0]; }, sys = matchMedia('(prefers-color-scheme: light)'); let look = get('look', LOOKS), mode = get('mode', MODES);
  const light = () => look !== 'ink' && (mode === 'light' || mode === 'auto' && sys.matches);
  function apply() { const r = document.documentElement, t = light() ? 'light' : 'dark'; r.classList.remove('modern', 'lk-glass', 'lk-soft', 'lk-ink', 'lk-light', 'lk-dark'); r.classList.add('lk-' + look, 'lk-' + t); if (look !== 'ink') r.classList.add('modern'); window.inkwell?.bar?.(...BAR[look + t]); }
  function set(k, v) { if (k === 'look') look = v; else mode = v; try { localStorage.setItem(k, v); } catch {} apply(); }
  sys.addEventListener('change', apply); apply();
  // The picture behind the glass.
  let shown = ''; const scene = u => { if (u === shown) return; shown = u; document.documentElement.style.setProperty('--scene', u ? `url("${u}")` : 'none'); document.documentElement.classList.toggle('pictured', !!u); };
  return { LOOKS, MODES, get look() { return look; }, get mode() { return mode; }, light, set, scene };
})();
