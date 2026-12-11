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
