let lastTouchActivation = null;
function activateTree(e) {
  // Chrome can synthesize a click after touch; WebKit may omit it after pointerdown.preventDefault.
  // Handle a touch once on pointerup, then ignore its matching synthetic click.
  if (e.type === 'click' && lastTouchActivation &&
      performance.now() - lastTouchActivation.at < 700 &&
      Math.hypot(e.clientX - lastTouchActivation.x, e.clientY - lastTouchActivation.y) < 12) {
    lastTouchActivation = null; e.preventDefault(); if (e.type === 'click') e.stopPropagation(); return;
  }
  if (e.target.closest('#title') && !dragMoved) { if (e.type === 'click') e.stopPropagation(); return openTitle(e.clientX, e.clientY); }
  const g = e.target.closest('[data-i]');
  if (!g || dragMoved) return;
  if (e.type === 'click') e.stopPropagation();
  const n = nodes[+g.dataset.i];
  tapFx(g);
  if (menu.dataset.mode === 'find' && menu.style.display !== 'none') return findTap(n); // Find open: tap = pick
  const now = performance.now();
  if (meNode() === n) {
    if (lastMeTap?.person === n && now - lastMeTap.at < 500) {
      setMe(null); // Two clicks or touch taps on the selected person return to the whole tree.
      return;
    }
    lastMeTap = { person: n, at: now };
  } else lastMeTap = null;
  if (viewKey) return tapPerson(n); // read-only link: tap two people = how they're related
  openMenu(n, e.clientX, e.clientY);
}
svg.addEventListener('click', activateTree);
// A tapped leaf wiggles on its stem (SMIL, additive to its own transform; CSS would replace it); names glow (style.css)
function tapFx(g) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (g.getAttribute('transform')) {
    g.querySelector('animateTransform')?.remove();
    g.insertAdjacentHTML('beforeend', `<animateTransform attributeName="transform" type="rotate" additive="sum" begin="indefinite" dur="1.4s" values="${[0, 6, -4, 2, 0].map(a => a + ' ' + (g.dataset.pivot || '-60 0')).join(';')}" calcMode="spline" keySplines=".4 0 .6 1;.4 0 .6 1;.4 0 .6 1;.4 0 .6 1"/>`);
    g.lastChild.beginElement();
  } else { g.classList.remove('tapped'); void g.getBBox(); g.classList.add('tapped'); setTimeout(() => g.classList.remove("tapped"), 1300); }
}
// Sky follows the time of day: peach morning, orange evening, blue the rest (night was too dull)
function setSky() {
  const d = new Date(), h = d.getHours() + d.getMinutes() / 60;
  document.body.classList.remove('sky-morning', 'sky-evening');
  const k = h >= 5.5 && h < 8.5 ? 'morning' : h >= 17.5 && h < 19.5 ? 'evening' : '';
  if (k) document.body.classList.add('sky-' + k);
}
setSky(); setInterval(setSky, 600000);
scroller.addEventListener('pointerup', e => {
  if (e.pointerType !== 'touch' || dragMoved || pinch) return;
  lastTouchActivation = { x: e.clientX, y: e.clientY, at: performance.now() };
  if (e.target.closest('[data-i], #title')) activateTree(e);
  else { lastMeTap = null; closeMenu(); }
});
scroller.addEventListener('click', e => { if (!e.target.closest('[data-i]')) { lastMeTap = null; closeMenu(); } });

