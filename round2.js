// round2.js — تحسينات الشكل فقط (قراءة وعرض، مفيش كتابة بيانات)
'use strict';
(function () {
  // ---------- أيقونات SVG ثابتة للقائمة ----------
  const S = (d) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const IC = {
    home: S('<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>'),
    users: S('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><circle cx="17.5" cy="9" r="2.6"/><path d="M17 14.2c2.6.3 4.5 2.2 4.5 5.3"/>'),
    receipt: S('<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>'),
    box: S('<path d="M3 7.5L12 3l9 4.5v9L12 21l-9-4.5z"/><path d="M3 7.5l9 4.5 9-4.5M12 12v9"/>'),
    store: S('<path d="M3 9l1.5-5h15L21 9"/><path d="M4 9v11h16V9"/><path d="M9 20v-6h6v6"/>'),
    tag: S('<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.3"/>'),
    wallet: S('<path d="M3 7a2 2 0 012-2h13v4"/><path d="M3 7v11a2 2 0 002 2h15V9H5a2 2 0 01-2-2z"/><circle cx="16.5" cy="14.5" r="1.2"/>'),
    chart: S('<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>'),
    user: S('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>'),
    gear: S('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.9l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.9-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.9.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.9 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.9l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.9.3h0a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.9-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.9v0a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/>'),
    building: S('<rect x="5" y="3" width="14" height="18" rx="1.5"/><path d="M9 7h2M13 7h2M9 11h2M13 11h2M9 15h2M13 15h2"/>'),
    more: S('<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>'),
    inv: S('<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h7"/>'),
    cust: S('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><path d="M17 6v6M14 9h6"/>'),
    clock: S('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  };
  window.SANAD_ICONS = IC;
  const byTitle = { '': IC.home, 'الموارد البشرية': IC.users, 'المبيعات': IC.receipt, 'المشتريات': IC.box, 'المخازن': IC.store, 'المنتجات والتكاليف': IC.tag, 'المحاسبة': IC.wallet, 'التقارير': IC.chart, 'حسابي': IC.user, 'الإدارة': IC.gear };
  try { NAV.forEach((n) => { n[1] = byTitle[n[0]] || (n[2][0][1][0] === 'platform' ? IC.building : IC.home); }); } catch (e) {}

  // ---------- أدوات ----------
  const N = (v) => (Number(v) || 0).toLocaleString('en-EG', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const EE = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // المبلغ بالحروف (جنيه مصري)
  const ONES = ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة', 'عشرة', 'أحد عشر', 'اثنا عشر', 'ثلاثة عشر', 'أربعة عشر', 'خمسة عشر', 'ستة عشر', 'سبعة عشر', 'ثمانية عشر', 'تسعة عشر'];
  const TENS = ['', '', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
  const HUND = ['', 'مائة', 'مائتان', 'ثلاثمائة', 'أربعمائة', 'خمسمائة', 'ستمائة', 'سبعمائة', 'ثمانمائة', 'تسعمائة'];
  function below1000(n) {
    const parts = [];
    const h = Math.floor(n / 100), r = n % 100;
    if (h) parts.push(HUND[h]);
    if (r) { if (r < 20) parts.push(ONES[r]); else { const o = r % 10, t = Math.floor(r / 10); parts.push(o ? ONES[o] + ' و' + TENS[t] : TENS[t]); } }
    return parts.join(' و');
  }
  function words(n) {
    n = Math.floor(n);
    if (n === 0) return 'صفر';
    const scales = [[1e9, 'مليار', 'ملياران', 'مليارات'], [1e6, 'مليون', 'مليونان', 'ملايين'], [1e3, 'ألف', 'ألفان', 'آلاف']];
    const out = [];
    for (const [v, one, two, many] of scales) {
      const q = Math.floor(n / v); n %= v;
      if (!q) continue;
      if (q === 1) out.push(one); else if (q === 2) out.push(two); else if (q <= 10) out.push(below1000(q) + ' ' + many); else out.push(below1000(q) + ' ' + one);
    }
    if (n) out.push(below1000(n));
    return out.join(' و');
  }
  // المبلغ بالحروف بالإنجليزي (لما الواجهة إنجليزي)
  const EN_ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
  const EN_TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
  function below1000EN(n) {
    const parts = [];
    const h = Math.floor(n / 100), r = n % 100;
    if (h) parts.push(EN_ONES[h] + ' hundred');
    if (r) parts.push(r < 20 ? EN_ONES[r] : (r % 10 ? EN_TENS[Math.floor(r / 10)] + '-' + EN_ONES[r % 10] : EN_TENS[Math.floor(r / 10)]));
    return parts.join(' ');
  }
  function wordsEN(n) {
    n = Math.floor(n);
    if (n === 0) return 'zero';
    const scales = [[1e9, 'billion'], [1e6, 'million'], [1e3, 'thousand']];
    const out = [];
    for (const [v, name] of scales) {
      const q = Math.floor(n / v); n %= v;
      if (q) out.push(below1000EN(q) + ' ' + name);
    }
    if (n) out.push(below1000EN(n));
    return out.join(' ');
  }
  function isEN() { return !!(window.I18N && window.I18N.lang === 'en'); }
  function egpWords(amount) {
    const a = Math.round((Number(amount) || 0) * 100) / 100;
    if (a <= 0) return '';
    const g = Math.floor(a), p = Math.round((a - g) * 100);
    if (isEN()) {
      let e = wordsEN(g) + ' Egyptian Pounds';
      if (p) e += ' and ' + wordsEN(p) + ' Piastres';
      return e + ' only';
    }
    let s = words(g) + ' جنيه مصري';
    if (p) s += ' و' + words(p) + ' قرش';
    return s + ' فقط لا غير';
  }
  window.egpWords = egpWords;

  // ---------- شريط التنقل السفلي ----------
  function bottomItems() {
    const r = (state.me && state.me.role) || '';
    if (['admin', 'accountant'].includes(r)) return [['acc_dash', 'الرئيسية', IC.home], ['acc_sales', 'الفواتير', IC.inv], ['acc_customers', 'العملاء', IC.cust], ['acc_trial', 'التقارير', IC.chart]];
    if (r === 'sales') return [['acc_sales', 'المبيعات', IC.inv], ['acc_customers', 'العملاء', IC.cust], ['acc_orders', 'الطلبيات', IC.inv], ['acc_dash', 'الرئيسية', IC.home]];
    if (r === 'storekeeper') return [['acc_notes', 'الأذونات', IC.box], ['acc_items', 'الأصناف', IC.cust], ['acc_dash', 'الرئيسية', IC.home]];
    if (['hr'].includes(r)) return [['dashboard', 'الرئيسية', IC.home], ['employees', 'الموظفون', IC.users], ['attendance', 'الحضور', IC.clock], ['payroll', 'الرواتب', IC.wallet]];
    return [['dashboard', 'الرئيسية', IC.home]];
  }
  function syncBottom() {
    let bar = document.getElementById('botnav');
    const has = document.querySelector('header.top') && state.me;
    if (!has) { if (bar) bar.remove(); return; }
    const cur = (location.hash.replace(/^#\//, '').split('?')[0]) || '';
    const curP = (typeof NAV_PARENT !== 'undefined' && NAV_PARENT[cur]) || cur;
    const groups = { acc_dash: ['acc_dash', 'dashboard'], acc_sales: ['acc_sales', 'acc_returns', 'acc_rep_sinv', 'acc_vouchers', 'acc_invoice', 'acc_newinvoice', 'acc_ientry'], acc_customers: ['acc_customers', 'acc_cstatement', 'acc_cstatementd'], acc_trial: ['acc_trial', 'acc_fs_income', 'acc_fs_position', 'acc_fs_cash', 'acc_fs_equity', 'acc_vat'], employees: ['employees', 'schedules', 'forms'], attendance: ['attendance', 'attsheet', 'checkin'], payroll: ['payroll', 'advances', 'items', 'payroll_set'] };
    const items = bottomItems().filter(([key]) => companyPageEnabled(key));
    // تاب واحد بس بيضيء: أول تاب فيه الصفحة الحالية
    const onKey = items.map(([k]) => k).find((k) => (groups[k] || [k]).includes(curP)) || null;
    const html = items.map(([k, l, ic]) => `<a href="#/${k}" class="${k === onKey ? 'on' : ''}">${ic}<span>${l}</span></a>`).join('') + `<a href="javascript:void 0" onclick="openMenu(true)">${IC.more}<span>المزيد</span></a>`;
    if (!bar) { bar = document.createElement('nav'); bar.id = 'botnav'; document.body.appendChild(bar); }
    if (bar.dataset.h !== html) { bar.innerHTML = html; bar.dataset.h = html; }
  }
  try {
    let q = false;
    new MutationObserver(() => { if (q) return; q = true; requestAnimationFrame(() => { q = false; syncBottom(); decorateModal(); }); }).observe(document.body, { childList: true, subtree: true });
    window.addEventListener('hashchange', syncBottom);
  } catch (e) {}

  // ---------- كارت المبلغ بالحروف في سندات القبض/الدفع ----------
  function decorateModal() {
    document.querySelectorAll('.modal-bg').forEach((bg) => {
      const inp = bg.querySelector('input[name="amount"]');
      const h = bg.querySelector('.modal h3');
      if (!inp || !h || bg.dataset.words || !/سند/.test(h.textContent)) return;
      bg.dataset.words = '1';
      const card = document.createElement('div');
      card.className = 'amt-card';
      card.innerHTML = '<div class="amt-l">المبلغ</div><div class="amt-n" id="amtN">0.00 <small>ج.م</small></div><div class="amt-w" id="amtW"></div>';
      const f = inp.closest('label') || inp;
      f.parentNode.insertBefore(card, f);
      // عملة السند بتتحدد من الخزنة/البنك المختار: لو أجنبية الكارت بيتكتب بعملتها مش بالجنيه
      const cardCur = () => {
        const sel = bg.querySelector('select[name="account"]');
        const t = sel && sel.selectedOptions[0] ? sel.selectedOptions[0].textContent : '';
        const m = t.match(/·\s*([A-Z]{3})\b/);
        return m ? m[1] : 'EGP';
      };
      const upd = () => {
        const v = Number(inp.value) || 0;
        const cur = cardCur();
        card.querySelector('#amtN').innerHTML = N(v) + ' <small>' + (cur === 'EGP' ? 'ج.م' : cur) + '</small>';
        card.querySelector('#amtW').textContent = cur === 'EGP' ? (egpWords(v) || 'اكتب المبلغ') : 'بعملة ' + cur + ' — المقابل بالجنيه بسعر صرف يوم السند';
      };
      inp.addEventListener('input', upd);
      bg.addEventListener('change', upd); upd();
    });
  }

  // ---------- قائمة الفواتير: ملخص + شرائح فلترة ----------
  if (typeof VIEWS !== 'undefined' && VIEWS.acc_sales) {
    const orig = VIEWS.acc_sales;
    VIEWS.acc_sales = async function () {
      await orig.apply(this, arguments);
      try {
        const month = new URLSearchParams(location.hash.split('?')[1] || '').get('month') || '';
        const all = await api('/api/acc/invoices' + (month ? `?from=${month}-01&to=${month}-31` : ''));
        const list = all.filter((i) => (i.kind || 'sale') !== 'return');
        const live = list.filter((i) => i.status === 'posted');
        const tot = live.reduce((t, i) => t + (Number(i.total) || 0), 0);
        const paid = live.reduce((t, i) => t + (Number(i.paid) || 0), 0);
        const rem = live.reduce((t, i) => t + (Number(i.remaining) || 0), 0);
        const pct = tot ? Math.round((paid / tot) * 100) : 0;
        const st = (i) => i.status === 'void' ? 'void' : (Number(i.remaining) <= 0.005 ? 'paid' : (Number(i.paid) > 0.005 ? 'part' : 'unpaid'));
        const cnt = { all: list.length, unpaid: 0, part: 0, paid: 0, void: 0 };
        list.forEach((i) => { cnt[st(i)]++; });
        const map = {}; list.forEach((i) => { map[i.number] = st(i); });
        const wrap = document.querySelector('.table-wrap');
        const kp = document.querySelector('.kpis.small');
        if (!wrap) return;
        const box = document.createElement('div');
        box.innerHTML = `<div class="sum-card"><div class="sc-top"><div><div class="sc-l">${month ? 'ملخص شهر ' + month : 'ملخص كل الفترات'}</div><div class="sc-n dnum">${N(tot)} <small>ج.م</small></div></div><span class="chip mint">${live.length} فاتورة</span></div>
          <div class="seg"><i style="width:${pct}%" class="g"></i><i style="width:${100 - pct}%" class="o"></i></div>
          <div class="sc-leg"><span><b class="dot g"></b> محصّل ${N(paid)} (${pct}%)</span><span><b class="dot o"></b> متبقي ${N(rem)}</span></div></div>
          <div class="chip-row" id="invChips">${[['all', 'الكل'], ['unpaid', 'غير محصّلة'], ['part', 'محصّلة جزئيًا'], ['paid', 'محصّلة'], ['void', 'ملغاة']].map(([k, l]) => `<button type="button" class="chip ${k === 'all' ? 'on' : ''}" data-k="${k}">${l} <small>${cnt[k]}</small></button>`).join('')}</div>`;
        const anchor = kp || wrap;
        anchor.parentNode.insertBefore(box, anchor);
        box.querySelector('#invChips').onclick = (e) => {
          const b = e.target.closest('button[data-k]'); if (!b) return;
          box.querySelectorAll('#invChips .chip').forEach((c) => c.classList.toggle('on', c === b));
          const k = b.dataset.k;
          wrap.querySelectorAll('tbody tr').forEach((tr) => {
            const no = (tr.children[0] && tr.children[0].textContent || '').trim().split(/\s+/)[0];
            tr.style.display = (k === 'all' || map[no] === k) ? '' : 'none';
          });
        };
      } catch (e) { console.warn('sales enhance', e); }
    };
  }

  // ---------- ميزان المراجعة: شريط التوازن ----------
  if (typeof VIEWS !== 'undefined' && VIEWS.acc_trial) {
    const orig = VIEWS.acc_trial;
    VIEWS.acc_trial = async function () {
      await orig.apply(this, arguments);
      try {
        const t = await api('/api/acc/trial-balance?' + tbQuery());
        const T = t.totals, ok = T.ok_open && T.ok_period && T.ok_close;
        const card = document.querySelector('main .card'); if (!card) return;
        const bar = document.createElement('div');
        bar.className = 'bal-bar ' + (ok ? 'ok' : 'bad');
        bar.innerHTML = ok
          ? `<span class="bb-ic">✓</span><div><b>الميزان متوازن</b><small>إجمالي المدين = إجمالي الدائن = ${N(T.tot_debit)} ج.م</small></div>`
          : `<span class="bb-ic">!</span><div><b>الميزان غير متوازن</b><small>الفرق ${N(Math.max(T.diff_open, T.diff_period, T.diff_close))} ج.م، راجع القيود</small></div>`;
        const host = card.querySelector('.rep-head .rh-title') || card.querySelector('h1, h2');
        if (host) { host.style.display = 'flex'; host.style.alignItems = 'center'; host.style.justifyContent = 'center'; host.style.gap = '10px'; host.appendChild(bar); }
        else card.insertBefore(bar, card.firstChild);
      } catch (e) { console.warn('trial enhance', e); }
    };
  }
})();
