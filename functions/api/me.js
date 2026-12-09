// Optional Google sign-in. Your account keeps the secrets of your share links, so My trees opens on any device.
//   GET    /api/me               -> {name, email, picture, secrets} when signed in; else 401 {clientId} (null = sign-in not set up)
//   POST   /api/me {credential}  -> signs in with a Google ID token (from the "Sign in with Google" button); sets the sid cookie
//   PUT    /api/me {secrets?, seen?, unseen?} -> adds {key: secret} pairs / read links you opened ({key: {t: title, at}}) to the account
//   DELETE /api/me               -> signs out
// KV: "user:<google sub>" = {name, email, picture, secrets, seen}; "sess:<sha256(token)>" = google sub (expires after a year).
// The sid cookie is on Path=/api so /api/share can check it too (making a new link needs sign-in).
// Needs GOOGLE_CLIENT_ID in wrangler.toml [vars].
const KEY = /^[a-z0-9-]{3,30}$/, YEAR = 365 * 86400, MAX = 200, SEEN = 50;
const json = (body, status = 200, headers = {}) => Response.json(body, { status, headers: { 'cache-control': 'no-store', ...headers } });
const hash = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))]
  .map(b => b.toString(16).padStart(2, '0')).join('');
const cookie = (v, age, path = '/api') => `sid=${v}; Path=${path}; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax`;
// Only ADMIN_EMAIL (wrangler.toml [vars]) can make, change or delete trees; everyone else who signs in is read-only.
export const isAdmin = (u, env) => !!env.ADMIN_EMAIL && u?.email?.toLowerCase() === env.ADMIN_EMAIL.toLowerCase();
const view = (u, env) => ({ name: u.name, email: u.email, picture: u.picture, secrets: u.secrets || {}, seen: u.seen || {}, admin: isAdmin(u, env) });
const sid = request => request.headers.get('cookie')?.match(/(?:^|;\s*)sid=([0-9a-f]{64})/)?.[1];

export async function me(request, env) {
  const t = sid(request);
  const sub = t && await env.SHARES.get('sess:' + await hash(t));
  return sub ? { sub, user: (await env.SHARES.get('user:' + sub, 'json')) || { secrets: {} } } : null;
}

// Checks a Google ID token (JWT) against Google's public keys: signature, audience, issuer, expiry.
let certs = []; // ponytail: cached per worker instance; refetched when Google rotates to an unknown key id
const b64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
async function googleUser(token, aud) {
  const [h, p, s] = token.split('.'), text = x => JSON.parse(new TextDecoder().decode(b64(x)));
  const head = text(h), claims = text(p);
  if (head.alg !== 'RS256') return null;
  if (!certs.some(k => k.kid === head.kid)) certs = (await (await fetch('https://www.googleapis.com/oauth2/v3/certs')).json()).keys || [];
  const jwk = certs.find(k => k.kid === head.kid);
  if (!jwk) return null;
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64(s), new TextEncoder().encode(h + '.' + p));
  return ok && claims.aud === aud && ['accounts.google.com', 'https://accounts.google.com'].includes(claims.iss)
    && claims.exp * 1000 > Date.now() ? claims : null;
}

export async function onRequestGet({ request, env }) {
  const m = await me(request, env);
  // re-set the cookie: sessions from before moved from Path=/api/me to Path=/api
  return m ? json(view(m.user, env), 200, { 'set-cookie': cookie(sid(request), YEAR) }) : json({ clientId: env.GOOGLE_CLIENT_ID || null }, 401);
}

export async function onRequestPost({ request, env }) {
  const { credential } = await request.json().catch(() => ({}));
  const g = typeof credential === 'string' && env.GOOGLE_CLIENT_ID && await googleUser(credential, env.GOOGLE_CLIENT_ID).catch(() => null);
  if (!g?.sub || g.email_verified === false) return json({ error: 'Google sign-in failed' }, 401);
  const old = (await env.SHARES.get('user:' + g.sub, 'json')) || { secrets: {} };
  const user = { ...old, name: g.name || '', email: g.email || '', picture: g.picture || '' };
  const token = [...crypto.getRandomValues(new Uint8Array(32))].map(b => b.toString(16).padStart(2, '0')).join('');
  await Promise.all([
    env.SHARES.put('sess:' + await hash(token), g.sub, { expirationTtl: YEAR }),
    JSON.stringify(user) !== JSON.stringify(old) && env.SHARES.put('user:' + g.sub, JSON.stringify(user)),
  ]);
  return json(view(user, env), 200, { 'set-cookie': cookie(token, YEAR) });
}

export async function onRequestPut({ request, env }) {
  const m = await me(request, env);
  if (!m) return json({ error: 'Please sign in again' }, 401);
  const { secrets = {}, seen = {}, unseen = [] } = await request.json().catch(() => ({}));
  const pairs = secrets && typeof secrets === 'object' ? Object.entries(secrets) : null;
  const seens = seen && typeof seen === 'object' ? Object.entries(seen) : null;
  if (!pairs || !seens || !Array.isArray(unseen) || !unseen.every(k => KEY.test(k)) || !pairs.length && !seens.length && !unseen.length
    || !pairs.every(([k, s]) => KEY.test(k) && typeof s === 'string' && s.length >= 16 && s.length <= 200)
    || !seens.every(([k, v]) => KEY.test(k) && typeof v?.t === 'string' && v.t.length <= 100 && Number.isFinite(v.at))) return json({ error: 'bad request' }, 400);
  const merged = { ...m.user.secrets, ...secrets };
  if (Object.keys(merged).length > MAX) return json({ error: 'Too many trees in this account' }, 400);
  m.user.secrets = merged;
  const all = { ...m.user.seen };
  for (const [k, v] of seens) if (!(all[k]?.at >= v.at)) all[k] = { t: v.t, at: v.at, ...(typeof v.s === 'string' && v.s.length <= 100 ? { s: v.s } : {}) };
  for (const k of unseen) delete all[k]; // links that no longer exist
  m.user.seen = Object.fromEntries(Object.entries(all).sort((a, b) => b[1].at - a[1].at).slice(0, SEEN)); // newest 50
  await env.SHARES.put('user:' + m.sub, JSON.stringify(m.user));
  return json(view(m.user, env));
}

export async function onRequestDelete({ request, env }) {
  const t = sid(request);
  if (t) await env.SHARES.delete('sess:' + await hash(t));
  const r = json({ ok: true }, 200, { 'set-cookie': cookie('', 0) });
  r.headers.append('set-cookie', cookie('', 0, '/api/me')); // old sessions' cookie path
  return r;
}
