// dash.js — لوحة نظرة عامة على النشاط (قراءة فقط، أرقام حقيقية من الدفتر)
'use strict';
const DN = (v) => { const s = (Number(v) || 0).toLocaleString('en-EG', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); return s.startsWith('-') ? '\u200E' + s : s; };
// النسبة بالسالب: الإشارة قبل الرقم مش بعده
const DPCT = (v) => { const n = Number(v) || 0; return (n < 0 ? '\u200E-' : '') + Math.abs(n) + '%'; };
const DSHORT = (v) => {
  const n = Math.abs(Number(v) || 0);
  if (n >= 1000000) return DN(v / 1000000).replace(/\.00$/, '') + 'M';
  if (n >= 1000) return DN(v / 1000).replace(/\.00$/, '') + 'K';
  return DN(v);
};
const MONTH_AR = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const MONTH_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MON = () => ((window.I18N && I18N.lang === 'en') ? MONTH_EN : MONTH_AR);

VIEWS.acc_dash = async () => {
  const y = new Date().getFullYear();
  const from = y + '-01-01', to = todayStr();
  // آخر 6 شهور: إيرادات ومصروفات (تكلفة + مصروفات) من نفس قائمة الدخل
  const mlist = [];
  { const n0 = new Date(); for (let k = 5; k >= 0; k--) { const d = new Date(n0.getFullYear(), n0.getMonth() - k, 1); const e = new Date(d.getFullYear(), d.getMonth() + 1, 0); const f2 = (x) => x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); mlist.push({ label: MON()[d.getMonth()], from: f2(d), to: f2(e) }); } }
  // الأدوار اللي مسموح لها بالقوائم المالية بس (المخزنجي مش منهم) — من غير ما نعمل طلبات هترجع 403
  const canFin = companySectionEnabled('financials') && ['admin', 'accountant'].includes(((typeof state !== 'undefined' && state.me) || {}).role || '') && (typeof screenAllowed !== 'function' || screenAllowed('acc_fs_income'));
  // v1116: سلسلة الشهور بنداء واحد (بدل 6 حسابات كاملة لقائمة الدخل) — نفس الأرقام بالظبط
  const mfs = canFin ? await api('/api/acc/fs-series?months=' + mlist.map((m) => m.from.slice(0, 7)).join(','))
    .then((r) => mlist.map((m, i) => { const x = ((r && r.months) || [])[i] || {}; return { rev: Number(x.revenue) || 0, exp: (Number(x.cogs_total) || 0) + (Number(x.expenses_total) || 0) }; }))
    .catch(() => mlist.map(() => ({ rev: 0, exp: 0 }))) : mlist.map(() => ({ rev: 0, exp: 0 }));
  const [fs, invsS, invsP, cust, supp, val] = await Promise.all([
    canFin ? api(`/api/acc/fs?from=${from}&to=${to}&st=income`).catch(() => null) : Promise.resolve(null),
    api('/api/acc/invoices').catch(() => []),
    api('/api/acc/invoices?kind=purchase').catch(() => []), // v1050: فواتير الشراء مسار تاني — العدّاد كان صفر دايمًا
    api('/api/acc/parties?kind=customer').catch(() => []),
    api('/api/acc/parties?kind=supplier').catch(() => []),
    canFin ? api('/api/acc/valuation').catch(() => null) : Promise.resolve(null),
  ]);
  const inc = (fs && fs.income) || { revenue: 0, cogs_total: 0, gross: 0, expenses_total: 0, profit: 0 };
  const pos = (fs && fs.position) || { total_assets: 0, total_liabilities: 0, total_equity: 0 };
  const margin = inc.revenue ? Math.round((inc.profit / inc.revenue) * 100) : 0;

  const invs = [...(invsS || []), ...(invsP || [])]; // v1050: مبيعات + مشتريات في قايمة واحدة
  const live = invs.filter((i) => i.status === 'posted');
  const sales = live.filter((i) => (i.kind || 'sale') === 'sale');
  const purch = live.filter((i) => i.kind === 'purchase');
  // المردود بيتعدّ حتى لو مسودة (المستند موجود) — الملغي بس هو اللي مش بيتعدّ
  const rets = invs.filter((i) => (i.kind === 'return' || i.kind === 'preturn') && !['void', 'cancelled'].includes(String(i.status)));
  const sumK = (a, k) => a.reduce((t, x) => t + (Number(x[k]) || 0), 0);

  // سلسلة آخر 12 شهر من الفواتير المسجّلة
  const series = [];
  const now = new Date();
  for (let k = 11; k >= 0; k--) {
    const d = new Date(now.getFullYear(), now.getMonth() - k, 1);
    const key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
    const s = sales.filter((i) => String(i.date).slice(0, 7) === key);
    series.push({ key, label: MON()[d.getMonth()], v: sumK(s, 'total'), n: s.length });
  }
  const maxS = Math.max(1, ...series.map((x) => x.v));

  // توزيع بنود قائمة الدخل (البند بيرجع كقايمة حسابات بالحركة)
  const sumArr = (a) => (a || []).reduce((t, x) => t + (Number(x.amount) || 0), 0);
  const cls = [
    ['تكلفة المبيعات', inc.cogs_total || 0],
    ['مصروفات إدارية', sumArr(inc.exp_admin)],
    ['مصروفات بيعية', sumArr(inc.exp_selling)],
    ['مصروفات أخرى', sumArr(inc.exp_other) + sumArr(inc.fin_cost)],
  ].filter((x) => x[1] > 0);
  const clsTot = cls.reduce((t, x) => t + x[1], 0) || 1;

  // دونات توزيع التكاليف والمصروفات (٤ فئات) — من بنود قائمة الدخل الحقيقية
  const DON = ['#0d5c63', '#12868f', '#7fc0c4', '#e8a33d'];
  const DR = 52, DC = 2 * Math.PI * DR;
  let dAcc = 0;
  const donutSvg = cls.length ? `<svg viewBox="0 0 140 140" width="150" height="150" aria-hidden="true">${cls.map(([n, v], i) => { const len = (v / clsTot) * DC; const off = dAcc; dAcc += len; return `<circle cx="70" cy="70" r="${DR}" fill="none" stroke="${DON[i % DON.length]}" stroke-width="20" stroke-dasharray="${Math.max(0.5, len - 2)} ${DC}" stroke-dashoffset="${-off}" transform="rotate(-90 70 70)"/>`; }).join('')}<text x="70" y="68" text-anchor="middle" font-size="16" font-weight="700" fill="#12292d" style="font-family:Inter,Cairo">${DSHORT(clsTot)}</text><text x="70" y="86" text-anchor="middle" font-size="10" fill="#6b8286" style="font-family:Cairo">إجمالي التكاليف</text></svg>` : '';
  // خط مصغّر جوه كارت المؤشر — من سلسلة حقيقية بس
  const miniSvg = (vals) => { const mxv = Math.max(1, ...vals); const W2 = 72, H2 = 22; const pts = vals.map((x, i) => ((i / Math.max(1, vals.length - 1)) * W2).toFixed(1) + ',' + (H2 - 2 - (Math.max(0, x) / mxv) * (H2 - 4)).toFixed(1)).join(' '); return `<svg class="ksp" viewBox="0 0 ${W2} ${H2}" width="${W2}" height="${H2}" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="#12868f" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`; };
  const rseries = series.map((x) => sumK(rets.filter((i) => String(i.date).slice(0, 7) === x.key), 'total'));
  // تحية الصباح/المساء (موبايل)
  const hrNow = new Date().getHours();
  const myName = (state.me && (state.me.full_name || state.me.name)) || '';
  const coNm = (state.settings && state.settings.company_name) || '';
  // تحية عربية فصيحة: باسم المستخدم، ولو غير متاح باسم الشركة، ولو الاتنين غير متاحين تحية عامة
  const greetTxt = myName ? ((hrNow < 12 ? 'صباح الخير' : 'مساء الخير') + ' يا أستاذ ' + esc(myName))
    : ('أهلًا بك' + (coNm ? ' في ' + esc(coNm) : ''));

  const custBal = cust.reduce((t, c) => t + Math.max(0, Number(c.balance) || 0), 0);
  // v758: رقمين منفصلين بتعريف واحد مع شاشة العملاء: مدينون 1201 ودفعات مقدمة 2402
  const arDebt = cust.reduce((t, c) => t + (Number(c.ledger_balance) || 0), 0);
  const advCust = cust.reduce((t, c) => t + (Number(c.advance_balance) || 0), 0);
  const suppBal = supp.reduce((t, c) => t + Math.max(0, Number(c.balance) || 0), 0);
  // سياق الكروت — كله من نفس أرقام الصفحة، مفيش أي رقم مخترع
  const posCust = cust.filter((c) => Number(c.balance) > 0.005).sort((a, b) => Number(b.balance) - Number(a.balance));
  const posSupp = supp.filter((c) => Number(c.balance) > 0.005).sort((a, b) => Number(b.balance) - Number(a.balance));
  const topCust = posCust[0] || null, topSupp = posSupp[0] || null;
  const salesTot = sumK(sales, 'total'), retsTot = sumK(rets, 'total');
  const retsPct = salesTot ? Math.round((retsTot / salesTot) * 100) : 0;
  const avgInv = sales.length ? salesTot / sales.length : 0;
  const withData = mfs.map((x, i) => ({ ...x, label: (mlist[i] || {}).label || '' })).filter((x) => x.rev || x.exp);
  const lastM = withData[withData.length - 1] || null, prevM = withData[withData.length - 2] || null;
  const dRev = lastM && prevM && prevM.rev ? Math.round(((lastM.rev - prevM.rev) / prevM.rev) * 100) : null;
  const share = (v, t) => (t ? Math.max(0, Math.min(100, Math.round((v / t) * 100))) : 0);
  const invVal = val ? val.total_value : 0;
  const cash = ((pos.current_assets || []).find((a) => a.fs === 'ca_cash') || {}).amount || 0;

  const latest = live.slice().sort((a, b) => String(b.date).localeCompare(String(a.date)) || b.id - a.id).slice(0, 5);
  const stChip = (s) => s === 'void' ? '<span class="chip gold">ملغاة</span>' : '<span class="chip mint">مرحّل</span>';

  const rowsHtml = latest.map((i) => `
    <tr>
      <td><a href="#/acc_invoice?id=${i.id}">${esc(i.number)}</a></td>
      <td>${esc(i.party_name || '')}</td>
      <td class="num dnum">${i.date}</td>
      <td class="num dnum"><b>${DN(i.total)}</b></td>
      <td>${stChip(i.status)}</td>
    </tr>`).join('') || '<tr><td colspan="5" class="muted">لا توجد فواتير بعد</td></tr>';

  // حلقة هامش الربح
  const R = 52, C = 2 * Math.PI * R, mp = Math.max(0, Math.min(100, margin));
  const ringSvg = `<svg viewBox="0 0 140 140" width="150" height="150" aria-hidden="true"><circle cx="70" cy="70" r="${R}" fill="none" stroke="#e9f1f2" stroke-width="13"/><circle cx="70" cy="70" r="${R}" fill="none" stroke="#12868f" stroke-width="13" stroke-linecap="round" stroke-dasharray="${(C * mp) / 100} ${C}" transform="rotate(-90 70 70)"/><circle cx="70" cy="18" r="5" fill="#e8a33d" transform="rotate(${(mp / 100) * 360} 70 70)"/><text x="70" y="76" text-anchor="middle" font-size="26" font-weight="700" fill="#12292d" style="font-family:Inter,Cairo">${DPCT(margin)}</text><text x="70" y="94" text-anchor="middle" font-size="10" fill="#6b8286">هامش الربح</text></svg>`;
  // رسم خطي إيرادات/مصروفات
  const LW = 520, LH = 170, PX = 26, PY = 16;
  const mx = Math.max(1, ...mfs.map((x) => Math.max(x.rev, x.exp)));
  const px = (i) => PX + (i * (LW - 2 * PX)) / (mlist.length - 1);
  const py = (v) => LH - PY - (v / mx) * (LH - 2 * PY);
  const path = (k) => mfs.map((x, i) => (i ? 'L' : 'M') + px(i).toFixed(1) + ' ' + py(x[k]).toFixed(1)).join(' ');
  const area = path('rev') + ` L${px(mlist.length - 1)} ${LH - PY} L${px(0)} ${LH - PY} Z`;
  const anyData = mfs.some((x) => x.rev || x.exp);
  const lineSvg = `<svg viewBox="0 0 ${LW} ${LH + 20}" width="100%" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><defs><linearGradient id="la" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#12868f" stop-opacity=".22"/><stop offset="1" stop-color="#12868f" stop-opacity="0"/></linearGradient></defs>${[0, 1, 2].map((g) => `<line x1="${PX}" x2="${LW - PX}" y1="${PY + (g * (LH - 2 * PY)) / 2}" y2="${PY + (g * (LH - 2 * PY)) / 2}" stroke="#eef4f4"/>`).join('')}${anyData ? `<path d="${area}" fill="url(#la)"/><path d="${path('rev')}" fill="none" stroke="#0d5c63" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><path d="${path('exp')}" fill="none" stroke="#e8a33d" stroke-width="2.2" stroke-dasharray="5 5" stroke-linecap="round"/>${mfs.map((x, i) => `<circle cx="${px(i)}" cy="${py(x.rev)}" r="3.2" fill="#fff" stroke="#0d5c63" stroke-width="2"/>`).join('')}` : ''}${mlist.map((m, i) => `<text x="${px(i)}" y="${LH + 12}" text-anchor="middle" font-size="11" fill="#6b8286" style="font-family:Cairo">${m.label}</text>`).join('')}</svg>`;
  const balOk = pos.balanced !== false;
  // ===== v568: البديهيات — كاش وعملاء وموردين ومبيعات وربح وضرايب وآخر الحركات =====
  const allAcc = await api('/api/acc/accounts').catch(() => []);
  const leaves = (allAcc || []).filter((a) => !a.is_group);
  const sumPref = (re) => leaves.filter((a) => re.test(String(a.code || ''))).reduce((t, a) => t + (Number(a.balance) || 0), 0);
  const cashAccs = leaves.filter((a) => /^110[123]/.test(String(a.code || '')));
  const cashTot = cashAccs.reduce((t, a) => t + (Number(a.balance) || 0), 0);
  const arTot = sumPref(/^1201/), apTot = sumPref(/^2101/);
  const vatOut = sumPref(/^2201/), vatIn = sumPref(/^1401/), vatDue = Math.round((vatOut - vatIn) * 100) / 100;
  const mStart = todayStr().slice(0, 8) + '01';
  const mfsNow = canFin ? await api('/api/acc/fs?from=' + mStart + '&to=' + todayStr() + '&st=income').catch(() => null) : null;
  const mInc = (mfsNow && mfsNow.income) || { revenue: 0, profit: 0 };
  const inMonth = (d) => String(d || '').slice(0, 7) === todayStr().slice(0, 7);
  const postedInv = (invs || []).filter((i) => i.status === 'posted');
  // v668: مبيعات ومشتريات الشهر صافي من ض.ق.م — نفس أساس قائمة الدخل (كان شامل الضريبة فبيخبط مع صافي الربح)
  const netOf = (i) => { const sub = Number(i.subtotal); return Number.isFinite(sub) && sub ? sub : Math.round(((Number(i.total) || 0) - (Number(i.vat_total) || 0)) * 100) / 100; };
  const mSales = postedInv.filter((i) => (i.kind || 'sale') === 'sale' && inMonth(i.date)).reduce((t, i) => t + netOf(i), 0);
  const mPurch = postedInv.filter((i) => i.kind === 'purchase' && inMonth(i.date)).reduce((t, i) => t + netOf(i), 0);
  const unpaid = postedInv.filter((i) => (i.kind || 'sale') === 'sale' && (Number(i.total) || 0) - (Number(i.paid) || 0) > 0.009);
  const unpaidTot = unpaid.reduce((t, i) => t + ((Number(i.total) || 0) - (Number(i.paid) || 0)), 0);
  const lastJ = (await api('/api/acc/journal?from=' + from + '&to=' + todayStr()).catch(() => []) || []).slice(-6).reverse();
  const tile = (href, lbl, val, sub, tone) => '<a class="bd-tile" href="' + href + '"><span class="bd-l">' + lbl + '</span><span class="bd-v ' + (tone || '') + '">' + val + '</span>' + (sub ? '<span class="bd-s">' + sub + '</span>' : '') + '</a>';
  const cashDetail = cashAccs.filter((a) => Number(a.balance)).slice(0, 6).map((a) => '<span class="bd-s" style="display:flex;justify-content:space-between;gap:8px"><span>' + esc(a.code) + ' ' + esc(a.name) + '</span><b>' + DN(a.balance) + '</b></span>').join('');
  const lastJHtml = lastJ.length ? lastJ.map((j) => '<span class="bd-s" style="display:flex;justify-content:space-between;gap:8px"><span>' + esc(j.date) + ' · ' + esc(j.number) + ' · ' + esc(String(j.memo || '').slice(0, 26)) + '</span></span>').join('') : '<span class="bd-s">لا توجد حركات في الفترة</span>';
  const basicCard = (section, markup) => companySectionEnabled(section) ? markup : '';
  const basics = '<div class="bd-grid">'
    + basicCard('treasury', '<div class="bd-card"><div class="bd-h">النقدية والبنوك</div>' + tile('#/acc_treasury', 'إجمالي النقدية والبنوك', DN(cashTot) + ' ج.م', '', 'mint') + (cashDetail || '<span class="bd-s">لا توجد أرصدة على الخزائن والبنوك</span>') + '</div>')
    + '<div class="bd-card"><div class="bd-h">ملخص الشهر الحالي</div>' + basicCard('sales', tile('#/acc_sales', 'إجمالي المبيعات (صافي)', DN(mSales), 'فواتير الشهر بدون ض.ق.م')) + basicCard('purchases', tile('#/acc_purchases', 'إجمالي المشتريات (صافي)', DN(mPurch), 'فواتير الشهر بدون ض.ق.م')) + basicCard('financials', tile('#/acc_fs_income', 'صافي الربح', DN(mInc.profit), 'من قائمة الدخل — صافي', Number(mInc.profit) >= 0 ? 'mint' : 'red')) + '</div>'
    + basicCard('reports', '<div class="bd-card"><div class="bd-h">الضرائب المستحقة</div>' + tile('#/acc_vat', 'ضريبة القيمة المضافة المستحقة', DN(vatDue) + ' ج.م', 'المخرجات ' + DN(vatOut) + ' − المدخلات ' + DN(vatIn), vatDue >= 0 ? 'gold' : 'mint') + '</div>')
    + basicCard('sales', '<div class="bd-card"><div class="bd-h">فواتير غير محصّلة</div>' + tile('#/acc_rep_aging', unpaid.length + ' فاتورة', DN(unpaidTot) + ' ج.م', 'إجمالي المتبقي للتحصيل') + '</div>')
    + basicCard('settlements', '<div class="bd-card"><div class="bd-h">آخر الحركات</div><a class="bd-tile" href="#/acc_journal">' + lastJHtml + '</a></div>')
    + '</div>';
  // Disabled sections return 403, not zero balances. Do not show missing widgets as zero.
  const hiddenWidget = (...sections) => sections.every(companySectionEnabled) ? '' : 'hidden';
  render('acc_dash', `
  <div class="greet"><div class="g1">${greetTxt}</div><div class="g2">كل الحسابات محدّثة الآن</div></div>
  <div class="page-head" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">
    <div><h2 class="page-title">الرئيسية</h2><p class="muted">نظرة مالية على الشركة · ملخص النشاط من ${from} إلى ${to}</p></div>
    <div class="chip-row" style="margin:0">
      <a class="chip on" href="#/acc_dash">هذه السنة</a>
      <a class="chip" href="#/acc_sales" ${hiddenWidget('sales')}>الفواتير</a>
      <a class="chip" href="#/acc_trial" ${hiddenWidget('reports')}>ميزان المراجعة</a>
    </div>
  </div>

  <div class="dash-hero" ${hiddenWidget('financials')}>
    <div class="dh-top">
      <div>
        <div class="dh-title">صافي الربح (من بداية السنة)</div>
        <div class="dh-big dnum">${DN(inc.profit)} <small style="font-size:16px;font-weight:600;opacity:.8">ج.م</small></div>
        <div class="dh-sub">إيرادات ${DN(inc.revenue)} · تكلفة ${DN(inc.cogs_total)} · مصروفات ${DN(inc.expenses_total)}</div>
      </div>
      <div style="text-align:left;min-width:190px">
        <div class="dh-pill">هامش الربح ${DPCT(margin)}</div>
        <div class="hbar"><i style="width:${Math.max(0, Math.min(100, margin))}%"></i></div>
        ${dRev === null ? '' : `<div class="dh-sub" style="margin-top:8px">إيراد ${lastM.label} ${dRev >= 0 ? 'أعلى' : 'أقل'} من ${prevM.label} بـ ${Math.abs(dRev)}%</div>`}
        <div class="dh-chips"><span>${sales.length} فاتورة بيع</span><span>${purch.length} فاتورة شراء</span><span>${rets.length} مردود</span></div>
      </div>
    </div>
  </div>

  <div class="kpis">
    <div class="kpi" ${hiddenWidget('sales')}>
      <div class="kh"><span class="kl">إجمالي المبيعات (شامل ض.ق.م)</span><i class="ic">₤</i></div>
      <div class="kn dnum">${DN(salesTot)}</div>
      <div class="kc"><span>${sales.length} فاتورة</span> · <span>متوسط الفاتورة ${DN(avgInv)}</span></div>
      <div class="kfoot">${miniSvg(series.map((x) => x.v))}<span class="ksub">آخر ١٢ شهر</span></div>
    </div>
    <div class="kpi" ${hiddenWidget('sales')}>
      <div class="kh"><span class="kl">المردودات</span><i class="ic">↺</i></div>
      <div class="kn dnum">${DN(retsTot)}</div>
      <div class="kc"><span>${rets.length} مردود</span> · <span>${retsPct}% من المبيعات</span></div>
      <div class="kfoot">${miniSvg(rseries)}<span class="ksub">آخر ١٢ شهر</span></div>
    </div>
    <div class="kpi" ${hiddenWidget('customers')}>
      <div class="kh"><span class="kl">مدينون (1201) / دفعات مقدمة (2402)</span><i class="ic">▤</i></div>
      <div class="kn dnum">${DN(arDebt)}</div>
      <div class="kc"><span>دفعات مقدمة: ${DN(advCust)}</span> · <span>صافي مديونية العملاء = 1201 + 2402: ${DN(arDebt - advCust)}</span></div>
      <div class="kc"><span>${posCust.length} عميل عليهم رصيد</span>${topCust ? ' · <span>أكبر مدين: ' + esc(topCust.name) + '</span>' : ''}</div>
      <div class="kfoot">${topCust ? `<div class="kbar"><i style="width:${share(Number(topCust.balance), custBal)}%"></i></div><span class="ksub">أكبر مدين ${share(Number(topCust.balance), custBal)}% من الإجمالي</span>` : '<span class="ksub">لا توجد أرصدة مفتوحة</span>'}</div>
    </div>
    <div class="kpi" ${hiddenWidget('suppliers')}>
      <div class="kh"><span class="kl">مستحق للموردين</span><i class="ic">▥</i></div>
      <div class="kn dnum">${DN(suppBal)}</div>
      <div class="kc"><span>${posSupp.length} مورد لهم رصيد</span>${topSupp ? ' · <span>أكبر مستحق: ' + esc(topSupp.name) + '</span>' : ''}</div>
      <div class="kfoot">${topSupp ? `<div class="kbar gold"><i style="width:${share(Number(topSupp.balance), suppBal)}%"></i></div><span class="ksub">أكبر مستحق ${share(Number(topSupp.balance), suppBal)}% من الإجمالي</span>` : '<span class="ksub">لا توجد أرصدة مفتوحة</span>'}</div>
    </div>
  </div>

  ${basics}

  <div class="dash-grid" style="margin-bottom:16px">
    <div class="dcard" ${hiddenWidget('financials')}>
      <h3>الإيرادات والمصروفات</h3>
      <div class="dc-sub">آخر 6 شهور من قائمة الدخل</div>
      ${anyData ? lineSvg : '<p class="muted" style="padding:30px 0;text-align:center">لا توجد حركة في آخر 6 شهور</p>'}
      <div class="lrow" style="border:none;padding-bottom:0"><span class="lname"><b class="dot" style="background:#0d5c63"></b> إيرادات</span><span class="lname"><b class="dot" style="background:#e8a33d"></b> مصروفات</span></div>
    </div>
    <div class="dcard" style="text-align:center" ${hiddenWidget('financials')}>
      <h3 style="text-align:right">هامش الربح</h3>
      <div class="dc-sub" style="text-align:right">صافي الربح ÷ الإيرادات (من بداية السنة)</div>
      ${ringSvg}
      <div class="lrow"><span class="lname">صافي الربح</span><span class="lval dnum">${DN(inc.profit)}</span></div>
      <div class="lrow"><span class="lname">الإيرادات (بدون ض.ق.م)</span><span class="lval dnum">${DN(inc.revenue)}</span></div>
    </div>
  </div>

  <div class="dash-grid" style="margin-bottom:16px">
    <div class="dcard" ${hiddenWidget('sales')}>
      <h3>المبيعات آخر 12 شهر</h3>
      <div class="dc-sub">إجمالي الفواتير المسجّلة في كل شهر</div>
      <div class="spark">${series.map((x) => `<i class="${x.v === maxS && x.v > 0 ? 'hot' : ''}" style="height:${Math.max(3, (x.v / maxS) * 56)}px" title="${x.label}: ${DN(x.v)}"></i>`).join('')}</div>
      <div style="display:flex;gap:5px;margin-top:6px">${series.map((x) => `<span style="flex:1;text-align:center;font-size:10px;color:var(--muted)">${x.label.slice(0, 3)}</span>`).join('')}</div>
      <div class="lrow" style="border:none;padding-top:12px"><span class="lname">أعلى شهر</span><span class="lval dnum">${DN(maxS === 1 && !series.some((x) => x.v) ? 0 : maxS)}</span></div>
    </div>
    <div class="dcard" ${hiddenWidget('financials')}>
      <h3>توزيع التكاليف والمصروفات</h3>
      <div class="dc-sub">من قائمة الدخل للفترة</div>
      ${cls.length ? `<div class="donut">${donutSvg}<div class="dlg">${cls.map(([n, v], i) => `<div class="drow"><i style="background:${DON[i % DON.length]}"></i><span class="dn2">${esc(n)}</span><span class="dv dnum">${DN(v)}</span><span class="dp">${Math.round((v / clsTot) * 100)}%</span></div>`).join('')}</div></div>` : '<p class="muted">لا توجد مصروفات مسجّلة في الفترة</p>'}
    </div>
  </div>

  <div class="dash-grid-2" style="margin-bottom:16px">
    <div class="dcard" ${hiddenWidget('sales')}>
      <h3>أحدث الفواتير</h3>
      <div class="dc-sub">آخر ${latest.length} مستند مسجّل</div>
      <div class="table-wrap" style="max-height:none"><table class="grid"><thead><tr><th>الرقم</th><th>العميل</th><th>التاريخ</th><th>الإجمالي</th><th>الحالة</th></tr></thead><tbody>${rowsHtml}</tbody></table></div>
    </div>
    <div class="dcard" ${hiddenWidget('financials')}>
      <h3>المركز المالي</h3>
      <div class="dc-sub">أرصدة ختامية من الدفتر</div>
      <div class="lrow"><span class="lname">إجمالي الأصول</span><span class="lval dnum">${DN(pos.total_assets)}</span></div>
      <div class="lrow"><span class="lname">إجمالي الخصوم</span><span class="lval dnum">${DN(pos.total_liabilities)}</span></div>
      <div class="lrow"><span class="lname">حقوق الملكية</span><span class="lval dnum">${DN(pos.total_equity)}</span></div>
      <div class="lrow"><span class="lname">قيمة المخزون</span><span class="lval dnum">${DN(invVal)}</span></div>
      <div class="lrow"><span class="lname">النقدية والبنوك</span><span class="lval dnum">${DN(cash)}</span></div>
      <div style="margin-top:12px" class="chip-row"><span class="chip ${balOk ? 'mint' : 'gold'}">${balOk ? '✓ الميزان متوازن' : '! الميزان مش متوازن'}</span></div>
    </div>
  </div>`);
};
