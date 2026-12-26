// views2.js - الحضور والانصراف، السلف، المستحقات والمستقطعات
'use strict';

// ---------- الحضور والانصراف ----------
function geoBadge(a) {
  if (a.source !== 'gps') return '';
  const f = [a.in_flag, a.out_flag].filter(Boolean).join(' | ');
  const d = (x) => (x ? `${esc(x.branch)} (${x.dist} م)` : '');
  const parts = [d(a.in_branch ? { branch: a.in_branch, dist: a.in_dist } : null)].filter(Boolean);
  return `<div class="muted" style="font-size:12px">📍 ${parts.join(' / ') || 'GPS'} ${a.in_bio === 'ok' ? '<span class="pos">🔒 بصمة جهاز ✓</span> ' : ''}${f ? `<span class="neg">⚠ ${esc(f)}</span>` : '<span class="pos">✓ موقع سليم</span>'}</div>`;
}
// v595: آخر يوم في الشهر (مش -31 ثابت، لأن نوفمبر مثلاً 30 يوم)
const monthEndOf = (mm) => { const p2 = String(mm || '').split('-').map(Number); if (!p2[0] || !p2[1]) return mm; return mm + '-' + String(new Date(p2[0], p2[1], 0).getDate()).padStart(2, '0'); };
VIEWS.attendance = async () => {
  await loadBasics();
  // الحذف مش من صلاحية المحاسب — الزرار مش بيظهر له والسيرفر بيرفض كمان
  const CAN_DEL = ['admin', 'hr'].includes(state.me && state.me.role);
  const month = new URLSearchParams(location.hash.split('?')[1] || '').get('month') || thisMonth();
  const list = await api('/api/attendance?month=' + month);
  ATT_BY_ID = {};
  for (const a of list) ATT_BY_ID[a.id] = a;
  const extra = await leaveRowsFor(month);
  const attRow = (a) => `
    <tr>
      <td class="num">${a.date}</td>
      <td>${esc(a.employee_name)}</td>
      <td class="num">${a.check_in || '—'}</td>
      <td class="num">${a.check_out || '—'}</td>
      <td class="num">${fmtMin(a.worked_minutes)}</td>
      <td class="num">${a.late_minutes ? `<span class="neg">${fmtMin(a.late_minutes)}</span>` : '—'}</td>
      <td class="num">${a.overtime_minutes ? `<span class="pos">${fmtMin(a.overtime_minutes)}</span>` : '—'}</td>
      <td>${esc(a.note || '')}${geoBadge(a)}</td>
      <td class="num"><button class="sm ghost" onclick="editAtt(${a.id})">تعديل</button>${CAN_DEL ? ` <button class="sm danger" onclick="delAtt(${a.id})">حذف</button>` : ''}</td>
    </tr>`;
  const exRow = (x) => `
    <tr class="leave-row">
      <td class="num">${x.date}</td>
      <td>${esc(x.employee_name)}</td>
      <td colspan="2"><b>${x.kind === 'holiday' ? 'عطلة رسمية' : 'إجازة'}: ${esc(x.label)}</b></td>
      <td class="num">${x.paid ? fmtMin(x.paidMin) + ' <small>(مدفوعة)</small>' : '—'}</td>
      <td class="num">—</td><td class="num">—</td>
      <td>${esc(x.note || '')}</td>
      <td class="num">${(x.kind === 'leave' && CAN_DEL) ? `<button class="sm danger" onclick="delLeave(${x.id})">حذف</button>` : ''}</td>
    </tr>`;
  const merged = [...list.map((a) => ({ d: a.date, c: a.employee_code || '', h: attRow(a) })), ...extra.map((x) => ({ d: x.date, c: x.employee_code || '', h: exRow(x) }))]
    .sort((a, b) => b.d.localeCompare(a.d) || String(a.c).localeCompare(String(b.c)));
  const rows = merged.map((m) => m.h).join('');
  const totalMin = list.reduce((t, x) => t + (x.worked_minutes || 0), 0);
  const pl = paidLeaveInfo(month, list);
  const names = [...new Set(list.map((x) => x.employee_name))].join('، ');
  const banner = await complianceBanner(month);
  render('attendance', `
    ${banner}<div class="card">
      <h2>تسجيل حضور</h2>
      <form class="row" id="attForm">
        <label class="f">الموظف<select name="employee_id" required>${empOpts()}</select></label>
        <label class="f">التاريخ<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(cairoDate())}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="date" value="${cairoDate()}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
        <label class="f">حضور<input name="check_in" type="time"></label>
        <label class="f">انصراف<input name="check_out" type="time"></label>
        <label class="f">ملاحظة<input name="note"></label>
        <button type="submit">حفظ</button>
      </form>
      <p class="muted">تسجيل نفس اليوم مرة تانية يعدّل السجل. </p>
    </div>
    <div class="card">
      <h2>إدخال سريع للفترة</h2>
      <form class="row" id="fillForm">
        <label class="f">الموظف<select name="employee_id" required onchange="fillRestFromShift(this.value)">${empOpts()}</select></label>
        <label class="f">الشهر<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="شهر/سنة" value="${moyOf(month)}" onchange="dtmSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="month" name="month" value="${month}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtmOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
        <label class="f">من تاريخ<input type="date" name="from" value="${month}-01"></label>
        <label class="f">إلى تاريخ<input type="date" name="to" value="${monthEndOf(month)}"></label>
        <label class="f">حضور<input name="check_in" type="time" required></label>
        <label class="f">انصراف<input name="check_out" type="time" required></label>
        <div style="flex:1 0 100%;margin-top:2px">
          <div class="row" style="gap:12px;flex-wrap:wrap;align-items:center">
            <span class="muted">أيام الراحة الأسبوعية:</span>
            ${[['6', 'السبت'], ['0', 'الأحد'], ['1', 'الاثنين'], ['2', 'الثلاثاء'], ['3', 'الأربعاء'], ['4', 'الخميس'], ['5', 'الجمعة']].map(([v2, l]) => `<label style="display:inline-flex;gap:4px;align-items:center"><input type="checkbox" name="rest" value="${v2}" onchange="fillWdHint()">${l}</label>`).join('')}
          </div>
          <div class="muted" id="fillWdHint" style="margin-top:4px"></div>
        </div>
        <div style="flex:1 0 100%;margin-top:10px">
          <b style="font-size:13px">أيام مخصوصة قبل الحساب</b>
          <table class="grid" id="fillOvrT" style="margin-top:6px"><thead><tr><th>التاريخ</th><th>النوع</th><th>ساعات الإضافي</th><th></th></tr></thead><tbody></tbody></table>
          <button type="button" class="sm ghost" style="margin-top:6px" onclick="fillAddOvr()">+ ضيف يوم</button>
        </div>
        <div style="flex:1 0 100%;margin-top:10px;display:flex;gap:14px;align-items:center;flex-wrap:wrap">
          <label style="display:inline-flex;gap:6px;align-items:center"><input type="checkbox" name="approve"> اعتمد دفتر الشهر بعد الملء</label>
          <button type="submit">املأ الفترة</button>
        </div>
      </form>
      <p class="muted">بيملأ أيام العمل في الفترة اللي تحددها (أو الشهر كله) بوقت الحضور والانصراف اللي تكتبهم، ويستثني أيام الراحة والعطلات الرسمية والإجازات والأيام المسجلة قبل كده. الأيام اللي تحددها فوق (غياب / إضافي / نصف يوم) بتتنفذ قبل الحساب، والباقي بيتحسب لوحده.</p>
      <p class="muted" style="color:#b45309">أيام الراحة دي بتتحفظ في <b>وردية الموظف</b> (أيام العمل = باقي الأسبوع)، والدفتر والغياب بيحسبوا عليها بعد «احسب / حدّث» في دفتر الحضور. لو أكتر من موظف على نفس الوردية، الأيام بتتغير لهم كلهم.</p>
    </div>
    <div class="card">
      <h2>ملء شهر من وردية الموظف</h2>
      <form class="row" id="fillShiftForm">
        <label class="f">الموظف<select name="employee_id" required>${empOpts()}</select></label>
        <label class="f">الشهر<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="شهر/سنة" value="${moyOf(month)}" onchange="dtmSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="month" name="month" value="${month}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtmOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
        <button type="submit">املأ الشهر من الوردية</button>
      </form>
      <p class="muted">بيملأ كل أيام عمل الموظف في الشهر بوقت الحضور والانصراف بتاع ورديته بالظبط — مش بتكتب أي وقت. بيستثني يوم الراحة الأسبوعي والعطلات الرسمية والإجازات المعتمدة، ومش بيلمس أي يوم متسجل قبل كده.</p>
    </div>
    <div class="card report">
      <div class="report-head">
        <div><h2 class="page-title">سجل الحضور والانصراف</h2><p class="muted">${esc(names || '')}</p></div>
        <div class="report-tools">
          <span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="شهر/سنة" value="${moyOf(month)}" onchange="dtmSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="month" id="attMonth" value="${month}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtmOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span>
          <button type="button" id="attPrint">⬇ طباعة / PDF</button>
        </div>
      </div>
      <div class="kpis small">
        <div class="kpi"><div class="kn">${list.length}<small> يوم</small></div><div class="kl">إجمالي أيام الحضور<div class="muted" style="font-size:.72em;font-weight:400">مجموع أيام كل الموظفين</div></div></div>
        <div class="kpi"><div class="kn">${fmtMin(totalMin + pl.min)}<small> س</small></div><div class="kl">إجمالي الساعات (مع الإجازة)</div></div>
        <div class="kpi"><div class="kn">${list.length ? fmtMin(totalMin / list.length) : '—'}<small> س</small></div><div class="kl">متوسط اليوم</div></div>
        <div class="kpi"><div class="kn">${pl.days}<small> يوم</small></div><div class="kl">إجازة أسبوعية مدفوعة (${fmtMin(pl.min)} س)</div></div>
      </div>
      <div class="table-wrap"><table class="grid"><thead><tr>
        <th>التاريخ</th><th>الموظف</th><th>حضور</th><th>انصراف</th><th>العمل</th><th>تأخير</th><th>إضافي</th><th>ملاحظة</th><th></th>
      </tr></thead><tbody>${rows || '<tr><td colspan="9" class="muted">لا يوجد سجل لهذا الشهر</td></tr>'}</tbody>
      <tfoot><tr><td colspan="4">الإجمالي</td><td class="num">${fmtMin(totalMin)}</td><td colspan="4"></td></tr></tfoot></table></div>
    </div>`);
  state.attExtra = extra;
  document.getElementById('attPrint').onclick = () => printAttendance(month, list);
  document.getElementById('attMonth').onchange = (e) => { location.hash = '#/attendance?month=' + e.target.value; };
  document.getElementById('attForm').onsubmit = async (ev) => {
    ev.preventDefault();
    const f = Object.fromEntries(new FormData(ev.target));
    f.employee_id = Number(f.employee_id);
    try {
      if (state.attEdit) {
        const id = state.attEdit;
        state.attEdit = null;
        await api('/api/attendance/' + id, 'PUT', f);
        toast('اتعدّل السجل'); VIEWS.attendance();
      } else {
        await api('/api/attendance', 'POST', f);
        toast('تم تسجيل الحضور'); VIEWS.attendance();
      }
    } catch (err) { toast(err.message, true); }
  };
  const fillForm = document.getElementById('fillForm');
  if (fillForm) { const se = fillForm.querySelector('[name=employee_id]'); if (se && se.value) fillRestFromShift(se.value); fillWdHint(); }
  if (fillForm) fillForm.onsubmit = async (ev) => {
    ev.preventDefault();
    const fd = new FormData(ev.target);
    const overrides = [...document.querySelectorAll('#fillOvrT tbody tr')].map((tr) => ({
      date: tr.querySelector('[name=ovDate]').value,
      kind: tr.querySelector('[name=ovKind]').value,
      hours: Number(tr.querySelector('[name=ovHours]').value) || 0
    })).filter((o) => /^\d{4}-\d{2}-\d{2}$/.test(o.date));
    const b = {
      employee_id: Number(fd.get('employee_id')), month: String(fd.get('month') || ''),
      from: String(fd.get('from') || ''), to: String(fd.get('to') || ''),
      check_in: fd.get('check_in'), check_out: fd.get('check_out'),
      rest_days: fd.getAll('rest').map(Number),
      exclude: [],
      overrides,
      note: 'إدخال سريع للفترة'
    };
    if (!b.check_in || !b.check_out) return toast('اكتب وقت الحضور والانصراف الأول', true);
    if (b.from && b.to && b.from > b.to) return toast('«من تاريخ» بعد «إلى تاريخ»', true);
    if (!await appConfirm('ملء الفترة ' + (b.from || b.month) + ' → ' + (b.to || b.month) + ' لهذا الموظف بوقت ' + b.check_in + ' - ' + b.check_out + '؟')) return;
    try {
      const r = await api('/api/attendance/fill-month', 'POST', b);
      let msg = 'اتضاف ' + r.created + ' يوم · اتخطى ' + (r.existing + r.rest + r.excluded + r.leave + r.holiday + (r.absent || 0)) + ' (مسجل ' + r.existing + '، راحة ' + r.rest + '، مستثنى ' + r.excluded + '، إجازة ' + r.leave + '، عطلة ' + r.holiday + '، غياب ' + (r.absent || 0) + ')';
      if (r.half) msg += ' · نصف يوم ' + r.half;
      if (r.ot) msg += ' · إضافي ' + r.ot;
      if (r.shift_updated) msg += ' · أيام الراحة اتحفظت في وردية ' + r.shift_updated + ' (' + r.workdays + ')';
      if (r.no_schedule) msg += ' · الموظف غير مربوط بوردية، فهذه الأيام لن تُحتسب في الدفتر — اربطه من «المواعيد»';
      if (fd.get('approve')) {
        await api('/api/att/books/build', 'POST', { month: b.month });
        const bk = await api('/api/att/books?month=' + b.month);
        const rowsB = (bk && bk.rows) || [];
        let ok = 0;
        for (const row of rowsB) {
          if (Number(row.employee_id) !== Number(b.employee_id)) continue;
          if (row.status === 'approved' || !row.book_id) continue;
          await api('/api/att/books/' + row.book_id + '/approve', 'POST', {});
          ok++;
        }
        msg += ok ? ' · ودفتر الشهر اتعتمد' : ' · الدفتر ما اتعتمدش (شوف دفتر الحضور)';
      }
      toast(msg);
      VIEWS.attendance();
    } catch (e) { toast(e.message, true); }
  };
  const fillShiftForm = document.getElementById('fillShiftForm');
  if (fillShiftForm) fillShiftForm.onsubmit = async (ev) => {
    ev.preventDefault();
    const fd = new FormData(ev.target);
    const b = { employee_id: Number(fd.get('employee_id')), month: String(fd.get('month') || '') };
    const sel = fillShiftForm.querySelector('[name=employee_id]');
    const nm = sel && sel.selectedIndex >= 0 ? sel.options[sel.selectedIndex].text : '';
    if (!await appConfirm('ملء شهر ' + b.month + ' لـ ' + nm + ' بأوقات ورديته؟')) return;
    try {
      const r = await api('/api/attendance/fill-month-shift', 'POST', b);
      toast('اتضاف ' + r.created + ' يوم لـ ' + r.employee + ' من ' + r.check_in + ' لـ ' + r.check_out + ' (وردية ' + r.shift + ') · اتخطى ' + (r.existing + r.rest + r.holiday + r.leave) + ' (مسجل ' + r.existing + '، راحة ' + r.rest + '، عطلة ' + r.holiday + '، إجازة ' + r.leave + ')');
      VIEWS.attendance();
    } catch (e) { toast(e.message, true); }
  };
};

