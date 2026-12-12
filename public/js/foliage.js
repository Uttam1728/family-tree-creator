
// The bark tile, drawn at any size with the same strokes (the 3D view draws it bigger for sharp bark up close).
function barkCanvas(S = 256) {
  const k = S / 256, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'); g.fillStyle = '#5a3418'; g.fillRect(0, 0, S, S);
  g.scale(k, k);
  let sd = 11; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 1400; i++) {
    const x = r() * 256, y = r() * 256, l = 4 + r() * 22, dx = (r() - 0.5) * 4, dark = r() < 0.6;
    g.strokeStyle = dark ? `rgba(30,15,5,${0.15 + r() * 0.3})` : `rgba(150,100,60,${0.1 + r() * 0.25})`;
    g.lineWidth = 0.6 + r() * 1.8;
    for (const [ox, oy] of [[0, 0], [-256, 0], [0, -256], [-256, -256]]) { // draw wrapped copies so the tile is seamless
      g.beginPath(); g.moveTo(x + ox, y + oy); g.lineTo(x + ox + dx, y + oy + l); g.stroke();
    }
  }
  return c;
}
const BARK = barkCanvas().toDataURL('image/jpeg', 0.72);

const FOL_DEFS = `<radialGradient id="shade"><stop offset="0" stop-color="#173f15" stop-opacity=".16"/><stop offset="1" stop-color="#173f15" stop-opacity="0"/></radialGradient>
    <radialGradient id="mass"><stop offset="0" stop-color="#3f7f2f" stop-opacity=".35"/><stop offset=".75" stop-color="#4d8f37" stop-opacity=".25"/><stop offset="1" stop-color="#4d8f37" stop-opacity="0"/></radialGradient>
    <g id="ml"><path d="M0 0 C8 -6 22 -7 34 0 C22 5 8 5 0 0Z"/><path d="M0 0 C8 -6 22 -7 34 0Z" fill="#fff" fill-opacity=".14"/><path d="M1 0 L33 0" stroke="#000" stroke-opacity=".2" stroke-width=".7"/></g>`;

