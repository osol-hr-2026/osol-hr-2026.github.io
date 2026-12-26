// sheet.js — ورقة A4 موحّدة لكل المستندات المطبوعة (فواتير، عروض، أذون، سندات، كشوف)
// كل الأرقام بتيجي من نفس البيانات اللي على الشاشة، فالطباعة = الشاشة بالظبط.
function sheetCo() {
  const s = state.settings || {};
  return {
    name: s.company_name || 'سند فاينانس',
    address: s.company_address || '',
    tax: s.company_tax_reg || s.tax_reg_no || '',
    taxCard: s.company_tax_card || '',
    cr: s.company_cr || '',
    phone: s.company_phone || s.phone || '',
    phone2: s.company_phone2 || '',
    email: s.company_email || '',
    website: s.company_website || '',
    footer: s.company_footer || '',
    logo: s.company_logo || ''
  };
}

// سطر بيانات الشركة في ترويسة الورقة — الخانات الفاضية لا تظهر
function sheetCoInfo(co) {
  const phones = [co.phone, co.phone2].filter(Boolean).join(' / ');
  return [co.address, co.cr ? 'س.ت: ' + co.cr : '', co.tax ? 'ر.ض: ' + co.tax : '', co.taxCard ? 'ب.ض: ' + co.taxCard : '',
    phones ? 'ت: ' + phones : '', co.email, co.website].filter(Boolean).join(' — ');
}

// تاريخ بصيغة يوم-شهر-سنة (زي اللي بيطلع في كل المطبوعات)
function dmyD(v) { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v || '')); return m ? '\u2066' + m[3] + '-' + m[2] + '-' + m[1] + '\u2069' : String(v || ''); }