// طباعة سجل الحضور الشهري / حفظه PDF (المتصفح هو اللي بيرسم العربي)
// بنبني صفحة طباعة مؤقتة، نطبعها، وبعدين نشيلها.

// أيام الإجازة الأسبوعية المدفوعة (الأحد بدون سجل) للموظفين بنظام الساعة - نفس قاعدة الرواتب
function paidLeaveInfo(month, list) {
  const hourly = state.employees.some((e) => e.active && e.pay_model === 'hourly');
  if (!hourly) return { days: 0, min: 0 };
  const [y, mo] = month.split('-').map(Number);
  const have = new Set(list.map((a) => a.date));
  let days = 0;
  for (let d = 1; d <= new Date(y, mo, 0).getDate(); d++) {
    if (new Date(y, mo - 1, d).getDay() === 0 && !have.has(`${month}-${String(d).padStart(2, '0')}`)) days++;
  }
  const hrs = Number(state.settings.weekly_leave_hours) || 6;
  return { days, min: Math.round(days * hrs * 60) };
}

function printAttendance(month, list) {
  if (!list.length) return toast('لا يوجد سجل لهذا الشهر', true);
  const attH = (a) => `
    <tr>
      <td class="num">${a.date}</td><td>${esc(a.employee_name)}</td>
      <td class="num">${a.check_in || '—'}</td><td class="num">${a.check_out || '—'}</td>
      <td class="num">${fmtMin(a.worked_minutes)}</td><td>${esc(a.note || '')}</td>
    </tr>`;
  const exH = (x) => `<tr><td class="num">${x.date}</td><td>${esc(x.employee_name)}</td><td colspan="2">${x.kind === 'holiday' ? 'عطلة رسمية' : 'إجازة'}: ${esc(x.label)}</td><td class="num">${x.paid ? fmtMin(x.paidMin) : '—'}</td><td>${esc(x.note || '')}</td></tr>`;
  const rows = [...list.map((a) => ({ d: a.date, h: attH(a) })), ...(state.attExtra || []).map((x) => ({ d: x.date, h: exH(x) }))]
    .sort((p, q) => p.d.localeCompare(q.d)).map((m) => m.h).join('');
  const total = list.reduce((t, a) => t + (a.worked_minutes || 0), 0);
  const pl = paidLeaveInfo(month, list);
  const names = [...new Set(list.map((a) => a.employee_name))].join('، ');
  const box = document.createElement('div');
  box.id = 'attPrintView';
  box.innerHTML = `
    <h2>${esc(state.settings.company_name || PRODUCT_NAME)}</h2>
    <p class="sub">سجل الحضور والانصراف - شهر ${month}${names ? ' - ' + esc(names) : ''}</p>
    <table><thead><tr><th>التاريخ</th><th>الموظف</th><th>حضور</th><th>انصراف</th><th>ساعات العمل</th><th>ملاحظة</th></tr></thead>
    <tbody>${rows}</tbody>
    <tfoot><tr><td colspan="4">ساعات الحضور (${list.length} يوم)</td><td class="num">${fmtMin(total)}</td><td></td></tr>
    ${pl.days ? `<tr><td colspan="4">إجازة أسبوعية مدفوعة - أيام الأحد (${pl.days} يوم)</td><td class="num">${fmtMin(pl.min)}</td><td></td></tr>
    <tr><td colspan="4">إجمالي ساعات الشهر</td><td class="num">${fmtMin(total + pl.min)}</td><td></td></tr>` : ''}</tfoot></table>
    <p class="print-credit">${PRODUCT_NAME} · Sanad Finance</p>`;
  document.body.appendChild(box);
  document.body.classList.add('printing-att');
  const done = () => { document.body.classList.remove('printing-att'); box.remove(); window.removeEventListener('afterprint', done); };
  window.addEventListener('afterprint', done);
  window.print();
}

