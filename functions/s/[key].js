// /s/<key>: the normal page, plus link-preview tags (WhatsApp, Telegram, iMessage…) with the family title,
// people/generation counts and the tree picture saved at share time.
const esc = s => String(s).replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';');

export async function onRequestGet({ params, env, request }) {
  const page = await env.ASSETS.fetch(new URL('/create', request.url));
  const key = params.key;
  if (!/^[a-z0-9-]{3,30}$/.test(key)) return page;
  const { value: tree, metadata } = await env.SHARES.getWithMetadata(key, 'json');
  if (!tree) return page;

  let people = 0, gens = 0;
  (function walk(n, d) { people++; gens = Math.max(gens, d); (n.children || []).forEach(c => walk(c, d + 1)); })(tree, 1);
  const t = tree.title ?? 'રાદડિયા પરિવાર', sub = tree.subtitle ?? 'Radadiya Parivar'; // same defaults the page draws
  const title = `${t || 'Family Tree'}${sub ? ' · ' + sub : ''}`;
  const desc = `${people} people · ${gens} generations · tap to see the family tree`;
  const url = new URL(request.url), img = metadata?.img ? `${url.origin}/api/share/${key}/image.jpg?v=${metadata.img}` : '';
  const tags = `
    <meta property="og:type" content="website">
    <meta property="og:url" content="${esc(url.origin + url.pathname)}">
    <meta property="og:title" content="${esc(title)}">
    <meta property="og:description" content="${esc(desc)}">
    <meta name="description" content="${esc(desc)}">
    ${img ? `<meta property="og:image" content="${esc(img)}"><meta property="og:image:type" content="image/jpeg">
    <meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
    <meta name="twitter:card" content="summary_large_image">` : ''}`;
  return new HTMLRewriter().on('head', { element: e => e.append(tags, { html: true }) }).transform(page);
}