function sheetDoc(o) {
  const dmY = dmyD;
  const co = sheetCo();
  const c = o.company || {};
  const address = c.address || co.address;
  const tax = c.tax_reg_no || co.tax;
  const phone = c.phone || co.phone;
  // qtyOnly: أذون المخزن (بدون أسعار) — نفس الورقة بأعمدة الكميات بس
  const qo = !!o.qtyOnly;
  const jm = o.mode === 'journal';
  const lines = jm ? (o.lines || []).map((l) => `<tr>
      <td class="c">${esc(l.code || '')} ${esc(l.desc || '')}${l.party ? `<div class="muted" style="font-size:.85em">${esc(l.party)}</div>` : ''}</td>
      <td class="n">${l.debit ? n2(l.debit) : ''}</td>
      <td class="n">${l.credit ? n2(l.credit) : ''}</td>
      <td class="c" data-no-i18n>${esc(l.cc || '')}</td>
      <td class="d">${esc(l.note || '')}</td>
    </tr>`).join('') : (o.lines || []).map((l, i) => qo ? `<tr>
      <td class="c">${i + 1}</td>
      ${o.showCode ? `<td class="c">${esc(l.code || '')}</td>` : ''}
      <td class="d">${esc(l.desc || '')}</td>
      <td class="c">${esc(l.unit || '')}</td>
      <td class="n">${l.qty}</td>
      <td class="d">${esc(l.note || '')}</td>
    </tr>` : `<tr>
      <td class="c">${i + 1}</td>
      ${o.showCode ? `<td class="c">${esc(l.code || '')}</td>` : ''}
      <td class="d">${esc(l.desc || '')}</td>
      <td class="c">${esc(l.unit || '')}</td>
      <td class="n">${l.qty}</td>
      <td class="n">${o.fx ? n2(l.fxPrice) : n2(l.price)}</td>
      <td class="n">${l.disc || ''}</td>
      <td class="n">${l.vat || ''}</td>
      <td class="n">${o.fx ? n2(l.fxTotal) : n2(l.total)}</td>
    </tr>`).join('');
  const totals = (o.totals || []).map((t) => `<tr class="${t[2] ? 'strong' : ''}"><td class="tl">${esc(t[0])}</td><td class="n">${t[1]}</td></tr>`).join('');
  const notes = (o.notes || []).filter(Boolean).map((n) => `<div class="sn">${esc(n)}</div>`).join('');
  const sigs = (o.sigs || []).map((s) => `<div class="sg"><span>${esc(s)}</span><i></i></div>`).join('');
  return `<div class="sheet">
    <div class="sheet-head">
      <div class="sheet-logo"><img src="${co.logo ? esc(co.logo) : '/logo.svg'}" alt=""><div><b>${esc(co.name)}</b><small>${esc(o.appName || 'سند فاينانس | نظام الموارد البشرية والمحاسبة')}</small></div></div>
      <div class="sheet-co">
        ${address ? `<div>${esc(address)}</div>` : ''}
        ${(c.cr_no || co.cr) ? `<div>س.ت: <span dir="ltr">${esc(c.cr_no || co.cr)}</span></div>` : ''}
        ${tax ? `<div>ر.ض: <span dir="ltr">${esc(tax)}</span></div>` : ''}
        ${(c.tax_card_no || co.taxCard) ? `<div>ب.ض: <span dir="ltr">${esc(c.tax_card_no || co.taxCard)}</span></div>` : ''}
        ${[phone, co.phone2].filter(Boolean).length ? `<div>ت: <span dir="ltr">${esc([phone, co.phone2].filter(Boolean).join(' / '))}</span></div>` : ''}
        ${co.email ? `<div dir="ltr">${esc(co.email)}</div>` : ''}
        ${co.website ? `<div dir="ltr">${esc(co.website)}</div>` : ''}
      </div>
    </div>
    <div class="sheet-title">
      <h1>${esc(o.title || '')}${o.terms ? ` <span class="tag${o.terms === 'نقدي' ? ' off' : ''}" style="font-size:12px;vertical-align:middle">${esc(o.terms)}</span>` : ''}</h1>
      ${o.sub ? `<div class="sheet-sub">${esc(o.sub)}</div>` : ''}
    </div>
    <div class="sheet-meta">
      <div><b>رقم المستند:</b> ${esc(o.docNo || '')}</div>
      <div><b>التاريخ:</b> ${esc(dmY(o.date))}</div>
      ${o.dueDate ? `<div><b>الاستحقاق:</b> ${esc(dmY(o.dueDate))}</div>` : ''}
      ${o.rep ? `<div><b>مندوب المبيعات:</b> ${esc(o.rep.code ? o.rep.code + ' - ' : '')}${esc(o.rep.name || '')}</div>` : ''}
      ${o.statusText ? `<div><b>الحالة:</b> ${esc(o.statusText)}</div>` : ''}
      ${o.extraMeta || ''}
      ${o.fx ? `<div><b>العملة:</b> ${esc(o.fx.cur)} · <b>السعر:</b> ${esc(String(o.fx.rate))} · <b>الإجمالي:</b> ${esc(Number(o.fx.total).toLocaleString('en-US', { minimumFractionDigits: 2 }))} ${esc(o.fx.cur)}</div>` : ''}
    </div>
    ${o.party ? `<div class="sheet-party">
      <div class="ph">${esc(o.partyLabel || 'الطرف')}</div>
      <div class="pb"><b>${esc(o.party.name || '')}</b>
        ${o.party.tax ? `<span>ر.ض: ${esc(o.party.tax)}</span>` : ''}
        ${o.party.phone ? `<span>ت: ${esc(o.party.phone)}</span>` : ''}
        ${o.party.address ? `<div class="pa">${esc(o.party.address)}</div>` : ''}
      </div>
    </div>` : ''}
    <table class="sheet-table">
      <thead>${jm ? `<tr><th class="d">الحساب</th><th class="n">مدين</th><th class="n">دائن</th><th class="c">مركز التكلفة</th><th class="d">البيان</th></tr>` : `<tr>
        <th class="c">#</th>
        ${o.showCode ? '<th class="c">الكود</th>' : ''}
        <th class="d">البيان</th>
        <th class="c">الوحدة</th>
        <th class="n">الكمية</th>
        ${qo ? '<th class="d">ملاحظات</th>' : `<th class="n">السعر${o.fx ? ' (' + esc(o.fx.cur) + ')' : ''}</th>
        <th class="n">خصم</th>
        <th class="n">الضريبة</th>
        <th class="n">الإجمالي${o.fx ? ' (' + esc(o.fx.cur) + ')' : ''}</th>`}
      </tr>`}</thead>
      <tbody>${lines || `<tr><td colspan="${jm ? 5 : qo ? 6 : 9}" class="d">لا توجد بنود</td></tr>`}</tbody>
      ${(o.foot && o.foot.length) ? `<tfoot>${o.foot.map((r) => `<tr class="strong">${r.map((c, i) => `<td class="${i === 0 ? 'c' : i === r.length - 1 ? 'd' : 'n'}">${esc(c)}</td>`).join('')}</tr>`).join('')}</tfoot>` : ''}
    </table>
    ${(o.sideHtml || (o.totals || []).length) ? `<div class="sheet-bottom">
      <div class="sheet-side">${o.sideHtml || ''}</div>
      ${(o.totals || []).length ? `<table class="sheet-totals"><tbody>${totals}</tbody></table>` : ''}
    </div>` : ''}
    ${o.tafqitTotal !== undefined && o.tafqitTotal !== null ? `<div class="sheet-tafqit" data-no-i18n>فقط <b>${esc(o.fx ? tafqitFx(o.tafqitTotal, o.fx.cur) : tafqit(o.tafqitTotal))}</b> لا غير</div>` : ''}
    ${notes}
    ${o.warn ? `<div class="sn" style="color:#b91c1c;font-weight:700">⚠ ${esc(o.warn)}</div>` : ''}
    <div class="sheet-sigs">${sigs}</div>
    <div class="sheet-foot">
      <span>${esc(c.footer || (state.settings && state.settings.company_footer) || '')}</span>
      <span>${esc(o.appName || 'سند فاينانس')} · صفحة 1</span>
    </div>
  </div>`;
}

