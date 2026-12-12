// Default 3D view for shared trees. The editor, flat links and homepage embeds can skip this module.
// Takes the tree the app has already drawn (#svg + the painted leaves #folc) and builds it in 3D:
// round wood along every branch (width measured from the drawing), 3D named leaves, names laid on top.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS3DRenderer, CSS3DObject } from 'three/addons/renderers/CSS3DRenderer.js';

const wait = ms => new Promise(r => setTimeout(r, ms));

// wait for the app: data loaded and the leaves painted (the loader goes away then)
while (!document.getElementById('loader')?.classList.contains('done')) await wait(150);
await wait(50);

const PHONE = matchMedia('(pointer: coarse)').matches || innerWidth <= 700;
const renderer = new THREE.WebGLRenderer({ antialias: !PHONE, alpha: true, stencil: true });   // stencil: the crown's sharp patch   // creation failure leaves the flat renderer visible

const live = document.getElementById('svg');
const W = +live.getAttribute('width'), H = +live.getAttribute('height');
const m = /translate\(([-\d.e]+)[ ,]+([-\d.e]+)/.exec(live.querySelector(':scope > g').getAttribute('transform'));
const TX = +m[1], TY = +m[2];
const toW = (x, y) => new THREE.Vector3(x + TX - W / 2, H / 2 - (y + TY), 0);   // drawing -> world, y up, centred

// people, numbered like the drawing's data-i (depth first, eldest first)
const nodes = [];
(function walk(n, par) { const me = { person: n, par, i: nodes.length, kids: n.children.length, girl: !!n.girl }; nodes.push(me); n.children.forEach(c => walk(c, me)); })(root, null);

// a hidden copy of the drawing, only to measure branch lines and wood widths
const meas = live.cloneNode(true);
meas.removeAttribute('id');
meas.style.cssText = 'position:absolute;left:-99999px;top:0;visibility:hidden;pointer-events:none';
document.body.appendChild(meas);
const woodPaths = key => [...meas.querySelectorAll(`[data-b="${key}"]`)].flatMap(e => e.tagName === 'path' ? [e] : [...e.querySelectorAll('path')]);
const pt = new DOMPoint();
const inside = (paths, x, y) => { pt.x = x; pt.y = y; return paths.some(e => e.isPointInFill(pt)); };
function halfWidth(paths, x, y, nx, ny) {      // half the drawn wood's width at (x,y) across (nx,ny)
  if (!inside(paths, x, y)) return 0;
  const side = s => { let lo = 0, hi = 140; for (let k = 0; k < 9; k++) { const mid = (lo + hi) / 2; inside(paths, x + nx * mid * s, y + ny * mid * s) ? lo = mid : hi = mid; } return lo; };
  return (side(1) + side(-1)) / 2;
}

// ---------- page: our own layer over the app (header and dock stay on top) ----------
const box = document.createElement('div');
box.id = 't3d';
box.innerHTML = `<div class="zoom3"><button data-z="in" aria-label="નજીક">+</button><div class="track"><input type="range" min="0" max="100" step="0.5" aria-label="ઝૂમ"></div><button data-z="out" aria-label="દૂર">−</button><button data-z="home" aria-label="આખું વૃક્ષ" class="home">⤢</button></div>`;
document.body.appendChild(box);
const bw = () => box.clientWidth, bh = () => box.clientHeight;   // the 3D view = the space between the top and the bottom bar
// phones draw at up to 2× (their screens are 2.5–3×; 1.5× made all 3D text soft). ponytail: fixed cap, drop to 1.5
// while a finger is down if old phones stutter
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(bw(), bh());
renderer.shadowMap.enabled = !PHONE;                       // shadows = a second drawing pass: computers only
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
box.prepend(renderer.domElement);
const css = new CSS3DRenderer();
css.setSize(bw(), bh());
css.domElement.className = 'names3';
box.appendChild(css.domElement);

const scene = new THREE.Scene();
// Round tree: the flat drawing is laid on part of a big upright drum round the trunk, so its sides curve back.
// Turn round it and you see the side branches open up instead of a flat card. Names are separate cards (below).
const BEND = 0.55;                                                // how far (radians) the drawing's side edges curve back
const BR = W / 2 / BEND, BX = toW(0, 0).x;                        // drum radius, trunk's x
const bendAngle = x => (x - BX) / BR;
function bend(v) {                                                // flat drawing point (z = depth) -> on the drum
  const a = bendAngle(v.x), r = BR + v.z;
  v.x = BX + r * Math.sin(a); v.z = r * Math.cos(a) - BR;
  return v;
}
function bendGeo(g) {
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let k = 0; k < p.count; k++) { bend(v.fromBufferAttribute(p, k)); p.setXYZ(k, v.x, v.y, v.z); }
  g.computeVertexNormals();
  return g;
}
const bentPlane = z => bendGeo(new THREE.PlaneGeometry(W, H, 64, 1).translate(0, 0, z));   // a flat sheet at depth z, on the drum
const camera = new THREE.PerspectiveCamera(32, bw() / bh(), 10, 20000);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.minAzimuthAngle = -THREE.MathUtils.degToRad(90);
controls.maxAzimuthAngle = THREE.MathUtils.degToRad(90);
controls.minPolarAngle = THREE.MathUtils.degToRad(50);
controls.maxPolarAngle = THREE.MathUtils.degToRad(98);
controls.screenSpacePanning = true;
// like the flat tree and maps: drag = move. Turn = two fingers, right-drag, Shift+drag, or tilting the phone.
controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };
controls.zoomSpeed = 1; // pinch follows the ratio between finger distances, like the flat view

// Neutral light keeps the flat tree's palette while the bark and leaf shapes still catch light.
scene.add(new THREE.AmbientLight(0xffffff, 2.35));
const sun = new THREE.DirectionalLight(0xffffff, 1.15);
sun.position.set(W * 0.5, H * 0.9, W * 0.8);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -W * 0.8, right: W * 0.8, top: H * 0.9, bottom: -H * 0.9, near: 10, far: W * 4 });
scene.add(sun);

// bark = the app's own bark picture
const ROOT_FLARE = 0.35, ROOTS = 7;                                // trunk widening at the ground, number of roots
const BARK_TILE = 128, WOOD = 1.15, LEAF_CURL = 0.035;
// the flat view's bark tile, drawn 4× bigger (1024 px, 8 px per drawing unit; no JPEG blur) so the bark stays sharp up close
const barkTex = new THREE.CanvasTexture(barkCanvas(1024));
barkTex.wrapS = barkTex.wrapT = THREE.RepeatWrapping;
barkTex.colorSpace = THREE.SRGBColorSpace;
barkTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
// bumpy bark: a relief (normal) map drawn here, 512×512, tiles both ways. Ridges run along the branch (texture v),
// so the light catches them like real bark; a few deeper cracks between ridges.
const barkBump = (() => {
  const S = 512, hgt = new Float32Array(S * S), rnd = (a => () => (a = (a * 16807) % 2147483647) / 2147483647)(7);
  const waves = Array.from({ length: 9 }, (_, k) => ({ f: [3, 5, 7, 9, 12, 16, 21, 27, 34][k], a: 1 / (1 + k * 0.6), ph: rnd() * 6.28, wob: rnd() * 0.6, wf: 1 + Math.floor(rnd() * 3) }));
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = y / S;
    let h = 0;
    for (const w of waves) h += w.a * Math.sin(2 * Math.PI * (w.f * u + w.wob * Math.sin(2 * Math.PI * w.wf * v)) + w.ph);
    hgt[y * S + x] = h - 1.6 * Math.max(0, Math.sin(2 * Math.PI * (6 * u + 0.15 * Math.sin(2 * Math.PI * 2 * v)))) ** 8;   // cracks
  }
  const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), img = g.createImageData(S, S), at = (x, y) => hgt[((y + S) % S) * S + (x + S) % S];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = (at(x + 1, y) - at(x - 1, y)) * 2.2 * S / 256, dy = (at(x, y + 1) - at(x, y - 1)) * 2.2 * S / 256, l = Math.hypot(dx, dy, 1), o = (y * S + x) * 4;
    img.data[o] = (-dx / l * 0.5 + 0.5) * 255; img.data[o + 1] = (-dy / l * 0.5 + 0.5) * 255; img.data[o + 2] = (1 / l * 0.5 + 0.5) * 255; img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = barkTex.anisotropy;
  return t;
})();
const BUMP = 1.1;                                                     // how deep the bark ridges look (0 = smooth)
const bark = new THREE.MeshStandardMaterial({ map: barkTex, normalMap: barkBump, normalScale: new THREE.Vector2(BUMP, BUMP),
  roughness: 0.88, vertexColors: true, side: THREE.DoubleSide });
const stemMat = new THREE.MeshStandardMaterial({ color: 0x6b4a22, roughness: 0.88 });

