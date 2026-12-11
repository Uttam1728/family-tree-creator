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