// Draw decorative leaves directly: no temporary SVG document with thousands of <use> clones.
// Keep family names as SVG text so phone backgrounds can use a smaller bitmap.
let folToken = 0, live = false, liveKeep = new Set(), prevO = null, shaping = false;
let treeReady = false;
let thumbT = 0;
const painted = () => {
  if (!treeReady) return;
  document.getElementById('loader').classList.add('done');
  if (viewKey) return;
  try { const o = readStored('treeOpened', {}); o[currentTreeId] = Date.now(); localStorage.setItem('treeOpened', JSON.stringify(o)); } catch {} // homepage "last opened"
  clearTimeout(thumbT); thumbT = setTimeout(saveThumb, 600); // editor: refresh this tree's homepage picture
};
// A small picture of each of your trees (localStorage treeThumbs {treeId: jpeg}), shown on the homepage list — also for
// trees never shared as a link, which have no picture on the server.
// 🏠: save this tree's picture first (max ~1.5 s), so the homepage shows it.
async function goHome() { if (!viewKey && treeReady) await Promise.race([saveThumb(), new Promise(r => setTimeout(r, 1500))]); location.href = '/'; }
async function saveThumb() {
  if (growing || document.hidden) return;
  try {
    const id = currentTreeId, img = new Image(); img.src = await snapshot(); await img.decode();
    const c = document.createElement('canvas'); c.width = 480; c.height = 252; c.getContext('2d').drawImage(img, 0, 0, 480, 252);
    const keep = new Set(readTrees().trees.map(t => t.id));
    const thumbs = Object.fromEntries(Object.entries(readStored('treeThumbs', {})).filter(([k]) => keep.has(k) || k === id));
    thumbs[id] = c.toDataURL('image/jpeg', 0.72);
    localStorage.setItem('treeThumbs', JSON.stringify(thumbs));
  } catch {} // ponytail: no space left = no picture; the homepage falls back to the link's picture or 🌳
}
setTimeout(() => { treeReady = true; painted(); }, 10000);
let lastFol = null, foliageCache = null, folPaint = null;
const mangoOutline = new Path2D('M0 0 C8 -6 22 -7 34 0 C22 5 8 5 0 0Z');
const mangoLight = new Path2D('M0 0 C8 -6 22 -7 34 0Z');
const mangoVein = new Path2D('M1 0 L33 0');
function drawFol(g, item) {
  const [type, ...a] = item;
  g.save();
  if (type === 'leaf') {
    const [x, y, angle, scale, color] = a;
    g.translate(x, y); g.rotate(angle); g.scale(scale, scale);
    g.fillStyle = color; g.fill(mangoOutline);
    g.fillStyle = 'rgba(255,255,255,.14)'; g.fill(mangoLight);
    g.strokeStyle = 'rgba(0,0,0,.2)'; g.lineWidth = .7; g.stroke(mangoVein);
  } else if (type === 'twig') {
    const [x, y, mx, my, tx2, ty2, width] = a;
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(mx, my, tx2, ty2);
    g.strokeStyle = '#5a3418'; g.lineWidth = width; g.lineCap = 'round'; g.stroke();
  } else {
    const [x, y, rx, ry = rx] = a;
    g.translate(x, y); g.scale(rx, ry);
    const shade = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    if (type === 'mass') {
      shade.addColorStop(0, 'rgba(63,127,47,.35)');
      shade.addColorStop(.75, 'rgba(77,143,55,.25)');
      shade.addColorStop(1, 'rgba(77,143,55,0)');
    } else {
      shade.addColorStop(0, 'rgba(23,63,21,.16)');
      shade.addColorStop(1, 'rgba(23,63,21,0)');
    }
    g.fillStyle = shade; g.beginPath(); g.arc(0, 0, 1, 0, Math.PI * 2); g.fill();
  }
  g.restore();
}
// Zoomed in past the leaves' painted sharpness: redraw just the visible part at screen sharpness (#folz, inside #wrap
// so it pans with the tree). Cheap: one screen of pixels, leaves outside it skipped.
let folBaseK = 1;
function hideDetail() { const d = document.getElementById('folz'); if (d) d.hidden = true; const c = document.getElementById('folc'); if (c) c.style.clipPath = ''; }
function drawDetail() {
  const d = document.getElementById('folz'), dpr = devicePixelRatio || 1, s = z * dpr;
  if (!d || !lastFol || growing || s <= folBaseK * 1.15) return hideDetail();
  const [scene, ox, oy] = lastFol, m = 0.25; // draw a quarter screen extra on each side for small pans
  const vw = scroller.clientWidth / z, vh = scroller.clientHeight / z;
  const rx = Math.max(0, -tx / z - vw * m), ry = Math.max(0, -ty / z - vh * m);
  const rw = Math.min(W - rx, vw * (1 + 2 * m)), rh = Math.min(H - ry, vh * (1 + 2 * m));
  if (rw <= 0 || rh <= 0) return hideDetail();
  const k = Math.min(s, 4096 / rw, 4096 / rh);
  d.width = Math.ceil(rw * k); d.height = Math.ceil(rh * k);
  Object.assign(d.style, { left: rx + 'px', top: ry + 'px', width: rw + 'px', height: rh + 'px' });
  const g = d.getContext('2d'), pad = 160;
  g.setTransform(k, 0, 0, k, (ox - rx) * k, (oy - ry) * k);
  for (const it of scene) {
    const x = it[1] + ox, y = it[2] + oy;
    if (x < rx - pad || x > rx + rw + pad || y < ry - pad || y > ry + rh + pad) continue;
    drawFol(g, it);
  }
  const base = document.getElementById('folc');
  d.style.opacity = getComputedStyle(base).opacity;
  base.style.clipPath = `path(evenodd, "M0 0H${W}V${H}H0Z M${rx} ${ry}h${rw}v${rh}h${-rw}Z")`; // don't double the soft shading under the sharp patch
  d.hidden = false;
}
function paintFoliage(scene, ox, oy, sharp = 0) {
  lastFol = [scene, ox, oy]; hideDetail();
  const c = document.getElementById('folc');
  c.style.width = W + 'px'; c.style.height = H + 'px';
  if (!scene.length) { ++folToken; folPaint = null; c.width = c.height = 0; painted(); return Promise.resolve(); }
  const phone = matchMedia('(pointer: coarse)').matches || innerWidth <= 700;
  const budget = phone ? 4e6 : 16e6;
  const k = sharp || Math.min(phone ? 1 : 2, Math.sqrt(budget / (W * H)), 8192 / W, 8192 / H);
  const cw = Math.max(1, Math.floor(W * k)), ch = Math.max(1, Math.floor(H * k));
  folBaseK = k;
  if (folPaint && folPaint.scene === scene && folPaint.ox === ox && folPaint.oy === oy &&
      folPaint.cw === cw && folPaint.ch === ch && folPaint.w === W && folPaint.h === H) {
    const cached = folPaint;
    return cached.ready.then(() => { if (folPaint === cached) painted(); });
  }
  const token = ++folToken, w = W, h = H;
  const entry = folPaint = { scene, ox, oy, cw, ch, w, h, ready: null };
  entry.ready = (async () => {
    c.width = cw; c.height = ch;
    const g = c.getContext('2d');
    const sx = cw / w, sy = ch / h;
    const baseTransform = () => g.setTransform(sx, 0, 0, sy, ox * sx, oy * sy);
    baseTransform();
    let until = performance.now() + 8;
    for (let i = 0; i < scene.length; i++) {
      if (token !== folToken) return;
      drawFol(g, scene[i]);
      // Give touch input and the loader a turn on slower CPUs; abandon obsolete edits.
      if (i % 64 === 63 && performance.now() >= until) {
        await new Promise(resolve => setTimeout(resolve, 0));
        until = performance.now() + 8;
      }
    }
    if (token === folToken) painted();
  })();
  return entry.ready;
}

