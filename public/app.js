// Fan geometry: branches spread from the trunk top, from A0° (left, a bit below horizon) over the top to A1° (right).
const R0 = 200, RING = 110, LEAF_S = 1.2, LEAF = 92 * LEAF_S, A0 = 200, A1 = -20, DEG = Math.PI / 180;
const fresh = () => ({ name: '', leaf: false, children: [] });
// Photo + age. person.ph = photo id (R2, /api/photo/<id>); person.born = birth year, worked out from the age the admin types, so the age grows by itself.
const PH = /^[a-z0-9]{10}$/, photoURL = ph => `/api/photo/${ph}`, thisYear = new Date().getFullYear();
const ageOf = n => n.born ? thisYear - n.born : null;
const photoSVG = (ph, r, ring) => `<circle r="${r}" fill="#d8c3a5"/><image href="${photoURL(ph)}" x="${-r}" y="${-r}" width="${2 * r}" height="${2 * r}" preserveAspectRatio="xMidYMid slice" clip-path="url(#phc)"/><circle r="${r}" fill="none" stroke="${ring}" stroke-width="2.5"/>`;
// Photo style for the whole tree (root.ps, admin picks it in the title box). The drawing always makes small circles; stylePhotos() re-dresses them.
const PHOTO_STYLES = [['circle', 'Small circle'], ['big', 'Big circle'], ['square', 'Rounded square'], ['polaroid', 'Polaroid'], ['wood', 'Wooden frame'], ['stamp', 'Stamp'],
  ['leafframe', 'Leaf-shaped frame'], ['medal', 'Medallion + name ribbon (dots when zoomed out)'], ['photoleaf', 'Photo inside the leaf'], ['hang', 'Hanging frame + name plate'],
  ['locket', 'Gold locket'], ['badge', 'Camera badge (photo opens on tap)']];
const PS_DEFS = `<filter id="pssh" x="-40%" y="-40%" width="180%" height="190%"><feDropShadow dx="0" dy="1.5" stdDeviation="1.6" flood-color="#2a1608" flood-opacity=".45"/></filter>
  <clipPath id="pssq" clipPathUnits="objectBoundingBox"><rect width="1" height="1" rx=".2"/></clipPath>
  <clipPath id="psleaf" clipPathUnits="objectBoundingBox"><path d="M.5 0C.86 .22 .86 .78 .5 1C.14 .78 .14 .22 .5 0Z"/></clipPath>
  <clipPath id="pslc"><path d="M-46 0 C-30 -19 10 -24 52 -3 C16 18 -28 17 -46 0Z"/></clipPath>
  <linearGradient id="psfade" x1="-46" x2="52" y1="0" y2="0" gradientUnits="userSpaceOnUse"><stop offset=".28" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff"/></linearGradient>
  <mask id="psmask" maskUnits="userSpaceOnUse" x="-60" y="-30" width="120" height="60"><rect x="-60" y="-30" width="120" height="60" fill="url(#psfade)"/></mask>
  <linearGradient id="psgold" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#f6d77a"/><stop offset="1" stop-color="#b8862b"/></linearGradient>`;
const guNum = x => String(x).replace(/\d/g, d => '૦૧૨૩૪૫૬૭૮૯'[d]);
// A small fictional family for first visits and the Sample tree button.
const SAMPLE = {"name":"હરિબાપા","leaf":false,"children":[{"name":"રમેશભાઈ","leaf":false,"children":[{"name":"મહેશભાઈ","leaf":false,"children":[{"name":"નિરવ","leaf":false,"children":[{"name":"કૃશ","leaf":true,"children":[]}]},{"name":"આરવ","leaf":false,"children":[{"name":"વેદ","leaf":true,"children":[]}]}]},{"name":"સુરેશભાઈ","leaf":false,"children":[{"name":"જય","leaf":false,"children":[{"name":"અંશ","leaf":true,"children":[]}]},{"name":"દેવ","leaf":false,"children":[{"name":"નીલ","leaf":true,"children":[]}]}]},{"name":"દિનેશભાઈ","leaf":false,"children":[{"name":"યશ","leaf":false,"children":[{"name":"ઓમ","leaf":true,"children":[]}]},{"name":"ધ્રુવ","leaf":false,"children":[{"name":"ઈશાન","leaf":true,"children":[]}]}]}]}],"title":"મારો પરિવાર","subtitle":"Sample family"};
const sample = () => structuredClone(SAMPLE);
// Shared link /s/<key>: read-only view of someone's tree, loaded from the server; never touches this browser's own tree.
const viewKey = location.pathname.match(/^\/s\/([a-z0-9-]{3,30})\/?$/)?.[1];
if (viewKey) document.body.classList.add('view');
// iPhone home-screen icons added before the manifest had start_url remember the page they were added from; iPhone never
// updates them. Send such a launch to the homepage (lists all your trees). iPhone only (navigator.standalone): there a
// link never opens inside the app, so a fresh app session = an icon tap. Android/computers follow start_url (/?app),
// and links opened inside the installed app must stay on the tree that was tapped.
if (navigator.standalone && !sessionStorage.getItem('appHome')) {
  sessionStorage.setItem('appHome', '1'); location.replace('/?app');
}
// ?embed: the live demo inside the homepage (desktop sidebar) — not remembered as "seen", links open the whole window.
const embed = new URLSearchParams(location.search).has('embed');
if (embed) { document.body.classList.add('embed'); addEventListener('click', e => { const a = e.target.closest('a[href]'); if (a) a.target = '_top'; }, true); }
// Private edit link /e/<key>#<secret>: loads that online tree here for editing (the secret never leaves the # part).
const editKey = location.pathname.match(/^\/e\/([a-z0-9-]{3,30})\/?$/)?.[1];
const editSecret = decodeURIComponent(location.hash.slice(1)) || (editKey && JSON.parse(localStorage.getItem('shareSecrets') || '{}')[editKey]) || ''; // reload of /e/<key> on this device
// Shared trees come from other people: keep only plain names/flags/numbers (shape numbers go straight into the SVG).
const clean = t => {
  const n = { name: String(t?.name ?? ''), leaf: !!t?.leaf, children: (Array.isArray(t?.children) ? t.children : []).map(clean) };
  if (t?.girl === true) n.girl = true; // દીકરી (rose leaf / rose band); absent = boy
  if (Number.isInteger(t?.born) && t.born > 1800 && t.born <= thisYear) n.born = t.born;
  if (PH.test(t?.ph)) n.ph = t.ph;
  for (const k of ['ox', 'oy', 'bx', 'by', 'lt']) if (Number.isFinite(t?.[k])) n[k] = t[k];
  for (const k of ['title', 'subtitle', 'village']) if (typeof t?.[k] === 'string') n[k] = t[k];
  if (PHOTO_STYLES.some(([k]) => k === t?.ps)) n.ps = t.ps;
  return n;
};
// The catalogue owns each tree and its link; legacy keys mirror the open tree.
const readStored = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key) || 'null') ?? fallback; } catch { return fallback; } };
const readTrees = () => {
  const value = readStored('familyTrees', null);
  return value?.version === 1 && Array.isArray(value.trees) ? value : { version: 1, active: null, trees: [] };
};
const newTreeId = () => globalThis.crypto?.randomUUID?.() || 'tree-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
const initialTrees = viewKey ? null : readTrees();
const initialTree = initialTrees?.trees.find(t => t.id === initialTrees.active && typeof t.tree === 'string');
let currentTreeId = initialTree?.id || newTreeId(), treeEpoch = 0;
const noLink = () => ({ key: '', saved: '', base: 0 });
let activeLink = initialTree ? { ...noLink(), ...initialTree.link } : {
  key: localStorage.getItem('shareKey') || '', saved: localStorage.getItem('shareSaved') || '', base: localStorage.getItem('shareBase') || 0
};
let root = viewKey ? { ...fresh(), name: '…' } : initialTree ? clean(JSON.parse(initialTree.tree)) : readStored('familyTree', null) || fresh(); // trees are made by the admin: start empty, not with the sample
const treeHistories = new Map();
const treeContext = () => ({ id: currentTreeId, epoch: treeEpoch });
const sameTree = ctx => ctx.id === currentTreeId && ctx.epoch === treeEpoch;
const ser = () => JSON.stringify(root, ['name', 'leaf', 'girl', 'born', 'ph', 'children', 'ox', 'oy', 'bx', 'by', 'lt', 'title', 'subtitle', 'village', 'ps']); // only real data, not layout fields
const save = () => viewKey ? true : saveCurrentTree();
// Undo/redo: snapshots of the whole tree (small JSON), capped at 100 steps.
const hist = initialTree && localStorage.getItem('familyTree') !== initialTree.tree ? {} : readStored('familyTreeHistory', {});
let past = hist.past || [], future = hist.future || [], last = ser();
const saveHist = () => { if (viewKey) return; try { localStorage.setItem('familyTreeHistory', JSON.stringify({ past, future })); } catch { past.splice(0, past.length >> 1); } };
function restore(json) { last = json; root = JSON.parse(json); save(); saveHist(); render(); syncUndo(); scheduleSync(); }
function undo() { if (past.length && !viewKey) { future.push(last); restore(past.pop()); } }
function redo() { if (future.length && !viewKey) { past.push(last); restore(future.pop()); } }
function syncUndo() {
  document.getElementById('undoBtn').disabled = !past.length;
  document.getElementById('redoBtn').disabled = !future.length;
}
addEventListener('keydown', e => {
  if (e.isComposing || !(e.metaKey || e.ctrlKey) || e.target.matches('input')) return;
  const k = e.key.toLowerCase();
  if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
  else if ((k === 'z' && e.shiftKey) || k === 'y') { e.preventDefault(); redo(); }
});
const all = (n, out = []) => (out.push(n), n.children.forEach(c => all(c, out)), out);
const esc = s => s.replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';');
const svg = document.getElementById('svg'), scroller = document.getElementById('scroll'), menu = document.getElementById('menu');
let nodes = [], W = 0, H = 0, z = 1;
const mobileMotion = matchMedia('(pointer: coarse)').matches;
const androidZoom = mobileMotion && /Android/i.test(navigator.userAgent);

