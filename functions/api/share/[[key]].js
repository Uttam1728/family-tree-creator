// Shared read-only trees, stored in Cloudflare KV (binding SHARES).
//   GET  /api/share/<key>                  -> the tree JSON
//   POST /api/share  {key?, tree, secret}  -> {key}; a key can only be overwritten by the browser that made it
const KEY = /^[a-z0-9-]{3,30}$/;
const json = (body, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
const hash = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))]
  .map(b => b.toString(16).padStart(2, '0')).join('');

export async function onRequestGet({ params, env }) {
  const key = params.key?.[0] || '';
  const tree = KEY.test(key) ? await env.SHARES.get(key) : null;
  if (!tree) return json({ error: 'not found' }, 404);
  return new Response(tree, { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
}

export async function onRequestPost({ request, env }) {
  const { key: wanted, tree, secret } = await request.json().catch(() => ({}));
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
  await env.SHARES.put(key, tree, { metadata: { owner } });
  return json({ key });
}
