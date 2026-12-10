/* CORDO :: modules/txn.js
   All Transactions: every purchase, sale, cutting job, expense, receipt, payment, cheque and journal in one list, with
   search, filters, view, edit and delete.
   - Only the Owner and Managers can edit or delete. Every delete asks for a reason and is written to the audit trail.
   - Deleting is complete: a purchase goes together with its stone, its payments, its purchase costs and its cheques
     (or, if you choose, the payments stay with the supplier as an advance).
   - Nothing is lost for good: every delete is kept in the Recycle Bin and can be restored with one tap. */
const Txn = (function () {
  const st = { k: '', q: '', sel: new Set(), tab: 'list' };
  const r2 = n => Math.round((+n || 0) * 100) / 100;
  const admin = () => { const r = typeof myRole == 'function' ? myRole() : 'owner'; return r === 'owner' || r === 'manager'; };
  const need = () => { if (admin()) return true; alert('Only the Owner or a Manager can change or delete transactions. Ask them, or send a request from the invoice.'); return false; };

  /* ---------- recycle bin: what a change removed or altered, so it can be put back ---------- */
  const KEYS = () => Object.keys(D).filter(k => Array.isArray(D[k]) && !['log', 'audit', 'bin', 'take'].includes(k) && D[k].every(x => x && typeof x === 'object' && x.id != null));
  const snap = () => { const o = {}; KEYS().forEach(k => o[k] = JSON.stringify(D[k])); o.__open = JSON.stringify(D.open || {}); return o; };
  function diff(b) {
    const out = {}; let n = 0;
    KEYS().forEach(k => {
      if (!(k in b)) return; if (b[k] === JSON.stringify(D[k])) return;
      const was = JSON.parse(b[k]), now = new Map(D[k].map(x => [x.id, x])), old = new Map(was.map(x => [x.id, x]));
      const rem = was.filter(x => !now.has(x.id)), add = D[k].filter(x => !old.has(x.id)).map(x => x.id), chg = was.filter(x => now.has(x.id) && JSON.stringify(x) !== JSON.stringify(now.get(x.id)));
      if (rem.length || add.length || chg.length) { out[k] = { rem, add, chg }; n += rem.length + add.length + chg.length; }
    });
    if (b.__open !== JSON.stringify(D.open || {})) { out.__open = JSON.parse(b.__open); n++; }
    return n ? out : null;
  }
  function run(label, reason, fn) {
    const b = snap(); let res;
    try { res = fn(); } catch (x) { console.error(x); alert('That could not be completed: ' + (x.message || x)); return; }
    const d = diff(b); if (!d) return res;
    D.bin = D.bin || []; D.bin.unshift({ id: uid(), at: new Date().toISOString(), who: (window.Me && (Me.name || Me.email)) || 'Owner', label, reason: reason || '', d });
    if (D.bin.length > 60) D.bin.length = 60;
    log('🗑 ' + label + (reason ? ' — reason: ' + reason : '')); save();
    return res;
  }
  function restore(id) {
    if (!need()) return; const b = (D.bin || []).find(x => x.id === id); if (!b) return;
    if (!confirm('Put back: ' + b.label + '?\n\nEverything this removed comes back and anything it changed returns to how it was.')) return;
    const clash = [];
    Object.keys(b.d).forEach(k => {
      if (k === '__open') { D.open = b.d.__open; return; }
      const v = b.d[k]; D[k] = D[k] || [];
      D[k] = D[k].filter(x => !(v.add || []).includes(x.id));
      (v.chg || []).forEach(o => { const i = D[k].findIndex(x => x.id === o.id); if (i >= 0) D[k][i] = o; else D[k].push(o); });
      (v.rem || []).forEach(o => { if (D[k].some(x => x.id === o.id)) clash.push(k + ' ' + (o.no || o.code || o.id)); else D[k].push(o); });
    });
    D.bin = D.bin.filter(x => x.id !== id); log('↩ Restored: ' + b.label); save(); go();
    toast(clash.length ? 'Restored. Already present, left as is: ' + clash.join(', ') : 'Restored: ' + b.label);
  }
  const askReason = what => { const r = prompt('Why are you deleting ' + what + '?\n(The reason is kept in the audit trail.)', 'Entered by mistake'); return r == null ? null : (r.trim() || 'No reason given'); };

  /* ---------- purchases ---------- */
  function purInfo(pid) {
    const p = (D.purchases || []).find(x => x.id === pid); if (!p) return null;
    const z = S(p.stone) || null, zid = z && z.id, why = [];
    if (locked(p.date)) why.push('it is in a locked period (up to ' + D.lock + ')');
    const lot = p.lotId ? (D.lots || []).find(l => l.id === p.lotId) : null;
    if (lot && (lot.fund || []).length) why.push('investors are funding lot ' + (lot.no || '') + ' – remove their funding on the lot first');
    if (z) {
      if (z.status !== 'In stock') why.push('stone ' + z.code + ' is ' + (z.status || 'not in stock').toLowerCase() + ' – cancel the sale, memo or cutting first');
      if ((D.stones || []).some(s => s.from === zid || s.lot === zid)) why.push('stone ' + z.code + ' was cut or split into other stones');
      if ((D.sales || []).some(s => s.items.some(i => i.stone === zid))) why.push('stone ' + z.code + ' is on an invoice');
      if ((D.jobs || []).some(j => j.rough === zid || j.result === zid)) why.push('stone ' + z.code + ' has a cutting job');
      if ((D.memo || []).some(m => !m.closed && (m.items || []).includes(zid))) why.push('stone ' + z.code + ' is out on memo');
    }
    const pex = (D.pexp || []).filter(x => x.purchase === pid || (zid && x.stone === zid)), pexIds = new Set(pex.map(x => x.id));
    const cash = (D.cash || []).filter(c => c.ref === pid || (zid && c.ref === zid) || c.settles === pid), pexCash = (D.cash || []).filter(c => pexIds.has(c.ref));
    const chq = (D.chq || []).filter(c => (c.links || []).some(l => l.id === pid));
    const paid = r2(cash.filter(c => c.type === 'Out').reduce((a, c) => a + c.amt, 0) - cash.filter(c => c.type === 'In').reduce((a, c) => a + c.amt, 0));
    return { p, z, why, pex, cash, pexCash, chq, paid, lot };
  }
  function purRemove(I, keepPay) {
    const { p, z, pex, cash, pexCash, chq } = I, pid = p.id, zid = z && z.id;
    const pexIds = new Set(pex.map(x => x.id)), cashIds = new Set(cash.map(c => c.id)), pexCashIds = new Set(pexCash.map(c => c.id));
    if (keepPay) {
      /* the money paid stays with the supplier as an advance (on account) */
      D.cash.forEach(c => { if (cashIds.has(c.id)) { c.ref = p.party; delete c.settles; c.desc = (c.desc || '') + ' (purchase ' + (p.no || '') + ' deleted – kept on account)'; } });
      D.chq.forEach(c => { if ((c.links || []).some(l => l.id === pid)) c.links = c.links.filter(l => l.id !== pid); });
    } else {
      const chqIds = new Set(chq.filter(c => (c.links || []).every(l => l.id === pid)).map(c => c.id));
      D.cash = D.cash.filter(c => !cashIds.has(c.id) && !chqIds.has(c.ref));
      D.chq = D.chq.filter(c => !chqIds.has(c.id)); D.chq.forEach(c => { if ((c.links || []).some(l => l.id === pid)) c.links = c.links.filter(l => l.id !== pid); });
    }
    D.cash = D.cash.filter(c => !pexCashIds.has(c.id));
    D.pexp = (D.pexp || []).filter(x => !pexIds.has(x.id));
    D.purchases = D.purchases.filter(x => x.id !== pid);
    /* the purchase was a line of a lot: take the line out, and the lot itself when nothing is left */
    if (p.lotId) { const lot = (D.lots || []).find(l => l.id === p.lotId); if (lot) { const ln = (lot.lines || []).find(x => x.purchase === pid); lot.lines = (lot.lines || []).filter(x => x.purchase !== pid); if (ln) lot.cost = Math.round(((+lot.cost || 0) - (+ln.amt || 0)) * 100) / 100; if (!lot.lines.length) D.lots = D.lots.filter(l => l.id !== lot.id); } }
    if (zid) {
      D.stones = D.stones.filter(s => s.id !== zid);
      (D.quotes || []).forEach(q => { if ((q.items || []).some(i => i.stone === zid)) q.items = q.items.filter(i => i.stone !== zid); });
      if (D.moves) D.moves = D.moves.filter(m => m.stone !== zid);
    }
  }
  function purDel(pid) {
    if (!need()) return; const I = purInfo(pid); if (!I) return;
    if (I.why.length) return alert('Purchase ' + (I.p.no || '') + ' cannot be deleted because ' + I.why.join('; ') + '.');
    const d = $('#dlg'), z = I.z;
    d.innerHTML = `<h3>Delete purchase ${e(I.p.no || '')}</h3><p class="m">${e(P(I.p.party))} · ${I.p.date} · ${z ? e(z.code + ' ' + (z.type || '') + ' ' + ct(z.carats) + ' ct') : ''} · cost ${rs(I.p.cost)}</p>
      <div class="card" style="margin:10px 0"><b>This removes completely:</b><ul style="margin:6px 0 0 18px;line-height:1.8"><li>the purchase and the stone ${z ? e(z.code) : ''} from stock</li>${I.lot ? `<li>${I.lot.lines.length > 1 ? 'its line in' : 'the whole'} lot ${e(I.lot.no || '')}</li>` : ''}${I.pex.length ? `<li>${I.pex.length} purchase cost(s) on the stone</li>` : ''}${I.cash.length ? `<li>${I.cash.length} payment line(s), ${rs(I.paid)} paid</li>` : ''}${I.chq.length ? `<li>${I.chq.length} cheque(s) written for it</li>` : ''}</ul></div>
      ${I.paid > 0.004 || I.chq.length ? `<label class="tx-opt"><input type="radio" name="txk" value="0" checked> Delete the payments too (the purchase never happened)</label><label class="tx-opt"><input type="radio" name="txk" value="1"> Keep the payments as an advance to ${e(P(I.p.party))}</label>` : ''}
      <label>Reason<input id="txr" value="Entered by mistake"></label><p class="m">You can put it back from the Recycle Bin.</p>
      <div class="dlgbar"><button onclick="dlg.close()">Keep it</button><button class="b1 danger" id="txgo">Delete purchase</button></div>`;
    d.showModal();
    d.querySelector('#txgo').onclick = () => {
      const keep = (d.querySelector('input[name=txk]:checked') || {}).value === '1', why = (d.querySelector('#txr').value || '').trim() || 'No reason given';
      run('Deleted purchase ' + (I.p.no || '') + ' (' + P(I.p.party) + ', ' + rs(I.p.cost) + ')', why, () => purRemove(I, keep));
      d.close(); toast('Purchase deleted. It is in the Recycle Bin if you need it back.'); go();
    };
  }
  function purDelMany(ids) {
    if (!need()) return; const I = ids.map(purInfo).filter(Boolean), ok = I.filter(x => !x.why.length), bad = I.filter(x => x.why.length);
    if (!ok.length) return alert('None of the selected purchases can be deleted:\n\n' + bad.map(x => (x.p.no || '') + ': ' + x.why[0]).join('\n'));
    const tot = r2(ok.reduce((a, x) => a + (+x.p.cost || 0), 0)), paid = r2(ok.reduce((a, x) => a + x.paid, 0));
    const keep = paid > 0 ? confirm(ok.length + ' purchases, cost ' + rs(tot) + ', paid ' + rs(paid) + '.\n\nOK = keep the payments as advances to the suppliers\nCancel = delete the payments too') : false;
    const typed = prompt('Delete ' + ok.length + ' purchase(s) and their stones' + (keep ? '' : ' and payments') + '?' + (bad.length ? '\n' + bad.length + ' cannot be deleted and are skipped.' : '') + '\n\nType DELETE to confirm.');
    if ((typed || '').trim().toUpperCase() !== 'DELETE') return toast('Nothing was deleted.');
    const why = askReason('these purchases'); if (why == null) return;
    run('Deleted ' + ok.length + ' purchases (' + rs(tot) + ')', why, () => ok.forEach(x => purRemove(purInfo(x.p.id), keep)));
    st.sel.clear(); toast(ok.length + ' purchases deleted' + (bad.length ? ', ' + bad.length + ' skipped' : '') + '. They are in the Recycle Bin.'); go();
  }
  function purEdit(pid) {
    if (!need()) return; const p = (D.purchases || []).find(x => x.id === pid); if (!p) return; if (locked(p.date)) return lockMsg();
    const z = S(p.stone) || {}, own = z.status === 'In stock';
    form('Edit purchase ' + (p.no || ''), [{ k: 'date', l: 'Date', t: 'date' }, { k: 'party', l: 'Supplier', o: pOpts('Supplier') }, { k: 'cost', l: 'Cost (Rs)', t: 'number' }, { k: 'note', l: 'Note' }], { date: p.date, party: p.party, cost: p.cost, note: p.note || '' }, r => {
      if (r.cost !== p.cost && !own) return alert('The stone is no longer in stock, so its cost cannot change without changing past profit.'), false;
      if (r.cost < (p.paid || 0) - 0.004) return alert('The cost cannot be less than what has already been paid (' + rs(p.paid) + '). Delete or reduce the payment first.'), false;
      if (locked(r.date)) return lockMsg(), false;
      run('Edited purchase ' + (p.no || ''), 'Edit', () => {
        const ch = ['date', 'party', 'cost', 'note'].filter(k => String(p[k] ?? '') !== String(r[k] ?? '')).map(k => k + ': ' + (k === 'party' ? P(p[k]) : p[k] ?? '') + ' → ' + (k === 'party' ? P(r[k]) : r[k]));
        if (z.id) { if (r.cost !== p.cost) z.cost = r2((+z.cost || 0) + (r.cost - p.cost)); z.supplier = r.party; if (z.date === p.date) z.date = r.date; }
        Object.assign(p, r); if (ch.length) log('Purchase ' + (p.no || '') + ' edited (' + ch.join('; ') + ')');
      });
    });
  }

  /* ---------- the list ---------- */
  const KINDS = { pur: ['Purchases', '#6366f1'], sale: ['Sales', '#10b981'], job: ['Cutting', '#f59e0b'], exp: ['Expenses', '#ef4444'], cash: ['Receipts & payments', '#06b6d4'], chq: ['Cheques', '#a855f7'], jv: ['Journals', '#64748b'] };
  function rows() {
    const T = [], docIds = new Set([...(D.sales || []), ...(D.purchases || []), ...(D.jobs || []), ...(D.exp || []), ...(D.pexp || []), ...(D.stones || []), ...(D.chq || []), ...(D.void || [])].map(x => x.id));
    (D.purchases || []).forEach(p => { const z = S(p.stone) || {}; T.push({ k: 'pur', id: p.id, date: p.date, no: p.no || '', party: P(p.party), d: [z.code, z.type, z.carats ? ct(z.carats) + ' ct' : ''].filter(Boolean).join(' '), amt: +p.cost || 0, due: r2((p.cost || 0) - (p.paid || 0)) }); });
    (D.sales || []).forEach(s => { const t = saleTotal(s); T.push({ k: 'sale', id: s.id, date: s.date, no: s.no || '', party: P(s.party), d: s.items.length + ' stone(s)', amt: t, due: r2(t - (s.paid || 0)) }); });
    (D.jobs || []).forEach(j => T.push({ k: 'job', id: j.id, date: j.date, no: j.no || '', party: P(j.party), d: (S(j.rough) || {}).code || '', amt: +j.cost || 0, due: r2((j.cost || 0) - (j.paid || 0)) }));
    (D.exp || []).forEach(x => T.push({ k: 'exp', id: x.id, date: x.date, no: x.no || '', party: x.cat || '', d: x.desc || '', amt: +x.amt || 0, due: 0 }));
    const seen = new Set();
    (D.cash || []).forEach(c => { if (c.ref && docIds.has(c.ref)) return; const g = c.vgrp || c.id; if (seen.has(g)) return; seen.add(g); const L = c.vgrp ? D.cash.filter(x => x.vgrp === c.vgrp) : [c], amt = r2(L.reduce((a, x) => a + x.amt, 0)); T.push({ k: 'cash', id: c.id, date: c.date, no: c.vno || '', party: (D.parties || []).some(p => p.id === c.ref) ? P(c.ref) : c.acct, d: (c.type === 'In' ? 'Received: ' : 'Paid: ') + (c.desc || ''), amt, due: 0 }); });
    (D.chq || []).forEach(c => T.push({ k: 'chq', id: c.id, date: c.date || c.chqDate || '', no: c.no || '', party: P(c.party) || '', d: (c.type || '') + ' · ' + (c.status || ''), amt: +c.amt || 0, due: 0 }));
    (D.vch || []).forEach(v => T.push({ k: 'jv', id: v.id, date: v.date, no: v.no || '', party: '', d: v.narr || 'Journal', amt: r2((v.lines || []).reduce((a, x) => a + (+x.dr || 0), 0)), due: 0 }));
    return T.sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.no || '').localeCompare(a.no || ''));
  }
  function act(r) {
    const A = admin(), b = (t, f, cls) => `<button class="sm ${cls || ''}" onclick="event.stopPropagation();${f}">${t}</button>`;
    switch (r.k) {
      case 'pur': return b('Stone', `stoneHist('${(D.purchases.find(p => p.id === r.id) || {}).stone}')`) + (A ? b('Edit', `Txn.purEdit('${r.id}')`) + b('Delete', `Txn.purDel('${r.id}')`, 'danger') : '');
      case 'sale': return b('Open', `inv('${r.id}')`) + (A ? b('Cancel', `Txn.wrapCall('cancelSale','${r.id}','invoice ${e(r.no)}')`, 'danger') : '');
      case 'exp': return A ? b('Delete', `Txn.wrapCall('expDel','${r.id}','expense ${e(r.party)}')`, 'danger') : '';
      case 'cash': return b('Open', `Books.vch && Books.vch('${r.id}')`) + (A ? b('Delete', `Txn.wrapCall('Books.delCash','${r.id}','this receipt/payment')`, 'danger') : '');
      case 'chq': return b('Open', `location.hash='cheques'`) + (A ? b('Delete', `Txn.wrapCall('chqDel','${r.id}','cheque ${e(r.no)}')`, 'danger') : '');
      case 'jv': return A ? b('Delete', `Txn.wrapCall('Books.delJournal','${r.id}','journal ${e(r.no)}')`, 'danger') : '';
      default: return b('Open', `location.hash='jobs'`);
    }
  }
  function list() {
    let T = rows(); const all = T; const q = st.q.trim().toLowerCase(), rg = Books.range();
    if (st.k) T = T.filter(r => r.k === st.k);
    if (rg[0]) T = T.filter(r => !r.date || r.date >= rg[0]); if (rg[1]) T = T.filter(r => !r.date || r.date <= rg[1]);
    if (q) T = T.filter(r => (r.no + ' ' + r.party + ' ' + r.d + ' ' + r.amt + ' ' + r.date).toLowerCase().includes(q));
    const cnt = k => all.filter(r => r.k === k).length, sel = [...st.sel].filter(id => T.some(r => r.id === id && r.k === 'pur'));
    const shown = T.slice(0, 400);
    return `<div class="bar noprint">${Books.perBar()}<input id="txq" placeholder="Search number, party, stone, amount…" value="${e(st.q)}" oninput="Txn.st.q=this.value;qgo()"></div>
      <div class="tx-chips"><button class="${!st.k ? 'on' : ''}" onclick="Txn.k('')">All <b>${all.length}</b></button>${Object.keys(KINDS).map(k => `<button class="${st.k === k ? 'on' : ''}" style="--c:${KINDS[k][1]}" onclick="Txn.k('${k}')"><i></i>${KINDS[k][0]} <b>${cnt(k)}</b></button>`).join('')}</div>
      ${sel.length ? `<div class="tx-selbar"><b>${sel.length} purchase(s) selected</b><button class="danger b1" onclick="Txn.purDelMany([...Txn.st.sel])">Delete selected</button><button onclick="Txn.st.sel.clear();go()">Clear</button></div>` : ''}
      <div class="card tx-list">${shown.map(r => `<div class="tx-row" style="--c:${KINDS[r.k] ? KINDS[r.k][1] : '#888'}">${r.k === 'pur' && admin() ? `<input type="checkbox" ${st.sel.has(r.id) ? 'checked' : ''} onclick="event.stopPropagation();Txn.pick('${r.id}',this.checked)">` : '<span class="tx-sp"></span>'}<i class="tx-dot"></i><div class="tx-main"><b>${e(r.no || KINDS[r.k][0])}</b> <span class="m">${e(r.party || '')}</span><small>${e(r.d || '')}</small></div><div class="tx-amt"><b>${rs(r.amt)}</b>${r.due > 0.004 ? `<small class="bad">${rs(r.due)} due</small>` : ''}<small class="m">${r.date || 'Opening'}</small></div><div class="tx-act">${act(r)}</div></div>`).join('') || '<p class="m" style="padding:14px">Nothing matches.</p>'}</div>
      ${T.length > 400 ? `<p class="m">Showing the latest 400 of ${T.length}. Narrow the dates or search to see older ones.</p>` : ''}`;
  }
  function bin() {
    const B = D.bin || [];
    return `<p class="m">Deleted and edited transactions are kept here (the latest 60). Restore puts everything back exactly as it was.</p>
      <div class="card tx-list">${B.map(b => { const n = Object.values(b.d).reduce((a, v) => a + ((v.rem || []).length || 0), 0); return `<div class="tx-row" style="--c:#ef4444"><span class="tx-sp"></span><i class="tx-dot"></i><div class="tx-main"><b>${e(b.label)}</b><small>${e(b.who)} · ${new Date(b.at).toLocaleString('en-GB')}${b.reason ? ' · reason: ' + e(b.reason) : ''}</small></div><div class="tx-amt"><small class="m">${n} record(s)</small></div><div class="tx-act">${admin() ? `<button class="sm b1" onclick="Txn.restore('${b.id}')">Restore</button>` : ''}</div></div>`; }).join('') || '<p class="m" style="padding:14px">The Recycle Bin is empty.</p>'}</div>`;
  }
  pages.txns = function () {
    return `<h1>All Transactions</h1><p class="m">Every entry in one place. ${admin() ? 'Tap Edit or Delete on any line; deletes go to the Recycle Bin.' : 'Only the Owner or a Manager can edit or delete.'} Every change is recorded in the <a href="#audit">Audit Trail</a>.</p>
      <div class="seg tx-tabs"><button class="${st.tab === 'list' ? 'on' : ''}" onclick="Txn.tab('list')">Transactions</button><button class="${st.tab === 'bin' ? 'on' : ''}" onclick="Txn.tab('bin')">Recycle Bin <b>${(D.bin || []).length}</b></button></div>
      ${st.tab === 'bin' ? bin() : list()}`;
  };

  /* existing delete actions go through the same checks and into the Recycle Bin */
  function wrapCall(name, id, what) {
    if (!need()) return;
    const f = name.split('.').reduce((o, k) => o && o[k], window); if (typeof f !== 'function') return;
    const why = askReason(what || 'this entry'); if (why == null) return;
    run('Deleted ' + (what || name), why, () => f(id));
  }

  return {
    st, run, restore, purDel, purDelMany, purEdit, purInfo, wrapCall, rows,
    k(v) { st.k = v; go(); }, tab(v) { st.tab = v; go(); },
    pick(id, on) { on ? st.sel.add(id) : st.sel.delete(id); go(); }
  };
})();
window.Txn = Txn;
