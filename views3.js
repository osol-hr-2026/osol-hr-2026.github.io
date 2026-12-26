// views3.js - الرواتب وكشف الموظف وقسيمة الراتب
'use strict';

// ---------- الرواتب ----------
const PAY_MONTHS_AR = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
const payMonthAr = (ym) => { const p = String(ym || '').split('-'); const y = Number(p[0]); const m = Number(p[1]); return (PAY_MONTHS_AR[m - 1] || '') + (y ? ' ' + y : ''); };
VIEWS.payroll = async () => {
  const month = new URLSearchParams(location.hash.split('?')[1] || '').get('month') || thisMonth();
  let data = null;
  try { data = await api('/api/payroll/' + month); } catch (e) { /* لم تُحسب بعد */ }
  let rd = null;
  try { rd = await api('/api/payroll/' + month + '/readiness'); } catch (e) { /* المسير غير متاح */ }
  let aud = [];
  try { aud = await api('/api/payroll/' + month + '/audit'); } catch (e) { aud = []; }
  let impact = null;
  try { impact = await api('/api/payroll/' + month + '/impact'); } catch (e) { impact = null; }
  let cashAccs = [];
  try { cashAccs = await api('/api/acc/treasury'); } catch (e) { cashAccs = []; }

  let body = '';
  if (!data) {
    body = `<p class="muted">رواتب هذا الشهر لم تُحسب بعد. اضغط «احسب الرواتب» بعد استكمال الحضور والسلف والبنود.</p>`;
  } else {
    const showAbs = data.lines.some((l) => l.absence_deduction > 0);
    const rows = data.lines.map((l) => `
      <tr>
        <td>${esc(l.employee_name)}${(l.details && l.details.final_settlement) ? '<div style="font-size:.75em;color:#b45309">تصفية نهائية — آخر يوم خدمة' + (l.details.end_date ? ' (' + esc(l.details.end_date) + ')' : '') + '</div>' : ''}</td>
        <td class="num">${l.days_present}${(l.details && l.details.paid_leave_days) ? ' + ' + l.details.paid_leave_days + ' إجازة' : ''}</td>
        ${showAbs ? `<td class="num">${l.days_absent || '—'}</td>` : ''}
        <td class="num">${fmt(l.base_salary)}${(l.details && l.details.proration) ? `<div class="muted" style="font-size:.75em">× ${l.details.proration.basis_days}/${l.details.proration.month_days} = ${fmt(l.details.base_part)}${l.details.proration.basis === 'work_days' ? ' (أيام العمل)' : ' (أيام الشهر)'}</div>` : ''}</td>
        <td class="num pos">${l.entitlements ? fmt(l.entitlements) : '—'}</td>
        ${showAbs ? `<td class="num neg">${l.absence_deduction ? fmt(l.absence_deduction) : ((l.details && l.details.proration && l.days_absent) ? '<span class="muted" style="font-size:.75em">داخل النسبة</span>' : '—')}</td>` : ''}
        <td class="num neg">${fmt(l.insurance_employee)}</td>
        <td class="num neg">${fmt(l.tax)}</td>
        <td class="num neg">${l.advances_deducted ? fmt(l.advances_deducted) : '—'}</td>
        <td class="num neg">${(l.deductions - ((l.details && l.details.salary_paid) || 0)) > 0 ? fmt(l.deductions - ((l.details && l.details.salary_paid) || 0)) : '—'}</td>
        <td class="num">${(l.details && l.details.salary_paid) ? fmt(l.details.salary_paid) : '—'}</td>
        <td class="num"><b>${fmt(l.net)}</b>${(l.details && l.details.shortfall) ? `<div style="font-size:.75em;color:#b45309">مستحق على الموظف: ${fmt(l.details.shortfall)}</div>` : ''}</td>
        <td class="num"><button class="sm ghost" onclick="openPayslip(${l.employee_id},'${month}')">قسيمة</button></td>
      </tr>`).join('');
    const tot = (k) => data.lines.reduce((t, l) => t + l[k], 0);
    body = `
      <div class="kpis small">
        <div class="kpi"><div class="kn">${fmt(tot('gross'))}</div><div class="kl">إجمالي المستحق</div></div>
        <div class="kpi"><div class="kn">${fmt(tot('total_deductions'))}</div><div class="kl">إجمالي المستقطع والمدفوع</div></div>
        <div class="kpi accent"><div class="kn">${fmt(tot('net'))}</div><div class="kl">صافي المستحق</div></div>
        <div class="kpi"><div class="kn">${data.lines.length}<small> موظف</small></div><div class="kl">عدد الموظفين</div></div>
      </div>
      <div class="table-wrap"><table class="grid"><thead><tr>
        <th>الموظف</th><th>حضور</th>${showAbs ? '<th>غياب</th>' : ''}<th>الأساسي</th><th>مستحقات</th>
        ${showAbs ? '<th>خصم غياب</th>' : ''}<th>تأمينات</th><th>ضريبة</th><th>سلف</th><th>مستقطعات</th><th>مدفوع من الراتب</th><th>الصافي</th><th></th>
      </tr></thead><tbody>${rows}
      <tr style="font-weight:700;background:var(--accent)">
        <td>الإجمالي</td><td></td>${showAbs ? '<td></td>' : ''}
        <td class="num">${fmt(tot('base_salary'))}</td><td class="num">${fmt(tot('entitlements'))}</td>
        ${showAbs ? `<td class="num">${fmt(tot('absence_deduction'))}</td>` : ''}<td class="num">${fmt(tot('insurance_employee'))}</td>
        <td class="num">${fmt(tot('tax'))}</td><td class="num">${fmt(tot('advances_deducted'))}</td>
        <td class="num">${fmt(tot('deductions') - data.lines.reduce((t, l) => t + ((l.details && l.details.salary_paid) || 0), 0))}</td><td class="num">${fmt(data.lines.reduce((t, l) => t + ((l.details && l.details.salary_paid) || 0), 0))}</td><td class="num">${fmt(tot('net'))}</td><td></td>
      </tr></tbody></table></div>
      <p class="muted" style="margin-top:8px">حُسبت بواسطة ${esc(data.run.created_by)} في ${new Date(data.run.created_at).toLocaleString('ar-EG')}. إعادة الحساب تلغي السابقة وتُرجع السلف ثم تخصمها من جديد.</p>`;
  }

  const stage = rd ? rd.stage : 'none';
  const STAGES = [['draft', 'تحت المراجعة'], ['approved', 'معتمد'], ['posted', 'مرحّل'], ['locked', 'مقفول']];
  const stageIdx = STAGES.findIndex(([k]) => k === stage);
  const stageBar = `<div class="od-steps">
    ${STAGES.map(([k, v], i) => `<span class="od-step${stage === k ? ' on' : (stageIdx > i ? ' done' : '')}"><span class="n">${i + 1}</span>${v}</span>`).join('<span class="od-step-sep">←</span>')}
    <span class="muted" style="margin-inline-start:6px;font-size:12px">${rd && rd.run && rd.run.approved_by ? 'اعتمده ' + esc(rd.run.approved_by) + ' في ' + new Date(rd.run.approved_at).toLocaleString('ar-EG') : ''}</span>
  </div>`;
  // تنبيه: الشهر مرحّل بأرقام مختلفة عن الإعدادات الحالية — إعادة الحساب هتغيّر الصافي والقيد المرحّل مش هيطابق
  const impactBanner = (impact && impact.warn) ? `<div class="od-card app-note" style="border-color:#f3c2c2;background:#fff6f6">
    <div class="od-card-h" style="background:#fff6f6;border-bottom-color:#f3c2c2"><b style="color:#b91c1c">تنبيه: إعادة حساب الشهر ده هتغيّر أرقامه</b></div>
    <div class="od-card-b">الشهر ده ${impact.posted ? 'مرحّل بقيد استحقاق' : 'محسوب'} بأرقام مختلفة عن إعدادات النهارده. لو أعدت حسابه، إجمالي الصافي هيتغيّر من <b>${fmt(impact.stored_net)}</b> لـ<b>${fmt(impact.new_net)}</b>، ${impact.posted ? 'والقيد المرحّل لن يطابق الأرقام الجديدة.' : ''}
    ${impact.diffs.length ? `<ul style="margin:6px 0 0;padding-inline-start:18px">${impact.diffs.map((d) => `<li>${esc(d.name)}: ${fmt(d.stored_net)} → ${fmt(d.new_net)}</li>`).join('')}</ul>` : ''}</div></div>` : '';
  const asOfLine = (data && data.run && data.run.as_of)
    ? `<div style="margin:6px 0;font-size:.9em" class="muted">محسوب حتى تاريخ: <b>${esc(data.run.as_of)}</b>${data.run.as_of < month + '-31' && data.run.as_of.slice(0, 7) === month ? ' — مسير جزئي، الأيام التالية ليست غيابًا' : ''}</div>`
    : '';
  // v596: كارت فحص الجاهزية بيتبني من دالة عشان يتحدّث لوحده من غير ما الشاشة كلها تتعاد
  const rdCard = (r) => {
    const st2 = r.stage || 'none';
    return `<div class="od-card">
    <div class="od-card-h"><b>فحص الجاهزية</b> ${['posted', 'locked'].includes(st2) ? `<span class="od-chip ok">المسير ${st2 === 'locked' ? 'مقفول' : 'مرحّل'}</span>` : (r.blockers ? `<span class="od-chip bad">${r.blockers} مانع</span>` : '<span class="od-chip ok">جاهز للاعتماد</span>')}${r.warnings ? `<span class="od-chip warn">${r.warnings} تنبيه</span>` : ''}<span class="muted" style="font-size:11px;margin-inline-start:6px">آخر فحص ${new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })}</span></div>
    <div class="od-card-b"><ul class="od-checks">
      ${(r.items || []).map((i) => `<li><span class="od-ic ${i.ok ? 'ok' : (i.blocker ? 'bad' : 'warn')}">${i.ok ? '✔' : (i.blocker ? '✖' : '!')}</span><span><b>${esc(i.label)}</b> — <span class="muted">${esc(i.detail)}</span></span></li>`).join('')}
    </ul></div></div>`;
  };
  const readyPanel = rd ? `<div id="rdWrap">${rdCard(rd)}</div>` : '';
  window.__rdCard = rdCard;
  window.__rdMonth = month;
  // المحاسب بيدخل ويحسب ويطبع بس — خطوات الاعتماد والترحيل والقفل والحذف للمدير وحده (والسيرفر بيرفضها كمان)
  const OWNER = !state.me || state.me.role === 'admin';
  const payTools = [
    `<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="شهر/سنة" value="${moyOf(month)}" onchange="dtmSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="month" id="payMonth" value="${month}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtmOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span>`,
    (stage === 'none' || stage === 'draft') ? `<button type="button" onclick="runPayroll('${month}')">${stage === 'draft' ? 'أعد الحساب' : 'احسب الرواتب'}</button>` : '',
    (OWNER && stage === 'draft') ? `<button type="button" onclick="payrollApprove('${month}')">اعتماد المسير</button>` : '',
    (OWNER && stage === 'draft') ? `<button type="button" class="ghost danger" onclick="payrollDelete('${month}')">حذف المسير</button>` : '',
    (OWNER && stage === 'approved') ? `<button type="button" class="ghost" onclick="payrollUnapprove('${month}')">فك الاعتماد</button>` : '',
    (OWNER && stage === 'approved') ? `<button type="button" onclick="payrollPost('${month}')">ترحيل للدفتر</button>` : '',
    (OWNER && stage === 'posted') ? `<button type="button" class="ghost" onclick="payrollUnpost('${month}')">فك الترحيل</button>` : '',
    (OWNER && stage === 'posted' && !(data && data.gl && data.gl.settled_journals) && !(data && data.payreq)) ? `<button type="button" onclick="payrollPayRequest('${month}')">طلب صرف من الخزينة</button>` : '',
    (data && data.gl && data.gl.accrual_journals) ? `<button type="button" class="ghost" onclick="location.hash='#/acc_payjv?month=${month}&kind=accrual'">طباعة قيد الاستحقاق</button>` : '',
    (data && data.gl && data.gl.settled_journals) ? `<button type="button" class="ghost" onclick="location.hash='#/acc_payjv?month=${month}&kind=pay'">طباعة قيد السداد</button>` : '',
    (OWNER && stage === 'posted') ? `<button type="button" onclick="payrollLock('${month}')">قفل الشهر</button>` : '',
    (OWNER && stage === 'locked') ? `<button type="button" class="ghost" onclick="payrollUnlock('${month}')">فك القفل</button>` : '',
    data ? `<button type="button" class="ghost" onclick="printAllPayslips('${month}')">طباعة كل القسائم</button>` : '',
    data ? `<button type="button" class="ghost" onclick="payrollExcel('${month}')">تصدير إكسل</button>` : '',
    data ? `<button type="button" class="ghost" onclick="payrollBankFile('${month}')">ملف تحويل بنكي</button>` : '',
    data ? `<button type="button" class="ghost" onclick="insForm('${month}',1)">نموذج 1 تأمينات</button>` : '',
    data ? `<button type="button" class="ghost" onclick="insForm('${month}',2)">نموذج 2 تأمينات</button>` : ''
  ].filter(Boolean).join('');

  const glCard = (rd && ['posted', 'locked'].includes(stage)) ? `<div class="od-card"><div class="od-card-b">
    <b>الدفتر</b> — ${(data && data.gl && data.gl.settled_journals) ? '<span class="pos">الاستحقاق مرحّل والرواتب اتسددت</span>' : (data && data.payreq) ? '<span style="color:#b45309">الاستحقاق مرحّل — طلب صرف مستني الخزينة</span>' : '<span style="color:#b45309">الاستحقاق مرحّل — السداد لم يتم بعد</span>'}
    ${(!(data && data.gl && data.gl.settled_journals) && stage === 'posted' && !(data && data.payreq)) ? `<div style="margin-top:8px;font-size:.9em" class="muted">الصرف أصبح من الخزينة: اطلب الصرف من هنا، وبعدها بتتصدر سند صرف نقدية من شاشة <a href="#/acc_vouchers?kind=payment">سندات القبض والصرف</a>.</div>` : ''}
    ${(!(data && data.gl && data.gl.settled_journals) && data && data.payreq) ? `<div style="margin-top:8px;font-size:.9em" class="muted">طلب الصرف اتسجل ${esc(new Date(data.payreq.at).toLocaleString('ar-EG'))} بواسطة ${esc(data.payreq.by_user)} — السند بيتصدر من شاشة <a href="#/acc_vouchers?kind=payment">سندات القبض والصرف</a>.</div>` : ''}
  </div></div>` : '';

  const AUD = { calc: 'حساب', approve: 'اعتماد', unapprove: 'فك اعتماد', post: 'ترحيل', unpost: 'فك ترحيل', settle: 'سداد', lock: 'قفل', unlock: 'فك قفل', delete: 'حذف', payreq: 'طلب صرف', payvoucher: 'سند صرف' };
  const audCard = aud.length ? `<div class="od-card"><div class="od-card-b"><b>سجل المسير</b><ul style="margin:6px 0 0;padding-inline-start:18px">${aud.map((a) => `<li style="margin:2px 0;font-size:.9em">${esc(AUD[a.action] || a.action)} — ${esc(a.note || '')} <span class="muted">(${esc(a.by_user)} · ${new Date(a.at).toLocaleString('ar-EG')})</span></li>`).join('')}</ul></div></div>` : '';

  render('payroll', `
    <div class="card report">
      <div class="report-head">
        <div><h2 class="page-title">رواتب الشهر</h2><p class="muted">${payMonthAr(month)}</p></div>
        <div class="report-tools">${payTools}</div>
      </div>
      ${stageBar}${impactBanner}${asOfLine}${readyPanel}${glCard}${audCard}${body}
    </div>`);
  document.getElementById('payMonth').onchange = (e) => { location.hash = '#/payroll?month=' + e.target.value; };
  // v596: لو اعتمد دفتر حضور في تاب تاني أو رجع للصفحة بعد ما اعتمد، الفحص بيتحدّث لوحده
  if (!window.__rdHook) {
    window.__rdHook = true;
    const rdRefresh = async () => {
      if (document.hidden) return;
      if (!String(location.hash || '').startsWith('#/payroll')) return;
      const el = document.getElementById('rdWrap');
      if (!el || !window.__rdMonth || !window.__rdCard) return;
      try {
        const r2 = await api('/api/payroll/' + window.__rdMonth + '/readiness');
        if (r2 && r2.items && document.getElementById('rdWrap')) document.getElementById('rdWrap').innerHTML = window.__rdCard(r2);
      } catch (e) { /* offline */ }
    };
    document.addEventListener('visibilitychange', rdRefresh);
    window.addEventListener('focus', rdRefresh);
  }
};