let ATT_BY_ID = {};
// v594: صف استثناء يوم (غياب / إضافي / نصف يوم) في الإدخال السريع
window.fillAddOvr = () => {
  const tb = document.querySelector('#fillOvrT tbody');
  if (!tb) return;
  const tr = document.createElement('tr');
  tr.innerHTML = '<td><input type="date" name="ovDate" style="padding:4px 5px"></td>' +
    '<td><select name="ovKind"><option value="absent">غياب</option><option value="ot">إضافي</option><option value="half">نصف يوم</option></select></td>' +
    '<td><input type="number" name="ovHours" min="0" step="0.5" value="2" style="width:90px;padding:4px 5px"></td>' +
    '<td><button type="button" class="sm danger" onclick="this.closest(\'tr\').remove()">حذف</button></td>';
  tb.appendChild(tr);
};
// v594: أيام العمل = باقي الأسبوع، بتتعرض جنب أيام الراحة
window.fillWdHint = () => {
  const f = document.getElementById('fillForm');
  const h = document.getElementById('fillWdHint');
  if (!f || !h) return;
  const names = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  const rest = [...f.querySelectorAll('input[name=rest]')].filter((c) => c.checked).map((c) => Number(c.value));
  const work = [0, 1, 2, 3, 4, 5, 6].filter((d) => !rest.includes(d)).map((d) => names[d]);
  h.textContent = work.length ? '· أيام العمل: ' + work.join('، ') : '· لا يوجد أيام عمل — لازم يوم على الأقل';
};
// أيام الراحة من وردية الموظف (مصدر واحد للحقيقة)
function fillRestFromShift(empId) {
  const f = document.getElementById('fillForm');
  if (!f) return;
  const id = Number(empId);
  const emp = (state.employees || []).find((e) => e.id === id);
  const sch = emp && emp.schedule_id ? (state.schedules || []).find((x) => x.id === emp.schedule_id) : null;
  const wd = sch && sch.workdays ? String(sch.workdays).split(',').map(Number) : null;
  f.querySelectorAll('input[name=rest]').forEach((c) => {
    // v594: الافتراضي عند أيمن — الأحد عطلة، وأيام العمل من الاثنين للسبت
    if (!wd) { c.checked = Number(c.value) === 0; return; }
    c.checked = !wd.includes(Number(c.value));
  });
  if (typeof fillWdHint === 'function') fillWdHint();
}
function editAtt(id) {
  const a = ATT_BY_ID[id];
  if (!a) return toast('السجل غير موجود — حدّث الصفحة', true);
  state.attEdit = id;
  const f = document.getElementById('attForm');
  if (!f) return;
  f.querySelector('[name=employee_id]').value = a.employee_id;
  f.querySelector('[name=date]').value = a.date;
  f.querySelector('[name=check_in]').value = a.check_in || '';
  f.querySelector('[name=check_out]').value = a.check_out || '';
  f.querySelector('[name=note]').value = a.note || '';
  const b = f.querySelector('button[type=submit]');
  b.textContent = 'حفظ التعديل';
  if (!document.getElementById('attCancel')) {
    const c = document.createElement('button');
    c.type = 'button'; c.id = 'attCancel'; c.className = 'ghost'; c.textContent = 'إلغاء التعديل';
    c.onclick = () => { state.attEdit = null; VIEWS.attendance(); };
    b.parentNode.appendChild(c);
  }
  const card = f.closest('.card');
  if (card) card.scrollIntoView({ block: 'start' });
  f.querySelector('[name=check_in]').focus();
}