const BARK = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'); g.fillStyle = '#5a3418'; g.fillRect(0, 0, 256, 256);
  let sd = 11; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 1400; i++) {
    const x = r() * 256, y = r() * 256, l = 4 + r() * 22, dx = (r() - 0.5) * 4, dark = r() < 0.6;
    g.strokeStyle = dark ? `rgba(30,15,5,${0.15 + r() * 0.3})` : `rgba(150,100,60,${0.1 + r() * 0.25})`;
    g.lineWidth = 0.6 + r() * 1.8;
    for (const [ox, oy] of [[0, 0], [-256, 0], [0, -256], [-256, -256]]) { // draw wrapped copies so the tile is seamless
      g.beginPath(); g.moveTo(x + ox, y + oy); g.lineTo(x + ox + dx, y + oy + l); g.stroke();
    }
  }
  return c.toDataURL('image/jpeg', 0.72);
})();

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
  const fan = all(fork), L = Math.max(slot, 1), D = Math.max(1, ...fan.map(n => n.d)), FULL = 20, FILL = 8;
  const full = L >= FULL, fill = L < FILL; // FULL: own branches make the crown; FILL: below this, extra leaves complete it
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

  // Crown around every branch tip. Most families fill it by themselves: an oval hugging the tips. A tiny one gets a
  // full round dome (a bit wider than tall, even for one person), completed with extra leaves further down.
  const tips = fan.map(n => at(n, n.leaf ? LEAF : 50, n.a)).concat([[0, 0]]);
  const xs = tips.map(p => p[0]), ys = tips.map(p => p[1]);
  const ccx = (Math.min(...xs) + Math.max(...xs)) / 2, ARY = 0.72, CROWN_MIN = 300, LIFT = 0.4;
  let ccy = (Math.min(...ys) + Math.max(...ys)) / 2, crx = (Math.max(...xs) - Math.min(...xs)) / 2 + 40, cry = (Math.max(...ys) - Math.min(...ys)) / 2 + 40;
  if (fill) {
    const fitCrown = () => { crx = Math.max(CROWN_MIN, ...tips.map(([x, y]) => Math.hypot(x - ccx, (y - ccy) / ARY) + 40)); };
    fitCrown();
    if (crx === CROWN_MIN) { ccy = Math.min(ccy, -LIFT * crx * ARY); fitCrown(); } // small tree: crown sits on the trunk top, not around it
    cry = crx * ARY;
  }
  const cx0 = ccx - crx, cx1 = ccx + crx, cy0 = ccy - cry, cy1 = ccy + cry;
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
  const minX = Math.min(cx0, -trunkBounds, -titleW / 2), maxX = Math.max(cx1, trunkBounds, minX + titleW), minY = cy0 - titleH, maxY = trunkLen + 55; // +25 = credit line under the ground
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
    ${FOL_DEFS}
    <pattern id="barkp" patternUnits="userSpaceOnUse" width="256" height="256"><image href="${BARK}" width="256" height="256"/></pattern>
  </defs>`;
  s += `<g transform="translate(${ox} ${oy})">`;

  // ground: canopy shadow + grass tufts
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
      const steps = Math.max(2, Math.round(Math.hypot(c.x - p.x, c.y - p.y) / 45));
      for (let k = 1; k < steps; k++) {
        const t = k / steps, [bx, by] = bez(P, t), [dx, dy] = dbez(P, t), len = Math.hypot(dx, dy) || 1, ta = Math.atan2(dy, dx) / DEG;
        const half = (w0 + (w1 - w0) * t) / 2, nx = -dy / len, ny = dx / len;
        samples.push([bx, by, half]);
        for (const side of [1, -1]) {
          if (rnd() > 0.65) continue;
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
  // Smaller families: invisible guide lines through the empty parts of the crown, for extra leaves to fill it.
  // No wood is drawn there: a branch without a name would look like a missing person.
  // Own random stream: the same tree always gets the same leaves, with or without cached foliage.
  let dseed = 11; const drnd = () => (dseed = (dseed * 16807) % 2147483647) / 2147483647;
  const woodPts = [[0, 0, jointRadius, 't']], extra = [];
  fan.forEach(c => c.P && [0.25, 0.5, 0.75, 1].forEach(t => { const [x, y] = bez(c.P, t); woodPts.push([x, y, c.w / 2, c.i]); }));
  fan.forEach(c => c.leaf && woodPts.push([...tipOf(c), 3, c.i]));
  const spots = [];
  for (const [f, m] of full ? [] : [[0.42, 5], [0.72, 9], [0.92, 13]]) for (let k = 0; k < m; k++) {
    const th = (-15 + 210 * (k + 0.5) / m) * DEG; // around the dome, not down into the trunk
    spots.push([ccx + crx * f * Math.cos(th), ccy - cry * f * Math.sin(th)]);
  }
  for (const [tx, ty] of spots) {
    const ang = Math.atan2(-ty, tx) / DEG;
    if ((ang < -25 && ang > -155) || woodPts.some(([x, y]) => Math.hypot(x - tx, y - ty) < 110)) continue;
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
    const step = full ? 56 : 42; // smaller families: a denser crown
    for (let gy = cy0; gy < cy1; gy += step) for (let gx = cx0; gx < cx1; gx += step) {
      const x = gx + (rnd() - 0.5) * 55, y = gy + (rnd() - 0.5) * 55, ang = Math.atan2(-y, x) / DEG;
      if (((x - cxm) / ex) ** 2 + ((y - cym) / ey) ** 2 > 1 || Math.hypot(x, y) < 120 || (ang < -25 && ang > -155)) continue;
      let best = null, bd = 1e9;
      for (const sm of samples) { const d = Math.hypot(x - sm[0], y - sm[1]) - sm[2]; if (d < bd) { bd = d; best = sm; } }
      if (!best || bd > 75) continue;
      const a2 = Math.atan2(y - best[1], x - best[0]);
      inner.push(...(best[3] ? [] : [twigTo(best[0] + Math.cos(a2) * best[2] * 0.7, best[1] + Math.sin(a2) * best[2] * 0.7, x, y)]), ...rosette(x, y, a2 / DEG, 0.22)); // twig only from real wood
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
  if (buildFoliage) foliageCache = { key: folKey, scene: fol.concat(inner, sprouts, ends), branchSeeds };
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
  s += `<text x="${maxX - 10}" y="${trunkLen + 62}" text-anchor="end" font-size="${Math.min(18, (maxX - minX) / 32).toFixed(1)}" font-style="italic" fill="#6b4a22" opacity=".85">Made with <a href="https://family-tree-creator.pages.dev" target="_blank"><tspan>family-tree-creator.pages.dev</tspan></a> · app by <a href="https://www.linkedin.com/in/ushank-radadiya/" target="_blank"><tspan text-decoration="underline">Ushank Radadiya</tspan></a><a class="privacy" href="/privacy" target="_blank"><tspan> · Privacy</tspan></a></text>`; // clickable on screen and in the PDF; Privacy is screen-only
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

// ---- inline editor panel (no browser pop-ups; Undo covers mistakes) ----
function closeMenu() { menu.style.display = 'none'; menu.dataset.mode = ''; }
// Boxes opened from the top/bottom bars appear near the top middle (on phones #menu spans the width anyway).
const menuAt = () => [Math.max(8, innerWidth / 2 - 170), innerHeight]; // just above the bottom bar (phones: a bottom sheet, see CSS)
// Phones: keep bottom sheets above the on-screen keyboard.
visualViewport?.addEventListener('resize', () => document.body.style.setProperty('--kb', Math.max(0, innerHeight - visualViewport.height - visualViewport.offsetTop) + 'px'));
// Add to Home Screen: Android/Chrome gives a real install prompt; iPhone Safari needs the Share → "Add to Home Screen" steps.
let installEvt = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; });
const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
function installApp() {
  if (installEvt) return installEvt.prompt().finally(() => { installEvt = null; });
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  menu.innerHTML = '<b>📲 ફોનમાં ઍપની જેમ રાખો</b>' + (ios
    ? '<ol class="steps"><li>નીચે <b>Share</b> બટન <span class="kbd">⬆︎</span> દબાવો</li><li>નીચે સ્ક્રોલ કરીને <b>Add to Home Screen</b> (હોમ સ્ક્રીનમાં ઉમેરો) પસંદ કરો</li><li>ઉપર જમણે <b>Add</b> દબાવો</li></ol>'
    : '<ol class="steps"><li>બ્રાઉઝરનું મેનુ <span class="kbd">⋮</span> ખોલો</li><li><b>Add to Home screen</b> કે <b>Install app</b> પસંદ કરો</li></ol>')
    + '<small>પછી હોમ સ્ક્રીન પર 🌳 આઇકન દબાવો, ને આ વૃક્ષ સીધું ખૂલશે.</small><div class="r end"><button id="mClose" class="primary">બરાબર</button></div>';
  document.getElementById('mClose').onclick = closeMenu;
  showMenu(...menuAt());
}
function openMore() { closeMenu(); document.getElementById('installBtn').hidden = installed(); document.getElementById('more').hidden = false; }
function closeMore() { document.getElementById('more').hidden = true; }
addEventListener('keydown', e => { if (e.key === 'Escape') closeMore(); });
function showMenu(x, y, mode = '') {
  menu.dataset.mode = mode;
  menu.style.display = 'flex';
  menu.style.left = Math.max(8, Math.min(x, innerWidth - menu.offsetWidth - 8)) + 'px';
  const dockTop = document.querySelector('.dock')?.getBoundingClientRect().top || innerHeight;
  menu.style.top = Math.max(8, Math.min(y, dockTop - menu.offsetHeight - 8)) + 'px';
}
// when the box grows (More options opened, sons added…) slide it up so its bottom stays on screen
new ResizeObserver(() => {
  if (menu.style.display === 'none') return;
  const top = parseFloat(menu.style.top) || 8;
  if (top + menu.offsetHeight > innerHeight - 8) menu.style.top = Math.max(8, innerHeight - menu.offsetHeight - 8) + 'px';
}).observe(menu);
// Admin picks a photo → square crop in the edit box (cropPhoto) → 256×256 JPEG uploaded under a new random id. Returns the id, or null if cancelled.
// on.start(canvas) when the upload begins, on.progress(0…1) while it goes (XHR: fetch can't report upload progress).
async function uploadPhoto(file, on) {
  const url = URL.createObjectURL(file);
  try {
    // an <img> (not createImageBitmap) opens big iPhone camera photos reliably
    const img = new Image(); img.src = url;
    await img.decode().catch(() => { throw new Error('Could not open this photo, try another one'); });
    const c = await cropPhoto(img);
    if (!c) return null;
    on.start(c);
    const blob = await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.85));
    if (!blob) throw new Error('Could not shrink this photo, try another one');
    const id = [...crypto.getRandomValues(new Uint8Array(10))].map(b => 'abcdefghijklmnopqrstuvwxyz234567'[b & 31]).join('');
    const r = await new Promise(ok => {
      const x = new XMLHttpRequest(); x.open('PUT', '/api/photo/' + id); x.setRequestHeader('content-type', 'image/jpeg');
      x.upload.onprogress = e => { if (e.lengthComputable) on.progress(e.loaded / e.total); };
      x.onload = () => ok(x); x.onerror = x.onabort = () => ok(null); x.send(blob);
    });
    if (!r || r.status < 200 || r.status > 299) { let m = null; try { m = JSON.parse(r.responseText).error; } catch {} throw new Error(m || (r ? `Upload failed (${r.status})` : 'Upload failed, check the internet')); }
    on.progress(1);
    return id;
  } finally { URL.revokeObjectURL(url); }
}
// Square crop: drag to move, pinch / slider / mouse wheel to zoom (the photo always covers the square). Resolves a 256×256 canvas, or null on Cancel.
function cropPhoto(img) {
  return new Promise(done => {
    const box = document.getElementById('mCrop'), view = box.querySelector('.cropbox'), pic = document.getElementById('mCropImg'), zoom = document.getElementById('mZoom');
    pic.src = img.src; box.hidden = false; zoom.value = 1;
    const S = view.clientWidth, base = S / Math.min(img.naturalWidth, img.naturalHeight); // zoom 1 = the short side fills the square
    let z = 1, x = (S - img.naturalWidth * base) / 2, y = (S - img.naturalHeight * base) / 2; // x, y = photo's top-left in the square (px)
    const show = () => {
      const w = img.naturalWidth * base * z, h = img.naturalHeight * base * z;
      x = Math.min(0, Math.max(S - w, x)); y = Math.min(0, Math.max(S - h, y));
      pic.style.width = w + 'px'; pic.style.transform = `translate(${x}px, ${y}px)`;
    };
    const zoomAt = (nz, cx, cy) => { nz = Math.min(4, Math.max(1, nz)); x = cx - (cx - x) * nz / z; y = cy - (cy - y) * nz / z; z = nz; zoom.value = z; show(); };
    show();
    zoom.oninput = () => zoomAt(+zoom.value, S / 2, S / 2);
    const pts = new Map(), at = e => { const b = view.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
    const now = () => { const p = [...pts.values()]; return p.length > 1 ? { c: [(p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2], d: Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]) } : p.length ? { c: p[0], d: 0 } : null; };
    let prev = null;
    view.onpointerdown = e => { view.setPointerCapture(e.pointerId); pts.set(e.pointerId, at(e)); prev = now(); };
    view.onpointermove = e => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, at(e)); const s = now();
      if (prev && s) { if (s.d && prev.d) zoomAt(z * s.d / prev.d, s.c[0], s.c[1]); x += s.c[0] - prev.c[0]; y += s.c[1] - prev.c[1]; show(); }
      prev = s;
    };
    view.onpointerup = view.onpointercancel = e => { pts.delete(e.pointerId); prev = now(); };
    view.onwheel = e => { e.preventDefault(); const p = at(e); zoomAt(z * Math.exp(-e.deltaY / 300), p[0], p[1]); };
    const end = c => { box.hidden = true; pic.removeAttribute('src'); done(c); };
    document.getElementById('mCropX').onclick = () => end(null);
    document.getElementById('mCropOk').onclick = () => {
      const c = document.createElement('canvas'), k = 1 / (base * z); c.width = c.height = 256;
      c.getContext('2d').drawImage(img, -x * k, -y * k, S * k, S * k, 0, 0, 256, 256);
      end(c);
    };
  });
}
function openMenu(n, x, y) {
  if (viewKey) return;
  const oldParent = n.par || null, isLeaf = n.leaf, canLeaf = !n.children.length && n !== root;
  // "Move under": re-attach this whole branch to another person (e.g. a forgotten generation added later).
  const mine = new Set(all(n)), targets = n === root ? [] : nodes.filter(p => !mine.has(p) && p !== oldParent); // a leaf can become a father too
  const sibs = oldParent ? oldParent.children : []; // eldest first = leftmost branch
  const shaped = ['ox', 'oy', 'bx', 'by', 'lt'].some(k => k in n);
  menu.innerHTML = `
    <b>✏️ ${esc(n.name || 'New person')}${oldParent ? `<small style="font-weight:400"> · ${childOf(n)}</small>` : ''}</b>
    <label class="f">Name<input id="mName" value="${esc(n.name)}" placeholder="Name"></label>
    ${n !== root ? `<label class="r girl"><input id="mGirl" type="checkbox" ${n.girl ? 'checked' : ''}> દીકરી (girl)</label>` : ''}
    <div class="f">Photo<span class="r" style="font-weight:400"><span class="phw"><img id="mPhImg" class="mph" alt=""${n.ph ? ` src="${photoURL(n.ph)}"` : ' hidden'}><svg id="mPhRing" class="phring" viewBox="0 0 60 60" hidden><circle cx="30" cy="30" r="28" pathLength="100"/></svg></span>
      <label class="btn"><input id="mPh" type="file" accept="image/*" style="position:absolute;width:1px;height:1px;opacity:0">📷 <span id="mPhT">${n.ph ? 'Change' : 'Add photo'}</span></label>
      <button id="mPhX" type="button"${n.ph ? '' : ' hidden'}>✕ Remove</button></span><small id="mPhS"></small>
      <div id="mCrop" class="crop" hidden><div class="cropbox"><img id="mCropImg" alt=""></div>
        <label class="r zoom">🔍<input id="mZoom" type="range" min="1" max="4" step="0.01" value="1" aria-label="Zoom"></label>
        <small>Drag to move · pinch or slide to zoom. The circle is what shows on the tree.</small>
        <div class="r end"><button id="mCropX" type="button">Cancel</button><button id="mCropOk" type="button" class="primary">✓ Use</button></div></div></div>
    <label class="f">Age <small style="font-weight:400">(optional · used for મોટા/નાના)</small><input id="mAge" type="number" inputmode="numeric" min="0" max="130" placeholder="e.g. 38" value="${ageOf(n) ?? ''}"></label>
    <div id="mSons" class="f">Children${n.children.length ? `<small style="font-weight:400">${n.children.map(c => esc(c.name || '?')).join(', ')}</small>` : ''}
      <div id="mKids"></div>
      <button id="mAdd" type="button" style="align-self:flex-start">+ Add a child</button></div>
    ${sibs.length > 1 ? `<div class="f">Birth order<span class="r" style="font-weight:400"><select id="mOrder" style="flex:none">${sibs.map((_, k) => `<option value="${k}"${sibs[k] === n ? ' selected' : ''}>${k + 1}${k === 0 ? ' · eldest' : ''}</option>`).join('')}</select><small>of ${sibs.length} children (eldest is on the left)</small></span></div>` : ''}
    ${targets.length || canLeaf || n !== root || shaped ? `<details><summary>More options</summary><div class="more" style="align-items:stretch">
      ${targets.length ? `<label class="f">Move him under a different father <span style="font-weight:400">(now: ${esc(oldParent.name || '?')})</span><span class="pick"><input id="mMoveQ" placeholder="Type the new father's name" autocomplete="off"><button id="mMoveX" type="button" title="Clear">✕</button></span></label><div id="mMoveS" class="sugg"></div>` : ''}
      ${canLeaf ? `<label class="r"><input id="mLeaf" type="checkbox" ${isLeaf ? 'checked' : ''}> 🍃 Show as a leaf (youngest generation, no children)</label>` : ''}
      ${shaped ? '<button id="mShape" type="button" style="align-self:flex-start">↺ Undo my bending of this branch</button>' : ''}
      ${n !== root && n.children.length ? '<button id="mSplit" type="button" style="align-self:flex-start">🌱 Make a separate tree from here</button>' : ''}
      ${n !== root ? '<button id="mDel" type="button" style="align-self:flex-start">🗑 Remove him and everyone below</button>' : ''}
    </div></details>` : ''}
    <div class="r end"><span style="flex:1"></span><button id="mClose">Cancel</button><button id="mSave" class="primary">Save</button></div>`;
  const $ = id => document.getElementById(id), kids = $('mKids');
  const addBox = () => { // one tap = one more child's name box (tick = girl, ✕ removes it again)
    kids.insertAdjacentHTML('beforeend', `<span class="pick"><input placeholder="Child's name"><label class="girl"><input type="checkbox"> દીકરી</label><button type="button" title="Remove">✕</button></span>`);
    const row = kids.lastElementChild; row.querySelector('button').onclick = () => row.remove();
    if ($('mLeaf')) $('mLeaf').checked = false; // a person with children is a branch, not a leaf
    row.querySelector('input').focus();
  };
  const save = () => {
    n.name = $('mName').value.trim();
    if ($('mGirl')) { if ($('mGirl').checked) n.girl = true; else delete n.girl; }
    if (photo) n.ph = photo; else if (photo === '') delete n.ph;
    const age = $('mAge').value.trim(); // stored as birth year so it stays right next year
    if (age === '') delete n.born; else if (+age >= 0 && +age <= 130) n.born = thisYear - Math.round(+age);
    const kidsIn = [...kids.querySelectorAll('.pick')].map(r => ({ name: r.querySelector('input').value.trim(), girl: r.querySelector('[type=checkbox]').checked })).filter(k => k.name);
    if (kidsIn.length) { n.leaf = false; kidsIn.forEach(k => n.children.push({ ...fresh(), name: k.name, leaf: true, ...(k.girl && { girl: true }) })); } // new children are the youngest generation: leaves
    else if ($('mLeaf')) n.leaf = $('mLeaf').checked;
    if ($('mOrder')) { const k = +$('mOrder').value; if (sibs[k] !== n) { sibs.splice(sibs.indexOf(n), 1); sibs.splice(k, 0, n); } } // branches swap sides to match
    if (moveTo) {
      oldParent.children = oldParent.children.filter(c => c !== n);
      moveTo.children.push(n); moveTo.leaf = false;
      for (const k of ['ox', 'oy', 'bx', 'by', 'lt']) delete n[k]; // old hand-bent shape doesn't fit the new spot
    }
    closeMenu(); update();
  };
  $('mAdd').onclick = addBox;
  let photo = null; // null = unchanged, '' = removed, else the new photo id (already uploaded)
  $('mPhX').onclick = () => { photo = ''; $('mPhImg').hidden = $('mPhX').hidden = true; $('mPhRing').toggleAttribute('hidden', true); $('mPhT').textContent = 'Add photo'; };
  $('mPh').onchange = async () => {
    const file = $('mPh').files[0]; if (!file) return;
    $('mPhS').textContent = '';
    try {
      const ring = $('mPhRing'), arc = ring.firstChild, old = $('mPhImg').getAttribute('src'), wasHidden = $('mPhImg').hidden;
      const id = await uploadPhoto(file, {
        start: c => { $('mPhImg').src = c.toDataURL('image/jpeg', 0.85); $('mPhImg').hidden = false; $('mPhImg').classList.add('up'); ring.toggleAttribute('hidden', false); arc.style.strokeDashoffset = 100; $('mPhS').textContent = 'Uploading…'; },
        progress: f => { arc.style.strokeDashoffset = 100 - 100 * Math.max(0.06, f); }, // a little arc shows at once, so it's clear something is happening
      }).catch(e => { ring.toggleAttribute('hidden', true); $('mPhImg').classList.remove('up'); if (old) $('mPhImg').src = old; else $('mPhImg').hidden = wasHidden; throw e; });
      if (!id) { $('mPh').value = ''; return; } // cancelled
      photo = id; $('mPhImg').classList.remove('up'); $('mPhX').hidden = false; $('mPhT').textContent = 'Change'; $('mPhS').textContent = '✓ Uploaded';
      setTimeout(() => { ring.toggleAttribute('hidden', true); if ($('mPhS')?.textContent === '✓ Uploaded') $('mPhS').textContent = ''; }, 700); }
    catch (e) { $('mPhS').textContent = '⚠️ ' + e.message; }
    $('mPh').value = '';
  };
  if ($('mLeaf')) $('mLeaf').onchange = () => { if ($('mLeaf').checked) kids.innerHTML = ''; };
  let moveTo = null;
  if ($('mMoveQ')) attachPicker($('mMoveQ'), $('mMoveS'), $('mMoveX'), () => targets, p => { moveTo = p; });
  if ($('mShape')) $('mShape').onclick = () => { for (const k of ['ox', 'oy', 'bx', 'by', 'lt']) delete n[k]; closeMenu(); update(); };
  if ($('mSplit')) $('mSplit').onclick = () => { // a copy of his branch as its own tree; this tree stays as it is
    const plain = t => ({ name: t.name, leaf: t.leaf, ...(t.girl && { girl: true }), ...(t.born && { born: t.born }), ...(t.ph && { ph: t.ph }), children: t.children.map(plain) }); // hand bends don't fit the new layout
    let tree = plain(n);
    for (let p = n.par; p; p = p.par) tree = { name: p.name, leaf: false, children: [tree] }; // his ancestors go up the trunk
    tree.title = `${n.name || '?'} પરિવાર`; tree.subtitle = root.title ?? 'રાદડિયા પરિવાર';
    closeMenu();
    if (addLocalTree(tree)) openMyTrees(16, 65, `🌱 New tree “${tree.title}” made from his branch. The original tree is unchanged.`);
  };
  if ($('mDel')) $('mDel').onclick = () => { // two taps, so it can't happen by accident (Undo also brings him back)
    const b = $('mDel');
    if (!b.dataset.armed) { b.dataset.armed = 1; b.textContent = `⚠️ Tap again to remove ${n.name || 'him'}${n.children.length ? ` and ${all(n).length - 1} people below` : ''}`; return; }
    for (const p of nodes) p.children = p.children.filter(c => c !== n); closeMenu(); update();
  };
  $('mClose').onclick = closeMenu;
  $('mSave').onclick = save;
  // Enter: in a son's box → another box (or save if it's empty); elsewhere → save. Esc: cancel
  menu.onkeydown = e => {
    if (e.isComposing || e.keyCode === 229) return; // IME (Gujarati/Indic typing) is choosing a word
    if (e.key === 'Escape') return closeMenu();
    if (e.key !== 'Enter' || e.target.id === 'mMoveQ') return;
    e.preventDefault();
    if (kids.contains(e.target) && e.target.type !== 'checkbox' && e.target.value.trim()) return addBox();
    save();
  };
  showMenu(x, y);
  $('mName').focus(); $('mName').select();
}

function openTitle(x, y) {
  if (viewKey) return;
  menu.innerHTML = `
    <label class="f">Title<input id="tTitle" value="${esc(root.title ?? 'રાદડિયા પરિવાર')}"></label>
    <label class="f">Subtitle<input id="tSub" value="${esc(root.subtitle ?? 'Radadiya Parivar')}" placeholder="(optional)"></label>
    <label class="f">મૂળ ગામ (native village)<input id="tVil" value="${esc(root.village ?? '')}" placeholder="(optional) e.g. મોટા આંકડિયા, અમરેલી"></label>
    <label class="f">Photo style <small style="font-weight:400">(how photos look on this tree; preview while you pick)</small><select id="tPs">${PHOTO_STYLES.map(([k, t]) => `<option value="${k}"${(root.ps || 'circle') === k ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
    <div class="r end"><span style="flex:1"></span><button id="mClose">Cancel</button><button id="mSave" class="primary">Save</button></div>`;
  const oldPs = root.ps, setPs = v => { if (v && v !== 'circle') root.ps = v; else delete root.ps; };
  document.getElementById('tPs').onchange = e => { setPs(e.target.value); render(); }; // live preview; Cancel puts it back
  const save = () => { root.title = document.getElementById('tTitle').value.trim(); root.subtitle = document.getElementById('tSub').value.trim(); root.village = document.getElementById('tVil').value.trim(); if (!root.village) delete root.village; closeMenu(); update(); };
  const cancel = () => { if (root.ps !== oldPs) { setPs(oldPs); render(); } closeMenu(); };
  document.getElementById('mClose').onclick = cancel;
  document.getElementById('mSave').onclick = save;
  menu.onkeydown = e => { if (e.isComposing || e.keyCode === 229) return; if (e.key === 'Escape') cancel(); if (e.key === 'Enter' && e.target.tagName !== 'SELECT') { e.preventDefault(); save(); } };
  showMenu(x, y);
  document.getElementById('tTitle').focus();
}
// 1200×630 picture of the tree for link previews (WhatsApp etc.): leaves canvas + the drawing, on the sky colours.
// Names use the viewer's system Gujarati font (web fonts don't load inside an SVG picture).
async function snapshot() {
  const c = document.createElement('canvas'); c.width = 1200; c.height = 630;
  const g = c.getContext('2d'), sky = g.createLinearGradient(0, 0, 0, 630), fol = document.getElementById('folc');
  sky.addColorStop(0, '#bfe3ff'); sky.addColorStop(0.55, '#f2fbff'); sky.addColorStop(1, '#e3f3d0');
  g.fillStyle = sky; g.fillRect(0, 0, 1200, 630);
  const k = Math.min(1200 / W, 630 / H) * 0.96, w = W * k, h = H * k, x = (1200 - w) / 2, y = (630 - h) / 2;
  if (fol.width) g.drawImage(fol, x, y, w, h);
  const copy = svg.cloneNode(true);
  copy.querySelector('#hl')?.replaceChildren(); copy.querySelector('#handles')?.replaceChildren();
  copy.querySelectorAll('.tag, .privacy, .ps-far').forEach(t => t.remove());
  copy.querySelectorAll('.ps-hidename').forEach(t => t.setAttribute('visibility', 'hidden')); // medallion style: pictures show the zoomed-in look // personal "view as me" tags (and the Privacy link) stay off the shared picture
  copy.setAttribute('font-family', "'Noto Serif Gujarati', 'Noto Sans Gujarati', 'Gujarati Sangam MN', Shruti, serif");
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)], { type: 'image/svg+xml' }));
  try { const img = new Image(); img.src = url; await img.decode(); g.drawImage(img, x, y, w, h); }
  finally { URL.revokeObjectURL(url); }
  return c.toDataURL('image/jpeg', 0.82);
}
// ---- share link: a read-only copy at /s/<name>. Each link has its own secret, kept in this browser (and in the
// private edit link), so only you can change it. Once a link exists, edits reach it automatically a few seconds
// after you stop; the server keeps the last 10 editing-session versions. "shareBase" = the server's save time this
// device last saw, so edits made meanwhile on another device are never silently overwritten.
const secretsOf = () => JSON.parse(localStorage.getItem('shareSecrets') || '{}');
const secretOf = key => secretsOf()[key] || localStorage.getItem('shareSecret'); // 'shareSecret' = links made before per-link secrets
let syncTimer = null, syncing = false, syncState = '', syncJob = 0;
async function pushShare(key, secret, opts = {}) {
  const ctx = treeContext(), tree = ser(), linkBefore = { ...activeLink };
  const image = await snapshot().catch(() => undefined);
  if (!readTrees().trees.some(t => t.id === ctx.id)) throw new Error('This tree was removed from My trees');
  const r = await fetch('/api/share', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({
    key, tree, secret, image, base: key === linkBefore.key ? (+linkBefore.base || undefined) : undefined, ...opts
  }) });
  const res = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(res.error || 'Could not save the link'), { status: r.status });
  localStorage.setItem('shareSecrets', JSON.stringify({ ...secretsOf(), [res.key]: secret }));
  backupSecrets();
  const link = { key: res.key, saved: tree, base: res.savedAt };
  const catalog = readTrees(), item = catalog.trees.find(t => t.id === ctx.id);
  const validLink = item && (!item.link?.key || item.link.key === linkBefore.key || item.link.key === res.key)
    && !(item.link?.key === res.key && +item.link.base > +res.savedAt);
  if (validLink) { item.link = link; localStorage.setItem('familyTrees', JSON.stringify(catalog)); }
  // Returning to this tree while its request is pending still needs the new base.
  if (validLink && ctx.id === currentTreeId) {
    activeLink = link; save();
    if (!sameTree(ctx)) scheduleSync();
  }
  return res.key;
}
const STATUS = { // header chip / Share box line
  pending: ['● Saving soon', '⟳ Saving your latest changes…'], saving: ['⟳ Saving…', '⟳ Saving your latest changes…'],
  ok: ['✓ Saved to link', '✅ Family sees your changes automatically.'],
  err: ['⚠️ Not saved', '⚠️ Couldn’t save (no internet?). It will keep trying.'],
  changed: ['⚠️ Changed elsewhere', '⚠️ This link was changed on another device. <button id="sLoad" class="primary">Load latest</button> <button id="sMine">Keep mine</button>'],
};
function setSync(st) {
  syncState = st;
  const chip = document.getElementById('syncStat'), key = activeLink.key;
  chip.textContent = STATUS[st] && key ? `🔗 ${key} · ${STATUS[st][0]}` : ''; chip.dataset.st = st;
  const line = document.getElementById('sStatus');
  if (line) { line.innerHTML = STATUS[st]?.[1] || ''; wireChanged(); }
}
function scheduleSync(delay = 4000) {
  const key = activeLink.key;
  if (viewKey || !key || !secretOf(key)) return setSync('');
  clearTimeout(syncTimer);
  if (syncState === 'changed') return; // waiting for "Load latest" / "Keep mine"
  if (ser() === activeLink.saved) return setSync('ok');
  setSync('pending'); syncTimer = setTimeout(runSync, delay);
}
async function runSync(opts) {
  const key = activeLink.key;
  if (viewKey || !key) return;
  if (syncing) { syncTimer = setTimeout(runSync, 1500); return; }
  if (!opts && ser() === activeLink.saved) return setSync('ok');
  const ctx = treeContext(), job = ++syncJob;
  syncing = true; setSync('saving');
  try { await pushShare(key, secretOf(key), opts); if (sameTree(ctx)) { syncState = ''; scheduleSync(); } }
  catch (err) {
    if (!sameTree(ctx)) return;
    if (err.status === 409 && err.message === 'changed') setSync('changed');
    else { setSync('err'); syncTimer = setTimeout(runSync, 30000); }
  } finally { if (job === syncJob) syncing = false; }
}
async function loadLatest() {
  const key = activeLink.key, ctx = treeContext();
  const r = await fetch('/api/share/' + key, { cache: 'no-store' });
  if (!sameTree(ctx)) return;
  if (!r.ok) return setSync('err');
  const tree = clean(await r.json());
  if (!sameTree(ctx)) return;
  root = tree; activeLink.saved = ser(); activeLink.base = r.headers.get('x-saved-at') || 0;
  syncState = ''; update(); fit();
}
function wireChanged() {
  const l = document.getElementById('sLoad'), m = document.getElementById('sMine');
  if (l) l.onclick = loadLatest;
  if (m) m.onclick = () => { syncState = ''; runSync({ force: true }); };
}
addEventListener('online', () => { if (syncState === 'err') runSync(); });
// on opening the editor: if the link was changed on another device meanwhile, take it (or ask, if this device has unsaved edits too)
async function checkLatest() {
  const key = activeLink.key, seen = activeLink.base, ctx = treeContext();
  try {
    const r = await fetch('/api/share/' + key, { cache: 'no-store' });
    if (!sameTree(ctx)) return;
    if (r.status === 404) { activeLink = noLink(); save(); return setSync(''); }
    if (!r.ok) throw new Error('Could not check link');
    const at = r.headers.get('x-saved-at');
    if (seen && at && +at > +seen) {
      if (ser() !== activeLink.saved) return setSync('changed');
      const tree = clean(await r.json());
      if (!sameTree(ctx)) return;
      root = tree; activeLink.saved = ser(); activeLink.base = at;
      update(); fit();
    }
  } catch { /* Local edits stay available offline. */ }
  if (sameTree(ctx)) scheduleSync(1000);
}
// ---- Google sign-in (optional, functions/api/me.js): the account keeps your links' secrets, so signing in on
// another device adds your online trees to My trees there, and they keep saving to the same links.
let account = null, googleClientId = null, gsiLoading = null;
const allSecrets = () => { // includes the old single 'shareSecret' for links made before per-link secrets
  const s = secretsOf();
  for (const t of readTrees().trees) { const k = t.link?.key, v = k && secretOf(k); if (v) s[k] = v; }
  return s;
};
function setLoginBtn() {
  const b = document.getElementById('loginBtn');
  b.hidden = !account && !googleClientId;
  b.textContent = account ? ([...account.name.trim()][0] || '👤').toUpperCase() : 'સાઇન ઇન';
  b.classList.toggle('in', !!account); b.title = account ? account.name : 'Google થી સાઇન ઇન';
}
async function backupSecrets() {
  if (!account) return;
  const s = allSecrets();
  if (Object.entries(s).every(([k, v]) => account.secrets[k] === v)) return;
  const r = await fetch('/api/me', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ secrets: s }) }).catch(() => null);
  if (r?.ok) account = await r.json();
}
// Read links you opened ("Trees I've seen"): {key: {t: title, at}} in this browser, and in your account when signed in.
const seenOf = () => readStored('seenTrees', {});
function syncSeen(add) {
  const seen = { ...seenOf(), ...add };
  for (const [k, v] of Object.entries(account?.seen || {})) if (!(seen[k]?.at >= v.at)) seen[k] = v;
  try { localStorage.setItem('seenTrees', JSON.stringify(seen)); } catch {}
  const newer = Object.fromEntries(Object.entries(seen).filter(([k, v]) => !(account?.seen?.[k]?.at >= v.at)));
  if (account && Object.keys(newer).length) fetch('/api/me', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ seen: newer }) })
    .then(r => r.ok && r.json()).then(a => { if (a) account = a; }, () => {});
}
// A read link that no longer exists drops out of "Trees I've seen" (this browser and the account).
function forgetSeen(key) {
  const seen = seenOf(); if (!seen[key] && !account?.seen?.[key]) return;
  delete seen[key]; try { localStorage.setItem('seenTrees', JSON.stringify(seen)); } catch {}
  if (account) { delete account.seen[key]; fetch('/api/me', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ unseen: [key] }) }).catch(() => {}); }
}
// Creating trees needs sign-in: the editor is covered by this until you sign in.
function showGate() {
  const g = document.getElementById('gate');
  g.hidden = false;
  loadGsi().then(() => google.accounts.id.renderButton(document.getElementById('gateBtn'), { theme: 'filled_blue', size: 'large', text: 'signin_with', shape: 'pill', locale: 'gu' }),
    () => { document.getElementById('gateErr').textContent = 'Could not load Google sign-in (no internet?).'; });
}
// Adds the account's online trees that this browser doesn't have yet to My trees (without opening them). Returns how many.
async function gotAccount(a) {
  account = a; setLoginBtn();
  if (viewKey && root.name === 'Link not found') forgetSeen(viewKey); // signed in after the link failed
  syncSeen();
  if (viewKey) return 0; // read links never touch this browser's own trees
  localStorage.setItem('shareSecrets', JSON.stringify({ ...secretsOf(), ...a.secrets })); // account wins: a link's key may have been replaced (moved to this account)
  let added = 0;
  for (const [key, secret] of Object.entries(a.secrets)) {
    if (readTrees().trees.some(t => t.link?.key === key)) continue;
    const r = await fetch('/api/share/' + key, { headers: { 'x-edit-secret': secret }, cache: 'no-store' }).catch(() => null);
    if (!r?.ok || r.headers.get('x-owner') !== '1') continue; // link deleted since
    const tree = clean(await r.json()), catalog = readTrees();
    if (catalog.trees.some(t => t.link?.key === key)) continue;
    catalog.trees.push({ id: newTreeId(), tree: JSON.stringify(tree), updatedAt: +r.headers.get('x-saved-at') || 0, // its real last save, not 'just now'
      link: { key, saved: JSON.stringify(tree), base: r.headers.get('x-saved-at') || 0 } });
    try { localStorage.setItem('familyTrees', JSON.stringify(catalog)); added++; } catch { treeStorageError(); break; }
  }
  backupSecrets();
  return added;
}
const loadGsi = () => gsiLoading ||= new Promise((resolve, reject) => {
  const sc = document.createElement('script');
  sc.src = 'https://accounts.google.com/gsi/client';
  sc.onload = () => { google.accounts.id.initialize({ client_id: googleClientId, callback: signedIn }); resolve(); };
  sc.onerror = () => { gsiLoading = null; sc.remove(); reject(); };
  document.head.append(sc);
});
async function signedIn({ credential }) {
  const err = t => { for (const id of ['gErr', 'gateErr']) { const e = document.getElementById(id); if (e) e.textContent = t; } };
  err('Signing in…');
  const r = await fetch('/api/me', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ credential }) }).catch(() => null);
  if (!r?.ok) return err('Sign-in failed. Please try again.');
  const a = await r.json(), added = await gotAccount(a);
  if (!viewKey && !a.admin) return err(`${a.email} can only view trees. To get your family tree made, WhatsApp +91 97273 86952.`);
  document.getElementById('gate').hidden = true;
  if (viewKey) return closeMenu();
  openMyTrees(16, 65, added ? `Signed in. ${added} tree${added === 1 ? '' : 's'} from your account added below.` : 'Signed in. Your online trees are kept in your Google account.');
}
function openAccount(x, y) {
  if (account) {
    const n = Object.keys(account.secrets).length;
    menu.innerHTML = '<div class="r"><b style="flex:1">👤 ' + esc(account.name) + '</b><button id="mClose" aria-label="Close">✕</button></div>'
      + '<small>' + esc(account.email) + '</small>'
      + (viewKey ? '<small>Trees you open are kept under 👁 Trees I\'ve seen.</small><div class="r"><a class="btn" href="/">🏠 Home</a><a class="btn primary" href="https://wa.me/919727386952?text=Family%20tree%20interested" target="_blank">💬 Get your family tree</a></div>'
        : '<small>' + n + ' online tree' + (n === 1 ? ' is' : 's are') + ' kept in this account. Sign in on another phone or computer to edit them there.</small>')
      + '<div class="r end"><button id="logout">Sign out</button></div>';
    menu.querySelector('#logout').onclick = async () => {
      await fetch('/api/me', { method: 'DELETE' }).catch(() => {});
      window.google?.accounts.id.disableAutoSelect();
      account = null; setLoginBtn(); closeMenu();
      if (!viewKey) showGate();
    };
  } else {
    menu.innerHTML = '<div class="r"><b style="flex:1">Sign in</b><button id="mClose" aria-label="Close">✕</button></div>'
      + '<small>' + (viewKey ? 'Sign in with Google to keep the trees you see on any device.'
        : 'Sign in with Google to open your online (shared) trees on any device. Trees on this browser stay here too.') + '</small>'
      + '<div id="gBtn" style="min-height:44px"></div><small id="gErr" role="status"></small>'
      + '<small>We only get your name, email and photo. <a href="/privacy" target="_blank">Privacy policy</a></small>';
    loadGsi().then(() => { const b = document.getElementById('gBtn'); if (b) google.accounts.id.renderButton(b, { theme: 'outline', size: 'large', text: 'signin_with' }); },
      () => { const e = document.getElementById('gErr'); if (e) e.textContent = 'Could not load Google sign-in (no internet?).'; });
  }
  menu.querySelector('#mClose').onclick = closeMenu;
  showMenu(x, y);
}
function treeStorageError() {
  const status = document.getElementById('treeStoreStatus');
  status.textContent = 'Could not save on this browser. Keep this page open and try again.';
  status.hidden = false;
}
function saveCurrentTree() {
  if (viewKey) return true;
  try {
    const catalog = readTrees(), json = ser();
    let item = catalog.trees.find(t => t.id === currentTreeId);
    if (!item) { item = { id: currentTreeId, tree: json, updatedAt: Date.now(), link: noLink() }; catalog.trees.push(item); }
    if (item.tree !== json) item.updatedAt = Date.now();
    item.tree = json; item.link = { ...activeLink }; catalog.active = currentTreeId;
    // Write the complete catalogue first, before changing compatibility mirrors.
    localStorage.setItem('familyTrees', JSON.stringify(catalog));
    localStorage.setItem('familyTree', json);
    for (const [key, value] of [['shareKey', activeLink.key], ['shareSaved', activeLink.saved], ['shareBase', activeLink.base]]) {
      if (value) localStorage.setItem(key, value); else localStorage.removeItem(key);
    }
    document.getElementById('treeStoreStatus').hidden = true;
    return true;
  } catch { treeStorageError(); return false; }
}
function switchTree(id, refresh = true) {
  if (viewKey) return false;
  if (id === currentTreeId) { closeMenu(); return true; }
  if (!save()) return false;
  const item = readTrees().trees.find(t => t.id === id);
  if (!item) return false;
  // Start pending link saves before changing the drawing and its active metadata.
  if (activeLink.key && secretOf(activeLink.key) && ser() !== activeLink.saved && !syncing && syncState !== 'changed') runSync();
  treeHistories.set(currentTreeId, { past: [...past], future: [...future] });
  clearTimeout(syncTimer); syncTimer = null; ++treeEpoch; ++syncJob; syncing = false; syncState = '';
  stopGrow(); resetTreeInput(); closeMenu();
  currentTreeId = id; root = clean(JSON.parse(item.tree)); activeLink = { ...noLink(), ...item.link };
  const historyForTree = treeHistories.get(id);
  past = historyForTree?.past || []; future = historyForTree?.future || []; last = ser();
  mePick = null; lastMeTap = null; hl = null; document.getElementById('relCard').hidden = true;
  if (shaping) toggleShape();
  history.replaceState(null, '', '/create');
  save(); saveHist(); render(); syncUndo(); setSync(''); fit();
  if (refresh && activeLink.key) checkLatest();
  return true;
}
function addLocalTree(tree, link = noLink()) {
  if (viewKey || !save()) return null;
  const catalog = readTrees(), id = newTreeId();
  catalog.trees.push({ id, tree: JSON.stringify(clean(tree)), link: { ...link }, updatedAt: Date.now() });
  try { localStorage.setItem('familyTrees', JSON.stringify(catalog)); }
  catch { treeStorageError(); return null; }
  return switchTree(id, false) ? id : null;
}
// Loading the sample adds a separate tree, preserving the current family.
function startOver(tree) {
  if (viewKey) return;
  const json = JSON.stringify(clean(tree)), existing = readTrees().trees.find(t => !t.link?.key && t.tree === json);
  if (existing) { switchTree(existing.id); fit(); }
  else addLocalTree(tree);
}
function treeName(item) {
  const tree = JSON.parse(item.tree);
  return (tree.title ?? 'રાદડિયા પરિવાર') || tree.name || 'Untitled tree';
}
function openMyTrees(x = 16, y = 65, note = '') {
  if (viewKey) return;
  save();
  const catalog = readTrees();
  menu.innerHTML = '<div class="r"><b style="flex:1">🌳 My trees</b><button id="mClose" aria-label="Close My trees">✕</button></div>'
    + '<small>Saved on this browser. Open a tree to continue editing.</small>'
    + '<button id="treeNew" class="primary tree-new">+ New tree</button>'
    + (note ? '<small role="status">' + esc(note) + '</small>' : '')
    + '<div class="tree-list">' + [...catalog.trees].sort((a,b) => b.updatedAt - a.updatedAt).map(item => {
      const tree = JSON.parse(item.tree), count = all(tree).filter(n => n.name.trim()).length, current = item.id === currentTreeId;
      return '<div class="tree-row' + (current ? ' current' : '') + '" data-tree-id="' + esc(item.id) + '">'
        + '<div class="tree-info"><b>' + esc(treeName(item)) + '</b><small>' + count + ' ' + (count === 1 ? 'person' : 'people') + (current ? ' · Open now' : '') + '</small>'
        + (item.link?.key ? '<small>🔗 ' + esc(item.link.key) + '</small>' : '') + '</div>'
        + '<button data-open>' + (current ? 'Return' : 'Open') + '</button><button data-more aria-label="More options for ' + esc(treeName(item)) + '" aria-expanded="false">⋯</button>'
        + '<div class="tree-actions" hidden><button data-rename>Rename</button><button data-copy>Duplicate</button><button data-remove>Remove</button></div></div>';
    }).join('') + '</div>' + seenHTML();
  menu.querySelector('#mClose').onclick = closeMenu;
  menu.querySelector('#treeNew').onclick = () => openNewTree(x, y);
  menu.querySelectorAll('[data-tree-id]').forEach(row => {
    const id = row.dataset.treeId;
    row.querySelector('[data-open]').onclick = () => switchTree(id);
    row.querySelector('[data-more]').onclick = e => {
      const actions = row.querySelector('.tree-actions'); actions.hidden = !actions.hidden;
      e.currentTarget.setAttribute('aria-expanded', String(!actions.hidden));
    };
    row.querySelector('[data-rename]').onclick = () => openTreeName(id, x, y);
    row.querySelector('[data-copy]').onclick = () => {
      if (!save()) return;
      const item = readTrees().trees.find(t => t.id === id), copy = clean(JSON.parse(item.tree));
      copy.title = treeName(item) + ' (copy)';
      if (addLocalTree(copy)) openMyTrees(x, y, 'Copy created with its own edits. You can share it with a new link.');
    };
    row.querySelector('[data-remove]').onclick = () => confirmRemoveTree(id, x, y);
  });
  menu.onkeydown = e => { if (e.key === 'Escape') closeMenu(); };
  showMenu(x, y, 'trees');
}
// 👁 Trees I've seen: read links opened on this browser or (signed in) any device, newest first.
function seenHTML() {
  const list = Object.entries(seenOf()).sort((a, b) => b[1].at - a[1].at);
  return list.length ? '<b>👁 Trees I\'ve seen</b><div class="tree-list">' + list.map(([k, v]) =>
    '<div class="tree-row"><div class="tree-info"><b>' + esc(v.t) + '</b><small>🔗 ' + esc(k) + ' · ' + new Date(v.at).toLocaleDateString() + '</small></div>'
    + '<a class="btn" href="/s/' + esc(k) + '">View</a></div>').join('') + '</div>' : '';
}
function openNewTree(x = 16, y = 65) { openTreeName(null, x, y); }
function openTreeName(id, x, y) {
  if (viewKey) return;
  const item = id && readTrees().trees.find(t => t.id === id);
  if (id && !item) return;
  menu.innerHTML = '<b>' + (id ? 'Rename tree' : '+ New family tree') + '</b><label class="f">Tree name<input id="treeName" maxlength="100" value="' + esc(item ? treeName(item) : '') + '" placeholder="e.g. પટેલ પરિવાર"></label>'
    + '<small class="tree-error" id="treeFormError" role="status"></small><div class="r end"><button id="treeCancel">Back</button><button id="treeConfirm" class="primary">' + (id ? 'Save name' : 'Create tree') + '</button></div>';
  menu.querySelector('#treeCancel').onclick = () => openMyTrees(x, y);
  const submit = () => {
    const name = menu.querySelector('#treeName').value.trim();
    if (!name) { menu.querySelector('#treeFormError').textContent = 'Enter a name for this tree.'; return; }
    if (id === currentTreeId) { root.title = name; update(); openMyTrees(x, y); }
    else if (id) {
      const catalog = readTrees(), target = catalog.trees.find(t => t.id === id);
      if (!target) return;
      const tree = clean(JSON.parse(target.tree)); tree.title = name;
      target.tree = JSON.stringify(tree); target.updatedAt = Date.now();
      try { localStorage.setItem('familyTrees', JSON.stringify(catalog)); openMyTrees(x, y); }
      catch { treeStorageError(); }
    } else if (!root.title && !root.name && !root.children.length && !activeLink.key) { // this tree is still empty: name it instead of adding another
      root.title = name; root.subtitle = ''; update(); openMenu(root, x, y);
    } else if (addLocalTree({ ...fresh(), title: name, subtitle: '' })) {
      openMenu(root, x, y);
    }
  };
  menu.querySelector('#treeConfirm').onclick = submit;
  menu.onkeydown = e => {
    if (e.key === 'Escape') return openMyTrees(x, y);
    if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); submit(); }
  };
  showMenu(x, y, 'trees'); menu.querySelector('#treeName').focus();
}
function confirmRemoveTree(id, x, y) {
  if (viewKey) return;
  const item = readTrees().trees.find(t => t.id === id);
  if (!item) return;
  menu.innerHTML = '<b>Remove “' + esc(treeName(item)) + '”?</b><small>This removes the saved tree from this browser. Its shared link will keep working.' + (readTrees().trees.length === 1 ? ' An empty tree will open next.' : '') + '</small>'
    + '<div class="r end"><button id="treeCancel">Cancel</button><button id="treeRemove">Remove tree</button></div>';
  menu.querySelector('#treeCancel').onclick = () => openMyTrees(x, y);
  menu.querySelector('#treeRemove').onclick = () => {
    if (!save()) return;
    let catalog = readTrees();
    if (id === currentTreeId) {
      let other = catalog.trees.find(t => t.id !== id);
      if (!other) {
        const nextId = newTreeId();
        other = { id: nextId, tree: JSON.stringify({ ...fresh(), title: 'New family', subtitle: '' }), link: noLink(), updatedAt: Date.now() };
        catalog.trees.push(other);
        try { localStorage.setItem('familyTrees', JSON.stringify(catalog)); } catch { treeStorageError(); return; }
      }
      if (!switchTree(other.id)) return;
    }
    catalog = readTrees(); catalog.trees = catalog.trees.filter(t => t.id !== id);
    try { localStorage.setItem('familyTrees', JSON.stringify(catalog)); treeHistories.delete(id); openMyTrees(x, y); }
    catch { treeStorageError(); }
  };
  menu.onkeydown = e => { if (e.key === 'Escape') openMyTrees(x, y); };
  showMenu(x, y, 'trees');
}
const when = t => {
  const d = new Date(t), today = d.toDateString() === new Date().toDateString();
  return `${today ? 'Today' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' })}, ${d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`;
};
function openShare(x, y, note) {
  const shareCtx = treeContext();
  const $ = id => document.getElementById(id), err = e => e.message === 'Failed to fetch' ? 'No internet connection' : e.message;
  const linkView = note => {
    const key = activeLink.key, url = `${location.origin}/s/${key}`;
    const editUrl = `${location.origin}/e/${key}#${encodeURIComponent(secretOf(key) || '')}`;
    menu.innerHTML = `
      <b>🔗 Share with family</b>
      <span class="pick"><input id="sUrl" readonly value="${esc(url)}"><button id="sCopy">📋 Copy</button></span>
      <button id="sSend" class="primary">📤 Send to family (WhatsApp…)</button>
      <small id="sStatus"></small>
      <small id="sMsg">${note || ''}</small>
      <details><summary>More options</summary><div class="more">
        <a href="${esc(url)}" target="_blank" rel="noopener">Open the link ↗</a>
        <button id="sEdit">🔑 Copy my private edit link</button>
        <small>Only for you: opens this tree for editing on any phone or computer. Don't share it.</small>
        <button id="sVer">↩ Restore a previous version</button><div id="sVers" class="sugg"></div>
        <button id="sNew">✏️ Use a different link name</button>
        <button id="sDel">🗑 Delete this link</button>
      </div></details>
      <div class="r end"><span style="flex:1"></span><button id="mClose">Close</button></div>`;
    setSync(syncState || (ser() === activeLink.saved ? 'ok' : 'pending'));
    $('mClose').onclick = closeMenu;
    $('sUrl').onfocus = e => e.target.select();
    $('sCopy').onclick = () => navigator.clipboard.writeText(url).then(() => $('sMsg').textContent = '📋 Link copied', () => $('sUrl').select());
    if ($('sSend')) $('sSend').onclick = sendTree;
    $('sEdit').onclick = () => navigator.clipboard.writeText(editUrl).then(() => $('sMsg').textContent = '🔑 Edit link copied. Keep it private (e.g. WhatsApp "Message yourself").', () => $('sMsg').textContent = editUrl);
    $('sNew').onclick = () => nameView();
    $('sVer').onclick = async () => {
      const box = $('sVers'); box.innerHTML = '<small>Loading…</small>';
      try {
        const r = await fetch(`/api/share/${key}/versions`, { headers: { 'x-edit-secret': secretOf(key) } });
        if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Could not load versions');
        const vers = await r.json();
        if (!sameTree(shareCtx)) return;
        box.innerHTML = vers.length ? vers.map((v, k) => `<button data-k="${k}">${when(v.at)} <small>· ${v.people} people</small></button>`).join('')
          : '<small>No earlier versions yet. One is kept each time you come back to edit after a break.</small>';
        box.querySelectorAll('button').forEach(b => b.onclick = async () => {
          if (!b.dataset.armed) { b.dataset.armed = 1; b.innerHTML = '↩ Tap again to restore this version <small>(today’s tree is kept as a version too)</small>'; return; }
          root = clean(JSON.parse(vers[+b.dataset.k].tree)); update(); fit(); clearTimeout(syncTimer);
          try { await pushShare(key, secretOf(key), { snapshot: true, force: true }); if (!sameTree(shareCtx)) return; syncState = ''; scheduleSync(); linkView('↩ Restored. Family sees this version now.'); }
          catch (e) { if (sameTree(shareCtx) && $('sMsg')) $('sMsg').textContent = err(e); }
        });
      } catch (e) { box.innerHTML = `<small>${esc(err(e))}</small>`; }
    };
    $('sDel').onclick = async () => {
      const btn = $('sDel');
      if (!btn.dataset.armed) { btn.dataset.armed = 1; btn.textContent = '⚠️ Tap again to delete for everyone'; return; }
      btn.disabled = true; $('sMsg').textContent = 'Deleting…';
      try {
        const r = await fetch('/api/share/' + key, { method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ secret: secretOf(key) }) });
        if (!r.ok && r.status !== 404) throw new Error((await r.json().catch(() => ({}))).error || 'Could not delete the link'); // 404 = already gone
        const sec = secretsOf(); delete sec[key]; localStorage.setItem('shareSecrets', JSON.stringify(sec));
        const catalog = readTrees(), item = catalog.trees.find(t => t.id === shareCtx.id);
        if (item) { item.link = noLink(); localStorage.setItem('familyTrees', JSON.stringify(catalog)); }
        if (!sameTree(shareCtx)) return;
        activeLink = noLink(); save(); clearTimeout(syncTimer); setSync('');
        nameView(); $('sMsg').textContent = '🗑 Link deleted. You can make a new one here.';
      } catch (e) { if (!sameTree(shareCtx) || !$('sMsg')) return; $('sMsg').textContent = err(e); btn.disabled = false; }
    };
    menu.onkeydown = e => { if (e.key === 'Escape') closeMenu(); };
  };
  const nameView = () => {
    menu.innerHTML = `
      <b>🔗 Share with family</b>
      <label class="f">Link name<input id="sKey" placeholder="e.g. radadiya (blank = random)" autocapitalize="off"></label>
      <small id="sMsg">Family can look, zoom and print, but not edit. After this, your changes reach them automatically.</small>
      <div class="r end"><span style="flex:1"></span><button id="mClose">Close</button><button id="mSave" class="primary">Create link</button></div>`;
    const create = async () => {
      const k = $('sKey').value.trim().toLowerCase();
      $('mSave').disabled = true; $('sMsg').textContent = 'Creating…';
      try {
        await pushShare(k, secretsOf()[k] || (globalThis.crypto.randomUUID?.()
          || Array.from(crypto.getRandomValues(new Uint8Array(24)), v => v.toString(16).padStart(2, '0')).join('')));
        if (!sameTree(shareCtx)) return;
        syncState = ''; scheduleSync(); linkView('✅ Link created.');
      } catch (e) { if (!sameTree(shareCtx)) return; $('sMsg').textContent = err(e); $('mSave').disabled = false; }
    };
    $('mClose').onclick = closeMenu;
    $('mSave').onclick = create;
    menu.onkeydown = e => { if (e.isComposing || e.keyCode === 229) return; if (e.key === 'Escape') closeMenu(); if (e.key === 'Enter' && e.target.id === 'sKey') { e.preventDefault(); create(); } };
    $('sKey').focus();
  };
  activeLink.key ? linkView(note) : nameView();
  showMenu(x, y);
}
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


