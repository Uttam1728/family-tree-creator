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