// مستند إفراج عن ضمان أعمال — نفس ترويسة المستندات (لوجو + بيانات الشركة) وجدول بيانات وتوقيعات
function sheetRetRelease(r, opt) {
  const co = sheetCo();
  const o = opt || {};
  const c = o.company || {};
  const amount = Number(r.amount) || 0;
  const before = r.held_before === null || r.held_before === undefined ? null : Number(r.held_before);
  const after = r.held_after === null || r.held_after === undefined ? null : Number(r.held_after);
  const partial = !!r.partial;
  const stageText = r.stage === 'half1' ? 'استلام ابتدائي' : r.stage === 'half2' ? 'استلام نهائي' : '—';
  const rows = [
    ['المشروع', [r.project_code, r.project_name].filter(Boolean).join(' — ') || '—'],
    ['العميل', r.party_name || '—'],
    ['التاريخ', dmyD(r.date)],
    ['نوع الإفراج', partial ? 'إفراج جزئي' : 'إفراج كامل'],
    ['المرحلة', stageText],
    ['المبلغ', n2(amount)],
  ];
  if (before !== null) rows.push(['المحتجز قبل الإفراج', n2(before)]);
  if (after !== null) rows.push(['المتبقي محتجز', n2(after)]);
  rows.push(['القيد', r.journal_no || '—']);
  rows.push(['ملاحظة', r.note || '—']);
  const body = rows.map(([k, v], i) => `<tr><td class="c">${i + 1}</td><td class="d"><b>${esc(k)}</b></td><td class="d">${esc(v)}</td></tr>`).join('');
  const totals = [['المبلغ المُفرَج عنه', n2(amount), true], ['المتبقي محتجز بعد الإفراج', after === null ? '—' : n2(after)]]
    .map((t) => `<tr class="${t[2] ? 'strong' : ''}"><td class="tl">${esc(t[0])}</td><td class="n">${t[1]}</td></tr>`).join('');
  const sigs = (o.sigs || ['إعداد', 'مراجعة', 'توقيع العميل']).map((x) => `<div class="sg"><span>${esc(x)}</span><i></i></div>`).join('');
  const address = c.address || co.address, tax = c.tax_reg_no || co.tax, phone = c.phone || co.phone;
  return `<div class="sheet">
    <div class="sheet-head">
      <div class="sheet-logo"><img src="${co.logo ? esc(co.logo) : '/logo.svg'}" alt=""><div><b>${esc(co.name)}</b><small>${esc(o.appName || 'سند فاينانس | نظام الموارد البشرية والمحاسبة')}</small></div></div>
      <div class="sheet-co">
        ${address ? `<div>${esc(address)}</div>` : ''}
        ${(c.cr_no || co.cr) ? `<div>س.ت: <span dir="ltr">${esc(c.cr_no || co.cr)}</span></div>` : ''}
        ${tax ? `<div>ر.ض: <span dir="ltr">${esc(tax)}</span></div>` : ''}
        ${(c.tax_card_no || co.taxCard) ? `<div>ب.ض: <span dir="ltr">${esc(c.tax_card_no || co.taxCard)}</span></div>` : ''}
        ${[phone, co.phone2].filter(Boolean).length ? `<div>ت: <span dir="ltr">${esc([phone, co.phone2].filter(Boolean).join(' / '))}</span></div>` : ''}
        ${co.email ? `<div dir="ltr">${esc(co.email)}</div>` : ''}
        ${co.website ? `<div dir="ltr">${esc(co.website)}</div>` : ''}
      </div>
    </div>
    <div class="sheet-title">
      <h1>إفراج عن ضمان أعمال</h1>
      <div class="sheet-sub">${partial ? 'إفراج جزئي من التأمين المحتجز' : 'إفراج كامل من التأمين المحتجز'}</div>
    </div>
    <div class="sheet-meta">
      <div><b>رقم المستند:</b> ${esc(r.number || '')}</div>
      <div><b>التاريخ:</b> ${esc(dmyD(r.date))}</div>
      ${r.journal_no ? `<div><b>القيد:</b> ${esc(r.journal_no)}</div>` : ''}
    </div>
    <table class="sheet-table">
      <thead><tr><th class="c" style="width:34px">#</th><th class="d" style="width:38%">البيان</th><th class="d">التفاصيل</th></tr></thead>
      <tbody>${body}</tbody>
    </table>
    <div class="sheet-bottom">
      <div class="sheet-side"></div>
      <table class="sheet-totals"><tbody>${totals}</tbody></table>
    </div>
    <div class="sheet-tafqit" data-no-i18n>فقط <b>${esc(tafqit(amount))}</b> لا غير</div>
    <div class="sn">السند بينقل الضمان من الأصل إلى حساب العميل: مدين حساب العميل ÷ دائن محتجز ضمان أعمال — مفيش خزينة ولا بنك في القيد، والتحصيل بيتسجل بسند قبض لوحده.</div>
    <div class="sheet-sigs">${sigs}</div>
    <div class="sheet-foot">
      <span>${esc(c.footer || (state.settings && state.settings.company_footer) || '')}</span>
      <span>${esc(o.appName || 'سند فاينانس')} · صفحة 1</span>
    </div>
  </div>`;
}

