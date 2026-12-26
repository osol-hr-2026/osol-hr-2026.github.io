// views5.js - الإجازات والعطلات الرسمية والنماذج (قانون العمل 14 لسنة 2025)
'use strict';

const LEAVE_NAMES = { annual: 'سنوية', casual: 'عارضة', sick: 'مرضية', unpaid: 'بدون أجر', maternity: 'وضع', hajj: 'حج' };
const CARRY_NAMES = { all: 'يُرحَّل كامل الرصيد المتبقي', cap: 'يُرحَّل حتى حد أقصى', none: 'لا يُرحَّل' };
const LEAVE_NOTE = 'السنوية والعارضة مدفوعتان، والعارضة تُخصم من رصيد السنوية (7 أيام في السنة كحد و2 في الطلب، مادة 128). المرضية: 75% لأول 90 يوم في السنة التقويمية، و85% حتى 180 يوم، وبعدها بدون أجر. الوضع: 4 شهور مدفوعة بحد 3 مرات في الخدمة (مادة 54). الحج: شهر مدفوع بعد 5 سنين خدمة ومرة واحدة (مادة 130). بدون أجر: اليوم يُخصم كغياب. لا يوجد حد بيمنع التسجيل: أي تجاوز بيتسجل وبيظهر كسطر «بدون أجر» في القسيمة، والإجازة لا تُحتسب إلا بعد اعتمادها.';

// ---------- الإجازات ----------
VIEWS.leaves = async () => {
  await loadBasics();
  const list = await api('/api/leaves');
  const by = state.balYear || new Date().getFullYear();
  const [bal, adjs] = await Promise.all([api('/api/leave-balances?year=' + by), api('/api/leave-adjustments')]);
  const ST = { approved: '', pending: ' <span class="tag">بانتظار الموافقة</span>', rejected: ' <span class="tag off">مرفوضة</span>' };
  const pend = list.filter((l) => l.status === 'pending');
  const rows = list.map((l) => `
    <tr class="${l.status === 'rejected' ? 'off' : ''}"><td>${esc(l.employee_name)}${ST[l.status] || ''}</td><td>${LEAVE_NAMES[l.type] || l.type}</td>
    <td class="num">${l.start_date}</td><td class="num">${l.end_date}</td><td class="num">${l.days}</td><td>${esc(l.note || '')}</td><td>${esc(l.cert_ref || '—')}</td>
    <td class="num">${l.status === 'pending' ? `<button class="sm" onclick="decideLeave(${l.id},'approve')">موافقة</button> <button class="sm ghost" onclick="decideLeave(${l.id},'reject')">رفض</button> ` : ''}<button class="sm danger" onclick="delLeave(${l.id})">حذف</button></td></tr>`).join('');
  render('leaves', `
    ${pend.length ? `<div class="card" id="pendLv"><h2>طلبات إجازة بانتظار الموافقة (${pend.length})</h2>${pend.map((l) => `<div class="row" style="align-items:center;gap:8px;margin:6px 0"><span><b>${esc(l.employee_name)}</b> · ${LEAVE_NAMES[l.type] || l.type} · ${l.start_date} إلى ${l.end_date} (${l.days} يوم)${l.note ? ' · ' + esc(l.note) : ''}</span><button class="sm" onclick="decideLeave(${l.id},'approve')">موافقة</button><button class="sm ghost" onclick="decideLeave(${l.id},'reject')">رفض</button></div>`).join('')}<p class="muted">الطلب المعلق لا يُحتسب في الرصيد ولا الرواتب ولا كشف الحضور حتى تعتمده.</p></div>` : ''}
    <div class="card">
      <h2>تسجيل إجازة</h2>
      <form class="row" id="lvForm">
        <label class="f">الموظف<select name="employee_id" id="lvEmp" required>${empOpts()}</select></label>
        <label class="f">النوع<select name="type">${Object.entries(LEAVE_NAMES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
        <label class="f">من<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="start_date" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
        <label class="f">إلى<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="end_date" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
        <label class="f">ملاحظة<input name="note"></label>
        <label class="f">مرجع الشهادة الطبية (للمرضية)<input name="cert_ref" placeholder="رقم / جهة الشهادة"></label>
        <button type="submit">حفظ</button>
      </form>
      <div id="lvBal" class="muted" style="margin-top:8px"></div>
      <p class="muted">${LEAVE_NOTE}</p>
    </div>
    <div class="card"><h2>رصيد الإجازات لكل موظف</h2>
      <div class="row" style="margin-bottom:8px"><label class="f">السنة<input id="balYear" type="number" value="${state.balYear || new Date().getFullYear()}"></label><button onclick="balYear()">عرض</button>
        <button class="ghost" onclick="printBalAll()">🖨 تقرير كل الموظفين (طباعة / PDF)</button>
        <label class="f">موظف<select id="balEmp">${empOpts()}</select></label>
        <button class="ghost" onclick="printBalEmp()">🖨 كشف رصيد موظف</button></div>
      <div class="table-wrap"><table class="grid"><thead><tr><th>الموظف</th><th>الاستحقاق</th><th>مُرحَّل من السنة السابقة</th><th>تسوية يدوية</th><th>المستخدم (سنوية + عارضة)</th><th>المتبقي</th><th>يُرحَّل للسنة القادمة</th></tr></thead>
      <tbody>${bal.map((b) => `<tr><td>${esc(b.name)}</td><td class="num">${b.entitlement ?? '—'}</td><td class="num">${b.carried_in}</td><td class="num">${b.manual_adjustment}</td><td class="num">${b.annual_used + b.casual_used}</td><td class="num"><b>${b.remaining}</b></td><td class="num">${b.carry_out}</td></tr>`).join('') || '<tr><td colspan="7" class="muted">لا يوجد موظفون</td></tr>'}</tbody></table></div>
      <p class="muted">الترصيد: ${CARRY_NAMES[(bal[0] || {}).carry_mode] || ''} (من الإعدادات). الرصيد محسوب من سنة ${(bal[0] || {}).start_year || ''}؛ أي رصيد قبلها يُدخَل كتسوية يدوية (رصيد افتتاحي) في سنة البداية.</p>
    </div>
    <div class="card"><h2>رصيد افتتاحي / تسوية يدوية</h2>
      <form class="row" id="adjForm">
        <label class="f">الموظف<select name="employee_id" required>${empOpts()}</select></label>
        <label class="f">السنة<input name="year" type="number" required value="${state.balYear || new Date().getFullYear()}"></label>
        <label class="f">الأيام (موجب يزيد، سالب يخصم)<input name="days" type="number" step="0.5" required></label>
        <label class="f">السبب<input name="note" placeholder="رصيد افتتاحي / تسوية"></label>
        <button type="submit">حفظ</button>
      </form>
      <table class="grid" style="margin-top:8px"><thead><tr><th>الموظف</th><th>السنة</th><th>الأيام</th><th>السبب</th><th></th></tr></thead>
      <tbody>${adjs.map((a) => `<tr><td>${esc(a.employee_name)}</td><td class="num">${a.year}</td><td class="num">${a.days}</td><td>${esc(a.note || '')}</td><td class="num"><button class="sm danger" onclick="delAdj(${a.id})">حذف</button></td></tr>`).join('') || '<tr><td colspan="5" class="muted">لا توجد تسويات</td></tr>'}</tbody></table>
    </div>
    <div class="card"><h2>سجل الإجازات</h2>
      <table class="grid"><thead><tr><th>الموظف</th><th>النوع</th><th>من</th><th>إلى</th><th>الأيام</th><th>ملاحظة</th><th>الشهادة الطبية</th><th></th></tr></thead>
      <tbody>${rows || '<tr><td colspan="8" class="muted">لا توجد إجازات مسجلة</td></tr>'}</tbody></table>
    </div>`);
  const showBal = async () => {
    const id = document.getElementById('lvEmp').value;
    if (!id) return;
    const b = await api('/api/leave-balance?employee_id=' + id);
    document.getElementById('lvBal').innerHTML = `<b>رصيد ${b.year}:</b> الاستحقاق ${b.entitlement ?? '—'} + مُرحَّل ${b.carried_in} + تسوية ${b.manual_adjustment} − مستخدم (سنوية ${b.annual_used} + عارضة ${b.casual_used}) = <b>المتبقي ${b.remaining} يوم</b> · العارضة المتبقية ${b.casual_remaining} من ${b.casual_cap}${b.note ? `<br><span class="neg">${esc(b.note)}</span>` : ''}`;
  };
  document.getElementById('lvEmp').onchange = showBal; showBal();
  document.getElementById('adjForm').onsubmit = async (ev) => {
    ev.preventDefault();
    const f = Object.fromEntries(new FormData(ev.target)); f.employee_id = Number(f.employee_id);
    try { await api('/api/leave-adjustments', 'POST', f); toast('تم الحفظ'); VIEWS.leaves(); } catch (e) { toast(e.message, true); }
  };
  document.getElementById('lvForm').onsubmit = async (ev) => {
    ev.preventDefault();
    const f = Object.fromEntries(new FormData(ev.target)); f.employee_id = Number(f.employee_id);
    try {
      const r = await api('/api/leaves', 'POST', f);
      if (r && r.warnings && r.warnings.length) { await appAlert('سُجلت الإجازة، وبهذه الشروط:\n• ' + r.warnings.join('\n• ')); }
      toast('تم تسجيل الإجازة'); VIEWS.leaves();
    } catch (e) { toast(e.message, true); }
  };
};
async function delLeave(id) {
  if (!await appConfirm('حذف هذه الإجازة؟')) return;
  await api('/api/leaves/' + id, 'DELETE'); toast('تم الحذف');
  if (location.hash.startsWith('#/attendance')) VIEWS.attendance(); else VIEWS.leaves();
}

// ---------- العطلات الرسمية ----------
VIEWS.holidays = async () => {
  await loadBasics();
  const year = state.holYear || new Date().getFullYear();
  const list = await api('/api/holidays?year=' + year);
  const rows = list.map((h) => `<tr><td class="num">${h.date}</td><td>${esc(h.name)}</td><td class="num"><button class="sm danger" onclick="delHol(${h.id})">حذف</button></td></tr>`).join('');
  render('holidays', `
    <div class="card">
      <h2>العطلات الرسمية ${year}</h2>
      <p class="muted">العطلة الرسمية في يوم عمل تُحتسب مدفوعة ولا تُخصم من الإجازة السنوية، والعمل فيها بمعامل مضاعف (قابل للتعديل من الإعدادات).
      التواريخ الثابتة تُضاف بزر واحد. أعياد الهجري (رأس السنة، المولد، الفطر، الأضحى) وشم النسيم تتغير كل سنة، لذلك أدخلها بنفسك من الإعلان الرسمي. لا نخمّنها.</p>
      <div class="row" style="margin-bottom:10px">
        <label class="f">السنة<input id="holYear" type="number" value="${year}"></label>
        <button onclick="holYear()">عرض</button>
        <button class="ghost" onclick="holFixed()">إضافة التواريخ الثابتة (7 يناير، 25 يناير، 25 أبريل، 1 مايو، 30 يونيو، 23 يوليو، 6 أكتوبر)</button>
      </div>
      <form class="row" id="holForm">
        <label class="f">التاريخ<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="date" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
        <label class="f">الاسم<input name="name" required placeholder="مثال: عيد الفطر (اليوم الأول)"></label>
        <button type="submit">إضافة</button>
      </form>
    </div>
    <div class="card"><table class="grid"><thead><tr><th>التاريخ</th><th>الاسم</th><th></th></tr></thead>
    <tbody>${rows || '<tr><td colspan="3" class="muted">لا توجد عطلات مدخلة لهذه السنة</td></tr>'}</tbody></table></div>`);
  document.getElementById('holForm').onsubmit = async (ev) => {
    ev.preventDefault();
    try { await api('/api/holidays', 'POST', Object.fromEntries(new FormData(ev.target))); toast('تمت الإضافة'); VIEWS.holidays(); } catch (e) { toast(e.message, true); }
  };
};
function holYear() { state.holYear = Number(document.getElementById('holYear').value); VIEWS.holidays(); }
async function holFixed() { const y = state.holYear || new Date().getFullYear(); await api('/api/holidays/fixed', 'POST', { year: y }); toast('تمت إضافة التواريخ الثابتة'); VIEWS.holidays(); }
async function delHol(id) { await api('/api/holidays/' + id, 'DELETE'); toast('تم الحذف'); VIEWS.holidays(); }