async function delAtt(id) {
  if (!await appConfirm('حذف هذا السجل؟')) return;
  await api('/api/attendance/' + id, 'DELETE');
  toast('تم الحذف'); VIEWS.attendance();
}

// ---------- السلف ----------
VIEWS.advances = async () => {
  await loadBasics();
  const list = await api('/api/advances');
  state.advList = list;
  const rows = list.map((a) => `
    <tr>
      <td class="num">${a.date}</td><td>${esc(a.employee_name)}</td>
      <td class="num">${fmt(a.amount)}</td>
      <td class="num">${a.remaining > 0 ? `<span class="neg">${fmt(a.remaining)}</span>` : '<span class="pos">سُددت</span>'}</td>
      <td class="num">${a.deduct_month}</td><td>${a.req_voucher_no ? 'سند ' + esc(a.req_voucher_no) : (a.req_status === 'pending' ? '<span class="tag">بانتظار الخزينة</span>' : '—')}</td><td>${esc(a.note || '')}</td>
      <td class="num"><button class="sm" onclick="editAdv(${a.id})">تعديل</button> <button class="sm danger" onclick="delAdv(${a.id})">حذف</button></td>
    </tr>`).join('');
  render('advances', `
    <div class="card">
      <h2>سلفة جديدة</h2>
      <form class="row" id="advForm">
        <label class="f">الموظف<select name="employee_id" required>${empOpts()}</select></label>
        <label class="f">التاريخ<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(cairoDate())}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="date" value="${cairoDate()}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
        <label class="f">المبلغ<input name="amount" type="number" step="0.01" required></label>
        <label class="f">تُخصم من شهر<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="شهر/سنة" value="${moyOf(thisMonth())}" onchange="dtmSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="month" name="deduct_month" value="${thisMonth()}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtmOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
        <label class="f">ملاحظة<input name="note"></label>
        <button type="submit">حفظ</button>
      </form>
      <p class="muted">السلفة بتتعمل طلب صرف، والخزينة بتنفذه من «سندات القبض والصرف» فيطلع سند الصرف والقيد. وتُخصم تلقائيًا من راتب الشهر المحدد عند حساب الرواتب.</p>
    </div>
    <div class="card">
      <h2>السلف</h2>
      <table class="grid"><thead><tr>
        <th>التاريخ</th><th>الموظف</th><th>المبلغ</th><th>المتبقي</th><th>شهر الخصم</th><th>طلب الصرف</th><th>ملاحظة</th><th></th>
      </tr></thead><tbody>${rows || '<tr><td colspan="8" class="muted">لا توجد سلف</td></tr>'}</tbody></table>
    </div>`);
  document.getElementById('advForm').onsubmit = async (ev) => {
    ev.preventDefault();
    const f = Object.fromEntries(new FormData(ev.target));
    f.employee_id = Number(f.employee_id);
    try {
      await api('/api/advances', 'POST', f);
      toast('اتسجل طلب صرف للسلفة — الخزينة بتنفذه من «سندات القبض والصرف»'); VIEWS.advances();
    } catch (err) { toast(err.message, true); }
  };
};