// كشف عهدة موقع — نفس ترويسة المستندات، وجدول (تاريخ/نوع/بيان/حساب/بند/مدين/دائن/رصيد جاري)
function sheetSiteCustody(c, opt) {
  const co = sheetCo();
  const o = opt || {};
  const amount = Number(c.amount) || 0;
  let bal = amount;
  // v974: رقم القيد + زرار «القيد» واضح على الموبايل (الزرار مش بيطبع)
  const fq = o.from ? '&from=' + encodeURIComponent(o.from) : '';
  const jcell = (no, id) => no ? `<td class="c jno"><span class="jno-t">${esc(no)}</span><button type="button" class="sc-jbtn no-print" onclick="location.hash='#/acc_jview?id=${id}${fq}'">القيد</button></td>` : '<td class="c"></td>';
  const rows = [`<tr>
    ${jcell(c.journal_no, c.journal_id)}
    <td class="c">${dmyD(c.date)}</td><td class="c">عهدة</td>
    <td class="d">${esc(c.note || 'عهدة موقع')}</td><td class="d">${esc([c.account_code, c.account_name].filter(Boolean).join(' ') || 'عهد مواقع')}</td><td class="d"></td>
    <td class="n">${n2(amount)}</td><td class="n"></td><td class="n">${n2(bal)}</td></tr>`];
  for (const l of (c.lines || [])) {
    if (Number(l.reversed)) continue;
    const exp = l.ltype === 'expense' || l.ltype === 'invoice';
    const tlab = l.ltype === 'invoice' ? 'فاتورة شراء' : exp ? 'مصروف' : 'رجوع باقى العهدة';
    bal = Math.round((bal - (Number(l.amount) || 0)) * 100) / 100;
    rows.push(`<tr>
      ${jcell(l.journal_no, l.journal_id)}
      <td class="c">${dmyD(l.date)}</td><td class="c">${tlab}</td>
      <td class="d">${esc(l.note || '')}</td>
      <td class="d">${esc([l.account_code, l.account_name].filter(Boolean).join(' '))}</td>
      <td class="d">${esc([l.item_code, l.item_name].filter(Boolean).join(' '))}</td>
      <td class="n"></td><td class="n">${n2(l.amount)}</td><td class="n">${n2(bal)}</td></tr>`);
  }
  const status = c.status === 'settled' ? 'مقفولة' : 'مفتوحة';
  const meta = [
    ['المشروع', [c.project_code, c.project_name].filter(Boolean).join(' — ')],
    ['الموقع', c.site_name || '—'],
    ['المستلم', c.employee_name || '—'],
    ['حساب العهدة', [c.account_code, c.account_name].filter(Boolean).join(' — ') || 'عهد مواقع'],
    ['تاريخ العهدة', dmyD(c.date)],
    ['تاريخ استحقاق التسوية', c.due_date ? dmyD(c.due_date) : '—'],
    ['الحالة', status],
  ].map(([k, v]) => `<div><b>${esc(k)}:</b> ${esc(v)}</div>`).join('');
  const totals = [['إجمالى العهدة', n2(amount)], ['إجمالى المصروف', n2(c.spent)], ['إجمالى الرجع', n2(c.returned)], ['باقى العهدة', n2(c.remaining), true]];
  if (c.employee_balance !== null && c.employee_balance !== undefined) totals.push(['ذمة المستلم', n2(c.employee_balance)]);
  const totalsHtml = totals.map((t) => `<tr class="${t[2] ? 'strong' : ''}"><td class="tl">${esc(t[0])}</td><td class="n">${t[1]}</td></tr>`).join('');
  const sigs = (o.sigs || ['المستلم', 'المحاسب', 'المدير']).map((x) => `<div class="sg"><span>${esc(x)}</span><i></i></div>`).join('');
  return `<div class="sheet">
    <div class="sheet-head">
      <div class="sheet-logo"><img src="${co.logo ? esc(co.logo) : '/logo.svg'}" alt=""><div><b>${esc(co.name)}</b><small>${esc(o.appName || 'سند فاينانس | نظام الموارد البشرية والمحاسبة')}</small></div></div>
      <div class="sheet-co">
        ${co.address ? `<div>${esc(co.address)}</div>` : ''}
        ${co.cr ? `<div>س.ت: <span dir="ltr">${esc(co.cr)}</span></div>` : ''}
        ${co.tax ? `<div>ر.ض: <span dir="ltr">${esc(co.tax)}</span></div>` : ''}
        ${[co.phone, co.phone2].filter(Boolean).length ? `<div>ت: <span dir="ltr">${esc([co.phone, co.phone2].filter(Boolean).join(' / '))}</span></div>` : ''}
        ${co.email ? `<div dir="ltr">${esc(co.email)}</div>` : ''}
      </div>
    </div>
    <div class="sheet-title">
      <h1>كشف عهدة موقع</h1>
      <div class="sheet-sub">${esc([c.project_code, c.project_name].filter(Boolean).join(' — '))}${c.site_name ? ' · ' + esc(c.site_name) : ''}</div>
    </div>
    <div class="sheet-meta">${meta}</div>
    <table class="sheet-table sc-table">
      <thead><tr>
        <th class="c">رقم القيد</th><th class="c">التاريخ</th><th class="c">النوع</th><th class="d">البيان</th><th class="d">الحساب</th><th class="d">البند</th>
        <th class="n">مدين</th><th class="n">دائن</th><th class="n">الرصيد الجاري</th>
      </tr></thead>
      <tbody>${rows.join('')}</tbody>
    </table>
    <div class="sheet-bottom" style="justify-content:flex-end">
      <table class="sheet-totals"><tbody>${totalsHtml}</tbody></table>
    </div>
    <div class="sheet-sigs">${sigs}</div>
    <div class="sheet-foot">
      <span>${esc((state.settings && state.settings.company_footer) || '')}</span>
      <span>${esc(o.appName || 'سند فاينانس')} · صفحة 1</span>
    </div>
  </div>`;
}
if (typeof window !== 'undefined') window.sheetSiteCustody = sheetSiteCustody;

