// ---- send the tree on WhatsApp (or any app): a ready-made Gujarati message + the link ----
function sendTree() {
  const url = shareURL();
  if (!url) return openShare(innerWidth / 2 - 150, 70); // no link yet: create one first
  let people = 0, gens = 0; (function w(n, d) { people++; gens = Math.max(gens, d); n.children.forEach(c => w(c, d + 1)); })(root, 1);
  const title = root.title ?? 'રાદડિયા પરિવાર';
  const text = `🌳 *${title}: આપણું કુટુંબ વૃક્ષ*\n${root.name ? root.name + 'થી ' : ''}આજ સુધીની ${gens} પેઢી, ${people} સભ્યો, એક જ વૃક્ષ પર! 🙏\n\n`
    + `👤 *મારા સંબંધ*: તમારું નામ પસંદ કરો, દરેક વ્યક્તિ તમારા શું થાય તે દેખાશે (કાકા, મોટા બાપા, ભાઈ…)\n`
    + `🤝 કોઈ પણ બે નામ પર ટૅપ કરો, બંને વચ્ચેનો સંબંધ દેખાશે\n▶ *ઊગતું જુઓ*: વૃક્ષને પેઢી દર પેઢી ઊગતું જુઓ`;
  if (navigator.share) navigator.share({ title, text, url }).catch(() => {}); // phone: WhatsApp & co.
  else open(`https://wa.me/?text=${encodeURIComponent(`${text}\n\n👉 ${url}`)}`, '_blank'); // computer: WhatsApp Web
}

