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
