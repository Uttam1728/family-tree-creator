// GET /api/admin -> every tree link with people/generations, last save and views (admin only, see ADMIN_EMAIL).
//   {trees: [{key, title, subtitle, people, gens, savedAt, today, week, total}], views: bool (false = D1 not set up)}
import { me, isAdmin } from './me.js';

const json = (body, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

export async function onRequestGet({ request, env }) {
  const m = await me(request, env);
  if (!isAdmin(m?.user, env)) return json({ error: m ? 'not admin' : 'sign in' }, m ? 403 : 401);

  const keys = [];
  let cursor;
  do { // tree links are the keys without a "user:" / "sess:" / "img:" / "ver:" prefix
    const page = await env.SHARES.list({ cursor });
    keys.push(...page.keys.filter(k => !k.name.includes(':')));
    cursor = page.list_complete ? null : page.cursor;
  } while (cursor);

  const day = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
  const views = {};
  if (env.DB) {
    const { results } = await env.DB.prepare(
      'SELECT key, SUM(n) total, SUM(CASE WHEN day >= ? THEN n ELSE 0 END) week, SUM(CASE WHEN day = ? THEN n ELSE 0 END) today FROM views GROUP BY key'
    ).bind(day(6), day(0)).all().catch(() => ({ results: [] }));
    for (const r of results) views[r.key] = r;
  }

  // ponytail: reads every tree to count people; fine for hundreds of trees, keep counts in metadata if it gets slow
  const trees = await Promise.all(keys.map(async ({ name: key, metadata }) => {
    const tree = await env.SHARES.get(key, 'json').catch(() => null) || {};
    let people = 0, gens = 0;
    (function walk(n, d) { people++; gens = Math.max(gens, d); (n.children || []).forEach(c => walk(c, d + 1)); })(tree, 1);
    const v = views[key] || {};
    // same title defaults the tree page draws (old trees have no title saved)
    return { key, title: (tree.title ?? 'રાદડિયા પરિવાર') || tree.name || '', subtitle: tree.subtitle ?? 'Radadiya Parivar', people, gens, savedAt: metadata?.savedAt || 0,
      today: v.today || 0, week: v.week || 0, total: v.total || 0 };
  }));
  trees.sort((a, b) => b.savedAt - a.savedAt);
  return json({ trees, views: !!env.DB });
}