async function delAdv(id) {
  const a = (state.advList || []).find((x) => x.id === id);
  const settled = a && a.remaining <= 0;
  if (!await appConfirm(settled ? 'هذه السلفة خُصمت من راتب محسوب. إذا حذفتها ستُعاد رواتب الشهر الذي خُصمت فيه. هل تحذف؟' : 'حذف هذه السلفة؟')) return;
  try {
    const r = await api('/api/advances/' + id, 'DELETE');
    toast(r.recomputed && r.recomputed.length ? 'تم الحذف وإعادة حساب رواتب ' + r.recomputed.join('، ') : 'تم الحذف');
    VIEWS.advances();
  } catch (err) { toast(err.message, true); }
}
function editAdv(id) {
  const a = (state.advList || []).find((x) => x.id === id);
  if (!a) return;
  const settled = a.remaining <= 0;
  const bg = modal('تعديل سلفة - ' + esc(a.employee_name), `<form id="editAdvForm">
    <label class="f full">التاريخ<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(esc(a.date))}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="date" value="${esc(a.date)}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
    <label class="f full">المبلغ<input name="amount" type="number" step="0.01" min="0.01" required value="${a.amount}"></label>
    <label class="f full">تُخصم من شهر<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="شهر/سنة" value="${moyOf(esc(a.deduct_month))}" onchange="dtmSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="month" name="deduct_month" value="${esc(a.deduct_month)}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtmOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
    <label class="f full">ملاحظة<input name="note" value="${esc(a.note || '')}"></label>
    ${settled ? '<p class="muted full">هذه السلفة خُصمت من راتب محسوب، وسيُعيد التعديل رواتب هذا الشهر تلقائيًا.</p>' : ''}
    <div class="actions"><button type="submit">حفظ التعديل</button><button type="button" class="ghost" onclick="this.closest('.modal-bg').remove()">إلغاء</button></div></form>`);
  bg.querySelector('#editAdvForm').onsubmit = async (ev) => {
    ev.preventDefault();
    const f = Object.fromEntries(new FormData(ev.target));
    try {
      const r = await api('/api/advances/' + id, 'PUT', f);
      bg.remove(); toast(r.recomputed && r.recomputed.length ? 'تم التعديل وإعادة حساب رواتب ' + r.recomputed.join('، ') : 'تم التعديل'); VIEWS.advances();
    } catch (err) { toast(err.message, true); }
  };
}

