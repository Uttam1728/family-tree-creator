// People's photos, stored in Cloudflare R2 (binding PHOTOS) as "<id>.jpg". The tree keeps only the id (person.ph).
//   GET /api/photo/<id>  -> the JPEG (a new photo always gets a new id, so it can be cached forever)
//   PUT /api/photo/<id>  -> body = JPEG (the app shrinks it to 256×256 first). Admin only (ADMIN_EMAIL, sid cookie).
// ponytail: a replaced/removed photo stays in R2 (a few KB each); add cleanup if the bucket ever grows large.
import { me, isAdmin } from '../me.js';
const ID = /^[a-z0-9]{10}$/;

export async function onRequestGet({ params, env }) {
  const o = ID.test(params.id) && await env.PHOTOS.get(params.id + '.jpg');
  if (!o) return new Response('not found', { status: 404 });
  return new Response(o.body, { headers: { 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=31536000, immutable' } });
}

export async function onRequestPut({ params, env, request }) {
  if (!ID.test(params.id)) return Response.json({ error: 'bad id' }, { status: 400 });
  if (!isAdmin((await me(request, env))?.user, env)) return Response.json({ error: 'Only the admin can add photos' }, { status: 403 });
  const body = new Uint8Array(await request.arrayBuffer());
  if (body.length > 300_000 || body[0] !== 0xff || body[1] !== 0xd8) return Response.json({ error: 'Not a small JPEG' }, { status: 400 });
  await env.PHOTOS.put(params.id + '.jpg', body, { httpMetadata: { contentType: 'image/jpeg' } });
  return Response.json({ id: params.id });
}
