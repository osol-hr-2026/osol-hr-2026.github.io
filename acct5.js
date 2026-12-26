// acct5.js — التسوية البنكية (v159): مطابقة حركة البنك مع كشف البنك + بنود تسوية بقيد محاسبي
'use strict';

const BR = { d: null, statement: '', note: '' };

VIEWS.acc_bankrecon = async () => {
  const sp = new URLSearchParams(location.hash.split('?')[1] || '');
  const qs = new URLSearchParams();
  if (sp.get('account_id')) qs.set('account_id', sp.get('account_id'));
  if (sp.get('date')) qs.set('date', sp.get('date'));
  BR.d = await api('/api/acc/bank-recon' + (qs.toString() ? '?' + qs : ''));
  // رصيد الكشف بيفتح فاضي دايمًا (أول تحميل، تغيير حساب، تغيير تاريخ). التسوية المحفوظة بتظهر كسطر مرجعي تحت بس.
  BR.statement = '';
  BR.note = '';
  brRender();
};

function brGo(field, v) {
  const d = BR.d; if (!d) return;
  const prev = d.account && d.account.id;
  const account = field === 'account_id' ? v : prev;
  let date = field === 'date' ? v : d.date;
  // تغيير الحساب: رصيد الكشف والتاريخ والتسوية المحفوظة بتتفضى، عشان أرقام بنك ما تفضلش على بنك تاني
  if (field === 'account_id' && String(v) !== String(prev)) {
    BR.statement = '';
    BR.note = '';
    date = todayStr();
    d.statement_balance = null;
    d.difference = null;
    d.last = null;
  }
  location.hash = '#/acc_bankrecon?account_id=' + encodeURIComponent(account || '') + '&date=' + encodeURIComponent(date || '');
}

function brCalc() {
  const d = BR.d; if (!d) return null;
  const pend = d.lines.filter((l) => !l.matched).reduce((t, l) => t + (Number(l.debit) || 0) - (Number(l.credit) || 0), 0);
  const adjusted = Math.round((d.system_balance - pend) * 100) / 100;
  const st = BR.statement === '' ? null : Math.round((Number(BR.statement) || 0) * 100) / 100;
  return { pending: Math.round(pend * 100) / 100, adjusted, statement: st, difference: st == null ? null : Math.round((st - adjusted) * 100) / 100 };
}

function brBar() {
  const c = brCalc(); if (!c) return '';
  const ok = c.difference != null && Math.abs(c.difference) < 0.005;
  const color = c.difference == null ? '#6b7280' : ok ? '#0a6b2d' : '#b3261e';
  return `<div class="kpis small">
    <div class="kpi"><div class="kn">${c.statement == null ? '—' : n2(c.statement)}</div><div class="kl">رصيد كشف البنك في ${esc(BR.d.date)}</div></div>
    <div class="kpi"><div class="kn">${n2(BR.d.system_balance)}</div><div class="kl">رصيد الدفاتر في ${esc(BR.d.date)}</div></div>
    <div class="kpi"><div class="kn">${n2(c.pending)}</div><div class="kl">صافي البنود المعلّقة (شيكات وإيداعات)</div></div>
    <div class="kpi"><div class="kn">${c.statement == null ? '—' : n2(c.adjusted)}</div><div class="kl">الرصيد المعدّل</div></div>
    <div class="kpi accent"><div class="kn" style="color:${color}">${c.difference == null ? '—' : n2(c.difference)}</div><div class="kl">${c.difference == null ? 'اكتب رصيد الكشف' : ok ? '✔ مطابق' : 'الفرق عن الكشف'}</div></div></div>`;
}

function brLineType(l) {
  if (l.matched) return '<span class="chip" style="background:#eef2fb;color:#2f5bb7">على الكشف</span>';
  return Number(l.debit) > Number(l.credit)
    ? '<span class="chip" style="background:#fdf4e7;color:#8a5a00">إيداع في الطريق</span>'
    : '<span class="chip" style="background:#fdeceb;color:#b3261e">شيك/دفعة لم تُصرف</span>';
}