// ---- find a person & "how are we related?" ----
// spot = where a person sits on the drawing (group coords): leaf centre, branch end, or name on the trunk
const spot = n => n.fan && n !== geo.fork
  ? (n.leaf ? [n.x + LEAF / 2 * Math.cos(n.la ?? n.a), n.y - LEAF / 2 * Math.sin(n.la ?? n.a)] : [n.x, n.y])
  : [0, 32 + (geo.trunk.length - 1 - geo.trunk.indexOf(n)) * 34];
const who = n => (n.name || '(no name)') + (n.par ? ` (${n.par.name || '?'})` : '');
let hl = null; // { a, b?, lca? } people to light up
function chainD(n, stop) { // glowing route from a person back toward an ancestor, along the branches
  let d = n.leaf ? `M${spot(n)} L${n.x},${n.y}` : '';
  for (let c = n; c !== stop && c.par; c = c.par) {
    if (c.fan && c !== geo.fork) { d += `M${c.P[3]} C${c.P[2]} ${c.P[1]} ${c.P[0]}`; if (c.par === geo.fork) d += `M0,0 L${spot(geo.fork)}`; }
    else d += `M${spot(c)} L${spot(c.par)}`;
  }
  return d;
}
function drawHighlight() {
  const g = document.getElementById('hl');
  if (!g) return;
  const me = meNode(), mine = me && me.par ? `<path d="${chainD(me)}" stroke="#ffd84a" stroke-width="10" stroke-opacity=".45" fill="none" stroke-linecap="round"/>` : '';
  if (!hl || !nodes.includes(hl.a) || (hl.b && !nodes.includes(hl.b))) { hl = null; g.innerHTML = mine; return; }
  const d = chainD(hl.a, hl.b ? hl.lca : undefined) + (hl.b ? chainD(hl.b, hl.lca) : '');
  const ring = (n, c) => { const [x, y] = spot(n); return `<circle class="ring" cx="${x}" cy="${y}" r="${n.leaf ? 70 : 38}" stroke="${c}"/>`; };
  g.innerHTML = mine + (d ? `<path d="${d}" stroke="#ffd84a" stroke-width="18" stroke-opacity=".6" fill="none" stroke-linecap="round"/><path d="${d}" stroke="#fffbe0" stroke-width="5" fill="none" stroke-linecap="round"/>` : '')
    + ring(hl.a, '#ffb300') + (hl.b ? ring(hl.b, '#ffb300') + (hl.lca !== hl.a && hl.lca !== hl.b ? ring(hl.lca, '#e0533d') : '') : '');
}
const childOf = n => `${esc(n.par.name || '?')}${n.girl ? 'ની દીકરી' : 'નો દીકરો'}`;
// What A is to B, in the words the family uses. Girls (n.girl) get their own words and take "ની"; otherwise brothers are listed eldest first, and a whole
// family line is senior or junior by the brother it comes from (leftmost line = elder), so distant ભાઈ/કાકા get it too.
// Returns the word + whether it takes "ના" (respected elders: કાકા, દાદા…) or "નો" (ભાઈ, ભત્રીજો…).
function relation(A, B) {
  const up = n => { const r = []; for (let c = n; c; c = c.par) r.push(c); return r; };
  const upA = up(A), upB = up(B), lca = upA.find(c => upB.includes(c)), a = upA.indexOf(lca), b = upB.indexOf(lca);
  const g = b - a; // generations A is above B (negative = below)
  // where the two lines split: the brothers they come from, eldest first = senior line
  let elderLine = a > 0 && b > 0 && lca.children.indexOf(upA[a - 1]) < lca.children.indexOf(upB[b - 1]);
  // real age beats the family line when both ages are known: compare A with B's side in A's generation (a cousin: B himself; an uncle: B's father)
  const peer = a > 0 && b > 0 && g >= 0 ? upB[g] : null;
  if (A.born && peer?.born && A.born !== peer.born) elderLine = A.born < peer.born;
  let word, elderTerm = false;
  if (A.girl && a > 0) { // a daughter (girls are leaves here, so never someone's forefather)
    word = b === 0 ? [, 'દીકરી', 'પૌત્રી', 'પ્રપૌત્રી'][a] || `${a} પેઢી નીચેની વંશજ`
      : g === 0 ? (elderLine ? 'મોટી બહેન' : 'નાની બહેન') : g > 0 ? (g === 1 ? 'ફઈ' : `${g - 1} પેઢી ઉપરનાં ફઈ`)
      : [, 'ભત્રીજી', 'પૌત્રી', 'પ્રપૌત્રી'][-g] || `${-g} પેઢી નીચેની વંશજ`;
    return { lca, a, b, g, word, of: 'ની' };
  }
  if (a === 0) { word = [, 'પિતા', 'દાદા', 'પરદાદા'][b] || `${b} પેઢી ઉપરના દાદા`; elderTerm = true; }           // B's own forefather
  else if (b === 0) word = [, 'દીકરો', 'પૌત્ર', 'પ્રપૌત્ર'][a] || `${a} પેઢી નીચેનો વંશજ`;                       // B's own descendant
  else if (g === 0) { word = elderLine ? 'મોટા ભાઈ' : 'નાનો ભાઈ'; elderTerm = elderLine; }                    // same generation
  else if (g > 0) { word = g === 1 ? (elderLine ? 'મોટા બાપા' : 'કાકા') : [, , 'દાદા', 'પરદાદા'][g] || `${g} પેઢી ઉપરના દાદા`; elderTerm = true; }
  else word = [, 'ભત્રીજો', 'પૌત્ર', 'પ્રપૌત્ર'][-g] || `${-g} પેઢી નીચેનો વંશજ`;
  return { lca, a, b, g, word, of: elderTerm ? 'ના' : 'નો' };
}
// the relationship text (Find panel and the tap card share it)
function relationHTML(A, B) {
  const r = relation(A, B), back = relation(B, A), nm = n => `<b>${esc(n.name)}</b>`;
  const say = (x, y, rel) => `<div class="rel">${nm(x)}, ${esc(y.name)}${rel.of} <b class="term">${rel.word}</b> થાય</div>`;
  const higher = r.g > 0 ? A : B, gen = r.g === 0 ? 'બંને એક જ પેઢીમાં' : `${esc(higher.name)} ${Math.abs(r.g)} પેઢી ઉપર`;
  const common = r.lca === A || r.lca === B ? '' : ` · બંનેના વડવા: ${nm(r.lca)} (${r.a} અને ${r.b} પેઢી નીચે)`;
  return { r, html: say(A, B, r) + say(B, A, back) + `<small>પેઢી: ${gen}${common}</small>` };
}
// ponytail: no "passed away" field yet, so an age over 100 is treated as an elder who has passed and is not shown (still used for મોટા/નાના)
const shownAge = n => { const a = ageOf(n); return a !== null && a <= 100 ? a : null; };
// photo + name + age, for the tap card
const personCard = (n, extra = '') => `<div class="who">${n.ph ? `<img src="${photoURL(n.ph)}" alt="">` : ''}<div><b>${esc(n.name)}</b>${extra}${shownAge(n) !== null ? ` <span class="age">${guNum(shownAge(n))} વર્ષ</span>` : ''}</div></div>`;
// Tap two people on the tree (read-only links): the first lights up his line, the second shows how they're related.
function tapPerson(n) {
  const card = document.getElementById('relCard'), body = card.firstElementChild;
  if (hl && !hl.b && hl.a === n) return clearRel(); // tapping him again = deselect
  if (!hl || hl.b) {
    hl = { a: n };
    body.innerHTML = `${personCard(n, n.par ? ` <small>· ${childOf(n)}</small>` : '')}<small>👆 હવે બીજા કોઈ નામ પર ટૅપ કરો, બંનેનો સંબંધ દેખાશે</small>
      <div><button class="me" onclick="setMe(hl.a)">👤 આ હું છું: બધા મારા શું થાય તે બતાવો</button></div>`;
  } else {
    const { r, html } = relationHTML(hl.a, n);
    hl = { a: hl.a, b: n, lca: r.lca };
    body.innerHTML = (hl.a.ph || n.ph || shownAge(hl.a) !== null || shownAge(n) !== null ? `<div class="pair">${personCard(hl.a)}${personCard(n)}</div>` : '') + html;
  }
  card.hidden = false; drawHighlight();
}
function clearRel() { hl = null; drawHighlight(); document.getElementById('relCard').hidden = true; }
// smooth pan/zoom so the given drawing points fill the free part of the screen
function flyTo(pts, keepZoom = false) {
  cancelAnimationFrame(flyFrame);
  const xs = pts.map(p => p[0] + geo.ox), ys = pts.map(p => p[1] + geo.oy), r = scroller.getBoundingClientRect();
  // keep clear of the open panel: phone = it covers the top, desktop = it floats on one side
  const m = menu.style.display !== 'none' && menu.getBoundingClientRect(), phone = innerWidth <= 700;
  const top = m && phone ? Math.max(0, m.bottom - r.top) : 0, left = m && !phone && m.left < r.width / 2 ? Math.max(0, m.right - r.left) : 0;
  const right = m && !phone && !left ? Math.max(0, r.right - m.left) : 0;
  const cw = Math.max(160, r.width - left - right), ch = Math.max(120, r.height - top);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const z2 = keepZoom ? z : Math.max(0.05, Math.min(1.1, cw / (x1 - x0 + 280), ch / (y1 - y0 + 280)));
  const t2 = [left + cw / 2 - (x0 + x1) / 2 * z2, top + ch / 2 - (y0 + y1) / 2 * z2], from = [tx, ty, z], t0 = performance.now();
  const stepF = now => {
    const k = Math.min(1, (now - t0) / 450), e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
    tx = from[0] + (t2[0] - from[0]) * e; ty = from[1] + (t2[1] - from[1]) * e; z = from[2] + (z2 - from[2]) * e;
    applyZoom();
    flyFrame = k < 1 ? requestAnimationFrame(stepF) : 0;
  };
  flyFrame = requestAnimationFrame(stepF);
}
// Type-to-search person picker (Find, Move under): matching names with their father as tappable rows.
// onPick(person) on a pick, onPick(null) while typing / cleared. Enter picks the first match.
const loose = s => s.toLowerCase().replace(/ૂ/g, 'ુ').replace(/ી/g, 'િ'); // મુળા finds મૂળા: short/long vowels don't matter
function attachPicker(inp, list, clearBtn, pool, onPick) {
  const sync = () => { clearBtn.hidden = !inp.value; };
  inp.oninput = () => {
    onPick(null); sync();
    const q = loose(inp.value.trim());
    const hits = q ? pool().filter(n => loose(n.name).includes(q)).slice(0, 8) : [];
    list.innerHTML = hits.map(n => `<button type="button" data-p="${n.i}">${esc(n.name || '(નામ નથી)')}${n.par ? `<small> · ${childOf(n)}</small>` : ''}</button>`).join('')
      || (q ? '<small>આ નામનું કોઈ નથી</small>' : '');
    list.querySelectorAll('button').forEach(b => b.onclick = () => { const n = nodes[+b.dataset.p]; inp.value = n.name; list.innerHTML = ''; sync(); onPick(n); });
  };
  inp.onkeydown = e => {
    const first = list.querySelector('button');
    if (e.key === 'Enter' && !e.isComposing && first) { e.preventDefault(); e.stopPropagation(); first.click(); }
  };
  clearBtn.onclick = () => { inp.value = ''; list.innerHTML = ''; sync(); onPick(null); inp.focus(); };
  sync();
}
let findTap = null;
function openFindMe(x, y) {
  stopGrow(); document.getElementById('relCard').hidden = true;
  menu.innerHTML = `
    <b>👤 ${meNode() ? 'બીજું નામ પસંદ કરો' : 'મારા સંબંધ'}</b>
    <small>તમારું નામ પસંદ કરો, ને જુઓ કે વૃક્ષમાં દરેક તમારા શું થાય: પિતા, કાકા, ભાઈ…</small>
    <label class="f">તમારું નામ<span class="pick"><input id="meQ" placeholder="તમારું નામ લખો" autocomplete="off"><button id="meX" type="button" title="ભૂંસો">✕</button></span></label>
    <div id="meS" class="sugg"></div>
    <small>કે પછી વૃક્ષ પર તમારા નામ પર ટૅપ કરો.</small>
    <div class="r end"><span style="flex:1"></span><button id="mClose">બંધ કરો</button></div>`;
  const $ = id => document.getElementById(id);
  attachPicker($('meQ'), $('meS'), $('meX'), () => nodes, n => { if (n) setMe(n); });
  findTap = n => setMe(n);
  $('mClose').onclick = closeMenu;
  menu.onkeydown = e => { if (e.key === 'Escape') closeMenu(); };
  showMenu(x, y, 'find');
  if (innerWidth > 700) $('meQ').focus();
}
function openFind(x, y) {
  stopGrow();
  stopGrow(); document.getElementById('relCard').hidden = true;
  const sel = { A: hl?.a || null, B: hl?.b || null };
  const field = (k, label, ph) => `
    <label class="f">${label}<span class="pick"><input id="f${k}" placeholder="${ph}" autocomplete="off" value="${sel[k] ? esc(sel[k].name) : ''}"><button id="x${k}" type="button" title="ભૂંસો">✕</button></span></label>
    <div id="s${k}" class="sugg"></div>`;
  menu.innerHTML = `
    <b>🔍 નામ શોધો</b>
    ${field('A', 'કોને શોધવા છે?', 'નામ લખો')}
    ${field('B', 'બીજું નામ <span style="font-weight:400">(બંનેનો સંબંધ જોવો હોય તો)</span>', 'બીજું નામ')}
    <small>કે પછી વૃક્ષ પર બે નામ પર ટૅપ કરો.</small>
    <div id="fOut"></div>
    <div class="r end"><button id="fSwap" title="બંને નામ અદલાબદલી">⇅ અદલાબદલી</button><span style="flex:1"></span><button id="mClose" class="primary">થઈ ગયું</button></div>`;
  const $ = id => document.getElementById(id), out = $('fOut');
  const show = (fly = true) => {
    const A = sel.A || sel.B, B = sel.A ? sel.B : null; // only one filled in (either box) = show that person
    $('fSwap').hidden = !(A && B);
    if (!A) { hl = null; drawHighlight(); out.innerHTML = ''; return; }
    if (!B || B === A) {
      hl = { a: A }; drawHighlight(); if (fly) flyTo([spot(A)]);
      out.innerHTML = `<small>${B === A ? 'આ એ જ વ્યક્તિ છે, બીજું નામ પસંદ કરો. ' : ''}<b>${esc(A.name)}</b>થી <b>${esc(root.name)}</b> સુધીની પેઢીઓ વૃક્ષ પર દેખાય છે.</small>
        <div><button class="me" id="fMe">👤 આ હું છું: બધા મારા શું થાય તે બતાવો</button></div>`;
      $('fMe').onclick = () => setMe(A);
      return;
    }
    const { r, html } = relationHTML(A, B);
    hl = { a: A, b: B, lca: r.lca }; drawHighlight(); if (fly) flyTo([spot(A), spot(B), spot(r.lca)]);
    out.innerHTML = html;
  };
  for (const k of ['A', 'B']) attachPicker($('f' + k), $('s' + k), $('x' + k), () => nodes, n => { sel[k] = n; show(); });
  $('fSwap').onclick = () => { [sel.A, sel.B] = [sel.B, sel.A]; $('fA').value = sel.A?.name || ''; $('fB').value = sel.B?.name || ''; $('xA').hidden = !$('fA').value; $('xB').hidden = !$('fB').value; show(); };
  findTap = n => { // tapping people on the tree fills the boxes: first person, then second, then starts over
    const k = !sel.A || sel.B ? 'A' : 'B';
    if (k === 'A') { sel.B = null; $('fB').value = ''; $('xB').hidden = true; $('sB').innerHTML = ''; }
    sel[k] = n; $('f' + k).value = n.name; $('x' + k).hidden = false; $('s' + k).innerHTML = '';
    show(false);
  };
  $('mClose').onclick = closeMenu;
  menu.onkeydown = e => { if (e.key === 'Escape') closeMenu(); };
  showMenu(x, y, 'find');
  show();
  if (!sel.A && innerWidth > 700) $('fA').focus(); // phones: don't pop the keyboard, tapping the tree is easier
}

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