// ---------- النماذج القابلة للطباعة ----------
const FORM_NOTE = 'نموذج استرشادي — يُراجَع من محامي/محاسب الشركة قبل الاستخدام.';
const L = (v, n = 18) => (v && String(v).trim() ? esc(v) : '_'.repeat(n));
const FORMS = {
  ot: { name: 'إذن عمل إضافي / عمل في عطلة', fields: [['date', 'التاريخ', 'date'], ['hours', 'عدد الساعات', 'number'], ['reason', 'سبب العمل الإضافي', 'text'], ['kind', 'النوع (نهاري / ليلي / عطلة رسمية / يوم راحة)', 'text']],
    body: (f, e) => `<p>يُصرَّح للموظف <b>${esc(e.name)}</b> (${esc(e.code)}) بالعمل الإضافي بتاريخ ${L(f.date)} لمدة ${L(f.hours, 6)} ساعة، نوعه: ${L(f.kind)}.</p><p>السبب: ${L(f.reason, 40)}</p><p>يُحتسب الأجر الإضافي وفق المعاملات المحددة في إعدادات الشركة. موافقة الموظف الكتابية على العمل: ☐ نعم</p>` },
  leave: { name: 'طلب إجازة', fields: [['type', 'نوع الإجازة', 'text'], ['from', 'من', 'date'], ['to', 'إلى', 'date'], ['note', 'ملاحظات', 'text']],
    body: (f, e) => `<p>أتقدم أنا <b>${esc(e.name)}</b> (${esc(e.code)}) بطلب إجازة <b>${L(f.type, 10)}</b> من ${L(f.from)} إلى ${L(f.to)}.</p><p>ملاحظات: ${L(f.note, 40)}</p><p>رصيد الإجازات المتبقي (تملأه الإدارة): ______ يوم.   ☐ موافقة   ☐ رفض</p>` },
  salary: { name: 'شهادة مرتب', fields: [['to', 'موجهة إلى', 'text']],
    body: (f, e) => `<p>إلى من يهمه الأمر: ${L(f.to, 20)}</p><p>تشهد الشركة بأن السيد/ة <b>${esc(e.name)}</b> ${e.job_title ? 'يعمل بوظيفة ' + esc(e.job_title) : 'يعمل لديها'}${e.hire_date ? ' منذ ' + esc(e.hire_date) : ''}، ويتقاضى أجرًا شهريًا إجماليًا قدره <b>${e.pay_model === 'hourly' ? esc(e.base_salary) + ' (أساس الحساب بالساعة)' : esc(e.base_salary)}</b> جنيهًا مصريًا.</p><p>أُعطيت هذه الشهادة بناءً على طلبه/ها دون أدنى مسؤولية على الشركة تجاه الغير.</p>` },
  employment: { name: 'شهادة قيد / خبرة', fields: [['to', 'موجهة إلى', 'text'], ['end', 'تاريخ انتهاء العمل (للخبرة، اختياري)', 'date']],
    body: (f, e) => `<p>إلى من يهمه الأمر: ${L(f.to, 20)}</p><p>تشهد الشركة بأن السيد/ة <b>${esc(e.name)}</b> ${e.national_id ? '(رقم قومي ' + esc(e.national_id) + ')' : ''} ${f.end ? 'عمل لديها بوظيفة ' : 'يعمل لديها بوظيفة '}${L(e.job_title, 12)} ${e.hire_date ? 'اعتبارًا من ' + esc(e.hire_date) : ''} ${f.end ? 'حتى ' + esc(f.end) : 'ولا يزال على رأس العمل'}.</p>` },
  advance: { name: 'طلب سلفة', fields: [['amount', 'المبلغ', 'number'], ['month', 'شهر الخصم', 'month'], ['reason', 'السبب', 'text']],
    body: (f, e) => `<p>أطلب أنا <b>${esc(e.name)}</b> (${esc(e.code)}) سلفة مقدارها ${L(f.amount, 8)} جنيهًا، وأوافق على خصمها من راتب شهر ${L(f.month, 8)}.</p><p>السبب: ${L(f.reason, 40)}</p><p>☐ موافقة   ☐ رفض</p>` },
  contract: { name: 'مسودة عقد عمل (فارغة)', fields: [['start', 'تاريخ البداية', 'date'], ['probation', 'مدة الاختبار (لا تزيد عن 3 شهور)', 'text'], ['wage', 'الأجر الشهري', 'number']],
    body: (f, e) => `<p>تحرر هذا العقد بين شركة ${esc(state.settings.company_name || '')} (طرف أول) والسيد/ة <b>${esc(e.name)}</b> ${e.national_id ? 'رقم قومي ' + esc(e.national_id) : ''} (طرف ثان).</p><ol><li>الوظيفة: ${L(e.job_title, 15)}، مكان العمل: ${L('', 15)}.</li><li>تاريخ البدء: ${L(f.start)}، مدة الاختبار: ${L(f.probation, 8)}.</li><li>الأجر الشهري: ${L(f.wage || e.base_salary, 8)} جنيهًا، يُصرف شهريًا.</li><li>ساعات العمل: ${L('', 6)} ساعة يوميًا، بحد أقصى 8 ساعات يوميًا و48 أسبوعيًا، وراحة أسبوعية مدفوعة 24 ساعة.</li><li>الإجازات والأجور الإضافية وفق قانون العمل رقم 14 لسنة 2025 ولائحة الشركة.</li><li>التأمينات الاجتماعية وفق القانون.</li><li>بنود أخرى: ${L('', 40)}</li></ol>` },
  warning: { name: 'إنذار / لفت نظر', fields: [['date', 'تاريخ الواقعة', 'date'], ['what', 'وصف المخالفة', 'text']],
    body: (f, e) => `<p>إلى السيد/ة <b>${esc(e.name)}</b> (${esc(e.code)}):</p><p>بتاريخ ${L(f.date)} حدثت المخالفة التالية: ${L(f.what, 50)}.</p><p>نرجو الالتزام بلائحة العمل. هذا إخطار كتابي، وللموظف حق الرد والتظلم. تُراعى إجراءات التأديب في القانون واللائحة قبل أي جزاء.</p>` },
  clearance: { name: 'منهائيًاة / إخلاء طرف', fields: [['end', 'تاريخ انتهاء العمل', 'date'], ['amount', 'إجمالي المستحقات المسلَّمة', 'number']],
    body: (f, e) => `${f._cash ? `<p style="background:#f6f5ff;padding:8px;border-radius:8px">بدل رصيد الإجازات: ${f._cash.days} يوم × ${f._cash.daily} = <b>${f._cash.amount}</b> جنيهًا (تقديري: الأجر اليومي = الأجر الأساسي ÷ ${f._cash.dpm}. يُراجَع قبل الصرف ويُضاف لإجمالي المستحقات).</p>` : ''}<p>أقر أنا <b>${esc(e.name)}</b> (${esc(e.code)}) بأنني استلمت من الشركة مبلغ ${L(f.amount, 8)} جنيهًا، وهو كامل مستحقاتي عن فترة عملي حتى ${L(f.end)}، وسلّمت جميع العهد.</p><p>تنبيه: صيغة المنهائيًاة وإبراء الذمة يجب أن يراجعها محامٍ لأن لها أثرًا قانونيًا على حقوق العامل.</p>` },
  schedule: { name: 'إعلان مواعيد العمل', fields: [['from', 'ساري من', 'date'], ['days', 'أيام العمل', 'text'], ['times', 'من ساعة إلى ساعة', 'text'], ['rest', 'يوم الراحة الأسبوعية', 'text']],
    body: (f, e) => `<p>إعلان للعاملين: تُعمل المواعيد التالية اعتبارًا من ${L(f.from)}:</p><p>أيام العمل: ${L(f.days, 20)}<br>الساعات: ${L(f.times, 20)}<br>الراحة الأسبوعية: ${L(f.rest, 12)}</p><p>(يُعلَّق في مكان ظاهر في مقر العمل)</p>` },
};
VIEWS.forms = async () => {
  await loadBasics();
  render('forms', `
    <div class="card"><h2>النماذج القابلة للطباعة</h2>
      <p class="muted">${FORM_NOTE} اختر الموظف والنموذج، واملأ الحقول المطلوبة أو اتركها فاضية لتملأها بخط اليد.</p>
      <form class="row" id="frmForm">
        <label class="f">الموظف<select name="emp">${empOpts()}</select></label>
        <label class="f">النموذج<select name="kind" id="frmKind">${Object.entries(FORMS).map(([k, v]) => `<option value="${k}">${v.name}</option>`).join('')}</select></label>
        <div id="frmFields" style="display:contents"></div>
        <button type="submit">معاينة وطباعة</button>
      </form></div>`);
  const draw = () => {
    const k = document.getElementById('frmKind').value;
    document.getElementById('frmFields').innerHTML = FORMS[k].fields.map(([n, l, t]) => `<label class="f">${l}<input name="f_${n}" type="${t}"></label>`).join('');
  };
  document.getElementById('frmKind').onchange = draw; draw();
  document.getElementById('frmForm').onsubmit = async (ev) => {
    ev.preventDefault();
    const raw = Object.fromEntries(new FormData(ev.target));
    const e = state.employees.find((x) => x.id === Number(raw.emp));
    if (!e) return toast('اختر موظفًا', true);
    const f = {}; for (const [k, v] of Object.entries(raw)) if (k.startsWith('f_')) f[k.slice(2)] = v;
    if (raw.kind === 'clearance') {
      try {
        const b = await api('/api/leave-balance?employee_id=' + e.id);
        const dpm = Number(state.settings.days_per_month) || 30;
        const rem = Math.max(0, Number(b.annual_remaining) || 0);
        if (rem > 0 && Number(e.base_salary) > 0) { const daily = Math.round((e.base_salary / dpm) * 100) / 100; f._cash = { days: rem, daily, dpm, amount: Math.round(rem * daily * 100) / 100 }; }
      } catch (err) { /* بدون رصيد */ }
    }
    const F = FORMS[raw.kind];
    const today = cairoDate();
    const bg = modal(F.name, `
      <div class="print-area"><div class="payslip" style="line-height:2">
        <h2>${esc(state.settings.company_name || PRODUCT_NAME)}</h2>
        <div class="sub">${F.name} · التاريخ: ${today}</div>
        ${F.body(f, e)}
        <p class="muted" style="margin-top:22px;text-align:center">توقيع الموظف: ____________ &nbsp;&nbsp; توقيع الإدارة: ____________</p>
        <p class="muted" style="text-align:center;font-size:12px">${FORM_NOTE}</p>
        <p class="print-credit">${PRODUCT_NAME} · Sanad Finance</p>
      </div></div>
      <div class="actions" style="margin-top:14px"><button onclick="window.print()">طباعة / حفظ PDF</button>
      <button class="ghost" onclick="this.closest('.modal-bg').remove()">إغلاق</button></div>`);
  };
};

// صفوف الإجازات والعطلات داخل سجل الحضور (تظهر كصف بنوع الإجازة، والساعات فقط لو مدفوعة)
const PAID_LEAVE_TYPES = ['annual', 'casual', 'maternity', 'hajj'];
async function leaveRowsFor(month) {
  const [leaves, hols] = await Promise.all([api('/api/leaves').then((r) => r.filter((x) => x.status === 'approved')), api('/api/holidays?year=' + month.slice(0, 4))]);
  const hrs = Number(state.settings.weekly_leave_hours) || 6;
  const out = [];
  const [y, mo] = month.split('-').map(Number);
  const last = new Date(y, mo, 0).getDate();
  for (const l of leaves) {
    const emp = state.employees.find((e) => e.id === l.employee_id) || {};
    for (let d = 1; d <= last; d++) {
      const ds = `${month}-${String(d).padStart(2, '0')}`;
      if (ds < l.start_date || ds > l.end_date) continue;
      const paid = PAID_LEAVE_TYPES.includes(l.type);
      out.push({ kind: 'leave', id: l.id, date: ds, employee_name: l.employee_name, employee_code: emp.code, label: LEAVE_NAMES[l.type] || l.type, paid: paid && emp.pay_model === 'hourly', paidMin: hrs * 60, note: l.note });
    }
  }
  for (const h of hols) {
    if (!h.date.startsWith(month + '-')) continue;
    out.push({ kind: 'holiday', id: h.id, date: h.date, employee_name: 'كل الموظفين', employee_code: '', label: h.name, paid: false, note: '' });
  }
  return out;
}

