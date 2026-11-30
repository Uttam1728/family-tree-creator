# Family tree

A mango-tree style family tree in one HTML file. Open `index.html` in a browser (serve it over http for Google Input Tools typing).

Live: https://family-tree-creator.pages.dev

Deploy (from this folder; uses `wrangler.toml`, which links the share-link storage):
`rm -rf dist && mkdir dist && cp index.html dist/ && npx wrangler pages deploy --branch main`

Share links: the 🔗 Share button saves a read-only copy at `/s/<name>` (stored in Cloudflare KV by `functions/api/share`).