// round tube along points (z=0) with a radius per point; its front sits at z=0, under the names; both ends closed
function tube(pts, radii, RS = 16, shade = null) {
  const pos = [], uv = [], idx = [], col = [], Z = new THREE.Vector3(0, 0, 1), v = new THREE.Vector3();
  let along = 0;
  for (let j = 0; j < pts.length; j++) {
    const a = pts[Math.max(0, j - 1)], b = pts[Math.min(pts.length - 1, j + 1)];
    const t = b.clone().sub(a).setZ(0).normalize(), n = new THREE.Vector3(-t.y, t.x, 0);
    const r = radii[j], c = pts[j].clone().addScaledVector(Z, -r);
    if (j) along += pts[j].distanceTo(pts[j - 1]);
    for (let k = 0; k <= RS; k++) {
      const ang = k / RS * Math.PI * 2;
      v.copy(c).addScaledVector(n, Math.cos(ang) * r).addScaledVector(Z, Math.sin(ang) * r);
      pos.push(v.x, v.y, v.z);
      uv.push(k / RS * Math.max(0.3, 2 * Math.PI * r / BARK_TILE), along / BARK_TILE);
      const sh = shade ? shade[j] : 1; col.push(sh, sh, sh);
    }
  }
  for (let j = 0; j < pts.length - 1; j++) for (let k = 0; k < RS; k++) {
    const a = j * (RS + 1) + k, b = a + RS + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  [[0, 1], [pts.length - 1, -1]].forEach(([j, side]) => {
    const c = pts[j].clone().addScaledVector(Z, -radii[j]), mid = pos.length / 3;
    pos.push(c.x, c.y, c.z); uv.push(0.5, 0.5); const sh = shade ? shade[j] : 1; col.push(sh, sh, sh);
    for (let k = 0; k < RS; k++) { const a = j * (RS + 1) + k; side > 0 ? idx.push(mid, a + 1, a) : idx.push(mid, a, a + 1); }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
function roundEnd(pts, r, len = 1, keepCenter = false) {
  const n = pts.length, dir = pts[n - 1].clone().sub(pts[Math.max(0, n - 3)]).normalize(), re = r[n - 1], end = pts[n - 1];
  for (const deg of [25, 45, 62, 76, 87]) {
    const a = THREE.MathUtils.degToRad(deg);
    const radius = Math.max(0.4, re * Math.cos(a));
    const point = end.clone().addScaledVector(dir, re * Math.sin(a) * len);
    if (keepCenter) point.z += radius - re; // round back into the wood as the cap closes
    pts.push(point);
    r.push(radius);
  }
}
// darker forks (like real wood shadowed inside its joints): 1 = normal, lower = darker near the start / end
function forkShade(pts, r, atStart, atEnd, strength = FORK_DARK) {
  let s = 0; const d = [0]; for (let j = 1; j < pts.length; j++) d.push(s += pts[j].distanceTo(pts[j - 1]));
  return d.map((x, j) => 1 - (atStart ? strength * Math.exp(-x / (r[0] * 1.6)) : 0) - (atEnd ? strength * 0.8 * Math.exp(-(s - x) / (r.at(-1) * 1.6)) : 0));
}
const FORK_DARK = 0.45;                                               // how dark the inside of a fork gets (0 = off)
const smooth = a => a.map((r, j) => (a[Math.max(0, j - 1)] + 2 * r + a[Math.min(a.length - 1, j + 1)]) / 4);
// every wood piece remembers its person (taps) and generation (grow); it's moved so it grows out of `from` when scaled
const pieces = [];
// names on the wood are painted ON the round bark, like a name carved into a branch: a wood piece gets a see-through
// skin (same shape) showing its own name's picture, projected straight from the front. So a name wraps round its
// branch, and from the side you see just the part of it on the curve facing you. Each branch has its own small sharp
// picture with only its own name (so a neighbour's name never smears onto it); the trunk has one for all its names.
// The pictures come later (paintWoodNames). nameMats: '7' (a branch's person) / 'trunk' -> its material.
const nameMats = new Map();
const nameMat = key => nameMats.get(key) || nameMats.set(key, new THREE.MeshBasicMaterial({ transparent: true, vertexColors: true,
  depthWrite: false, toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
  visible: false })).get(key);
function addMesh(geo, from, i, gen, nameKey = null) {
  let skin = null;
  if (nameKey !== null) {                                         // before bending: where each point sits on the flat drawing
    const p = geo.attributes.position, n = geo.attributes.normal;
    const uv = new Float32Array(p.count * 2), col = new Float32Array(p.count * 4).fill(1);
    for (let k = 0; k < p.count; k++) {
      uv[2 * k] = (p.getX(k) + W / 2) / W; uv[2 * k + 1] = (p.getY(k) + H / 2) / H;
      col[4 * k + 3] = THREE.MathUtils.smoothstep(-n.getZ(k), 0.05, 0.3);   // fades out round the sides, none on the back (normals point inward)
    }
    skin = new THREE.BufferGeometry();
    skin.setIndex(geo.index);
    skin.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    skin.setAttribute('color', new THREE.BufferAttribute(col, 4));
  }
  bendGeo(geo); from = bend(from.clone());
  geo.translate(-from.x, -from.y, -from.z);
  const ms = new THREE.Mesh(geo, bark);
  ms.position.copy(from); ms.castShadow = ms.receiveShadow = true;
  ms.userData = { i, gen };
  if (skin) { skin.setAttribute('position', geo.attributes.position); ms.add(new THREE.Mesh(skin, nameMat(nameKey))); skins.set(nameKey, { ms, skin }); }
  scene.add(ms); pieces.push(ms);
  return ms;
}
const skins = new Map();                                          // name key -> its wood piece + skin (to lend to children)
const genOf = p => { let g = 0; for (let q = p; q.par; q = q.par) g++; return g; };

// trunk: from the fork (0,0) straight down to the ground, as wide as drawn, with a dome on top
const trunkPaths = woodPaths('t');
let groundY = 0;
for (let y = 0; y < 3000; y += 4) if (inside(trunkPaths, 0, y)) groundY = y;

// The experimental modes change the base widths. All modes share the same fork and name fit.
const woodMode = new URLSearchParams(location.search).get('wood');
const flatWidths = woodMode !== 'gen' && woodMode !== 'family';
const fork = nodes[geo.fork.i];
const branches = nodes.filter(({ person }) => person.fan && person.d > 0);
const trunkR = (() => { let r = 8; for (let y = 0; y <= groundY * 0.3; y += 8) r = Math.max(r, halfWidth(trunkPaths, 0, y, 1, 0)); return r; })();
const nameMeasure = document.createElement('canvas').getContext('2d');
nameMeasure.textBaseline = 'middle';
for (const path of live.querySelectorAll(':scope > g > [data-i] > text.lbl > textPath')) {
  const p = nodes[+path.parentElement.parentElement.dataset.i];
  const style = getComputedStyle(path.parentElement);
  nameMeasure.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  const ink = nameMeasure.measureText(path.firstChild?.textContent || '');
  const height = Math.max(parseFloat(style.fontSize), 2 * ink.actualBoundingBoxAscent, 2 * ink.actualBoundingBoxDescent);
  p.nameRadius = (height + parseFloat(style.strokeWidth) + 4) / 2;
}
const branchRadii = new Map();
const firstGen = genOf(fork) + 1;
for (const p of [...branches].reverse()) {
  const base = flatWidths ? p.person.w / 2
    : woodMode === 'gen' ? trunkR * WOOD * 0.8 * 0.78 ** (genOf(p) - firstGen)
    : trunkR * WOOD * Math.sqrt(p.person.n / fork.person.n);
  branchRadii.set(p, Math.max(base, p.nameRadius || 0, radiusForChildren(p)));
}
function radiusForChildren(p) {
  return Math.max(0, ...p.person.children.map(child => branchRadii.get(nodes[child.i]) + MIN_PARENT_WIDTH_GAP / 2));
}

{
  const pts = [], rs = [];
  for (let y = 0; y <= groundY; y += 8) { pts.push(toW(0, y)); rs.push(Math.max(8, halfWidth(trunkPaths, 0, y, 1, 0))); }
  pts.reverse(); rs.reverse();
  const tr = smooth(smooth(rs));
  // the flat drawing's trunk already spreads wide at the ground (a flat skirt); as a round tube that's a bulb.
  // Use the width from higher up the trunk, then add our own gentle flare below.
  const rMid = tr[Math.round(tr.length * 0.45)];
  for (let j = 0; j < tr.length; j++) tr[j] = Math.min(tr[j], rMid * (1 + 0.12 * (1 - j / tr.length)));
  const topRadius = Math.max(tr.at(-1), fork.person.w / 2, radiusForChildren(fork));
  branchRadii.set(fork, topRadius);
  const rise = topRadius - tr.at(-1);
  pts.forEach((point, j) => {
    const blend = Math.max(0, 1 - (pts.at(-1).y - point.y) / (topRadius * 3));
    tr[j] += rise * blend ** 2;
  });
  // root flare: the trunk spreads wider for the last stretch into the ground
  const rBase = tr[0], flareH = rBase * 1.5;                       // concave flare: spreads most right at the ground, no bulb
  pts.forEach((q, j) => { const h = q.y - pts[0].y; if (h < flareH) tr[j] *= 1 + ROOT_FLARE * (1 - h / flareH) ** 3.5; });
  // the widest ring goes under the grass (sitting on top of it showed as a round rim)
  pts.unshift(pts[0].clone().setY(pts[0].y - rBase * 0.5)); tr.unshift(tr[0] * 1.08);
  // one piece: the trunk itself rounds off at the top (a separate dome left a seam where the two met)
  roundEnd(pts, tr, 0.8, true);                                         // low, flat top: hidden by the branches, no bump between them
  const sh = forkShade(pts, tr, false, true).map((x, j) => x - 0.25 * Math.exp(-(pts[j].y - pts[0].y) / (rBase * 0.6)));   // dark at the foot too
  addMesh(tube(pts, tr, 32, sh), pts[0].clone(), 0, 0, 'trunk');
  // roots: wavy, tapering arms that start deep inside the trunk (no ring where they meet it), run out over the
  // ground and dive into it (the tip ends under the grass, no spike), all round the trunk
  const foot = pts[1].clone().setZ(-rBase);                        // ground level (pts[0] is the sunk foot)
  for (let k = 0; k < ROOTS; k++) {
    const a = (k + 0.5) / ROOTS * Math.PI * 2 + 0.35 + Math.sin(k * 2.3) * 0.25;
    const out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), side = new THREE.Vector3(-out.z, 0, out.x);
    const len = rBase * (2.0 + ((k * 7) % 5) * 0.22), wig = rBase * 0.18 * (k % 2 ? 1 : -1);
    const at = (d, h, w = 0) => foot.clone().addScaledVector(out, d).addScaledVector(side, w).setY(foot.y + h);
    const curve = new THREE.CatmullRomCurve3([at(0, rBase * 0.9), at(rBase * 0.7, rBase * 0.55), at(rBase * 1.2, rBase * 0.18, wig),
      at(len * 0.75, rBase * 0.02, -wig * 0.6), at(len, -rBase * 0.35, wig * 0.3)]);
    const SEG = 28, RAD = 12, g = new THREE.TubeGeometry(curve, SEG, 1, RAD), pp = g.attributes.position, vv = new THREE.Vector3();
    for (let i = 0; i <= SEG; i++) {                                    // thick where it leaves the trunk, slim where it dives in
      const t = i / SEG, c = curve.getPointAt(t), rr = rBase * 0.3 * (1 - 0.8 * t) * (1 + 0.6 * Math.max(0, 1 - t * 4));
      for (let j = 0; j <= RAD; j++) { const q = i * (RAD + 1) + j; vv.fromBufferAttribute(pp, q).sub(c).multiplyScalar(rr).add(c); pp.setXYZ(q, vv.x, vv.y, vv.z); }
    }
    g.computeVertexNormals();
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(pp.count * 3).fill(0.82), 3));
    addMesh(g, foot.clone(), 0, 0);
  }
}

const tipLeafShape = new THREE.Shape();
tipLeafShape.moveTo(0, 0);
tipLeafShape.bezierCurveTo(8, 6, 22, 7, 34, 0);
tipLeafShape.bezierCurveTo(22, -5, 8, -5, 0, 0);
const tipLeafGeometry = new THREE.ShapeGeometry(tipLeafShape, 8);
for (const p of branches) {
  const curve = new THREE.CubicBezierCurve3(...p.person.P.map(([x, y]) => toW(x, y)));
  const length = curve.getLength();
  if (!length) continue;
  const segments = Math.max(12, Math.min(64, Math.round(length / 8)));
  const pts = curve.getPoints(segments);
  const origin = pts[0].clone();
  const start = branchRadii.get(p.par), end = branchRadii.get(p);
  const r = pts.map((_, j) => branchWidthAt(start, end, j / segments));
  const generation = genOf(p);
  const tips = !p.kids && !p.person.leaf ? p.person.tipTwigs : null;
  for (const [index, tip] of (tips || []).entries()) {
    const curve = new THREE.CubicBezierCurve3(...tip.points.map(([x, y]) => toW(x, y)));
    const points = curve.getPoints(12);
    const radii = points.map((_, j) => THREE.MathUtils.lerp(index ? tip.width / 2 : end, tip.tipWidth / 2, j / 12));
    if (index === 0) {
      pts.push(...points.slice(1)); r.push(...radii.slice(1));
    } else {
      const tipOrigin = points[0].clone();
      roundEnd(points.reverse(), radii.reverse(), 0.8, true);
      points.reverse(); radii.reverse();
      roundEnd(points, radii, 1, true);
      addMesh(tube(points, radii, 8), tipOrigin, p.i, generation);
    }
    const cluster = new THREE.Group();
    for (const [angle, hue, lightness] of tip.leaves) {
      const color = new THREE.Color().setHSL(hue / 360, 0.5, lightness / 100, THREE.SRGBColorSpace);
      const leaf = new THREE.Mesh(tipLeafGeometry, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
      leaf.rotation.z = -THREE.MathUtils.degToRad(angle);
      leaf.scale.setScalar(0.9);
      cluster.add(leaf);
    }
    cluster.rotation.y = bendAngle(curve.v3.x);
    bend(cluster.position.copy(curve.v3).setZ(0.5));
    cluster.userData = { i: p.i, gen: generation + 1 };
    scene.add(cluster); pieces.push(cluster);
  }
  // Rounded ends meet at the shared radius and overlap without an exposed flat face.
  roundEnd(pts.reverse(), r.reverse(), 0.8, true);
  pts.reverse(); r.reverse();
  roundEnd(pts, r, p.kids ? 0.8 : 1, true);
  const shade = forkShade(pts, r, true, p.kids > 0, 0.18);
  addMesh(tube(pts, r, start > 20 ? 20 : 12, shade), origin, p.i, generation, String(p.i));
}
// near a fork a name runs over the neighbouring wood (parent, a brother's thick base, a son), which is nearer and hid
// that end of it: each branch's name picture is also laid on those pieces' skins (it's clear outside the name). Each
// lent copy is shown only while its piece overlaps the name's box (paintWoodNames), so the GPU skips the rest.
const lent = [];                                                  // { mesh, key, x0, y0, x1, y1 }: piece box, flat drawing units
const kidsOf = new Map();
for (const p of branches) { const k = String(p.par?.i); kidsOf.set(k, [...(kidsOf.get(k) || []), String(p.i)]); }
for (const p of branches) {
  const key = String(p.i), parKey = String(p.par?.i);
  const near = new Set([skins.has(parKey) ? parKey : 'trunk', ...(kidsOf.get(parKey) || []), ...(kidsOf.get(key) || [])]);
  near.delete(key);
  for (const k of near) {
    const s = skins.get(k);
    if (!s) continue;
    const uv = s.skin.attributes.uv;
    let u0 = 1, u1 = 0, v0 = 1, v1 = 0;
    for (let j = 0; j < uv.count; j++) { const u = uv.getX(j), v = uv.getY(j); u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const mesh = new THREE.Mesh(s.skin, nameMat(key));
    mesh.visible = false;
    s.ms.add(mesh);
    lent.push({ mesh, key, x0: u0 * W, x1: u1 * W, y0: H - v1 * H, y1: H - v0 * H });
  }
}

// 3D named leaves: the app's leaf outline, curled, at the drawing's place/angle/size
const leafShape = new THREE.Shape();
leafShape.moveTo(-46, 0); leafShape.bezierCurveTo(-30, 19, 10, 24, 52, 3); leafShape.bezierCurveTo(16, -18, -28, -17, -46, 0);
const leafZ = x => -0.0025 * (x - 3) ** 2 + 6;
const oneLeaf = (() => {
  const g = new THREE.ShapeGeometry(leafShape, 16), p = g.attributes.position, uv = g.attributes.uv;
  g.computeBoundingBox();
  const { min, max } = g.boundingBox;
  for (let k = 0; k < p.count; k++) {
    const x = p.getX(k), y = p.getY(k);
    p.setZ(k, -LEAF_CURL * y * y + leafZ(x));
    // Each half uses one of the flat SVG's leaf gradients, meeting along the vein.
    uv.setXY(k, 0.5, 0.5 + 0.5 * (y / (y > 0 ? max.y : -min.y)));
  }
  g.computeBoundingBox();
  g.computeVertexNormals();
  return g;
})();
function leafMaterial(upper, lower) {
  const canvas = document.createElement('canvas');
  canvas.width = 1; canvas.height = 64;
  const ctx = canvas.getContext('2d');
  for (const [half, id] of [upper, lower].entries()) {
    const top = half * 32;
    const gradient = ctx.createLinearGradient(0, top, 0, top + 32);
    for (const stop of meas.querySelectorAll(`#${id} stop`)) {
      gradient.addColorStop(Number(stop.getAttribute('offset')), stop.getAttribute('stop-color'));
    }
    ctx.fillStyle = gradient;
    ctx.fillRect(0, top, 1, 32);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map, roughness: 0.8, side: THREE.DoubleSide });
}
const leafMat = leafMaterial('lfu', 'lfd');
const girlMat = leafMaterial('pku', 'pkd');
const veinMat = new THREE.MeshStandardMaterial({ color: 0x5f9a3c, roughness: 0.8 });
const girlVeinMat = new THREE.MeshStandardMaterial({ color: 0xd47a98, roughness: 0.8 });
const veinPts = []; for (let x = -42; x <= 48; x += 6) veinPts.push(new THREE.Vector3(x, 0, leafZ(x) + 0.6));
const veinGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(veinPts), 24, 0.8, 5);
const stemGeo = new THREE.CylinderGeometry(1.3, 1.6, 16, 6).rotateZ(Math.PI / 2).translate(-53, 0, leafZ(-46));
meas.querySelectorAll(':scope > g > [data-i][transform*="rotate"]').forEach(el => {
  const t = el.getAttribute('transform');
  const tr = /translate\(([-\d.e]+)[ ,]+([-\d.e]+)/.exec(t), ro = /rotate\(([-\d.e]+)/.exec(t), sc = /scale\(([-\d.e]+)/.exec(t);
  if (!tr) return;
  const p = nodes[+el.getAttribute('data-i')];
  const leaf = new THREE.Group(), blade = new THREE.Mesh(oneLeaf, p?.girl ? girlMat : leafMat);
  blade.castShadow = true;
  leaf.add(blade, new THREE.Mesh(veinGeo, p?.girl ? girlVeinMat : veinMat), new THREE.Mesh(stemGeo, stemMat));
  leaf.position.copy(toW(+tr[1], +tr[2]));
  leaf.rotation.order = 'YXZ';                                    // turned with the drum first, then its own angle
  leaf.rotation.set(0, bendAngle(leaf.position.x), -THREE.MathUtils.degToRad(ro ? +ro[1] : 0));
  bend(leaf.position);
  leaf.scale.setScalar(sc ? +sc[1] : 1);
  leaf.userData = { i: p?.i, gen: p ? genOf(p) + 1 : 9, keepScale: leaf.scale.clone() };
  scene.add(leaf); pieces.push(leaf);
});

let folMesh, folK = 1;                                          // folK: the crown picture's pixels per drawing unit
// background leaves = the app's own painting (#folc), copied (phones: max 3072 px wide, to save memory)
{
  const folc = document.getElementById('folc');
  const maxW = Math.min(PHONE ? 3072 : 8192, renderer.capabilities.maxTextureSize);
  const k = Math.min(1, maxW / Math.max(1, folc.width));
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(folc.width * k)); c.height = Math.max(1, Math.round(folc.height * k));
  c.getContext('2d').drawImage(folc, 0, 0, c.width, c.height);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  folK = c.width / W;
  // (stencil: hidden where the sharp patch below sits, or its see-through shading would be drawn twice there)
  const fol = new THREE.Mesh(bentPlane(-70), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false,
    stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc }));
  fol.renderOrder = -1;
  scene.add(fol); folMesh = fol;
  // a second, slightly smaller copy further back: hidden from the front, thickens the crown when you turn
  const back = new THREE.Mesh(bendGeo(new THREE.PlaneGeometry(W, H, 64, 1).scale(0.96, 0.96, 1).translate(0, 0, -150)), fol.material);
  back.renderOrder = -1.5;
  scene.add(back);
}
// Zoomed in past the crown picture's sharpness (phones: ~1 px per drawing unit, ~4 needed up close): when the view
// stops, the part of the crown on screen is redrawn at screen sharpness on a patch just in front (like the flat view's
// drawDetail). It marks the stencil, so the soft crown isn't drawn under it. Drawn between the back copy and the crown.
const folPatch = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false,
  stencilWrite: true, stencilRef: 1, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp }));