// شريط تنبيهات الامتثال (تنبيه فقط)
async function complianceBanner(month) {
  let c; try { c = await api('/api/compliance?month=' + month); } catch (e) { return ''; }
  const items = [];
  if (c.min_wage.below.length) items.push(`أجر أقل من الحد الأدنى (${c.min_wage.applied.toLocaleString('en-EG')} للدوام الكامل): ${c.min_wage.below.map((e) => esc(e.name) + ' (' + e.base_salary + ')').join('، ')}`);
  if (c.long_days.length) items.push(`أيام فوق الحد اليومي (${c.long_days.length}): ${c.long_days.slice(0, 5).map((x) => esc(x.employee) + ' ' + x.date + ' (' + x.hours + ' س)').join('، ')}`);
  if (c.long_weeks.length) items.push(`أسابيع فوق الحد الأسبوعي: ${c.long_weeks.map((x) => esc(x.employee) + ' أسبوع ' + x.week_start + ' (' + x.hours + ' س)').join('، ')}`);
  if (c.no_rest_weeks.length) items.push(`أسابيع بدون يوم راحة: ${c.no_rest_weeks.map((x) => esc(x.employee) + ' أسبوع ' + x.week_start).join('، ')}`);
  const nxt = c.min_wage.next && c.min_wage.next_from && month + '-01' < c.min_wage.next_from ? `<div class="muted" style="margin-top:6px">تنبيه قادم: الحد الأدنى للأجر يصبح ${Number(c.min_wage.next).toLocaleString('en-EG')} من ${esc(c.min_wage.next_from)}.</div>` : '';
  if (!items.length && !nxt) return '';
  return `<div class="card app-note" style="border-color:#f0c36d;background:#fff9ec"><b>تنبيهات قانون العمل (للعلم فقط، لا تغيّر الحساب)</b>${items.map((i) => `<div style="margin-top:6px">• ${i}</div>`).join('')}${nxt}<div class="muted" style="margin-top:6px">فترات الراحة أثناء اليوم لا تُسجَّل في النظام فلا يمكن فحصها.</div></div>`;
}

function balYear() { state.balYear = Number(document.getElementById('balYear').value); VIEWS.leaves(); }
async function delAdj(id) { if (!await appConfirm('حذف هذه التسوية؟')) return; await api('/api/leave-adjustments/' + id, 'DELETE'); toast('تم الحذف'); VIEWS.leaves(); }