// Names at busy forks can sit on top of each other. Treat each name as a chain of letter positions; when two
// chains come too close, slide one further along its branch into free space, or shrink it a little if there's no room.
function declutter() {
  const labels = [...svg.querySelectorAll('text:not(.tag) > textPath')].map(tp => {
    const t = tp.parentElement;
    return { tp, t, len: document.getElementById(tp.getAttribute('href').slice(1)).getTotalLength() };
  });
  const measure = L => {
    L.fs = parseFloat(L.t.getAttribute('font-size')); L.w = L.t.getComputedTextLength(); L.off = parseFloat(L.tp.getAttribute('startOffset'));
    L.pts = [];
    for (let i = 0, n = L.t.getNumberOfChars(); i < n; i++) {
      try { const a = L.t.getStartPositionOfChar(i), b = L.t.getEndPositionOfChar(i); L.pts.push([a.x, a.y], [(a.x + b.x) / 2, (a.y + b.y) / 2]); } catch { /* glyph not on path */ }
    }
    const xs = L.pts.map(p => p[0]), ys = L.pts.map(p => p[1]);
    L.box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  };
  const clash = (A, B) => {
    const gap = (A.fs + B.fs) * 0.5;
    if (A.box[0] > B.box[2] + gap || B.box[0] > A.box[2] + gap || A.box[1] > B.box[3] + gap || B.box[1] > A.box[3] + gap) return false;
    for (const p of A.pts) for (const q of B.pts) if (Math.hypot(p[0] - q[0], p[1] - q[1]) < gap) return true;
    return false;
  };
  labels.forEach(measure);
  for (let pass = 0; pass < 5; pass++) {
    let changed = false;
    for (let i = 0; i < labels.length; i++) for (let j = i + 1; j < labels.length; j++) {
      const A = labels[i], B = labels[j];
      if (!A.pts.length || !B.pts.length || !clash(A, B)) continue;
      const room = L => L.len - L.w / 2 - 3 - L.off; // free path left toward the outer end
      const pinA = A.tp.dataset.pin, pinB = B.tp.dataset.pin;
      if (pinA && pinB) continue;
      const M = pinA ? B : pinB ? A : room(A) >= room(B) ? A : B;
      if (room(M) > M.fs * 0.6) {
        M.tp.setAttribute('startOffset', (M.off + Math.min(room(M), M.fs * 1.5)).toFixed(1));
      } else {
        const S = pinA ? B : pinB ? A : A.fs >= B.fs ? A : B;
        if (S.fs < 11) continue; // don't go unreadably small
        S.t.setAttribute('font-size', (S.fs * 0.88).toFixed(1));
        S.w = S.t.getComputedTextLength();
        S.tp.setAttribute('startOffset', Math.min(S.len - S.w / 2 - 3, Math.max(S.w / 2 + 3, S.off)).toFixed(1));
      }
      measure(A); measure(B); changed = true;
    }
    if (!changed) break;
  }
}

