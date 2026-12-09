/* CORDO :: core/pbal.js
   One source of truth for what each customer owes and what you owe each supplier, cutter, investor or partner.
   Figures come from the party's ledger in the books, so they include opening balances, on-account receipts and
   payments, cheques, returns and journals, not only unpaid invoices and bills.
     owe     = amount outstanding in the party's natural direction (customer: owes you; others: you owe them);
               negative means an advance (customer paid ahead, or you paid a supplier ahead)
     docDue  = unpaid part of the party's own invoices / bills / cutting jobs
     older   = owe - docDue: opening balance still unpaid (or on-account amounts) not tied to a document */
(function (g) {
  let C = null, at = 0, sig = '';
  const r2 = n => Math.round((+n || 0) * 100) / 100;
  /* a fingerprint of everything that moves a party balance: any change rebuilds the figures */
  const KEYS = ['sales', 'purchases', 'jobs', 'cash', 'parties', 'chq', 'vch', 'cn', 'dn', 'lots', 'void', 'open', 'leds', 'exp', 'pexp'];
  const data = () => (typeof D !== 'undefined' && D) || g.D || null, acct = () => (typeof GemAcct !== 'undefined' && GemAcct) || g.GemAcct || null;
  const stamp = () => { const d = data() || {}; let h = 2166136261; const t = JSON.stringify(KEYS.map(k => d[k] || null)); for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return t.length + ':' + (h >>> 0); };
  const isCust = p => p.type === 'Customer';
  function build() {
    const D = data(), A = acct(), out = {};
    if (!D || !A) return out;
    let M = {};
    try { M = A.balances(A.build(D)); } catch (x) { console.warn('pbal', x); }
    const sd = {}, bd = {};
    (D.sales || []).forEach(s => { const t = typeof saleTotal == 'function' ? saleTotal(s) : 0; sd[s.party] = (sd[s.party] || 0) + Math.max(0, t - (+s.paid || 0)); });
    [...(D.purchases || []), ...(D.jobs || [])].forEach(x => { bd[x.party] = (bd[x.party] || 0) + Math.max(0, (+x.cost || 0) - (+x.paid || 0)); });
    (D.parties || []).forEach(p => {
      const bal = r2((M['p:' + p.id] || { bal: 0 }).bal), owe = isCust(p) ? bal : r2(-bal), docDue = r2(isCust(p) ? sd[p.id] || 0 : bd[p.id] || 0);
      const open = r2(+p.ob || 0) * ((p.obt || (isCust(p) ? 'Dr' : 'Cr')) === (isCust(p) ? 'Dr' : 'Cr') ? 1 : -1);
      out[p.id] = { p, bal, owe, docDue, older: r2(owe - docDue), open };
    });
    return out;
  }
  let checked = 0;
  function all() { const now = Date.now(); if (C && now - checked < 250) return C; checked = now; const s = stamp(); if (!C || s !== sig) { C = build(); at = now; sig = s; } return C; }
  const of = id => all()[id] || { p: null, bal: 0, owe: 0, docDue: 0, older: 0, open: 0 };
  const list = test => Object.values(all()).filter(x => test(x.p));
  const sumPos = L => r2(L.reduce((a, x) => a + Math.max(0, x.owe), 0));
  const SUP = p => p.type !== 'Customer' && p.type !== 'Investor' && p.type !== 'Partner';
  g.PBal = {
    all, of, reset() { C = null; checked = 0; },
    owe: id => of(id).owe,
    /* totals: customers who owe you; suppliers and cutters you owe */
    recv: () => sumPos(list(isCust)),
    pay: () => sumPos(list(SUP)),
    customers: () => list(isCust).filter(x => Math.abs(x.owe) >= .005).sort((a, b) => b.owe - a.owe),
    suppliers: () => list(SUP).filter(x => Math.abs(x.owe) >= .005).sort((a, b) => b.owe - a.owe),
    isSupplier: SUP
  };
  /* anything saved changes the figures at once */
  if (typeof g.save === 'function') { const s0 = g.save; g.save = function () { C = null; checked = 0; return s0.apply(this, arguments); }; }
})(window);