function brRows() {
  const d = BR.d;
  const rows = d.lines.map((l) => `<tr class="${l.matched ? '' : 'muted'}">
    <td data-l="مطابق" style="text-align:center"><span class="print-only">${l.matched ? '✔' : '✖'}</span><input class="no-print" type="checkbox" ${l.matched ? 'checked' : ''} onchange="brToggle(${l.line_id},this.checked,this)" style="width:auto"></td>
    <td data-l="التاريخ">${esc(l.date)}</td><td data-l="القيد">${esc(l.number || '')}</td><td data-l="البيان">${esc(l.memo || '')}</td>
    <td data-l="مدين" class="num">${l.debit ? n2(l.debit) : ''}</td><td data-l="دائن" class="num">${l.credit ? n2(l.credit) : ''}</td>
    <td data-l="الحالة">${brLineType(l)}</td></tr>`).join('');
  return rows || '<tr><td colspan="7" class="muted">لا توجد بنود للمطابقة على الحساب لحد التاريخ ده.</td></tr>';
}

window.brToggle = (lineId, on, el) => {
  const l = (BR.d.lines || []).find((x) => Number(x.line_id) === Number(lineId));
  if (l) l.matched = on ? 1 : 0;
  const bar = document.getElementById('br-bar'); if (bar) bar.innerHTML = brBar();
  if (el && el.closest) el.closest('tr').classList.toggle('muted', !on);
};

window.brSave = async () => {
  const d = BR.d; if (!d || !d.account) return;
  if (d.read_only) return toast('الحساب ده للقراءة بس — التسوية بتتعمل على حسابات البنوك', true);
  if (BR.statement === '') return toast('اكتب رصيد كشف البنك الأول', true);
  const unmatched = d.lines.filter((l) => !l.matched).map((l) => l.line_id);
  try {
    await api('/api/acc/bank-recon', 'POST', { account_id: d.account.id, date: d.date, statement_balance: Number(BR.statement), unmatched, note: (document.getElementById('brNote') || {}).value || '' });
    toast('اتحفظت التسوية ✓');
    BR.statement = '';
    VIEWS.acc_bankrecon();
  } catch (e) { toast(e.message, true); }
};

// بنود التسوية: عمولة/فوائد مدينة/فوائد دائنة — كل بند بيتعمل بقيده على حسابه
window.brAdjust = (kind) => {
  const d = BR.d; if (!d || !d.account) return;
  if (d.read_only) return toast('الحساب ده للقراءة بس — بنود التسوية على حسابات البنوك', true);
  const a = (d.adjustments || {})[kind];
  if (!a) return toast('حساب البند غير موجود في الشجرة', true);
  const bg = modal('بند تسوية: ' + a.label, `<form id="brAdj">
    <p class="muted">${esc(a.label)} هيتعمل بقيد على حساب <b>${esc(a.code)} — ${esc(a.full_name || a.name)}</b> مقابل <b>${esc(d.account.name)}</b>، وبيظهر في التسوية كبند مش تعديل صامت على الرصيد.</p>
    <label class="f">التاريخ<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(esc(d.date))}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="date" value="${esc(d.date)}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
    <label class="f">المبلغ<input name="amount" type="number" step="0.01" min="0.01" required></label>
    <label class="f">البيان<input name="note" placeholder="${esc(a.label)}"></label>
    <div class="actions"><button type="submit">حفظ القيد</button><button type="button" class="ghost" onclick="this.closest('.modal-bg').remove()">إلغاء</button></div></form>`);
  bg.querySelector('#brAdj').onsubmit = async (ev) => {
    ev.preventDefault();
    const fd = new FormData(ev.target);
    try {
      const r = await api('/api/acc/bank-recon/adjust', 'POST', { kind, account_id: d.account.id, date: fd.get('date'), amount: fd.get('amount'), note: fd.get('note') });
      bg.remove(); toast('اتسجل القيد ' + r.journal);
      VIEWS.acc_bankrecon();
    } catch (e) { toast(e.message, true); }
  };
};

