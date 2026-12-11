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