// ---------- المستحقات والمستقطعات ----------
VIEWS.items = async () => {
  await loadBasics();
  const month = new URLSearchParams(location.hash.split('?')[1] || '').get('month') || thisMonth();
  const list = await api('/api/items?month=' + month);
  state.itemsList = list;
  const rows = list.map((i) => `
    <tr>
      <td>${esc(i.employee_name)}</td>
      <td class="num">${itemBadge(i)}</td>
      <td>${esc(i.label)}</td><td class="num">${esc(itemDateOf(i))}</td><td class="num">${fmt(i.amount)}</td>
      <td class="num"><button class="sm" onclick="editItem(${i.id})">تعديل</button> <button class="sm danger" onclick="delItem(${i.id})">حذف</button></td>
    </tr>`).join('');
  render('items', `
    <div class="card">
      <h2>إضافة مستحق / مستقطع</h2>
      <form class="row" id="itemForm">
        <label class="f">الموظف<select name="employee_id" required>${empOpts()}</select></label>
        <label class="f">النوع<select name="kindsub">${itemTypeOpts("entitlement|حافز")}</select></label>
        <label class="f">البيان<input name="label" required placeholder="مثال: حافز انتظام"></label>
        <label class="f">التاريخ<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(cairoDate())}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="item_date" value="${cairoDate()}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
        <label class="f">المبلغ<input name="amount" type="number" step="0.01" required></label>
        <button type="submit">حفظ</button>
      </form>
      <p class="muted">تدخل في حساب راتب الشهر المعروض بالأسفل. الإضافي يُحسب تلقائيًا من الحضور ولا يُسجل هنا.</p>
    </div>
    <div class="card">
      <h2>بنود شهر <span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="شهر/سنة" value="${moyOf(month)}" onchange="dtmSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="month" id="itemMonth" value="${month}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtmOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></h2>
      <table class="grid"><thead><tr>
        <th>الموظف</th><th>النوع</th><th>البيان</th><th>التاريخ</th><th>المبلغ</th><th></th>
      </tr></thead><tbody>${rows || '<tr><td colspan="6" class="muted">لا توجد بنود لهذا الشهر</td></tr>'}</tbody></table>
    </div>`);
  document.getElementById('itemMonth').onchange = (e) => { location.hash = '#/items?month=' + e.target.value; };
  document.getElementById('itemForm').onsubmit = async (ev) => {
    ev.preventDefault();
    const f = Object.fromEntries(new FormData(ev.target));
    f.employee_id = Number(f.employee_id);
    splitKindSub(f);
    f.month = month;
    try {
      await api('/api/items', 'POST', f);
      toast('تم الحفظ'); VIEWS.items();
    } catch (err) { toast(err.message, true); }
  };
};