folPatch.renderOrder = -1.25; folPatch.visible = false;
scene.add(folPatch);
const PATCH_SIDE = PHONE ? 3072 : 4096, patchPt = new THREE.Vector3();
let patchNow = '';
function paintFolPatch() {
  const d = camera.position.distanceTo(controls.target);
  const want = renderer.getPixelRatio() * bh() / (2 * d * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
  if (growT !== null || !lastFol || want <= folK * 1.15) { folPatch.visible = false; patchNow = ''; return; }
  // the part of the drawing on screen: a grid of drawing points, keep those that land in view (+ one cell round it)
  const N = 32, cw = W / N, ch = H / N;
  let x0 = W, y0 = H, x1 = 0, y1 = 0;
  for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
    bend(patchPt.set(i * cw - W / 2, H / 2 - j * ch, -70)).project(camera);
    if (patchPt.z < 1 && Math.abs(patchPt.x) <= 1 && Math.abs(patchPt.y) <= 1) {
      x0 = Math.min(x0, i * cw); x1 = Math.max(x1, i * cw); y0 = Math.min(y0, j * ch); y1 = Math.max(y1, j * ch);
    }
  }
  if (x1 < x0) { folPatch.visible = false; patchNow = ''; return; }   // (no grid point in view: leave it soft)
  x0 = Math.max(0, x0 - cw); y0 = Math.max(0, y0 - ch); x1 = Math.min(W, x1 + cw); y1 = Math.min(H, y1 + ch);
  const rw = x1 - x0, rh = y1 - y0, k = Math.min(want, PATCH_SIDE / rw, PATCH_SIDE / rh);
  const key = [x0, y0, rw, rh, k].map(v => v.toFixed(1)).join();
  if (key === patchNow) return;
  patchNow = key;
  const c = document.createElement('canvas'); c.width = Math.ceil(rw * k); c.height = Math.ceil(rh * k);
  const g = c.getContext('2d'), [items, ox, oy] = lastFol, pad = 160;
  g.setTransform(k, 0, 0, k, (ox - x0) * k, (oy - y0) * k);
  for (const it of items) {
    const x = it[1] + ox, y = it[2] + oy;
    if (x >= x0 - pad && x <= x1 + pad && y >= y0 - pad && y <= y1 + pad) drawFol(g, it);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  folPatch.geometry.dispose(); folPatch.material.map?.dispose();
  folPatch.geometry = bendGeo(new THREE.PlaneGeometry(rw, rh, Math.max(2, Math.ceil(64 * rw / W)), 1)
    .translate(x0 + rw / 2 - W / 2, H / 2 - (y0 + rh / 2), -70));
  folPatch.material.map = t; folPatch.material.needsUpdate = true; folPatch.visible = true;
}
const gy = toW(0, groundY).y;
const groundFade = document.createElement('canvas');
groundFade.width = groundFade.height = 128;
const groundCtx = groundFade.getContext('2d');
const fade = groundCtx.createRadialGradient(64, 64, 12, 64, 64, 60);
fade.addColorStop(0, '#fff');
fade.addColorStop(0.45, '#ddd');
fade.addColorStop(1, '#000');
groundCtx.fillStyle = fade;
groundCtx.fillRect(0, 0, 128, 128);
const ground = new THREE.Mesh(new THREE.CircleGeometry(W * 3, 64), new THREE.MeshStandardMaterial({
  color: 0xe3f3d0, roughness: 1, alphaMap: new THREE.CanvasTexture(groundFade), transparent: true, alphaTest: 0.01
}));
ground.rotation.x = -Math.PI / 2; ground.position.y = gy - 2; ground.receiveShadow = true;
// Draw the faded ground before the transparent canopy so it cannot tint leaves in front of it.
ground.renderOrder = folMesh.renderOrder - 1;
scene.add(ground);

// Scatter small tufts across the base in one mesh, with no extra shadow pass.
{
  let seed = 52;
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const positions = [], colors = [];
  const base = new THREE.Color(0x4f6e36), shade = new THREE.Color();
  const tips = [0x9cbf6a, 0xb3cc78, 0x8fb35a, 0xc8cf86, 0xd2c48a].map(c => new THREE.Color(c)); // last ones: dry straw
  const y = ground.position.y, T = [0, 0.45, 0.8, 1];          // points up each blade
  const spread = Math.max(600, W * 0.6);
  // lawn under the tufts: soft mottled green, fading out at the edge, so gaps never look bare
  const lawnCanvas = document.createElement('canvas');
  lawnCanvas.width = lawnCanvas.height = 256;
  const lc = lawnCanvas.getContext('2d');
  const lawnFade = lc.createRadialGradient(128, 128, 0, 128, 128, 128);
  lawnFade.addColorStop(0, 'rgba(118,150,78,1)'); lawnFade.addColorStop(0.75, 'rgba(130,160,88,0.85)'); lawnFade.addColorStop(1, 'rgba(150,175,105,0)');
  lc.fillStyle = lawnFade; lc.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) {                               // darker and lighter patches
    const px = random() * 256, py = random() * 256, d = Math.hypot(px - 128, py - 128);
    if (d > 120) continue;
    lc.fillStyle = random() < 0.5 ? 'rgba(70,105,45,0.18)' : 'rgba(170,195,115,0.18)';
    lc.beginPath(); lc.arc(px, py, 3 + random() * 9, 0, Math.PI * 2); lc.fill();
  }
  const lawnMap = new THREE.CanvasTexture(lawnCanvas);
  lawnMap.colorSpace = THREE.SRGBColorSpace;
  const lawn = new THREE.Mesh(new THREE.CircleGeometry(spread * 1.08, 64), new THREE.MeshStandardMaterial({
    map: lawnMap, roughness: 1, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8   // always wins over the pale ground just below
  }));
  lawn.rotation.x = -Math.PI / 2; lawn.scale.y = 0.8; lawn.position.y = y + 1.5; lawn.receiveShadow = true;
  // drawn right after the ground: from low down the two are too close to tell apart, and the pale ground showed through
  lawn.renderOrder = ground.renderOrder + 0.25;
  scene.add(lawn);
  for (let tuft = 0; tuft < 2400; tuft++) {
    const angle = random() * Math.PI * 2, radius = 0.06 + 0.94 * Math.sqrt(random());
    const x = Math.cos(angle) * spread * radius;
    const z = Math.sin(angle) * spread * 0.8 * radius;
    const size = 0.4 + 2.2 * random() ** 2.5;                   // most tufts short, a few tall
    const blades = 7 + Math.floor(random() * 7);
    for (let blade = 0; blade < blades; blade++) {
      const direction = random() * Math.PI * 2;
      const dx = Math.cos(direction), dz = Math.sin(direction);
      const r0 = random() * 5 * size, bx = x + dx * r0, bz = z + dz * r0;   // clumped at the root
      const height = (8 + random() * 20) * size * (blade % 3 ? 1 : 0.6);
      const width = (0.8 + random() * 0.9) * Math.sqrt(size), lean = 0.15 + random() * 0.45;
      const tip = random() < 0.12 ? tips[3 + (random() < 0.5)] : tips[Math.floor(random() * 3)];
      // a curved, tapering blade: thin strip that bends more towards the tip
      const pts = T.map(t => {
        const w = width * (1 - t) ** 0.7, cx = bx + dx * lean * height * t * t, cz = bz + dz * lean * height * t * t;
        shade.copy(base).lerp(tip, t ** 0.8);
        return { l: [cx - dz * w, y + height * t * (1 - lean * 0.3 * t), cz + dx * w], r: [cx + dz * w, y + height * t * (1 - lean * 0.3 * t), cz - dx * w], c: [shade.r, shade.g, shade.b] };
      });
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        positions.push(...a.l, ...a.r, ...b.l, ...a.r, ...b.r, ...b.l);
        colors.push(...a.c, ...a.c, ...b.c, ...a.c, ...b.c, ...b.c);
      }
    }
  }
  const grass = new THREE.BufferGeometry();
  grass.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  grass.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  scene.add(new THREE.Mesh(grass, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })));
}

