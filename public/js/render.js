function render() {
  if (growing) stopGrow(); // A new view must never inherit an unfinished Grow session.
  // Names, relationship tags and label positions do not change the decorative canopy.
  const folKey = JSON.stringify(root, ['leaf', 'children', 'ox', 'oy', 'bx', 'by']);
  const reuseFoliage = !live && foliageCache?.key === folKey;
  const buildFoliage = !live && !reuseFoliage;
  const branchSeeds = [];
  nodes = all(root); nodes.forEach((n, i) => n.i = i);
  root.par = null; nodes.forEach(p => p.children.forEach(c => c.par = p));
  const me = meNode(); // tags: what "me" calls each person
  const word = n => n === me ? 'તમે' : relation(n, me).word;
  const tag = (n, leafText) => !me ? '' : `<tspan class="tag" fill="${leafText ? '#9a5200' : '#ffd84a'}" font-size="0.78em"> · ${word(n)}</tspan>`;

  document.getElementById('meStatus').hidden = !me;
  document.getElementById('meExit').hidden = !me;
  document.getElementById('meBtn').textContent = me ? 'બીજું નામ' : 'મારા સંબંધ';
  document.getElementById('hTitle').textContent = (root.title ?? 'રાદડિયા પરિવાર') || root.name || 'પરિવાર વૃક્ષ';
  document.querySelector('meta[name=apple-mobile-web-app-title]')?.setAttribute('content', document.getElementById('hTitle').textContent);
  document.title = [document.getElementById('hTitle').textContent, root.subtitle ?? 'Radadiya Parivar', 'Family Tree'].filter(Boolean).join(' · '); // also the PDF file name
  if (me) document.getElementById('meName').textContent = me.name;
  // Trunk = the single-child chain from the eldest ancestor; the canopy fans out from the first fork.
  const trunk = [root];
  while (trunk.at(-1).children.length === 1) trunk.push(trunk.at(-1).children[0]);
  const fork = trunk.at(-1);

  // Every childless person gets one angular slot; parents sit at the middle of their children.
  let slot = 0;
  (function place(n, d) {
    n.d = d;
    if (!n.children.length) { n.s = slot++ + 0.5; n.n = 1; return; }
    n.children.forEach(c => place(c, d + 1));
    n.n = n.children.reduce((t, c) => t + c.n, 0); // descendants at the tips, drives branch thickness
    n.s = (n.children[0].s + n.children.at(-1).s) / 2;
  })(fork, 0);
  const fan = all(fork), L = Math.max(slot, 1), D = Math.max(1, ...fan.map(n => n.d)), FULL = 20;
  const full = L >= FULL; // FULL: branches spread the whole fan; smaller trees rise steeper
  const polar = (r, a) => [r * Math.cos(a), -r * Math.sin(a)];
  fan.forEach(n => {
    // smaller trees: inner generations rise steeply and the crown spreads wide, like a real tree (not a candelabra)
    const spread = full ? 1 : D === 1 ? 0.9 : 0.45 + 0.27 * (n.d - 1) / (D - 1); // outermost ≈ 165°: side branches never turn down // outermost: 0.9, so no leaf droops below level
    n.a = (90 + (A0 - (A0 - A1) * n.s / L - 90) * spread) * DEG;
    n.r = n.d ? R0 + (n.d - 1) * RING : 0;
    [n.x, n.y] = polar(n.r, n.a);
  });
  nodes.forEach(n => n.fan = false); fan.forEach(n => n.fan = true);
  (function shift(n, px, py) { // ox/oy = where the user dragged this branch point; children follow
    n.sx = px + (n === fork ? 0 : n.ox || 0); n.sy = py + (n === fork ? 0 : n.oy || 0);
    n.x += n.sx; n.y += n.sy;
    n.children.forEach(c => shift(c, n.sx, n.sy));
  })(fork, 0, 0);
  const at = (n, dist, ang) => [n.x + dist * Math.cos(ang), n.y - dist * Math.sin(ang)]; // point beyond a node, outward

  // Crown: its edge is traced by the outer leaves. Seen from the fork, at every angle the edge sits a little beyond the
  // leaf there (smoothed so it reads as one round arc), and each side ends at that side's lowest leaf (owner, Dec 2026:
  // no leaves hanging lower just to complete a geometric half circle). Very small families get a minimum round crown.
  const angOf = (x, y) => { const a = Math.atan2(-y, x) / DEG; return a < -90 ? a + 360 : a; }; // 0 = right, 90 = up, 180 = left
  const M = 35, SMOOTH = 14, FEW = 6, R_MIN = 240; // M: room beyond a leaf tip; SMOOTH: smoothing half-width in degrees
  const tp = fan.filter(n => !n.children.length).map(n => at(n, n.leaf ? LEAF : 50, n.a))
    .map(([x, y]) => [angOf(x, y), Math.hypot(x, y) + M]).sort((p, q) => p[0] - q[0]);
  const few = tp.length < FEW;
  const a0 = Math.min(Math.floor(tp[0][0]) - 4, few ? 0 : 1e9), a1 = Math.max(Math.ceil(tp.at(-1)[0]) + 4, few ? 180 : -1e9);
  const lin = a => { // straight line between neighbouring tips
    if (a <= tp[0][0]) return tp[0][1];
    if (a >= tp.at(-1)[0]) return tp.at(-1)[1];
    const j = tp.findIndex(p => p[0] >= a), [pa, pr] = tp[j - 1], [qa, qr] = tp[j];
    return pr + (qr - pr) * (a - pa) / (qa - pa || 1);
  };
  const raw = []; for (let a = a0; a <= a1; a++) raw.push(Math.max(lin(a), few ? R_MIN : 0));
  const prof = raw.map((r, i) => { const w = raw.slice(Math.max(0, i - SMOOTH), i + SMOOTH + 1); return Math.max(r, w.reduce((s, v) => s + v, 0) / w.length); });
  const pts = prof.map((r, i) => [r * Math.cos((a0 + i) * DEG), -r * Math.sin((a0 + i) * DEG)]);
  const px = pts.map(p => p[0]), py = pts.map(p => p[1]);
  const ccx = (Math.min(...px) + Math.max(...px)) / 2, crx = (Math.max(...px) - Math.min(...px)) / 2;
  const ccy = (Math.min(...py) + Math.max(...py)) / 2, cry = (Math.max(...py) - Math.min(...py)) / 2;
  const cx0 = ccx - crx, cx1 = ccx + crx, cy0 = ccy - cry, cy1 = ccy + cry;
  const inCrown = (x, y, m = 0) => {
    const a = angOf(x, y); if (a < a0 - 2 || a > a1 + 2) return false;
    return Math.hypot(x, y) <= prof[Math.min(prof.length - 1, Math.max(0, Math.round(a - a0)))] + m;
  };
  const trunkLen = Math.max(70 + trunk.length * 34, cy1 + 60);

  // a strip of sky above the tree is reserved for the family title, so it never covers branches or leaves
  const titleH = root.title === '' ? 0 : (root.subtitle === '' ? 130 : 180) + (root.village ? 46 : 0); // મૂળ ગામ = one more line
  // small trees: make room for the whole title (≈42px per letter at 72px, 18px for the subtitle)
  const titleW = titleH ? 90 + Math.max((root.title ?? 'રાદડિયા પરિવાર').length * 42, (root.subtitle ?? 'Radadiya Parivar').length * 18, (root.village || '').length * 17 + 150) : 0;
  // Set tip widths first so each parent can be at least 5 drawing units wider than its widest child.
  const TRUNK_W = 90, MIN_W = 27;
  for (const n of [...fan].reverse()) {
    const base = n === fork ? TRUNK_W : n.leaf ? 5 : Math.max(MIN_W, TRUNK_W * Math.sqrt(n.n / fork.n));
    n.w = Math.max(base, ...n.children.map(c => c.w + MIN_PARENT_WIDTH_GAP));
  }
  const jointRadius = fork.w / 2, trunkBase = jointRadius + 65, trunkBounds = trunkBase + 50;
  const minX = Math.min(cx0, -trunkBounds, -titleW / 2), maxX = Math.max(cx1, trunkBounds, minX + titleW), minY = cy0 - titleH, maxY = trunkLen + 185; // the lawn (to ~T+150) and the credit line under it
  W = maxX - minX + 40; H = maxY - minY + 40;
  const ox = -minX + 20, oy = -minY + 20;
  geo = { ox, oy, T: trunkLen, trunk, fork, titleY: titleH ? minY + titleH : null };

  const T = trunkLen, cxm = (cx0 + cx1) / 2, cym = (cy0 + cy1) / 2;
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; // seeded: foliage stays put
  const clamp = v => Math.max(0, Math.min(1, v));

  const bez = (P, t) => { const u = 1 - t; return [0, 1].map(k => u*u*u*P[0][k] + 3*u*u*t*P[1][k] + 3*u*t*t*P[2][k] + t*t*t*P[3][k]); };
  const dbez = (P, t) => { const u = 1 - t; return [0, 1].map(k => 3*u*u*(P[1][k]-P[0][k]) + 6*u*t*(P[2][k]-P[1][k]) + 3*t*t*(P[3][k]-P[2][k])); };
  // tapered ribbon along a curve; small wobble so edges aren't machine-smooth
  // o.ease: width starts at w0 (parent's width) and settles quickly to w1 -> smooth fork, no step
  // o.taper: fade to nothing at both ends; o.off/o.bw0/o.bw1: slide sideways by a fraction of the branch's half-width
  const ribbon = (P, w0, w1, shift = [0, 0], ph = rnd() * 6, o = {}) => {
    const L = [], R = [];
    for (let k = 0; k <= 24; k++) {
      const t = k / 24, [x0, y0] = bez(P, t), [dx, dy] = dbez(P, t), len = Math.hypot(dx, dy) || 1;
      let w = o.ease ? branchWidthAt(w0, w1, t) : w0 + (w1 - w0) * t;
      if (o.taper) w *= Math.sin(Math.PI * Math.min(1, Math.max(0, (t - 0.1) / 0.8)));
      const sd = o.off ? o.off * branchWidthAt(o.bw0, o.bw1, t) / 2 : 0;
      const x = x0 + shift[0] - dy / len * sd, y = y0 + shift[1] + dx / len * sd;
      const h = w / 2 * (1 + 0.07 * Math.sin(Math.PI * t) * Math.sin(t * 13 + ph));
      L.push(`${x - dy / len * h} ${y + dx / len * h}`); R.unshift(`${x + dy / len * h} ${y - dx / len * h}`);
    }
    return `M${L.join(' L')} L${R.join(' L')} Z`;
  };
  const label = n => n.name ? esc(n.name) : '(name)';

  let s = `<defs>
    <linearGradient id="lf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9fd16c"/><stop offset=".42" stop-color="#e6f7cf"/><stop offset=".58" stop-color="#ddf2c2"/><stop offset="1" stop-color="#86bb57"/></linearGradient><linearGradient id="lfu" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f7fdec"/><stop offset="1" stop-color="#dcefc4"/></linearGradient><linearGradient id="lfd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bcdc98"/><stop offset="1" stop-color="#cfe6b2"/></linearGradient>
    <linearGradient id="pku" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff4f8"/><stop offset="1" stop-color="#f8d6e2"/></linearGradient><linearGradient id="pkd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f0b8cb"/><stop offset="1" stop-color="#f6cdd9"/></linearGradient>
    <radialGradient id="gshadow"><stop offset="0" stop-color="#2d3b1a" stop-opacity=".5"/><stop offset="1" stop-color="#2d3b1a" stop-opacity="0"/></radialGradient>
    <radialGradient id="lawnf"><stop offset="0" stop-color="#76964e"/><stop offset=".75" stop-color="#82a058" stop-opacity=".85"/><stop offset="1" stop-color="#96af69" stop-opacity="0"/></radialGradient>
    ${FOL_DEFS}
    <pattern id="barkp" patternUnits="userSpaceOnUse" width="256" height="256"><image href="${BARK}" width="256" height="256"/></pattern>
  </defs>`;
  s += `<g transform="translate(${ox} ${oy})">`;

  // ground: a lawn like the 3D view's (mottled green fading at the edge, many tufts), then canopy shadow + grass tufts.
  // The lawn has its own random numbers: `rnd` also places the leaves, which must stay put.
  {
    let ls = 52; const lr = () => (ls = (ls * 16807) % 2147483647) / 2147483647;
    const rx = Math.min(Math.max(320, (cx1 - cx0) * 0.6), -minX + 20, maxX + 20), ry = 100, cy = T + 45;   // trunk ~40% down, like 3D
    let mottle = '';
    for (let i = 0; i < 260; i++) {                                 // darker and lighter patches
      const a = lr() * Math.PI * 2, r = Math.sqrt(lr()) * 0.9, d = 3 + lr() * 9;
      mottle += `<ellipse cx="${(Math.cos(a) * r * rx).toFixed(1)}" cy="${(cy + Math.sin(a) * r * ry).toFixed(1)}" rx="${(d * 2.2).toFixed(1)}" ry="${(d * 0.7).toFixed(1)}" fill="${lr() < 0.5 ? '#46692d' : '#aac373'}" fill-opacity=".18"/>`;
    }
    s += `<ellipse cx="0" cy="${cy}" rx="${rx}" ry="${ry}" fill="url(#lawnf)"/>${mottle}`;
    // tufts: blades grouped into one path per colour (3D's colours; a few dry straw ones), back rows shorter
    const cols = ['#9cbf6a', '#b3cc78', '#8fb35a', '#c8cf86', '#d2c48a'], paths = cols.map(() => '');
    for (let t = 0; t < 600; t++) {
      const a = lr() * Math.PI * 2, r = 0.06 + 0.9 * Math.sqrt(lr()), x = Math.cos(a) * r * rx, y = cy + Math.sin(a) * r * ry;
      const size = (0.5 + 1.6 * lr() ** 2.5) * (0.65 + 0.35 * (y - cy + ry) / (2 * ry));
      for (let b = 5 + Math.floor(lr() * 5); b > 0; b--) {
        const c = lr() < 0.12 ? 3 + (lr() < 0.5) : Math.floor(lr() * 3);
        const bx = x + (lr() - 0.5) * 6 * size, h = (6 + lr() * 14) * size, lean = (lr() - 0.5) * 0.9 * h;
        paths[c] += `M${bx.toFixed(1)} ${y.toFixed(1)}q${(lean / 2).toFixed(1)} ${(-h / 2).toFixed(1)} ${lean.toFixed(1)} ${(-h).toFixed(1)}`;
      }
    }
    s += `<g fill="none" stroke-linecap="round" stroke-width="1.4">${paths.map((d, k) => `<path d="${d}" stroke="${cols[k]}"/>`).join('')}</g>`;
  }
  s += `<ellipse cx="0" cy="${T + 5}" rx="${Math.max(220, (cx1 - cx0) * 0.38)}" ry="45" fill="url(#gshadow)"/>`;
  let grass = '';
  for (let k = 0; k < 90; k++) {
    const gx = (rnd() - 0.5) * 2 * Math.max(200, (cx1 - cx0) * 0.3), gy = T + 18 + (rnd() - 0.5) * 18, gh = 8 + rnd() * 12, lean = (rnd() - 0.5) * 10;
    grass += `<path d="M${gx} ${gy} q${lean / 2} ${-gh / 2} ${lean} ${-gh}" stroke="hsl(${90 + rnd() * 25},45%,${28 + rnd() * 15}%)" stroke-width="1.6" fill="none"/>`;
  }
  s += grass;

  // mango-style rosette: a bunch of leaves fanning outward from a point, drooping a little under gravity
const rosette = (rx, ry, out, inner = 0, spread = 210) => {
  const leaves = [];
    const lt = clamp(0.5 - (ry - cym) / (cy1 - cy0) * 0.7 - (rx - cxm) / (cx1 - cx0) * 0.35 - inner);
    const n = 6 + Math.floor(rnd() * 4);
    for (let k = 0; k < n; k++) {
      let dir = out + (k / (n - 1) - 0.5) * spread + (rnd() - 0.5) * 24;
      dir += (((90 - dir + 540) % 360) - 180) * 0.25; // droop toward the ground
      const bronze = rnd() < 0.04; // young mango leaves are coppery
      const col = bronze ? `hsl(${18 + rnd() * 12},55%,${38 + rnd() * 10}%)`
                         : `hsl(${(95 + rnd() * 25).toFixed(0)},${(38 + rnd() * 18).toFixed(0)}%,${(28 + (lt + (rnd() - 0.5) * 0.3) * 22).toFixed(0)}%)`;
      leaves.push(['leaf', +rx.toFixed(1), +ry.toFixed(1), +dir.toFixed(0) * DEG, +(0.75 + rnd() * 0.55).toFixed(2), col]);
    }
  return leaves;
};
  // thin curved twig so every leaf bunch is visibly attached to wood
  const twigTo = (sx, sy, tx2, ty2) => {
    const d = Math.hypot(tx2 - sx, ty2 - sy), k = (rnd() - 0.5) * 0.35;
    const mx = (sx + tx2) / 2 - (ty2 - sy) * k, my = (sy + ty2) / 2 + (tx2 - sx) * k;
    return ['twig', +sx.toFixed(1), +sy.toFixed(1), +mx.toFixed(1), +my.toFixed(1), +tx2.toFixed(1), +ty2.toFixed(1), +(1.2 + d / 45).toFixed(1)];
  };
  // canopy shading (leaves themselves are hung on twigs from real branches further down)
  const ex = (cx1 - cx0) / 2 * 0.93, ey = (cy1 - cy0) / 2 * 0.93;
  const tipOf = n => n.leaf ? at(n, LEAF / 2, n.a) : [n.x, n.y];
  const fol = [];
  if (buildFoliage) {
    fol.push(['mass', cxm, cym, ex, ey]);
    fan.forEach(n => {
      if (n.d >= 2 || n.leaf) {
        const [x, y] = tipOf(n); fol.push(['shade', x, y, n.leaf ? 85 : 78]);
      }
    });
  }

  // wood: roots, trunk, branches — one group so the bark filter gives rough edges + grain
  let wood = '', light = '', defs = '', names = '', twig = '';
  const sprouts = [];
  const samples = []; // points on branches (x, y, half-width) that leaves can hang from
  for (const side of [-1, 1]) for (let k = 0; k < 3; k++) {
    const sx = side * (28 + k * 12), ex = side * (150 + k * 55 + rnd() * 30), ey = T + 6 + k * 7 + rnd() * 6;
    wood += `<path d="${ribbon([[sx, T - 40 - k * 6], [sx + side * 20, T - 5], [ex * 0.6, ey - 4], [ex, ey]], 30 - k * 6, 3)}"/>`;
  }
  const trunkMid = jointRadius + 3, trunkLow = jointRadius + 10;
  wood += `<path data-b="t" d="M-${jointRadius} 0 C-${trunkMid} ${T * .5} -${trunkLow} ${T - 25} -${trunkBase} ${T + 4} L${trunkBase} ${T + 4} C${trunkLow} ${T - 25} ${trunkMid} ${T * .5} ${jointRadius} 0 A${jointRadius} ${jointRadius} 0 0 0 -${jointRadius} 0 Z"/>`;
  wood += `<circle data-b="t" cx="0" cy="0" r="${jointRadius}"/>`;
  light += `<path data-b="t" d="M-30 25 C-34 ${T * .5} -38 ${T - 40} -60 ${T - 5} L-38 ${T - 5} C-22 ${T - 40} -18 ${T * .5} -14 25 Z"/>`;
  let ridges = '';
  for (let k = 0; k < 7; k++) {
    const rx = -36 + k * 12 + (rnd() - 0.5) * 6;
    ridges += `<path d="M${rx} ${30 + rnd() * 20} Q${rx + (rnd() - 0.5) * 14} ${T * 0.55} ${rx * 1.6} ${T - 15}" stroke="${k % 2 ? '#2e1a0b' : '#8a5a33'}" stroke-opacity=".45" stroke-width="${1.5 + rnd() * 1.5}" fill="none"/>`;
  }

  fan.forEach(p => p.children.forEach(c => {
    const m = p.r + (c.r - p.r) * 0.5;
    const k1 = p === fork ? [0, -c.r * 0.45] : polar(m, p.a), k2 = polar(m, c.a), bx = c.bx || 0, by = c.by || 0; // bx/by = user bend
    const P = [[p.x, p.y], [k1[0] + p.sx + bx, k1[1] + p.sy + by], [k2[0] + c.sx + bx, k2[1] + c.sy + by], [c.x, c.y]];
    c.P = P; c.mx = undefined; // bend handle position is picked in drawHandles, clear of the name
    const ex2 = P[3][0] - P[2][0], ey2 = P[3][1] - P[2][1];
    c.la = ex2 || ey2 ? Math.atan2(-ey2, ex2) : c.a; // direction the branch arrives in: a leaf continues it without a kink
    const w1 = c.w, w0 = p.w; // starts at the parent's width, eases down to its own
    const rib = ribbon(P, w0, w1, [0, 0], c.i * 2.4, { ease: true });
    wood += `<g data-b="${c.i}"><path d="${rib}"/><circle cx="${c.x}" cy="${c.y}" r="${w1 / 2}"/></g>`;
    if (buildFoliage) { // leaf bunches on short twigs along both sides of the branch, angled forward
      const steps = Math.max(2, Math.round(Math.hypot(c.x - p.x, c.y - p.y) / 35));
      for (let k = 1; k < steps; k++) {
        const t = k / steps, [bx, by] = bez(P, t), [dx, dy] = dbez(P, t), len = Math.hypot(dx, dy) || 1, ta = Math.atan2(dy, dx) / DEG;
        const half = (w0 + (w1 - w0) * t) / 2, nx = -dy / len, ny = dx / len;
        samples.push([bx, by, half]);
        for (const side of [1, -1]) {
          if (rnd() > 0.97) continue;
          const off = half + 10 + rnd() * 28, rx = bx + nx * off * side, ry = by + ny * off * side;
          sprouts.push(twigTo(bx + nx * half * 0.7 * side, by + ny * half * 0.7 * side, rx, ry), ...rosette(rx, ry, ta + side * 60, 0.1, 150));
        }
      }
      samples.push([c.x, c.y, w1 / 2]);
    }
    // Resume the same deterministic random stream when cached leaf bunches are skipped.
    if (reuseFoliage) seed = foliageCache.branchSeeds[c.i];
    else branchSeeds[c.i] = seed;
    if (!c.children.length && !c.leaf) {
      // no children: taper into fine twigs with a few leaves instead of a cut-off stump
      c.tipTwigs = [];
      const tip = (da, len, wa, wb) => {
        const a = c.a + da, Pt = [[c.x, c.y], at(c, len * 0.4, c.a), at(c, len * 0.75, a), at(c, len, a)];
        wood += `<path data-b="${c.i}" d="${ribbon(Pt, wa, wb, [0, 0], c.i + da * 10)}"/>`;
        const leaves = [-35, 10, 45].map(r => [Math.round(-a / DEG + r), 100 + rnd() * 15, 30 + rnd() * 12]);
        for (const [rotation, hue, lightness] of leaves) twig += `<use data-b="${c.i}" href="#ml" transform="translate(${Pt[3][0].toFixed(1)} ${Pt[3][1].toFixed(1)}) rotate(${rotation}) scale(0.9)" fill="hsl(${hue},50%,${lightness}%)"/>`;
        c.tipTwigs.push({ points: Pt, width: wa, tipWidth: wb, leaves });
      };
      tip(0, 75, w1, 1.5); tip(0.12, 60, 8, 1); tip(-0.12, 60, 8, 1);
    }
    if (c.leaf || (live && !liveKeep.has(c))) return; // while dragging, only the moved branch keeps its names (fast)
    { // soft highlight on the side facing the light (upper-left), fading out at both ends so forks don't show stripes
      const [mdx, mdy] = dbez(P, 0.5), side = mdy - mdx >= 0 ? 1 : -1;
      light += `<path data-b="${c.i}" d="${ribbon(P, w0 * 0.28, w1 * 0.28, [0, 0], c.i * 2.4, { ease: true, taper: true, off: side * 0.38, bw0: w0, bw1: w1 })}"/>`;
    }
    // name rides along the branch; path reversed where it heads left so text is never upside down
    const fwd = dbez(P, 0.68)[0] >= 0, Q = fwd ? P : [...P].reverse();
    defs += `<path id="b${c.i}" d="M${Q[0]} C${Q[1]} ${Q[2]} ${Q[3]}"/>`;
    // દીકરી's branch: a rose band behind her name (sized and placed in placeBands once names have settled)
    names += `<g data-i="${c.i}">${c.girl ? `<use class="band" href="#b${c.i}" fill="none" stroke="#d9779a" stroke-opacity=".9" stroke-linecap="round" visibility="hidden"/>` : ''}<text class="lbl" dominant-baseline="central" font-size="${Math.round(Math.max(c.d === 1 ? 21 : 17.5, Math.min(26, w1 * 0.6)))}" font-weight="700" fill="${c.name ? '#fff' : '#d8c3a5'}" stroke="${c.girl ? '#7a1f45' : '#2a1608'}" stroke-width="2.6" stroke-linejoin="round" paint-order="stroke"><textPath href="#b${c.i}" data-fwd="${fwd ? 1 : 0}"${c.lt !== undefined ? ' data-pin="1"' : ''} startOffset="${(c.lt !== undefined ? (fwd ? c.lt : 1 - c.lt) * 100 : fwd ? 68 : 32).toFixed(1)}%" text-anchor="middle">${label(c)}</textPath></text>${me ? `<text class="tag" dy="1.15em" dominant-baseline="central" font-size="12" font-weight="700" fill="#ffd84a" stroke="#2a1608" stroke-width="3" stroke-linejoin="round" paint-order="stroke"><textPath href="#b${c.i}" text-anchor="middle">${word(c)}</textPath></text>` : ''}${c.ph ? `<g class="bph">${photoSVG(c.ph, 15, c.girl ? '#fff0f5' : '#fff3dc')}</g>` : ''}</g>`;
  }));
  // Invisible guide lines through the empty parts of the crown, for extra leaves to fill it.
  // No wood is drawn there: a branch without a name would look like a missing person.
  // Own random stream: the same tree always gets the same leaves, with or without cached foliage.
  let dseed = 11; const drnd = () => (dseed = (dseed * 16807) % 2147483647) / 2147483647;
  const woodPts = [[0, 0, jointRadius, 't']], extra = [];
  fan.forEach(c => c.P && [0.25, 0.5, 0.75, 1].forEach(t => { const [x, y] = bez(c.P, t); woodPts.push([x, y, c.w / 2, c.i]); }));
  fan.forEach(c => c.leaf && woodPts.push([...tipOf(c), 3, c.i]));
  const spots = [];
  for (const [f, m] of [[0.3, 4], [0.45, 7], [0.6, 10], [0.75, 13], [0.9, 17]]) for (let k = 0; k < m; k++) { // big trees too: only real gaps pass the distance check below
    const th = (-15 + 210 * (k + 0.5) / m) * DEG; // around the dome, not down into the trunk
    spots.push([ccx + crx * f * Math.cos(th), ccy - cry * f * Math.sin(th)]);
  }
  for (const [tx, ty] of spots) {
    const ang = Math.atan2(-ty, tx) / DEG;
    if ((ang < -25 && ang > -155) || woodPts.some(([x, y]) => Math.hypot(x - tx, y - ty) < 70)) continue;
    let a = null, ad = 1e9; // grow from the nearest wood that is nearer the trunk top
    for (const p of woodPts) { const d = Math.hypot(p[0] - tx, p[1] - ty); if (p[2] >= 8 && Math.hypot(p[0], p[1]) < Math.hypot(tx, ty) * 0.75 && d < ad) { ad = d; a = p; } } // real wood, not a leaf stalk
    if (!a) continue;
    const [ax, ay, ah, b] = a, dx = tx - ax, dy = ty - ay, bow = (drnd() - 0.5) * 0.3;
    const P = [[ax, ay], [ax + dx * 0.3 - dy * bow, ay + dy * 0.3 + dx * bow], [ax + dx * 0.7 + dy * bow / 2, ay + dy * 0.7 - dx * bow / 2], [tx, ty]];
    const w0 = Math.min(Math.max(ah * 1.4, 14), 26), w1 = 5;
    for (const t of [0.33, 0.66, 1]) { const [x, y] = bez(P, t); woodPts.push([x, y, (w0 + (w1 - w0) * t) / 2, b]); }
    extra.push({ P, w0, w1, a: Math.atan2(-(ty - P[2][1]), tx - P[2][0]) });
  }
  const inner = [], ends = [];
  if (buildFoliage) {
    extra.forEach(({ P, w0, w1, a }) => { // leaf bunches along each guide line and at its end (no twigs: no wood to hang from)
      for (let k = 1; k <= 5; k++) {
        const t = k / 5, [bx, by] = bez(P, t), [dx, dy] = dbez(P, t), len = Math.hypot(dx, dy) || 1, half = (w0 + (w1 - w0) * t) / 2;
        samples.push([bx, by, half, true]);
        for (const side of [1, -1]) {
          if (rnd() > 0.85) continue;
          const off = half + 10 + rnd() * 28, rx = bx - dy / len * off * side, ry = by + dx / len * off * side;
          sprouts.push(...rosette(rx, ry, Math.atan2(dy, dx) / DEG + side * 60, 0.1, 150));
        }
      }
      const [x, y] = P[3];
      for (let r = 0; r < 4; r++) {
        const ang = rnd() * 6.283, dist = 15 + Math.sqrt(rnd()) * 48, rx = x + Math.cos(ang) * dist, ry = y + Math.sin(ang) * dist;
        ends.push(...rosette(rx, ry, -a / DEG));
      }
    });
    // fill gaps in the crown, but only within reach of a branch, hung on a twig from it (nothing floats in the air)
    const step = 32; // every family gets the dense crown (owner: more leaves = a healthier tree)
    for (let gy = cy0; gy < cy1; gy += step) for (let gx = cx0; gx < cx1; gx += step) {
      const x = gx + (rnd() - 0.5) * 55, y = gy + (rnd() - 0.5) * 55, ang = Math.atan2(-y, x) / DEG;
      if (!inCrown(x, y, -20) || Math.hypot(x, y) < 120 || (ang < -25 && ang > -155)) continue;
      let best = null, bd = 1e9;
      for (const sm of samples) { const d = Math.hypot(x - sm[0], y - sm[1]) - sm[2]; if (d < bd) { bd = d; best = sm; } }
      if (!best) continue; // fill all of the crown; far bunches just have no twig
      const a2 = Math.atan2(y - best[1], x - best[0]);
      inner.push(...(best[3] || bd > 95 ? [] : [twigTo(best[0] + Math.cos(a2) * best[2] * 0.7, best[1] + Math.sin(a2) * best[2] * 0.7, x, y)]), ...rosette(x, y, a2 / DEG, 0.22)); // twig only from real wood
    }
    // bright bunches at every outer branch end and named leaf, each on a twig from the branch end
    fan.forEach(n => {
      if (n.d < 2 && !n.leaf) return;
      const [x, y] = tipOf(n), R = n.leaf ? 65 : 60;
      for (let r = 0; r < (n.leaf ? 4 : 3); r++) {
        const ang = rnd() * 6.283, dist = 15 + Math.sqrt(rnd()) * R * 0.7, rx = x + Math.cos(ang) * dist, ry = y + Math.sin(ang) * dist;
        ends.push(twigTo(n.x, n.y, rx, ry), ...rosette(rx, ry, -n.a / DEG));
      }
    });
  }
  if (buildFoliage) foliageCache = { key: folKey, scene: fol.concat(inner, sprouts, ends).filter(f => f[0] !== 'leaf' || inCrown(f[1], f[2], 25)), branchSeeds };
  // Repeating SVG bark textures stall Android GPU rasterisation on wide pinch-outs.
  s += `<defs>${defs}<clipPath id="phc" clipPathUnits="objectBoundingBox"><circle cx=".5" cy=".5" r=".5"/></clipPath></defs><g fill="${live || androidZoom ? '#5a3418' : 'url(#barkp)'}">${wood}</g><g data-b="t">${ridges}</g><g fill="#b07a48" opacity=".3">${light}</g><g id="hl" pointer-events="none"></g>${twig}${names}`;

  fan.forEach(n => {
    if (n.d === 0 || !n.leaf) return;
    const noText = live && !liveKeep.has(n); // while dragging, other leaves keep their shape but skip text (fast)
    const la = n.la ?? n.a, [lx, ly] = at(n, LEAF / 2, la), ph = n.ph, fs = Math.min(ph ? 13 : 16, (ph ? 85 : 130) / Math.max(n.name.length + (me ? (n === me ? 5 : relation(n, me).word.length + 3) * 0.8 : 0), 1)) // shrinks only for long names so they stay inside the leaf;
    const g = n.girl; // દીકરી = the same leaf in rose
    s += `<g data-i="${n.i}" transform="translate(${lx} ${ly}) rotate(${-la / DEG}) scale(${LEAF_S})">
      <path d="M-46 0 C-30 -19 10 -24 52 -3 C16 18 -28 17 -46 0Z" transform="translate(${((Math.cos(la) * 2.5 - Math.sin(la) * 3.5) / LEAF_S).toFixed(2)} ${((Math.sin(la) * 2.5 + Math.cos(la) * 3.5) / LEAF_S).toFixed(2)})" fill="#000" fill-opacity=".16"/>
      <path d="M-60 0 L-46 0" stroke="#6b4a22" stroke-width="2.6" fill="none" stroke-linecap="round"/>
      <path d="M-46 0 C-30 -19 10 -24 52 -3 Q2 -4 -46 0Z" fill="url(#${g ? 'pku' : 'lfu'})"/>
      <path d="M-46 0 Q2 -4 52 -3 C16 18 -28 17 -46 0Z" fill="url(#${g ? 'pkd' : 'lfd'})"/>
      <path d="M-46 0 C-30 -19 10 -24 52 -3 C16 18 -28 17 -46 0Z" fill="none" stroke="${g ? '#c76a8a' : '#4f8a2f'}" stroke-opacity=".8" stroke-width="1"/>
      <path d="M-46 0 Q2 -4 52 -3" stroke="${g ? '#d47a98' : '#5f9a3c'}" stroke-width="1.6" fill="none"/>
      <path d="M-32 -1 q7 -5 13 -12 M-32 -1 q7 4 12 10 M-16 -2 q8 -6 15 -14 M-16 -2 q8 5 14 12 M0 -3 q8 -6 14 -13 M0 -3 q8 5 13 11 M16 -3 q7 -5 12 -11 M16 -3 q7 4 11 9 M31 -3 q5 -4 9 -7 M31 -3 q5 3 8 6" stroke="${g ? '#e3a1b8' : '#7fb257'}" stroke-opacity=".5" stroke-width=".8" fill="none"/>
      ${ph ? `<g transform="translate(-30 -1) rotate(${la / DEG})">${photoSVG(ph, 15, g ? '#fff0f5' : '#e8f7d2')}</g>` : ''}
      ${noText ? '' : `<text class="lbl" transform="rotate(${Math.cos(la) < -1e-9 ? 180 : 0})"${ph ? ` x="${Math.cos(la) < -1e-9 ? -12 : 12}"` : ''} text-anchor="middle" dominant-baseline="central" font-size="${fs}" font-weight="700" fill="${g ? '#6e1f3e' : '#1d3d10'}" stroke="${g ? '#fff0f5' : '#e8f7d2'}" stroke-width="4" stroke-linejoin="round" paint-order="stroke">${label(n)}${tag(n, true)}</text>`}</g>`;
  });
  // ancestors written up the trunk, eldest at the bottom
  trunk.forEach((n, k) => {
    s += `<g data-i="${n.i}">${n.ph ? `<g class="tph">${photoSVG(n.ph, 15, '#fff3dc')}</g>` : ''}<text class="lbl" x="0" y="${32 + (trunk.length - 1 - k) * 34}" text-anchor="middle" dominant-baseline="central" font-size="18" font-weight="700" fill="#fff3dc" stroke="#2e1a0b" stroke-width="4" paint-order="stroke">${n.name ? esc(n.name) : '(tap to name)'}${tag(n)}</text></g>`;
  });
  // family title in the top-left sky (click to edit)
  const title = root.title ?? 'રાદડિયા પરિવાર', subtitle = root.subtitle ?? 'Radadiya Parivar';
  if (titleH) s += `<g id="title" style="cursor:pointer"><text x="${minX + 50}" y="${minY + 95}" font-size="72" font-weight="700" fill="#4a2c12" stroke="#fffaf0" stroke-width="6" stroke-linejoin="round" paint-order="stroke">${esc(title)}</text>`
     + (subtitle ? `<text x="${minX + 54}" y="${minY + 140}" font-size="32" font-style="italic" fill="#6b4a22" stroke="#fffaf0" stroke-width="4" paint-order="stroke" letter-spacing="2">${esc(subtitle)}</text>` : '')
     + (root.village ? `<text x="${minX + 54}" y="${minY + (subtitle ? 186 : 142)}" font-size="30" fill="#4a2c12" stroke="#fffaf0" stroke-width="4" paint-order="stroke">🏡 મૂળ ગામ: ${esc(root.village)}</text>` : '')
     + `<path d="M${minX + 54} ${minY + (subtitle ? 162 : 118) + (root.village ? 46 : 0)} h${Math.min(420, 30 + title.length * 34)}" stroke="#7a5a2f" stroke-width="2.5" stroke-linecap="round" opacity=".6"/></g>`;
  // credit under the ground: part of the picture, so it shows on screen, shared links and Print/PDF alike
  s += `<text x="${maxX - 10}" y="${trunkLen + 172}" text-anchor="end" font-size="${Math.min(18, (maxX - minX) / 32).toFixed(1)}" font-style="italic" fill="#6b4a22" opacity=".85">Made with <a href="https://family-tree-creator.pages.dev" target="_blank"><tspan>family-tree-creator.pages.dev</tspan></a> · app by <a href="https://www.linkedin.com/in/ushank-radadiya/" target="_blank"><tspan text-decoration="underline">Ushank Radadiya</tspan></a><a class="privacy" href="/privacy" target="_blank"><tspan> · Privacy</tspan></a></text>`; // clickable on screen and in the PDF; Privacy is screen-only
  s += '<g id="handles"></g></g>';

  svg.setAttribute('width', W); svg.setAttribute('height', H); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.innerHTML = s;
  for (const p of svg.querySelectorAll('.tph')) { const b = p.nextElementSibling.getBBox(); p.setAttribute('transform', `translate(${b.x - 20} ${b.y + b.height / 2})`); } // trunk photo just left of the name
  // Text on a curve is cut off where the curve ends: measure each branch name and slide (or shrink) it to fit fully.
  for (const tp of svg.querySelectorAll('text:not(.tag) > textPath')) {
    const t = tp.parentElement, path = document.getElementById(tp.getAttribute('href').slice(1));
    const len = path.getTotalLength();
    let w = t.getComputedTextLength();
    if (w > len * 0.92) { t.setAttribute('font-size', (parseFloat(t.getAttribute('font-size')) * len * 0.92 / w).toFixed(1)); w = len * 0.92; }
    const want = len * parseFloat(tp.getAttribute('startOffset')) / 100;
    tp.setAttribute('startOffset', Math.min(len - w / 2 - 3, Math.max(w / 2 + 3, want)).toFixed(1));
  }
  declutter();
  for (const t of svg.querySelectorAll('text.tag')) t.firstChild.setAttribute('startOffset', t.previousElementSibling.firstChild.getAttribute('startOffset')); // "view as me" line sits under its name
  for (const u of svg.querySelectorAll('use.band')) { // girl's band: just under her name's length, centred on it (startOffset is in px by now)
    const t = u.nextElementSibling, fs = parseFloat(t.getAttribute('font-size')), cap = fs * 1.45; // band height follows the (final) name size
    const w = Math.max(1, t.getComputedTextLength() + fs * 0.6 - cap); // round caps add half the height at each end
    u.setAttribute('stroke-width', cap.toFixed(1));
    u.setAttribute('stroke-dasharray', `${w.toFixed(1)} 99999`); u.setAttribute('stroke-dashoffset', (w / 2 - parseFloat(t.firstChild.getAttribute('startOffset'))).toFixed(1));
    u.removeAttribute('visibility');
  }
  for (const p of svg.querySelectorAll('.bph')) { // branch person's photo: on his branch, just before his name (after it if there's no room)
    const t = p.parentElement.querySelector('text.lbl'), tp = t.firstChild, path = document.getElementById(tp.getAttribute('href').slice(1));
    const len = path.getTotalLength(), off = parseFloat(tp.getAttribute('startOffset')), half = t.getComputedTextLength() / 2, gap = 15 + 5;
    const at = off - half - gap >= 15 ? off - half - gap : Math.min(len - 15, off + half + gap), q = path.getPointAtLength(at);
    p.setAttribute('transform', `translate(${q.x.toFixed(1)} ${q.y.toFixed(1)})`);
  }
  if (!live) stylePhotos();
  if (!live) paintFoliage(foliageCache.scene, ox, oy);
  // keep the view still when the drawing's extents change (e.g. a branch dragged outward)
  if (prevO) { tx -= (ox - prevO[0]) * z; ty -= (oy - prevO[1]) * z; applyZoom(); }
  prevO = [ox, oy];
  drawHandles(); drawHighlight();
  const wrap = document.getElementById('wrap');
  wrap.style.width = W + 'px'; wrap.style.height = H + 'px'; wrap.style.setProperty('--ar', W / H);
}
function update() {
  const now = ser();
  if (now !== last) { past.push(last); if (past.length > 100) past.shift(); future = []; last = now; }
  save(); saveHist(); render(); syncUndo(); scheduleSync();
}