// ورقة قيد اليومية: نفس ترويسة وذيل المستندات، وجدول (الحساب / مدين / دائن / البيان) وسطر الإجمالي
function sheetJournal(j, opt) {
  opt = opt || {};
  const ls = j.lines || [];
  const tD = ls.reduce((t, l) => t + Number(l.debit || 0), 0);
  const tC = ls.reduce((t, l) => t + Number(l.credit || 0), 0);
  const notes = [];
  if (opt.typeLabel) notes.push('النوع: ' + opt.typeLabel);
  if (opt.ref) notes.push('المستند المرجعي: ' + opt.ref);
  // v1013: مركز التكلفة ظاهر على ورقة القيد
  if (opt.cc) notes.push('مركز التكلفة: ' + opt.cc);
  if (j.memo) notes.push('البيان: ' + j.memo);
  if (j.reversed) notes.push('القيد معكوس — القيد الأصلي اتلغى بقيد عكسي.');
  if (j.reversal_of) notes.push('قيد عكسي لقيد سابق.');
  if (opt.note) notes.push(opt.note);
  return sheetDoc({
    title: opt.title || 'قيد يومية',
    docNo: j.number, date: j.date,
    statusText: opt.statusText || (j.reversed ? 'معكوس' : (j.reversal_of ? 'قيد عكسي' : 'مرحّل')),
    mode: 'journal',
    // v967: اسم الطرف بيتطبع مرة واحدة بس — لو اسم الحساب فيه اسم العميل خلاص مش بنكرره
    lines: ls.map((l) => ({ code: l.code, desc: l.account_name, party: (l.party_name && !String(l.account_name || '').includes(l.party_name)) ? l.party_name : '', cc: l.cc_name || '', note: l.memo || '', debit: l.debit, credit: l.credit })),
    foot: [['الإجمالي', n2(tD), n2(tC), '']],
    notes,
    sigs: opt.sigs || ['أعدّه', 'راجعه', 'اعتمده']
  });
}

// أرقام بالحروف بالإنجليزي (لفاتورة التصدير): الأجزاء الصحيحة والكسور
function numWordsEN(n) {
  const one = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
  const ten = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
  const three = (x) => {
    const out = [];
    const h = Math.floor(x / 100), r = x % 100;
    if (h) out.push(one[h] + ' hundred');
    if (r) out.push(r < 20 ? one[r] : ten[Math.floor(r / 10)] + (r % 10 ? '-' + one[r % 10] : ''));
    return out.join(' ');
  };
  let v = Math.floor(Math.abs(Number(n) || 0));
  const parts = [];
  const scales = [['billion', 1e9], ['million', 1e6], ['thousand', 1e3]];
  for (const [name, size] of scales) {
    if (v >= size) { parts.push(three(Math.floor(v / size)) + ' ' + name); v = v % size; }
  }
  if (v > 0 || !parts.length) parts.push(three(v));
  return parts.join(' ');
}

