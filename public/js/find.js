// ---- find a person & "how are we related?" ----
// spot = where a person sits on the drawing (group coords): leaf centre, branch end, or name on the trunk
const spot = n => n.fan && n !== geo.fork
  ? (n.leaf ? [n.x + LEAF / 2 * Math.cos(n.la ?? n.a), n.y - LEAF / 2 * Math.sin(n.la ?? n.a)] : [n.x, n.y])
  : [0, 32 + (geo.trunk.length - 1 - geo.trunk.indexOf(n)) * 34];
const who = n => (n.name || '(no name)') + (n.par ? ` (${n.par.name || '?'})` : '');
let hl = null; // { a, b?, lca? } people to light up
function chainD(n, stop) { // glowing route from a person back toward an ancestor, along the branches
  let d = n.leaf ? `M${spot(n)} L${n.x},${n.y}` : '';
  for (let c = n; c !== stop && c.par; c = c.par) {
    if (c.fan && c !== geo.fork) { d += `M${c.P[3]} C${c.P[2]} ${c.P[1]} ${c.P[0]}`; if (c.par === geo.fork) d += `M0,0 L${spot(geo.fork)}`; }
    else d += `M${spot(c)} L${spot(c.par)}`;
  }
  return d;
}
function drawHighlight() {
  const g = document.getElementById('hl');
  if (!g) return;
  const me = meNode(), mine = me && me.par ? `<path d="${chainD(me)}" stroke="#ffd84a" stroke-width="10" stroke-opacity=".45" fill="none" stroke-linecap="round"/>` : '';
  if (!hl || !nodes.includes(hl.a) || (hl.b && !nodes.includes(hl.b))) { hl = null; g.innerHTML = mine; return; }
  const d = chainD(hl.a, hl.b ? hl.lca : undefined) + (hl.b ? chainD(hl.b, hl.lca) : '');
  const ring = (n, c) => { const [x, y] = spot(n); return `<circle class="ring" cx="${x}" cy="${y}" r="${n.leaf ? 70 : 38}" stroke="${c}"/>`; };
  g.innerHTML = mine + (d ? `<path d="${d}" stroke="#ffd84a" stroke-width="18" stroke-opacity=".6" fill="none" stroke-linecap="round"/><path d="${d}" stroke="#fffbe0" stroke-width="5" fill="none" stroke-linecap="round"/>` : '')
    + ring(hl.a, '#ffb300') + (hl.b ? ring(hl.b, '#ffb300') + (hl.lca !== hl.a && hl.lca !== hl.b ? ring(hl.lca, '#e0533d') : '') : '');
}
const childOf = n => `${esc(n.par.name || '?')}${n.girl ? 'ની દીકરી' : 'નો દીકરો'}`;
// What A is to B, in the words the family uses. Girls (n.girl) get their own words and take "ની"; otherwise brothers are listed eldest first, and a whole
// family line is senior or junior by the brother it comes from (leftmost line = elder), so distant ભાઈ/કાકા get it too.
// Returns the word + whether it takes "ના" (respected elders: કાકા, દાદા…) or "નો" (ભાઈ, ભત્રીજો…).
function relation(A, B) {
  const up = n => { const r = []; for (let c = n; c; c = c.par) r.push(c); return r; };
  const upA = up(A), upB = up(B), lca = upA.find(c => upB.includes(c)), a = upA.indexOf(lca), b = upB.indexOf(lca);
  const g = b - a; // generations A is above B (negative = below)
  // where the two lines split: the brothers they come from, eldest first = senior line
  let elderLine = a > 0 && b > 0 && lca.children.indexOf(upA[a - 1]) < lca.children.indexOf(upB[b - 1]);
  // real age beats the family line when both ages are known: compare A with B's side in A's generation (a cousin: B himself; an uncle: B's father)
  const peer = a > 0 && b > 0 && g >= 0 ? upB[g] : null;
  if (A.born && peer?.born && A.born !== peer.born) elderLine = A.born < peer.born;
  let word, elderTerm = false;
  if (A.girl && a > 0) { // a daughter (girls are leaves here, so never someone's forefather)
    word = b === 0 ? [, 'દીકરી', 'પૌત્રી', 'પ્રપૌત્રી'][a] || `${a} પેઢી નીચેની વંશજ`
      : g === 0 ? (elderLine ? 'મોટી બહેન' : 'નાની બહેન') : g > 0 ? (g === 1 ? 'ફઈ' : `${g - 1} પેઢી ઉપરનાં ફઈ`)
      : [, 'ભત્રીજી', 'પૌત્રી', 'પ્રપૌત્રી'][-g] || `${-g} પેઢી નીચેની વંશજ`;
    return { lca, a, b, g, word, of: 'ની' };
  }
  if (a === 0) { word = [, 'પિતા', 'દાદા', 'પરદાદા'][b] || `${b} પેઢી ઉપરના દાદા`; elderTerm = true; }           // B's own forefather
  else if (b === 0) word = [, 'દીકરો', 'પૌત્ર', 'પ્રપૌત્ર'][a] || `${a} પેઢી નીચેનો વંશજ`;                       // B's own descendant
  else if (g === 0) { word = elderLine ? 'મોટા ભાઈ' : 'નાનો ભાઈ'; elderTerm = elderLine; }                    // same generation
  else if (g > 0) { word = g === 1 ? (elderLine ? 'મોટા બાપા' : 'કાકા') : [, , 'દાદા', 'પરદાદા'][g] || `${g} પેઢી ઉપરના દાદા`; elderTerm = true; }
  else word = [, 'ભત્રીજો', 'પૌત્ર', 'પ્રપૌત્ર'][-g] || `${-g} પેઢી નીચેનો વંશજ`;
  return { lca, a, b, g, word, of: elderTerm ? 'ના' : 'નો' };
}
// the relationship text (Find panel and the tap card share it)
function relationHTML(A, B) {
  const r = relation(A, B), back = relation(B, A), nm = n => `<b>${esc(n.name)}</b>`;
  const say = (x, y, rel) => `<div class="rel">${nm(x)}, ${esc(y.name)}${rel.of} <b class="term">${rel.word}</b> થાય</div>`;
  const higher = r.g > 0 ? A : B, gen = r.g === 0 ? 'બંને એક જ પેઢીમાં' : `${esc(higher.name)} ${Math.abs(r.g)} પેઢી ઉપર`;
  const common = r.lca === A || r.lca === B ? '' : ` · બંનેના વડવા: ${nm(r.lca)} (${r.a} અને ${r.b} પેઢી નીચે)`;
  return { r, html: say(A, B, r) + say(B, A, back) + `<small>પેઢી: ${gen}${common}</small>` };
}
// ponytail: no "passed away" field yet, so an age over 100 is treated as an elder who has passed and is not shown (still used for મોટા/નાના)
const shownAge = n => { const a = ageOf(n); return a !== null && a <= 100 ? a : null; };
// photo + name + age, for the tap card
const personCard = (n, extra = '') => `<div class="who">${n.ph ? `<img src="${photoURL(n.ph)}" alt="">` : ''}<div><b>${esc(n.name)}</b>${extra}${shownAge(n) !== null ? ` <span class="age">${guNum(shownAge(n))} વર્ષ</span>` : ''}</div></div>`;
// Tap two people on the tree (read-only links): the first lights up his line, the second shows how they're related.
function tapPerson(n) {
  const card = document.getElementById('relCard'), body = card.firstElementChild;
  if (hl && !hl.b && hl.a === n) return clearRel(); // tapping him again = deselect
  if (!hl || hl.b) {
    hl = { a: n };
    body.innerHTML = `${personCard(n, n.par ? ` <small>· ${childOf(n)}</small>` : '')}<small>👆 હવે બીજા કોઈ નામ પર ટૅપ કરો, બંનેનો સંબંધ દેખાશે</small>
      <div><button class="me" onclick="setMe(hl.a)">👤 આ હું છું: બધા મારા શું થાય તે બતાવો</button></div>`;
  } else {
    const { r, html } = relationHTML(hl.a, n);
    hl = { a: hl.a, b: n, lca: r.lca };
    body.innerHTML = (hl.a.ph || n.ph || shownAge(hl.a) !== null || shownAge(n) !== null ? `<div class="pair">${personCard(hl.a)}${personCard(n)}</div>` : '') + html;
  }
  card.hidden = false; drawHighlight();
}
function clearRel() { hl = null; drawHighlight(); document.getElementById('relCard').hidden = true; }
// smooth pan/zoom so the given drawing points fill the free part of the screen
function flyTo(pts, keepZoom = false) {
  cancelAnimationFrame(flyFrame);
  const xs = pts.map(p => p[0] + geo.ox), ys = pts.map(p => p[1] + geo.oy), r = scroller.getBoundingClientRect();
  // keep clear of the open panel: phone = it covers the top, desktop = it floats on one side
  const m = menu.style.display !== 'none' && menu.getBoundingClientRect(), phone = innerWidth <= 700;
  const top = m && phone ? Math.max(0, m.bottom - r.top) : 0, left = m && !phone && m.left < r.width / 2 ? Math.max(0, m.right - r.left) : 0;
  const right = m && !phone && !left ? Math.max(0, r.right - m.left) : 0;
  const cw = Math.max(160, r.width - left - right), ch = Math.max(120, r.height - top);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const z2 = keepZoom ? z : Math.max(0.05, Math.min(1.1, cw / (x1 - x0 + 280), ch / (y1 - y0 + 280)));
  const t2 = [left + cw / 2 - (x0 + x1) / 2 * z2, top + ch / 2 - (y0 + y1) / 2 * z2], from = [tx, ty, z], t0 = performance.now();
  const stepF = now => {
    const k = Math.min(1, (now - t0) / 450), e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
    tx = from[0] + (t2[0] - from[0]) * e; ty = from[1] + (t2[1] - from[1]) * e; z = from[2] + (z2 - from[2]) * e;
    applyZoom();
    flyFrame = k < 1 ? requestAnimationFrame(stepF) : 0;
  };
  flyFrame = requestAnimationFrame(stepF);
}
// Type-to-search person picker (Find, Move under): matching names with their father as tappable rows.
// onPick(person) on a pick, onPick(null) while typing / cleared. Enter picks the first match.
const loose = s => s.toLowerCase().replace(/ૂ/g, 'ુ').replace(/ી/g, 'િ'); // મુળા finds મૂળા: short/long vowels don't matter
function attachPicker(inp, list, clearBtn, pool, onPick) {
  const sync = () => { clearBtn.hidden = !inp.value; };
  inp.oninput = () => {
    onPick(null); sync();
    const q = loose(inp.value.trim());
    const hits = q ? pool().filter(n => loose(n.name).includes(q)).slice(0, 8) : [];
    list.innerHTML = hits.map(n => `<button type="button" data-p="${n.i}">${esc(n.name || '(નામ નથી)')}${n.par ? `<small> · ${childOf(n)}</small>` : ''}</button>`).join('')
      || (q ? '<small>આ નામનું કોઈ નથી</small>' : '');
    list.querySelectorAll('button').forEach(b => b.onclick = () => { const n = nodes[+b.dataset.p]; inp.value = n.name; list.innerHTML = ''; sync(); onPick(n); });
  };
  inp.onkeydown = e => {
    const first = list.querySelector('button');
    if (e.key === 'Enter' && !e.isComposing && first) { e.preventDefault(); e.stopPropagation(); first.click(); }
  };
  clearBtn.onclick = () => { inp.value = ''; list.innerHTML = ''; sync(); onPick(null); inp.focus(); };
  sync();
}
let findTap = null;
function openFindMe(x, y) {
  stopGrow(); document.getElementById('relCard').hidden = true;
  menu.innerHTML = `
    <b>👤 ${meNode() ? 'બીજું નામ પસંદ કરો' : 'મારા સંબંધ'}</b>
    <small>તમારું નામ પસંદ કરો, ને જુઓ કે વૃક્ષમાં દરેક તમારા શું થાય: પિતા, કાકા, ભાઈ…</small>
    <label class="f">તમારું નામ<span class="pick"><input id="meQ" placeholder="તમારું નામ લખો" autocomplete="off"><button id="meX" type="button" title="ભૂંસો">✕</button></span></label>
    <div id="meS" class="sugg"></div>
    <small>કે પછી વૃક્ષ પર તમારા નામ પર ટૅપ કરો.</small>
    <div class="r end"><span style="flex:1"></span><button id="mClose">બંધ કરો</button></div>`;
  const $ = id => document.getElementById(id);
  attachPicker($('meQ'), $('meS'), $('meX'), () => nodes, n => { if (n) setMe(n); });
  findTap = n => setMe(n);
  $('mClose').onclick = closeMenu;
  menu.onkeydown = e => { if (e.key === 'Escape') closeMenu(); };
  showMenu(x, y, 'find');
  if (innerWidth > 700) $('meQ').focus();
}
function openFind(x, y) {
  stopGrow();
  stopGrow(); document.getElementById('relCard').hidden = true;
  const sel = { A: hl?.a || null, B: hl?.b || null };
  const field = (k, label, ph) => `
    <label class="f">${label}<span class="pick"><input id="f${k}" placeholder="${ph}" autocomplete="off" value="${sel[k] ? esc(sel[k].name) : ''}"><button id="x${k}" type="button" title="ભૂંસો">✕</button></span></label>
    <div id="s${k}" class="sugg"></div>`;
  menu.innerHTML = `
    <b>🔍 નામ શોધો</b>
    ${field('A', 'કોને શોધવા છે?', 'નામ લખો')}
    ${field('B', 'બીજું નામ <span style="font-weight:400">(બંનેનો સંબંધ જોવો હોય તો)</span>', 'બીજું નામ')}
    <small>કે પછી વૃક્ષ પર બે નામ પર ટૅપ કરો.</small>
    <div id="fOut"></div>
    <div class="r end"><button id="fSwap" title="બંને નામ અદલાબદલી">⇅ અદલાબદલી</button><span style="flex:1"></span><button id="mClose" class="primary">થઈ ગયું</button></div>`;
  const $ = id => document.getElementById(id), out = $('fOut');
  const show = (fly = true) => {
    const A = sel.A || sel.B, B = sel.A ? sel.B : null; // only one filled in (either box) = show that person
    $('fSwap').hidden = !(A && B);
    if (!A) { hl = null; drawHighlight(); out.innerHTML = ''; return; }
    if (!B || B === A) {
      hl = { a: A }; drawHighlight(); if (fly) flyTo([spot(A)]);
      out.innerHTML = `<small>${B === A ? 'આ એ જ વ્યક્તિ છે, બીજું નામ પસંદ કરો. ' : ''}<b>${esc(A.name)}</b>થી <b>${esc(root.name)}</b> સુધીની પેઢીઓ વૃક્ષ પર દેખાય છે.</small>
        <div><button class="me" id="fMe">👤 આ હું છું: બધા મારા શું થાય તે બતાવો</button></div>`;
      $('fMe').onclick = () => setMe(A);
      return;
    }
    const { r, html } = relationHTML(A, B);
    hl = { a: A, b: B, lca: r.lca }; drawHighlight(); if (fly) flyTo([spot(A), spot(B), spot(r.lca)]);
    out.innerHTML = html;
  };
  for (const k of ['A', 'B']) attachPicker($('f' + k), $('s' + k), $('x' + k), () => nodes, n => { sel[k] = n; show(); });
  $('fSwap').onclick = () => { [sel.A, sel.B] = [sel.B, sel.A]; $('fA').value = sel.A?.name || ''; $('fB').value = sel.B?.name || ''; $('xA').hidden = !$('fA').value; $('xB').hidden = !$('fB').value; show(); };
  findTap = n => { // tapping people on the tree fills the boxes: first person, then second, then starts over
    const k = !sel.A || sel.B ? 'A' : 'B';
    if (k === 'A') { sel.B = null; $('fB').value = ''; $('xB').hidden = true; $('sB').innerHTML = ''; }
    sel[k] = n; $('f' + k).value = n.name; $('x' + k).hidden = false; $('s' + k).innerHTML = '';
    show(false);
  };
  $('mClose').onclick = closeMenu;
  menu.onkeydown = e => { if (e.key === 'Escape') closeMenu(); };
  showMenu(x, y, 'find');
  show();
  if (!sel.A && innerWidth > 700) $('fA').focus(); // phones: don't pop the keyboard, tapping the tree is easier
}