// names + photos + "મારા સંબંધ" tags + the family-name heading (#title): each person's label is its own small card
// lying on its own leaf (bent round with it), hidden when that leaf turns away from you. Names on the wood (trunk and
// branches) are painted on the bark instead (paintWoodNames); their cards stay, unseen, only so a tap finds the person.
// Cards follow the live drawing, so whatever the flat tree shows after a tap, a search or "આ હું છું" shows here too.
// The gold route (#hl) runs along the wood, so it is painted on the drum just in front of the wood instead.
const NAME_Z = 1, PAD = 24;                                     // cards sit just in front of the wood; room for tags/glow
const nameLayer = css.domElement;
function keepNameDrawing(fresh) {
  fresh.querySelectorAll('#handles,.ps-far').forEach(e => e.remove());         // .ps-far = zoomed-out photo dots
  const og = fresh.querySelector(':scope > g');
  [...og.children].forEach(c => { if (c.tagName !== 'defs' && !c.matches('[data-i],#hl,#title')) c.remove(); });
  og.querySelectorAll(':scope > [data-i][transform*="rotate"] > path').forEach(p => p.remove());
}
const cards = new Map();                                        // 'i6' / 'title' -> { svg, g, obj, w, h, a, op }
const keyOf = el => el.id || 'i' + el.getAttribute('data-i');
function syncNames() {
  const fresh = live.cloneNode(true);
  keepNameDrawing(fresh);
  // measured in our own hidden copy: the flat tree hides its small names when it zooms out (.zfar), which would
  // measure every name as nothing
  fresh.removeAttribute('id'); fresh.removeAttribute('class');
  fresh.style.cssText = 'position:absolute;left:-99999px;top:0;visibility:hidden;pointer-events:none';
  document.body.append(fresh);
  const s = fresh.getBoundingClientRect(), u = W / (s.width || 1);          // screen px -> drawing units
  const fg = fresh.querySelector(':scope > g');
  // a trunk name wider than the trunk (e.g. with "· 4 પેઢી ઉપર" from મારા સંબંધ) shrinks to fit, or it runs off the bark
  for (const t of fg.querySelectorAll(':scope > [data-i]:not([transform]) > text[y]')) {
    const room = 2 * 0.9 * halfWidth(trunkPaths, 0, +t.getAttribute('y'), 1, 0), wide = t.getBoundingClientRect().width * u;
    if (room > 0 && wide > room) {
      const k = room / wide;
      for (const a of ['font-size', 'stroke-width']) if (t.hasAttribute(a)) t.setAttribute(a, +t.getAttribute(a) * k);
    }
  }
  paintRoute(fresh.querySelector('#hl')?.innerHTML || '');
  const defs = [...fresh.querySelectorAll('defs')].map(d => new XMLSerializer().serializeToString(d)).join('');
  const wood = new Map();                                         // '7' / 'trunk' -> { x0, y0, x1, y1, els }: names per wood piece
  const seen = new Set();
  for (const el of [...fg.querySelectorAll(':scope > [data-i], :scope > #title')]) {
    const key = keyOf(el), r = el.getBoundingClientRect();
    if (!r.width) continue;
    seen.add(key);
    if (isWoodName(el)) {                                         // copied now: the card below takes the element itself
      const k = el.querySelector('textPath') ? el.getAttribute('data-i') : 'trunk';
      const x = (r.left - s.left) * u, y = (r.top - s.top) * u, b = wood.get(k) || { x0: x, y0: y, x1: x, y1: y, els: [] };
      Object.assign(b, { x0: Math.min(b.x0, x), y0: Math.min(b.y0, y), x1: Math.max(b.x1, x + r.width * u), y1: Math.max(b.y1, y + r.height * u) });
      b.els.push(el.cloneNode(true)); wood.set(k, b);
    }
    let c = cards.get(key);
    if (!c) {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), g = document.createElementNS(svg.namespaceURI, 'g');
      g.setAttribute('transform', `translate(${TX} ${TY})`);
      svg.append(g);
      const obj = new CSS3DObject(svg);
      svg.style.pointerEvents = 'none';                         // (CSS3DObject turns it on; drags must reach the 3D view)
      scene.add(obj);
      cards.set(key, c = { svg, g, obj, op: 1 });
    }
    const x = (r.left - s.left) * u - PAD, y = (r.top - s.top) * u - PAD;
    c.w = r.width * u + 2 * PAD; c.h = r.height * u + 2 * PAD;
    c.svg.setAttribute('viewBox', `${x} ${y} ${c.w} ${c.h}`);
    c.g.replaceChildren(el);
    const at = new THREE.Vector3(x + c.w / 2 - W / 2, H / 2 - (y + c.h / 2), NAME_Z);
    c.a = bendAngle(at.x);
    c.obj.rotation.y = c.a;                                       // lies on its branch / leaf, turned just like it
    c.always = key === 'title';                                   // the family name sits on no branch: always shown, faces you
    c.ghost = isWoodName(el);                                     // painted on the bark: the card only catches taps
    c.op = -1;                                                    // faceCards sets its opacity (ghost or not) next frame
    c.obj.position.copy(bend(at));
  }
  fresh.remove();
  paintWoodNames(wood, defs);
  for (const [key, c] of cards) if (!seen.has(key)) { scene.remove(c.obj); c.svg.remove(); cards.delete(key); }
  sharpNow = 0; sharpen();
}
// a person's name on the wood: along their branch or in the trunk list (not a leaf name, not the family name)
const isWoodName = el => el.matches('[data-i]') && !el.matches('[transform*="rotate"]');