// ورقة فاتورة التصدير: عربي وإنجليزي جنب بعض، أعمدة ثابتة (كود الصنف/HS، الوصف، الكمية، سعر الوحدة، الإجمالي بالدولار، سعر الصرف، الإجمالي بالمصري)
function exportSheetHtml(o) {
  const co = sheetCo();
  const x = o.doc || {};
  const cur = o.currency || 'USD';
  const fxr = Number(o.rate) || 0;
  const n2f = (v) => Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const n4f = (v) => Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 4, maximumFractionDigits: 4 });
  const L = o.lines || [];
  const totFx = L.reduce((t, l) => t + Number(l.fxTotal || 0), 0);
  const totEgp = L.reduce((t, l) => t + Number(l.egp || 0), 0);
  const rows = L.map((l, i) => `<tr>
      <td class="c">${esc(l.code || '')}</td>
      <td class="d">${esc(l.desc || '')}</td>
      <td class="c">${esc(String(l.qty))} ${esc(l.unit || '')}</td>
      <td class="n">${n2f(l.fxPrice)}</td>
      <td class="n">${n2f(l.fxTotal)}</td>
      <td class="n">${fxr ? n4f(fxr) : '—'}</td>
      <td class="n">${n2f(l.egp)}</td>
    </tr>`).join('');
  const box = (title, rowsHtml) => `<td style="width:50%;vertical-align:top;border:1px solid #cbd5e1;padding:6px 8px;border-radius:6px">
      <div style="font-weight:700;margin-bottom:4px">${title}</div>
      <div style="font-size:11.5px;line-height:1.5">${rowsHtml}</div>
    </td>`;
  const kv = (k, v) => `<div dir="auto"><span style="color:#64748b">${k}:</span> ${esc(v || '—')}</div>`;
  return `<div class="sheet" dir="rtl">
    <div class="sheet-head">
      <div class="sheet-logo"><img src="${co.logo ? esc(co.logo) : '/logo.svg'}" alt=""><div><b>${esc(x.exporter_name || co.name)}</b><small>Commercial Export Invoice · فاتورة تصدير</small></div></div>
      <div class="sheet-co">
        ${x.exporter_address || co.address ? `<div dir="auto">${esc(x.exporter_address || co.address)}</div>` : ''}
        ${x.exporter_tax || co.tax ? `<div dir="auto">Tax Reg. No. / ر.ض: ${esc(x.exporter_tax || co.tax)}</div>` : ''}
        ${x.exporter_reg ? `<div dir="auto">Exporter Reg. No. / سجل المصدرين: ${esc(x.exporter_reg)}</div>` : ''}
      </div>
    </div>
    <div class="sheet-title"><h1>فاتورة تصدير / Commercial Export Invoice</h1></div>
    <div class="sheet-meta">
      <div><b>رقم الفاتورة / Invoice No.:</b> ${esc(o.docNo || '')}</div>
      <div><b>تاريخ الإصدار / Issue Date:</b> ${esc(dmyD(o.date))}</div>
      <div><b>العملة / Currency:</b> ${esc(cur)}</div>
      ${o.statusText ? `<div><b>الحالة / Status:</b> ${esc(o.statusText)}</div>` : ''}
    </div>
    <table style="width:100%;border-collapse:separate;border-spacing:0 6px;margin:4px 0 8px"><tr>
      ${box('المُصدِّر / Exporter', kv('الاسم / Name', x.exporter_name || co.name) + kv('العنوان / Address', x.exporter_address || co.address) + kv('الرقم الضريبي / Tax Reg. No.', x.exporter_tax || co.tax) + kv('سجل المصدرين / Exporter Reg. No.', x.exporter_reg))}
      ${box('المستورد / Importer', kv('الاسم / Name', x.importer_name) + kv('الدولة / Country', x.importer_country) + kv('العنوان / Address', x.importer_address) + kv('الرقم الضريبي أو التجاري / Tax or Commercial ID', x.importer_id))}
    </tr><tr>
      <td colspan="2" style="border:1px solid #cbd5e1;padding:6px 8px;border-radius:6px">
        <div style="font-weight:700;margin-bottom:4px">الشحن / Shipping</div>
        <div style="font-size:11.5px;line-height:1.6;display:flex;gap:18px;flex-wrap:wrap">
          <span><span style="color:#64748b">Incoterms / شرط التسليم:</span> ${esc(x.incoterm || '—')}</span>
          <span dir="auto"><span style="color:#64748b">Port of Loading / ميناء الشحن:</span> ${esc(x.port_loading || '—')}</span>
          <span dir="auto"><span style="color:#64748b">Port of Discharge / ميناء الوصول:</span> ${esc(x.port_discharge || '—')}</span>
          <span dir="auto"><span style="color:#64748b">Country of Origin / بلد المنشأ:</span> ${esc(x.country_origin || '—')}</span>
        </div>
      </td>
    </tr></table>
    <table class="sheet-table">
      <thead><tr>
        <th class="c">كود الصنف (GS1/HS)<div style="font-weight:400;font-size:10px">Item Code (GS1/HS)</div></th>
        <th class="d">وصف البضاعة<div style="font-weight:400;font-size:10px">Description of Goods</div></th>
        <th class="c">الكمية والوحدة<div style="font-weight:400;font-size:10px">Quantity &amp; Unit</div></th>
        <th class="n">سعر الوحدة (${esc(cur)})<div style="font-weight:400;font-size:10px">Unit Price (${esc(cur)})</div></th>
        <th class="n">الإجمالي بالدولار (${esc(cur)})<div style="font-weight:400;font-size:10px">Amount (${esc(cur)})</div></th>
        <th class="n">سعر الصرف (EGP)<div style="font-weight:400;font-size:10px">Exchange Rate (EGP)</div></th>
        <th class="n">الإجمالي بالمصري (EGP)<div style="font-weight:400;font-size:10px">Amount (EGP)</div></th>
      </tr></thead>
      <tbody>${rows || '<tr><td colspan="7" class="d">لا توجد بنود / No items</td></tr>'}</tbody>
    </table>
    <div class="sheet-bottom">
      <div class="sheet-side" style="font-size:11.5px;line-height:1.7">
        <div><b>ضريبة القيمة المضافة / VAT:</b> 0% (تصدير / Export)</div>
        <div><b>سعر الصرف المطبق / Applied Rate:</b> ${fxr ? n4f(fxr) + ' EGP / ' + esc(cur) : '—'}</div>
        <div><b>المعادل بالجنيه المصري / EGP Equivalent:</b> ${n2(totEgp)} EGP</div>
      </div>
      <table class="sheet-totals"><tbody>
        <tr><td class="tl">إجمالي البضاعة / Total Goods (${esc(cur)})</td><td class="n">${n2f(totFx)}</td></tr>
        <tr><td class="tl">ضريبة القيمة المضافة / VAT 0%</td><td class="n">0.00</td></tr>
        <tr class="strong"><td class="tl">الإجمالي / Grand Total (${esc(cur)})</td><td class="n">${n2f(totFx)}</td></tr>
      </tbody></table>
    </div>
    <div class="sheet-tafqit" data-no-i18n>فقط <b>${esc(tafqitFx(totFx, cur))}</b> لا غير</div>
    <div class="sheet-tafqit" style="direction:ltr;text-align:left" data-no-i18n>Say: <b>${esc(numWordsEN(Math.floor(totFx)))} ${esc(cur)}${Math.round((totFx % 1) * 100) ? ' and ' + esc(numWordsEN(Math.round((totFx % 1) * 100))) + ' cents' : ' only'}</b></div>
    <div class="sn" dir="rtl" style="text-align:right">هذه الفاتورة تُقدَّم للجمارك وغرفة التجارة والبنك.</div>
    <div class="sn" dir="ltr" style="text-align:left">This invoice is submitted to customs, the chamber of commerce and the bank.</div>
    <div class="sheet-sigs"><div class="sg"><span>المُصدِّر / Exporter</span><i></i></div><div class="sg"><span>المحاسب / Accountant</span><i></i></div><div class="sg"><span>الختم / Company Stamp</span><i></i></div></div>
    <div class="sheet-foot"><span>${esc(co.footer || '')}</span><span>${esc(o.appName || 'سند فاينانس')}</span></div>
  </div>`;
}