// ---- send the tree on WhatsApp (or any app): a ready-made Gujarati message + the link ----
function sendTree() {
  const url = shareURL();
  if (!url) return openShare(innerWidth / 2 - 150, 70); // no link yet: create one first
  let people = 0, gens = 0; (function w(n, d) { people++; gens = Math.max(gens, d); n.children.forEach(c => w(c, d + 1)); })(root, 1);
  const title = root.title ?? 'રાદડિયા પરિવાર';
  const text = `🌳 *${title}: આપણું કુટુંબ વૃક્ષ*\n${root.name ? root.name + 'થી ' : ''}આજ સુધીની ${gens} પેઢી, ${people} સભ્યો, એક જ વૃક્ષ પર! 🙏\n\n`
    + `👤 *મારા સંબંધ*: તમારું નામ પસંદ કરો, દરેક વ્યક્તિ તમારા શું થાય તે દેખાશે (કાકા, મોટા બાપા, ભાઈ…)\n`
    + `🤝 કોઈ પણ બે નામ પર ટૅપ કરો, બંને વચ્ચેનો સંબંધ દેખાશે\n▶ *ઊગતું જુઓ*: વૃક્ષને પેઢી દર પેઢી ઊગતું જુઓ\n`
    + `🌳 *3Dમાં જુઓ*: ${url}?3d`;
  if (navigator.share) navigator.share({ title, text, url }).catch(() => {}); // phone: WhatsApp & co.
  else open(`https://wa.me/?text=${encodeURIComponent(`${text}\n\n👉 ${url}`)}`, '_blank'); // computer: WhatsApp Web
}

