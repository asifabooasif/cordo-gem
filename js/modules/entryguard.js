/* Gem ERP :: modules/entryguard.js
   Entry guard ("the brain"): checks every entry before it is saved and stops the ones that are clearly wrong.
   - every form: no negative amounts (unless the field says so), real dates, years that make sense, percentages 0–100,
     dates in the future or before the books start date need a second look, carat weights that look like typing slips
   - new invoice: prices, discount, amount paid, selling below cost, a stone sold elsewhere meanwhile
   - receiving money on an invoice: more than is due is refused instead of being cut down silently
   - payments: a future payment date needs confirming
   - number boxes: no negative typing where it makes no sense, and the mouse wheel no longer changes amounts by accident */
const Brain = (function () {
  const NEG_OK = /negative|minus|overdrawn|adjust|difference|−|\+\/-|±|gain\/loss|variance/i;
  const FUT_OK = /cheque|chq|remind|task|due|schedul|quot|memo|recurr|promis|follow|plan|target|insur|cert|expir|valid|deliver|return by|appoint|next|until|end date|to\b/i;
  const OLD_OK = /cheque|opening|backup|restore|import|period|from|report|lock|since|birth|issued on|cert/i;
  const lbl = x => String(x.l || x.k || '').replace(/<[^>]+>/g, '');
  const ymd = /^\d{4}-\d{2}-\d{2}$/;

  function date(d, what, o) {
    o = o || {}; if (!d) return true;
    if (!ymd.test(d) || isNaN(new Date(d + 'T00:00:00'))) { alert('“' + d + '” is not a valid date.'); return false; }
    const y = +d.slice(0, 4); if (y < 2000 || y > 2099) { alert('Please check the year in ' + (what || 'the date') + ': ' + d + '.'); return false; }
    if (!o.future && d > today() && !confirm('The ' + (what || 'entry') + ' date ' + d + ' is in the future. Save it with that date?')) return false;
    if (!o.old && D.startDate && d < D.startDate && !confirm('The ' + (what || 'entry') + ' date ' + d + ' is before the books start date (' + D.startDate + '). Amounts from before that date belong in the opening balances. Save anyway?')) return false;
    return true;
  }
  /* rules for any form() dialog */
  function formOK(t, f, r) {
    for (const x of f) {
      const v = r[x.k], L = lbl(x), ctx = t + ' ' + L;
      if (x.t === 'number') {
        if (!isFinite(v)) { alert('“' + L + '” must be a number.'); return false; }
        if (v < 0 && !NEG_OK.test(L)) { alert('“' + L + '” cannot be negative.'); return false; }
        if (/%/.test(L) && (v < 0 || v > 100)) { alert('“' + L + '” must be between 0 and 100.'); return false; }
        if (/carat/i.test(L) && v > 300 && !confirm(v + ' carats is unusually heavy. Is that right?')) return false;
        if (/carat/i.test(L) && v === 0 && /add|buy|stone/i.test(t) && !confirm('The weight is 0 carats. Save anyway?')) return false;
      }
      if (x.t === 'date' && v) {
        const main = x.k === 'date';
        if (!date(v, L.toLowerCase(), { future: !main || FUT_OK.test(ctx), old: !main || OLD_OK.test(ctx) })) return false;
      }
      if (/^(phone|mobile|tel)$/i.test(x.k) && v && String(v).replace(/\D/g, '').length && (String(v).replace(/\D/g, '').length < 7 || String(v).replace(/\D/g, '').length > 15) && !confirm('The phone number “' + v + '” looks incomplete. Save anyway?')) return false;
    }
    /* a cost and a price on the same form: selling below cost needs a second look */
    if (isFinite(r.cost) && isFinite(r.price) && r.price > 0 && r.cost > 0 && r.price < r.cost && !confirm('The selling price (' + rs(r.price) + ') is below the cost (' + rs(r.cost) + '). Save anyway?')) return false;
    return true;
  }
  if (typeof form === 'function') {
    const _form = form;
    form = function (t, f, v, ok) { return _form(t, f, v || {}, r => { try { if (!formOK(String(t || ''), f || [], r)) return false; } catch (x) { console.warn('guard', x); } return ok(r); }); };
  }

  /* new invoice */
  function saleOK(d) {
    const box = [...d.querySelectorAll('[data-id]:checked')], dt = (d.querySelector('#sd') || {}).value;
    if (!box.length) return true;
    let gross = 0;
    for (const c of box) {
      const z = S(c.dataset.id), p = +((d.querySelector('#pr_' + c.dataset.id) || {}).value) || 0;
      if (z.status !== 'In stock') { alert((z.code || 'A stone') + ' is no longer in stock (' + (z.status || 'unknown') + '). Close and open the invoice again.'); return false; }
      if (p < 0) { alert('The price of ' + z.code + ' cannot be negative.'); return false; }
      if (p === 0 && !confirm(z.code + ' has no price. Give it away free?')) return false;
      gross += p;
    }
    const below = box.map(c => ({ z: S(c.dataset.id), p: +((d.querySelector('#pr_' + c.dataset.id) || {}).value) || 0 })).filter(x => x.p > 0 && (+x.z.cost || 0) > x.p);
    if (below.length && !confirm('Selling below cost: ' + below.map(x => x.z.code + ' (cost ' + rs(x.z.cost) + ', price ' + rs(x.p) + ')').join(', ') + '. Continue?')) return false;
    const disc = +((d.querySelector('#sx') || {}).value) || 0, paid = +((d.querySelector('#sg') || {}).value) || 0;
    if (disc < 0) { alert('The discount cannot be negative.'); return false; }
    if (disc >= gross && gross > 0) { alert('The discount (' + rs(disc) + ') is as large as the invoice (' + rs(gross) + ').'); return false; }
    if (paid < 0) { alert('“Paid now” cannot be negative.'); return false; }
    if (paid > gross - disc + .005) { alert('“Paid now” (' + rs(paid) + ') is more than the invoice total (' + rs(gross - disc) + ').'); return false; }
    if (!date(dt, 'invoice')) return false;
    return true;
  }
  if (typeof saleForm === 'function') {
    const _sf = saleForm;
    saleForm = function () {
      _sf(); const d = $('#dlg'), ok = d.querySelector('#ok'); if (!ok || !ok.onclick) return;
      const orig = ok.onclick; ok.onclick = function (ev) { if (!saleOK(d)) return; return orig.call(this, ev); };
    };
  }
  /* receiving money on an invoice: refuse more than is due instead of cutting it silently */
  if (typeof pay === 'function') {
    const _pay = pay;
    pay = function (c, id) {
      _pay(c, id); if (c !== 'sales') return;
      const d = $('#dlg'), ok = d.querySelector('#ok'), x = (D.sales || []).find(y => y.id == id); if (!ok || !ok.onclick || !x) return;
      const orig = ok.onclick, due = saleTotal(x) - (x.paid || 0);
      ok.onclick = function (ev) {
        const a = +((d.querySelector('#pa') || {}).value) || 0, dt = (d.querySelector('#pd') || {}).value;
        if (a < 0) return alert('The amount cannot be negative.');
        if (a > due + .005) return alert('That is more than what is due on this invoice (' + rs(due) + '). Enter ' + rs(due) + ' or less.');
        const chq = (d.querySelector('#pm') || {}).value === 'chq';
        if (!date(dt, 'payment', { future: chq })) return;
        return orig.call(this, ev);
      };
    };
  }

  /* payments made through the payment dialog: a future payment date needs confirming (cheques may be post-dated) */
  if (typeof PM === 'object' && PM && typeof PM.dialog === 'function') {
    const _pd = PM.dialog;
    PM.dialog = function (o) {
      o = o || {}; const v0 = o.validate;
      o.validate = function (r, amt, s) {
        const m = v0 ? v0.apply(this, arguments) : ''; if (m) return m;
        const di = document.querySelector('#dlg input[type=date]'), dt = di ? di.value : '';
        if (amt < 0) return 'The amount cannot be negative.';
        if (dt && !date(dt, 'payment', { future: !!(s && s.m && s.m !== 'acct') })) return 'Choose the right date and save again.';
        return '';
      };
      return _pd.call(this, o);
    };
  }

  /* number boxes inside dialogs: show a red border while a negative is typed where it makes no sense, and stop the
     mouse wheel from changing an amount when the page is scrolled */
  function arm(root) {
    root.querySelectorAll('input[type=number]:not([data-g])').forEach(i => {
      i.dataset.g = 1; const l = i.closest('label'); if (!(l && NEG_OK.test(l.textContent)) && !i.hasAttribute('min')) i.min = '0';
    });
  }
  document.addEventListener('wheel', ev => { const t = ev.target; if (t && t.matches && t.matches('input[type=number]') && document.activeElement === t) t.blur(); }, { passive: true });
  try { new MutationObserver(m => { const d = document.getElementById('dlg'); if (d && d.open) arm(d); }).observe(document.getElementById('dlg') || document.body, { childList: true, subtree: true }); } catch (x) { }

  /* ---------- after every entry: what happened, what to do next, and any new problem in the books ---------- */
  const TIPS = () => { try { return localStorage.getItem('cordo_tips') !== 'off'; } catch (x) { return true; } };
  let last = null, tm = 0, lastBad = null;
  const ids = k => new Set((D[k] || []).map(x => x.id));
  const take = () => ({ purchases: ids('purchases'), sales: ids('sales'), exp: ids('exp'), cash: ids('cash'), chq: ids('chq'), parties: ids('parties') });
  function card(icon, title, text, btns, tone) {
    if (!TIPS() && tone !== 'bad') return;
    let box = document.getElementById('brainbox'); if (!box) { box = document.createElement('div'); box.id = 'brainbox'; document.body.appendChild(box); }
    const c = document.createElement('div'); c.className = 'brain-card ' + (tone || '');
    c.innerHTML = `<div class="brain-ic">${icon}</div><div class="brain-tx"><b>${title}</b><p>${text}</p><div class="brain-btns">${(btns || []).map((b, i) => `<button data-i="${i}" class="sm ${i ? '' : 'b1'}">${b[0]}</button>`).join('')}</div></div><button class="brain-x" title="Close">✕</button>`;
    c.querySelectorAll('[data-i]').forEach(el => el.onclick = () => { c.remove(); try { (btns[+el.dataset.i][1])(); } catch (x) { } });
    c.querySelector('.brain-x').onclick = () => c.remove();
    box.appendChild(c); while (box.children.length > 3) box.firstChild.remove();
    setTimeout(() => { c.classList.add('out'); setTimeout(() => c.remove(), 400); }, tone === 'bad' ? 16000 : 9000);
  }
  const owe = id => typeof PBal == 'object' ? PBal.owe(id) : 0;
  const bal = a => { try { return typeof bals == 'function' ? (bals()[a] || 0) : null; } catch (x) { return null; } };
  function explain(was) {
    const now = take(), fresh = k => (D[k] || []).filter(x => !was[k].has(x.id));
    const pu = fresh('purchases'), sa = fresh('sales'), ex = fresh('exp'), ch = fresh('chq'), ca = fresh('cash').filter(c => !c.ref || (D.parties || []).some(p => p.id === c.ref));
    if (pu.length) {
      const t = pu.reduce((a, p) => a + (+p.cost || 0), 0), due = pu.reduce((a, p) => a + (p.cost - (p.paid || 0)), 0), party = pu[0].party;
      card('💎', pu.length > 1 ? pu.length + ' stones bought' : 'Purchase ' + e(pu[0].no || '') + ' saved', `Cost ${rs(t)} from ${e(P(party))}. ${due > 0.5 ? `<b>${rs(due)}</b> is still owed; ${e(P(party))} is now owed ${rs(owe(party))} in total.` : 'Paid in full.'} The stone${pu.length > 1 ? 's are' : ' is'} in stock.`, [...(due > 0.5 ? [['Pay now', () => pay('purchases', pu[0].id)]] : []), ['Open stock', () => location.hash = 'stock']]);
    }
    if (sa.length) {
      const s = sa[0], t = saleTotal(s), due = t - (s.paid || 0), pr = t - (typeof saleCost == 'function' ? saleCost(s) : 0);
      card('🧾', 'Invoice ' + e(s.no || '') + ' saved', `${rs(t)} to ${e(P(s.party))}, profit ${rs(pr)} (${t ? Math.round(pr / t * 100) : 0}%). ${due > 0.5 ? `<b>${rs(due)}</b> to collect; ${e(P(s.party))} now owes ${rs(owe(s.party))}.` : 'Paid in full.'}`, [['Share invoice', () => inv(s.id)], ...(due > 0.5 ? [['Receive payment', () => pay('sales', s.id)]] : [])], pr < 0 ? 'warn' : '');
    }
    if (ex.length) { const x = ex[0], b = bal(x.acct); card('💸', 'Expense saved', `${e(x.cat || '')} ${rs(x.amt)}${x.acct ? ' from ' + e(x.acct) : ''}.${b != null ? ' Balance left: <b>' + rs(b) + '</b>.' : ''}`, [['See expenses', () => RC.open('exp')]], b != null && b < 0 ? 'warn' : ''); }
    if (ch.length) { const c = ch[0]; card('🏦', 'Cheque ' + e(c.no || '') + ' recorded', `${c.type || ''} ${rs(c.amt)}${c.chqDate || c.date ? ', dated ' + (c.chqDate || c.date) : ''}. ${c.type === 'Received' ? 'Deposit it on its date; you will be reminded.' : 'Keep enough in the bank for the date it is presented.'}`, [['Open cheques', () => location.hash = 'cheques']]); }
    if (!pu.length && !sa.length && !ex.length && ca.length) { const c = ca[0], pid = (D.parties || []).some(p => p.id === c.ref) ? c.ref : ''; if (pid) card(c.type === 'In' ? '✅' : '📤', (c.type === 'In' ? 'Received ' : 'Paid ') + rs(ca.reduce((a, x) => a + x.amt, 0)), `${e(P(pid))} ${owe(pid) > 0.5 ? (P(pid) && (D.parties.find(p => p.id === pid) || {}).type === 'Customer' ? 'still owes ' : 'is still owed ') + rs(owe(pid)) : 'is settled'}.`, [['Open ledger', () => Books.open('p:' + pid)]]); }
  }
  function health() {
    try {
      const J = GemAcct.build(D), R = GemAcct.check(D, J).filter(x => x.st === 'bad');
      const neg = (typeof AC == 'function' ? AC() : []).filter(a => { const b = bal(a); return b != null && b < -0.5; });
      return { bad: R.map(x => x.name), neg };
    } catch (x) { return null; }
  }
  /* notices only follow your own actions (not data arriving from another device or the demo loading) */
  let acted = 0; ['pointerdown', 'keydown'].forEach(ev => addEventListener(ev, () => acted = Date.now(), true));
  let lastD = null;
  function after() {
    /* a whole new data set (demo, restore, sign-in) is not an entry: just take a fresh starting point */
    if (D !== lastD) { lastD = D; last = take(); lastBad = health(); return; }
    const was = last; last = take(); if (was && Date.now() - acted < 8000) { try { explain(was); } catch (x) { console.warn('brain', x); } }
    const h = health(); if (!h) return;
    if (lastBad) {
      const nb = h.bad.filter(n => !lastBad.bad.includes(n)), nn = h.neg.filter(a => !lastBad.neg.includes(a));
      if (nb.length) card('⚠️', 'The books need attention', 'This entry made a check fail: ' + nb.map(e).join('; ') + '. Open Books check to see the exact entry.', [['Books check', () => RC.open('bchk')], ['Undo from Recycle Bin', () => location.hash = 'txns']], 'bad');
      if (nn.length) card('⚠️', 'Balance below zero', nn.map(a => e(a) + ': ' + rs(bal(a))).join(', ') + '. Check the amount or the account it was paid from.', [['Cash book', () => location.hash = 'cash']], 'bad');
    }
    lastBad = h;
  }
  if (typeof save === 'function') {
    const s0 = save;
    save = function () { const r = s0.apply(this, arguments); clearTimeout(tm); tm = setTimeout(after, 450); return r; };
    window.save = save;
  }
  setTimeout(() => { try { lastD = D; last = take(); lastBad = health(); } catch (x) { } }, 1500);

  return { date, formOK, saleOK, tips(on) { try { localStorage.setItem('cordo_tips', on ? 'on' : 'off'); } catch (x) { } }, card };
})();
window.Brain = Brain;
