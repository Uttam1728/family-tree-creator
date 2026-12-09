// Shared read-only trees, stored in Cloudflare KV (binding SHARES).
//   GET  /api/share/<key>                  -> the tree JSON (+ x-owner header when x-edit-secret is sent)
//   GET  /api/share/<key>/image.jpg        -> picture of the tree for WhatsApp/link previews (stored as "img:<key>")
//   GET  /api/share/<key>/versions         -> owner only (x-edit-secret): last 10 editing-session versions, newest first
//   POST /api/share  {key?, tree, secret, image?, snapshot?, base?, force?, claim?}  -> {key, savedAt}. Admin only (ADMIN_EMAIL, sid cookie).
//        An existing key can be overwritten only with its secret, or with claim:true (admin takes over a tree made elsewhere: the new secret becomes its owner).
//        base = the savedAt this device last saw; if the link changed since (another device), answers 409 "changed" unless force.
//   DELETE /api/share/<key>  (admin only)
// Versions ("ver:<key>"): when a save starts a new editing session (30+ min since the last version), or snapshot:true
// (restoring), the tree as it was before is kept. Max 10.
import { me, isAdmin } from '../me.js';
const admin = async (request, env) => isAdmin((await me(request, env))?.user, env);
const ADMIN_ONLY = 'Only the admin can change trees. Contact Ushank on WhatsApp: +91 97273 86952';

const KEY = /^[a-z0-9-]{3,30}$/, SESSION = 30 * 60e3, KEEP = 10;
const json = (body, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
const hash = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))]
  .map(b => b.toString(16).padStart(2, '0')).join('');
const count = t => { let n = 0; (function w(x) { n++; (x.children || []).forEach(w); })(t); return n; };

// GET with header x-edit-secret (private edit link): also answers x-owner: 1/0, so a wrong edit link is caught on open.
export async function onRequestGet({ params, env, request }) {
  const key = params.key?.[0] || '';
  if (params.key?.[1] === 'image.jpg') {
    const img = KEY.test(key) && await env.SHARES.get('img:' + key, 'arrayBuffer');
    return img ? new Response(img, { headers: { 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=300' } }) : json({ error: 'not found' }, 404);
  }
  const { value: tree, metadata } = KEY.test(key) ? await env.SHARES.getWithMetadata(key) : {};
  if (!tree) return json({ error: 'not found' }, 404);
  const secret = request.headers.get('x-edit-secret'), isOwner = !!secret && metadata?.owner === await hash(secret);
  if (params.key?.[1] === 'versions') {
    if (!isOwner) return json({ error: 'Only the phone/browser that made this link can see its versions' }, 403);
    return json((await env.SHARES.get('ver:' + key, 'json')) || []);
  }
  const headers = { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-saved-at': String(metadata?.savedAt || 0) };
  if (secret) headers['x-owner'] = isOwner ? '1' : '0';
  return new Response(tree, { headers });
}

export async function onRequestDelete({ params, request, env }) {
  const key = params.key?.[0] || '';
  if (!KEY.test(key)) return json({ error: 'bad request' }, 400);
  if (!await admin(request, env)) return json({ error: ADMIN_ONLY }, 403);
  if ((await env.SHARES.get(key)) === null) return json({ error: 'not found' }, 404);
  await Promise.all([key, 'img:' + key, 'ver:' + key].map(k => env.SHARES.delete(k)));
  return json({ deleted: key });
}

export async function onRequestPost({ request, env }) {
  const { key: wanted, tree, secret, image, snapshot, base, force, claim } = await request.json().catch(() => ({}));
  const JPEG = 'data:image/jpeg;base64,'; // optional preview picture, max ~500 KB
  if (image !== undefined && (typeof image !== 'string' || !image.startsWith(JPEG) || image.length > 700_000)) return json({ error: 'bad image' }, 400);
  if (typeof secret !== 'string' || secret.length < 16 || typeof tree !== 'string' || tree.length > 100_000) return json({ error: 'bad request' }, 400);
  try { if (!Array.isArray(JSON.parse(tree).children)) throw 0; } catch { return json({ error: 'not a family tree' }, 400); }
  if (!await admin(request, env)) return json({ error: ADMIN_ONLY }, 403);
  const owner = await hash(secret), now = Date.now();
  let key = (wanted || '').toLowerCase(), old = { value: null, metadata: null };
  if (key && !KEY.test(key)) return json({ error: 'Use 3–30 letters (a–z), numbers or -' }, 400);
  if (!key) { // random 6-character key that isn't used yet
    for (let i = 0; i < 5 && !key; i++) {
      const k = [...crypto.getRandomValues(new Uint8Array(6))].map(b => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
      if ((await env.SHARES.get(k)) === null) key = k;
    }
    if (!key) return json({ error: 'Please try again' }, 503);
  } else {
    old = await env.SHARES.getWithMetadata(key);
    if (old.value !== null && old.metadata?.owner !== owner && !claim) return json({ error: 'This name is taken, try another' }, 409);
  }
  const m = old.metadata || {};
  if (old.value !== null && !force && base !== undefined && m.savedAt && base !== m.savedAt) return json({ error: 'changed', savedAt: m.savedAt }, 409); // edited on another device
  let verAt = m.verAt || 0;
  if (old.value !== null && old.value !== tree && (snapshot || now - verAt > SESSION)) { // keep the tree as it was before this session
    const vers = (await env.SHARES.get('ver:' + key, 'json')) || [];
    vers.unshift({ at: m.savedAt || now, people: count(JSON.parse(old.value)), tree: old.value });
    await env.SHARES.put('ver:' + key, JSON.stringify(vers.slice(0, KEEP)));
    verAt = now;
  }
  if (image) await env.SHARES.put('img:' + key, Uint8Array.from(atob(image.slice(JPEG.length)), c => c.charCodeAt(0)));
  // img = picture version (previews refresh after an update); savedAt labels the version this tree becomes later
  await env.SHARES.put(key, tree, { metadata: { owner, img: image ? now : (m.img || 0), verAt, savedAt: now } });
  return json({ key, savedAt: now });
}