// ---- Print / poster: choose the paper, optionally add a QR code to the share link, leaves repainted sharper ----
const shareURL = () => { const k = viewKey || activeLink.key; return k ? `${location.origin}/s/${k}` : null; };
let qrLoading = null;
const loadQR = () => {
  if (window.qrcode) return Promise.resolve();
  if (qrLoading) return qrLoading;
  qrLoading = new Promise((resolve, reject) => {
    const sc = document.createElement('script');
    const finish = ok => {
      clearTimeout(timer); sc.onload = sc.onerror = null; sc.remove();
      if (ok && window.qrcode) resolve();
      else reject(new Error('QR code could not be loaded.'));
    };
    const timer = setTimeout(() => finish(false), 5000);
    sc.src = 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js';
    sc.onload = () => finish(true); sc.onerror = () => finish(false);
    document.head.append(sc);
  }).catch(error => { qrLoading = null; throw error; });
  return qrLoading;
};
function resetTreeInput() {
  if (dragMoved && (shapeDrag || labelDrag)) { pinch = null; pointerEnd({ pointerId: -1 }); }
  touches.clear(); pinch = null; drag = labelDrag = shapeDrag = null;
  lastMeTap = lastTouchActivation = null; dragMoved = false;
  cancelAnimationFrame(liveFrame); liveFrame = 0;
  cancelAnimationFrame(flyFrame); flyFrame = 0;
  document.getElementById('dragcover').style.display = 'none';
}
function settleTree() { stopGrow(); resetTreeInput(); }
const PAPERS = { A4: [297, 210], A3: [420, 297], A2: [594, 420], A1: [841, 594] };
function printDimensions(size, width = W, height = H) {
  const [pw, ph] = PAPERS[size], scale = Math.min((pw - 16) / width, (ph - 16) / height) * .995;
  return [(width * scale).toFixed(2), (height * scale).toFixed(2)];
}
async function printImage() {
  if (folPaint) await folPaint.ready;
  const k = Math.min(1.5, Math.sqrt(4e6 / (W * H)));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.floor(W * k)); c.height = Math.max(1, Math.floor(H * k));
  const g = c.getContext('2d');
  if (!g) throw new Error('This phone could not prepare the picture. Please try again.');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  const fol = document.getElementById('folc');
  if (fol.width) g.drawImage(fol, 0, 0, c.width, c.height);
  const copy = svg.cloneNode(true);
  copy.querySelector('#growLines')?.remove();
  copy.querySelector('#hl')?.replaceChildren(); copy.querySelector('#handles')?.replaceChildren();
  copy.querySelectorAll('.tag, .privacy, .ps-far').forEach(t => t.remove());
  copy.querySelectorAll('.ps-hidename').forEach(t => t.setAttribute('visibility', 'hidden')); // medallion style: pictures show the zoomed-in look
  copy.querySelectorAll('[data-grow]').forEach(e => { e.style.animation = ''; delete e.dataset.grow; });
  copy.querySelectorAll('g[fill="url(#barkp)"]').forEach(e => e.setAttribute('fill', '#5a3418'));
  [...copy.querySelectorAll('text')].filter(t => t.querySelector('a')).forEach(t => t.remove()); // real credit links sit over the picture
  copy.setAttribute('font-family', "'Noto Serif Gujarati', 'Noto Sans Gujarati', 'Gujarati Sangam MN', Shruti, serif");
  copy.setAttribute('width', c.width); copy.setAttribute('height', c.height);
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)], { type: 'image/svg+xml' }));
  let timer;
  try {
    const image = new Image(); image.src = url;
    await Promise.race([image.decode(), new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('The print picture took too long. Please try again.')), 10000);
    })]);
    g.drawImage(image, 0, 0, c.width, c.height);
    const picture = c.toDataURL('image/jpeg', .94);
    if (!picture.startsWith('data:image/jpeg')) throw new Error('This phone could not prepare the picture. Please try again.');
    return picture;
  } finally { clearTimeout(timer); URL.revokeObjectURL(url); c.width = c.height = 0; }
}
function showPrintPreview(preview, picture, qr, size) {
  const frame = typeof picture === 'string' ? { src: picture, width: W, height: H } : picture;
  const [pw] = printDimensions(size, frame.width, frame.height), title = esc(root.title || 'Family Tree');
  const fontLink = frame.labels ? document.querySelector('link[href^="https://fonts.googleapis.com/"]')?.outerHTML : '';
  preview.document.open();
  preview.document.write(`<!doctype html><html lang="gu"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} — Print</title>${fontLink || ''}<style>
    * { box-sizing: border-box; } body { margin: 0; background: #eee; color: #4a2c12; font: 15px/1.4 system-ui,sans-serif; }
    header { padding: 12px; } nav { display: flex; flex-wrap: wrap; gap: 8px; }
    button { min-height: 44px; padding: 10px 14px; border: 1px solid #b89a7a; border-radius: 8px; font: 600 15px system-ui; background: #fffaf2; color: #4a2c12; }
    #printNow { background: #6b3e1e; color: white; } button:disabled { opacity: .5; }
    #sheet { position: relative; width: 100%; max-width: 1000px; aspect-ratio: ${frame.width} / ${frame.height}; margin: auto; background: white; overflow: hidden; }
    #poster { display: block; width: 100%; height: 100%; object-fit: contain; }
    .printLabels { position: absolute; inset: 0; width: 100%; height: 100%; font-family: 'Noto Serif Gujarati', 'Gujarati Sangam MN', Shruti, serif; }
    #printQR { position: absolute; right: 1%; top: 1%; width: 14%; padding: 1%; border: 1px solid #d6b896; border-radius: 4px; background: #fffaf2; font-size: clamp(4px, 1.5vw, 10px); text-align: center; }
    #printQR:empty { display: none; } #printQR a { display: flex; flex-direction: column; align-items: center; gap: 1mm; color: inherit; text-decoration: none; }
    #printQR svg { display: block; width: 100%; height: auto; }
    footer { position: absolute; bottom: 0; right: 1mm; font-size: 7pt; } footer a { color: #6b4a22; }
    @media print { @page { size: ${size} landscape; margin: 8mm; } html,body { margin: 0; background: white; } header { display: none; }
      #sheet { width: ${pw}mm; max-width: 100%; height: auto; } #printQR { width: auto; right: 2mm; top: 2mm; padding: 2mm; border-radius: 2mm; font-size: 7.5pt; } #printQR svg { width: 22mm; height: 22mm; } * { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
    </style></head><body><header><nav><button id="printNow" disabled>Print / Save PDF</button><button id="backToTree">Back to tree</button></nav>
    <p id="printHint">Preparing the picture…</p></header><main id="sheet"><img id="poster" alt="Family tree" src="${frame.src}">${frame.labels || ''}
    <aside id="printQR">${qr}</aside><footer><a href="https://family-tree-creator.pages.dev">family-tree-creator.pages.dev</a> · app by <a href="https://www.linkedin.com/in/ushank-radadiya/">Ushank Radadiya</a></footer></main></body></html>`);
  preview.document.close();
  // Run the print controls in the new tab itself, even if iOS suspends its opener.
  const controls = preview.document.createElement('script');
  controls.textContent = "const image=document.getElementById('poster'),button=document.getElementById('printNow'),hint=document.getElementById('printHint');const ready=async()=>{await document.fonts.ready;button.disabled=false;hint.textContent='Ready. Tap Print / Save PDF to open the print sheet.'};image.onload=ready;image.onerror=()=>{hint.textContent='The picture could not load. Go back and try again.'};if(image.complete&&image.naturalWidth)ready();button.onclick=()=>{try{window.print()}catch(e){hint.textContent='Could not open printing. Please try Safari’s Share → Print.'}};document.getElementById('backToTree').onclick=()=>window.close();";
  preview.document.body.append(controls);
}
let printSequence = 0;
function openPrint(x, y) {
  settleTree();
  const capture3D = window.captureTree3DForPrint;
  const session = ++printSequence, url = shareURL();
  menu.innerHTML = `
    <b>🖨 Print / PDF</b>
    <label class="r">Paper <select id="pSize" style="flex:none">${['A4', 'A3', 'A2', 'A1'].map(z => `<option${z === (localStorage.getItem('paper') || 'A4') ? ' selected' : ''}>${z}</option>`).join('')}</select><small>landscape · choose the same in the print window</small></label>
    <label class="r"><input id="pQR" type="checkbox" ${url ? 'checked' : 'disabled'}> Add a QR code: scan to open the family tree</label>
    ${url ? '' : '<small>To add a QR code, create a share link first (🔗 Share).</small>'}
    <small id="pMsg">Choose “Save as PDF” in the print sheet to keep a copy.</small>
    <div class="r end"><span style="flex:1"></span><button id="mClose">Cancel</button><button id="pGo" class="primary">Print…</button></div>`;
  const $ = id => document.getElementById(id);
  $('mClose').onclick = () => { ++printSequence; closeMenu(); };
  const mobile = matchMedia('(pointer: coarse)').matches || innerWidth <= 700;
  if (mobile || capture3D) {
    const button = $('pGo'), message = $('pMsg'), paper = $('pSize');
    const qrReady = url ? loadQR().then(() => true, () => false) : Promise.resolve(false);
    let captureVersion = 0;
    const prepare = () => {
      const version = ++captureVersion;
      const format = Object.hasOwn(PAPERS, paper.value) ? paper.value : 'A4';
      button.disabled = true; message.textContent = 'Preparing your print preview…';
      // Prepare while this tab is visible. A blank new tab can suspend its opener on iOS.
      const picture = capture3D ? capture3D(format) : printImage();
      Promise.all([picture, qrReady])
        .then(([picture, hasQR]) => {
          if (version !== captureVersion || session !== printSequence || menu.dataset.mode !== 'print') return;
          button.disabled = false; button.textContent = 'Open print preview';
          message.textContent = hasQR || !url ? 'Your print preview is ready.' : 'Ready without a QR code; the family link will be included.';
          button.onclick = () => {
            const size = Object.hasOwn(PAPERS, $('pSize').value) ? $('pSize').value : 'A4';
            let qrHTML = '';
            if ($('pQR').checked && url) {
              const [host, ...rest] = url.replace(/^https?:\/\//, '').split('/');
              if (hasQR) {
                const q = qrcode(0, 'M'); q.addData(url); q.make();
                qrHTML = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
              }
              qrHTML = `<a href="${esc(url)}">${qrHTML}<span>Open the family tree</span><b>${esc(host)}<br>/${esc(rest.join('/'))}</b></a>`;
            }
            const preview = window.open('', '_blank');
            if (!preview) { message.textContent = 'Please allow the print preview to open, then try again.'; return; }
            try {
              try { localStorage.setItem('paper', size); } catch {}
              showPrintPreview(preview, picture, qrHTML, size);
              closeMenu();
            } catch { message.textContent = 'Could not open the preview. Please try again.'; preview.close(); }
          };
        }).catch(error => {
          if (version !== captureVersion || session !== printSequence || menu.dataset.mode !== 'print') return;
          message.textContent = error.message || 'Could not prepare the print. Please try again.';
          button.disabled = false; button.textContent = 'Try again'; button.onclick = () => openPrint(x, y);
        });
    };
    if (capture3D) paper.onchange = prepare;
    showMenu(x, y, 'print');
    prepare();
    return;
  }
  $('pGo').onclick = async () => {
    const size = Object.hasOwn(PAPERS, $('pSize').value) ? $('pSize').value : 'A4', qr = $('pQR').checked;
    const button = $('pGo'), message = $('pMsg');
    button.disabled = true; message.textContent = 'Preparing your print…';
    try {
      try { localStorage.setItem('paper', size); } catch {}
      let qrHTML = '';
      if (qr && url) {
        try {
          await loadQR();
          const q = qrcode(0, 'M'); q.addData(url); q.make();
          const [host, ...rest] = url.replace(/^https?:\/\//, '').split('/');
          qrHTML = `<a href="${esc(url)}">${q.createSvgTag({ cellSize: 4, margin: 2, scalable: true })}<span>Scan or tap to open</span><b>${esc(host)}<br>/${esc(rest.join('/'))}</b></a>`;
        } catch { message.textContent = 'QR code unavailable. Preparing the print without it…'; }
      }
      if (session !== printSequence || menu.dataset.mode !== 'print') return;
      const [pw, ph] = printDimensions(size);
      document.getElementById('pageSize').textContent = `@media print { @page { size: ${size} landscape; margin: 8mm; } #wrap { width: ${pw}mm !important; height: ${ph}mm !important; aspect-ratio: auto; } }`;
      document.getElementById('posterQR').innerHTML = qrHTML;
      if (lastFol) await paintFoliage(...lastFol, Math.min(4, Math.sqrt(24e6 / (W * H))));
      if (session !== printSequence || menu.dataset.mode !== 'print') { if (lastFol) await paintFoliage(...lastFol); return; }
      closeMenu(); print();
    } catch (error) {
      message.textContent = error.message || 'Could not prepare the print. Please try again.';
      if (lastFol) await paintFoliage(...lastFol).catch(() => {});
    } finally { button.disabled = false; }
  };
  showMenu(x, y, 'print');
}
addEventListener('beforeprint', settleTree);
addEventListener('afterprint', () => { settleTree(); if (lastFol) paintFoliage(...lastFol).catch(() => { folPaint = null; }); });
addEventListener('pagehide', settleTree);
document.addEventListener('visibilitychange', () => { if (document.hidden) settleTree(); });
addEventListener('pageshow', e => {
  if (e.persisted) { settleTree(); if (lastFol) { folPaint = null; paintFoliage(...lastFol).catch(() => {}); } }
});

