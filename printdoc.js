/* v663 — فورم سند الموحّد: فاتورة مبيعات/مشتريات، عرض سعر، طلبية بيع، قيد يومية، قسيمة راتب.
   قالب واحد للكل. أي تعديل في الشكل بيتعمل من THEME هنا بس. */
(function () {
  // ===== هوية سند (تتظبط من هنا) =====
  const THEME = {
    brand: '#0d5c56',        // تركواز سند
    brandSoft: '#f2faf9',    // خلفية بلوك العنوان
    brandLine: '#bfe0dd',
    zebra: '#f6faf9',
    bandBg: '#eef7f6',
    ink: '#111827',
    muted: '#4b5563',
    thanks: 'شكرًا لتعاملكم معنا — سعدنا بخدمتكم',
  };

  const ONES = ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة'];
  const TEENS = ['عشرة', 'أحد عشر', 'اثنا عشر', 'ثلاثة عشر', 'أربعة عشر', 'خمسة عشر', 'ستة عشر', 'سبعة عشر', 'ثمانية عشر', 'تسعة عشر'];
  const TENS = ['', '', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
  const HUND = ['', 'مائة', 'مائتان', 'ثلاثمائة', 'أربعمائة', 'خمسمائة', 'ستمائة', 'سبعمائة', 'ثمانمائة', 'تسعمائة'];
  const SCALE = [
    { s: '', d: '', p: '' },
    { s: 'ألف', d: 'ألفان', p: 'آلاف' },
    { s: 'مليون', d: 'مليونان', p: 'ملايين' },
    { s: 'مليار', d: 'ملياران', p: 'مليارات' },
  ];
  function three(n) {
    const out = [];
    const h = Math.floor(n / 100), r = n % 100;
    if (h) out.push(HUND[h]);
    if (r >= 10 && r < 20) out.push(TEENS[r - 10]);
    else {
      const t = Math.floor(r / 10), u = r % 10;
      if (u) out.push(ONES[u]);
      if (t) out.push(TENS[t]);
    }
    return out.join(' و');
  }
  function intWords(n) {
    if (n === 0) return 'صفر';
    const parts = [];
    let i = 0;
    while (n > 0 && i < SCALE.length) {
      const g = n % 1000;
      if (g) {
        const sc = SCALE[i];
        if (i === 0) parts.unshift(three(g));
        else if (g === 1) parts.unshift(sc.s);
        else if (g === 2) parts.unshift(sc.d);
        else if (g >= 3 && g <= 10) parts.unshift(three(g) + ' ' + sc.p);
        else parts.unshift(three(g) + ' ' + sc.s);
      }
      n = Math.floor(n / 1000);
      i += 1;
    }
    return parts.join(' و');
  }
  window.tafqeet = function (amount, cur) {
    const num = Math.round((Number(amount) || 0) * 100) / 100;
    const int = Math.floor(num);
    const frac = Math.round((num - int) * 100);
    const c = String(cur || 'ج.م');
    const eg = /ج|EGP|جنيه/i.test(c);
    const unit = eg ? 'جنيهًا مصريًا' : c;
    const sub = eg ? 'قرشًا' : 'من المائة';
    let s = intWords(int) + ' ' + unit;
    if (frac) s += ' و' + intWords(frac) + ' ' + sub;
    return s + ' فقط';
  };

  const n2 = (x) => { const s = (Math.round((Number(x) || 0) * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); return s.startsWith('-') ? '\u200E' + s : s; };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const TITLES = { invoice: 'فاتورة', quote: 'عرض سعر', order: 'طلبية بيع', journal: 'قيد يومية', payslip: 'قسيمة راتب' };

  const CSS = `
  #pdroot{position:fixed;inset:0;background:#e7edef;z-index:9999;overflow:auto;padding:10px;-webkit-overflow-scrolling:touch}
  #pdroot .pdbar{max-width:820px;margin:0 auto 8px;display:flex;gap:8px;flex-wrap:wrap}
  #pdroot .paper{background:#fff;max-width:820px;margin:0 auto;box-shadow:0 3px 16px rgba(0,0,0,.16);border-radius:8px;overflow:hidden;color:${THEME.ink};font-family:'Cairo','Tajawal',system-ui,sans-serif;direction:rtl;font-size:12.5px}
  /* ===== شريط الهيدر بلون سند ===== */
  #pdroot .hd{background:${THEME.brand};color:#fff;display:flex;justify-content:space-between;align-items:flex-start;gap:14px;padding:16px 20px}
  #pdroot .co{display:flex;gap:12px;align-items:flex-start;min-width:0}
  #pdroot .co img{height:58px;width:58px;object-fit:contain;background:#fff;border-radius:12px;padding:4px;flex:0 0 auto}
  #pdroot .co b{font-size:17px;font-weight:800;line-height:1.4;display:block}
  #pdroot .co small{display:block;color:#d6efec;font-size:11px;margin-top:3px;line-height:1.7}
  #pdroot .dtb2{background:${THEME.brandSoft};border:1px solid ${THEME.brandLine};border-radius:12px;padding:9px 14px;text-align:center;min-width:180px;color:${THEME.brand}}
  #pdroot .dtb2 h1{margin:0 0 5px;font-size:19px;color:${THEME.brand};line-height:1.2}
  #pdroot .dtb2 div{font-size:11.5px;color:#234}
  #pdroot .badge{display:inline-block;margin-top:5px;font-size:11px;padding:1px 9px;border-radius:20px;background:#fff;color:${THEME.brand};border:1px solid ${THEME.brandLine};font-weight:700}
  /* ===== جسم الورقة ===== */
  #pdroot .body{padding:16px 22px 0}
  #pdroot .pt{display:flex;justify-content:space-between;gap:16px;font-size:12px;margin:0 0 12px;background:${THEME.brandSoft};border:1px solid ${THEME.brandLine};border-radius:10px;padding:9px 12px}
  #pdroot .pt b{font-size:13px;color:${THEME.brand}}
  #pdroot table{width:100%;border-collapse:collapse;font-size:12px}
  #pdroot th{background:${THEME.brand};color:#fff;padding:7px 6px;font-size:11.5px;font-weight:700;text-align:right;border:0}
  #pdroot td{padding:6px;border-bottom:1px solid #e3ecee;vertical-align:middle}
  #pdroot tbody tr:nth-child(even){background:${THEME.zebra}}
  #pdroot td.num{text-align:left;font-variant-numeric:tabular-nums;white-space:nowrap}
  #pdroot table.pdj{font-size:11.5px;table-layout:fixed;width:100%}
  #pdroot table.pdj th,#pdroot table.pdj td{padding:5px;white-space:nowrap}
  #pdroot table.pdj td.acc{white-space:normal;overflow-wrap:break-word;line-height:1.4}
  /* ===== صندوق الإجمالي ===== */
  #pdroot .tot{display:flex;justify-content:flex-end;margin-top:12px}
  #pdroot .tot table{width:330px;background:${THEME.brandSoft};border:1px solid ${THEME.brandLine};border-radius:10px;overflow:hidden}
  #pdroot .tot td{border:0;padding:5px 10px;font-size:12.5px}
  #pdroot .tot tr.g td{border-top:2px solid ${THEME.brand};font-weight:800;font-size:15px;color:${THEME.brand};padding-top:7px}
  #pdroot .words{margin-top:10px;background:#fbfdfd;border:1px dashed ${THEME.brandLine};border-radius:8px;padding:7px 10px;font-size:12px}
  /* ===== التوقيع والختم ===== */
  #pdroot .signrow{display:flex;gap:14px;align-items:flex-end;margin-top:20px}
  #pdroot .stamp{width:130px;height:92px;border:1.5px dashed #8fb8b4;border-radius:10px;display:flex;align-items:center;justify-content:center;text-align:center;font-size:11px;color:#5b8b87;background:#fbfdfd;flex:0 0 auto}
  #pdroot .sign{flex:1;border-top:1px solid #90a4ae;padding-top:6px;text-align:center;font-size:11.5px;color:${THEME.muted}}
  /* ===== الفوتر ===== */
  #pdroot .ft{background:${THEME.bandBg};color:${THEME.brand};padding:9px 20px;font-size:11px;text-align:center;margin-top:18px;line-height:1.8}
  #pdroot .ft .thx{color:${THEME.muted}}
  @media print{
    @page{size:A4;margin:8mm}
    body{margin:0!important;background:#fff!important}
    body > *:not(#pdroot){display:none!important}
    #pdroot{position:static!important;inset:auto!important;background:#fff!important;padding:0!important;overflow:visible!important}
    #pdroot .pdbar{display:none!important}
    #pdroot .paper{box-shadow:none!important;max-width:none!important;width:100%!important;box-sizing:border-box!important;border-radius:0!important}
    #pdroot .body{padding:6mm 8mm 0!important}
    #pdroot thead{display:table-header-group}
    #pdroot tr{page-break-inside:avoid}
    #pdroot .hd,#pdroot th,#pdroot .tot table{-webkit-print-color-adjust:exact;print-color-adjust:exact}
  }`;

  // ===== بلوك الهيدر + الفوتر (قالب واحد) =====
  function shell(d, title, extraHead, bodyHtml, footExtra) {
    const co = d.company || {};
    const logo = co.logo ? `<img src="${esc(co.logo)}" alt="">` : '';
    const phones = [co.phone, co.phone2].filter(Boolean);
    const info = [co.address ? esc(co.address) : '', co.cr_no ? 'س.ت: <span dir="ltr">' + esc(co.cr_no) + '</span>' : '', co.tax_reg_no ? 'ر.ض: <span dir="ltr">' + esc(co.tax_reg_no) + '</span>' : '', co.tax_card_no ? 'ب.ض: <span dir="ltr">' + esc(co.tax_card_no) + '</span>' : '', phones.length ? 'ت: <span dir="ltr">' + esc(phones.join(' / ')) + '</span>' : '', co.email ? '✉ <span dir="ltr">' + esc(co.email) + '</span>' : '', co.website ? '🌐 <span dir="ltr">' + esc(co.website) + '</span>' : ''].filter(Boolean).join(' — ');
    const doc = d.doc || {};
    return `<div class="paper print-area">
      <div class="hd">
        <div class="co">${logo}<div><b>${esc(co.name || '')}</b><small>${info}</small></div></div>
        <div class="dtb2">
          <h1>${esc(title)}</h1>
          ${doc.number ? `<div><b>رقم: ${esc(doc.number)}</b></div>` : ''}
          ${doc.date ? `<div>التاريخ: <span dir="ltr">${esc(doc.date)}</span></div>` : ''}
          ${doc.due_date ? `<div>الاستحقاق: <span dir="ltr">${esc(doc.due_date)}</span></div>` : ''}
          ${doc.status ? `<div><span class="badge">${esc(doc.status)}</span></div>` : ''}
          ${doc.ref ? `<div>مرجع: ${esc(doc.ref)}</div>` : ''}
          ${extraHead || ''}
        </div>
      </div>
      <div class="body">${bodyHtml}</div>
      <div class="ft">${esc(co.footer || '')}${co.footer ? '<br>' : ''}${esc(co.name || '')}${co.phone ? ' — <span dir="ltr">' + esc(co.phone) + '</span>' : ''}${co.email ? ' — <span dir="ltr">' + esc(co.email) + '</span>' : ''}<br><span class="thx">${esc(footExtra || THEME.thanks)}</span></div>
    </div>`;
  }

  function lineRows(d) {
    if (d.kind === 'journal') {
      return d.lines.map((l, i) => `<tr><td class="num">${i + 1}</td><td class="acc">${esc(l.code)} - ${esc(l.name)}</td><td>${esc(l.party || '')}</td><td>${esc(l.memo || '')}</td><td class="num">${Number(l.debit) ? n2(l.debit) : ''}</td><td class="num">${Number(l.credit) ? n2(l.credit) : ''}</td></tr>`).join('');
    }
    if (d.kind === 'invoice') {
      return d.lines.map((l, i) => `<tr><td class="num">${i + 1}</td><td>${esc(l.description)}</td><td class="num">${esc(l.unit || '')}</td><td class="num">${n2(l.qty)}</td><td class="num">${n2(l.price)}</td><td class="num">${Number(l.discount_pct) ? n2(l.discount_pct) + '%' : ''}</td><td class="num">${n2(l.net)}</td><td class="num">${n2(l.vat)}</td><td class="num">${n2(l.total)}</td></tr>`).join('');
    }
    return d.lines.map((l, i) => `<tr><td class="num">${i + 1}</td><td>${esc(l.description)}</td><td class="num">${n2(l.qty)}</td><td class="num">${n2(l.price)}</td><td class="num">${Number(l.discount_pct) ? n2(l.discount_pct) + '%' : ''}</td><td class="num">${n2(l.net)}</td><td class="num">${n2(l.vat)}</td><td class="num">${n2(l.total)}</td></tr>`).join('');
  }

  function headCols(d) {
    if (d.kind === 'journal') return '<th style="width:26px">#</th><th style="width:42%">الحساب</th><th style="width:14%">الطرف</th><th style="width:22%">البيان</th><th style="width:80px">مدين</th><th style="width:80px">دائن</th>';
    if (d.kind === 'invoice') return '<th style="width:28px">#</th><th>الوصف</th><th style="width:44px">الوحدة</th><th style="width:58px">الكمية</th><th style="width:76px">السعر</th><th style="width:48px">خصم</th><th style="width:84px">الصافي</th><th style="width:74px">الضريبة</th><th style="width:90px">الإجمالي</th>';
    return '<th style="width:28px">#</th><th>الوصف</th><th style="width:58px">الكمية</th><th style="width:76px">السعر</th><th style="width:48px">خصم</th><th style="width:84px">الصافي</th><th style="width:74px">الضريبة</th><th style="width:90px">الإجمالي</th>';
  }

  function totalsBlock(d) {
    const t = d.totals || {};
    const cur = (d.company && d.company.currency) || 'ج.م';
    let rows = '';
    if (d.kind === 'journal') {
      rows = `<tr><td>إجمالي المدين</td><td class="num">${n2(t.debit)}</td></tr><tr class="g"><td>إجمالي الدائن</td><td class="num">${n2(t.credit)}</td></tr>`;
      return `<div class="tot"><table>${rows}</table></div>`;
    }
    rows += `<tr><td>الإجمالي قبل الضريبة</td><td class="num">${n2(t.subtotal)}</td></tr>`;
    if (Number(t.discount)) rows += `<tr><td>الخصم</td><td class="num">${n2(t.discount)}</td></tr>`;
    rows += `<tr><td>ضريبة القيمة المضافة</td><td class="num">${n2(t.vat)}</td></tr>`;
    rows += `<tr class="g"><td>الإجمالي بعد الضريبة (${esc(cur)})</td><td class="num">${n2(t.total)}</td></tr>`;
    if (d.kind === 'invoice') {
      if (Number(t.paid)) rows += `<tr><td>المدفوع</td><td class="num">${n2(t.paid)}</td></tr>`;
      rows += `<tr><td>المتبقي</td><td class="num">${n2(t.remaining)}</td></tr>`;
    }
    return `<div class="tot"><table>${rows}</table></div>`;
  }

  function signRow(label) {
    return `<div class="signrow"><div class="sign">إعداد</div><div class="sign">مراجعة</div><div class="sign">توقيع ${esc(label)}</div><div class="stamp">ختم الشركة</div></div>`;
  }

  function render(d) {
    const cur = (d.company && d.company.currency) || 'ج.م';
    const isPur = d.kind === 'invoice' && d.doc.kind === 'purchase';
    let title = TITLES[d.kind] || 'مستند';
    if (d.kind === 'invoice') title = isPur ? 'فاتورة مشتريات' : (d.doc.kind === 'return' ? 'مرتجع مبيعات' : d.doc.kind === 'preturn' ? 'مرتجع مشتريات' : 'فاتورة مبيعات');
    const partyLabel = d.kind === 'journal' ? '' : (isPur ? 'المورد' : 'العميل');
    const pt = d.party ? `<div><b>${esc(partyLabel || 'الطرف')}: ${esc(d.party.name)}</b>
        ${d.party.code ? `<span> — الكود: ${esc(d.party.code)}</span>` : ''}
        ${d.party.tax_id ? `<span> — الرقم الضريبي: <span dir="ltr">${esc(d.party.tax_id)}</span></span>` : ''}
        ${d.party.phone ? `<span> — ت: <span dir="ltr">${esc(d.party.phone)}</span></span>` : ''}
        ${d.party.address ? `<div style="color:${THEME.muted};margin-top:2px">${esc(d.party.address)}</div>` : ''}</div>`
      : `<div><b>${esc(d.doc.memo || '')}</b>${d.doc.source_type ? `<div style="color:${THEME.muted}">المصدر: ${esc(d.doc.source_type)}</div>` : ''}</div>`;
    const terms = [d.doc.payment_term ? 'شروط السداد: ' + esc(d.doc.payment_term) : '', d.kind === 'journal' && d.doc.memo ? 'البيان: ' + esc(d.doc.memo) : '', 'العملة: ' + esc(cur)].filter(Boolean).join(' — ');
    const words = d.kind === 'journal' ? '' : `<div class="words"><b>المبلغ كتابةً:</b> ${esc(window.tafqeet(d.totals.total, cur))}</div>`;
    const body = `
      <div class="pt">${pt}<div style="text-align:left;color:${THEME.muted}">${terms}</div></div>
      <table${d.kind === 'journal' ? ' class="pdj"' : ''}><thead><tr>${headCols(d)}</tr></thead><tbody>${lineRows(d)}</tbody></table>
      ${totalsBlock(d)}
      ${words}
      ${signRow(d.kind === 'journal' ? 'الاعتماد' : partyLabel)}`;
    return shell(d, title, '', body, d.kind === 'journal' ? '' : THEME.thanks);
  }

  function renderPayslip(d) {
    const cur = (d.company && d.company.currency) || 'ج.م';
    const e = d.employee || {}, t = d.totals || {};
    const body = `
      <div class="pt">
        <div><b>الموظف: ${esc(e.name)}</b>${e.code ? ` — الكود: ${esc(e.code)}` : ''}${e.job_title ? ` — الوظيفة: ${esc(e.job_title)}` : ''}${e.department ? ` — القسم: ${esc(e.department)}` : ''}${e.national_id ? `<div style="color:${THEME.muted}">الرقم القومي: <span dir="ltr">${esc(e.national_id)}</span></div>` : ''}</div>
        <div style="text-align:left;color:${THEME.muted}">${e.hire_date ? `تاريخ التعيين: <span dir="ltr">${esc(e.hire_date)}</span><br>` : ''}أيام الحضور: ${t.days_present} من ${t.days_required} — غياب: ${t.days_absent}<br>ساعات العمل: ${t.worked_hours}</div>
      </div>
      <table><thead><tr><th style="width:34px">#</th><th>المستحقات</th><th style="width:26%">المبلغ (${esc(cur)})</th></tr></thead>
        <tbody>${(d.earnings || []).map((i, n) => `<tr><td class="num">${n + 1}</td><td>${esc(i.label)}</td><td class="num">+ ${n2(i.amount)}</td></tr>`).join('') || '<tr><td colspan="3">—</td></tr>'}</tbody></table>
      <table style="margin-top:10px"><thead><tr><th style="width:34px">#</th><th>الخصومات</th><th style="width:26%">المبلغ (${esc(cur)})</th></tr></thead>
        <tbody>${(d.deductions || []).map((i, n) => `<tr><td class="num">${n + 1}</td><td>${esc(i.label)}</td><td class="num">− ${n2(i.amount)}</td></tr>`).join('') || '<tr><td colspan="3">لا توجد خصومات</td></tr>'}</tbody></table>
      <div class="tot"><table>
        <tr><td>إجمالي المستحقات</td><td class="num">${n2(t.gross)}</td></tr>
        <tr><td>إجمالي الخصومات</td><td class="num">${n2(t.deductions)}</td></tr>
        <tr class="g"><td>صافي المستحق</td><td class="num">${n2(t.net)}</td></tr>
      </table></div>
      <div class="words"><b>الصافي كتابةً:</b> ${esc(window.tafqeet(t.net, cur))}</div>
      <div class="signrow"><div class="sign">توقيع الموظف</div><div class="sign">المراجعة</div><div class="sign">توقيع الإدارة</div><div class="stamp">ختم الشركة</div></div>`;
    return shell(d, 'قسيمة راتب', `<div>شهر: <span dir="ltr">${esc(d.month || '')}</span></div>`, body, 'قسيمة راتب — سرية بين الشركة والموظف');
  }

  window.printForm = async function (kind, id, extra) {
    let root = document.getElementById('pdroot');
    if (root) root.remove();
    root = document.createElement('div');
    root.id = 'pdroot';
    root.innerHTML = '<div class="pdbar"><button class="sm ghost" onclick="document.getElementById(\'pdroot\').remove()">إغلاق</button><button class="sm" onclick="window.print()">🖨 طباعة / حفظ PDF</button></div><div class="paper">جاري التحضير…</div>';
    document.body.appendChild(root);
    if (!document.getElementById('pdcss')) {
      const st = document.createElement('style');
      st.id = 'pdcss';
      st.textContent = CSS;
      document.head.appendChild(st);
    }
    try {
      const qs = '?kind=' + encodeURIComponent(kind) + '&id=' + encodeURIComponent(id) + (extra ? '&' + extra : '');
      const r = await fetch('/api/acc/printdoc' + qs, { credentials: 'same-origin' });
      const d = await r.json();
      if (!r.ok || d.error) throw new Error(d.error || 'فشل تحميل المستند');
      root.innerHTML = '<div class="pdbar"><button class="sm ghost" onclick="document.getElementById(\'pdroot\').remove()">إغلاق</button><button class="sm" onclick="window.print()">🖨 طباعة / حفظ PDF</button></div>' + (d.kind === 'payslip' ? renderPayslip(d) : render(d));
    } catch (e) {
      root.innerHTML = '<div class="pdbar"><button class="sm ghost" onclick="document.getElementById(\'pdroot\').remove()">إغلاق</button></div><div class="paper">تعذّر تحميل المستند: ' + esc(e.message) + '</div>';
    }
  };
})();