// قائمة التعبئة: بتتولد من فاتورة التصدير — الأصناف والكميات، وخانات الطرود والأوزان تتكتب بإيده
function packingListHtml(o) {
  const co = sheetCo();
  const x = o.doc || {};
  const L = o.lines || [];
  const rows = L.map((l, i) => `<tr>
      <td class="c">${i + 1}</td>
      <td class="c">${esc(l.code || '')}</td>
      <td class="d">${esc(l.desc || '')}</td>
      <td class="c">${esc(String(l.qty))}</td>
      <td class="c">${esc(l.unit || '')}</td>
      <td class="c"></td><td class="c"></td><td class="c"></td>
    </tr>`).join('');
  const kv = (k, v) => `<div dir="auto"><span style="color:#64748b">${k}:</span> ${esc(v || '—')}</div>`;
  return `<div class="sheet" dir="rtl">
    <div class="sheet-head">
      <div class="sheet-logo"><img src="${co.logo ? esc(co.logo) : '/logo.svg'}" alt=""><div><b>${esc(x.exporter_name || co.name)}</b><small>Packing List · قائمة تعبئة</small></div></div>
      <div class="sheet-co">
        ${x.exporter_address || co.address ? `<div dir="auto">${esc(x.exporter_address || co.address)}</div>` : ''}
        ${x.exporter_tax || co.tax ? `<div dir="auto">Tax Reg. No. / ر.ض: ${esc(x.exporter_tax || co.tax)}</div>` : ''}
      </div>
    </div>
    <div class="sheet-title"><h1>قائمة تعبئة / Packing List</h1></div>
    <div class="sheet-meta">
      <div><b>فاتورة التصدير / Export Invoice:</b> ${esc(o.docNo || '')}</div>
      <div><b>التاريخ / Date:</b> ${esc(dmyD(o.date))}</div>
      <div><b>الوجهة / Destination:</b> ${esc(x.importer_country || '—')}</div>
    </div>
    <table style="width:100%;border-collapse:separate;border-spacing:0 6px;margin:4px 0 8px"><tr>
      <td style="width:50%;vertical-align:top;border:1px solid #cbd5e1;padding:6px 8px;border-radius:6px">
        <div style="font-weight:700;margin-bottom:4px">المُصدِّر / Exporter</div>
        <div style="font-size:11.5px;line-height:1.5">${kv('Name / الاسم', x.exporter_name || co.name)}${kv('Address / العنوان', x.exporter_address || co.address)}${kv('Exporter Reg. No. / سجل المصدرين', x.exporter_reg)}</div>
      </td>
      <td style="width:50%;vertical-align:top;border:1px solid #cbd5e1;padding:6px 8px;border-radius:6px">
        <div style="font-weight:700;margin-bottom:4px">المستورد / Importer</div>
        <div style="font-size:11.5px;line-height:1.5">${kv('Name / الاسم', x.importer_name)}${kv('Country / الدولة', x.importer_country)}${kv('Address / العنوان', x.importer_address)}</div>
      </td>
    </tr><tr>
      <td colspan="2" style="border:1px solid #cbd5e1;padding:6px 8px;border-radius:6px;font-size:11.5px;line-height:1.6">
        <span><span style="color:#64748b">Incoterms:</span> ${esc(x.incoterm || '—')}</span> ·
        <span><span style="color:#64748b">Port of Loading:</span> ${esc(x.port_loading || '—')}</span> ·
        <span><span style="color:#64748b">Port of Discharge:</span> ${esc(x.port_discharge || '—')}</span> ·
        <span><span style="color:#64748b">Country of Origin:</span> ${esc(x.country_origin || '—')}</span>
      </td>
    </tr></table>
    <table class="sheet-table">
      <thead><tr>
        <th class="c">#</th>
        <th class="c">كود الصنف (GS1/HS)<div style="font-weight:400;font-size:10px">Item Code</div></th>
        <th class="d">وصف البضاعة<div style="font-weight:400;font-size:10px">Description of Goods</div></th>
        <th class="c">الكمية<div style="font-weight:400;font-size:10px">Quantity</div></th>
        <th class="c">الوحدة<div style="font-weight:400;font-size:10px">Unit</div></th>
        <th class="c">عدد الطرود<div style="font-weight:400;font-size:10px">Packages</div></th>
        <th class="c">الوزن الصافي<div style="font-weight:400;font-size:10px">Net Weight</div></th>
        <th class="c">الوزن القائم<div style="font-weight:400;font-size:10px">Gross Weight</div></th>
      </tr></thead>
      <tbody>${rows || '<tr><td colspan="8" class="d">لا توجد بنود / No items</td></tr>'}</tbody>
    </table>
    <div class="sn" dir="rtl" style="text-align:right">خانات الطرود والأوزان بتتكتب بالإيد: لا يوجد أوزان مسجلة على الأصناف.</div>
    <div class="sn" dir="ltr" style="text-align:left">Packages and weights are filled in by hand; no weights are recorded per item.</div>
    <div class="sheet-sigs"><div class="sg"><span>المُصدِّر / Exporter</span><i></i></div><div class="sg"><span>المخزن / Warehouse</span><i></i></div><div class="sg"><span>المستلم / Received by</span><i></i></div></div>
    <div class="sheet-foot"><span>${esc(co.footer || '')}</span><span>${esc(o.appName || 'سند فاينانس')}</span></div>
  </div>`;
}