// The bark's names pictures: one small picture per wood piece with just its names (and photos/tags), sharp at the
// same density however big the tree is. A picture can't use the page's web font, so the Gujarati font is fetched once
// and put inside each (only the bold weight the names use, to keep them light).
let fontCSS = null;
async function embeddedFont() {
  if (fontCSS !== null) return fontCSS;
  try {
    const css = await (await fetch(document.querySelector('link[href*="fonts.googleapis"]').href)).text();
    const faces = css.split('/*').filter(b => /^\s*(gujarati|latin)\s*\*\//.test(b) && /font-weight:\s*700/.test(b)).map(b => b.slice(b.indexOf('*/') + 2));
    const urls = [...new Set(faces.join('').match(/https:[^)'"]+/g) || [])];
    const data = await Promise.all(urls.map(inlinePrintAsset));
    fontCSS = urls.reduce((all, url, k) => all.split(url).join(data[k]), faces.join(''));
  } catch { fontCSS = ''; }                                       // no font: the picture falls back to the phone's own
  return fontCSS;
}
const photoData = new Map();                                      // photo url -> data url (a picture can't load links)
const woodNow = new Map();                                        // key -> the picture source now on it (skip unchanged)
const NAME_PX = PHONE ? 6 : 9, NAME_MAX = PHONE ? 2048 : 4096;    // picture pixels per drawing unit; biggest side
// Zoomed in, branches on screen are repainted sharper (steps of 1.5×, up to 1.5⁴ = 5×) and branches off screen drop
// back to NAME_PX, so the names stay sharp like the leaf names while all the pictures stay under a memory budget.
const NAME_SIDE = Math.min(PHONE ? 4096 : 8192, renderer.capabilities.maxTextureSize);   // biggest side when sharp
const NAME_BUDGET = PHONE ? 12e6 : 40e6;                          // picture pixels for all wood names together (×4 bytes)
const corner = new THREE.Vector3();
function onScreen(b) {                                            // any part of this wood piece's names box in view?
  let x0 = 2, y0 = 2, x1 = -2, y1 = -2;
  for (const [x, y] of [[b.x0, b.y0], [b.x1, b.y0], [b.x0, b.y1], [b.x1, b.y1], [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]]) {
    bend(corner.set(x - W / 2, H / 2 - y, NAME_Z)).project(camera);
    if (corner.z > 1) return true;                                // behind the camera: can't tell, count it as seen
    x0 = Math.min(x0, corner.x); x1 = Math.max(x1, corner.x); y0 = Math.min(y0, corner.y); y1 = Math.max(y1, corner.y);
  }
  return x1 > -1 && x0 < 1 && y1 > -1 && y0 < 1;
}
function woodDensity(wood) {                                      // key -> picture pixels per drawing unit for this view
  const d = camera.position.distanceTo(controls.target);
  const want = renderer.getPixelRatio() * bh() / (2 * d * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
  let top = NAME_PX;
  while (top < want && top < NAME_PX * 5) top *= 1.5;
  for (;;) {
    const px = new Map();
    let total = 0;
    for (const [key, b] of wood) {
      const w = b.x1 - b.x0 + 2 * PAD, h = b.y1 - b.y0 + 2 * PAD, sharp = top > NAME_PX && onScreen(b);
      const p = Math.min(sharp ? top : NAME_PX, (sharp ? NAME_SIDE : NAME_MAX) / Math.max(w, h));
      px.set(key, p); total += w * h * p * p;
    }
    if (total <= NAME_BUDGET || top <= NAME_PX) return px;
    top /= 1.5;                                                   // too many big pictures: a step less sharp
  }
}
let woodTurn = 0, woodLast = null, defsLast = '';
async function paintWoodNames(wood, defs) {
  const turn = ++woodTurn, NS = 'http://www.w3.org/2000/svg';
  woodLast = wood; defsLast = defs;
  const density = woodDensity(wood);
  for (const l of lent) {                                          // lent copies: only on pieces this name's box reaches
    const b = wood.get(l.key);
    l.mesh.visible = !!b && b.x0 - PAD < l.x1 && b.x1 + PAD > l.x0 && b.y0 - PAD < l.y1 && b.y1 + PAD > l.y0;
  }
  for (const [key, m] of nameMats) if (!wood.has(key)) m.userData.on = m.visible = false;   // that name is gone (or hidden)
  const font = await embeddedFont();
  for (const [key, b] of wood) {
    if (turn !== woodTurn) return;                                // a newer set of names came in meanwhile
    const mat = nameMats.get(key);
    if (!mat) continue;                                           // (a name with no wood of its own)
    for (const img of b.els.flatMap(e => [...e.querySelectorAll('image[href^="/api/photo/"]')])) {
      const url = img.getAttribute('href');
      if (!photoData.has(url)) photoData.set(url, await inlinePrintAsset(url).catch(() => ''));
      photoData.get(url) ? img.setAttribute('href', photoData.get(url)) : img.remove();
    }
    const x = b.x0 - PAD, y = b.y0 - PAD, w = b.x1 - b.x0 + 2 * PAD, h = b.y1 - b.y0 + 2 * PAD;   // clear edge: nothing past it
    const px = density.get(key), pw = Math.round(w * px), ph = Math.round(h * px);
    const src = `<svg xmlns="${NS}" width="${pw}" height="${ph}" viewBox="${x} ${y} ${w} ${h}">`
      + `<style>${font}text{font-family:'Noto Serif Gujarati',serif}</style>${defs}`
      + `<g transform="translate(${TX} ${TY})">${b.els.map(e => new XMLSerializer().serializeToString(e)).join('')}</g></svg>`;
    if (woodNow.get(key) === src) continue;
    woodNow.set(key, src);
    try {
      // a data link, not a blob link: an SVG picture is redrawn from its link each time, so the link must not expire
      const image = new Image(); image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(src); await image.decode();
      if (turn !== woodTurn) return;
      // (an SVG picture doesn't reliably reach the graphics card directly: draw it on a canvas first)
      const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
      canvas.width = pw; canvas.height = ph;
      const t = new THREE.CanvasTexture(canvas);
      // the font inside the picture loads a moment after the picture itself, so draw again a little later
      // ponytail: fixed retries; if names ever stay blank on a slow phone, wait on a font-ready signal instead
      const draw = () => { ctx.clearRect(0, 0, pw, ph); ctx.drawImage(image, 0, 0, pw, ph); t.needsUpdate = true; };
      draw(); for (const ms of [300, 1000, 2500]) setTimeout(() => woodNow.get(key) === src && draw(), ms);
      // the skin's flat-drawing coordinates (0..1 over the whole drawing) -> this little picture's own corner
      t.repeat.set(W / w, H / h); t.offset.set(-x / w, (y + h - H) / h);
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy();
      mat.map?.dispose(); mat.map = t; mat.userData.on = true; mat.visible = barkNames; mat.needsUpdate = true;
    } catch (e) { console.warn('Could not paint a name on the wood.', e); }
  }
}
// the gold route + rings: an SVG picture of #hl on a sheet bent like the wood
const route = new THREE.Mesh(bentPlane(NAME_Z + 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false }));
route.visible = false; route.renderOrder = 5;
scene.add(route);
let routeNow = '', routeTurn = 0;
function paintRoute(html) {
  if (html === routeNow) return;
  routeNow = html;
  const turn = ++routeTurn;
  if (!html) { route.visible = false; return; }
  const k = Math.min(2, 4096 / Math.max(W, H));
  // (.ring = style.css's #hl .ring, which a picture can't see)
  const src = `<svg xmlns="http://www.w3.org/2000/svg" width="${W * k}" height="${H * k}" viewBox="0 0 ${W} ${H}"><style>.ring{fill:none;stroke-width:6}</style><g transform="translate(${TX} ${TY})">${html}</g></svg>`;
  const img = new Image();
  img.onload = () => {
    if (turn !== routeTurn) return;                              // a newer route came in meanwhile
    route.material.map?.dispose();
    const t = new THREE.Texture(img); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
    route.material.map = t; route.material.needsUpdate = true; route.visible = true;
  };
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(src);
}
let sharpNow = 0, sharpT = 0;
// Wood names: zoomed out, a bark picture shrunk ~10× smears its letters, so the names show as text cards (crisp, like
// the leaf names); zoomed in past BARK_FROM screen pixels per drawing unit they switch to the pictures wrapped on the bark.
const BARK_FROM = 2.5;
let barkNames = false;
function nameMode(pxPerUnit) {
  const bark = pxPerUnit * renderer.getPixelRatio() >= BARK_FROM;
  if (bark === barkNames) return;
  barkNames = bark;
  for (const m of nameMats.values()) m.visible = bark && !!m.userData.on;
  for (const c of cards.values()) if (c.ghost) c.op = -1;           // faceCards re-applies their opacity
}
function sharpen() {                                            // redraw names as sharp as this zoom needs
  const d = camera.position.distanceTo(controls.target);
  const pxPerUnit = bh() / (2 * d * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
  nameMode(pxPerUnit);
  const k = Math.min(6, Math.max(1, Math.ceil(pxPerUnit * devicePixelRatio * 2) / 2));
  if (k === sharpNow) return;
  sharpNow = k;
  for (const c of cards.values()) { c.svg.setAttribute('width', c.w * k); c.svg.setAttribute('height', c.h * k); c.obj.scale.setScalar(1 / k); }
}
syncNames();
let syncT = 0;
new MutationObserver(() => { clearTimeout(syncT); syncT = setTimeout(syncNames, 60); })
  .observe(live, { subtree: true, childList: true, attributes: true, characterData: true });
let sharpAt = 0;
controls.addEventListener('change', () => {
  // leaf names re-sharpen during a pinch too (every 150 ms at most; sharpen() only redraws when the zoom step
  // changes), so they don't turn to pixels until the fingers stop; the heavier bark names wait for the stop
  const now = performance.now();
  if (now - sharpAt > 150) { sharpAt = now; sharpen(); }
  clearTimeout(sharpT);
  sharpT = setTimeout(() => { sharpen(); paintFolPatch(); if (woodLast) paintWoodNames(woodLast, defsLast); }, 250);   // unchanged pictures are skipped
});
// every frame: a branch you see edge-on (or from behind) hides its name, like a real tree from the side; otherwise
// those names squash into lines and pile up over the trunk.
const SHOW_FROM = 0.2, SHOW_FULL = 0.45;                        // how square-on a branch must face you: faint -> full name
function faceCards() {
  const cx = camera.position.x, cz = camera.position.z;
  for (const c of cards.values()) {
    const p = c.obj.position, dx = cx - p.x, dz = cz - p.z, len = Math.hypot(dx, dz) || 1;
    if (c.always) c.obj.rotation.y = Math.atan2(dx, dz);   // family name (on no branch) and trunk names (round trunk): face you
    const facing = (Math.sin(c.a) * dx + Math.cos(c.a) * dz) / len;           // 1 = its branch faces you, 0 = edge-on
    const op = c.always ? 1 : Math.round(THREE.MathUtils.clamp((facing - SHOW_FROM) / (SHOW_FULL - SHOW_FROM), 0, 1) * 20) / 20;
    if (op !== c.op) { c.op = op; c.svg.style.opacity = c.ghost && barkNames ? 0 : op; c.svg.style.visibility = op ? '' : 'hidden'; }
  }
}

// ---------- camera, zoom bar, phone tilt ----------
// what the starting view fits: the tree itself (wood, leaves, family name), not the whole drawing sheet with its
// empty margins, which left a small tree on a tall phone. Measured once, before ઊગતું જુઓ shrinks anything.
let treeBox = null;
function home() {
  if (!treeBox) {
    treeBox = new THREE.Box3();
    for (const p of pieces) treeBox.expandByObject(p);
    const t = cards.get('title');
    if (t) treeBox.expandByPoint(t.obj.position.clone().setX(t.obj.position.x - t.w / 2)).expandByPoint(t.obj.position.clone().setY(t.obj.position.y + t.h / 2));
  }
  const cw = (treeBox.max.x - treeBox.min.x) / 2, ch = (treeBox.max.y - treeBox.min.y) / 2;
  const cx = (treeBox.max.x + treeBox.min.x) / 2, cy = (treeBox.max.y + treeBox.min.y) / 2;
  const top = 70, bottom = 20, free = Math.max(0.5, (bh() - top - bottom) / bh());   // room for the header
  const zb = box.querySelector('.zoom3'), side = zb.getBoundingClientRect().top < box.getBoundingClientRect().top + bh() / 2;
  const bar = side ? zb.offsetWidth + 16 : 0;                          // keep clear of the zoom bar when it's beside the tree (phones: it's below)
  const freeW = Math.max(0.6, (bw() - bar) / bw());
  const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const fit = Math.max(ch / free, cw / (camera.aspect * freeW)) / tan * 1.05;
  const unitsPerPx = 2 * tan * fit / bh();
  const shift = (bottom - top) / 2 * unitsPerPx, shiftX = bar / 2 * unitsPerPx;
  controls.target.set(cx + shiftX, cy - shift, 0);
  camera.position.set(cx + shiftX, cy - shift, fit);
  controls.minDistance = fit * 0.12; controls.maxDistance = fit * 1.6;
  controls.update();
}
home(); sharpen();

const zBar = box.querySelector('input');
const camDist = () => camera.position.distanceTo(controls.target);
const distToBar = d => 100 * Math.log(controls.maxDistance / d) / Math.log(controls.maxDistance / controls.minDistance);
const barToDist = v => controls.maxDistance * Math.pow(controls.minDistance / controls.maxDistance, v / 100);
let zoomGoal = null, zDrag = false;
function zoomTo(d) {
  d = THREE.MathUtils.clamp(d, controls.minDistance, controls.maxDistance);
  const offset = camera.position.clone().sub(controls.target).setLength(d);   // direction first, then move
  camera.position.copy(controls.target).add(offset);
}
let wheelDelta = 0, wheelPoint;
renderer.domElement.addEventListener('wheel', event => {
  event.preventDefault();
  event.stopImmediatePropagation();
  wheelDelta += event.deltaMode === 1 ? event.deltaY * 33 : event.deltaY;
  if (!wheelPoint) requestAnimationFrame(() => {
    const before = camDist();
    zoomGoal = null; glide = null;
    zoomTo(before / wheelZoomFactor(wheelDelta));
    const scale = (before - camDist()) * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const shift = new THREE.Vector3(wheelPoint.x * camera.aspect * scale, wheelPoint.y * scale, 0).applyQuaternion(camera.quaternion);
    camera.position.add(shift); controls.target.add(shift);
    controls.update();
    wheelPoint = null; wheelDelta = 0;
  });
  const bounds = renderer.domElement.getBoundingClientRect();
  wheelPoint = { x: (event.clientX - bounds.left) / bounds.width * 2 - 1, y: 1 - (event.clientY - bounds.top) / bounds.height * 2 };
}, { capture: true, passive: false });
zBar.addEventListener('pointerdown', () => zDrag = true);
addEventListener('pointerup', () => zDrag = false);
zBar.addEventListener('input', () => { zoomGoal = null; zoomTo(barToDist(+zBar.value)); });
box.querySelector('[data-z="in"]').onclick = () => zoomGoal = camDist() / 1.4;
box.querySelector('[data-z="out"]').onclick = () => zoomGoal = camDist() * 1.4;
box.querySelector('[data-z="home"]').onclick = () => { zoomGoal = null; home(); tiltBase = null; };
controls.addEventListener('start', () => zoomGoal = null);

// tilt turns the view from where it is now: after a finger turn (or ⤢) the current view and the phone's current angle
// become the new zero (tiltBase = null), so letting go never pulls the tree back to the phone's absolute angle (Android)
let tilt = null, tiltBase = null, touching = 0, asked = false;
renderer.domElement.addEventListener('pointerdown', () => { touching++; askTilt(); });
const lift = () => { touching = Math.max(0, touching - 1); tiltBase = null; };
addEventListener('pointerup', lift);
addEventListener('pointercancel', lift);
function askTilt() {                                            // iPhone asks once, on the first touch
  if (asked || !window.DeviceOrientationEvent || !matchMedia('(pointer: coarse)').matches) return;
  asked = true;
  const on = () => addEventListener('deviceorientation', e => {
    if (e.gamma == null) return;
    tilt = { az: THREE.MathUtils.degToRad(THREE.MathUtils.clamp(e.gamma * 2.2, -90, 90)),
             pol: THREE.MathUtils.degToRad(90 - THREE.MathUtils.clamp((e.beta - 45) * 1.1, -8, 40)) };
  });
  if (DeviceOrientationEvent.requestPermission) DeviceOrientationEvent.requestPermission().then(r => r === 'granted' && on()).catch(() => {});
  else on();
}
const sph = new THREE.Spherical(), o = new THREE.Vector3();

// ---------- taps: same as the flat tree (card, relationship, find-pick, double tap on "me") ----------
// Hit test: the names layer first (exactly what the flat tree uses), else the 3D wood/leaf under the finger.
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
// the app's own person objects, same order as data-i (js/render.js keeps them in a global `nodes`, not on window)
const nodes3 = (() => { const a = []; (function w(n) { a.push(n); n.children.forEach(w); })(root); return a; })();
let downAt = null, lastMeTap3 = null;
renderer.domElement.addEventListener('pointerdown', e => { downAt = [e.clientX, e.clientY]; glide = null; growT = null; });
renderer.domElement.addEventListener('pointerup', e => {
  if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 8 || e.button > 0) return;
  downAt = null;
  nameLayer.classList.add('hit');                                      // names answer taps only for this one check
  const el = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('[data-i]');
  nameLayer.classList.remove('hit');
  let i = el && nameLayer.contains(el) ? +el.getAttribute('data-i') : null;
  if (i === null) {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(pieces, true).find(h => { for (let q = h.object; q; q = q.parent) if (q.userData?.i !== undefined) return true; });
    for (let q = hit?.object; q && i === null; q = q.parent) if (q.userData?.i !== undefined) i = q.userData.i;
  }
  const n = i !== null ? nodes3[i] : null;
  if (!n) { closeMenu(); return; }
  if (menu.dataset.mode === 'find' && menu.style.display !== 'none') return findTap(n);
  if (meNode() === n) {                                           // double tap on "me" = back to the whole tree
    if (lastMeTap3?.n === n && performance.now() - lastMeTap3.at < 500) { lastMeTap3 = null; return setMe(null); }
    lastMeTap3 = { n, at: performance.now() };
  } else lastMeTap3 = null;
  tapPerson(n);
});

// ---------- camera glides wherever the flat tree would (tap, search, "આ હું છું") ----------
let glide = null;
const flatFly = window.flyTo;
window.flyTo = (pts, keepZoom) => {
  flatFly(pts, keepZoom);
  const ps = pts.map(([x, y]) => bend(toW(x, y))), c = ps.reduce((a, b) => a.add(b), new THREE.Vector3()).divideScalar(ps.length);
  const span = Math.max(...ps.map(p => p.distanceTo(c))) * 2 + 320;
  const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const want = keepZoom ? camDist() : THREE.MathUtils.clamp(span / (2 * tan * Math.min(1, camera.aspect)), controls.minDistance, controls.maxDistance);
  const panelUp = innerWidth <= 700 && menu.style.display !== 'none' ? 0.25 : 0;   // phone: the open panel covers the top
  glide = { target: c.clone().setY(c.y + want * tan * panelUp * 2), dist: want };
};

// ---------- ઊગતું જુઓ in 3D: wood grows out generation by generation, leaves open, names last ----------
let growT = null;
// steps: trunk (with all its ancestors) = step 0, then one step per generation of branches; background leaves come in last
const firstBranch = Math.min(...pieces.map(p => p.userData.gen).filter(g => g >= 1));
const stepOf = p => p.userData.gen < 1 ? 0 : p.userData.gen - firstBranch + 1;
const lastStep = Math.max(...pieces.map(stepOf));
window.grow = () => { glide = null; home(); tiltBase = null; folPatch.visible = false; patchNow = ''; growT = 0; nameLayer.style.transition = 'none'; nameLayer.style.opacity = 0; };
function stepGrow(dt) {
  if (growT === null) return;
  growT += dt * 1.5;                                             // steps per second (~5 s for a big tree)
  for (const p of pieces) {
    const k = THREE.MathUtils.clamp(growT - stepOf(p), 0.001, 1);
    p.userData.keepScale ? p.scale.copy(p.userData.keepScale).multiplyScalar(k) : p.scale.setScalar(k);
  }
  folMesh.material.opacity = THREE.MathUtils.clamp(growT - lastStep + 1, 0, 1);
  if (growT > lastStep + 1) { growT = null; nameLayer.style.transition = 'opacity .6s'; nameLayer.style.opacity = 1; }
}
const clock = new THREE.Clock();

renderer.setAnimationLoop(() => {
  stepGrow(Math.min(0.05, clock.getDelta()));
  if (glide) {                                                   // ease towards the person(s)
    const off3 = camera.position.clone().sub(controls.target).setLength(THREE.MathUtils.lerp(camDist(), glide.dist, 0.12));
    controls.target.lerp(glide.target, 0.12);
    camera.position.copy(controls.target).add(off3);
    if (controls.target.distanceTo(glide.target) < 1 && Math.abs(camDist() - glide.dist) < 2) glide = null;
  }
  if (zoomGoal !== null) {
    const d = camDist(), next = d + (zoomGoal - d) * 0.18;
    zoomTo(next);
    if (Math.abs(next - zoomGoal) < 0.5) zoomGoal = null;
  }
  if (tilt && !touching) {
    o.copy(camera.position).sub(controls.target); sph.setFromVector3(o);
    if (!tiltBase) tiltBase = { az: tilt.az, pol: tilt.pol, theta: sph.theta, phi: sph.phi };
    const C = THREE.MathUtils.clamp;
    const theta = C(tiltBase.theta + tilt.az - tiltBase.az, controls.minAzimuthAngle, controls.maxAzimuthAngle);
    const phi = C(tiltBase.phi + tilt.pol - tiltBase.pol, controls.minPolarAngle, controls.maxPolarAngle);
    sph.theta += (theta - sph.theta) * 0.12; sph.phi += (phi - sph.phi) * 0.12;
    camera.position.copy(controls.target).add(o.setFromSpherical(sph));
  }
  const before = controls.target.clone();                       // keep the tree on screen
  controls.target.x = THREE.MathUtils.clamp(controls.target.x, -W / 2, W / 2);
  controls.target.y = THREE.MathUtils.clamp(controls.target.y, gy, H / 2);
  controls.target.z = THREE.MathUtils.clamp(controls.target.z, -100, 100);
  camera.position.add(controls.target.clone().sub(before));
  controls.update();
  if (!zDrag) zBar.value = distToBar(camDist());
  faceCards();
  renderer.render(scene, camera); css.render(scene, camera);
});
addEventListener('resize', () => {
  camera.aspect = bw() / bh(); camera.updateProjectionMatrix();
  renderer.setSize(bw(), bh()); css.setSize(bw(), bh());
});
async function inlinePrintAsset(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(7000) });
  if (!response.ok) throw new Error('Could not load a print asset.');
  const blob = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

const SVG_NS = 'http://www.w3.org/2000/svg';
function projectPrintNames(copy, view, width, height) {
  const labels = document.createElementNS(SVG_NS, 'svg');
  labels.setAttribute('class', 'printLabels');
  labels.setAttribute('viewBox', `0 0 ${width} ${height}`);
  const defs = document.createElementNS(SVG_NS, 'defs');
  labels.append(defs);
  const inverse = live.getScreenCTM().inverse();
  const projected = new THREE.Vector3();
  view.updateMatrixWorld();
  function project(matrix, x, y) {
    const svgX = matrix.a * x + matrix.c * y + matrix.e;
    const svgY = matrix.b * x + matrix.d * y + matrix.f;
    bend(projected.set(svgX - W / 2, H / 2 - svgY, NAME_Z)).project(view);
    return [(1 + projected.x) * width / 2, (1 - projected.y) * height / 2];
  }
  const copies = [...copy.querySelectorAll('text')];
  const originals = [...live.querySelectorAll('text')];
  const wasFar = live.classList.contains('zfar');
  if (wasFar) live.classList.remove('zfar');
  try {
    for (const [index, text] of originals.entries()) {
      const raster = copies[index];
      if (text.matches('.ps-hidename') || text.closest('.tag, #hl, .ps-far, [visibility="hidden"]') || text.querySelector('a')) {
        raster.remove();
        continue;
      }
      const screen = text.getScreenCTM();
      if (!screen || !text.textContent.trim()) continue;
      const matrix = inverse.multiply(screen);
      const label = raster.cloneNode(true);
      label.querySelectorAll('.tag').forEach(tag => tag.remove());
      label.removeAttribute('style');
      const textPath = text.querySelector('textPath');
      if (textPath) {
        const path = live.querySelector(textPath.getAttribute('href'));
        if (!path) continue;
        const length = path.getTotalLength();
        if (!length) continue;
        const offset = textPath.startOffset.baseVal;
        const anchorAt = offset.unitType === SVGLength.SVG_LENGTHTYPE_PERCENTAGE ? length * offset.valueInSpecifiedUnits / 100 : offset.value;
        const positions = [0, anchorAt, length];
        for (let at = 4; at < length; at += 4) positions.push(at);
        positions.sort((a, b) => a - b);
        const coords = positions.map(at => {
          const { x, y } = path.getPointAtLength(at);
          return project(matrix, x, y);
        });
        let run = 0, anchor = 0;
        for (let i = 1; i < coords.length; i++) {
          run += Math.hypot(coords[i][0] - coords[i - 1][0], coords[i][1] - coords[i - 1][1]);
          if (positions[i] <= anchorAt) anchor = run;
        }
        const from = path.getPointAtLength(Math.max(0, anchorAt - 1)), to = path.getPointAtLength(Math.min(length, anchorAt + 1));
        const a = project(matrix, from.x, from.y), b = project(matrix, to.x, to.y);
        const scale = Math.hypot(b[0] - a[0], b[1] - a[1]) / Math.hypot(to.x - from.x, to.y - from.y);
        if (!Number.isFinite(scale) || scale <= 0) continue;
        const curve = document.createElementNS(SVG_NS, 'path');
        curve.id = `print-label-path-${index}`;
        curve.setAttribute('d', 'M' + coords.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join('L'));
        defs.append(curve);
        const labelPath = label.querySelector('textPath');
        labelPath.setAttribute('href', '#' + curve.id);
        labelPath.setAttribute('startOffset', anchor.toFixed(2));
        label.removeAttribute('transform');
        for (const attr of ['font-size', 'stroke-width', 'letter-spacing']) {
          if (label.hasAttribute(attr)) label.setAttribute(attr, +label.getAttribute(attr) * scale);
        }
      } else {
        const box = text.getBBox(), x = box.x + box.width / 2, y = box.y + box.height / 2;
        const [px, py] = project(matrix, x, y);
        const [xx, xy] = project(matrix, x + 1, y);
        const [yx, yy] = project(matrix, x, y + 1);
        const a = xx - px, b = xy - py, c = yx - px, d = yy - py;
        label.setAttribute('transform', `matrix(${a} ${b} ${c} ${d} ${px - a * x - c * y} ${py - b * x - d * y})`);
      }
      labels.append(label);
      raster.remove();
    }
  } finally {
    if (wasFar) live.classList.add('zfar');
  }
  return labels.outerHTML;
}

async function printPhotoTexture(copy) {
  keepNameDrawing(copy);
  copy.removeAttribute('id');
  copy.removeAttribute('style');
  copy.querySelectorAll('#hl, .tag, .privacy, #barkp').forEach(el => el.remove());
  const scale = Math.min(4096 / Math.max(W, H), Math.sqrt(8e6 / (W * H)));
  copy.setAttribute('width', Math.max(1, Math.round(W * scale)));
  copy.setAttribute('height', Math.max(1, Math.round(H * scale)));
  const photos = [...copy.querySelectorAll('image[href^="/api/photo/"]')];
  await Promise.all(photos.map(async photo => {
    try { photo.setAttribute('href', await inlinePrintAsset(photo.getAttribute('href'))); }
    catch { photo.remove(); }
  }));
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)], { type: 'image/svg+xml' }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const texture = new THREE.Texture(image);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearFilter;
    texture.generateMipmaps = false;
    texture.needsUpdate = true;
    return texture;
  } finally { URL.revokeObjectURL(url); }
}