function brRender() {
  const d = BR.d;
  if (!d || !d.account) {
    render('acc_bankrecon', `<div class="card"><h2>التسوية البنكية</h2><p class="muted">لا توجد خزائن أو بنوك. أضف حساب بنكي من شاشة الخزائن والبنوك الأول.</p></div>`);
    return;
  }
  const accOpts = d.accounts.map((a) => `<option value="${a.id}" ${a.id === d.account.id ? 'selected' : ''}>${esc(a.code)} — ${esc(a.full_name || a.name)}${a.bank_acc_no ? ' · ' + esc(a.bank_acc_no) : ''}${a.read_only ? ' (أرشيف — قراءة فقط)' : ''}</option>`).join('');
  const ro = !!d.read_only;
  const roNote = ro ? `<p class="muted" style="color:#b3261e">الحساب ده مش حساب بنك ومعاه تسوية قديمة محفوظة — بيتعرض للقراءة بس. التسويات الجديدة بتتعمل على حسابات البنوك.</p>` : '';
  const last = d.last ? `<p class="muted">آخر تسوية محفوظة: ${esc(d.last.date)} برصيد كشف ${n2(d.last.statement_balance)}</p>` : '';
  const adjBtns = ro ? '' : Object.entries(d.adjustments || {}).map(([k, a]) => a ? `<button class="sm ghost" onclick="brAdjust('${k}')">+ ${esc(a.label)}</button>` : '').join(' ');
  const adjRows = (d.adjusting_entries || []).map((e) => `<tr><td data-l="التاريخ">${esc(e.date)}</td><td data-l="القيد">${esc(e.number)}</td><td data-l="البيان">${esc(e.memo || '')}</td><td data-l="مدين" class="num">${e.debit ? n2(e.debit) : ''}</td><td data-l="دائن" class="num">${e.credit ? n2(e.credit) : ''}</td></tr>`).join('');
  render('acc_bankrecon', `<div class="card">
    <div class="print-only">
      <h2 style="text-align:center;margin:0 0 4px">التسوية البنكية</h2>
      <p class="muted" style="text-align:center;margin:0 0 10px">${esc(d.account.code)} — ${esc(d.account.name)} · تاريخ الكشف ${esc(d.date)}</p>
    </div>
    <h2 class="no-print">التسوية البنكية</h2>
    <p class="muted no-print">اختار الحساب وتاريخ كشف البنك، شيل علامة الصح من أي حركة مش ظاهرة على الكشف (شيك لم اتصرفش أو إيداع في الطريق). البنود دي بتفضل معلّقة لحد ما تتحصّل. العمولات والفوائد بتتعمل بقيد من زراير بنود التسوية تحت، والفرق لازم يوصل صفر.</p>
    <div class="row no-print" style="gap:8px;align-items:end;flex-wrap:wrap">
      <label class="f">الحساب<select onchange="brGo('account_id',this.value)">${accOpts}</select></label>
      <label class="f">تاريخ الكشف<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(esc(d.date))}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" id="brDate" onchange="brGo('date',this.value)" value="${esc(d.date)}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
      <label class="f">رصيد الكشف<input id="brSt" type="number" step="0.01" value="${BR.statement}" oninput="BR.statement=this.value;document.getElementById('br-bar').innerHTML=brBar()"></label>
      <label class="f">ملاحظة<input id="brNote" value="${esc((d.last && d.last.note) || '')}"></label>
      <button onclick="brSave()" ${ro ? 'disabled' : ''}>حفظ التسوية</button>
      <button class="secondary" onclick="window.print()">طباعة</button>
    </div>
    <div id="br-bar" style="position:sticky;top:0;background:#fff;padding:6px 0;z-index:2">${brBar()}</div>
    ${roNote}
    ${last}
    ${adjBtns ? `<div class="row no-print" style="gap:6px;margin:8px 0;flex-wrap:wrap"><b style="font-size:13px">بنود تسوية بقيد:</b> ${adjBtns}</div>` : ''}
    <div class="table-wrap"><table class="grid stack"><thead><tr><th>مطابق</th><th>التاريخ</th><th>رقم القيد</th><th>البيان</th><th class="num">مدين</th><th class="num">دائن</th><th>الحالة</th></tr></thead><tbody>${brRows()}</tbody></table></div>
    ${adjRows ? `<h3 style="margin-top:14px">قيود التسوية المسجلة على الحساب</h3><div class="table-wrap"><table class="grid stack"><thead><tr><th>التاريخ</th><th>القيد</th><th>البيان</th><th class="num">مدين</th><th class="num">دائن</th></tr></thead><tbody>${adjRows}</tbody></table></div>` : ''}
    <p class="muted no-print">المطابق معناه إن الحركة ظاهرة على كشف البنك. غير المطابق بيتحفظ ويظهر تاني الشهر لحد ما يتحصّل أو يتصرف.</p>
  </div>`);
}