async function runPayroll(month) {
  let imp = null;
  try { imp = await api('/api/payroll/' + month + '/impact'); } catch (e) { imp = null; }
  let msg = 'حساب رواتب ' + month + '؟ أي حساب سابق لنفس الشهر سيُلغى ويُعاد.';
  if (imp && imp.warn) msg = 'تنبيه: هذا الشهر مرحّل بقيد استحقاق بأرقام مختلفة عن إعدادات اليوم.\nإعادة الحساب هتغيّر إجمالي الصافي من ' + imp.stored_net + ' لـ' + imp.new_net + '، والقيد المرحّل لن يطابق.\n\n' + msg;
  if (!await appConfirm(msg)) return;
  try {
    const r = await api('/api/payroll/run', 'POST', { month });
    toast('تم حساب رواتب ' + r.count + ' موظف');
    VIEWS.payroll();
  } catch (e) { toast(e.message, true); }
}

// مراحل المسير: اعتماد / فك اعتماد / حذف / قفل / فك قفل
async function payrollApprove(month) {
  let rd = null;
  try { rd = await api('/api/payroll/' + month + '/readiness'); } catch (e) { /* غير متاح */ }
  if (rd && rd.blockers) return toast('فيه ' + rd.blockers + ' مانع — بص على فحص الجاهزية تحت', true);
  if (!await appConfirm('اعتماد مسير ' + month + '؟ بعد الاعتماد الأرقام بتتجمد ومينفعش إعادة الحساب غير بعد فك الاعتماد.')) return;
  try { await api('/api/payroll/' + month + '/approve', 'POST', {}); toast('المسير اتعتمد'); VIEWS.payroll(); } catch (e) { toast(e.message, true); }
}
async function payrollUnapprove(month) {
  const reason = await appPrompt('فك اعتماد مسير رواتب ' + month + '؟\nهيرجع «تحت المراجعة» وتصبح أرقامه قابلة للتغيير.\nاكتب سبب فك الاعتماد (هيتسجل):');
  if (reason === null) return;
  try { await api('/api/payroll/' + month + '/unapprove', 'POST', { reason }); toast('رجع تحت المراجعة'); VIEWS.payroll(); } catch (e) { toast(e.message, true); }
}
async function payrollDelete(month) {
  if (!await appConfirm('حذف مسير رواتب ' + month + ' نهائيًا؟\nسيُمسح المسير وكل سطوره، وستعود السلف التي خُصمت.')) return;
  const reason = await appPrompt('سبب الحذف (هيتسجل):') || '';
  try { await api('/api/payroll/' + month, 'DELETE', { reason }); toast('المسير اتحذف'); VIEWS.payroll(); } catch (e) { toast(e.message, true); }
}
async function payrollPost(month) {
  if (!await appConfirm('ترحيل استحقاق رواتب ' + month + ' للدفتر؟ هيتعمل قيد: مصروف الرواتب والتأمينات (مدين) / ذمم الموظفين والتأمينات المستحقة (دائن). لو فكيت الترحيل القيد بيتمسح (لا يوجد قيد عكسي).')) return;
  try {
    const r = await api('/api/payroll/' + month + '/post', 'POST', {});
    toast('اترحّل ' + (r.accrual.journal ? r.accrual.journal.number : '') + ' · مصروف ' + fmt(r.accrual.gross) + ' · ذمم ' + fmt(r.accrual.payable));
    VIEWS.payroll();
  } catch (e) { toast(e.message, true); }
}
// طلب صرف الرواتب: بيسجّل الطلب بس — مفيش قيد ومفيش سند. الخزينة بتصدر سند الصرف من شاشة سندات القبض والصرف
async function payrollPayRequest(month) {
  if (!await appConfirm('طلب صرف رواتب ' + month + ' من الخزينة؟\nسيُسجل الطلب فقط — لا يوجد قيد ولا يُعمل سند هنا. تُصدر الخزينة سند الصرف من شاشة سندات القبض والصرف.')) return;
  try {
    await api('/api/payroll/' + month + '/payrequest', 'POST', {});
    toast('اتسجل طلب الصرف — الخزينة تصدر السند من شاشة سندات القبض والصرف');
    VIEWS.payroll();
  } catch (e) { toast(e.message, true); }
}
async function payrollUnpost(month) {
  const reason = await appPrompt('فك ترحيل قيد استحقاق رواتب ' + month + '؟\nقيد الشهر هيتحذف من الدفتر نهائيًا.\nاكتب سبب فك الترحيل (هيتسجل):');
  if (reason === null) return;
  try {
    const r = await api('/api/payroll/' + month + '/unpost', 'POST', { reason });
    toast('اتفك الترحيل — اتحذف ' + r.removed + ' قيد');
    VIEWS.payroll();
  } catch (e) { toast(e.message, true); }
}
async function payrollLock(month) {
  if (!await appConfirm('قفل شهر ' + month + '؟\nبعد القفل لا يوجد أي تعديل على الشهر غير بفك القفل.')) return;
  try { await api('/api/payroll/' + month + '/lock', 'POST', {}); toast('اتقفل'); VIEWS.payroll(); } catch (e) { toast(e.message, true); }
}
async function payrollUnlock(month) {
  const reason = await appPrompt('فك قفل شهر ' + month + '؟\nالشهر هيرجع مفتوح للتعديل.\nاكتب سبب فك القفل (هيتسجل):');
  if (reason === null) return;
  try { await api('/api/payroll/' + month + '/unlock', 'POST', { reason }); toast('اتفك'); VIEWS.payroll(); } catch (e) { toast(e.message, true); }
}