function fitPrintCamera(aspect) {
  const view = camera.clone();
  view.aspect = aspect;
  const center = new THREE.Vector3(BX, 0, -25);
  const direction = camera.position.clone().sub(controls.target).normalize();
  view.position.copy(center).add(direction);
  view.lookAt(center);
  const inverse = view.quaternion.clone().invert();
  const tan = Math.tan(THREE.MathUtils.degToRad(view.fov / 2));
  let distance = 0;
  for (const x of [-W / 2, W / 2]) for (const y of [-H / 2, H / 2]) for (const z of [-70, 12]) {
    const corner = bend(new THREE.Vector3(x, y, z)).sub(center).applyQuaternion(inverse);
    distance = Math.max(distance, corner.z + Math.max(Math.abs(corner.x) / (tan * aspect * .96), Math.abs(corner.y) / (tan * .95)));
  }
  view.position.copy(center).addScaledVector(direction, distance);
  view.updateProjectionMatrix();
  return view;
}

function printSkyTexture() {
  const style = getComputedStyle(document.body);
  const canvas = document.createElement('canvas');
  canvas.width = 1; canvas.height = 512;
  const ctx = canvas.getContext('2d'), gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
  gradient.addColorStop(0, style.getPropertyValue('--sky-top').trim());
  gradient.addColorStop(parseFloat(style.getPropertyValue('--sky-middle-stop')) / 100, style.getPropertyValue('--sky-middle').trim());
  gradient.addColorStop(1, style.getPropertyValue('--sky-bottom').trim());
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

window.captureTree3DForPrint = async (paper = 'A4') => {
  const [paperWidth, paperHeight] = PAPERS[paper] || PAPERS.A4;
  const aspect = (paperWidth - 16) / (paperHeight - 16);
  const width = Math.min(4096, Math.round((paperWidth - 16) * 300 / 25.4), Math.floor(Math.sqrt(8e6 * aspect)));
  const height = Math.round(width / aspect);
  const view = fitPrintCamera(width / height);
  const copy = live.cloneNode(true);
  const labels = projectPrintNames(copy, view, width, height);
  const texture = await printPhotoTexture(copy);
  growT = zoomGoal = glide = null;
  for (const p of pieces) {
    if (p.userData.keepScale) p.scale.copy(p.userData.keepScale);
    else p.scale.setScalar(1);
  }
  folMesh.material.opacity = 1;
  nameLayer.style.transition = 'none'; nameLayer.style.opacity = 1;
  const labelPlane = new THREE.Mesh(bentPlane(NAME_Z), new THREE.MeshBasicMaterial({
    map: texture, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, side: THREE.DoubleSide
  }));
  labelPlane.renderOrder = 10;
  const groundMaterial = ground.material;
  const background = scene.background;
  const sky = printSkyTexture();
  const shadow = new THREE.ShadowMaterial({ opacity: .16, depthWrite: false });
  const previousRatio = renderer.getPixelRatio(), routeShown = route.visible;
  try {
    ground.material = shadow;
    route.visible = false;                                       // the flat PDF leaves the gold route out too
    scene.background = sky;
    scene.add(labelPlane);
    renderer.setPixelRatio(1);
    renderer.setSize(width, height, false);
    renderer.render(scene, view);
    const src = renderer.domElement.toDataURL('image/jpeg', .98);
    if (!src.startsWith('data:image/jpeg')) throw new Error('Could not capture this 3D view. Please try again.');
    return { src, width, height, labels };
  } finally {
    route.visible = routeShown;
    ground.material = groundMaterial;
    scene.background = background;
    scene.remove(labelPlane);
    texture.dispose(); sky.dispose(); labelPlane.geometry.dispose(); labelPlane.material.dispose(); shadow.dispose();
    renderer.setSize(bw(), bh(), false);
    renderer.setPixelRatio(previousRatio);
    renderer.render(scene, camera);
  }
};
window.__t3d = { camera, controls, nameMats, scene };                          // for checking views from the browser console
document.documentElement.classList.add('d3');