// ---- zoom & pan: GPU transform (no relayout per step), sharp redraw once you stop ----
let tx = 0, ty = 0, settle, flyFrame = 0;
const wrapEl = document.getElementById('wrap');
// Android Chrome otherwise re-rasterises the SVG throughout each pinch.
// Keep that layer stable between gestures too: recycling it causes long GPU stalls.
if (androidZoom) wrapEl.style.willChange = 'transform';
// The tree stays on its own GPU layer, so panning/zooming just moves pixels (no repaint of ~5000 leaves).
// After zooming stops, re-rasterise once at the new scale so it isn't blurry.
let lastZ = z, frame = 0, detailT;
function applyZoom() {
  if (frame) return;
  frame = requestAnimationFrame(() => {
    frame = 0;
    wrapEl.style.transform = `translate(${tx}px, ${ty}px) scale(${z})`;
    svg.classList.toggle('zfar', z < 0.8); // medallion photo style: gold dots when zoomed out
    clearTimeout(detailT); detailT = setTimeout(drawDetail, 450);
    if (z === lastZ) return;
    lastZ = z;
    clearTimeout(settle);
    settle = setTimeout(() => {
      drawHandles();
      if (!mobileMotion) {
        wrapEl.style.willChange = 'auto';
        requestAnimationFrame(() => requestAnimationFrame(() => wrapEl.style.willChange = 'transform'));
      }
    }, 400);
  });
}
function fit() {
  cancelAnimationFrame(flyFrame); flyFrame = 0;
  // the top and bottom bars float over the tree: fit it into the space between them
  const top = document.querySelector('header')?.getBoundingClientRect().bottom || 0;
  const dock = document.querySelector('.dock')?.getBoundingClientRect(), bot = dock?.height ? innerHeight - dock.top + 8 : 0;
  const h = Math.max(100, scroller.clientHeight - top - bot);
  z = Math.min(scroller.clientWidth / W, h / H, 1);
  tx = (scroller.clientWidth - W * z) / 2; ty = top + (h - H * z) / 2;
  applyZoom();
}
function zoomBy(f, mx = scroller.clientWidth / 2, my = scroller.clientHeight / 2) {
  const nz = Math.min(4, Math.max(0.05, z * f));
  tx = mx - (mx - tx) * nz / z; ty = my - (my - ty) * nz / z; z = nz; // keep the point under the cursor fixed
  applyZoom();
}
// wheel: zoom proportional to the scroll amount (trackpads send many tiny deltas), batched per frame
const wheelZoomFactor = delta => Math.exp(-delta * 0.0015);
let wheelAcc = 0, wheelAt = null;
scroller.addEventListener('wheel', e => {
  e.preventDefault();
  const r = scroller.getBoundingClientRect();
  wheelAcc += e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
  if (!wheelAt) requestAnimationFrame(() => {
    zoomBy(wheelZoomFactor(wheelAcc), wheelAt[0], wheelAt[1]);
    wheelAcc = 0; wheelAt = null;
  });
  wheelAt = [e.clientX - r.left, e.clientY - r.top];
}, { passive: false });
let drag = null, dragMoved = false, shapeDrag = null, liveFrame = 0, labelDrag = null;
scroller.addEventListener('dragstart', e => e.preventDefault());
const touches = new Map(); let pinch = null; // pointerId -> [x, y]
const pinchState = () => { const [a, b] = [...touches.values()]; return { d: Math.hypot(a[0] - b[0], a[1] - b[1]), x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }; };
scroller.addEventListener('pointerdown', e => {
  if (e.button !== 0) return;
  cancelAnimationFrame(flyFrame); flyFrame = 0;
  touches.set(e.pointerId, [e.clientX, e.clientY]);
  if (touches.size === 2) { // second finger: pinch-zoom instead of whatever the first finger started
    labelDrag = shapeDrag = drag = null; dragMoved = true; lastMeTap = null;
    dragcover.style.display = 'none';
    pinch = { ...pinchState(), z, tx, ty };
    return;
  }
  e.preventDefault(); // no text selection / native drag of names, which would swallow the mouse moves
  getSelection().removeAllRanges();
  dragMoved = false;
  const lbl = shaping && e.target.closest('[data-i]');
  const tp = lbl && lbl.querySelector('textPath');
  if (tp) { // grab a branch name: it slides along its own branch
    labelDrag = { n: nodes[+lbl.dataset.i], tp, text: tp.parentElement, path: document.getElementById(tp.getAttribute('href').slice(1)), x: e.clientX, y: e.clientY };
    labelDrag.len = labelDrag.path.getTotalLength();
    return;
  }
  const h = shaping && e.target.closest('[data-h]');
  if (h) { // grab a shape handle: j = branch point, b = bend
    const n = nodes[+h.dataset.h.slice(1)], bend = h.dataset.h[0] === 'b';
    liveKeep = new Set(all(n));
    shapeDrag = { n, bend, x: e.clientX, y: e.clientY, a: bend ? [n.bx || 0, n.by || 0] : [n.ox || 0, n.oy || 0] };
    return;
  }
  drag = { x: e.clientX, y: e.clientY, tx, ty };
});
addEventListener('pointermove', e => {
  if (touches.has(e.pointerId)) touches.set(e.pointerId, [e.clientX, e.clientY]);
  if (pinch) {
    if (touches.size < 2) return;
    const s = pinchState(), r = scroller.getBoundingClientRect(), nz = Math.min(4, Math.max(0.05, pinch.z * s.d / pinch.d));
    const mx = pinch.x - r.left, my = pinch.y - r.top; // pinch centre at the start, follows the fingers
    tx = s.x - r.left - (mx - pinch.tx) * nz / pinch.z; ty = s.y - r.top - (my - pinch.ty) * nz / pinch.z; z = nz;
    return applyZoom();
  }
  const g = shapeDrag || drag || labelDrag;
  if (!g) return;
  if (!dragMoved && Math.abs(e.clientX - g.x) + Math.abs(e.clientY - g.y) > 4) {
    dragMoved = true; lastMeTap = null; dragcover.style.display = 'block';
    if (shapeDrag) folc.style.opacity = '.35'; // leaves catch up on release
  }
  if (labelDrag) {
    if (!dragMoved) return;
    // nearest point on the branch curve to the mouse (in the curve's own coordinates)
    const { n, tp, text, path, len } = labelDrag, m = text.getScreenCTM().inverse(), q = new DOMPoint(e.clientX, e.clientY).matrixTransform(m);
    let best = 0, bd = Infinity;
    for (let k = 0; k <= 80; k++) { const p = path.getPointAtLength(len * k / 80), d = (p.x - q.x) ** 2 + (p.y - q.y) ** 2; if (d < bd) { bd = d; best = k / 80; } }
    const w = text.getComputedTextLength(), at = Math.min(len - w / 2 - 3, Math.max(w / 2 + 3, best * len));
    tp.setAttribute('startOffset', at.toFixed(1)); // live, no full redraw needed
    n.lt = +(tp.dataset.fwd === '1' ? at / len : 1 - at / len).toFixed(3);
    return;
  }
  if (shapeDrag) {
    if (!dragMoved) return;
    const { n, bend, a } = shapeDrag, dx = (e.clientX - g.x) / z, dy = (e.clientY - g.y) / z;
    if (bend) { n.bx = a[0] + dx; n.by = a[1] + dy; } else { n.ox = a[0] + dx; n.oy = a[1] + dy; }
    if (!liveFrame) liveFrame = requestAnimationFrame(() => { liveFrame = 0; live = true; render(); live = false; });
    return;
  }
  tx = drag.tx + e.clientX - drag.x; ty = drag.ty + e.clientY - drag.y;
  applyZoom();
});
const pointerEnd = e => {
  touches.delete(e.pointerId);
  if (pinch) { if (!touches.size) pinch = null; return; }
  if (shapeDrag && dragMoved) {
    cancelAnimationFrame(liveFrame); liveFrame = 0;
    for (const k of ['ox', 'oy', 'bx', 'by']) if (Math.abs(shapeDrag.n[k] || 0) < 0.5) delete shapeDrag.n[k];
    folc.style.opacity = '';
    update(); // saves, adds an Undo step, repaints leaves
  }
  if (labelDrag && dragMoved) update(); // saves the name's spot + Undo step
  labelDrag = null; shapeDrag = null; drag = null; dragcover.style.display = 'none';
};
addEventListener('pointerup', pointerEnd);
addEventListener('pointercancel', pointerEnd);