// ---------- كشف موظف ----------
VIEWS.statement = async () => {
  await loadBasics();
  const q = new URLSearchParams(location.hash.split('?')[1] || '');
  const isEmpView = state.me.role === 'employee';
  const empId = Number(q.get('emp')) || (isEmpView ? state.me.employee_id : 0);
  const month = q.get('month') || thisMonth();
  if (!empId) {
    if (isEmpView || !(state.employees || []).length) return render('statement', '<div class="card"><p class="muted">لا يوجد موظفون بعد.</p></div>');
    return render('statement', `<div class="card"><h2 class="page-title">كشف موظف</h2>
      <p class="muted">اختار الموظف والشهر، وبعدين اضغط «عرض».</p>
      <form class="row no-print" onsubmit="event.preventDefault();const f=this;if(!f.emp.value){toast('اختار الموظف الأول، وبعدين اضغط عرض',true);unstickBtn(f);return}location.hash='#/statement?emp='+f.emp.value+'&month='+f.month.value">
        <label class="f">الموظف<select name="emp"><option value="">— اختار الموظف —</option>${state.employees.map((e) => `<option value="${e.id}">${esc(e.name)}</option>`).join('')}</select></label>
        <label class="f">الشهر<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="شهر/سنة" value="${moyOf(month)}" onchange="dtmSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="month" name="month" value="${month}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtmOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
        <button type="submit">عرض</button>
      </form></div>`);
  }

  const d = await api(`/api/statement?employee_id=${empId}&month=${month}`);
  const hrsLv = Number(state.settings.weekly_leave_hours) || 6;
  const attList = d.attendance.map((a) => ({ date: a.date, html: `
    <tr><td class="num">${a.date}</td><td class="num">${a.check_in || '—'}</td><td class="num">${a.check_out || '—'}</td>
    <td class="num">${fmtMin(a.worked_minutes)}</td><td class="num">${a.late_minutes ? fmtMin(a.late_minutes) : '—'}</td>
    <td class="num">${a.overtime_minutes ? fmtMin(a.overtime_minutes) : '—'}</td></tr>` }));
  for (const l of d.leaves || []) {
    for (let day = 1; day <= 31; day++) {
      const ds = `${month}-${String(day).padStart(2, '0')}`;
      if (ds < l.start_date || ds > l.end_date) continue;
      const paid = PAID_LEAVE_TYPES.includes(l.type) && d.employee.pay_model === 'hourly';
      attList.push({ date: ds, html: `
    <tr class="leave-row"><td class="num">${ds}</td><td colspan="2"><b>إجازة: ${esc(LEAVE_NAMES[l.type] || l.type)}</b></td>
    <td class="num">${paid ? fmtMin(hrsLv * 60) + ' <small>(مدفوعة)</small>' : '—'}</td><td class="num">—</td><td class="num">—</td></tr>` });
    }
  }
  for (const h of d.holidays || []) attList.push({ date: h.date, html: `
    <tr class="leave-row"><td class="num">${h.date}</td><td colspan="2"><b>عطلة رسمية: ${esc(h.name)}</b></td><td class="num">—</td><td class="num">—</td><td class="num">—</td></tr>` });
  attList.sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0));
  const attRows = attList.map((x) => x.html).join('');
  const itemRows = d.items.map((i) => `
    <tr><td class="num">${itemBadge(i)}</td>
    <td>${esc(i.label)}</td><td class="num">${esc(itemDateOf(i))}</td><td class="num">${fmt(i.amount)}</td></tr>`).join('');
  const advRows = d.advances.map((a) => `
    <tr><td class="num">${a.date}</td><td class="num">${fmt(a.amount)}</td>
    <td class="num">${a.remaining > 0 ? fmt(a.remaining) : 'سُددت'}</td><td class="num">${a.deduct_month}</td></tr>`).join('');
  const p = d.payroll;

  render('statement', `
    <div class="card report">
      <div class="report-head"><div><h2 class="page-title">كشف موظف</h2>
      <p class="muted"><b>${esc(d.employee.name)}</b> — ${esc(d.employee.job_title || '')}</p></div></div>
      ${p ? `<div class="kpis small">
        <div class="kpi"><div class="kn">${fmt(p.gross)}</div><div class="kl">إجمالي المستحق</div></div>
        <div class="kpi"><div class="kn">${fmt(p.total_deductions)}</div><div class="kl">المستقطع والمدفوع</div></div>
        <div class="kpi accent"><div class="kn">${fmt(p.net)}</div><div class="kl">صافي المستحق</div></div>
        <div class="kpi"><div class="kn">${p.worked_hours}<small> س</small></div><div class="kl">ساعات الشهر</div></div>
      </div>` : ''}
      <form class="row" id="stForm">
        ${state.me.role !== 'employee' ? `<label class="f">الموظف<select name="emp">${empOpts(empId)}</select></label>` : ''}
        <label class="f">الشهر<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="شهر/سنة" value="${moyOf(month)}" onchange="dtmSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="month" name="month" value="${month}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtmOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
        <button type="submit">عرض</button>
        ${p ? `<button type="button" class="ghost" onclick="openPayslip(${empId},'${month}')">طباعة قسيمة الراتب</button>` : ''}
      </form>
      <p class="muted"><span>| الوردية: ${esc(d.employee.schedule_name || 'بدون')} (${d.employee.start_time || ''} - ${d.employee.end_time || ''}) | الأساسي: ${fmt(d.employee.base_salary)}</span></p>
    </div>
    <div class="card"><h2>حضور ${month}</h2>
      <div class="table-wrap"><table class="grid"><thead><tr><th>التاريخ</th><th>حضور</th><th>انصراف</th><th>العمل</th><th>تأخير</th><th>إضافي</th></tr></thead>
      <tbody>${attRows || '<tr><td colspan="6" class="muted">لا يوجد حضور مسجل</td></tr>'}</tbody></table></div>
    </div>
    <div class="card"><h2>مستحقات ومستقطعات ${month}</h2>
      <div class="table-wrap"><table class="grid"><thead><tr><th>النوع</th><th>البيان</th><th>التاريخ</th><th>المبلغ</th></tr></thead>
      <tbody>${itemRows || '<tr><td colspan="4" class="muted">لا توجد بنود</td></tr>'}</tbody></table></div>
    </div>
    <div class="card"><h2>السلف</h2>
      <div class="table-wrap"><table class="grid"><thead><tr><th>التاريخ</th><th>المبلغ</th><th>المتبقي</th><th>شهر الخصم</th></tr></thead>
      <tbody>${advRows || '<tr><td colspan="4" class="muted">لا توجد سلف</td></tr>'}</tbody></table></div>
    </div>
    ${p ? `<div class="card"><h2>راتب ${month}</h2>
      <table class="grid"><tbody>
        <tr><td>إجمالي المستحق</td><td class="num pos">${fmt(p.gross)}</td></tr>
        <tr><td>إجمالي المستقطع (تأمينات + ضريبة + سلف + خصومات)</td><td class="num neg">${fmt(p.total_deductions)}</td></tr>
        <tr style="font-weight:700"><td>صافي المستحق</td><td class="num">${fmt(p.net)}</td></tr>
      </tbody></table></div>` : `<div class="card"><p class="muted">راتب هذا الشهر لم يُحسب بعد.</p></div>`}
  `);
  document.getElementById('stForm').onsubmit = (ev) => {
    ev.preventDefault();
    const f = new FormData(ev.target);
    const emp = f.get('emp') || empId;
    location.hash = `#/statement?emp=${emp}&month=${f.get('month')}`;
  };
};

