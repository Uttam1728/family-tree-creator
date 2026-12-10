# Family Tree Creator: handover notes for coding agents

Live: https://family-tree-creator.pages.dev · Owner: Ushank Radadiya (git user `ushank-r`, repo remote `Uttam1728/family-tree-creator`).
A Gujarati family's patrilineal tree drawn as a mango tree. Real family link: `/s/radadiya` (owned by the user's phone).

**Business model (since 2026-12-09): a paid service, not self-serve.** Families WhatsApp the owner (+91 97273 86952, prefilled "Family tree interested"), pay ₹500 offline (UPI/cash, after the tree is ready) for a lifetime link + PDF, and the owner builds the tree. **Never add online payment.** Only `ADMIN_EMAIL` (wrangler.toml, `ushankradadiya1728@gmail.com`) can create/edit/delete trees, enforced on the server; anyone may sign in but stays read-only. Admin dashboard: `/admin`.

## Working with the owner
- Writes in a mix of Gujarati, English and Hinglish; reply in simple English, use Gujarati family terms where relevant.
- Wants **plans/options first for bigger features**, then builds after "ok". Small bug fixes: just fix.
- **Deploy only when asked** ("deploy" / "ok deploy"); then commit to `main` and deploy (command below). Never commit `leaf-styles.html` (the owner's scratch file).
- Tests mostly on **iPhone Safari**: always check WebKit behaviour (see Testing).
- Likes the lazy, minimal solution: one HTML file, no frameworks, no build step, no npm deps in the app.

## Files
| File | What |
|---|---|
| `public/index.html` | **Homepage** `/`, Gujarati, phone-first (standalone: own CSS/JS). **No sign-in, no create button**: every CTA is a WhatsApp link (`wa.me/919727386952?text=Family%20tree%20interested`); `#contact` = ₹500 card + "નમસ્તે, હું ઉશાંક છું" card (WhatsApp + `tel:`). Lists only Trees I've seen (localStorage `seenTrees`). "Who is who" demo = single flattened image `demo-tree.webp` (made-up 100-man family, "you" = પાર્થ; `REL`/`POS` in the script were read from the real app: `relation()` words + name positions as % of the image). Sticky WhatsApp dock. Animations: **Motion** (motion.dev) from jsDelivr, opacity/transform only, play once; page works without it (`html.anim` removed after 4 s). Hero = `hero-wood.webp` + `hero-leaves.webp` (transparent layers of `/s/sample`: branches+name leaves / foliage canvas); `home-tree.jpg` = preview picture (= the app's `snapshot()` of the sample). Example link `/s/sample` = a **made-up 100-man, 6-generation family, no women** (owner's choice; old 17-person sample backed up in `mockups/sample-backup/`). Demo, hero and sample are the same family. Desktop (≥1100px): sticky right sidebar with the real app in an iframe `/s/sample?embed` (only loaded on desktop). `?embed` in app.js: not saved to Trees I've seen, links open in `_top`, no home/sign-in buttons, grows once on load. |
| `public/create.html` | The app page (editor `/create`, read link `/s/<key>`, edit link `/e/<key>` via `_redirects`). |
| `public/_redirects` | `/e/* /create 200`. |
| `public/style.css` | All CSS. |
| `public/app.js` | All app JS (vanilla, one classic script, globals used by inline `onclick`s). |
| `functions/api/share/[[key]].js` | Cloudflare Pages Function: share-link API (KV). |
| `functions/api/me.js` | Google sign-in API. Exports `me()` and `isAdmin(user, env)`; `GET /api/me` answers `admin: true/false`. |
| `functions/api/admin.js` | `GET /api/admin` (admin only): every tree (KV keys without `:`) with title, people, gens, savedAt and views today / 7 days / total. Title uses the tree page's defaults (`title ?? 'રાદડિયા પરિવાર'`). |
| `public/admin.html` | `/admin`: Google sign-in (admin only, others see "view only"), totals, tree table with Open / Edit / Copy link / Delete, "＋ New tree" (`/create?new`). **Edit on a tree without a secret in the account = take-over**: new secret, `POST /api/share {claim:true, force:true}` with the same tree, secret saved to the account (`PUT /api/me`), then `/e/<key>#<secret>`. |
| `schema.sql` | D1 table `views(key, day, n)` for view counts. |
| `functions/s/[key].js` | Serves `/s/<key>` = `create.html` + link-preview meta tags (og:title/description/image) via HTMLRewriter. Also **counts views** in D1 (`DB`): one per device per tree per UTC day (cookie `v_<key>`, Path `/s/<key>`), skips link-preview bots (UA regex) and `?embed`. |
| `wrangler.toml` | Pages config: `pages_build_output_dir = "public"`, KV binding `SHARES` (id `4bfff2564ebb4f7ea9d0f45e2be1af39`), `[vars] GOOGLE_CLIENT_ID`, `ADMIN_EMAIL`, R2 `PHOTOS`, D1 `DB` (`family-tree-views`, id `3a70a0fc-5e83-4bb7-84d0-77660d2715a2`; D1 free tier = 100k writes/day, KV only 1k, so counts live in D1). |

`create.html` must load files with **absolute paths** (`/app.js`, `/style.css`): on `/s/<key>` and `/e/<key>` a relative `app.js` would hit `/s/app.js` → the `/s/[key]` function → HTML, and the app breaks.

## Run, deploy
- Local (with functions + a **local fake KV** in `.wrangler/`): `npx wrangler pages dev --port 8788` → http://127.0.0.1:8788 (serves `public/` directly; just reload after edits; restart if a function file changes). Links made locally are **not** on Cloudflare.
- Deploy (wrangler is logged in): `npx wrangler pages deploy --branch main`.
- Syntax check: `node --check public/app.js`.

## URL modes (app.js)
- `/`: homepage. `/create`: editor, **admin only**: `#gate` (WhatsApp contact + "Admin? Sign in") covers it when signed out or when `/api/me` says `admin: false`; the server refuses every share POST/DELETE from non-admins anyway. First visit starts with an **empty tree** (`fresh()`, not `SAMPLE`); "＋ New tree" names that empty tree instead of adding a second one (`openTreeName`). ⋯ → "Load sample" still loads the old built-in `SAMPLE`.
- `/s/<key>`: **read-only** (`viewKey`, `body.view`; `.edit` elements hidden, `.viewonly` shown). Never writes localStorage (`save`/`saveHist` no-op). Data from `/api/share/<key>`, passed through `clean()` (untrusted input).
- `/e/<key>#<secret>`: **private edit link**. Loads the shared tree into this device's editor if the secret matches (`x-owner` header), stores the secret, then `history.replaceState` to `/e/<key>` (secret removed from the address bar). `/e/<key>` without `#` works on a device that already has the secret.

## Data model
Tree node: `{ name, leaf, girl?, born?, ph?, children[], ox?, oy?, bx?, by?, lt?, title?, subtitle?, village? }` (title/subtitle/village only on root; `title === undefined` → default "રાદડિયા પરિવાર").
- `ser()` serialises only those keys (layout fields like `x,y,par,P,fan,d,i,w,la` are runtime-only). `clean()` keeps only these keys with correct types (shape numbers go straight into SVG attributes; never trust shared data).
- `children` order = **birth order, eldest first = leftmost branch**. Default = boy; `girl: true` = દીકરી (edit box tick "દીકરી"; "+ Add a child" rows have the tick too). A girl leaf is the **same leaf in rose** (gradients `#pku`/`#pkd`, rose edge/veins/name; the owner tried a mango and dropped it: crowded, looked like bulbs). A girl **branch** (has children) gets a **rose band** behind her name (`use.band` on the name path, sized/placed after `declutter()` from the final startOffset and font size). `relation()` gives girls બહેન / ફઈ / ભત્રીજી / દીકરી / પૌત્રી with "ની" (g≥2 → "N પેઢી ઉપરનાં ફઈ", not confirmed with the owner).
- `leaf: true` = youngest generation drawn as a named leaf. New sons are added as leaves.

## Rendering (`render()`)
- Trunk = single-child chain from root; canopy fans out from the first fork (`fork`). Fan geometry constants `R0, RING, A0, A1` at the top of the script.
- Branches are filled "ribbons" (bezier `c.P`) with a bark pattern; names ride on the branch via `<textPath>`. Leaves are SVG groups. Trunk ancestors are text up the trunk.
- ~7,000 background leaves are drawn into an SVG string → blob image → **canvas `#folc`** (`paintFoliage`, returns a Promise; `sharp` arg for print).
- `declutter()` slides/shrinks names that collide. The tag line under a name (`text.tag`) is excluded and then follows its name.
- DOM hooks: `[data-i]` = person index (clicks), `[data-b]` = a branch's wood pieces (`"t"` = trunk), `#hl` = highlight layer, `#title`.
- `geo` = `{ox, oy, T, trunk, fork, titleY}`; `spot(n)` = a person's position; `c.la` = angle the branch arrives at (leaves continue it).
- Undo/redo: JSON snapshots in `past/future` (`update()` pushes; `restore()` for undo/redo).

## Screen layout (create.html)
Top bar: 🏠 · ↶ · title (`#hTitle`, set in `render()`; editor: tap = My trees; `#syncStat` under it) · ↷ · `#loginBtn` (avatar). `.strip` under it holds mode lines (`#hint` only in Shape mode, `#meStatus`/`#meExit`, `#resetShapes`/`#shapeDone`); hidden when empty.
Bottom bar `.dock` (Gujarati, thumb zone, line icons from the `<symbol>` sprite `#i-*` in create.html, no emojis): શોધો · મારા સંબંધ (read link) / મોકલો (editor: `sendTree()` = straight to the share sheet when the tree has a link, else the create-link box; link settings = ⋯ → લિંકનાં સેટિંગ → `openShare`) · ઊગતું જુઓ · ⋯ વધુ → `#more` sheet (`openMore/closeMore`). Boxes open at `menuAt()` = just above the dock; on phones `#menu` is a bottom sheet lifted above the keyboard by `--kb` (visualViewport). `.fitbtn` ⤢ = `fit()`. `#coach` one-time hint (localStorage `coachSeen`). `#relCard`/`#growCap` sit above the dock (`--dock`). Mockup of this: `mockups/toolbar.html` (untracked, not deployed).

## Add to Home Screen (PWA)
`public/manifest.webmanifest`: `start_url` `/?app` = the homepage, which lists every tree (mine + seen) at the top (`#lists`). Icons added earlier (they remember the page they were added from) are sent home on launch by app.js (standalone + no `sessionStorage.appHome`; the homepage sets it). iPhone: links always open in Safari (Apple doesn't let web apps capture links), and the home-screen app has its own storage, so its seen-list only has trees opened inside the app. Icons `icon-192/512.png`, `icon-maskable.png`, `apple-touch-icon.png` (sample tree on sky). ⋯ વધુ → "ફોનમાં ઍપની જેમ રાખો" (`installApp`): Chrome/Android = real install prompt (`beforeinstallprompt`), iPhone = Share → Add to Home Screen steps; hidden when already installed. iPhone icon name = the tree title (`apple-mobile-web-app-title`, set in `render()`). No service worker (not needed for install).

## Features → code
- **Edit box** `openMenu`: name, sons list + "+ Add a son", birth order (`#mOrder`), More options: Move under (`attachPicker` search), leaf toggle, reset bend, remove (two taps). It slides up to stay on screen (ResizeObserver).
- **Find** `openFind`: two search fields (`attachPicker`, vowel-tolerant `loose()`), or tap two people on the tree (`findTap`). **Tap two people** on read-only links: `tapPerson` + `#relCard`.
- **Relationship** `relation(A, B)` → `{lca, a, b, g, word, of}`; `relationHTML` builds "X, Yના કાકા થાય" sentences + "પેઢી: … · Common ancestor …". Rules (approved by the owner):
  - Generation gap g = b − a. Same gen: મોટા ભાઈ / નાનો ભાઈ. +1: મોટા બાપા / કાકા. +2 દાદા, +3 પરદાદા, more: "N પેઢી ઉપરના દાદા". −1 ભત્રીજો, −2 પૌત્ર, −3 પ્રપૌત્ર. Direct line: પિતા/દાદા/પરદાદા, દીકરો/પૌત્ર/પ્રપૌત્ર.
  - **Seniority by family line**: compare the two brothers where the lines split (`lca.children` order); the leftmost line is senior → મોટા/મોટા બાપા.
  - Grammar: elder words take **ના** (કાકા, મોટા ભાઈ…), others **નો** (નાનો ભાઈ, ભત્રીજો).
- **View as me** (`mePick`, `setMe`, `openFindMe`, "👤 Find yourself"): every name gets a gold tag with what *me* calls him; your line glows; glides to you only if zoomed out (`z < 0.6`). **Not persisted** (owner's choice). Tags hidden in print and in the share picture.
- **Grow** (`grow` → `run`): brown **line overlay** draws along trunk/branches (stroke-dashoffset, dasharray `1 2` so no stray dot at the far end), real pieces fade in (`[data-b]`, `[data-i]`), crown canvas opacity steps per generation, caption `#growCap`. ~4 s. **No SVG masks/filters: WebKit (iPhone) does not animate CSS inside `<mask>`.** No autoplay on shared links (owner's choice). Tap skips.
- **Share** (`openShare`, `pushShare`, `scheduleSync`, `runSync`): see below. **📤 Share** for viewers (`sendTree`): share sheet / WhatsApp Web with a ready Gujarati message.
- **Google sign-in** (optional; `functions/api/me.js`, `openAccount`, `gotAccount`, `backupSecrets`): the account only stores the link secrets (`user:<sub>` = `{name,email,picture,secrets}`, session `sess:<sha256(token)>`, cookie `sid` on `/api/me`). Signing in on a new device adds those online trees to My trees. Cookie `sid` is on Path `/api` (share API checks it). **Trees I've seen**: `/s/` opens are kept in localStorage `seenTrees` `{key:{t,at}}` and in the account (`user.seen`, newest 50), shown in My trees and on the homepage (`syncSeen`, `seenHTML`). Google ID token checked against Google's JWKS in the function. Button hidden while `GOOGLE_CLIENT_ID` (wrangler.toml `[vars]`) is empty.
- **મૂળ ગામ** (`root.village`): edited in `openTitle` (tap the family name), drawn as a line under the subtitle (`titleH` grows by 46); empty = not shown.
- **Photo + age** (admin edit box): `person.ph` = photo id, JPEG in R2 bucket `family-tree-photos` (binding `PHOTOS`), served by `functions/api/photo/[id].js` (GET public + cached forever, PUT admin only). `uploadPhoto` centre-crops to 256×256 on the phone; a new photo = a new id. Drawn at the stem end of leaves and beside trunk names (`photoSVG`); no photo = old look. Age is typed, stored as `person.born` (birth year), shown in the tap card (`personCard`, hidden over 100). `relation()`: when both ages are known, real age beats the left/right line for મોટા/નાના ભાઈ and મોટા બાપા/કાકા (A vs B's side in A's generation).
  - **Upload flow (Dec 2026):** pick a file → **square crop** in the edit box (`cropPhoto`: drag to move, pinch / slider / wheel to zoom, circle guide = what the tree shows) → 256×256 JPEG → `uploadPhoto` sends it with **XHR** (fetch can't report upload progress) and a green **progress ring** fills around the thumbnail (`#mPhRing`, an SVG: toggle it with `toggleAttribute('hidden')`, `.hidden =` does nothing on SVG). Upload works on the owner's iPhone and PC (confirmed); R2's `object_count` in `wrangler r2 bucket info` lags by hours, so check a photo with `GET /api/photo/<id>` instead.
  - **Branch people** (not leaves, not trunk) get their photo on their branch just before the name (`.bph`, placed after the name-fitting pass; after the name if no room). Known issue: brothers' photos can overlap near the fork.
  - **Photo style per tree** (`root.ps`, kept by `clean()`/`ser()`): admin picks it in the family-name box (`openTitle`, live preview, Cancel restores). 12 styles in `PHOTO_STYLES`; the drawing always makes small circles and `stylePhotos()` re-dresses them after each full render: frames (big, square, polaroid, wood, stamp, leaf-shaped, camera badge) in place; `photoleaf` puts the face inside the leaf; `medal` / `hang` / `locket` move to a top layer at the person's place. `medal`: `.ps-far` dots when zoomed out (`#svg.zfar`, z < 0.8, set in `applyZoom`), `.ps-near` medallion + name ribbon (name hidden) when zoomed in; print CSS and the share pictures (`snapshot`, print copy) always use the zoomed-in look. Mockups and research the owner reviewed: https://claude.ai/artifact/Q6SRUbYHJRYvszmX4fuoDN. Not built: elders' gallery at the roots, garland frame (needs a 'passed away' flag).
- **Print / poster** `openPrint`: paper A4–A1 (`<style id="pageSize">` sets `@page`), optional QR (lib `qrcode-generator@1.4.4` lazy-loaded from jsDelivr) in a compact card top-right, clickable in the PDF (`<a>`); foliage repainted sharper before print (not on iOS: canvas limits). The credit line under the tree links to the site and the owner's LinkedIn.
- **Loader** `#loader` stays until the final tree's leaves are painted (`painted()`, `treeReady`).
- **Link preview picture**: `snapshot()` → 1200×630 JPEG uploaded with each save.

## Share links & sync (KV)
KV keys: `<key>` = tree JSON (metadata `{owner: sha256(secret), img, verAt, savedAt}`), `img:<key>` = preview JPEG, `ver:<key>` = last 10 versions `[{at, people, tree}]`.
API (`functions/api/share/[[key]].js`):
- `GET /api/share/<key>` → tree (+ `x-saved-at`, + `x-owner: 1|0` when `x-edit-secret` is sent).
- `GET /api/share/<key>/image.jpg`; `GET /api/share/<key>/versions` (owner only).
- `POST /api/share {key?, tree, secret, image?, snapshot?, base?, force?, claim?}` → `{key, savedAt}`. **Admin only** (403 "Only the admin can change trees…"). Only the owner hash may overwrite an existing key (409 "This name is taken"), unless `claim: true` (admin take-over: the new secret becomes the owner). `base` ≠ stored `savedAt` → **409 "changed"** (edited on another device) unless `force`. A version is kept when a save starts a new session (>30 min since the last version) or on `snapshot` (restore).
- `DELETE /api/share/<key>` (admin only, no secret needed) removes the tree, its image and its versions.
Client: each link has its own secret (`shareSecrets[key]`; legacy `shareSecret`). Once a link exists, **edits auto-save ~4 s after the last change** (status chip `#syncStat`: "🔗 radadiya · ✓ Saved to link"). On opening the editor, `checkLatest()` pulls newer server data (or shows "Changed elsewhere": Load latest / Keep mine). Reset / Test data call `startOver()`, which **unlinks** so a new tree never overwrites the family link. KV is eventually consistent (~60 s across regions).

localStorage keys: `familyTree`, `familyTreeHistory`, `shareKey`, `shareSecrets`, `shareSecret` (legacy), `shareSaved` (last JSON sent), `shareBase` (server savedAt seen), `paper`.

## Testing (what has worked)
- Playwright lives in `/tmp/pw` (`npm i playwright@1.60` matches the cached WebKit `webkit-2287` in `~/Library/Caches/ms-playwright`). Scripts there: `ios-grow-local.js`, `poster.js`, `findme.js`, etc. Use `devices['iPhone 13']`.
- WebKit headless here draws Gujarati conjuncts badly when zoomed (dotted circles); a real iPhone is fine. Use Chromium screenshots for label layout and WebKit for behaviour.
- PDF checks: Chromium `page.pdf({ preferCSSPageSize: true })`, then list links with `re.findall(rb'/URI\s*\(([^)]*)\)', pdf)`.
- The chrome-devtools MCP needs a Chrome started with `--remote-debugging-port=9222`.

## Handover (2026-12-09): open work
0. **Admin / business model work (this session) is done and deployed**: admin-only editing, `/admin` with view counts, WhatsApp homepage, 100-man sample/demo/hero, take-over Edit, New tree from scratch. Commits are local only: `main` is **ahead of origin by 2**, not pushed. Testing it locally needs a fake admin session in the local KV (`sess:<sha256(token)>` → sub, `user:<sub>` with the admin email) and `--binding ADMIN_EMAIL=...` on `wrangler pages dev`. Two sessions worked in this folder at once on 2026-12-09; check `git log` before assuming the tree is yours.
1. ~~Photo upload on the owner's iPhone~~: works (Dec 2026). The 'not showing' report was branch people having no photo drawn (fixed).
2. Must work on iPhone Safari, Android Chrome and desktop Chrome (owner's requirement).
2b. ~~Crop step~~: built (square crop + upload progress ring).
3. Mockups waiting for a decision: `mockups/wife-details-video/` (wife's name in the tap card, Grow → WhatsApp-status video). Owner chose only મૂળ ગામ from "family details" (built); wife + video not approved yet. Video recording is doubtful on iPhone Safari: test before promising.
4. `public/safari-test.html` is uncommitted but gets deployed (it's in `public/`); ask the owner whether to delete it.
5. Archived money ideas: `mockups/archive/earn-options.html` (price tiers, referral bar, framed prints, samaj offer).

## Ideas not built yet
Breeze: make the background crown foliage (canvas `#folc`) move gently, paused while pinch/panning (owner wants this, later; a first try that swayed only the named leaves was rolled back; Dec 2026 mockups `mockups/breeze.html` also rejected as "not realistic": whole-crown rotate/skew, and canvas strip-warp bend + rustle). "Suggest an addition" from read-only links (relatives propose, owner approves); English ⇄ Gujarati name toggle; family stats card; "My trees" (several trees per device; now one tree per browser); birthdays, a 'passed away' flag, daughters/spouses.
