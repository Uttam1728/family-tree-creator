// ---- Grow: phones reveal generations using visibility; desktop draws branch overlays and fades in pieces.
let growing = null, growTimers = [];
function stopGrow() {
  growTimers.forEach(clearTimeout); growTimers = []; growing = null;
  wrapEl.style.visibility = '';
  document.getElementById('growLines')?.remove();
  svg.querySelectorAll('[data-grow]').forEach(e => { e.style.animation = ''; e.style.visibility = ''; delete e.dataset.grow; });
  const fol = document.getElementById('folc'); fol.style.transition = 'none'; fol.style.opacity = ''; fol.style.visibility = '';
  document.getElementById('growCap').classList.remove('on');
}
function grow() {
  hideDetail();
  stopGrow();
  if (!geo || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  closeMenu(); fit(); if (hl) clearRel();
  growing = true;
  const later = (ms, f) => growTimers.push(setTimeout(f, ms));
  wrapEl.style.visibility = 'hidden'; // no flash of the finished tree before the first growing frame
  const begin = () => document.getElementById('loader').classList.contains('done') ? (mobileMotion ? runMobileGrow() : run()) : later(50, begin); // wait for the loader to lift
  begin();
}
function runMobileGrow() {
  // Avoid hundreds of SVG opacity/dash animations and their graphics resources on phones.
  const cap = document.getElementById('growCap'), fol = document.getElementById('folc');
  const pieces = new Map(), levels = new Map();
  for (const element of svg.querySelectorAll('[data-b], [data-i], #title, #hl')) {
    element.dataset.grow = 1; element.style.visibility = 'hidden';
    const key = element.dataset.b ?? element.dataset.i ?? element.id;
    if (!pieces.has(key)) pieces.set(key, []);
    pieces.get(key).push(element);
  }
  const show = key => (pieces.get(String(key)) || []).forEach(element => { element.style.visibility = ''; });
  for (const n of nodes) {
    let generation = 1; for (let ancestor = n.par; ancestor; ancestor = ancestor.par) generation++;
    if (!levels.has(generation)) levels.set(generation, []);
    levels.get(generation).push(n);
  }
  const generations = [...levels.keys()].sort((a, b) => a - b);
  fol.style.transition = 'none'; fol.style.opacity = '1'; fol.style.visibility = 'hidden';
  wrapEl.style.visibility = '';
  show('title'); show('t');
  const reveal = generation => {
    const people = levels.get(generation);
    people.forEach(n => show(n.i));
    cap.textContent = `પેઢી ${generation} · Generation ${generation} · ${people.length} ${people.length === 1 ? 'person' : 'people'}`;
    cap.classList.add('on');
  };
  reveal(generations[0]);
  generations.slice(1).forEach((generation, i) => {
    growTimers.push(setTimeout(() => reveal(generation), (i + 1) * 300));
  });
  const total = generations.length * 300;
  growTimers.push(setTimeout(() => {
    fol.style.visibility = ''; show('hl');
    cap.textContent = `🌳 ${generations.length} પેઢી · ${generations.length} generations · ${nodes.length} people`;
  }, total));
  growTimers.push(setTimeout(stopGrow, total + 800));
}
function run() {
  // Desktop sequence (phones use runMobileGrow to avoid many simultaneous SVG animations):
  // a brown line draws along the trunk, then along every branch as soon as its parent is done (longer = slower,
  // brothers 50 ms apart, eldest first); as each line arrives the real textured branch, its name and leaves fade in
  // and the line fades away. The leafy crown fills in generation by generation.
  const { T, fork, trunk } = geo, cap = document.getElementById('growCap'), fol = document.getElementById('folc');
  const curveLen = P => {
    let L = 0, q = P[0];
    for (let k = 1; k <= 16; k++) {
      const t = k / 16, u = 1 - t, p = [0, 1].map(i => u*u*u*P[0][i] + 3*u*u*t*P[1][i] + 3*u*t*t*P[2][i] + t*t*t*P[3][i]);
      L += Math.hypot(p[0] - q[0], p[1] - q[1]); q = p;
    }
    return L;
  };
  const TRUNK = 600, branches = nodes.filter(c => c.fan && c !== fork);
  branches.forEach(c => c.L = curveLen(c.P));
  const longest = Math.max(1, ...branches.map(c => c.L)), when = new Map([[fork, [0, TRUNK]]]);
  for (const c of nodes) if (c.fan && c !== fork) { // nodes are parents-first, so the parent's end is known
    const [d0, l0] = when.get(c.par), start = d0 + l0 + c.par.children.indexOf(c) * 50;
    when.set(c, [start, Math.round(300 + 300 * c.L / longest)]);
  }
  const TOTAL = Math.max(...[...when.values()].map(([d, l]) => d + l));
  // the drawing lines (removed again at the end)
  const line = (d, w, delay, dur) => `<path d="${d}" stroke="#4e2c14" stroke-width="${w}" stroke-linecap="round" fill="none" pathLength="1" stroke-dasharray="1 2"
    style="animation: grow-line ${dur}ms cubic-bezier(.2,.7,.3,1) ${delay}ms both, grow-out 300ms linear ${delay + dur + 120}ms forwards"/>`;
  let lines = line(`M0 ${T + 20} L0 -30`, 80, 0, TRUNK);
  for (const c of branches) { const [delay, dur] = when.get(c); lines += line(`M${c.P[0]} C${c.P[1]} ${c.P[2]} ${c.P[3]}`, Math.max(4, (c.w || 30) * 0.8), delay, dur); }
  document.getElementById('hl').insertAdjacentHTML('beforebegin', `<g id="growLines" pointer-events="none">${lines}</g>`);
  // the real pieces fade in as their line arrives
  const fadeIn = (els, t, dur = 280) => els.forEach(e => { e.dataset.grow = 1; e.style.animation = `grow-fade ${dur}ms ease-out ${t}ms both`; });
  fadeIn(svg.querySelectorAll('[data-b="t"]'), TRUNK - 150);
  fadeIn(svg.querySelectorAll('#title'), 0, 500);
  trunk.forEach(n => fadeIn(svg.querySelectorAll(`[data-i="${n.i}"]`), Math.round((T + 20 - spot(n)[1]) / (T + 50) * TRUNK)));
  for (const c of branches) {
    const [delay, dur] = when.get(c), t = delay + dur - 100;
    fadeIn(svg.querySelectorAll(`[data-b="${c.i}"]`), t);
    fadeIn(svg.querySelectorAll(`[data-i="${c.i}"]`), t, c.leaf ? 350 : 250);
  }
  wrapEl.style.visibility = ''; // everything is set up: show it again in this same step
  // caption + crown, generation by generation
  const gen = n => { let g = 1; for (let c = n; c.par; c = c.par) g++; return g; };
  const tg = trunk.length, people = [], first = [];
  for (const n of nodes) { const g = gen(n); people[g] = (people[g] || 0) + 1; if (g > tg) first[g] = Math.min(first[g] ?? Infinity, when.get(n)[0]); }
  const G = people.length - 1, later = (t, f) => growTimers.push(setTimeout(f, t));
  const say = (g0, g1, n) => { const gs = g0 === g1 ? `${g0}` : `${g0}–${g1}`; cap.textContent = `પેઢી ${gs} · Generation ${gs} · ${n} ${n === 1 ? 'person' : 'people'}`; cap.classList.add('on'); };
  fol.style.transition = 'none'; fol.style.opacity = '0';
  say(1, tg, tg);
  for (let g = tg + 1; g <= G; g++) later(first[g], () => {
    say(g, g, people[g]);
    fol.style.transition = 'opacity .6s ease-out'; fol.style.opacity = String((g - tg) / (G - tg + 1));
  });
  later(TOTAL, () => { fol.style.opacity = '1'; cap.textContent = `🌳 ${G} પેઢી · ${G} generations · ${nodes.length} people`; });
  later(TOTAL + 700, () => { // hand the finished picture back
    document.getElementById('growLines')?.remove();
    svg.querySelectorAll('[data-grow]').forEach(e => { e.style.animation = ''; delete e.dataset.grow; });
    fol.style.transition = ''; fol.style.opacity = '';
  });
  later(TOTAL + 2300, stopGrow);
}
scroller.addEventListener('pointerdown', () => { if (growing) stopGrow(); }); // tap = skip