// ---------- قسيمة الراتب (للطباعة / PDF) ----------
function payslipHtml(d, month, pay) {
  const p = d.payroll;
  const det = p.details || {};
  const money = (x) => (Number(x) || 0).toLocaleString('en-EG', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ج.م';
  const isHourly = det.pay_model === 'hourly';
  const entSum = (det.ent_items || []).reduce((t, i) => t + i.amount, 0);
  const premSum = (det.premiums || []).reduce((t, i) => t + i.amount, 0);
  const hoursPay = Math.round((p.gross - entSum - premSum) * 100) / 100; // صافي أجر الساعات كما حُسب فعلًا
  const hoursRow = isHourly
    ? `<tr><td>أجر الساعات (${p.worked_hours} س × ${det.hourly_rate})</td><td class="num">+ ${money(hoursPay)}</td></tr>`
    : `<tr><td>${det.proration ? 'المرتب الأساسي الشهري' : 'المرتب الأساسي'}</td><td class="num">${money(p.base_salary)}</td></tr>`;
  return `<div class="payslip">
      ${state.settings.company_logo ? `<img class="payslip-logo" src="${esc(state.settings.company_logo)}" alt="">` : ''}
      <h2>${esc(state.settings.company_name || PRODUCT_NAME)}</h2>
      <div class="sub">قسيمة راتب شهر ${month}</div>
      <table><tbody>
        <tr><td>الموظف</td><td><b>${esc(d.employee.name)}</b> (${esc(d.employee.code)})</td></tr>
        <tr><td>الوظيفة</td><td>${esc(d.employee.job_title || '—')}</td></tr>
        <tr><td>أيام الحضور</td><td>${p.days_present} يوم</td></tr>
        ${!isHourly ? (() => {
          const rest = Number(det.paid_leave_days || 0), unpaid = Number(p.days_absent || 0);
          const basis = det.proration ? Number(det.proration.basis_days) : Number(p.days_present || 0) + rest - unpaid;
          const month = det.proration ? Number(det.proration.month_days) : Number(p.days_required || 0);
          const bits = ['حضور ' + (p.days_present || 0)];
          if (rest) bits.push('+ راحة مدفوعة ' + rest);
          if (unpaid) bits.push('− بدون أجر ' + unpaid);
          return `<tr><td>معادلة أيام الأجر</td><td>${bits.join(' ')} = <b>${basis}</b> يوم من ${month}${unpaid ? ' <span class="muted">(الفرق ' + unpaid + ' يوم بدون أجر)</span>' : ''}${rest ? ' <span class="muted">(الراحة المدفوعة محسوبة ضمن الأجر)</span>' : ''}</td></tr>`;
        })() : ''}
        ${det.paid_leave_days ? `<tr><td>إجازة أسبوعية مدفوعة (أحد)</td><td>${det.paid_leave_days} يوم (${det.paid_leave_hours} س)</td></tr>` : ''}
        ${!isHourly ? `<tr><td>أيام العمل المطلوبة</td><td>${p.days_required} يوم</td></tr>` : ''}
        ${!isHourly ? `<tr><td>ساعات العمل</td><td>${p.worked_hours} س${p.overtime_hours ? ` (+${p.overtime_hours} س إضافي)` : ''}</td></tr>` : ''}
      </tbody></table>
      <table><tbody>
        ${hoursRow}
        ${!isHourly && det.proration ? `<tr><td>أجر أيام العمل (${det.proration.basis_days} من ${det.proration.month_days} يوم)</td><td class="num">${money(det.base_part)}</td></tr>` : ''}
        ${!isHourly && p.absence_deduction ? `<tr><td>خصم غياب (${p.days_absent} يوم)</td><td class="num neg">− ${money(p.absence_deduction)}</td></tr>` : ''}
        ${det.ent_items ? det.ent_items.map((i) => `<tr><td>${esc(i.label)}</td><td class="num">+ ${money(i.amount)}</td></tr>`).join('') : ''}
        ${(det.premiums || []).map((i) => `<tr><td>${esc(i.label)}</td><td class="num">+ ${money(i.amount)}</td></tr>`).join('')}
        ${!isHourly && p.overtime_amount ? `<tr><td>إضافي (${p.overtime_hours} س)</td><td class="num">+ ${money(p.overtime_amount)}</td></tr>` : ''}
        ${(det.perm_items || []).filter((i) => i.kind === 'in').map((i) => `<tr><td>${esc(i.label)}</td><td class="num">+ ${money(i.amount)}</td></tr>`).join('')}
        <tr style="font-weight:600"><td>إجمالي المستحق</td><td class="num pos">${money(p.gross)}</td></tr>
        ${p.insurance_employee ? `<tr><td>تأمينات اجتماعية (حصة الموظف)</td><td class="num neg">− ${money(p.insurance_employee)}</td></tr>` : ''}
        ${p.tax ? `<tr><td>ضريبة الدخل</td><td class="num neg">− ${money(p.tax)}</td></tr>` : ''}
        ${p.advances_deducted ? `<tr><td>سداد سلف</td><td class="num neg">− ${money(p.advances_deducted)}</td></tr>` : ''}
        ${det.ded_items ? det.ded_items.map((i) => `<tr><td>${esc(i.label)}</td><td class="num neg">− ${money(i.amount)}</td></tr>`).join('') : ''}
        ${(det.perm_items || []).filter((i) => i.kind === 'out').map((i) => `<tr><td>${esc(i.label)}</td><td class="num neg">− ${money(i.amount)}</td></tr>`).join('')}
        ${(det.leave_items || []).map((i) => `<tr><td>${esc(i.label)}</td><td class="num neg">− ${money(i.amount)}</td></tr>`).join('')}
        ${(det.pay_items || []).map((i) => `<tr><td>${esc(i.label)} (مدفوع سابقًا)</td><td class="num neg">− ${money(i.amount)}</td></tr>`).join('')}
        <tr class="total"><td>صافي المستحق</td><td class="num">${money(p.net)}</td></tr>
      </tbody></table>
      ${(pay && pay.length) ? `<table><tbody><tr><td>اتسدد بـ</td><td>${pay.map((v) => esc(v.voucher_no) + ' بتاريخ ' + v.date + ' — ' + money(v.amount)).join('<br>')}</td></tr></tbody></table>` : ''}
      <p class="muted" style="margin-top:14px;text-align:center">توقيع الموظف: ____________ &nbsp;&nbsp; توقيع الإدارة: ____________</p>
      <p class="print-credit">${PRODUCT_NAME} · Sanad Finance</p>
  </div>`;
}
async function openPayslip(empId, month) {
  const d = await api(`/api/statement?employee_id=${empId}&month=${month}`);
  if (!d.payroll) return toast('راتب هذا الشهر لم يُحسب بعد', true);
  d.payroll.details = d.payroll.details || {};
  let pay = [];
  try { const pv = await api('/api/acc/payroll-preview?month=' + month); pay = (pv.vouchers || []).filter((v) => Number(v.employee_id) === Number(empId)); } catch (e) { pay = []; }
  const bg = modal('قسيمة راتب', `
    <div class="print-area">${payslipHtml(d, month, pay)}</div>
    <div class="actions" style="margin-top:14px">
      <button onclick="window.print()">طباعة / حفظ PDF</button>
      <button class="ghost" onclick="printForm('payslip',${empId},'month=${month}')">🖨 فورم الشركة</button>
      <button class="ghost" onclick="this.closest('.modal-bg').remove()">إغلاق</button>
    </div>`);
}
// طباعة كل قسائم الشهر مرة واحدة (عرض فقط: نفس بيانات قسيمة كل موظف)
async function printAllPayslips(month) {
  const pr = await api('/api/payroll/' + month);
  const parts = [];
  for (const l of pr.lines) {
    const d = await api(`/api/statement?employee_id=${l.employee_id}&month=${month}`);
    if (d.payroll) parts.push(`<div style="page-break-after:always;margin-bottom:18px">${payslipHtml(d, month)}</div>`);
  }
  if (!parts.length) return toast('لا توجد قسائم', true);
  modal('قسائم رواتب ' + month, `<div class="print-area">${parts.join('')}</div>
    <div class="actions" style="margin-top:14px"><button onclick="window.print()">طباعة / حفظ PDF</button><button class="ghost" onclick="this.closest('.modal-bg').remove()">إغلاق</button></div>`);
}

// ---------- مخرجات المسير: إكسل / ملف بنكي / نماذج التأمينات ----------
function payrollExcel(month) {
  window.open('/api/payroll/' + month + '/export.xls', '_blank');
}
async function payrollBankFile(month) {
  try {
    const r = await fetch('/api/payroll/' + month + '/bank.csv', { credentials: 'same-origin' });
    if (!r.ok) { let m = 'تعذر إنشاء الملف'; try { m = (await r.json()).error || m; } catch (_) { /* نص */ } return toast(m, true); }
    const missing = Number(r.headers.get('X-Missing-Bank') || 0);
    const count = Number(r.headers.get('X-Count') || 0);
    const blob = await r.blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'bank-transfer-' + month + '.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast('الملف فيه ' + count + ' موظف' + (missing ? ' · ' + missing + ' موظف بدون رقم حساب بنكي' : ''));
  } catch (e) { toast(e.message, true); }
}
async function insForm(month, n) {
  let pr;
  try { pr = await api('/api/payroll/' + month); } catch (e) { return toast('المسير غير محسوب', true); }
  const emps = await api('/api/employees');
  const byId = {};
  for (const e of emps) byId[e.id] = e;
  const ins = pr.lines.map((l) => ({ l, e: byId[l.employee_id] || {} })).filter((x) => x.e.insured !== 0 && x.e.insured !== false);
  const co = esc(state.settings.company_name || PRODUCT_NAME);
  let html = '';
  if (n === 1) {
    const rows = ins.map((x, i) => {
      const wage = (x.l.details && x.l.details.insurance_wage) || x.e.insurance_salary || x.l.base_salary;
      return '<tr><td class="num">' + (i + 1) + '</td><td>' + esc(x.l.employee_name) + '</td><td class="num">' + esc(x.e.national_id || '—') + '</td>' +
        '<td class="num">' + esc(x.e.hire_date || '—') + '</td><td>' + esc(x.e.job_title || '—') + '</td>' +
        '<td class="num">' + fmt(wage) + '</td><td class="num">' + fmt(x.l.insurance_employee) + '</td><td class="num">' + fmt(x.l.insurance_employer) + '</td>' +
        '<td class="num">' + fmt(Math.round((x.l.insurance_employee + x.l.insurance_employer) * 100) / 100) + '</td></tr>';
    }).join('');
    const t = (k) => Math.round(ins.reduce((s, x) => s + (Number(x.l[k]) || 0), 0) * 100) / 100;
    html = '<div class="payslip"><h2>' + co + '</h2><div class="sub">نموذج 1 — بيان بأسماء العاملين المؤمن عليهم · شهر ' + esc(month) + '</div>' +
      '<table style="white-space:nowrap"><thead><tr><th class="num">م</th><th>اسم المؤمن عليه</th><th>الرقم القومي</th><th>تاريخ التعيين</th><th>الوظيفة</th><th>الأجر التأميني</th><th>حصة العامل</th><th>حصة صاحب العمل</th><th>إجمالي الاشتراك</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="9" class="muted">لا يوجد موظفون مؤمن عليهم في المسير</td></tr>') +
      '</tbody><tfoot><tr style="font-weight:700"><td colspan="6">الإجمالي (' + ins.length + ' موظف)</td><td class="num">' + fmt(t('insurance_employee')) + '</td><td class="num">' + fmt(t('insurance_employer')) + '</td><td class="num">' + fmt(Math.round((t('insurance_employee') + t('insurance_employer')) * 100) / 100) + '</td></tr></tfoot></table>' +
      '<p class="muted" style="margin-top:12px">الأجر التأميني محسوب على حدوده من إعدادات التأمينات. راجع البيانات قبل التقديم للمكتب.</p>' +
      '<p class="muted" style="text-align:center;margin-top:14px">توقيع صاحب العمل: ____________ &nbsp;&nbsp; خاتم الشركة</p></div>';
  } else {
    const add = ins.filter((x) => x.e.hire_date && x.e.hire_date.slice(0, 7) === month);
    const term = ins.filter((x) => x.e.end_date && x.e.end_date.slice(0, 7) === month);
    const rows = add.map((x, i) => {
      const wage = (x.l.details && x.l.details.insurance_wage) || x.e.insurance_salary || x.l.base_salary;
      return '<tr><td class="num">' + (i + 1) + '</td><td>إضافة</td><td>' + esc(x.l.employee_name) + '</td><td class="num">' + esc(x.e.national_id || '—') + '</td>' +
        '<td class="num">' + esc(x.e.hire_date) + '</td><td>' + esc(x.e.job_title || '—') + '</td><td class="num">' + fmt(wage) + '</td></tr>';
    }).join('') + term.map((x, i) => {
      const wage = (x.l.details && x.l.details.insurance_wage) || x.e.insurance_salary || x.l.base_salary;
      return '<tr><td class="num">' + (add.length + i + 1) + '</td><td style="color:#b45309">إنهاء خدمة</td><td>' + esc(x.l.employee_name) + '</td><td class="num">' + esc(x.e.national_id || '—') + '</td>' +
        '<td class="num">' + esc(x.e.hire_date || '—') + '<div class="muted" style="font-size:.75em">انتهاء: ' + esc(x.e.end_date) + '</div></td><td>' + esc(x.e.job_title || '—') + '</td><td class="num">' + fmt(wage) + '</td></tr>';
    }).join('');
    html = '<div class="payslip"><h2>' + co + '</h2><div class="sub">نموذج 2 — استمارة تغييرات · شهر ' + esc(month) + '</div>' +
      '<table style="white-space:nowrap"><thead><tr><th class="num">م</th><th>نوع التغيير</th><th>اسم المؤمن عليه</th><th>الرقم القومي</th><th>تاريخ التعيين</th><th>الوظيفة</th><th>الأجر التأميني</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="7" class="muted">لا توجد إضافات ولا إنهاء خدمة للمؤمن عليهم في هذا الشهر</td></tr>') + '</tbody></table>' +
      '<p class="muted" style="margin-top:12px">النموذج بيعرض حالات الإضافة (تعيين جديد داخل الشهر) وحالات إنهاء الخدمة (تاريخ انتهاء الخدمة داخل الشهر) — ' + add.length + ' إضافة و' + term.length + ' إنهاء.</p>' +
      '<p class="muted" style="text-align:center;margin-top:14px">توقيع صاحب العمل: ____________ &nbsp;&nbsp; خاتم الشركة</p></div>';
  }
  modal(n === 1 ? 'نموذج 1 تأمينات' : 'نموذج 2 تأمينات', '<div class="print-area">' + html + '</div>' +
    '<div class="actions" style="margin-top:14px"><button onclick="window.print()">طباعة / حفظ PDF</button><button class="ghost" onclick="this.closest(\'.modal-bg\').remove()">إغلاق</button></div>', { xwide: true });
}