// ---- shape mode: yellow dot = move a branch point (everyone below follows), white dot = bend the branch ----
function drawHandles() {
  const g = document.getElementById('handles');
  if (!g) return;
  if (!shaping) { g.innerHTML = ''; return; }
  const r = 9 / z, sw = 2 / z; // constant size on screen
  // bend dot: first spot along the branch that isn't on top of any name
  const cubic = (P, t) => { const u = 1 - t; return [0, 1].map(k => u*u*u*P[0][k] + 3*u*u*t*P[1][k] + 3*u*t*t*P[2][k] + t*t*t*P[3][k]); };
  const letters = [];
  for (const tp of svg.querySelectorAll('textPath')) {
    const t = tp.parentElement, fs = parseFloat(t.getAttribute('font-size'));
    for (let i = 0; i < t.getNumberOfChars(); i++) { try { const a = t.getStartPositionOfChar(i); letters.push([a.x, a.y, fs]); } catch { /* off path */ } }
  }
  for (const n of nodes) {
    if (!n.fan || !n.P) continue;
    const free = ([x, y]) => !letters.some(([lx, ly, fs]) => Math.hypot(lx - x, ly - y) < fs + r);
    [n.mx, n.my] = [0.25, 0.12, 0.4, 0.88, 0.55, 0.06].map(tt => cubic(n.P, tt)).find(free) || cubic(n.P, 0.1);
  }
  let h = '';
  for (const n of nodes) if (n.fan && n.d > 0) h += `<circle data-h="b${n.i}" cx="${n.mx}" cy="${n.my}" r="${r * 0.75}" fill="#fff" stroke="#4a2c12" stroke-width="${sw}"><title>Drag to bend</title></circle>`;
  for (const n of nodes) if (n.fan && n.d > 0) h += `<circle data-h="j${n.i}" cx="${n.x}" cy="${n.y}" r="${r}" fill="#ffc933" stroke="#4a2c12" stroke-width="${sw}"><title>Drag to move ${esc(n.name || 'branch')}</title></circle>`;
  g.innerHTML = h;
}
function toggleShape() {
  shaping = !shaping;
  document.getElementById('shapeBtn').classList.toggle('on', shaping);
  svg.classList.toggle('shaping', shaping);
  document.getElementById('resetShapes').hidden = document.getElementById('shapeDone').hidden = !shaping;
  const hint = document.getElementById('hint');
  hint.hidden = !shaping;
  hint.innerHTML = '✋ પીળું ટપકું ખેંચો: ડાળી ખસે · સફેદ ટપકું: ડાળી વળે · નામ ખેંચો: ડાળી પર સરકે';
  drawHandles();
}
function resetShapes() {
  for (const n of nodes) for (const k of ['ox', 'oy', 'bx', 'by', 'lt']) delete n[k];
  update();
}