const BAL_HEAD = '<th>استحقاق</th><th>مُرحَّل</th><th>تسوية</th><th>مستخدم</th><th>متبقي</th><th>للقادمة</th>';
const balCells = (b) => `<td class="num">${b.entitlement ?? '—'}${b.note ? ' <span title="' + esc(b.note) + '" style="cursor:help;color:#b45309">ⓘ</span>' : ''}</td><td class="num">${b.carried_in}</td><td class="num">${b.manual_adjustment}</td><td class="num">${b.annual_used + b.casual_used}</td><td class="num"><b>${b.remaining}</b></td><td class="num">${b.carry_out}</td>`;
// v1115: سبب الرصيد الصفر (موظف جديد أو تاريخ تعيين ناقص) يتكتب تحت الجدول مش يتخفي في تلميح
const balNotes = (rows, labelFn) => { const ns = (rows || []).filter((b) => b.note); return ns.length ? '<p class="muted" style="margin-top:8px;line-height:1.9">' + ns.map((b) => '<b>' + esc(labelFn(b)) + ':</b> ' + esc(b.note)).join(' · ') + '</p>' : ''; };
function balReportModal(title, inner) {
  modal(title, `<div class="print-area"><div class="payslip balrep" style="max-width:none;line-height:1.7">
    <h2>${esc(state.settings.company_name || PRODUCT_NAME)}</h2>
    <div class="sub">${title} · تاريخ الطباعة: ${cairoDate()}</div>
    ${inner}
    <p class="muted" style="margin-top:10px;font-size:12px">مُرحَّل = من السنة السابقة. المستخدم = سنوية + عارضة. الرصيد = الاستحقاق + المُرحَّل + التسوية − المستخدم. الترصيد: ${CARRY_NAMES[state.carryMode] || ''}. الأرقام استرشادية وتُراجَع مع لائحة الشركة.</p>
    <p class="muted" style="margin-top:18px;text-align:center">توقيع الموظف: ____________ &nbsp;&nbsp; توقيع الإدارة: ____________</p>
    <p class="print-credit">${PRODUCT_NAME} · Sanad Finance</p></div></div>
    <div class="actions" style="margin-top:14px"><button onclick="window.print()">طباعة / حفظ PDF</button>
    <button class="ghost" onclick="this.closest('.modal-bg').remove()">إغلاق</button></div>`);
}
async function printBalAll() {
  const year = state.balYear || new Date().getFullYear();
  const bal = await api('/api/leave-balances?year=' + year);
  if (!bal.length) return toast('لا يوجد موظفون', true);
  state.carryMode = bal[0].carry_mode;
  balReportModal('تقرير أرصدة الإجازات السنوية ' + year, `<table class="grid" style="width:100%"><thead><tr><th>الموظف</th>${BAL_HEAD}</tr></thead><tbody>${bal.map((b) => `<tr><td>${esc(b.name)}</td>${balCells(b)}</tr>`).join('')}</tbody></table>${balNotes(bal, (b) => b.name)}`);
}
async function printBalEmp() {
  const id = Number(document.getElementById('balEmp').value);
  const emp = state.employees.find((e) => e.id === id);
  if (!emp) return toast('اختر موظفًا', true);
  const year = state.balYear || new Date().getFullYear();
  const cur = await api(`/api/leave-balance?employee_id=${id}&year=${year}`);
  state.carryMode = cur.carry_mode;
  const years = []; for (let y = cur.start_year; y <= year; y++) years.push(y);
  const rows = await Promise.all(years.map((y) => api(`/api/leave-balance?employee_id=${id}&year=${y}`)));
  const adjs = (await api('/api/leave-adjustments')).filter((a) => a.employee_id === id);
  const leaves = (await api('/api/leaves?employee_id=' + id)).filter((l) => l.status === 'approved' && l.start_date.startsWith(year + '-'));
  balReportModal(`كشف رصيد الإجازات - ${esc(emp.name)}`, `
    <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:6px"><span>الموظف: <b>${esc(emp.name)}</b> (${esc(emp.code)})</span><span>تاريخ التعيين: ${esc(emp.hire_date || '—')}</span></div>
    <table class="grid" style="width:100%;margin-top:8px"><thead><tr><th>السنة</th>${BAL_HEAD}</tr></thead><tbody>${rows.map((b) => `<tr><td class="num">${b.year}</td>${balCells(b)}</tr>`).join('')}</tbody></table>${balNotes(rows, (b) => 'سنة ' + b.year)}
    ${adjs.length ? `<h3 style="margin-top:10px">التسويات اليدوية</h3><table class="grid" style="width:100%"><tbody>${adjs.map((a) => `<tr><td class="num">${a.year}</td><td class="num">${a.days}</td><td>${esc(a.note || '')}</td></tr>`).join('')}</tbody></table>` : ''}
    <h3 style="margin-top:10px">إجازات سنة ${year}</h3>
    <table class="grid" style="width:100%"><thead><tr><th>النوع</th><th>من</th><th>إلى</th><th>الأيام</th></tr></thead><tbody>${leaves.map((l) => `<tr><td>${LEAVE_NAMES[l.type] || l.type}</td><td class="num">${l.start_date}</td><td class="num">${l.end_date}</td><td class="num">${l.days}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">لا توجد إجازات مسجلة</td></tr>'}</tbody></table>`);
}


// ---------- بصمة الجهاز (WebAuthn في المتصفح / مفتاح محمي ببصمة الإصبع في التطبيق) ----------
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
async function bioKind() {
  if (window.AndroidBridge && typeof window.AndroidBridge.bioSupported === 'function') return window.AndroidBridge.bioSupported() ? 'android' : null;
  if (window.PublicKeyCredential && PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable) {
    try { return (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()) ? 'webauthn' : null; } catch { return null; }
  }
  return null;
}
function androidBio(mode, challenge) {
  return new Promise((resolve, reject) => {
    window.__bioDone = (j) => { const r = JSON.parse(j); r.ok ? resolve(r) : reject(new Error(r.error || 'تعذر قراءة البصمة')); };
    window.AndroidBridge.bioSign(mode, challenge);
  });
}
// mode: 'register' أو 'sign'. يرجع جسم الإثبات للسيرفر
async function bioProof(kind, mode, credId) {
  const challenge = (await api('/api/bio/challenge')).challenge;
  if (kind === 'android') {
    const r = await androidBio(mode, challenge);
    return mode === 'register' ? { kind, public_key: r.public_key, signature: r.signature } : { kind, signature: r.signature };
  }
  try {
    if (mode === 'register') {
      const c = await navigator.credentials.create({ publicKey: { challenge: unb64u(challenge), rp: { name: 'سند فاينانس', id: location.hostname },
        user: { id: new TextEncoder().encode('emp' + state.me.employee_id), name: state.me.username, displayName: state.me.username },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }], authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' }, timeout: 60000, attestation: 'none' } });
      return { kind, clientDataJSON: b64u(c.response.clientDataJSON), attestationObject: b64u(c.response.attestationObject) };
    }
    const a = await navigator.credentials.get({ publicKey: { challenge: unb64u(challenge), rpId: location.hostname, userVerification: 'required', timeout: 60000,
      allowCredentials: [{ type: 'public-key', id: unb64u(credId) }] } });
    return { kind, id: b64u(a.rawId), clientDataJSON: b64u(a.response.clientDataJSON), authenticatorData: b64u(a.response.authenticatorData), signature: b64u(a.response.signature) };
  } catch (e) { throw new Error('تم إلغاء أو فشل تأكيد البصمة'); }
}

// ---------- تسجيل حضور/انصراف بالموقع (الموظف) ----------
VIEWS.checkin = async () => {
  const st = await api('/api/checkin/status');
  if (!st.allowed) { if (state.me.role === 'employee') { location.hash = '#/statement'; return; } return render('checkin', '<div class="card"><p>الميزة غير مفعّلة أو حسابك غير مرتبط بموظف.</p></div>'); }
  const open = st.open;
  const l = st.last;
  const bk = st.bio_mode ? await bioKind() : null;
  render('checkin', `
    <div class="card" style="text-align:center">
      <h2>أهلًا ${esc(st.name || '')}</h2>
      <p class="muted" id="ciState">${open ? `حضورك مسجل الساعة <b>${open.check_in}</b>. اضغط بصمة خروج لما تخلص.` : 'اضغط بصمة دخول لما توصل مكان العمل.'}</p>
      <button id="ciBtn" style="width:100%;font-size:28px;padding:34px 10px;border-radius:18px;background:${open ? '#dc2626' : '#16a34a'}">${open ? 'بصمة خروج' : 'بصمة دخول'}</button>
      <p id="ciMsg" style="min-height:44px;margin-top:14px;font-weight:600"></p>
      ${st.bio_mode ? (st.bio_registered ? '<p class="muted">🔒 هيتطلب بصمة إصبعك قبل التسجيل</p>' : (bk ? '<button class="ghost" id="bioReg" style="width:100%;margin-bottom:8px">🔒 فعّل بصمة الإصبع على هذا الجهاز</button>' + (st.bio_required ? '<p class="muted">يجب تفعيل بصمة إصبعك أولًا لتتمكن من تسجيل الحضور.</p>' : '') : (st.bio_required ? '<p class="neg">التسجيل يتطلب بصمة الإصبع وجهازك لا يدعمها. استخدم تليفونًا فيه حساس بصمة أو كلم المدير.</p>' : '<p class="muted">جهازك لا يدعم بصمة الإصبع، والتسجيل بالزر العادي.</p>'))) : ''}
      ${l ? `<p class="muted">آخر تسجيل: ${l.date} ${l.check_in || '—'} → ${l.check_out || '—'}</p>` : ''}
      ${st.locations ? '' : '<p class="neg">مكان العمل لم يُحدد بعد. كلم المدير.</p>'}
      <p class="muted" style="font-size:12px">بنستخدم موقعك لحظة الضغط بس، لإثبات إنك في مكان العمل. بنحفظ الموقع والدقة مع سجل الحضور.</p>
    </div>`);
  const go = () => {
    const btn = document.getElementById('ciBtn'), msg = document.getElementById('ciMsg');
    btn.disabled = true; msg.className = ''; msg.textContent = 'بنحدد موقعك... استنى ثواني';
    if (!navigator.geolocation) { msg.className = 'neg'; msg.textContent = 'الجهاز لا يدعم تحديد الموقع'; btn.disabled = false; return; }
    navigator.geolocation.getCurrentPosition(async (p) => {
      try {
        let bio;
        if (st.bio_mode && st.bio_registered) { msg.textContent = 'أكّد ببصمة إصبعك...'; bio = await bioProof(st.bio_kind === 'android' ? 'android' : 'webauthn', 'sign', st.bio_cred_id); }
        const r = await api('/api/checkin', 'POST', { type: open ? 'out' : 'in', lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy, fix_age_s: (Date.now() - p.timestamp) / 1000, bio });
        msg.className = 'pos';
        msg.textContent = `تم ${r.type === 'out' ? 'بصمة الخروج' : 'بصمة الدخول'} الساعة ${r.time} في «${r.branch}»` + (r.flag ? ` (تنبيه: ${r.flag})` : '');
        setTimeout(() => VIEWS.checkin(), 2500);
      } catch (e) { msg.className = 'neg'; msg.textContent = e.message; btn.disabled = false; }
    }, (e) => {
      msg.className = 'neg';
      msg.textContent = e.code === 1 ? 'إذن الموقع مرفوض. فعّله من إعدادات المتصفح/التطبيق وجرب تاني' : e.code === 3 ? 'الموقع اتأخر. اطلع مكان مفتوح وجرب تاني' : 'تعذر تحديد الموقع. تأكد إن الـ GPS شغال';
      btn.disabled = false;
    }, { enableHighAccuracy: true, timeout: 25000, maximumAge: 0 });
  };
  if (st.bio_required && !st.bio_registered) { const b0 = document.getElementById('ciBtn'); b0.disabled = true; b0.style.opacity = '.45'; }
  const rb = document.getElementById('bioReg');
  if (rb) rb.onclick = async () => {
    const msg = document.getElementById('ciMsg'); msg.className = ''; msg.textContent = 'أكّد ببصمة إصبعك لتفعيلها على الجهاز...';
    try { const body = await bioProof(bk, 'register'); await api('/api/bio/register', 'POST', body); toast('تم تفعيل بصمة الإصبع'); VIEWS.checkin(); }
    catch (e) { msg.className = 'neg'; msg.textContent = e.message; }
  };
  document.getElementById('ciBtn').onclick = () => {
    if (localStorage.getItem('geo_consent') === '1') return go();
    const bg = modal('إشعار استخدام الموقع', `<p>التطبيق هيستخدم موقعك (GPS) لحظة ما تضغط حضور أو انصراف بس، عشان يتأكد إنك في مكان العمل. بنحفظ الموقع ودقته مع سجل الحضور ويشوفه المدير. مش بنتتبعك طول اليوم.</p>
      <div class="actions"><button id="okGeo">موافق وأكمل</button><button class="ghost" onclick="this.closest('.modal-bg').remove()">إلغاء</button></div>`);
    bg.querySelector('#okGeo').onclick = () => { localStorage.setItem('geo_consent', '1'); bg.remove(); go(); };
  };
};


// ---------- كشف حضور لفترة (عرض وطباعة فقط) ----------
VIEWS.attsheet = async () => {
  const q = new URLSearchParams(location.hash.split('?')[1] || '');
  const m = thisMonth();
  const from = q.get('from') || m + '-01', to = q.get('to') || m + '-31';
  const d = await api(`/api/attendance/sheet?from=${from}&to=${to}`);
  const tm = (t) => (t ? String(t).slice(11, 16) || String(t).slice(0, 5) : '');
  const rows = d.rows.map((r) => `<tr><td><b>${esc(r.name)}</b><div class="muted" style="font-size:.8em">${esc(r.code)}${r.late_minutes ? ' · تأخير ' + r.late_minutes + ' د' : ''}</div></td><td class="num">${r.days}</td><td class="num">${r.hours}</td><td class="num">${r.leave_days || ''}</td></tr>
    ${r.daily.length || r.leaves.length ? `<tr class="sub"><td colspan="4"><details><summary class="muted">تفاصيل ${esc(r.name)}</summary>
      <table class="grid"><thead><tr><th>التاريخ</th><th>دخول</th><th>خروج</th><th>ساعات</th></tr></thead><tbody>${r.daily.map((x) => `<tr><td class="num">${x.date}</td><td class="num">${esc(tm(x.check_in))}</td><td class="num">${esc(tm(x.check_out))}</td><td class="num">${x.hours}</td></tr>`).join('')}</tbody></table>
      ${r.leaves.map((x) => `<p class="muted">إجازة ${LEAVE_NAMES[x.type] || x.type}: ${x.start} إلى ${x.end} (${x.days} يوم)</p>`).join('')}</details></td></tr>` : ''}`).join('');
  render('attsheet', `<div class="card"><h2>كشف الحضور</h2>
    <form class="row no-print" onsubmit="event.preventDefault();const f=this;location.hash='#/attsheet?from='+f.from.value+'&to='+f.to.value">
      <label class="f">من<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(from)}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="from" value="${from}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label><label class="f">إلى<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(to)}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="to" value="${to}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
      <button type="submit">عرض</button><button type="button" class="ghost" onclick="document.querySelectorAll('details').forEach((x)=>x.open=true);window.print()">طباعة</button></form>
    <div class="print-area"><h3 style="text-align:center">كشف حضور الموظفين</h3><p style="text-align:center">من ${from} إلى ${to}</p>
    <div class="table-wrap"><table class="grid"><thead><tr><th>الموظف</th><th>الأيام</th><th>الساعات</th><th>إجازات</th></tr></thead><tbody>${rows || '<tr><td colspan="4" class="muted">لا يوجد موظفون.</td></tr>'}</tbody></table></div>
    ${d.holidays.length ? `<p class="muted">عطلات في الفترة: ${d.holidays.map((h) => h.date + ' ' + esc(h.name)).join('، ')}</p>` : ''}</div></div>`);
};


// ---------- دفتر الحضور الشهري: تجميع الشهر واعتماده وقفله ----------
const BOOK_ST = { none: 'لم اتحسبش', draft: 'تحت المراجعة', approved: 'معتمد' };
const BOOK_DAY_ST = { present: 'حاضر', incomplete: 'دخول بدون خروج', absent: 'غائب', leave: 'إجازة', holiday: 'عطلة رسمية', rest: 'راحة', excused: 'مبرَّر', future: '—' };
const attBookMonth = () => new URLSearchParams(location.hash.split('?')[1] || '').get('month') || thisMonth();
window.attBooksBuild = async (month) => {
  try {
    const r = await api('/api/att/books/build', 'POST', { month });
    toast('اتحسب ' + r.made + ' دفتر' + (r.locked ? ' · ' + r.locked + ' معتمد اتساب كما هو' : ''));
    VIEWS.attbooks();
  } catch (e) { toast(e.message, true); }
};
window.attBookApprove = async (id) => {
  if (!await appConfirm('اعتماد الدفتر؟ بعد الاعتماد تُقفل أيام هذا الشهر ولا يمكن تعديلها من شاشة الحضور.')) return;
  try { await api('/api/att/books/' + id + '/approve', 'POST', {}); toast('الدفتر اتعتمد'); VIEWS.attbooks(); } catch (e) { toast(e.message, true); }
};
window.attBookUnapprove = async (id) => {
  const reason = await appPrompt('سبب فك الاعتماد (هيتسجل في سجل الدفتر):');
  if (reason === null) return;
  try { await api('/api/att/books/' + id + '/unapprove', 'POST', { reason }); toast('الاعتماد اتفك'); VIEWS.attbooks(); } catch (e) { toast(e.message, true); }
};
async function attBookDetail(id) {
  const d = await api('/api/att/books/' + id);
  const t = d.totals, m = d.month;
  const hm = (x) => (x ? String(x).slice(0, 5) : '');
  const hh = (min) => (min ? (Math.round(Number(min) / 6) / 10) : '');
  const hasNote = d.days.some((x) => String(x.note || '').trim());
  const days = d.days.map((x) => {
    // سطر صغير جوه الحالة عشان الموبايل يعرض الأرقام كمان (الجدول بيتحول كروت على الشاشات الصغيرة)
    const bits = [];
    if (x.worked_minutes) bits.push(hh(x.worked_minutes) + ' ساعة');
    if (x.late_minutes) bits.push('تأخير ' + x.late_minutes + ' د');
    if (x.early_minutes) bits.push('مبكر ' + x.early_minutes + ' د');
    if (x.overtime_minutes) bits.push('إضافي ' + hh(x.overtime_minutes) + ' س');
    const cov = Number(x.late_cover || 0) + Number(x.early_cover || 0);
    if (cov) bits.push('معفو ' + cov + ' د');
    if (x.excused) bits.push('بقرار تجاهل');
    return `<tr class="${x.status === 'absent' ? 'off' : ''}">
    <td class="num">${x.date}</td>
    <td>${BOOK_DAY_ST[x.status] || x.status}${x.leave_type ? ' · ' + (LEAVE_NAMES[x.leave_type] || x.leave_type) : ''}${bits.length ? `<div class="muted" style="font-size:.78em">${bits.join(' · ')}</div>` : ''}</td>
    <td class="num">${hm(x.check_in)}</td><td class="num">${hm(x.check_out)}</td>
    <td class="num">${hh(x.worked_minutes)}</td>
    <td class="num ${x.late_minutes ? 'neg' : ''}">${x.late_minutes || ''}</td>
    <td class="num ${x.early_minutes ? 'neg' : ''}">${x.early_minutes || ''}</td>
    <td class="num">${hh(x.overtime_minutes)}</td>
    ${hasNote ? `<td class="muted">${esc(x.note || '')}</td>` : ''}</tr>`;
  }).join('');
  const audit = (d.audit || []).map((a) => `<div class="muted" style="font-size:.85em">${a.action === 'approve' ? 'اعتماد' : 'فك اعتماد'} — ${esc(a.by_user || '')} — ${new Date(a.at).toLocaleString('ar-EG')}${a.note ? ' — ' + esc(a.note) : ''}</div>`).join('');
  render('attbooks', `<div class="card">
    <div class="report-head"><div><h2 class="page-title">دفتر حضور ${esc(d.employee.name)}</h2><p class="muted">${m} · ${esc(d.employee.code)}${d.employee.department ? ' · ' + esc(d.employee.department) : ''} · وردية ${d.sched_hours} ساعة</p></div>
      <div class="report-tools no-print">
        <button type="button" class="ghost" onclick="location.hash='#/attbooks?month=${m}'">رجوع للقائمة</button>
        ${d.book.status === 'approved' ? `<button type="button" class="secondary" onclick="attBookUnapprove(${d.book.id})">فك الاعتماد</button>` : `<button type="button" onclick="attBookApprove(${d.book.id})">اعتماد الدفتر</button>`}
      </div></div>
    <div class="kpis small">
      <div class="kpi"><div class="kn">${t.workdays}</div><div class="kl">أيام عمل مطلوبة</div></div>
      <div class="kpi"><div class="kn">${t.present}</div><div class="kl">أيام حضور</div></div>
      <div class="kpi accent"><div class="kn">${t.absent}</div><div class="kl">أيام غياب</div></div>
      <div class="kpi"><div class="kn">${t.leave}</div><div class="kl">أيام إجازة</div></div>
      ${t.excused ? `<div class="kpi"><div class="kn">${t.excused}</div><div class="kl">أيام مبرَّرة</div></div>` : ''}
    </div>
    <p class="muted" style="margin:6px 0">تأخير ${t.late} دقيقة · انصراف مبكر ${t.early} دقيقة · ساعات عمل ${t.worked} · إضافي ${hh(t.ot)} ساعة${t.ot_approved ? ' (المعتمد ' + hh(t.ot_approved) + ' س)' : ''}${t.waived ? ' · معفو بالطلبات/التنبيهات ' + t.waived + ' دقيقة' : ''}${t.incomplete ? ' · ' + t.incomplete + ' يوم دخول بدون خروج' : ''}</p>
    <p class="muted">الحالة: <b>${BOOK_ST[d.book.status] || d.book.status}</b>${d.book.approved_by ? ' — اعتمده ' + esc(d.book.approved_by) + ' في ' + new Date(d.book.approved_at).toLocaleString('ar-EG') : ''}${t.incomplete ? ' · فيه ' + t.incomplete + ' يوم دخول بدون خروج لازم يظبط' : ''}</p>
    <div class="table-wrap"><table class="grid"><thead><tr><th>التاريخ</th><th>الحالة</th><th>دخول</th><th>خروج</th><th>ساعات</th><th>تأخير (د)</th><th>مبكر (د)</th><th>إضافي (س)</th>${hasNote ? '<th style="width:1%">ملاحظة</th>' : ''}</tr></thead><tbody>${days}</tbody></table></div>
    ${d.book.status === 'approved' ? '<p class="muted">هذه الأرقام متجمدة وقت الاعتماد. لتعديل يوم: فك الاعتماد أولًا من الزر بالأعلى.</p>' : '<p class="muted">إن احتجت تعديل بصمة: عدّلها من شاشة «الحضور والانصراف» ثم اضغط «احسب / حدّث» في القائمة لتتجدد الأرقام.</p>'}
    ${audit ? '<h3 style="margin-top:10px">سجل الدفتر</h3>' + audit : ''}
  </div>`);
}
VIEWS.attbooks = async () => {
  const q = new URLSearchParams(location.hash.split('?')[1] || '');
  const month = q.get('month') || thisMonth();
  if (q.get('id')) return attBookDetail(Number(q.get('id')));
  const d = await api('/api/att/books?month=' + month);
  const s = d.summary;
  const showInc = d.rows.some((r) => (r.totals || {}).incomplete);
  const rows = d.rows.map((r) => {
    const t = r.totals || {};
    const hh = (min) => (min ? (Math.round(Number(min) / 6) / 10) : 0);
    const acts = [];
    if (r.book_id) acts.push(`<button class="sm ghost" onclick="location.hash='#/attbooks?month=${month}&id=${r.book_id}'">تفاصيل</button>`);
    if (r.status === 'approved') acts.push(`<button class="sm secondary" onclick="attBookUnapprove(${r.book_id})">فك الاعتماد</button>`);
    else if (r.book_id) acts.push(`<button class="sm" onclick="attBookApprove(${r.book_id})">اعتماد</button>`);
    return `<tr>
      <td><b>${esc(r.name)}</b><div class="muted" style="font-size:.8em">${esc(r.code)}${r.department ? ' · ' + esc(r.department) : ''}</div></td>
      <td class="num">${t.workdays || 0}</td>
      <td class="num">${t.present || 0}</td>
      <td class="num ${t.absent ? 'neg' : ''}">${t.absent || 0}</td>
      ${showInc ? `<td class="num ${t.incomplete ? 'neg' : ''}">${t.incomplete || 0}</td>` : ''}
      <td class="num">${t.leave || 0}</td>
      <td class="num ${t.late ? 'neg' : ''}">${t.late || 0}</td>
      <td class="num ${t.early ? 'neg' : ''}">${t.early || 0}</td>
      <td class="num">${t.worked || 0}</td>
      <td class="num">${hh(t.ot)}</td>
      <td>${BOOK_ST[r.status] || r.status}${r.status === 'approved' && r.approved_by ? `<div class="muted" style="font-size:.75em">${esc(r.approved_by)}</div>` : ''}</td>
      <td style="white-space:nowrap">${acts.join(' ')}</td></tr>`;
  }).join('');
  render('attbooks', `<div class="card">
    <h2>دفتر الحضور الشهري</h2>
    <p class="muted">لكل موظف دفتر شهري بيجمع أيام العمل والحضور والغياب والإجازات والتأخير والانصراف المبكر والإضافي من البصمات والإجازات المعتمدة والعطلات. راجعه وبعدها اعتمده: الاعتماد بيقفل أيام الشهر (مش هتتعدل من شاشة الحضور) وبيثبّت الأرقام اللي الرواتب هتتحسب عليها.</p>
    <div class="row no-print" style="display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap">
      <label class="f"><span>الشهر</span><span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="شهر/سنة" value="${moyOf(month)}" onchange="dtmSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="month" id="attBookMonth" value="${month}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtmOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
      <button type="button" onclick="attBooksBuild('${month}')">احسب / حدّث الشهر</button>
      <button type="button" class="ghost" onclick="location.hash='#/attreqs?month=${month}'">طلبات الحضور</button>
      <button type="button" class="ghost" onclick="location.hash='#/attalerts?month=${month}'">تنبيهات الحضور</button>
      <button type="button" class="ghost" onclick="location.hash='#/attendance'">الحضور والانصراف</button>
    </div>
    <div class="kpis small" style="margin-top:12px">
      <div class="kpi"><div class="kn">${s.approved}<small> من ${s.employees}</small></div><div class="kl">دفاتر معتمدة</div></div>
      <div class="kpi"><div class="kn">${s.draft}</div><div class="kl">تحت المراجعة</div></div>
      <div class="kpi"><div class="kn">${s.none}</div><div class="kl">لم اتحسبتش</div></div>
      <div class="kpi accent"><div class="kn">${s.absent}</div><div class="kl">إجمالي أيام الغياب</div></div>
    </div>
    <div class="table-wrap" style="margin-top:10px"><table class="grid"><thead><tr>
      <th>الموظف</th><th>أيام العمل</th><th>حضور</th><th>غياب</th>${showInc ? '<th>ناقص</th>' : ''}<th>إجازات</th><th>تأخير (د)</th><th>مبكر (د)</th><th>ساعات</th><th>إضافي (س)</th><th>الحالة</th><th></th>
    </tr></thead><tbody>${rows || `<tr><td colspan="${showInc ? 12 : 11}" class="muted">لا يوجد موظفون نشطون.</td></tr>`}</tbody></table></div>
    ${s.none || s.draft ? '<p class="muted" style="margin-top:8px">توجد دفاتر لا تزال تحت المراجعة — ستظهر الرواتب بتحذير حتى تعتمدها.</p>' : ''}
  </div>`);
  document.getElementById('attBookMonth').onchange = (e) => { location.hash = '#/attbooks?month=' + e.target.value; };
};

// ---------- طلبات الحضور: إضافي / إذن تأخير / إذن انصراف مبكر ----------
const ATT_REQ_AR = { overtime: 'إضافي', late: 'إذن تأخير', early: 'إذن انصراف مبكر' };
const ATT_REQ_ST = { pending: 'بانتظار القرار', approved: 'معتمد', rejected: 'مرفوض' };
const ATT_ALERT_AR = { absence: 'غياب', late: 'تأخير', early: 'انصراف مبكر', incomplete: 'دخول بدون خروج' };
const ATT_ALERT_ST = { open: 'محتاج قرار', deducted: 'اتخصم', ignored: 'اتجاهل' };

window.attReqSave = async (ev) => {
  ev.preventDefault();
  const f = Object.fromEntries(new FormData(document.getElementById('attReqF')));
  const approve = !!(ev.submitter && ev.submitter.dataset.approve === '1');
  if (!f.employee_id || !f.date) return toast('اختار الموظف والتاريخ', true);
  if (!(Number(f.minutes) > 0)) return toast('اكتب عدد الدقايق', true);
  try {
    await api('/api/att/requests', 'POST', Object.assign({}, f, { approve }));
    toast(approve ? 'الطلب اتسجل واتعتمد' : 'الطلب اتسجل وبانتظار القرار');
    VIEWS.attreqs();
  } catch (e) { toast(e.message, true); }
};
window.attReqDecide = async (id, decision) => {
  let note = '';
  if (decision === 'reject') { const v = await appPrompt('سبب الرفض (اختياري):'); if (v === null) return; note = v; }
  try { await api('/api/att/requests/' + id + '/decide', 'POST', { decision, note }); toast(decision === 'approve' ? 'الطلب اتعتمد' : 'الطلب اترفض'); VIEWS.attreqs(); } catch (e) { toast(e.message, true); }
};
window.attReqDelete = async (id) => {
  if (!await appConfirm('حذف الطلب المعلّق؟')) return;
  try { await api('/api/att/requests/' + id, 'DELETE'); toast('اتحذف'); VIEWS.attreqs(); } catch (e) { toast(e.message, true); }
};
VIEWS.attreqs = async () => {
  const q = new URLSearchParams(location.hash.split('?')[1] || '');
  const month = q.get('month') || thisMonth();
  const status = q.get('status') || '';
  const d = await api('/api/att/requests?month=' + month + (status ? '&status=' + status : ''));
  const emps = (await api('/api/employees')).filter((e) => Number(e.active) !== 0);
  const rows = (d.rows || []).map((r) => {
    const acts = [];
    if (r.status === 'pending') {
      acts.push(`<button class="sm" onclick="attReqDecide(${r.id},'approve')">موافقة</button>`);
      acts.push(`<button class="sm ghost danger" onclick="attReqDecide(${r.id},'reject')">رفض</button>`);
      acts.push(`<button class="sm ghost" onclick="attReqDelete(${r.id})">حذف</button>`);
    }
    return `<tr class="${r.status === 'rejected' ? 'off' : ''}">
      <td><b>${esc(r.employee_name)}</b>${r.employee_code ? ` <span class="muted" style="font-size:.8em">${esc(r.employee_code)}</span>` : ''}</td>
      <td>${ATT_REQ_AR[r.kind] || r.kind}</td>
      <td class="num">${r.date}</td>
      <td class="num">${r.minutes}</td>
      <td class="muted">${esc(r.reason || '')}</td>
      <td>${ATT_REQ_ST[r.status] || r.status}${r.decided_by ? `<div class="muted" style="font-size:.75em">${esc(r.decided_by)}</div>` : ''}</td>
      <td style="white-space:nowrap">${acts.join(' ')}</td></tr>`;
  }).join('');
  const today = cairoDate();
  const empOpts = emps.map((e) => `<option value="${e.id}">${esc(e.name)}</option>`).join('');
  render('attreqs', `<div class="card">
    <h2>طلبات الحضور</h2>
    <p class="muted">كل طلب بيتسجل على يوم محدد بعدد دقايق: <b>إذن تأخير</b> بيلغي التأخير في حدود الدقايق المطلوبة، <b>إذن انصراف مبكر</b> بيلغي الانصراف المبكر، و<b>الإضافي</b> بيسقّف ساعات الإضافي اللي بتتحسب. الطلب مش بيأثر على الأرقام غير بعد ما يتعتمد.</p>
    <form id="attReqF" class="row" style="display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap">
      <label class="f"><span>الموظف</span><select name="employee_id" required>${empOpts}</select></label>
      <label class="f"><span>النوع</span><select name="kind">${Object.entries(ATT_REQ_AR).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
      <label class="f"><span>التاريخ</span><span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(today)}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="date" value="${today}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
      <label class="f"><span>الدقايق</span><input name="minutes" type="number" min="1" max="720" step="5" value="60" required></label>
      <label class="f" style="flex:1 1 200px"><span>السبب</span><input name="reason" placeholder="مثال: شغل إضافي لتسليم المخزون"></label>
      <button type="submit">تسجيل الطلب</button>
      <button type="submit" class="secondary" data-approve="1">تسجيل واعتماد</button>
    </form>
    <div class="row no-print" style="display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap;margin-top:12px">
      <label class="f"><span>الشهر</span><span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="شهر/سنة" value="${moyOf(month)}" onchange="dtmSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="month" id="attReqMonth" value="${month}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtmOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
      <label class="f"><span>الحالة</span><select id="attReqStatus">${[['', 'الكل'], ['pending', 'بانتظار القرار'], ['approved', 'معتمد'], ['rejected', 'مرفوض']].map(([k, v]) => `<option value="${k}" ${status === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
    </div>
    <div class="table-wrap" style="margin-top:10px"><table class="grid"><thead><tr><th>الموظف</th><th>النوع</th><th>التاريخ</th><th>دقايق</th><th>السبب</th><th>الحالة</th><th></th></tr></thead>
      <tbody>${rows || '<tr><td colspan="7" class="muted">لا توجد طلبات في هذا الشهر.</td></tr>'}</tbody></table></div>
  </div>`);
  document.getElementById('attReqMonth').onchange = (e) => { location.hash = '#/attreqs?month=' + e.target.value + (status ? '&status=' + status : ''); };
  document.getElementById('attReqStatus').onchange = (e) => { location.hash = '#/attreqs?month=' + month + (e.target.value ? '&status=' + e.target.value : ''); };
  document.getElementById('attReqF').onsubmit = window.attReqSave;
};

// ---------- تنبيهات الحضور ----------
window.attAlertScan = async (month) => {
  toast('بنمسح الشهر…');
  try {
    const r = await api('/api/att/alerts/scan', 'POST', { month });
    toast('اتعمل ' + r.made + ' تنبيه جديد' + (r.kept ? ' · ' + r.kept + ' موجود بالفعل' : '') + (r.locked ? ' · ' + r.locked + ' دفتر معتمد اتجاهل' : ''));
    VIEWS.attalerts();
  } catch (e) { toast(e.message, true); }
};
window.attAlertDecide = async (id, decision) => {
  const v = await appPrompt(decision === 'ignore' ? 'سبب التجاهل (إلزامي، هيتسجل):' : 'سبب الخصم (إلزامي، هيتسجل):');
  if (v === null) return;
  if (!String(v).trim()) return toast('لازم تكتب سبب', true);
  try { await api('/api/att/alerts/' + id + '/decide', 'POST', { decision, justification: v }); toast(decision === 'ignore' ? 'تم التجاهل: لن يُخصم' : 'اتخصم: هيتحسب في الدفتر'); VIEWS.attalerts(); } catch (e) { toast(e.message, true); }
};
window.attAlertReopen = async (id) => {
  if (!await appConfirm('إرجاع التنبيه «محتاج قرار»؟ القرار القديم بيتسجل في السجل.')) return;
  try { await api('/api/att/alerts/' + id + '/reopen', 'POST', {}); toast('رجع مفتوح'); VIEWS.attalerts(); } catch (e) { toast(e.message, true); }
};
VIEWS.attalerts = async () => {
  const q = new URLSearchParams(location.hash.split('?')[1] || '');
  const month = q.get('month') || thisMonth();
  const raw = q.get('status');
  const status = raw === null ? 'open' : (raw === 'all' ? '' : raw);
  const d = await api('/api/att/alerts?month=' + month + (status ? '&status=' + status : ''));
  const rows = (d.rows || []).map((r) => {
    const kindTxt = (ATT_ALERT_AR[r.kind] || r.kind) + ((r.kind === 'late' || r.kind === 'early') ? ' ' + r.minutes + ' د' : '');
    const due = r.status === 'open'
      ? (r.overdue ? `<span class="neg">متأخر ${Math.abs(r.days_left)} يوم</span>` : (r.days_left <= 0 ? 'آخر يوم' : 'باقي ' + r.days_left + ' يوم'))
      : '—';
    const acts = r.status === 'open'
      ? `<button class="sm danger" onclick="attAlertDecide(${r.id},'deduct')">خصم</button> <button class="sm ghost" onclick="attAlertDecide(${r.id},'ignore')">تجاهل</button>`
      : `<button class="sm ghost" onclick="attAlertReopen(${r.id})">إرجاع</button>`;
    return `<tr class="${r.status === 'ignored' ? 'off' : ''}">
      <td><b>${esc(r.employee_name)}</b></td>
      <td class="num">${r.date}</td>
      <td>${kindTxt}</td>
      <td>${ATT_ALERT_ST[r.status] || r.status}${r.justification ? `<div class="muted" style="font-size:.78em">${esc(r.justification)}</div>` : ''}</td>
      <td class="num">${due}</td>
      <td style="white-space:nowrap">${acts}</td></tr>`;
  }).join('');
  const stOpts = [['open', 'محتاج قرار'], ['deducted', 'اتخصم'], ['ignored', 'اتجاهل'], ['all', 'الكل']];
  render('attalerts', `<div class="card">
    <h2>تنبيهات الحضور</h2>
    <p class="muted">«مسح الشهر» بيعمل تنبيه لكل يوم فيه غياب أو تأخير أو انصراف مبكر أو دخول بدون خروج. كل تنبيه محتاج قرار بسبب مكتوب: <b>خصم</b> يُحسب كما هو، و<b>تجاهل</b> يُستبعد من الحساب (يُعد الغياب مبررًا ويُلغى التأخير). المهلة ${d.deadline_days} يوم من تاريخ اليوم، وبعدها التنبيه يتحسب متأخر.</p>
    <div class="row no-print" style="display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap">
      <label class="f"><span>الشهر</span><span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="شهر/سنة" value="${moyOf(month)}" onchange="dtmSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="month" id="attAlertMonth" value="${month}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtmOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
      <label class="f"><span>الحالة</span><select id="attAlertStatus">${stOpts.map(([k, v]) => `<option value="${k}" ${(status || 'all') === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      <button type="button" onclick="attAlertScan('${month}')">مسح الشهر</button>
      <button type="button" class="ghost" onclick="location.hash='#/attbooks?month=${month}'">دفتر الحضور</button>
    </div>
    <div class="kpis small" style="margin-top:12px">
      <div class="kpi accent"><div class="kn">${d.open}</div><div class="kl">محتاج قرار</div></div>
      <div class="kpi"><div class="kn">${d.overdue}</div><div class="kl">اتأخر عن المهلة</div></div>
    </div>
    <div class="table-wrap" style="margin-top:10px"><table class="grid"><thead><tr><th>الموظف</th><th>اليوم</th><th>التنبيه</th><th>الحالة</th><th>المهلة</th><th></th></tr></thead>
      <tbody>${rows || '<tr><td colspan="6" class="muted">لا توجد تنبيهات. اضغط «مسح الشهر» ليجمع النظام تنبيهات الشهر من البصمات.</td></tr>'}</tbody></table></div>
    <p class="muted" style="margin-top:8px">بعد ما تقرر، اضغط «احسب / حدّث» في دفتر الحضور عشان أرقام الشهر تتجدد على القرارات.</p>
  </div>`);
  document.getElementById('attAlertMonth').onchange = (e) => { location.hash = '#/attalerts?month=' + e.target.value + (status ? '&status=' + status : ''); };
  document.getElementById('attAlertStatus').onchange = (e) => { location.hash = '#/attalerts?month=' + month + (e.target.value && e.target.value !== 'all' ? '&status=' + e.target.value : '&status=all'); };
};

window.decideLeave = async (id, decision) => {
  if (!await appConfirm(decision === 'approve' ? 'الموافقة على الإجازة؟ هتتحسب في الرصيد والحضور.' : 'رفض الطلب؟')) return;
  try { await api('/api/leaves/' + id + '/decision', 'POST', { decision }); toast(decision === 'approve' ? 'تمت الموافقة' : 'تم الرفض'); VIEWS.leaves(); } catch (e) { toast(e.message, true); }
};
// طلب إجازة من الموظف نفسه
VIEWS.leavereq = async () => {
  const list = await api('/api/leaves');
  const ST = { approved: 'موافَق عليها', pending: 'بانتظار الموافقة', rejected: 'مرفوضة' };
  render('leavereq', `<div class="card"><h2>طلب إجازة</h2>
    <form id="lrF"><label class="f">النوع<select name="type">${Object.entries(LEAVE_NAMES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
    <label class="f">من<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="start_date" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label><label class="f">إلى<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="end_date" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
    <label class="f">ملاحظة<input name="note"></label><div class="actions"><button type="submit">إرسال الطلب</button></div></form>
    <p class="muted">الطلب بيروح للمدير. مش هيتحسب إجازة غير بعد موافقته.</p></div>
    <div class="card"><h2>طلباتي</h2><div class="table-wrap"><table class="grid"><thead><tr><th>النوع</th><th>من</th><th>إلى</th><th>الأيام</th><th>الحالة</th><th></th></tr></thead><tbody>${list.map((l) => `<tr class="${l.status === 'rejected' ? 'off' : ''}"><td>${LEAVE_NAMES[l.type] || l.type}</td><td class="num">${l.start_date}</td><td class="num">${l.end_date}</td><td class="num">${l.days}</td><td>${ST[l.status] || l.status}</td><td>${l.status === 'pending' ? `<button class="sm danger" onclick="cancelMyLeave(${l.id})">إلغاء</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">لا توجد طلبات</td></tr>'}</tbody></table></div></div>`);
  document.getElementById('lrF').onsubmit = async (e) => {
    e.preventDefault(); const f = Object.fromEntries(new FormData(e.target));
    try { await api('/api/leaves', 'POST', f); toast('اتبعت الطلب للمدير'); VIEWS.leavereq(); } catch (er) { toast(er.message, true); }
  };
};
window.cancelMyLeave = async (id) => { if (!await appConfirm('إلغاء الطلب؟')) return; try { await api('/api/leaves/' + id, 'DELETE'); toast('اتلغى'); VIEWS.leavereq(); } catch (e) { toast(e.message, true); } };

// ---------- النسخ الاحتياطي ----------
const BK_KB = (n) => (Number(n || 0) / 1024).toFixed(0);
// كلمة التأكيد بلغة الواجهة: عربي «استرجاع» / إنجليزي RESTORE
const BK_WORD = () => (window.I18N && I18N.lang === 'en' ? 'RESTORE' : 'استرجاع');
const BK_DT = (s) => String(s || '').slice(0, 16).replace('T', ' ');
VIEWS.backups = async () => {
  const d = await api('/api/backups');
  const list = d.backups || [];
  const logs = d.logs || [];
  const last = d.last;
  const fails = logs.filter((l) => l.status !== 'ok').length;
  const rows = list.map((b) => `<tr><td class="num">${b.id}</td><td>${BK_DT(b.created_at)}</td><td>${b.kind === 'manual' ? 'يدوية' : 'تلقائية'}</td><td class="num">${BK_KB(b.size_bytes)} كيلو</td><td class="num">${b.tables_count}</td><td class="num">${b.rows_count}</td><td style="white-space:nowrap"><button class="ghost sm" onclick="downloadBackup(${b.id})">نزّل نسخة</button> <button class="ghost sm danger" onclick="restoreBackup(${b.id})">استرجاع</button></td></tr>`).join('');
  const logRows = logs.map((l) => `<tr class="${l.status === 'ok' ? '' : 'neg'}"><td>${BK_DT(l.ts)}</td><td>${l.status === 'ok' ? 'نجحت' : 'فشلت'}</td><td>${l.kind === 'manual' ? 'يدوية' : 'تلقائية'}</td><td class="num">${BK_KB(l.size_bytes)} كيلو</td><td class="muted">${esc(l.message || '')}</td></tr>`).join('');
  render('backups', `<div class="card">
    <h3>النسخ الاحتياطي</h3>
    <p class="muted" style="margin:0 0 12px">النسخة بتتاخد من كل جداول الشركة وبتتخزن جوه القاعدة نفسها، فبتفضل موجودة بعد أي نشر أو إعادة تشغيل. النظام بياخد نسخة تلقائية مرة كل يوم على الأقل، وبيحتفظ بآخر 14 نسخة. زرار «نزّل نسخة» بينزّل الملف على جهازك، ودي النسخة اللي تحفظها برة السيرفر.</p>
    ${fails ? `<p class="neg" style="margin:0 0 10px"><b>تنبيه:</b> فيه ${fails} محاولة نسخ فشلت في السجل الأخير — راجع الجدول تحت.</p>` : ''}
    <div class="row" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:14px">
      <button onclick="runBackupNow()">نسخة الآن</button>
      ${last ? `<span class="muted">آخر نسخة: <b>${BK_DT(last.created_at)}</b> · ${BK_KB(last.size_bytes)} كيلو · ${last.tables_count} جدول · ${last.rows_count} صف</span>` : '<span class="muted">لا توجد نسخ بعد.</span>'}
    </div>
    <h4 style="margin:6px 0">آخر ${d.keep || 14} نسخة</h4>
    <div class="table-wrap"><table class="grid"><thead><tr><th>#</th><th>الوقت</th><th>النوع</th><th>الحجم</th><th>جداول</th><th>صفوف</th><th></th></tr></thead><tbody>${rows || '<tr><td colspan="7" class="muted">لا توجد نسخ محفوظة</td></tr>'}</tbody></table></div>
    <h4 style="margin:16px 0 6px">سجل المحاولات</h4>
    <div class="table-wrap"><table class="grid"><thead><tr><th>الوقت</th><th>النتيجة</th><th>النوع</th><th>الحجم</th><th>التفاصيل</th></tr></thead><tbody>${logRows || '<tr><td colspan="5" class="muted">لا توجد محاولات مسجّلة</td></tr>'}</tbody></table></div>
  </div>`);
};
window.runBackupNow = async () => {
  toast('بنجهّز النسخة…');
  try {
    const r = await api('/api/backups/run', 'POST');
    toast('تمت النسخة: ' + BK_KB(r.size) + ' كيلو · ' + r.tables + ' جدول · ' + r.rows + ' صف');
    router();
  } catch (e) { toast(e.message, true); }
};
window.downloadBackup = (id) => { location.href = '/api/backups/' + id + '/download'; };

// استرجاع نسخة: معاينة الفروق الأول، وبعدين تأكيد بكلمة
window.restoreBackup = async (id) => {
  let d;
  try { d = await api('/api/backups/' + id + '/restore', 'POST', {}); } catch (e) { return toast(e.message, true); }
  const diff = (d.plan || []).filter((p) => p.current !== p.incoming);
  const rows = diff.slice(0, 12).map((p) => `<tr><td>${esc(p.table)}</td><td class="num">${p.current}</td><td class="num">${p.incoming}</td></tr>`).join('');
  modal('استرجاع النسخة #' + id, `
    <p class="neg" style="margin:0 0 8px"><b>تحذير:</b> الاسترجاع بيمسح بيانات الشغل الحالية كلها ويرجّع النسخة دي مكانها. النظام بياخد نسخة أمان قبلها تلقائي.</p>
    <p class="muted">النسخة متاخدة: ${BK_DT(d.taken_at)} · جداول فيها فروق: ${diff.length}</p>
    ${diff.length ? `<div class="table-wrap"><table class="grid"><thead><tr><th>الجدول</th><th>الحالي</th><th>هيرجع</th></tr></thead><tbody>${rows}</tbody></table></div>` : '<p>لا يوجد فروق في عدد الصفوف.</p>'}
    ${(d.missing || []).length ? `<p class="neg">جداول غير موجودة في النسخة وستبقى كما هي: ${esc((d.missing || []).join('، '))}</p>` : ''}
    <label class="f">${BK_WORD() === 'RESTORE' ? 'Type RESTORE to confirm' : 'اكتب كلمة «استرجاع» للتأكيد'}<input id="rsConfirm"></label>
    <div class="actions"><button class="danger" onclick="doRestore(${id})">استرجاع فعلي</button><button class="ghost" onclick="this.closest('.modal-bg').remove()">إلغاء</button></div>`);
};
window.doRestore = async (id) => {
  const v = ((document.getElementById('rsConfirm') || {}).value || '').trim();
  const want = BK_WORD();
  if (want === 'RESTORE' ? v.toUpperCase() !== 'RESTORE' : v !== 'استرجاع') return toast('كلمة التأكيد غلط', true);
  try {
    const r = await api('/api/backups/' + id + '/restore', 'POST', { confirm: BK_WORD() });
    toast(r.ok ? 'تم الاسترجاع · ' + r.restored_tables + ' جدول · ' + r.ms + ' مللي' : 'الاسترجاع خلص بفروق', !r.ok);
    router();
  } catch (e) { toast(e.message, true); }
};

// ---------- مسح الحركة: بيفضي الحركة ويسيب الشجرة والأصناف والعملاء والإعدادات ----------
const CL_WORD = () => (window.I18N && I18N.lang === 'en' ? 'CLEAR' : 'مسح');
const CL_N = (n) => Number(n || 0).toLocaleString('en-US');
let CL_LAST = null;
let CL_SCOPE = 'all';
window.clearTransScope = (v) => { CL_SCOPE = v === 'moves' ? 'moves' : 'all'; VIEWS.clear(); };
VIEWS.clear = async () => {
  let d;
  try { d = await api('/api/clear/preview?scope=' + CL_SCOPE); } catch (e) {
    return render('clear', `<div class="card"><h3>مسح الحركة</h3><p class="neg">${esc(e.message)}</p></div>`);
  }
  CL_LAST = d;
  const gRows = d.groups.map((g) => `<tr style="background:var(--bg2,#f6f7f9)"><td colspan="2"><b>${esc(g.group)}</b></td><td class="num"><b>${CL_N(g.rows_total)}</b></td></tr>` +
    g.rows.map((r) => `<tr><td></td><td>${esc(r.label)}</td><td class="num">${CL_N(r.rows)}</td></tr>`).join('')).join('');
  const kRows = d.keep.map((k) => `<tr><td>${esc(k.label)}</td><td class="num">${CL_N(k.rows)}</td></tr>`).join('');
  const lRows = (d.logs || []).map((k) => `<tr><td>${esc(k.label)}</td><td class="num">${CL_N(k.rows)}</td></tr>`).join('');
  const uRows = (d.unclear || []).map((k) => `<tr><td>${esc(k.label)}</td><td class="num">${CL_N(k.rows)}</td><td class="muted">${esc(k.why)}</td></tr>`).join('');
  const warn = (d.warnings || []).map((w) => `<p class="neg" style="margin:6px 0"><b>خد بالك:</b> ${esc(w)}</p>`).join('');
  const ob = d.opening || { parties: 0, customers: { parties: 0, total: 0 }, suppliers: { parties: 0, total: 0 }, total: 0 };
  const obHtml = ob.parties ? `<h4 style="margin:14px 0 6px">هيتصفّر (مش هيتمسح)</h4>
    <div class="table-wrap"><table class="grid"><thead><tr><th>الحاجة</th><th>عدد الأطراف</th><th>المبلغ</th></tr></thead><tbody>
    <tr><td>أرصدة افتتاحية على العملاء</td><td class="num">${CL_N(ob.customers.parties)}</td><td class="num">${CL_N(ob.customers.total)}</td></tr>
    <tr><td>أرصدة افتتاحية على الموردين</td><td class="num">${CL_N(ob.suppliers.parties)}</td><td class="num">${CL_N(ob.suppliers.total)}</td></tr>
    </tbody></table></div>
    <p class="muted" style="margin:6px 0 0">إجمالي <b>${CL_N(ob.parties)}</b> طرف بمبلغ <b>${CL_N(ob.total)}</b>. الرصيد بيتصفّر لصفر، والعملاء والموردين نفسهم بيفضلوا زي ما هم بأسمائهم وأكوادهم وحساباتهم.</p>` : '';
  render('clear', `<div class="card">
    <h3>مسح الحركة</h3>
    <p class="muted" style="margin:0 0 8px">الصفحة دي بتفضّي <b>الحركة بس</b>: الفواتير، القيود، السندات، الأذون، الأرصدة الافتتاحية، الإهلاك، البصمات، السلف والمرتبات. أما الشجرة والأصناف والعملاء والموردين والمخازن والفروع والعملات والفترات والإعدادات والمستخدمين <b>بتفضل زي ما هي</b>.</p>
    <p class="muted" style="margin:0 0 12px">قبل أي مسح النظام بياخد <b>نسخة أمان</b> لوحده، ولو النسخة فشلت لا يوجد مسح نهائيًا. ولازم تكتب كلمة «${CL_WORD()}» عشان ينفّذ. والمسح بيحصل مرة واحدة: يا يتمسح كله يا لن يتغيّر شيء.</p>
    <h4 style="margin:14px 0 6px">هتمسح إيه بالظبط؟</h4>
    <div class="row no-print" style="display:flex;gap:8px;flex-wrap:wrap;margin:0 0 8px">
      <button class="${CL_SCOPE === 'all' ? '' : 'secondary'}" onclick="clearTransScope('all')">الحركة + الأرصدة الافتتاحية</button>
      <button class="${CL_SCOPE === 'moves' ? '' : 'secondary'}" onclick="clearTransScope('moves')">الحركة بس (الأرصدة الافتتاحية تفضل)</button>
    </div>
    <p class="muted" style="margin:0 0 12px">النطاق المختار: <b>${esc(d.scope_label || '')}</b> — ${CL_SCOPE === 'all'
      ? 'بيمسح الحركة والأرصدة الافتتاحية (القيد الافتتاحي، مسودته، أوراق القبض والدفع الافتتاحية، سطور الأصول الافتتاحية وبطاقاتها)، وبيصفّر أرصدة العملاء والموردين الافتتاحية.'
      : 'يمسح الحركة فقط، ويترك الأرصدة الافتتاحية كما هي (القيد الافتتاحي، مسودته، أوراق القبض والدفع، سطور الأصول وبطاقاتها، وأرصدة العملاء والموردين الافتتاحية).'}</p>
    ${d.company ? `<p class="muted" style="margin:0 0 12px">الشركة التي ستُمسح: <b>${esc(d.company)}</b></p>` : ''}
    <div class="row" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:0 0 14px">
      <button class="danger" ${(d.moves_total || ob.parties) ? '' : 'disabled'} onclick="clearTransConfirm()">مسح الحركة</button>
      <span class="muted">هيتمسح <b>${CL_N(d.moves_total)}</b> صف${ob.parties ? ' · هيتصفّر <b>' + CL_N(ob.parties) + '</b> رصيد افتتاحي' : ''} · آخر نسخة: ${d.last_backup ? BK_DT(d.last_backup.created_at) + ' (نسخة رقم ' + d.last_backup.id + ')' : 'لا توجد'}</span>
    </div>
    ${warn}
    ${obHtml}
    ${(d.opening_kept || []).length ? `<h4 style="margin:14px 0 6px">هيفضل في النطاق ده: الأرصدة الافتتاحية</h4>
      <div class="table-wrap"><table class="grid"><thead><tr><th>المجموعة</th><th>النوع</th><th>الصفوف</th></tr></thead><tbody>
      ${d.opening_kept.map((g) => `<tr style="background:var(--bg2,#f6f7f9)"><td colspan="2"><b>${esc(g.group)}</b></td><td class="num"><b>${CL_N(g.rows.reduce((a, r) => a + r.rows, 0))}</b></td></tr>` + g.rows.map((r) => `<tr><td></td><td>${esc(r.label)}</td><td class="num">${CL_N(r.rows)}</td></tr>`).join('')).join('')}
      </tbody></table></div>` : ''}
    <h4 style="margin:14px 0 6px">هيتمسح (${CL_N(d.moves_total)} صف)</h4>
    <div class="table-wrap"><table class="grid"><thead><tr><th>المجموعة</th><th>النوع</th><th>الصفوف</th></tr></thead><tbody>${gRows || '<tr><td colspan="3" class="muted">لا توجد حركة أصلًا — الشركة فاضية</td></tr>'}</tbody></table></div>
    <h4 style="margin:16px 0 6px">هيفضل زي ما هو</h4>
    <div class="table-wrap"><table class="grid"><thead><tr><th>الحاجة</th><th>الصفوف</th></tr></thead><tbody>${kRows}</tbody></table></div>
    ${lRows ? `<h4 style="margin:16px 0 6px">سجلات تبقى (تاريخ لا حركة)</h4><div class="table-wrap"><table class="grid"><thead><tr><th>السجل</th><th>الصفوف</th></tr></thead><tbody>${lRows}</tbody></table></div>` : ''}
    ${uRows ? `<h4 style="margin:16px 0 6px">لن يُمسح — يحتاج قرارك</h4><div class="table-wrap"><table class="grid"><thead><tr><th>الحاجة</th><th>الصفوف</th><th>ليه</th></tr></thead><tbody>${uRows}</tbody></table></div>` : ''}
  </div>`);
};
window.clearTransConfirm = () => {
  const d = CL_LAST || {};
  const top = (d.groups || []).filter((g) => g.rows_total).map((g) => `<li>${esc(g.group)}: <b>${CL_N(g.rows_total)}</b></li>`).join('');
  modal('مسح الحركة', `
    <p class="neg" style="margin:0 0 8px"><b>تحذير:</b> ده بيمسح حركة الشركة نهائيًا. الشجرة والأصناف والعملاء والإعدادات بتفضل زي ما هي. النظام بياخد نسخة أمان لوحده قبلها، ولو النسخة فشلت لا يوجد مسح.</p>
    <p class="muted" style="margin:0 0 6px">هيتمسح <b>${CL_N(d.moves_total)}</b> صف من ${esc(d.company || 'الشركة الحالية')}:</p>
    <ul class="muted" style="margin:0 0 10px;padding-inline-start:20px">${top}</ul>
    ${(d.opening && d.opening.parties) ? `<p class="muted" style="margin:0 0 10px">وهيتصفّر <b>${CL_N(d.opening.parties)}</b> رصيد افتتاحي على العملاء والموردين بإجمالي <b>${CL_N(d.opening.total)}</b>. الأطراف نفسهم بيفضلوا.</p>` : ''}
    <label class="f">اكتب كلمة «${CL_WORD()}» للتأكيد<input id="clConfirm" autocomplete="off"></label>
    <div class="actions"><button class="danger" onclick="doClearTrans()">مسح فعلي</button><button class="ghost" onclick="this.closest('.modal-bg').remove()">إلغاء</button></div>`);
};
window.doClearTrans = async () => {
  const v = ((document.getElementById('clConfirm') || {}).value || '').trim();
  const want = CL_WORD();
  if (want === 'CLEAR' ? v.toUpperCase() !== 'CLEAR' : v !== 'مسح') return toast('كلمة التأكيد غلط', true);
  document.querySelectorAll('.modal-bg').forEach((m) => m.remove());
  toast('باخد نسخة أمان وبمسح…');
  try {
    const r = await api('/api/clear/run', 'POST', { confirm: want, scope: CL_SCOPE });
    const rows = (r.before || []).map((g) => {
      const a = (r.after || []).find((x) => x.group === g.group) || { rows_total: 0 };
      return `<tr><td>${esc(g.group)}</td><td class="num">${CL_N(g.rows_total)}</td><td class="num">${CL_N(a.rows_total)}</td></tr>`;
    }).join('');
    modal('نتيجة المسح', `
      <p class="${r.ok ? '' : 'neg'}" style="margin:0 0 10px"><b>${r.ok ? 'تم المسح' : 'المسح خلص وفي فروق'}</b> · ${CL_N(r.cleared)} صف في ${r.ms} مللي${r.backup && r.backup.id ? ' · نسخة الأمان رقم ' + r.backup.id : ''}${r.scope_label ? ' · النطاق: ' + esc(r.scope_label) : ''}</p>
      ${r.cards_removed ? `<p class="muted" style="margin:0 0 8px">اتمسح كمان <b>${CL_N(r.cards_removed)}</b> بطاقة أصل كان مصدرها سطر رصيد افتتاحي.</p>` : ''}
      <div class="table-wrap"><table class="grid"><thead><tr><th>المجموعة</th><th>قبل</th><th>بعد</th></tr></thead><tbody>${rows}</tbody></table></div>
      ${(r.opening && r.opening.before.parties) ? `<p class="muted" style="margin:10px 0 0">أرصدة العملاء والموردين الافتتاحية: قبل <b>${CL_N(r.opening.before.total)}</b> على ${CL_N(r.opening.before.parties)} طرف · بعد <b>${CL_N(r.opening.after.total)}</b></p>` : ''}
      <p class="muted" style="margin:10px 0 0">اللي فضل زي ما هو: ${(r.keep || []).filter((k) => k.rows).slice(0, 8).map((k) => esc(k.label) + ' (' + CL_N(k.rows) + ')').join(' · ')}</p>
      <div class="actions"><button onclick="this.closest('.modal-bg').remove(); router();">تمام</button></div>`);
  } catch (e) { toast(e.message, true); }
};

// ---------- تصدير بياناتي: ملفات Excel يفتحها أي محاسب ----------
VIEWS.export = async () => {
  let d = null, err = '';
  try { d = await api('/api/export/summary'); } catch (e) { err = e.message; }
  const rows = ((d && d.files) || []).map((f) => `<tr><td>${esc(f.name)}</td><td class="num">${Number(f.rows || 0).toLocaleString('en-US')}</td></tr>`).join('');
  render('export', `<div class="card">
    <h3>تصدير بياناتي</h3>
    <p class="muted" style="margin:0 0 8px">زرار واحد بينزّل ملف مضغوط فيه ملف Excel لكل نوع: العملاء، الموردون، الأصناف، الفواتير، بنود الفواتير، قيود اليومية، أطراف القيود، وكشف حساب للعملاء والموردين. العناوين عربية والأرقام أرقام تقدر تجمعها في Excel.</p>
    <p class="muted" style="margin:0 0 12px">التصدير بيقرا بيانات الشركة اللي انت داخل بيها بس، وكل عملية تصدير بتتسجل في السجل: مين صدّر وامتى وايه اللي طلع.</p>
    ${err ? `<p class="neg">${esc(err)}</p>` : ''}
    <div class="row" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:0 0 14px">
      <button ${err ? 'disabled' : ''} onclick="location.href='/api/export/my-data.zip'">نزّل ملف Excel المضغوط</button>
      <span class="muted">الملفات: ${(d && d.files ? d.files.length : 0)}</span>
    </div>
    ${rows ? `<h4 style="margin:14px 0 6px">ما سيُصدَّر</h4><div class="table-wrap"><table class="grid"><thead><tr><th>الملف</th><th>عدد الصفوف</th></tr></thead><tbody>${rows}</tbody></table></div>` : ''}
  </div>`);
};

// ---------- تقييم العملات آخر الفترة (غير محقق) ----------
const FXR_TODAY = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const FXR_N = (v) => Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
VIEWS.acc_fxreval = async () => {
  const hist = await api('/api/acc/fx/revalue/history').catch(() => []);
  const hRows = (hist || []).map((h) => `<tr><td>${esc(h.date)}</td><td class="num">${FXR_N(h.total_diff)}</td><td>${esc(h.journal_no || '')}</td><td>${esc(h.reversal_date || '')}</td><td>${esc(h.reversal_no || '')}</td><td>${esc(h.created_by || '')}</td></tr>`).join('');
  render('acc_fxreval', `<div class="card">
    <h3>تقييم العملات آخر الفترة</h3>
    <p class="muted" style="margin:0 0 10px">بيقيس أرصدة العملات الأجنبية — فواتير العملاء والموردين اللي لسه مفتوحة، والخزائن والبنوك اللي بعملة — بسعر البنك المركزي في التاريخ اللي تختاره. الفرق بيتحط على «أرباح فروق عملة» أو «خسائر فروق عملة»، والنظام بيعمل قيد عكسي أول يوم في الشهر اللي بعد التاريخ ده تلقائي.</p>
    <div class="row" style="display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap;margin:0 0 12px">
      <label class="f">تاريخ التقييم<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(FXR_TODAY())}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" id="fxrDate" value="${FXR_TODAY()}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
      <button class="ghost" onclick="fxrPreview()">معاينة</button>
    </div>
    <div id="fxrOut"></div>
    ${hRows ? `<h4 style="margin:16px 0 6px">التقييمات التي أُجريت</h4><div class="table-wrap"><table class="grid"><thead><tr><th>تاريخ التقييم</th><th>إجمالي الفرق</th><th>القيد</th><th>تاريخ العكس</th><th>قيد العكس</th><th>بواسطة</th></tr></thead><tbody>${hRows}</tbody></table></div>` : ''}
  </div>`);
};
window.fxrPreview = async () => {
  const date = (document.getElementById('fxrDate') || {}).value || FXR_TODAY();
  const box = document.getElementById('fxrOut');
  box.innerHTML = '<p class="muted">بحسب…</p>';
  let d;
  try { d = await api('/api/acc/fx/revalue/preview?date=' + encodeURIComponent(date)); } catch (e) { box.innerHTML = `<p class="neg">${esc(e.message)}</p>`; return; }
  const invRows = (d.rows || []).map((r) => `<tr><td>${esc(r.number)}</td><td>${esc(r.party_name)}</td><td>${r.kind === 'sale' ? 'عميل' : 'مورد'}</td><td>${esc(r.currency)}</td><td class="num">${FXR_N(r.fx_open)}</td><td class="num">${FXR_N(r.egp_open)}</td><td class="num">${r.error ? '—' : FXR_N(r.rate)}</td><td class="num">${r.error ? '—' : FXR_N(r.revalued)}</td><td class="num ${(r.diff || 0) < 0 ? 'neg' : ''}">${r.error ? esc(r.error) : FXR_N(r.diff)}</td></tr>`).join('');
  const boxRows = (d.boxes || []).map((b) => `<tr><td>${esc(b.name)}</td><td>خزنة/بنك</td><td>${esc(b.currency)}</td><td class="num">${FXR_N(b.fx_bal)}</td><td class="num">${FXR_N(b.egp_bal)}</td><td class="num">${b.error ? '—' : FXR_N(b.rate)}</td><td class="num">${b.error ? '—' : FXR_N(b.revalued)}</td><td class="num ${(b.diff || 0) < 0 ? 'neg' : ''}">${b.error ? esc(b.error) : FXR_N(b.diff)}</td></tr>`).join('');
  const none = !invRows && !boxRows;
  box.innerHTML = `
    <h4 style="margin:6px 0">أرصدة العملاء والموردين المفتوحة</h4>
    <div class="table-wrap"><table class="grid"><thead><tr><th>المستند</th><th>الطرف</th><th>النوع</th><th>العملة</th><th>المتبقي بالعملة</th><th>القيمة في الدفاتر</th><th>سعر التقييم</th><th>بعد التقييم</th><th>الفرق</th></tr></thead><tbody>${invRows || '<tr><td colspan="9" class="muted">لا توجد فواتير بعملة أجنبية مفتوحة</td></tr>'}</tbody></table></div>
    <h4 style="margin:16px 0 6px">الخزائن والبنوك بالعملة</h4>
    <div class="table-wrap"><table class="grid"><thead><tr><th>الحساب</th><th>النوع</th><th>العملة</th><th>الرصيد بالعملة</th><th>القيمة في الدفاتر</th><th>سعر التقييم</th><th>بعد التقييم</th><th>الفرق</th></tr></thead><tbody>${boxRows || '<tr><td colspan="8" class="muted">لا توجد خزائن أو بنوك بعملة أجنبية</td></tr>'}</tbody></table></div>
    ${d.warn ? '<p class="neg" style="margin:8px 0">' + esc(d.warn) + '</p>' : ''}
    <p style="margin:10px 0"><b>إجمالي الفرق: ${FXR_N(d.total)}</b> · قيد العكس هيتسجل في ${esc(d.reversal_date)}</p>
    ${none ? '' : `<div class="actions"><button onclick="fxrPost()">ترحيل التقييم</button></div>`}`;
  window.FXR_PLAN = d;
};
window.fxrPost = async () => {
  const d = window.FXR_PLAN || {};
  const date = (document.getElementById('fxrDate') || {}).value || FXR_TODAY();
  modal('ترحيل تقييم العملات', `
    <p class="muted">هيترحّل قيد تقييم بتاريخ <b>${esc(date)}</b> بإجمالي فرق <b>${FXR_N(d.total)}</b>، وقيد عكسي أول يوم في الشهر اللي بعده (<b>${esc(d.reversal_date || '')}</b>) عشان الأثر ميفضلش في الدفاتر.</p>
    <div class="actions"><button onclick="fxrDo('${esc(date)}')">ترحيل فعلي</button><button class="ghost" onclick="this.closest('.modal-bg').remove()">إلغاء</button></div>`);
};
window.fxrDo = async (date) => {
  try {
    const r = await api('/api/acc/fx/revalue', 'POST', { date });
    document.querySelectorAll('.modal-bg').forEach((m) => m.remove());
    toast(r.nothing ? 'لا يوجد فروق تستاهل الترحيل' : 'اترحّل التقييم ' + (r.journal_no || '') + ' والعكس ' + (r.reversal_no || ''));
    VIEWS.acc_fxreval();
  } catch (e) { toast(e.message, true); }
};