// ---------- أذونات الموظفين: إذن إضافة / إذن صرف ----------
const PERM_KIND_AR = { in: 'إذن إضافة (ساعات زيادة)', out: 'إذن صرف (انصراف مبكر)' };
const wpH = (x) => (Math.round((Number(x) || 0) * 100) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 });
VIEWS.workperms = async () => {
  const qs = new URLSearchParams(location.hash.split('?')[1] || '');
  const month = qs.get('m') || new Date().toISOString().slice(0, 7);
  const empId = qs.get('emp') || '';
  const st = qs.get('st') || '';
  const d = await api('/api/workperms?month=' + encodeURIComponent(month) + '&employee_id=' + encodeURIComponent(empId) + '&status=' + encodeURIComponent(st));
  const rows = d.rows.map((r) => {
    const act = r.status === 'pending'
      ? `<button class="sm" onclick="wpDecide(${r.id},'approved')">موافقة</button> <button class="sm danger" onclick="wpDecide(${r.id},'rejected')">رفض</button>`
      : r.status === 'rejected' ? `<button class="sm ghost" onclick="wpDecide(${r.id},'pending')">إرجاع</button> <button class="sm danger" onclick="wpDelete(${r.id})">حذف</button>`
        : `<button class="sm ghost" onclick="wpDecide(${r.id},'pending')">إلغاء الموافقة</button>`;
    const cls = r.status === 'rejected' ? 'muted' : '';
    return `<tr class="${cls}"><td class="num">${esc(r.date)}</td><td>${esc(r.employee_name || '')}${r.employee_code ? ' <small class="muted">' + esc(r.employee_code) + '</small>' : ''}</td><td>${esc(r.kind_label)}</td><td class="num">${r.from_time && r.to_time ? esc(r.from_time) + ' - ' + esc(r.to_time) : '—'}</td><td class="num">${wpH(r.hours)} س</td><td>${esc(r.branch_name || '—')}</td><td>${esc(r.reason || '')}</td><td>${esc(r.status_label)}</td><td class="num">${act}</td></tr>`;
  }).join('');
  render('workperms', `<div class="card"><h2>أذونات الموظفين <span style="float:left"><button class="sm" onclick="wpNew('${month}')">+ إذن جديد</button></span></h2>
    <p class="muted">إذن الإضافة بيزوّد ساعات إضافية، وإذن الصرف بيخصم ساعات من الأجر. الأثر بيظهر في حساب المسير بس — لا يوجد أي قيد محاسبي من الأذونات.</p>
    <form class="row no-print fbar" onsubmit="return wpFilter(event)">
      <label class="f">الشهر<input type="month" name="m" value="${esc(month)}"></label>
      <label class="f">الموظف<select name="emp"><option value="">كل الموظفين</option>${(d.employees || []).map((e) => `<option value="${e.id}"${String(e.id) === String(empId) ? ' selected' : ''}>${esc(e.name)}</option>`).join('')}</select></label>
      <label class="f">الحالة<select name="st"><option value="">الكل</option><option value="pending"${st === 'pending' ? ' selected' : ''}>بانتظار الموافقة</option><option value="approved"${st === 'approved' ? ' selected' : ''}>موافق عليه</option><option value="rejected"${st === 'rejected' ? ' selected' : ''}>مرفوض</option></select></label>
      <button>عرض</button><button type="button" class="ghost" onclick="window.print()">طباعة</button>
    </form>
    <p><b>ساعات إضافة معتمدة:</b> ${wpH(d.totals.hours_in)} س &nbsp;·&nbsp; <b>ساعات صرف معتمدة:</b> ${wpH(d.totals.hours_out)} س &nbsp;·&nbsp; <b>بانتظار الموافقة:</b> ${d.totals.pending}</p>
    <div class="table-wrap"><table class="grid"><thead><tr><th>التاريخ</th><th>الموظف</th><th>النوع</th><th>من - إلى</th><th>الساعات</th><th>الفرع</th><th>السبب</th><th>الحالة</th><th></th></tr></thead><tbody>${rows || '<tr><td colspan="9" class="muted">لا توجد أذونات في هذا الشهر.</td></tr>'}</tbody></table></div></div>`);
};
function wpFilter(ev) {
  ev.preventDefault();
  const f = ev.target;
  location.hash = '#/workperms?m=' + encodeURIComponent(f.m.value) + '&emp=' + encodeURIComponent(f.emp.value) + '&st=' + encodeURIComponent(f.st.value);
  return false;
}
async function wpNew(month) {
  const d = await api('/api/workperms?month=' + encodeURIComponent(month));
  const today = new Date().toISOString().slice(0, 10);
  const bg = modal('إذن جديد', `<form id="wpForm" onsubmit="return wpSave(event)">
    <label class="f">الموظف<select name="employee_id" required><option value="">— اختار —</option>${(d.employees || []).map((e) => `<option value="${e.id}">${esc(e.name)}${e.code ? ' (' + esc(e.code) + ')' : ''}</option>`).join('')}</select></label>
    <label class="f">نوع الإذن<select name="kind"><option value="out">إذن صرف (انصراف مبكر)</option><option value="in">إذن إضافة (ساعات زيادة)</option></select></label>
    <label class="f">التاريخ<input type="date" name="date" value="${today}" required></label>
    <div class="row"><label class="f">من<input type="time" name="from_time" onchange="wpCalc()"></label><label class="f">إلى<input type="time" name="to_time" onchange="wpCalc()"></label><label class="f">الساعات<input type="number" name="hours" step="0.25" min="0.25" max="12"></label></div>
    <label class="f">السبب<input name="reason" maxlength="200"></label>
    <label class="f">الفرع<select name="branch_id"><option value="">— بدون —</option>${(d.branches || []).map((b) => `<option value="${b.id}">${esc(b.name)}</option>`).join('')}</select></label>
    <p class="muted">لو دخلت «من» و«إلى» الساعات بتتحسب أوتوماتيك. الإذن بيتسجل «بانتظار الموافقة».</p>
    <div class="actions"><button>حفظ</button><button type="button" class="ghost" onclick="this.closest('.modal-bg').remove()">إلغاء</button></div>
  </form>`);
}
function wpCalc() {
  const f = document.getElementById('wpForm'); if (!f) return;
  const a = f.from_time.value, b = f.to_time.value;
  if (!a || !b) return;
  const m = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  const diff = m(b) - m(a);
  if (diff > 0) f.hours.value = Math.round((diff / 60) * 4) / 4;
}
async function wpSave(ev) {
  ev.preventDefault();
  const f = ev.target;
  const body = { employee_id: f.employee_id.value, kind: f.kind.value, date: f.date.value, from_time: f.from_time.value, to_time: f.to_time.value, hours: f.hours.value, reason: f.reason.value, branch_id: f.branch_id.value };
  try { const r = await api('/api/workperms', 'POST', body); toast('اتسجل: ' + r.kind_label + ' ' + wpH(r.hours) + ' ساعة'); f.closest('.modal-bg').remove(); router(); } catch (e) { toast(e.message, true); }
  return false;
}
async function wpDecide(id, decision) {
  const note = decision === 'rejected' ? (await appPrompt('سبب الرفض (اختياري)') || '') : '';
  try { const r = await api('/api/workperms/' + id + '/decide', 'POST', { decision, note }); toast('الحالة: ' + r.label); router(); } catch (e) { toast(e.message, true); }
}
async function wpDelete(id) {
  if (!await appConfirm('حذف الإذن؟')) return;
  try { await api('/api/workperms/' + id, 'DELETE'); toast('اتحذف'); router(); } catch (e) { toast(e.message, true); }
}