// ---- Print / poster: choose the paper, optionally add a QR code to the share link, leaves repainted sharper ----
const shareURL = () => { const k = viewKey || activeLink.key; return k ? `${location.origin}/s/${k}` : null; };
let qrLoading = null;
const loadQR = () => {
  if (window.qrcode) return Promise.resolve();
  if (qrLoading) return qrLoading;
  qrLoading = new Promise((resolve, reject) => {
    const sc = document.createElement('script');
    const finish = ok => {
      clearTimeout(timer); sc.onload = sc.onerror = null; sc.remove();
      if (ok && window.qrcode) resolve();
      else reject(new Error('QR code could not be loaded.'));
    };
    const timer = setTimeout(() => finish(false), 5000);
    sc.src = 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js';
    sc.onload = () => finish(true); sc.onerror = () => finish(false);
    document.head.append(sc);
  }).catch(error => { qrLoading = null; throw error; });
  return qrLoading;
};
function resetTreeInput() {
  if (dragMoved && (shapeDrag || labelDrag)) { pinch = null; pointerEnd({ pointerId: -1 }); }
  touches.clear(); pinch = null; drag = labelDrag = shapeDrag = null;
  lastMeTap = lastTouchActivation = null; dragMoved = false;
  cancelAnimationFrame(liveFrame); liveFrame = 0;
  cancelAnimationFrame(flyFrame); flyFrame = 0;
  document.getElementById('dragcover').style.display = 'none';
}
function settleTree() { stopGrow(); resetTreeInput(); }
const PAPERS = { A4: [297, 210], A3: [420, 297], A2: [594, 420], A1: [841, 594] };
function printDimensions(size, width = W, height = H) {
  const [pw, ph] = PAPERS[size], scale = Math.min((pw - 16) / width, (ph - 16) / height) * .995;
  return [(width * scale).toFixed(2), (height * scale).toFixed(2)];
}
async function printImage() {
  if (folPaint) await folPaint.ready;
  const k = Math.min(1.5, Math.sqrt(4e6 / (W * H)));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.floor(W * k)); c.height = Math.max(1, Math.floor(H * k));
  const g = c.getContext('2d');
  if (!g) throw new Error('This phone could not prepare the picture. Please try again.');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  const fol = document.getElementById('folc');
  if (fol.width) g.drawImage(fol, 0, 0, c.width, c.height);
  const copy = svg.cloneNode(true);
  copy.querySelector('#growLines')?.remove();
  copy.querySelector('#hl')?.replaceChildren(); copy.querySelector('#handles')?.replaceChildren();
  copy.querySelectorAll('.tag, .privacy, .ps-far').forEach(t => t.remove());
  copy.querySelectorAll('.ps-hidename').forEach(t => t.setAttribute('visibility', 'hidden')); // medallion style: pictures show the zoomed-in look
  copy.querySelectorAll('[data-grow]').forEach(e => { e.style.animation = ''; delete e.dataset.grow; });
  copy.querySelectorAll('g[fill="url(#barkp)"]').forEach(e => e.setAttribute('fill', '#5a3418'));
  [...copy.querySelectorAll('text')].filter(t => t.querySelector('a')).forEach(t => t.remove()); // real credit links sit over the picture
  copy.setAttribute('font-family', "'Noto Serif Gujarati', 'Noto Sans Gujarati', 'Gujarati Sangam MN', Shruti, serif");
  copy.setAttribute('width', c.width); copy.setAttribute('height', c.height);
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)], { type: 'image/svg+xml' }));
  let timer;
  try {
    const image = new Image(); image.src = url;
    await Promise.race([image.decode(), new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('The print picture took too long. Please try again.')), 10000);
    })]);
    g.drawImage(image, 0, 0, c.width, c.height);
    const picture = c.toDataURL('image/jpeg', .94);
    if (!picture.startsWith('data:image/jpeg')) throw new Error('This phone could not prepare the picture. Please try again.');
    return picture;
  } finally { clearTimeout(timer); URL.revokeObjectURL(url); c.width = c.height = 0; }
}
function showPrintPreview(preview, picture, qr, size) {
  const frame = typeof picture === 'string' ? { src: picture, width: W, height: H } : picture;
  const [pw] = printDimensions(size, frame.width, frame.height), title = esc(root.title || 'Family Tree');
  const fontLink = frame.labels ? document.querySelector('link[href^="https://fonts.googleapis.com/"]')?.outerHTML : '';
  preview.document.open();
  preview.document.write(`<!doctype html><html lang="gu"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} — Print</title>${fontLink || ''}<style>
    * { box-sizing: border-box; } body { margin: 0; background: #eee; color: #4a2c12; font: 15px/1.4 system-ui,sans-serif; }
    header { padding: 12px; } nav { display: flex; flex-wrap: wrap; gap: 8px; }
    button { min-height: 44px; padding: 10px 14px; border: 1px solid #b89a7a; border-radius: 8px; font: 600 15px system-ui; background: #fffaf2; color: #4a2c12; }
    #printNow { background: #6b3e1e; color: white; } button:disabled { opacity: .5; }
    #sheet { position: relative; width: 100%; max-width: 1000px; aspect-ratio: ${frame.width} / ${frame.height}; margin: auto; background: white; overflow: hidden; }
    #poster { display: block; width: 100%; height: 100%; object-fit: contain; }
    .printLabels { position: absolute; inset: 0; width: 100%; height: 100%; font-family: 'Noto Serif Gujarati', 'Gujarati Sangam MN', Shruti, serif; }
    #printQR { position: absolute; right: 1%; top: 1%; width: 14%; padding: 1%; border: 1px solid #d6b896; border-radius: 4px; background: #fffaf2; font-size: clamp(4px, 1.5vw, 10px); text-align: center; }
    #printQR:empty { display: none; } #printQR a { display: flex; flex-direction: column; align-items: center; gap: 1mm; color: inherit; text-decoration: none; }
    #printQR svg { display: block; width: 100%; height: auto; }
    footer { position: absolute; bottom: 0; right: 1mm; font-size: 7pt; } footer a { color: #6b4a22; }
    @media print { @page { size: ${size} landscape; margin: 8mm; } html,body { margin: 0; background: white; } header { display: none; }
      #sheet { width: ${pw}mm; max-width: 100%; height: auto; } #printQR { width: auto; right: 2mm; top: 2mm; padding: 2mm; border-radius: 2mm; font-size: 7.5pt; } #printQR svg { width: 22mm; height: 22mm; } * { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
    </style></head><body><header><nav><button id="printNow" disabled>Print / Save PDF</button><button id="backToTree">Back to tree</button></nav>
    <p id="printHint">Preparing the picture…</p></header><main id="sheet"><img id="poster" alt="Family tree" src="${frame.src}">${frame.labels || ''}
    <aside id="printQR">${qr}</aside><footer><a href="https://family-tree-creator.pages.dev">family-tree-creator.pages.dev</a> · app by <a href="https://www.linkedin.com/in/ushank-radadiya/">Ushank Radadiya</a></footer></main></body></html>`);
  preview.document.close();
  // Run the print controls in the new tab itself, even if iOS suspends its opener.
  const controls = preview.document.createElement('script');
  controls.textContent = "const image=document.getElementById('poster'),button=document.getElementById('printNow'),hint=document.getElementById('printHint');const ready=async()=>{await document.fonts.ready;button.disabled=false;hint.textContent='Ready. Tap Print / Save PDF to open the print sheet.'};image.onload=ready;image.onerror=()=>{hint.textContent='The picture could not load. Go back and try again.'};if(image.complete&&image.naturalWidth)ready();button.onclick=()=>{try{window.print()}catch(e){hint.textContent='Could not open printing. Please try Safari’s Share → Print.'}};document.getElementById('backToTree').onclick=()=>window.close();";
  preview.document.body.append(controls);
}
let printSequence = 0;
function openPrint(x, y) {
  settleTree();
  const capture3D = window.captureTree3DForPrint;
  const session = ++printSequence, url = shareURL();
  menu.innerHTML = `
    <b>🖨 Print / PDF</b>
    <label class="r">Paper <select id="pSize" style="flex:none">${['A4', 'A3', 'A2', 'A1'].map(z => `<option${z === (localStorage.getItem('paper') || 'A4') ? ' selected' : ''}>${z}</option>`).join('')}</select><small>landscape · choose the same in the print window</small></label>
    <label class="r"><input id="pQR" type="checkbox" ${url ? 'checked' : 'disabled'}> Add a QR code: scan to open the family tree</label>
    ${url ? '' : '<small>To add a QR code, create a share link first (🔗 Share).</small>'}
    <small id="pMsg">Choose “Save as PDF” in the print sheet to keep a copy.</small>
    <div class="r end"><span style="flex:1"></span><button id="mClose">Cancel</button><button id="pGo" class="primary">Print…</button></div>`;
  const $ = id => document.getElementById(id);
  $('mClose').onclick = () => { ++printSequence; closeMenu(); };
  const mobile = matchMedia('(pointer: coarse)').matches || innerWidth <= 700;
  if (mobile || capture3D) {
    const button = $('pGo'), message = $('pMsg'), paper = $('pSize');
    const qrReady = url ? loadQR().then(() => true, () => false) : Promise.resolve(false);
    let captureVersion = 0;
    const prepare = () => {
      const version = ++captureVersion;
      const format = Object.hasOwn(PAPERS, paper.value) ? paper.value : 'A4';
      button.disabled = true; message.textContent = 'Preparing your print preview…';
      // Prepare while this tab is visible. A blank new tab can suspend its opener on iOS.
      const picture = capture3D ? capture3D(format) : printImage();
      Promise.all([picture, qrReady])
        .then(([picture, hasQR]) => {
          if (version !== captureVersion || session !== printSequence || menu.dataset.mode !== 'print') return;
          button.disabled = false; button.textContent = 'Open print preview';
          message.textContent = hasQR || !url ? 'Your print preview is ready.' : 'Ready without a QR code; the family link will be included.';
          button.onclick = () => {
            const size = Object.hasOwn(PAPERS, $('pSize').value) ? $('pSize').value : 'A4';
            let qrHTML = '';
            if ($('pQR').checked && url) {
              const [host, ...rest] = url.replace(/^https?:\/\//, '').split('/');
              if (hasQR) {
                const q = qrcode(0, 'M'); q.addData(url); q.make();
                qrHTML = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
              }
              qrHTML = `<a href="${esc(url)}">${qrHTML}<span>Open the family tree</span><b>${esc(host)}<br>/${esc(rest.join('/'))}</b></a>`;
            }
            const preview = window.open('', '_blank');
            if (!preview) { message.textContent = 'Please allow the print preview to open, then try again.'; return; }
            try {
              try { localStorage.setItem('paper', size); } catch {}
              showPrintPreview(preview, picture, qrHTML, size);
              closeMenu();
            } catch { message.textContent = 'Could not open the preview. Please try again.'; preview.close(); }
          };
        }).catch(error => {
          if (version !== captureVersion || session !== printSequence || menu.dataset.mode !== 'print') return;
          message.textContent = error.message || 'Could not prepare the print. Please try again.';
          button.disabled = false; button.textContent = 'Try again'; button.onclick = () => openPrint(x, y);
        });
    };
    if (capture3D) paper.onchange = prepare;
    showMenu(x, y, 'print');
    prepare();
    return;
  }
  $('pGo').onclick = async () => {
    const size = Object.hasOwn(PAPERS, $('pSize').value) ? $('pSize').value : 'A4', qr = $('pQR').checked;
    const button = $('pGo'), message = $('pMsg');
    button.disabled = true; message.textContent = 'Preparing your print…';
    try {
      try { localStorage.setItem('paper', size); } catch {}
      let qrHTML = '';
      if (qr && url) {
        try {
          await loadQR();
          const q = qrcode(0, 'M'); q.addData(url); q.make();
          const [host, ...rest] = url.replace(/^https?:\/\//, '').split('/');
          qrHTML = `<a href="${esc(url)}">${q.createSvgTag({ cellSize: 4, margin: 2, scalable: true })}<span>Scan or tap to open</span><b>${esc(host)}<br>/${esc(rest.join('/'))}</b></a>`;
        } catch { message.textContent = 'QR code unavailable. Preparing the print without it…'; }
      }
      if (session !== printSequence || menu.dataset.mode !== 'print') return;
      const [pw, ph] = printDimensions(size);
      document.getElementById('pageSize').textContent = `@media print { @page { size: ${size} landscape; margin: 8mm; } #wrap { width: ${pw}mm !important; height: ${ph}mm !important; aspect-ratio: auto; } }`;
      document.getElementById('posterQR').innerHTML = qrHTML;
      if (lastFol) await paintFoliage(...lastFol, Math.min(4, Math.sqrt(24e6 / (W * H))));
      if (session !== printSequence || menu.dataset.mode !== 'print') { if (lastFol) await paintFoliage(...lastFol); return; }
      closeMenu(); print();
    } catch (error) {
      message.textContent = error.message || 'Could not prepare the print. Please try again.';
      if (lastFol) await paintFoliage(...lastFol).catch(() => {});
    } finally { button.disabled = false; }
  };
  showMenu(x, y, 'print');
}
addEventListener('beforeprint', settleTree);
addEventListener('afterprint', () => { settleTree(); if (lastFol) paintFoliage(...lastFol).catch(() => { folPaint = null; }); });
addEventListener('pagehide', settleTree);
document.addEventListener('visibilitychange', () => { if (document.hidden) settleTree(); });
addEventListener('pageshow', e => {
  if (e.persisted) { settleTree(); if (lastFol) { folPaint = null; paintFoliage(...lastFol).catch(() => {}); } }
});

// Print: CSS in @media print scales the tree to the paper (svg viewBox + canvas at 100%).


let fitW = innerWidth;
addEventListener('resize', () => { if (innerWidth !== fitW) { fitW = innerWidth; fit(); } });
if (!viewKey) save();
const editOpenCtx = treeContext();
syncUndo(); // Draw once after shared data and fonts are ready.
const shared = viewKey && fetch('/api/share/' + viewKey)
  .then(r => r.ok ? r.json() : Promise.reject())
  .then(t => { root = clean(t); if (!embed) syncSeen({ [viewKey]: { t: (root.title ?? 'રાદડિયા પરિવાર') || root.name || viewKey, s: root.subtitle ?? 'Radadiya Parivar', at: Date.now() } }); return true; })
  .catch(() => { root = { ...fresh(), name: 'Link not found' }; forgetSeen(viewKey); return false; });
const opened = editKey && fetch('/api/share/' + editKey, { headers: { 'x-edit-secret': editSecret } })
  .then(async r => {
    if (!r.ok || r.headers.get('x-owner') !== '1') throw 0;
    return { tree: clean(await r.json()), base: r.headers.get('x-saved-at') || 0 };
  })
  .then(({ tree, base }) => {
    if (!sameTree(editOpenCtx)) return false;
    const existing = readTrees().trees.find(t => t.link?.key === editKey);
    const link = { key: editKey, saved: JSON.stringify(tree), base };
    if (existing) {
      if (!switchTree(existing.id, false)) return false;
      root = tree; activeLink = link; update();
    } else if (!addLocalTree(tree, link)) return false;
    localStorage.setItem('shareSecrets', JSON.stringify({ ...secretsOf(), [editKey]: editSecret }));
    backupSecrets();
    history.replaceState(null, '', '/e/' + editKey); // shows which tree you're editing; the secret stays out of the address bar
    return true;
  }, () => { history.replaceState(null, '', '/create'); return false; })
fetch('/api/me', { cache: 'no-store' }).then(async r => {
  const a = await r.json();
  if (r.ok) { gotAccount(a); if (!viewKey && !a.admin) showGate(); } else { googleClientId = a.clientId; setLoginBtn(); if (!viewKey && googleClientId) showGate(); }
}).catch(() => {}); // ponytail: offline = no gate; the server still refuses new links without sign-in
Promise.all([shared || opened, document.fonts.ready]).then(([ok]) => {
  treeReady = true; render(); fit(); // final draw; its leaves lift the loader
  if (embed && viewKey) setTimeout(grow, 700); // homepage demo: show it growing once
  if (!viewKey && !editKey && new URLSearchParams(location.search).has('new')) { history.replaceState(null, '', '/create'); openNewTree(...menuAt()); } // homepage "+ new tree"
  if (!localStorage.getItem('coachSeen')) { // one-time hint for first-time visitors; gone after the first tap on the tree
    const c = document.getElementById('coach');
    c.innerHTML = viewKey ? '👆 બે નામ પર ટૅપ કરો<small>જુઓ કે એ બંને એકબીજાના શું થાય</small>' : '👆 કોઈ નામ પર ટૅપ કરો<small>નામ બદલો કે બાળક ઉમેરો</small>';
    c.hidden = false;
    const done = () => { c.hidden = true; try { localStorage.setItem('coachSeen', '1'); } catch {} };
    c.onclick = done; document.getElementById('scroll').addEventListener('pointerdown', done, { once: true });
  }
  if (!viewKey && !editKey && activeLink.key) checkLatest();
  if (!editKey) return;
  if (ok) return openShare(innerWidth / 2 - 135, 70, `✅ Opened your tree “${esc(editKey)}”. Changes you make here reach family automatically.`);
  menu.innerHTML = `<b>⚠️ This edit link doesn't work</b><small>It may have been deleted, or only part of it was copied. The tree on this device is unchanged.</small><div class="r end"><button id="mClose" class="primary">OK</button></div>`;
  document.getElementById('mClose').onclick = closeMenu;
  showMenu(innerWidth / 2 - 135, 70);
});