const ITEM_DEFAULT_SUB = { entitlement: 'حافز', deduction: 'خصم', payment: 'دفعة راتب' };
const ITEM_GROUPS = [
  ['مستحقات (تزيد الراتب)', 'entitlement', ['حافز', 'بدل', 'مكافأة', 'علاوة']],
  ['استقطاعات (خصم / جزاء)', 'deduction', ['خصم', 'جزاء', 'سلفة']],
  ['مدفوعات (سبق صرفها من الراتب)', 'payment', ['دفعة راتب']],
];
function itemTypeOpts(sel) {
  return ITEM_GROUPS.map(([g, k, subs]) => `<optgroup label="${g}">${subs.map((s) => `<option value="${k}|${s}"${sel === k + '|' + s ? ' selected' : ''}>${s}</option>`).join('')}</optgroup>`).join('');
}
function itemBadge(i) {
  const cls = i.kind === 'entitlement' ? 'ent' : i.kind === 'payment' ? 'pay' : 'ded';
  return `<span class="badge ${cls}">${esc(i.subtype || ITEM_DEFAULT_SUB[i.kind] || i.kind)}</span>`;
}
function splitKindSub(f) { const [k, s] = String(f.kindsub || '').split('|'); f.kind = k; f.subtype = s; delete f.kindsub; return f; }
function itemDateOf(i) { return i.item_date || String(i.created_at || '').slice(0, 10) || i.month; }
function editItem(id) {
  const it = (state.itemsList || []).find((x) => x.id === id);
  if (!it) return;
  const bg = modal('تعديل بند - ' + esc(it.employee_name), `<form id="editItemForm">
    <label class="f full">النوع<select name="kindsub">${itemTypeOpts(it.kind + "|" + (it.subtype || ITEM_DEFAULT_SUB[it.kind]))}</select></label>
    <label class="f full">البيان<input name="label" required value="${esc(it.label)}"></label>
    <label class="f full">التاريخ<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(esc(itemDateOf(it)))}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="item_date" value="${esc(itemDateOf(it))}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
    <label class="f full">المبلغ<input name="amount" type="number" step="0.01" min="0.01" required value="${it.amount}"></label>
    <div class="actions"><button type="submit">حفظ التعديل</button><button type="button" class="ghost" onclick="this.closest('.modal-bg').remove()">إلغاء</button></div></form>`);
  bg.querySelector('#editItemForm').onsubmit = async (ev) => {
    ev.preventDefault();
    const f = splitKindSub(Object.fromEntries(new FormData(ev.target)));
    try { await api('/api/items/' + id, 'PUT', f); bg.remove(); toast('تم التعديل'); VIEWS.items(); }
    catch (err) { toast(err.message, true); }
  };
}

async function delItem(id) {
  if (!await appConfirm('حذف هذا البند؟')) return;
  await api('/api/items/' + id, 'DELETE');
  toast('تم الحذف'); VIEWS.items();
}