let geo = null; // drawing geometry kept for search highlight, fly-to and the grow animation
// "View as me": every name tagged with what *you* call him (only while the page is open).
let mePick = null, lastMeTap = null;
const meNode = () => mePick && nodes.includes(mePick) ? mePick : null;
function setMe(n) {
  const wholeTree = !n || z < 0.6;
  mePick = n; lastMeTap = null; closeMenu(); if (hl) clearRel(); render();
  if (wholeTree) return fit(); // Keep the whole family visible when selecting from the full-tree view.
  // already zoomed in: keep the zoom; only bring you into view if you're off screen
  const r = scroller.getBoundingClientRect(), [x, y] = spot(n), sx = tx + (x + geo.ox) * z, sy = ty + (y + geo.oy) * z;
  if (sx < 40 || sy < 40 || sx > r.width - 40 || sy > r.height - 40) flyTo([spot(n)], true);
}
// Re-dress the small photo circles in the admin's chosen style (root.ps). Runs after each full drawing; on screen,
// .ps-far / .ps-near / .ps-hidename follow the zoom (#svg.zfar, set in applyZoom); print and the share picture use the near look.
function stylePhotos() {
  const ps = root.ps; if (!ps || ps === 'circle') return;
  const groups = [...svg.querySelectorAll('image')].filter(i => i.getAttribute('href')?.startsWith('/api/photo/')).map(i => i.parentElement);
  if (!groups.length) return;
  svg.querySelector('defs').insertAdjacentHTML('beforeend', PS_DEFS);
  const toRoot = e => svg.getScreenCTM().inverse().multiply(e.getScreenCTM());
  const pt = (e, x, y) => { const p = svg.createSVGPoint(); p.x = x; p.y = y; return p.matrixTransform(toRoot(e)); };
  const layer = document.createElementNS('http://www.w3.org/2000/svg', 'g'); svg.append(layer);
  const img = (h, x, y, w, hh, clip) => `<image href="${h}" x="${x}" y="${y}" width="${w}" height="${hh}" preserveAspectRatio="xMidYMid slice"${clip ? ` clip-path="url(#${clip})"` : ''}/>`;
  const ribbon = (x, y, name) => { const w = [...name].length * 6.2 + 8;
    return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})" filter="url(#pssh)"><path d="M${-w / 2 - 7} -8L${w / 2 + 7} -8L${w / 2 + 1} 0L${w / 2 + 7} 8L${-w / 2 - 7} 8L${-w / 2 - 1} 0Z" fill="#7a2e12"/><path d="M${-w / 2} -9.5H${w / 2}V9.5H${-w / 2}Z" fill="#a3431a"/><text text-anchor="middle" dominant-baseline="central" font-size="10.5" font-weight="700" fill="#fff6e3">${esc(name)}</text></g>`; };
  const frame = {
    big: h => `<g transform="scale(1.7)" filter="url(#pssh)"><circle r="16" fill="#fff"/>${img(h, -14.5, -14.5, 29, 29, 'phc')}</g>`,
    square: h => `<g filter="url(#pssh)"><rect x="-17" y="-17" width="34" height="34" rx="8" fill="#fff3dc"/>${img(h, -14.5, -14.5, 29, 29, 'pssq')}</g>`,
    polaroid: h => `<g transform="rotate(-6)" filter="url(#pssh)"><rect x="-18" y="-17" width="36" height="43" rx="1.5" fill="#fffdf6"/>${img(h, -15, -14, 30, 30)}<path d="M-9 21.5h18" stroke="#c9b9a0" stroke-linecap="round"/></g>`,
    wood: h => `<g filter="url(#pssh)"><rect x="-19" y="-19" width="38" height="38" rx="2.5" fill="#6b3e1e" stroke="#3d220e"/><rect x="-15.5" y="-15.5" width="31" height="31" fill="#d9b36c"/>${img(h, -14.5, -14.5, 29, 29)}</g>`,
    stamp: h => `<g filter="url(#pssh)"><rect x="-18" y="-18" width="36" height="36" fill="#fffdf6" stroke="#fffdf6" stroke-width="3" stroke-dasharray="2.2 2.2"/>${img(h, -14.5, -14.5, 29, 29)}<rect x="-14.5" y="-14.5" width="29" height="29" fill="none" stroke="#d6c7ad" stroke-width=".8"/></g>`,
    leafframe: h => `<g transform="rotate(-18)" filter="url(#pssh)"><path d="M0 -24C14 -13 14 13 0 24C-14 13 -14 -13 0 -24Z" fill="#e8f7d2"/>${img(h, -12.5, -22, 25, 44, 'psleaf')}<path d="M0 -24C14 -13 14 13 0 24C-14 13 -14 -13 0 -24Z" fill="none" stroke="#4c8a2c" stroke-width="2"/></g>`,
    badge: () => `<circle r="8" fill="#fff" stroke="#2f6b1f" stroke-width="2"/><path d="M-4 -1.5h1.6l1-1.6h2.8l1 1.6H4v4.6h-8z" fill="#2f6b1f"/><circle cy=".8" r="1.4" fill="#fff"/>`,
  };
  for (const g of groups) {
    try {
      const h = g.querySelector('image').getAttribute('href'), box = g.closest('[data-i]'), n = box && nodes.find(p => p.i === +box.dataset.i);
      const name = box?.querySelector('text.lbl') || g.nextElementSibling; // trunk: the name follows its photo
      if (frame[ps]) { g.innerHTML = frame[ps](h); continue; }
      if (ps === 'photoleaf') {
        if (!n?.leaf) { const c = g.querySelectorAll('circle'); c[c.length - 1].setAttribute('stroke', '#5a3418'); c[c.length - 1].setAttribute('stroke-width', '3'); continue; }
        const rot = (g.getAttribute('transform').match(/rotate\(([-\d.]+)\)/) || [0, 0])[1], flip = /rotate\(180\)/.test(name.getAttribute('transform') || '');
        g.outerHTML = `<g clip-path="url(#pslc)"><g mask="url(#psmask)">${img(h, 2, -25, 46, 46).replace('<image', `<image transform="rotate(${rot} 25 -2)"`)}</g></g><path d="M-46 0 C-30 -19 10 -24 52 -3 C16 18 -28 17 -46 0Z" fill="none" stroke="#4f8a2f" stroke-width="1.4"/>`;
        name.setAttribute('x', flip ? 26 : -24); name.setAttribute('font-size', Math.min(parseFloat(name.getAttribute('font-size')), 12));
        continue;
      }
      // the rest sit on top, at the person's place: middle of the leaf, or the middle of the name
      let a;
      if (n?.leaf) { const o = box.querySelectorAll('path')[2], b = o.getBBox(); a = pt(o, b.x + b.width / 2, b.y + b.height / 2); }
      else { const k = Math.floor(name.getNumberOfChars() / 2), c = name.getStartPositionOfChar(k); a = pt(name, c.x, c.y); }
      const who = n?.name || name.textContent.trim();
      g.remove();
      if (ps === 'medal') {
        name.classList.add('ps-hidename');
        layer.insertAdjacentHTML('beforeend', `<circle class="ps-far" cx="${a.x.toFixed(1)}" cy="${(a.y - (n?.leaf ? 0 : 12)).toFixed(1)}" r="8" fill="#f2c94c" stroke="#fff" stroke-width="2.4"/>`
          + `<g class="ps-near"><g transform="translate(${a.x.toFixed(1)} ${a.y.toFixed(1)})"><g filter="url(#pssh)"><circle r="21" fill="#fff6e3"/>${img(h, -18, -18, 36, 36, 'phc')}</g><circle r="19.5" fill="none" stroke="url(#psgold)" stroke-width="2.4"/></g>${ribbon(a.x, a.y + 24, who)}</g>`);
      } else if (ps === 'hang') {
        if (!n?.leaf) name.setAttribute('visibility', 'hidden'); // the plate carries his name
        const y0 = a.y + (n?.leaf ? 6 : 0), w = [...who].length * 6.2 + 8;
        layer.insertAdjacentHTML('beforeend', `<g><path d="M${a.x} ${y0}L${a.x - 13} ${y0 + 20}M${a.x} ${y0}L${a.x + 13} ${y0 + 20}" stroke="#c9a46a" stroke-width="1.1"/><circle cx="${a.x}" cy="${y0}" r="2" fill="#6b4a22"/><g transform="translate(${a.x} ${y0 + 39})" filter="url(#pssh)"><rect x="-19" y="-19" width="38" height="38" rx="2" fill="#6b3e1e" stroke="#3d220e"/><rect x="-15.5" y="-15.5" width="31" height="31" fill="#e9d2a0"/>${img(h, -14.5, -14.5, 29, 29)}<rect x="${-w / 2 - 3}" y="21" width="${w + 6}" height="15" rx="2" fill="#f3e3c3" stroke="#8a6a4a" stroke-width=".8"/><text y="28.8" text-anchor="middle" dominant-baseline="central" font-size="10" font-weight="700" fill="#4a2c12">${esc(who)}</text></g></g>`);
      } else if (ps === 'locket') {
        layer.insertAdjacentHTML('beforeend', `<g transform="translate(${a.x.toFixed(1)} ${a.y.toFixed(1)})"><path d="M0 0L0 24" stroke="#d4af37" stroke-width="1.6"/><circle r="2.6" fill="#d4af37"/><g transform="translate(0 46)" filter="url(#pssh)"><circle r="23" fill="#f3e3b5"/>${img(h, -21, -21, 42, 42, 'phc')}<circle r="22" fill="none" stroke="#d4af37" stroke-width="3"/></g></g>`);
      }
    } catch { /* leave that photo as a small circle */ }
  }
}
const MIN_PARENT_WIDTH_GAP = 5;
const branchWidthAt = (start, end, t) => end + (start - end) * (1 - t) ** 2.2;

