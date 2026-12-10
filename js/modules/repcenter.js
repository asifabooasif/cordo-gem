/* Gem ERP :: modules/repcenter.js
   Reports Center: every formal and analytical report in one place, with one period picker, search, print and Excel.
   Formal statements (profit and loss with comparison, balance sheet, net worth, trial balance, cash flow), receivables
   and payables with ageing, registers, stock, ratios and month-by-month figures. Older report pages open inside it. */
const RC = (function () {
  const A = GemAcct, r2 = A.r2;
  const st = { r: '', cmp: true };
  try { st.r = sessionStorage.getItem('gem_rc') || ''; } catch (x) { }
  const f0 = n => Number(n || 0).toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const f = n => Math.abs(n) < 0.005 ? '–' : f0(n);
  const pct = (a, b) => b ? (a / b * 100).toFixed(1) + '%' : '–';
  const pad = n => String(n).padStart(2, '0');
  const addD = (d, n) => { const x = new Date(d + 'T00:00:00'); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
  const days = (a, b) => Math.max(1, Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 864e5) + 1);
  const firstDate = () => { const ds = [...(D.sales || []), ...(D.purchases || []), ...(D.exp || []), ...(D.cash || [])].map(x => x.date).filter(Boolean).sort(); return ds[0] || today(); };
  function per() { const r = Books.range(); return { from: r[0] || '', to: r[1] && r[1] < '9999' ? r[1] : today() }; }
  function prevPer(p) { if (!p.from) return null; const n = days(p.from, p.to); return { from: addD(p.from, -n), to: addD(p.from, -1) }; }

  /* ---------- core figures ---------- */
  function ledIn(Jx, gids) { const ids = new Set(gids.flatMap(g => A.descendants(Jx, g))); return Jx.ledgers.filter(l => ids.has(l.group)); }
  function gBal(Jx, M, gids, sign) { return r2(ledIn(Jx, gids).reduce((a, l) => a + (M[l.id] || { bal: 0 }).bal, 0) * (sign || 1)); }
  function pl(Jx, from, to) {
    const P = A.balances(Jx, to, from), mv = l => { const o = P[l.id] || { dr: 0, cr: 0 }; return r2(o.dr - o.cr); };
    const sec = (g, sign) => ledIn(Jx, [g]).map(l => ({ l, v: r2(sign * mv(l)) })).filter(x => Math.abs(x.v) >= .005);
    const S = a => r2(a.reduce((x, y) => x + y.v, 0));
    const o = { sal: sec('sal', -1), dinc: sec('dinc', -1), cogs: sec('cogs', 1), dexp: sec('dexp', 1), iinc: sec('iinc', -1), iexp: sec('iexp', 1) };
    o.tSal = S(o.sal); o.gp = r2(S(o.sal) + S(o.dinc) - S(o.cogs) - S(o.dexp)); o.np = r2(o.gp + S(o.iinc) - S(o.iexp)); o.S = S; o.exp = r2(S(o.dexp) + S(o.iexp)); o.cogsT = S(o.cogs);
    return o;
  }
  function pos(Jx, to) {
    const M = A.balances(Jx, to), G = (g, s) => gBal(Jx, M, [g], s);
    const o = {
      cash: r2(G('cash') + G('bank')), od: G('od', -1), stock: G('stk'), recv: G('debt'), pdc: G('pdc'), adv: G('adv'), fa: G('fa'), sus: G('sus'),
      cred: G('cred', -1), inv: G('invcap', -1), ptn: G('ptn', -1), dut: G('dut', -1), pdcl: G('pdcl', -1), exppay: r2(-(M.exppay || { bal: 0 }).bal), loan: r2(G('loan', -1) - G('od', -1)), M
    };
    o.ca = G('ca'); o.cl = G('cl', -1);
    /* investors and partners who put capital in are owners, not outsiders: their capital is part of the net worth */
    o.assets = r2(o.ca + o.fa + o.sus); o.liab = r2(o.cl + o.loan + o.od);
    o.nw = r2(o.assets - o.liab);
    return o;
  }

  /* ---------- small UI helpers ---------- */
  const card = (t, h, cls) => `<div class="card ${cls || ''}">${t ? `<h3>${t}</h3>` : ''}${h}</div>`;
  const kp = a => `<div class="kp rc-kp">${a.map(x => `<div class="k"${x[3] ? ` onclick="${x[3]}" style="cursor:pointer"` : ''}><small>${x[0]}</small><b class="${x[2] || ''}">${x[1]}</b></div>`).join('')}</div>`;
  const bar = (v, max, neg) => `<span class="rc-bar"><i style="width:${max ? Math.min(100, Math.abs(v) / max * 100).toFixed(1) : 0}%;${neg || v < 0 ? 'background:var(--r)' : ''}"></i></span>`;
  const T = (head, rows, foot) => `<div style="overflow:auto"><table class="rc-t"><tr>${head.map(h => `<th class="${h[0] === '#' ? 'r' : ''}">${h.replace(/^#/, '')}</th>`).join('')}</tr>${rows.join('') || `<tr><td colspan="${head.length}" class="m">Nothing in this period.</td></tr>`}${foot || ''}</table></div>`;
  const tr = (cells, o) => `<tr${o ? ' ' + o : ''}>${cells.map(c => typeof c === 'number' ? `<td class="r${c < 0 ? ' bad' : ''}">${f(c)}</td>` : `<td>${c == null ? '' : c}</td>`).join('')}</tr>`;
  const tot = cells => tr(cells, 'class="rc-tot"');
  const pName = id => e(P(id));
  const openLed = id => `Books.open('${id}')`;

  /* ---------- reports ---------- */
  function rPL() {
    const p = per(), Jx = Books.J(), a = pl(Jx, p.from, p.to), pv = st.cmp ? prevPer(p) : null, b = pv ? pl(Jx, pv.from, pv.to) : null;
    const find = (arr, l) => { const x = (arr || []).find(y => y.l.id === l.id); return x ? x.v : 0; };
    const rows = [], X = [['Particulars', 'This period', ...(b ? ['Previous period', 'Change'] : []), '% of sales']];
    const line = (name, v, pvv, bold, click) => { rows.push(`<tr class="${bold ? 'rc-tot' : ''}"${click ? ` style="cursor:pointer" onclick="${click}"` : ''}><td style="padding-left:${bold ? 8 : 22}px">${name}</td><td class="r${v < 0 ? ' bad' : ''}">${f(v)}</td>${b ? `<td class="r m">${f(pvv)}</td><td class="r ${v - pvv < 0 ? 'bad' : 'ok'}">${f(v - pvv)}</td>` : ''}<td class="r m">${pct(v, a.tSal)}</td></tr>`); X.push([name.replace(/<[^>]+>/g, ''), v, ...(b ? [pvv, r2(v - pvv)] : []), a.tSal ? r2(v / a.tSal * 100) : '']); };
    const blk = (title, k) => { const L = a[k].slice(); if (b) b[k].forEach(y => { if (!L.some(x => x.l.id === y.l.id)) L.push({ l: y.l, v: 0 }); }); if (!L.length) return; rows.push(`<tr><td colspan="${b ? 5 : 3}" class="rc-sec">${title}</td></tr>`); X.push([title]); L.forEach(x => line(e(x.l.name), x.v, find(b && b[k], x.l), false, openLed(x.l.id))); line('Total ' + title.toLowerCase(), a.S(a[k]), b ? b.S(b[k]) : 0, true); };
    blk('Sales', 'sal'); blk('Direct incomes', 'dinc'); blk('Cost of stones sold', 'cogs'); blk('Direct expenses', 'dexp');
    line('<b>Gross profit</b>', a.gp, b ? b.gp : 0, true);
    blk('Other incomes', 'iinc'); blk('Expenses', 'iexp');
    line('<b>Net profit</b>', a.np, b ? b.np : 0, true);
    const h = kp([['Sales', f0(a.tSal)], ['Gross profit', f0(a.gp), a.gp < 0 ? 'bad' : 'ok'], ['Gross margin', pct(a.gp, a.tSal)], ['Net profit', f0(a.np), a.np < 0 ? 'bad' : 'ok'], ['Net margin', pct(a.np, a.tSal)]])
      + `<div class="bar noprint"><label class="m rc-chk"><input type="checkbox" ${st.cmp ? 'checked' : ''} onchange="RC.cmp(this.checked)"> Compare with the previous period${pv ? ` (${pv.from} to ${pv.to})` : ''}</label></div>`
      + card('', T(['Particulars', '#This period', ...(b ? ['#Previous', '#Change'] : []), '#% of sales'], rows));
    return { h, x: X, note: p.from ? '' : 'Choose a period above to compare with the one before it.' };
  }

  function rBS() {
    const p = per(), Jx = Books.J(), M = A.balances(Jx, p.to), pv = st.cmp && p.from ? addD(p.from, -1) : '', N = pv ? A.balances(Jx, pv) : null;
    const X = [['Particulars', 'As at ' + p.to, ...(N ? ['As at ' + pv] : [])]];
    const side = (gids, sign, title) => {
      const R = []; let t = 0, tp = 0;
      gids.forEach(g => {
        const gr = Jx.groups.find(x => x.id === g), L = ledIn(Jx, [g]).map(l => ({ l, v: r2(sign * (M[l.id] || { bal: 0 }).bal), w: N ? r2(sign * (N[l.id] || { bal: 0 }).bal) : 0 })).filter(x => Math.abs(x.v) >= .005 || Math.abs(x.w) >= .005);
        if (!L.length) return; const gt = r2(L.reduce((a, x) => a + x.v, 0)), gw = r2(L.reduce((a, x) => a + x.w, 0)); t += gt; tp += gw;
        R.push(`<tr class="rc-tot"><td>${e(gr.name)}</td><td class="r">${f(gt)}</td>${N ? `<td class="r m">${f(gw)}</td>` : ''}</tr>`); X.push([gr.name, gt, ...(N ? [gw] : [])]);
        L.forEach(x => { R.push(`<tr style="cursor:pointer" onclick="${openLed(x.l.id)}"><td style="padding-left:22px">${e(x.l.name)}</td><td class="r${x.v < 0 ? ' bad' : ''}">${f(x.v)}</td>${N ? `<td class="r m">${f(x.w)}</td>` : ''}</tr>`); X.push(['  ' + x.l.name, x.v, ...(N ? [x.w] : [])]); });
      });
      return { R, t: r2(t), tp: r2(tp), title };
    };
    const profitTo = to => { const PL = pl(Jx, '', to); return PL.np; };
    const L = side(['cap', 'loan', 'cl'], -1, 'Liabilities and capital'), As = side(['fa', 'ca', 'sus'], 1, 'Assets');
    const cp = profitTo(p.to), cpp = N ? profitTo(pv) : 0;
    L.R.push(`<tr><td style="padding-left:8px">Profit &amp; Loss A/c (profit to date)</td><td class="r${cp < 0 ? ' bad' : ''}">${f(cp)}</td>${N ? `<td class="r m">${f(cpp)}</td>` : ''}</tr>`); X.push(['Profit & Loss A/c (profit to date)', cp, ...(N ? [cpp] : [])]);
    const tl = r2(L.t + cp), ta = As.t, ok = Math.abs(ta - tl) < .01;
    const head = ['Particulars', '#As at ' + p.to, ...(N ? ['#As at ' + pv] : [])];
    const h = `<div class="card"><p>${ok ? '<b class="ok">✔ The balance sheet balances.</b>' : `<b class="bad">⚠ Assets and liabilities differ by ${f0(Math.abs(ta - tl))}. Open Books check.</b>`} <span class="m">Every figure is rebuilt from your entries.</span></p></div>`
      + `<div class="bar noprint"><label class="m rc-chk"><input type="checkbox" ${st.cmp ? 'checked' : ''} onchange="RC.cmp(this.checked)"> Show the start of the period too</label></div>`
      + `<div class="two">${card(L.title, T(head, L.R, tot(['Total', tl, ...(N ? [r2(L.tp + cpp)] : [])])))}${card(As.title, T(head, As.R, tot(['Total', ta, ...(N ? [As.tp] : [])])))}</div>`;
    X.push(['Total liabilities and capital', tl], ['Total assets', ta]);
    return { h, x: X, asat: true };
  }

  function nwTrend(Jx) {
    const out = [], t = today(); let y = +t.slice(0, 4), m = +t.slice(5, 7);
    for (let i = 0; i < 12; i++) { const d = i === 0 ? t : y + '-' + pad(m) + '-' + pad(new Date(y, m, 0).getDate()); out.unshift({ d, v: pos(Jx, d).nw }); m--; if (!m) { m = 12; y--; } }
    return out;
  }
  function rNW() {
    const p = per(), Jx = Books.J(), o = pos(Jx, p.to);
    const have = [['Cash and bank balances', o.cash, "Books.open('a:'+(D.accts||['Cash'])[0])"], ['Gem stock (at cost)', o.stock], ['Customers owe you', o.recv], ['Cheques in hand (not yet banked)', o.pdc], ['Advances and deposits', o.adv], ['Fixed assets', o.fa], ['Suspense', o.sus]].filter(x => Math.abs(x[1]) >= .005);
    const owe = [['Suppliers and creditors', o.cred], ['Partners', o.ptn], ['Cheques issued, not yet cleared', o.pdcl], ['Outstanding expenses', o.exppay], ['Taxes and duties', o.dut], ['Loans', o.loan], ['Bank overdraft', o.od]].filter(x => Math.abs(x[1]) >= .005);
    const mx = Math.max(1, ...have.map(x => Math.abs(x[1])), ...owe.map(x => Math.abs(x[1])));
    const list = a => a.map(x => `<tr><td>${x[0]}</td><td style="width:40%">${bar(x[1], mx)}</td><td class="r${x[1] < 0 ? ' bad' : ''}">${f(x[1])}</td></tr>`);
    const tr12 = nwTrend(Jx), m12 = Math.max(1, ...tr12.map(x => Math.abs(x.v)));
    /* net worth = what you own minus what you owe to outsiders. Partners' money is NOT taken away: the net worth
       belongs to them, in the ratio of the money each put in. */
    const invs = (D.parties || []).filter(x => x.type === 'Investor').map(x => ({ n: x.name, v: r2(-(o.M['p:' + x.id] || { bal: 0 }).bal) })).filter(x => Math.abs(x.v) >= .005);
    const invT = r2(invs.reduce((a, x) => a + x.v, 0)), gl = r2(o.nw - invT);
    const owners = invs.length && invT > 0 ? card('Each partner’s share of the net worth', T(['Partner', '#Money put in', '#Share', '#Worth now', '#Gain / loss'], invs.map(x => { const sh = x.v / invT, now = r2(o.nw * sh), g = r2(now - x.v); return `<tr><td>${e(x.n)}</td><td class="r">${f(x.v)}</td><td class="r">${(sh * 100).toFixed(2)}%</td><td class="r"><b>${f(now)}</b></td><td class="r ${g < 0 ? 'bad' : 'ok'}">${f(g)}</td></tr>`; }), tot(['Total', invT, '100%', o.nw, gl])) + `<p class="m">Share = the part of the partners’ money each one put in. ${gl < 0 ? 'The business is worth ' + f0(-gl) + ' less than the money put in: spending or a loss not entered yet, or a capital amount to confirm.' : gl > 0 ? 'The business is worth ' + f0(gl) + ' more than the money put in: that is the profit so far.' : ''}</p>`) : '';
    const h = kp([['What you own', f0(o.assets)], ['What you owe outsiders', f0(o.liab)], ['Net worth', f0(o.nw), o.nw < 0 ? 'bad' : 'ok'], ...(invs.length ? [['Partners’ money put in', f0(invT)], [gl < 0 ? 'Loss on partners’ money' : 'Profit on partners’ money', f0(gl), gl < 0 ? 'bad' : 'ok']] : [])]) + owners
      + `<div class="two">${card('What you own', T(['Item', '', '#Rs'], list(have), tot(['Total', '', o.assets])))}${card('What you owe to outsiders', T(['Item', '', '#Rs'], list(owe), tot(['Total', '', o.liab])))}</div>`
      + card('Net worth, last 12 months', `<div class="rc-cols">${tr12.map(x => `<div title="${x.d}: ${f0(x.v)}"><i style="height:${(Math.abs(x.v) / m12 * 100).toFixed(1)}%;${x.v < 0 ? 'background:var(--r)' : ''}"></i><small>${x.d.slice(5, 7)}/${x.d.slice(2, 4)}</small></div>`).join('')}</div>`);
    const X = [['Net worth as at ' + p.to, 'Rs'], ['What you own'], ...have.map(x => [x[0], x[1]]), ['Total owned', o.assets], ['What you owe'], ...owe.map(x => [x[0], x[1]]), ['Total owed', o.liab], ['Net worth', o.nw], [], ['Month end', 'Net worth'], ...tr12.map(x => [x.d, x.v])];
    return { h, x: X, asat: true };
  }

  /* ageing: the party's ledger balance is spread over its newest documents first (older bills are paid first) */
  function ageRows(bal, docs, to) {
    const b = [0, 0, 0, 0, 0]; let left = bal, oldest = '';
    docs.filter(d => d.date && d.date <= to).sort((x, y) => x.date < y.date ? 1 : -1).forEach(d => { if (left <= .004) return; const take = Math.min(left, d.amt); if (take <= 0) return; left -= take; oldest = d.date; const age = days(d.date, to) - 1; b[age <= 30 ? 0 : age <= 60 ? 1 : age <= 90 ? 2 : 3] += take; });
    if (left > .004) b[4] += left;
    return { b: b.map(r2), oldest };
  }
  function partyAge(type, to) {
    const Jx = Books.J(), M = A.balances(Jx, to), cust = type === 'Customer';
    return (D.parties || []).filter(p => cust ? p.type === 'Customer' : p.type === 'Supplier' || p.type === 'Cutter' || (!['Customer', 'Investor', 'Partner'].includes(p.type))).map(p => {
      const bal = r2((cust ? 1 : -1) * (M['p:' + p.id] || { bal: 0 }).bal);
      const docs = cust ? (D.sales || []).filter(s => s.party === p.id).map(s => ({ date: s.date, amt: saleTotal(s) })) : [...(D.purchases || []), ...(D.jobs || [])].filter(x => x.party === p.id).map(x => ({ date: x.date, amt: +x.cost || 0 }));
      return { p, bal, ...ageRows(bal, docs, to) };
    }).filter(x => Math.abs(x.bal) >= .005).sort((a, b) => b.bal - a.bal);
  }
  function ageTable(L, title, cust) {
    const H = ['Party', '#Balance', '#0–30 days', '#31–60', '#61–90', '#Over 90', '#Opening / older', 'Oldest bill'];
    const S = i => r2(L.reduce((a, x) => a + (i < 0 ? x.bal : x.b[i]), 0));
    const rows = L.map(x => `<tr style="cursor:pointer" onclick="${openLed('p:' + x.p.id)}"><td>${e(x.p.name)}${cust && x.p.limit > 0 && x.bal > x.p.limit ? ' <span class="tag o">over limit</span>' : ''}${x.bal < 0 ? ` <span class="tag">${cust ? 'advance received' : 'advance paid'}</span>` : ''}<br><small class="m">${e(x.p.phone || '')}</small></td><td class="r"><b>${f(x.bal)}</b></td>${x.b.map((v, i) => `<td class="r ${i >= 3 && v > 0 ? 'bad' : ''}">${f(v)}</td>`).join('')}<td class="m">${x.oldest || ''}</td></tr>`);
    const X = [[title], H.map(h => h.replace('#', '')), ...L.map(x => [x.p.name, x.bal, ...x.b, x.oldest]), ['Total', S(-1), S(0), S(1), S(2), S(3), S(4)]];
    return { h: card(title, T(H, rows, tot(['Total', S(-1), S(0), S(1), S(2), S(3), S(4), '']))), x: X, total: S(-1), over: r2(S(3) + S(4)) };
  }
  function rRecv() {
    const p = per(), Jx = Books.J(), o = pos(Jx, p.to), c = ageTable(partyAge('Customer', p.to), 'Customers', true);
    const sup = partyAge('Supplier', p.to).filter(x => x.bal < 0);
    const other = [['Cheques in hand (received, not yet banked)', o.pdc, 'cheques'], ['Advances and deposits paid', o.adv, ''], ['Advances paid to suppliers', r2(-sup.reduce((a, x) => a + x.bal, 0)), '']].filter(x => Math.abs(x[1]) >= .005);
    const cPos = r2(partyAge('Customer', p.to).reduce((a, x) => a + Math.max(0, x.bal), 0)), cAdv = r2(c.total - cPos);
    const h = kp([['Customers owe you', f0(cPos)], ['Over 90 days', f0(c.over), c.over > 0 ? 'bad' : ''], ['Cheques in hand', f0(o.pdc), '', "location.hash='cheques'"], ['Total receivable', f0(r2(cPos + other.reduce((a, x) => a + x[1], 0)))]]) + (cAdv < -0.004 ? `<p class="m">Customers have also paid ${f0(-cAdv)} in advance (shown with a minus sign below).</p>` : '')
      + c.h + (other.length ? card('Other amounts due to you', T(['Item', '#Rs'], other.map(x => tr([x[2] ? `<a href="#${x[2]}">${x[0]}</a>` : x[0], x[1]])))) : '');
    return { h, x: [...c.x, [], ['Other'], ...other.map(x => [x[0], x[1]])], asat: true };
  }
  function rPay() {
    const p = per(), Jx = Books.J(), o = pos(Jx, p.to), s = ageTable(partyAge('Supplier', p.to).filter(x => x.bal > 0), 'Suppliers and cutters', false);
    const M = o.M, inv = (D.parties || []).filter(x => x.type === 'Investor' || x.type === 'Partner').map(x => ({ p: x, v: r2(-(M['p:' + x.id] || { bal: 0 }).bal) })).filter(x => Math.abs(x.v) >= .005);
    const other = [['Cheques issued, not yet cleared', o.pdcl, 'cheques'], ['Outstanding expenses', o.exppay, ''], ['Taxes and duties', o.dut, ''], ['Loans', o.loan, ''], ['Bank overdraft', o.od, '']].filter(x => Math.abs(x[1]) >= .005);
    const ti = r2(inv.reduce((a, x) => a + x.v, 0)), to2 = r2(other.reduce((a, x) => a + x[1], 0));
    const h = kp([['You owe suppliers', f0(s.total)], ['Over 90 days', f0(s.over), s.over > 0 ? 'bad' : ''], ['Total payable', f0(r2(s.total + to2))]])
      + s.h + (inv.length ? card('Partners’ and investors’ capital (owners – not a debt to outsiders, not in the total)', T(['Name', '#Rs'], inv.map(x => tr([`<a href="#" onclick="${openLed('p:' + x.p.id)};return false">${e(x.p.name)}</a> <small class="m">${x.p.type}</small>`, x.v])), tot(['Total', ti]))) : '')
      + (other.length ? card('Other amounts you owe', T(['Item', '#Rs'], other.map(x => tr([x[2] ? `<a href="#${x[2]}">${x[0]}</a>` : x[0], x[1]])), tot(['Total', to2]))) : '');
    return { h, x: [...s.x, [], ['Investors and partners'], ...inv.map(x => [x.p.name, x.v]), [], ['Other'], ...other.map(x => [x[0], x[1]])], asat: true };
  }

  function rCash() {
    const p = per(), Jx = Books.J(), from = p.from || '0000-01-01', to = p.to;
    const cashL = new Set(ledIn(Jx, ['cash', 'bank', 'od']).map(l => l.id)), LM = {}; Jx.ledgers.forEach(l => LM[l.id] = l);
    const cat = lid => { const l = LM[lid] || {}, g = l.group, up = gid => { let x = Jx.groups.find(y => y.id === gid), n = 0; const out = []; while (x && n++ < 8) { out.push(x.id); x = Jx.groups.find(y => y.id === x.parent); } return out; }, P = up(g);
      if (lid === 'pdcin' || P.includes('debt') || P.includes('sal')) return 'From customers';
      if (lid === 'pdcout') return 'Issued cheques cleared';
      if (P.includes('cred') || P.includes('stk') || P.includes('cogs')) return 'To suppliers and cutters';
      if (P.includes('dexp') || P.includes('iexp') || lid === 'exppay') return 'Expenses';
      if (P.includes('dinc') || P.includes('iinc')) return 'Other income';
      if (P.includes('cap') || P.includes('ptn')) return 'Owner, investors and partners';
      if (P.includes('loan')) return 'Loans';
      if (P.includes('fa') || P.includes('adv')) return 'Assets and advances';
      return 'Other'; };
    const C = {}; let open = 0;
    const Mo = A.balances(Jx, addD(from, -1)); cashL.forEach(id => open += (Mo[id] || { bal: 0 }).bal); if (from === '0000-01-01') open = 0;
    Jx.vouchers.forEach(v => {
      if (v.type === 'Opening') { if (from === '0000-01-01') v.lines.forEach(x => { if (cashL.has(x.l)) { (C['Opening balances'] = C['Opening balances'] || { i: 0, o: 0 }).i += x.dr - x.cr; } }); return; }
      if (v.date < from || v.date > to) return;
      const net = v.lines.filter(x => cashL.has(x.l)).reduce((a, x) => a + x.dr - x.cr, 0); if (Math.abs(net) < .005) return;
      const oth = v.lines.filter(x => !cashL.has(x.l)), w = oth.reduce((a, x) => a + Math.abs(x.dr - x.cr), 0) || 1;
      oth.forEach(x => { const k = cat(x.l), part = net * Math.abs(x.dr - x.cr) / w, o = C[k] = C[k] || { i: 0, o: 0 }; if (part > 0) o.i += part; else o.o -= part; });
    });
    const K = Object.keys(C).sort((a, b) => (C[b].i - C[b].o) - (C[a].i - C[a].o)), ti = r2(K.reduce((a, k) => a + C[k].i, 0)), tout = r2(K.reduce((a, k) => a + C[k].o, 0)), close = r2(open + ti - tout);
    const mx = Math.max(1, ...K.map(k => Math.max(C[k].i, C[k].o)));
    const h = kp([['Opening cash and bank', f0(open)], ['Money in', f0(ti), 'ok'], ['Money out', f0(tout), 'bad'], ['Closing cash and bank', f0(close), close < 0 ? 'bad' : '']])
      + card('Where money came from and went', T(['Activity', '#Money in', '#Money out', '#Net', ''], K.map(k => tr([k, r2(C[k].i), r2(C[k].o), r2(C[k].i - C[k].o), bar(C[k].i - C[k].o, mx)])), tot(['Total', ti, tout, r2(ti - tout), ''])))
      + card('Accounts', T(['Account', '#Opening', '#In', '#Out', '#Closing'], [...cashL].map(id => { const P = A.balances(Jx, to, from === '0000-01-01' ? '' : from)[id] || { op: 0, dr: 0, cr: 0, bal: 0 }; return tr([`<a href="#" onclick="${openLed(id)};return false">${e((LM[id] || {}).name || id)}</a>`, P.op, P.dr, P.cr, P.bal]); })));
    return { h, x: [['Activity', 'In', 'Out', 'Net'], ...K.map(k => [k, r2(C[k].i), r2(C[k].o), r2(C[k].i - C[k].o)]), ['Total', ti, tout, r2(ti - tout)], ['Opening', open], ['Closing', close]] };
  }

  const inP = (d, p) => d && (!p.from || d >= p.from) && d <= p.to;
  function rSales() {
    const p = per(), L = (D.sales || []).filter(s => inP(s.date, p)).sort((a, b) => a.date < b.date ? -1 : 1);
    let t = 0, pd = 0, c = 0; const rows = L.map(s => { const tt = saleTotal(s), cc = saleCost(s); t += tt; pd += +s.paid || 0; c += cc; return tr([s.date, e(s.no || ''), pName(s.party), String(s.items.length), tt, +s.paid || 0, r2(tt - (s.paid || 0)), r2(tt - cc), pct(tt - cc, tt)], `style="cursor:pointer" onclick="inv('${s.id}')"`); });
    const h = kp([['Invoices', L.length], ['Sales', f0(t)], ['Collected', f0(pd)], ['Still due', f0(t - pd), t - pd > 0 ? 'bad' : ''], ['Gross profit', f0(t - c), t - c < 0 ? 'bad' : 'ok'], ['Margin', pct(t - c, t)]])
      + card('', T(['Date', 'Invoice', 'Customer', '#Stones', '#Total', '#Paid', '#Due', '#Profit', '#Margin'], rows, tot(['Total', '', '', '', r2(t), r2(pd), r2(t - pd), r2(t - c), pct(t - c, t)])));
    return { h, x: [['Date', 'Invoice', 'Customer', 'Stones', 'Total', 'Paid', 'Due', 'Profit'], ...L.map(s => [s.date, s.no || '', P(s.party), s.items.length, saleTotal(s), +s.paid || 0, r2(saleTotal(s) - (s.paid || 0)), r2(saleTotal(s) - saleCost(s))])] };
  }
  function rBuy() {
    const p = per(), L = [...(D.purchases || []).map(x => ({ ...x, k: 'Purchase' })), ...(D.jobs || []).map(x => ({ ...x, k: 'Cutting' }))].filter(x => inP(x.date, p)).sort((a, b) => a.date < b.date ? -1 : 1);
    let t = 0, pd = 0; const rows = L.map(x => { const s = S(x.stone); t += +x.cost || 0; pd += +x.paid || 0; return tr([x.date, x.k, e(x.no || ''), pName(x.party), e([s.code, s.type].filter(Boolean).join(' ')), +x.cost || 0, +x.paid || 0, r2((x.cost || 0) - (x.paid || 0))]); });
    const h = kp([['Bills', L.length], ['Bought', f0(t)], ['Paid', f0(pd)], ['Still due', f0(t - pd), t - pd > 0 ? 'bad' : '']]) + card('', T(['Date', 'Type', 'No', 'Supplier', 'Stone', '#Cost', '#Paid', '#Due'], rows, tot(['Total', '', '', '', '', r2(t), r2(pd), r2(t - pd)])));
    return { h, x: [['Date', 'Type', 'No', 'Supplier', 'Cost', 'Paid', 'Due'], ...L.map(x => [x.date, x.k, x.no || '', P(x.party), +x.cost || 0, +x.paid || 0, r2((x.cost || 0) - (x.paid || 0))])] };
  }
  function rExp() {
    const p = per(), Jx = Books.J(), a = pl(Jx, p.from, p.to), L = [...a.dexp, ...a.iexp].sort((x, y) => y.v - x.v), t = r2(L.reduce((s, x) => s + x.v, 0)), mx = Math.max(1, ...L.map(x => x.v));
    const items = (D.exp || []).filter(x => inP(x.date, p)).sort((x, y) => (+y.amt || 0) - (+x.amt || 0)).slice(0, 30);
    const h = kp([['Total expenses', f0(t)], ['Share of sales', pct(t, a.tSal)], ['Largest', L[0] ? e(L[0].l.name) : '–']])
      + card('By category', T(['Category', '', '#Rs', '#Share'], L.map(x => `<tr style="cursor:pointer" onclick="${openLed(x.l.id)}"><td>${e(x.l.name)}</td><td style="width:35%">${bar(x.v, mx)}</td><td class="r">${f(x.v)}</td><td class="r m">${pct(x.v, t)}</td></tr>`), tot(['Total', '', t, ''])))
      + (items.length ? card('Largest single expenses', T(['Date', 'Category', 'Note', '#Rs'], items.map(x => tr([x.date, e(x.cat || ''), e(x.note || x.desc || ''), +x.amt || 0])))) : '');
    return { h, x: [['Category', 'Rs'], ...L.map(x => [x.l.name, x.v]), ['Total', t]] };
  }
  function rStock() {
    const own = ['In stock', 'Memo', 'Cutting'], L = (D.stones || []).filter(s => own.includes(s.status)), G = {};
    L.forEach(s => { const k = s.type || 'Other', g = G[k] = G[k] || { n: 0, ct: 0, c: 0, p: 0, memo: 0 }; g.n++; g.ct += +s.carats || 0; g.c += +s.cost || 0; g.p += +s.price || 0; if (s.status !== 'In stock') g.memo++; });
    const K = Object.keys(G).sort((a, b) => G[b].c - G[a].c), tc = r2(K.reduce((a, k) => a + G[k].c, 0)), tp = r2(K.reduce((a, k) => a + G[k].p, 0)), tct = K.reduce((a, k) => a + G[k].ct, 0), mx = Math.max(1, ...K.map(k => G[k].c));
    const Jx = Books.J(), led = pos(Jx, today()).stock;
    const h = kp([['Stones owned', L.length], ['Carats', tct.toFixed(2)], ['Value at cost', f0(tc)], ['Asking value', f0(tp)], ['Possible margin', pct(tp - tc, tp)]])
      + (Math.abs(led - tc) > 1 ? `<div class="card"><p class="m">⚠ The stock ledger shows ${f0(led)}; the stones list adds up to ${f0(tc)}. A stone's cost was probably changed after it was bought. Open Books check for details.</p></div>` : '')
      + card('By stone type', T(['Type', '', '#Stones', '#Carats', '#Cost', '#Asking price', '#Margin', '#Out on memo / cutting'], K.map(k => { const g = G[k]; return tr([e(k), bar(g.c, mx), String(g.n), g.ct.toFixed(2), r2(g.c), r2(g.p), pct(g.p - g.c, g.p), String(g.memo)]); }), tot(['Total', '', String(L.length), tct.toFixed(2), tc, tp, pct(tp - tc, tp), ''])));
    return { h, x: [['Type', 'Stones', 'Carats', 'Cost', 'Asking'], ...K.map(k => [k, G[k].n, r2(G[k].ct), r2(G[k].c), r2(G[k].p)]), ['Total', L.length, r2(tct), tc, tp]], asat: true };
  }
  function rRatios() {
    const p = per(), Jx = Books.J(), from = p.from || firstDate(), a = pl(Jx, p.from, p.to), o = pos(Jx, p.to), n = days(from, p.to);
    const R = [
      ['Gross margin', pct(a.gp, a.tSal), 'Of every Rs 100 of sales, this much is left after the cost of the stones.'],
      ['Net margin', pct(a.np, a.tSal), 'Of every Rs 100 of sales, this much is profit after all expenses.'],
      ['Expenses to sales', pct(a.exp, a.tSal), 'How much of your sales the running costs use up.'],
      ['Current ratio', o.cl + o.od ? (o.ca / (o.cl + o.od)).toFixed(2) : '–', 'Short-term assets for each rupee of short-term debts. Above 1.5 is comfortable.'],
      ['Quick ratio', o.cl + o.od ? ((o.ca - o.stock) / (o.cl + o.od)).toFixed(2) : '–', 'The same, without stock (stones can take time to sell). Above 1 is safe.'],
      ['Customer collection days', a.tSal ? Math.round(o.recv / a.tSal * n) + ' days' : '–', 'On average, how long customers take to pay.'],
      ['Supplier payment days', a.cogsT ? Math.round(o.cred / a.cogsT * n) + ' days' : '–', 'On average, how long you take to pay suppliers.'],
      ['Stock days', a.cogsT ? Math.round(o.stock / a.cogsT * n) + ' days' : '–', 'How long the stock you hold would last at the current selling pace.'],
      ['Stock turnover', o.stock ? (a.cogsT / o.stock).toFixed(2) + '×' : '–', 'How many times the stock was sold and replaced in the period.'],
      ['Debt to net worth', o.nw ? (o.liab / o.nw).toFixed(2) : '–', 'What you owe for every rupee you own outright.'],
      ['Cash cover for monthly expenses', a.exp ? (o.cash / (a.exp / n * 30)).toFixed(1) + ' months' : '–', 'How many months of expenses your cash and bank could pay.']
    ];
    return { h: `<div class="rc-grid">${R.map(x => `<div class="card rc-ratio"><small>${x[0]}</small><b>${x[1]}</b><p class="m">${x[2]}</p></div>`).join('')}</div><p class="m">Period: ${from} to ${p.to} (${n} days). Balances as at ${p.to}.</p>`, x: [['Ratio', 'Value', 'Meaning'], ...R] };
  }
  function rMonthly() {
    const Jx = Books.J(), t = today(), out = []; let y = +t.slice(0, 4), m = +t.slice(5, 7);
    for (let i = 0; i < 12; i++) { const fr = y + '-' + pad(m) + '-01', to = y + '-' + pad(m) + '-' + pad(new Date(y, m, 0).getDate()), a = pl(Jx, fr, to); out.unshift({ k: y + '-' + pad(m), s: a.tSal, gp: a.gp, ex: a.exp, np: a.np }); m--; if (!m) { m = 12; y--; } }
    const mx = Math.max(1, ...out.map(x => Math.max(x.s, Math.abs(x.np))));
    const T2 = k => r2(out.reduce((a, x) => a + x[k], 0));
    const h = card('Sales and net profit', `<div class="rc-cols two-s">${out.map(x => `<div title="${x.k}: sales ${f0(x.s)}, profit ${f0(x.np)}"><i style="height:${(x.s / mx * 100).toFixed(1)}%"></i><i class="p" style="height:${(Math.abs(x.np) / mx * 100).toFixed(1)}%;${x.np < 0 ? 'background:var(--r)' : ''}"></i><small>${x.k.slice(5)}/${x.k.slice(2, 4)}</small></div>`).join('')}</div><p class="m"><span class="rc-key"></span> Sales <span class="rc-key p"></span> Net profit</p>`)
      + card('Month by month', T(['Month', '#Sales', '#Gross profit', '#Margin', '#Expenses', '#Net profit'], out.map(x => tr([x.k, x.s, x.gp, pct(x.gp, x.s), x.ex, x.np])), tot(['12 months', T2('s'), T2('gp'), pct(T2('gp'), T2('s')), T2('ex'), T2('np')])));
    return { h, x: [['Month', 'Sales', 'Gross profit', 'Expenses', 'Net profit'], ...out.map(x => [x.k, x.s, x.gp, x.ex, x.np])], noper: true };
  }

  /* ---------- catalogue ---------- */
  const CATS = [
    ['fin', 'Financial statements', 'calc'], ['dues', 'Receivables and payables', 'wallet'], ['trade', 'Sales and purchases', 'receipt'], ['stock', 'Stock', 'gem'], ['books', 'Books of account', 'book'], ['ana', 'Analysis', 'bars'], ['chk', 'Checks and proofs', 'shield']
  ];
  const R = [
    { id: 'pl', c: 'fin', t: 'Profit & Loss', d: 'Income, cost of stones, expenses and profit, with last period beside it', fn: rPL },
    { id: 'bs', c: 'fin', t: 'Balance Sheet', d: 'Assets, liabilities and capital on any date', fn: rBS },
    { id: 'nw', c: 'fin', t: 'Net Worth', d: 'What you own minus what you owe, with a 12-month trend', fn: rNW },
    { id: 'tb', c: 'fin', t: 'Trial Balance', d: 'Every ledger balance; debits equal credits', page: 'tbal', asat: true },
    { id: 'cf', c: 'fin', t: 'Cash Flow', d: 'Where money came from and where it went', fn: rCash },
    { id: 'recv', c: 'dues', t: 'Receivables (who owes you)', d: 'Every customer balance with 30/60/90-day ageing', fn: rRecv },
    { id: 'pay', c: 'dues', t: 'Payables (who you owe)', d: 'Suppliers with ageing, investors, cheques issued, loans', fn: rPay },
    { id: 'sreg', c: 'trade', t: 'Sales register', d: 'Every invoice with paid, due and profit', fn: rSales },
    { id: 'preg', c: 'trade', t: 'Purchase register', d: 'Every purchase and cutting bill with paid and due', fn: rBuy },
    { id: 'exp', c: 'trade', t: 'Expenses by category', d: 'Where running costs go, largest first', fn: rExp },
    { id: 'cust', c: 'trade', t: 'Customers', d: 'Who buys most and who pays on time', page: 'customers', noper: true },
    { id: 'supp', c: 'trade', t: 'Suppliers', d: 'Supplier balances and history', page: 'suppliers', noper: true },
    { id: 'team', c: 'trade', t: 'Sales team', d: 'Sales, targets and commission by person', page: 'salesteam', noper: true },
    { id: 'stk', c: 'stock', t: 'Stock valuation', d: 'Stones owned by type at cost and asking price', fn: rStock },
    { id: 'age', c: 'stock', t: 'Stock ageing', d: 'Stones that have waited longest', page: 'ageing', noper: true },
    { id: 'ins', c: 'stock', t: 'Insurance valuation', d: 'Valuation schedule for insurers and banks', page: 'insurance', noper: true },
    { id: 'yld', c: 'stock', t: 'Cutting yield', d: 'Weight kept after cutting', page: 'yield', noper: true },
    { id: 'day', c: 'books', t: 'Day Book', d: 'Every voucher by date', page: 'daybook' },
    { id: 'mon', c: 'ana', t: 'Month by month', d: 'Sales, profit and expenses for the last 12 months', fn: rMonthly },
    { id: 'ratio', c: 'ana', t: 'Business ratios', d: 'Margins, collection days, stock days, liquidity', fn: rRatios },
    { id: 'prof', c: 'ana', t: 'Profit analysis', d: 'Profit by customer, supplier and stone', page: 'analytics', noper: true },
    { id: 'today', c: 'ana', t: 'Daily summary', d: 'Today in one page', page: 'daily', noper: true },
    { id: 'range', c: 'ana', t: 'Any date range', d: 'A summary for the dates you choose', page: 'period', noper: true },
    { id: 'ideas', c: 'ana', t: 'Buying and pricing ideas', d: 'What sells, what to buy, what to reprice', page: 'insights', noper: true },
    { id: 'bchk', c: 'chk', t: 'Books check', d: 'Proves the double-entry books agree with your records', page: 'acproof', noper: true },
    { id: 'rchk', c: 'chk', t: 'Records proof', d: 'Cash, stock and dues proved from the records', page: 'proof', noper: true }
  ];
  const can = r => !r.page || (typeof pages[r.page] == 'function' && (typeof pageOK != 'function' || pageOK(r.page)));
  let last = null;

  /* ---------- colourful analytics charts for the Reports home ---------- */
  const PAL = ['#8b5cf6', '#06b6d4', '#f472b6', '#34d399', '#fbbf24', '#60a5fa', '#fb7185', '#a3e635', '#c084fc', '#2dd4bf'];
  let gid = 0;
  function area(labels, series) {
    const W = 640, H = 220, pl = 46, pr = 10, pt = 14, pb = 26, n = labels.length, all = series.flatMap(x => x.v), mx = Math.max(1, ...all), mn = Math.min(0, ...all);
    const X = i => pl + (n > 1 ? i * (W - pl - pr) / (n - 1) : 0), Y = v => pt + (mx - v) / (mx - mn || 1) * (H - pt - pb);
    const path = v => v.map((y, i) => { if (!i) return `M${X(0)},${Y(y)}`; const x0 = X(i - 1), x1 = X(i), c = (x1 - x0) / 2; return `C${x0 + c},${Y(v[i - 1])} ${x1 - c},${Y(y)} ${x1},${Y(y)}`; }).join('');
    const ticks = [0, .25, .5, .75, 1].map(t => mn + (mx - mn) * t);
    const fmt = v => Math.abs(v) >= 1e6 ? (v / 1e6).toFixed(1) + 'M' : Math.abs(v) >= 1e3 ? Math.round(v / 1e3) + 'k' : Math.round(v);
    return `<svg viewBox="0 0 ${W} ${H}" role="img">${ticks.map(t => `<line x1="${pl}" x2="${W - pr}" y1="${Y(t)}" y2="${Y(t)}" stroke="currentColor" stroke-opacity=".08"/><text x="${pl - 6}" y="${Y(t) + 4}" text-anchor="end" font-size="10" fill="currentColor" fill-opacity=".5">${fmt(t)}</text>`).join('')}
      ${series.map((x, k) => { const id = 'ag' + (++gid); return `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${x.c}" stop-opacity=".45"/><stop offset="1" stop-color="${x.c}" stop-opacity="0"/></linearGradient></defs><path d="${path(x.v)}L${X(n - 1)},${Y(Math.max(mn, 0))}L${X(0)},${Y(Math.max(mn, 0))}Z" fill="url(#${id})"/><path d="${path(x.v)}" fill="none" stroke="${x.c}" stroke-width="2.6" stroke-linecap="round"/>${x.v.map((y, i) => `<circle cx="${X(i)}" cy="${Y(y)}" r="${i === n - 1 ? 4 : 0}" fill="${x.c}"><title>${labels[i]}: ${f0(y)}</title></circle>`).join('')}`; }).join('')}
      ${labels.map((l, i) => i % Math.ceil(n / 6) === 0 || i === n - 1 ? `<text x="${X(i)}" y="${H - 6}" text-anchor="middle" font-size="10" fill="currentColor" fill-opacity=".55">${l}</text>` : '').join('')}</svg>`;
  }
  function donut(items, center) {
    const L = items.filter(x => x.v > 0), T = L.reduce((a, x) => a + x.v, 0), R = 70, C = 2 * Math.PI * R; let off = 0;
    return `<svg viewBox="0 0 200 200" role="img"><circle cx="100" cy="100" r="${R}" fill="none" stroke="currentColor" stroke-opacity=".08" stroke-width="22"/>${T ? L.map((x, i) => { const len = x.v / T * C, s = `<circle cx="100" cy="100" r="${R}" fill="none" stroke="${PAL[i % PAL.length]}" stroke-width="22" stroke-dasharray="${Math.max(0, len - 2)} ${C}" stroke-dashoffset="${-off}" transform="rotate(-90 100 100)"><title>${e(x.n)}: ${f0(x.v)} (${(x.v / T * 100).toFixed(0)}%)</title></circle>`; off += len; return s; }).join('') : ''}<text x="100" y="96" text-anchor="middle" font-size="12" fill="currentColor" fill-opacity=".6">${center[0]}</text><text x="100" y="116" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">${center[1]}</text></svg>
      <div class="an-leg">${L.slice(0, 8).map((x, i) => `<span><i style="background:${PAL[i % PAL.length]}"></i>${e(x.n)} ${T ? Math.round(x.v / T * 100) + '%' : ''}</span>`).join('')}</div>`;
  }
  const short = n => Math.abs(n) >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : Math.abs(n) >= 1e3 ? (n / 1e3).toFixed(0) + 'k' : String(Math.round(n));
  function analytics() {
    try {
      const Jx = Books.J(), t = today(), M = []; let y = +t.slice(0, 4), m = +t.slice(5, 7);
      for (let i = 0; i < 12; i++) { const fr = y + '-' + pad(m) + '-01', to = y + '-' + pad(m) + '-' + pad(new Date(y, m, 0).getDate()), a = pl(Jx, fr, to); M.unshift({ k: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1], s: a.tSal, np: a.np }); m--; if (!m) { m = 12; y--; } }
      const o = pos(Jx, t), G = {};
      (D.stones || []).filter(z => ['In stock', 'Memo', 'Cutting'].includes(z.status)).forEach(z => G[z.type || 'Other'] = (G[z.type || 'Other'] || 0) + (+z.cost || 0));
      const st = Object.keys(G).map(k => ({ n: k, v: G[k] })).sort((a, b) => b.v - a.v);
      const mix = [{ n: 'Stock', v: o.stock }, { n: 'Cash & bank', v: Math.max(0, o.cash) }, { n: 'Customers owe', v: Math.max(0, o.recv) }, { n: 'Cheques in hand', v: o.pdc }, { n: 'Advances', v: o.adv }, { n: 'Fixed assets', v: o.fa }];
      return `<div class="an-grid"><div class="card an-card an-wide"><h3>Sales and net profit, last 12 months</h3>${area(M.map(x => x.k), [{ c: '#8b5cf6', v: M.map(x => x.s) }, { c: '#34d399', v: M.map(x => x.np) }])}<div class="an-leg"><span><i style="background:#8b5cf6"></i>Sales</span><span><i style="background:#34d399"></i>Net profit</span></div></div>
        <div class="card an-card"><h3>What you own</h3>${donut(mix, ['Total', short(o.assets)])}</div>
        <div class="card an-card"><h3>Stock by gem type</h3>${donut(st, ['At cost', short(st.reduce((a, x) => a + x.v, 0))])}</div></div>`;
    } catch (x) { console.warn('analytics', x); return ''; }
  }
  function home() {
    let k = []; try { const Jx = Books.J(), o = pos(Jx, today()), p = per(), a = pl(Jx, p.from, p.to); k = [['Net worth', f0(o.nw), o.nw < 0 ? 'bad' : 'ok', "RC.open('nw')"], ['Profit (' + (Books.rangeText()) + ')', f0(a.np), a.np < 0 ? 'bad' : 'ok', "RC.open('pl')"], ['Customers owe you', f0(o.recv), '', "RC.open('recv')"], ['You owe suppliers', f0(o.cred), '', "RC.open('pay')"], ['Cash and bank', f0(o.cash), o.cash < 0 ? 'bad' : '', "RC.open('cf')"], ['Stock at cost', f0(o.stock), '', "RC.open('stk')"]]; } catch (x) { }
    return `<h1>Reports</h1><div class="bar noprint">${Books.perBar()}<input id="rcq" class="rc-q" placeholder="Find a report…" autocomplete="off" oninput="RC.filter(this.value)"></div>${kp(k)}${analytics()}
      ${CATS.map(c => { const L = R.filter(r => r.c === c[0] && can(r)); return L.length ? `<section class="rc-cat" data-c="${c[0]}"><h3>${typeof ic == 'function' ? ic(c[2], 18) : ''} ${c[1]}</h3><div class="rc-cards">${L.map(r => `<button class="rc-card" data-s="${e((r.t + ' ' + r.d + ' ' + c[1]).toLowerCase())}" onclick="RC.open('${r.id}')"><b>${r.t}</b><small>${r.d}</small></button>`).join('')}</div></section>` : ''; }).join('')}
      <p class="m rc-none" style="display:none">No report matches. Try another word.</p>`;
  }
  function view(r) {
    let out;
    if (r.page) { out = { h: (pages[r.page]() || '').replace(/<h1>[\s\S]*?<\/h1>/, ''), x: null, noper: r.noper, asat: r.asat }; }
    else out = r.fn();
    last = { r, out };
    const i = R.indexOf(r), prev = R[i - 1], next = R[i + 1], showPer = !r.page && !out.noper;
    return `<div class="rc-head noprint"><button onclick="RC.open('')">← All reports</button><select onchange="RC.open(this.value)" aria-label="Report">${CATS.map(c => `<optgroup label="${c[1]}">${R.filter(x => x.c === c[0] && can(x)).map(x => `<option value="${x.id}" ${x === r ? 'selected' : ''}>${x.t}</option>`).join('')}</optgroup>`).join('')}</select></div>
      <h1>${r.t}</h1><div class="bar noprint">${showPer ? Books.perBar() + (out.asat ? `<span class="m">Balances as at ${per().to}</span>` : '') : ''}${r.page ? '' : `<button class="b1" onclick="RC.print()">Print / PDF</button><button onclick="RC.xls()">Excel</button>`}</div>
      ${out.note ? `<p class="m">${out.note}</p>` : ''}<div class="rc-body">${out.h}</div>
      <div class="rc-foot noprint">${prev && can(prev) ? `<button onclick="RC.open('${prev.id}')">← ${prev.t}</button>` : '<span></span>'}${next && can(next) ? `<button onclick="RC.open('${next.id}')">${next.t} →</button>` : ''}</div>`;
  }
  pages.reports = function () {
    const r = R.find(x => x.id === st.r && can(x));
    if (!r) return home();
    try { return view(r); } catch (x) { console.error(x); st.r = ''; return home() + `<p class="bad">That report could not be prepared: ${e(x.message || x)}</p>`; }
  };
  /* the old separate report pages now open here */
  pages.finrep = function () { st.r = 'pl'; return pages.reports(); };
  pages.recpay = function () { st.r = 'recv'; return pages.reports(); };
  pages.trends = function () { st.r = 'mon'; return pages.reports(); };
  /* shortcuts in the menu */
  [['rpl', 'pl'], ['rbs', 'bs'], ['rrecv', 'recv'], ['rpay', 'pay']].forEach(x => pages[x[0]] = function () { st.r = x[1]; return pages.reports(); });

  return {
    st, R, pl, pos,
    open(id) { st.r = id; try { sessionStorage.setItem('gem_rc', id); } catch (x) { } if (location.hash.slice(1) !== 'reports') location.hash = 'reports'; else go(); scrollTo(0, 0); },
    cmp(v) { st.cmp = v; go(); },
    filter(q) { q = (q || '').trim().toLowerCase(); let any = 0; document.querySelectorAll('.rc-card').forEach(b => { const s = !q || q.split(/\s+/).every(w => b.dataset.s.includes(w)); b.style.display = s ? '' : 'none'; if (s) any++; }); document.querySelectorAll('.rc-cat').forEach(c => c.style.display = [...c.querySelectorAll('.rc-card')].some(b => b.style.display !== 'none') ? '' : 'none'); const n = document.querySelector('.rc-none'); if (n) n.style.display = any ? 'none' : ''; },
    print() { if (last) Books.PRINT(last.r.t, last.out.h.replace(/<div class="bar noprint">[\s\S]*?<\/div>/g, '')); },
    xls() { if (!last) return; const x = last.out.x || [[last.r.t]]; Books.XLS(last.r.t.toLowerCase().replace(/[^a-z0-9]+/g, '-'), x); }
  };
})();
window.RC = RC;
