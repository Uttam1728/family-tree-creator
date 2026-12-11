# Family Tree Creator

Gujarati family tree drawn as a mango tree. Vanilla JS, no build step, no npm deps in the app. Cloudflare Pages + Functions (KV, R2, D1).
Full handover notes: `AGENTS.md`. Don't read it whole; open the section you need (Files, URL modes, Data model, Rendering, Features → code, Share links & sync, Testing).

## Rules
- Reply in simple English; Gujarati family terms where relevant. Plans/options first for big features; small bugs: just fix.
- Deploy only when asked: commit to `main`, then `npx wrangler pages deploy --branch main`.
- Test on localhost first: `npx wrangler pages dev --port 8788` → http://127.0.0.1:8788. Must work on iPhone Safari.
- Only `ADMIN_EMAIL` can create/edit trees (server-enforced). Never add online payment.

## App JS map (`public/js/`)
Classic scripts loaded in this order by `public/create.html`, sharing one global scope (inline `onclick`s call these globals).
Order matters: a file may only use, *at load time*, things defined in earlier files. Functions called later can live anywhere.

| File | What |
|---|---|
| `core.js` | Geometry constants, photo/age helpers, `SAMPLE`, URL modes (`viewKey`, `editKey`, `embed`), `clean()`, tree storage, `root`, `ser/save`, undo/redo, `svg`/`menu` refs |
| `foliage.js` | Bark pattern, background leaves canvas (`paintFoliage`, `drawDetail`), loader/`painted`, home thumbs, `declutter()`, view-as-me (`setMe`), `stylePhotos()` |
| `render.js` | `render()` (whole drawing) and `update()` |
| `editor.js` | Menus/sheets, install app, photo upload + crop, edit box `openMenu`, family-name box `openTitle`, `snapshot()` |
| `sync.js` | Share-link save/sync (`pushShare`, `runSync`, `checkLatest`), Google sign-in, Trees I've seen, admin gate |
| `trees.js` | My trees (switch/add/rename/remove), Share box `openShare` |
| `gestures.js` | Tap handling, sky colour, zoom/pan/pinch (`applyZoom`, `fit`, `zoomBy`), shape mode |
| `find.js` | Highlight, `relation()` / `relationHTML()`, tap card, `flyTo`, search picker, Find panels |
| `grow.js` | Grow animation |
| `print.js` | Send on WhatsApp, QR, print/poster |
| `boot.js` | Startup: load shared/edit link, `/api/me`, first draw, coach hint |

Other: `public/tree3d.js` (3D view, ES module), `public/style.css`, `public/index.html` (homepage, standalone), `functions/` (API).
Syntax check: `for f in public/js/*.js; do node --check $f; done`.
