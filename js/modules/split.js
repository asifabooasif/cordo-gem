/* CORDO :: modules/split.js
   Split a parcel or lot into as many pieces or smaller lots as you like, in one go.
   Each line is a new stone (or a smaller parcel that can be split again) with its own gem type, shape, pieces,
   carats, cost and selling price. Cost is shared by weight unless you type your own; the parcel keeps whatever is
   left. Stock value never changes – cost only moves from the parcel to the new stones – and every new stone stays
   linked to the parcel and to its investor lot, so profit is traced back correctly. A split can be undone from the
   Recycle Bin. */
function splitLot(id) {
  const s = S(id); if (!s || !s.id) return;
  if (locked(today())) return lockMsg();
  if (s.status !== 'In stock') return alert(s.code + ' is ' + (s.status || '').toLowerCase() + '; only a parcel in stock can be split.');
  if (!(s.carats > 0)) return alert(s.code + ' has no weight left to split.');
  const d = $('#dlg'); d.className = ''; d.style.width = 'min(1060px,96vw)';
  const r2 = n => Math.round((+n || 0) * 100) / 100, r4 = n => Math.round((+n || 0) * 1e4) / 1e4;
  const opt = (a, v) => a.filter(Boolean).map(x => `<option ${x === v ? 'selected' : ''}>${e(x)}</option>`).join('');
  const perCt = s.carats ? s.cost / s.carats : 0, ppc = s.carats && s.price ? s.price / s.carats : 0;
  d.innerHTML = `<h3>Split ${e(s.code)}</h3>
    <p class="m">${e(s.type || '')} ${e(s.shape || '')} · <b>${ct(s.carats)} ct</b>${s.pcs ? ' · <b>' + s.pcs + ' pcs</b>' : ''} · cost <b>${rs(s.cost)}</b> (${rs(Math.round(perCt))} per ct)${s.lotId ? ' · investor lot ' + e((D.lots || []).find(l => l.id === s.lotId) ? D.lots.find(l => l.id === s.lotId).no : '') : ''}</p>
    <div style="overflow:auto"><table class="sp-tab"><tr><th>Gem type</th><th>Shape</th><th class="r">Pieces</th><th class="r">Carats</th><th class="r">Cost (Rs)</th><th class="r">Selling price (Rs)</th><th></th></tr><tbody id="spb"></tbody></table></div>
    <div class="bar"><button class="sm" id="spadd">+ Add a line</button><button class="sm" id="speven">Split the rest evenly…</button><label class="m sp-chk"><input type="checkbox" id="spw" checked> Share cost by weight</label></div>
    <div class="card" id="spsum" style="margin-top:8px"></div>
    <div class="dlgbar"><button onclick="dlg.close()">Cancel</button><button class="b1" id="spok">Split</button></div>`;
  const q = x => d.querySelector(x), qa = x => [...d.querySelectorAll(x)], num = el => +(el && el.value) || 0;
  const line = (o) => { o = o || {}; q('#spb').insertAdjacentHTML('beforeend', `<tr class="spl"><td><select class="sp-t nopick">${opt(TYPES, o.type || s.type)}</select></td><td><select class="sp-s nopick">${opt(['Parcel', ...SHAPES.filter(x => x !== 'Parcel')], o.shape || 'Parcel')}</select></td><td><input class="sp-p r" type="number" min="0" step="1" value="${o.pcs || ''}"></td><td><input class="sp-c r" type="number" min="0" step="any" value="${o.ct || ''}"></td><td><input class="sp-k r" type="number" min="0" step="any" value="${o.cost || ''}"></td><td><input class="sp-v r" type="number" min="0" step="any" value="${o.price || ''}"></td><td><button class="sm sp-x" title="Remove">✕</button></td></tr>`); };
  const read = () => qa('tr.spl').map(tr => ({ tr, type: tr.querySelector('.sp-t').value, shape: tr.querySelector('.sp-s').value, pcs: Math.round(num(tr.querySelector('.sp-p'))), ct: num(tr.querySelector('.sp-c')), cost: num(tr.querySelector('.sp-k')), price: num(tr.querySelector('.sp-v')) }));
  function autoCost() { if (!q('#spw').checked) return; const L = read(), tot = L.reduce((a, x) => a + x.ct, 0), all = tot >= s.carats - 1e-9; let used = 0; L.forEach((x, i) => { const last = all && i === L.length - 1; const c = last ? r2(s.cost - used) : r2(x.ct * perCt); used += c; x.tr.querySelector('.sp-k').value = x.ct ? c : ''; if (!x.tr.querySelector('.sp-v').dataset.typed) x.tr.querySelector('.sp-v').value = x.ct && ppc ? Math.round(x.ct * ppc) : ''; }); }
  function sum() {
    const L = read().filter(x => x.ct > 0), tc = r4(L.reduce((a, x) => a + x.ct, 0)), tp = L.reduce((a, x) => a + x.pcs, 0), tk = r2(L.reduce((a, x) => a + x.cost, 0));
    const lc = r4(s.carats - tc), lp = (s.pcs || 0) - tp, lk = r2(s.cost - tk), bad = [];
    if (lc < -1e-6) bad.push('more carats than the parcel has'); if (s.pcs && lp < 0) bad.push('more pieces than the parcel has'); if (lk < -0.004) bad.push('more cost than the parcel has');
    if (lc <= 1e-6 && Math.abs(lk) > 0.004 && tc > 0) bad.push('all the weight is taken, so the whole cost must be shared out (' + rs(lk) + ' left)');
    if (lc > 1e-6 && lk <= 0.004 && tc > 0) bad.push('the parcel would keep ' + ct(lc) + ' ct with no cost');
    q('#spsum').innerHTML = `<div class="kp"><div class="k"><small>Taken out</small><b>${ct(tc)} ct${tp ? ' · ' + tp + ' pcs' : ''}</b></div><div class="k"><small>Cost moved</small><b>${rs(tk)}</b></div><div class="k"><small>Left in ${e(s.code)}</small><b class="${lc < -1e-6 ? 'bad' : ''}">${ct(Math.max(0, lc))} ct${s.pcs ? ' · ' + Math.max(0, lp) + ' pcs' : ''}</b></div><div class="k"><small>Cost left</small><b class="${lk < -0.004 ? 'bad' : ''}">${rs(lk)}</b></div></div>${bad.length ? `<p class="bad">⚠ ${bad.join('; ')}.</p>` : tc ? `<p class="m">Stock value stays ${rs(s.cost)}: it only moves from ${e(s.code)} to the new stones.</p>` : ''}`;
    q('#spok').disabled = !tc || bad.length > 0; return { L, tc, tp, tk, lc, lp, lk, bad };
  }
  line(); line();
  d.onclick = ev => { const t = ev.target; if (t.id === 'spadd') { line(); sum(); } else if (t.classList.contains('sp-x')) { t.closest('tr').remove(); autoCost(); sum(); } else if (t.id === 'speven') { const n = +prompt('Split what is left into how many equal lines?', '4'); if (!(n >= 1 && n <= 200)) return; const cur = read().filter(x => x.ct > 0), lc = r4(s.carats - cur.reduce((a, x) => a + x.ct, 0)), lp = (s.pcs || 0) - cur.reduce((a, x) => a + x.pcs, 0); if (lc <= 0) return alert('Nothing is left to share.'); qa('tr.spl').forEach(tr => { if (!(num(tr.querySelector('.sp-c')) > 0)) tr.remove(); }); let ctUsed = 0, pUsed = 0; for (let i = 0; i < n; i++) { const last = i === n - 1, c = last ? r4(lc - ctUsed) : r4(Math.floor(lc / n * 100) / 100), p = lp > 0 ? (last ? lp - pUsed : Math.floor(lp / n)) : 0; ctUsed += c; pUsed += p; line({ ct: c, pcs: p || '' }); } autoCost(); sum(); } };
  d.addEventListener('input', ev => { if (ev.target.classList.contains('sp-v')) ev.target.dataset.typed = 1; if (ev.target.classList.contains('sp-k')) q('#spw').checked = false; if (ev.target.classList.contains('sp-c') || ev.target.id === 'spw') autoCost(); sum(); });
  d.addEventListener('change', ev => { if (ev.target.id === 'spw') { autoCost(); sum(); } });
  sum(); d.showModal();
  q('#spok').onclick = () => {
    const v = sum(); if (!v.tc || v.bad.length) return;
    if (v.L.some(x => !(x.cost > 0)) && !confirm('Some lines have no cost. Continue?')) return;
    const doIt = () => {
      const base = { ...s }; ['id', 'code', 'photo', 'photos', 'certImg', 'certFile', 'certFileName', 'partner', 'lotOrig', 'pcsOrig', 'cert', 'lab', 'rdate', 'loc'].forEach(k => delete base[k]);
      const made = v.L.map(x => { const n = { ...base, id: uid(), code: nextCode(), type: x.type, shape: x.shape, carats: r4(x.ct), cost: r2(x.cost), price: r2(x.price), status: 'In stock', lot: s.id, date: today() }; if (x.pcs) n.pcs = x.pcs; else delete n.pcs; D.stones.push(n); return n; });
      s.lotOrig = s.lotOrig || s.carats; if (s.pcs) s.pcsOrig = s.pcsOrig || s.pcs;
      s.carats = Math.max(0, v.lc); s.cost = r2(Math.max(0, v.lk)); if (s.pcs) s.pcs = Math.max(0, v.lp); s.price = ppc ? Math.round(ppc * s.carats) : s.price;
      if (s.carats <= 1e-6) { s.carats = 0; s.cost = 0; s.status = 'Closed'; }
      log('Split ' + ct(v.tc) + ' ct' + (v.tp ? ' / ' + v.tp + ' pcs' : '') + ' from ' + s.code + ' into ' + made.map(n => n.code).join(', ') + ' (cost ' + rs(v.tk) + ')');
      return made;
    };
    const made = typeof Txn == 'object' ? Txn.run('Split ' + s.code + ' into ' + v.L.length + ' line(s)', 'Split', doIt) : (doIt(), save());
    d.close(); toast('Split done: ' + (made || []).map(n => n.code).join(', ')); go();
  };
}
