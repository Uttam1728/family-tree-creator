// Shared read-only trees, stored in Cloudflare KV (binding SHARES).
//   GET  /api/share/<key>                  -> the tree JSON (+ x-owner header when x-edit-secret is sent)
//   GET  /api/share/<key>/image.jpg        -> picture of the tree for WhatsApp/link previews (stored as "img:<key>")
//   POST /api/share  {key?, tree, secret, image?}  -> {key}; a key can only be overwritten (or deleted) by the browser that made it
const KEY = /^[a-z0-9-]{3,30}$/;
const json = (body, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
const hash = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))]
  .map(b => b.toString(16).padStart(2, '0')).join('');

// GET with header x-edit-secret (private edit link): also answers x-owner: 1/0, so a wrong edit link is caught on open.
export async function onRequestGet({ params, env, request }) {
  const key = params.key?.[0] || '';
  if (params.key?.[1] === 'image.jpg') {
    const img = KEY.test(key) && await env.SHARES.get('img:' + key, 'arrayBuffer');
    return img ? new Response(img, { headers: { 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=300' } }) : json({ error: 'not found' }, 404);
  }
  const { value: tree, metadata } = KEY.test(key) ? await env.SHARES.getWithMetadata(key) : {};
  if (!tree) return json({ error: 'not found' }, 404);
  const headers = { 'content-type': 'application/json', 'cache-control': 'no-store' }, secret = request.headers.get('x-edit-secret');
  if (secret) headers['x-owner'] = metadata?.owner === await hash(secret) ? '1' : '0';
  return new Response(tree, { headers });
}

// DELETE /api/share/<key>  {secret}  -> only the browser that made the link can remove it
export async function onRequestDelete({ params, request, env }) {
  const key = params.key?.[0] || '';
  const { secret } = await request.json().catch(() => ({}));
  if (!KEY.test(key) || typeof secret !== 'string') return json({ error: 'bad request' }, 400);
  const old = await env.SHARES.getWithMetadata(key);
  if (old.value === null) return json({ error: 'not found' }, 404);
  if (old.metadata?.owner !== await hash(secret)) return json({ error: 'Only the phone/browser that made this link can delete it' }, 403);
  await env.SHARES.delete(key); await env.SHARES.delete('img:' + key);
  return json({ deleted: key });
}

export async function onRequestPost({ request, env }) {
  const { key: wanted, tree, secret, image } = await request.json().catch(() => ({}));
  const JPEG = 'data:image/jpeg;base64,'; // optional preview picture, max ~500 KB
  if (image !== undefined && (typeof image !== 'string' || !image.startsWith(JPEG) || image.length > 700_000)) return json({ error: 'bad image' }, 400);
  if (typeof secret !== 'string' || secret.length < 16 || typeof tree !== 'string' || tree.length > 100_000) return json({ error: 'bad request' }, 400);
  try { if (!Array.isArray(JSON.parse(tree).children)) throw 0; } catch { return json({ error: 'not a family tree' }, 400); }
  const owner = await hash(secret);
  let key = (wanted || '').toLowerCase();
  if (key && !KEY.test(key)) return json({ error: 'Use 3–30 letters (a–z), numbers or -' }, 400);
  if (!key) { // random 6-character key that isn't used yet
    for (let i = 0; i < 5 && !key; i++) {
      const k = [...crypto.getRandomValues(new Uint8Array(6))].map(b => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
      if ((await env.SHARES.get(k)) === null) key = k;
    }
    if (!key) return json({ error: 'Please try again' }, 503);
  } else {
    const old = await env.SHARES.getWithMetadata(key);
    if (old.value !== null && old.metadata?.owner !== owner) return json({ error: 'This name is taken, try another' }, 409);
  }
  if (image) await env.SHARES.put('img:' + key, Uint8Array.from(atob(image.slice(JPEG.length)), c => c.charCodeAt(0)));
  await env.SHARES.put(key, tree, { metadata: { owner, img: image ? Date.now() : 0 } }); // img = version, so previews refresh after an update
  return json({ key });
}
