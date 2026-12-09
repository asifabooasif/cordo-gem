/* Gem ERP :: modules/start.js
   Start-up wizard: everything needed to begin with real figures, step by step, on one page.
   Company → cash and bank → customers who owe you → suppliers you owe → investors → stock on hand → cheques →
   other balances → review (opening trial balance; owner's capital is the balancing figure) → finish.
   Every amount is saved the moment it is typed; nothing is posted twice because openings are kept on the record itself
   (D.open for accounts, party.ob/obt for parties, led.open/ob for other ledgers, stones without a purchase for stock). */
const Start = (function () {
  const st = { s: 0 };
  try { st.s = +(sessionStorage.getItem('gem_start') || 0); } catch (x) { }
  const f0 = n => Number(n || 0).toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const num = v => { const n = +String(v == null ? '' : v).replace(/[^0-9.\-]/g, ''); return isFinite(n) ? Math.round(n * 100) / 100 : 0; };
  const AC_ = () => typeof AC == 'function' ? AC() : (D.accts || ['Cash', 'Bank']);
  const opStones = () => { const bought = new Set((D.purchases || []).map(p => p.stone)), cut = new Set((D.jobs || []).map(j => j.result).filter(Boolean)); return (D.stones || []).filter(z => !bought.has(z.id) && !z.from && !z.lot && !cut.has(z.id) && z.status !== 'Memo In'); };
  const partiesOf = t => (D.parties || []).filter(p => p.type === t);
  const sideOf = p => p.obt || (p.type === 'Customer' ? 'Dr' : 'Cr');

  const STEPS = [
    { id: 'co', t: 'Company', d: 'Name, start date and financial year' },
    { id: 'acc', t: 'Cash and bank', d: 'Balance in each account on the start date' },
    { id: 'cust', t: 'Customers who owe you', d: 'Unpaid amounts from before the start date' },
    { id: 'sup', t: 'Suppliers you owe', d: 'Unpaid bills from before the start date' },
    { id: 'inv', t: 'Investors', d: 'Capital and profit owed to investors' },
    { id: 'stk', t: 'Stock on hand', d: 'Stones you already own' },
    { id: 'chq', t: 'Cheques', d: 'Cheque books and cheques not yet cleared' },
    { id: 'oth', t: 'Other balances', d: 'Fixed assets, loans, advances' },
    { id: 'rev', t: 'Review and finish', d: 'Opening trial balance' }
  ];
  const done = i => {
    switch (STEPS[i].id) {
      case 'co': return !!(D.co && D.co.name);
      case 'acc': return Object.values(D.open || {}).some(v => +v);
      case 'cust': return partiesOf('Customer').some(p => +p.ob);
      case 'sup': return partiesOf('Supplier').some(p => +p.ob);
      case 'inv': return partiesOf('Investor').some(p => +p.ob);
      case 'stk': return opStones().length > 0;
      case 'chq': return (D.chqbooks || []).length > 0 || (D.chq || []).length > 0;
      case 'oth': return (D.leds || []).some(l => +l.open);
      case 'rev': return !!(D.setup && D.setup.done);
    }
  };

  /* ---------- opening trial balance ---------- */
  function openTB() {
    const Jx = GemAcct.build(D), V = Jx.vouchers.filter(v => v.type === 'Opening' || (v.id || '').startsWith('os:')), M = {};
    V.forEach(v => v.lines.forEach(x => { if (x.l === 'cap') return; M[x.l] = (M[x.l] || 0) + x.dr - x.cr; }));
    const LM = {}; Jx.ledgers.forEach(l => LM[l.id] = l);
    const rows = Object.keys(M).filter(k => Math.abs(M[k]) >= .005).map(k => ({ l: LM[k] || { name: k }, v: Math.round(M[k] * 100) / 100 })).sort((a, b) => b.v - a.v);
    const dr = rows.filter(r => r.v > 0).reduce((a, r) => a + r.v, 0), cr = -rows.filter(r => r.v < 0).reduce((a, r) => a + r.v, 0);
    return { rows, dr: Math.round(dr * 100) / 100, cr: Math.round(cr * 100) / 100, cap: Math.round((dr - cr) * 100) / 100 };
  }
  const sumBox = () => { const t = openTB(); return `<div class="kp st-kp"><div class="k"><small>You own (opening)</small><b>${f0(t.dr)}</b></div><div class="k"><small>You owe (opening)</small><b>${f0(t.cr)}</b></div><div class="k"><small>Owner's capital (balancing figure)</small><b class="${t.cap < 0 ? 'bad' : 'ok'}">${f0(t.cap)}</b></div></div>`; };
  const refresh = () => { const b = document.getElementById('stsum'); if (b) b.innerHTML = sumBox(); const n = document.getElementById('stnav'); if (n) n.innerHTML = navHtml(); };

  /* ---------- step bodies ---------- */
  const inp = (id, v, on, o) => `<input id="${id}" value="${e(v == null ? '' : v)}" onchange="${on}" ${o || ''}>`;
  function sCo() {
    const c = D.co || {};
    return `<div class="g st-g"><label>Company name${inp('st_co_name', c.name, "Start.co('name',this.value)", 'placeholder="e.g. Zhufu Gems"')}</label>
      <label>Phone${inp('st_co_phone', c.phone, "Start.co('phone',this.value)")}</label>
      <label>Address${inp('st_co_addr', c.address, "Start.co('address',this.value)")}</label>
      <label>Books start on<input id="st_sd" type="date" value="${e(D.startDate || '')}" onchange="Start.set('startDate',this.value)"></label>
      <label>Financial year starts in<select id="st_fy" onchange="Start.set('fyMonth',+this.value)">${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'].map((m, i) => `<option value="${i + 1}" ${+(D.fyMonth || 4) === i + 1 ? 'selected' : ''}>${m}</option>`).join('')}</select></label></div>
      <p class="m">All opening amounts are the balances at the start of the day on the start date. Enter everything that happened from that day onwards as normal sales, purchases, payments and receipts.</p>`;
  }
  function sAcc() {
    const L = AC_(), bm = n => (D.banks || []).find(b => b.n === n) || {};
    return `<table class="st-t st-tp"><tr><th>Account</th><th>Type</th><th class="r">Balance on the start date (Rs)</th></tr>${L.map((a, i) => `<tr><td><b>${e(a)}</b><br><small class="m">${e([bm(a).bank, bm(a).no].filter(Boolean).join(' · '))}</small></td><td class="m">${bm(a).kind === 'od' ? 'Overdraft (enter as negative)' : /^cash/i.test(a) || bm(a).kind === 'cash' ? 'Cash' : 'Bank'}</td><td class="r">${inp('st_a' + i, (D.open || {})[a] || '', `Start.acc('${e(a)}',this.value)`, 'inputmode="decimal" class="r" placeholder="0.00"')}</td></tr>`).join('')}</table>
      <div class="bar"><button onclick="bankForm()">+ Add a bank or cash account</button><button onclick="location.hash='banks'">Account details</button></div>
      <p class="m">Use the balance shown in your bank statement or counted in the till. If an account is overdrawn, type a minus sign (e.g. −25000).</p>`;
  }
  function sParty(type) {
    const L = partiesOf(type), dr = type === 'Customer', what = dr ? 'they owe you' : 'you owe';
    return `<div class="st-add"><input id="st_nn" placeholder="${type === 'Customer' ? 'Customer' : type === 'Investor' ? 'Investor' : 'Supplier'} name" autocomplete="off" onkeydown="if(event.key==='Enter')document.getElementById('st_na').focus()"><input id="st_np" placeholder="Phone" inputmode="tel"><input id="st_na" placeholder="Amount ${what}" inputmode="decimal" onkeydown="if(event.key==='Enter')Start.addParty('${type}')"><button class="b1" onclick="Start.addParty('${type}')">Add</button></div>
      <table class="st-t st-tp"><tr><th>Name</th><th>Phone</th><th class="r">Amount ${what} (Rs)</th><th></th></tr>${L.map(p => { const v = +p.ob || 0, flip = sideOf(p) !== (dr ? 'Dr' : 'Cr'); return `<tr><td>${inp('st_pn' + p.id, p.name, `Start.pset('${p.id}','name',this.value)`)}</td><td>${inp('st_pp' + p.id, p.phone || '', `Start.pset('${p.id}','phone',this.value)`, 'inputmode="tel"')}</td><td class="r">${inp('st_pa' + p.id, v ? (flip ? -v : v) : '', `Start.pset('${p.id}','ob',this.value)`, 'inputmode="decimal" class="r" placeholder="0.00"')}</td><td>${flip ? `<span class="tag">${dr ? 'advance received' : 'advance paid'}</span>` : ''}</td></tr>`; }).join('') || `<tr><td colspan="4" class="m">None yet. Add them above or paste a list below.</td></tr>`}</table>
      <details class="st-paste"><summary>Paste a list from Excel</summary><p class="m">One per line: name, phone, amount (tabs or commas). Names already in the list are updated, not doubled.</p><textarea id="st_paste" rows="5" placeholder="Nimal Perera, 0771234567, 150000"></textarea><button onclick="Start.paste('${type}')">Add the list</button></details>
      <p class="m">${dr ? 'If a customer had paid you in advance, type the amount with a minus sign.' : 'If you had paid a supplier in advance, type the amount with a minus sign.'} The amount should include any cheque from them that you are still holding (record that cheque in the Cheques step).</p>`;
  }
  function sStk() {
    const L = opStones(), tc = L.reduce((a, z) => a + (+z.cost || 0), 0);
    return `<div class="kp"><div class="k"><small>Stones on hand</small><b>${L.length}</b></div><div class="k"><small>Value at cost</small><b>${f0(tc)}</b></div></div>
      <div class="st-add st-add5"><select id="st_sty">${TYPES.map(t => `<option>${e(t)}</option>`).join('')}</select><input id="st_sct" placeholder="Carats" inputmode="decimal"><input id="st_sco" placeholder="Cost (Rs)" inputmode="decimal"><input id="st_spr" placeholder="Asking price (Rs)" inputmode="decimal" onkeydown="if(event.key==='Enter')Start.addStone()"><button class="b1" onclick="Start.addStone()">Add stone</button></div>
      ${L.length ? `<table class="st-t"><tr><th>Code</th><th>Type</th><th class="r">Carats</th><th class="r">Cost</th><th class="r">Asking</th></tr>${L.slice(-15).reverse().map(z => `<tr><td>${e(z.code || '')}</td><td>${e(z.type || '')}</td><td class="r">${(+z.carats || 0).toFixed(2)}</td><td class="r">${f0(z.cost)}</td><td class="r">${f0(z.price)}</td></tr>`).join('')}</table>${L.length > 15 ? `<p class="m">Showing the last 15. All stones are in Gem Stock.</p>` : ''}` : ''}
      <div class="bar"><button onclick="location.hash='import'">Import many stones from Excel</button><button onclick="location.hash='stock'">Open Gem Stock (add photos and details)</button></div>
      <p class="m">Stones added here are your opening stock: they are owned already, so no supplier or cash is affected. For stones bought from the start date onwards use Buy a stone.</p>`;
  }
  function sChq() {
    const pend = (D.chq || []).filter(c => c.status === 'Pending');
    return `<div class="kp"><div class="k"><small>Cheque books</small><b>${(D.chqbooks || []).length}</b></div><div class="k"><small>Received, not yet banked</small><b>${pend.filter(c => c.type === 'Received').length}</b></div><div class="k"><small>Issued, not yet cleared</small><b>${pend.filter(c => c.type === 'Issued').length}</b></div></div>
      <div class="bar"><button class="b1" onclick="chqBookForm()">+ Add a cheque book</button><button onclick="chqForm()">+ Record a cheque</button><button onclick="location.hash='cheques'">Open Cheques</button></div>
      <ol class="m st-ol"><li>Add each cheque book you use, with the first and last leaf numbers, so the next number is suggested automatically.</li><li>For a customer's cheque you are still holding: its amount must be inside that customer's opening balance (Customers step). Record the cheque with the start date: the customer's balance falls and the cheque appears under Cheques in hand.</li><li>For your own cheque not yet cleared: include it in the supplier's opening balance, then record it as issued.</li></ol>`;
  }
  function sOth() {
    const L = D.leds || [], Jx = GemAcct.build(D), gn = id => (Jx.groups.find(g => g.id === id) || {}).name || id;
    return `<table class="st-t"><tr><th>Ledger</th><th>Group</th><th class="r">Opening (Rs)</th><th>Side</th></tr>${L.map(l => `<tr><td>${e(l.name)}</td><td class="m">${e(gn(l.group))}</td><td class="r">${inp('st_l' + l.id, +l.open || '', `Start.lset('${l.id}','open',this.value)`, 'inputmode="decimal" class="r" placeholder="0.00"')}</td><td><select id="st_lo${l.id}" onchange="Start.lset('${l.id}','ob',this.value)"><option value="Dr" ${(l.ob || 'Dr') === 'Dr' ? 'selected' : ''}>Dr (asset)</option><option value="Cr" ${l.ob === 'Cr' ? 'selected' : ''}>Cr (liability)</option></select></td></tr>`).join('') || `<tr><td colspan="4" class="m">No other ledgers yet.</td></tr>`}</table>
      <div class="bar"><button class="b1" onclick="Books.ledgerForm()">+ Create a ledger (vehicle, furniture, loan, deposit…)</button></div>
      <p class="m">Assets such as furniture, a vehicle or a deposit are Dr. A loan you have taken is Cr.</p>`;
  }
  function sRev() {
    const t = openTB(), early = ['sales', 'purchases', 'exp', 'cash'].reduce((a, k) => a + (D[k] || []).filter(x => D.startDate && x.date && x.date < D.startDate).length, 0);
    const miss = STEPS.slice(0, -1).map((s, i) => done(i) ? '' : s.t).filter(Boolean);
    return `<table class="st-t"><tr><th>Ledger</th><th class="r">Debit</th><th class="r">Credit</th></tr>${t.rows.map(r => `<tr><td>${e(r.l.name)}</td><td class="r">${r.v > 0 ? f0(r.v) : ''}</td><td class="r">${r.v < 0 ? f0(-r.v) : ''}</td></tr>`).join('')}<tr><td>Owner's capital (balancing figure)</td><td class="r">${t.cap < 0 ? f0(-t.cap) : ''}</td><td class="r">${t.cap > 0 ? f0(t.cap) : ''}</td></tr><tr class="rc-tot"><td>Total</td><td class="r">${f0(Math.max(t.dr, t.cr))}</td><td class="r">${f0(Math.max(t.dr, t.cr))}</td></tr></table>
      ${t.cap < 0 ? `<p class="bad">You owe more than you own at the start. That is possible, but check the amounts once more.</p>` : ''}
      ${early ? `<p class="bad">${early} entr${early > 1 ? 'ies are' : 'y is'} dated before the start date (${D.startDate}). Those belong in the opening balances instead.</p>` : ''}
      ${miss.length ? `<p class="m">Not filled yet (fine if you have none): ${miss.join(', ')}.</p>` : ''}
      <div class="bar"><button class="b1" onclick="Start.finish()">${D.setup && D.setup.done ? 'Done ✔ — go to the dashboard' : 'Finish set-up'}</button><button onclick="RC.open('bs')">See the balance sheet</button></div>`;
  }
  const BODY = { co: sCo, acc: sAcc, cust: () => sParty('Customer'), sup: () => sParty('Supplier'), inv: () => sParty('Investor'), stk: sStk, chq: sChq, oth: sOth, rev: sRev };

  function navHtml() { return STEPS.map((s, i) => `<button class="st-step ${i === st.s ? 'on' : ''} ${done(i) ? 'ok' : ''}" onclick="Start.go(${i})"><i>${done(i) ? '✓' : i + 1}</i><span>${s.t}</span></button>`).join(''); }
  pages.start = function () {
    if (st.s < 0 || st.s >= STEPS.length) st.s = 0;
    const s = STEPS[st.s];
    return `<h1>Start-up and opening balances</h1><p class="m">Enter what you had on the day you start using the system. Each step saves as you type; come back any time.</p>
      <div class="st-nav" id="stnav">${navHtml()}</div>
      <div id="stsum">${sumBox()}</div>
      <div class="card st-card"><h3>${st.s + 1}. ${s.t}</h3><p class="m">${s.d}</p>${BODY[s.id]()}</div>
      <div class="st-foot">${st.s > 0 ? `<button onclick="Start.go(${st.s - 1})">← Back</button>` : '<span></span>'}${st.s < STEPS.length - 1 ? `<button class="b1" onclick="Start.go(${st.s + 1})">Next: ${STEPS[st.s + 1].t} →</button>` : ''}</div>`;
  };

  /* ---------- actions ---------- */
  function upsertParty(type, name, phone, amt) {
    name = (name || '').trim(); if (!name) return null;
    let p = (D.parties || []).find(x => x.type === type && x.name.trim().toLowerCase() === name.toLowerCase());
    const nat = type === 'Customer' ? 'Dr' : 'Cr';
    if (!p) { p = { id: uid(), type, name, phone: phone || '', vip: 'No' }; D.parties.push(p); log('Added ' + type.toLowerCase() + ' ' + name + ' (opening)'); }
    else if (phone) p.phone = phone;
    p.ob = Math.abs(amt); p.obt = amt < 0 ? (nat === 'Dr' ? 'Cr' : 'Dr') : nat;
    return p;
  }
  return {
    go(i) { st.s = i; try { sessionStorage.setItem('gem_start', i); } catch (x) { } go(); scrollTo(0, 0); },
    co(k, v) { D.co = D.co || {}; D.co[k] = (v || '').trim(); save(); refresh(); const b = document.querySelector('.brand'); if (b && k === 'name') b.querySelector('.bnm b') && (b.querySelector('.bnm b').textContent = D.co.name || 'CORDO'); },
    set(k, v) { if (k === 'startDate' && v && v > today()) { toast('The start date cannot be in the future.'); go(); return; } D[k] = v; save(); refresh(); },
    acc(a, v) { if (D.lock && D.startDate && D.startDate <= D.lock) return alert('The books are locked; opening balances cannot change.'); D.open = D.open || {}; const n = num(v); if (n) D.open[a] = n; else delete D.open[a]; save(); log('Opening balance of ' + a + ' set to ' + n); refresh(); },
    pset(id, k, v) {
      const p = D.parties.find(x => x.id === id); if (!p) return;
      if (k === 'ob') { const n = num(v), nat = p.type === 'Customer' ? 'Dr' : 'Cr'; p.ob = Math.abs(n); p.obt = n < 0 ? (nat === 'Dr' ? 'Cr' : 'Dr') : nat; }
      else if (k === 'name') { v = (v || '').trim(); if (!v) return toast('A name is needed.'), go(); if (D.parties.some(x => x.id !== id && x.type === p.type && x.name.toLowerCase() === v.toLowerCase())) return alert('Another ' + p.type.toLowerCase() + ' already has this name.'), go(); p.name = v; }
      else p[k] = (v || '').trim();
      save(); refresh();
    },
    lset(id, k, v) { const l = (D.leds || []).find(x => x.id === id); if (!l) return; if (k === 'open') l.open = Math.abs(num(v)); else l.ob = v; save(); refresh(); },
    addParty(type) {
      const n = document.getElementById('st_nn'), ph = document.getElementById('st_np'), a = document.getElementById('st_na');
      if (!n.value.trim()) { n.focus(); return toast('Type a name first.'); }
      const amt = num(a.value); if (!amt && !confirm('No amount was typed. Add ' + n.value.trim() + ' with nothing owed?')) return a.focus();
      upsertParty(type, n.value, ph.value.trim(), amt); save(); go();
      const n2 = document.getElementById('st_nn'); if (n2) n2.focus();
    },
    paste(type) {
      const t = (document.getElementById('st_paste') || {}).value || ''; let k = 0, bad = 0;
      t.split(/\r?\n/).forEach(line => { if (!line.trim()) return; const c = line.split(/\t|,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map(x => x.replace(/^"|"$/g, '').trim()); const amt = c.length > 1 ? num(c[c.length - 1]) : 0; const phone = c.length > 2 ? c[1] : ''; if (!c[0] || /^name$/i.test(c[0])) { bad++; return; } upsertParty(type, c[0], phone, amt); k++; });
      if (!k) return toast('Nothing to add. One per line: name, phone, amount.');
      save(); toast(k + ' added or updated' + (bad ? ', ' + bad + ' line(s) skipped' : '')); go();
    },
    addStone() {
      const g = id => document.getElementById(id), ct = num(g('st_sct').value), cost = num(g('st_sco').value), pr = num(g('st_spr').value);
      if (!(ct > 0)) { g('st_sct').focus(); return toast('Enter the weight in carats.'); }
      if (!(cost > 0)) { g('st_sco').focus(); return toast('Enter what the stone cost you.'); }
      if (pr && pr < cost && !confirm('The asking price is lower than the cost. Add anyway?')) return;
      const z = { id: uid(), code: typeof nextCode == 'function' ? nextCode() : 'GEM-' + Date.now(), type: g('st_sty').value, carats: ct, cost, price: pr || 0, status: 'In stock', date: D.startDate || today() };
      D.stones.push(z); log('Opening stock ' + z.code + ' added'); save(); go();
      const c2 = document.getElementById('st_sct'); if (c2) c2.focus();
    },
    finish() { D.setup = { done: today() }; save(); toast('Set-up finished. You can come back to Start-up any time.'); location.hash = 'dashboard'; },
    STEPS, openTB, done
  };
})();
window.Start = Start;