// شهادة منشأ: بتتولد من فاتورة التصدير، بتقدم لغرفة التجارة — بتتحفظ فيها بيانات المستند والبضاعة والمنشأ
function certOriginHtml(o) {
  const co = sheetCo();
  const x = o.doc || {};
  const L = o.lines || [];
  const rows = L.map((l, i) => `<tr><td class="c">${i + 1}</td><td class="c">${esc(l.code || '')}</td><td class="d">${esc(l.desc || '')}</td><td class="c">${esc(String(l.qty))} ${esc(l.unit || '')}</td></tr>`).join('');
  const kv = (k, v) => `<div dir="auto"><span style="color:#64748b">${k}:</span> ${esc(v || '—')}</div>`;
  return `<div class="sheet" dir="rtl">
    <div class="sheet-head">
      <div class="sheet-logo"><img src="${co.logo ? esc(co.logo) : '/logo.svg'}" alt=""><div><b>${esc(x.exporter_name || co.name)}</b><small>Certificate of Origin · شهادة منشأ</small></div></div>
      <div class="sheet-co">
        ${x.exporter_address || co.address ? `<div dir="auto">${esc(x.exporter_address || co.address)}</div>` : ''}
        ${x.exporter_tax || co.tax ? `<div dir="auto">Tax Reg. No. / ر.ض: ${esc(x.exporter_tax || co.tax)}</div>` : ''}
        ${x.exporter_reg ? `<div dir="auto">Exporter Reg. No. / سجل المصدرين: ${esc(x.exporter_reg)}</div>` : ''}
      </div>
    </div>
    <div class="sheet-title"><h1>شهادة منشأ / Certificate of Origin</h1></div>
    <div class="sheet-meta">
      <div><b>الفاتورة / Invoice No.:</b> ${esc(o.docNo || '')}</div>
      <div><b>التاريخ / Date:</b> ${esc(dmyD(o.date))}</div>
      <div><b>بلد المنشأ / Country of Origin:</b> ${esc(x.country_origin || '—')}</div>
    </div>
    <table style="width:100%;border-collapse:separate;border-spacing:0 6px;margin:4px 0 8px"><tr>
      <td style="width:50%;vertical-align:top;border:1px solid #cbd5e1;padding:6px 8px;border-radius:6px">
        <div style="font-weight:700;margin-bottom:4px">المُصدِّر / Exporter</div>
        <div style="font-size:11.5px;line-height:1.5">${kv('Name / الاسم', x.exporter_name || co.name)}${kv('Address / العنوان', x.exporter_address || co.address)}</div>
      </td>
      <td style="width:50%;vertical-align:top;border:1px solid #cbd5e1;padding:6px 8px;border-radius:6px">
        <div style="font-weight:700;margin-bottom:4px">المستورد / Consignee</div>
        <div style="font-size:11.5px;line-height:1.5">${kv('Name / الاسم', x.importer_name)}${kv('Country / الدولة', x.importer_country)}${kv('Address / العنوان', x.importer_address)}</div>
      </td>
    </tr><tr>
      <td colspan="2" style="border:1px solid #cbd5e1;padding:6px 8px;border-radius:6px;font-size:11.5px;line-height:1.6">
        <span><span style="color:#64748b">Incoterms:</span> ${esc(x.incoterm || '—')}</span> ·
        <span><span style="color:#64748b">Port of Loading:</span> ${esc(x.port_loading || '—')}</span> ·
        <span><span style="color:#64748b">Port of Discharge:</span> ${esc(x.port_discharge || '—')}</span>
      </td>
    </tr></table>
    <table class="sheet-table">
      <thead><tr>
        <th class="c">#</th>
        <th class="c">كود الصنف (GS1/HS)<div style="font-weight:400;font-size:10px">Item Code (GS1/HS)</div></th>
        <th class="d">وصف البضاعة<div style="font-weight:400;font-size:10px">Description of Goods</div></th>
        <th class="c">الكمية<div style="font-weight:400;font-size:10px">Quantity</div></th>
      </tr></thead>
      <tbody>${rows || '<tr><td colspan="4" class="d">لا توجد بنود / No items</td></tr>'}</tbody>
    </table>
    <div class="sn" dir="rtl" style="margin-top:8px;text-align:right">نشهد بأن البضاعة المذكورة أعلاه من منشأ <b>${esc(x.country_origin || '—')}</b> وتم تصنيعها في جمهورية مصر العربية.</div>
    <div class="sn" dir="ltr" style="text-align:left">We hereby certify that the goods described above originate in <b>${esc(x.country_origin || '—')}</b>.</div>
    <div class="sn" dir="rtl" style="text-align:right">الخانات دي بتتقدم لغرفة التجارة للتصديق قبل الجمارك والبنك.</div>
    <div class="sn" dir="ltr" style="text-align:left">To be presented to the chamber of commerce for certification.</div>
    <div class="sheet-sigs"><div class="sg"><span>المُصدِّر / Exporter</span><i></i></div><div class="sg"><span>غرفة التجارة / Chamber of Commerce</span><i></i></div><div class="sg"><span>الختم / Stamp</span><i></i></div></div>
    <div class="sheet-foot"><span>${esc(co.footer || '')}</span><span>${esc(o.appName || 'سند فاينانس')}</span></div>
  </div>`;
}
