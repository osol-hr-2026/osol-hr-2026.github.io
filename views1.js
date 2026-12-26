// views1.js - الصفحة الرئيسية، الموظفون، المواعيد
'use strict';

// ---------- الرئيسية ----------
VIEWS.dashboard = async () => {
  await loadBasics();
  const act = state.employees.filter((e) => e.active);
  let sel = localStorage.getItem('dash_emp');
  if (sel === null) sel = act.length > 1 ? String(act[0].id) : 'all'; // أول موظف (صاحب الحساب) افتراضيًا
  if (sel !== 'all' && !act.find((e) => String(e.id) === sel)) sel = 'all';
  const d = await api('/api/dashboard' + (sel !== 'all' ? '?employee_id=' + sel : ''));
  const picker = act.length > 1 ? `<label class="f" style="max-width:260px">عرض ملخص<select onchange="localStorage.setItem('dash_emp',this.value);VIEWS.dashboard()"><option value="all" ${sel === 'all' ? 'selected' : ''}>كل الموظفين (${act.length})</option>${act.map((e) => `<option value="${e.id}" ${String(e.id) === sel ? 'selected' : ''}>${esc(e.name)}</option>`).join('')}</select></label>` : '';
  const s = d.summary || {};
  const [y, mo] = d.month.split('-').map(Number);
  const dim = new Date(y, mo, 0).getDate();
  const hrs = (m) => Math.round((m / 60) * 100) / 100;
  // ساعات كل يوم في الشهر (الأحد بدون سجل = إجازة أسبوعية مدفوعة)
  const byDay = {};
  (d.daily || []).forEach((r) => { byDay[r.date] = (byDay[r.date] || 0) + r.worked_minutes; });
  const days = [];
  for (let i = 1; i <= dim; i++) {
    const ds = `${d.month}-${String(i).padStart(2, '0')}`;
    const dow = new Date(y, mo - 1, i).getDay();
    const h = byDay[ds] != null ? hrs(byDay[ds]) : (dow === 0 ? d.leave_hours : 0);
    days.push({ i, h, leave: byDay[ds] == null && dow === 0 });
  }
  const maxH = Math.max(8, ...days.map((x) => x.h));
  const bars = days.map((x) => `
    <div class="bar-col" title="${x.i}: ${x.h} س${x.leave ? ' (إجازة أسبوعية مدفوعة)' : ''}">
      <div class="bar ${x.leave ? 'leave' : ''}" style="height:${x.h ? Math.max(4, (x.h / maxH) * 100) : 0}%"></div>
      <span>${x.i}</span>
    </div>`).join('');
  const pct = s.target_hours ? Math.min(100, Math.round((s.hours / s.target_hours) * 100)) : 0;
  const R = 52, C = 2 * Math.PI * R;
  const ring = `<svg viewBox="0 0 140 140" class="ring" aria-hidden="true">
      <circle cx="70" cy="70" r="${R}" fill="none" stroke="#e6f2f2" stroke-width="14"/>
      <circle cx="70" cy="70" r="${R}" fill="none" stroke="url(#rg)" stroke-width="14" stroke-linecap="round"
        stroke-dasharray="${(C * pct) / 100} ${C}" transform="rotate(-90 70 70)"/>
      <defs><linearGradient id="rg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0d5c63"/><stop offset="1" stop-color="#4aa6ad"/></linearGradient></defs>
      <text x="70" y="76" text-anchor="middle" class="ring-n">${pct}%</text></svg>`;
  const latest = (d.latest || []).map((r) => `
    <li><span class="dot"></span><div><b>${esc(r.employee_name)}</b><small>${r.date}</small></div>
      <div class="lt"><span dir="ltr">${r.check_in || '—'} - ${r.check_out || '—'}</span><b>${fmtMin(r.worked_minutes)}</b></div></li>`).join('');
  render('dashboard', `
    <div class="page-head"><div><h2 class="page-title">ملخص الحضور</h2><p class="muted">ملخص شهر ${d.month}</p></div></div>
    ${picker}
    <div class="kpis">
      <div class="kpi"><i class="ic"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/></svg></i><div class="kn">${s.days_worked ?? 0}<small> يوم</small></div><div class="kl">أيام العمل (شاملة الإجازة الأسبوعية)</div></div>
      <div class="kpi"><i class="ic"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6"/></svg></i><div class="kn">${s.hours ?? 0}<small> ساعة</small></div><div class="kl">إجمالي الساعات</div></div>
      <div class="kpi"><i class="ic"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="12" rx="3"/><circle cx="12" cy="12" r="3"/></svg></i><div class="kn">${fmt(s.paid)}</div><div class="kl">المدفوع والمخصوم من الراتب</div></div>
      <div class="kpi accent"><i class="ic"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/></svg></i><div class="kn">${fmt(s.net)}</div><div class="kl">الصافي المتوقع</div></div>
    </div>
    <div class="dash-grid">
      <div class="card ring-card"><h2>الساعات المنجزة</h2>
        <div class="ring-wrap">${ring}<div><b>${s.hours ?? 0}</b> من ${s.target_hours ?? 0} ساعة<br><span class="muted">${pct}% من مستهدف الشهر</span></div></div></div>
      <div class="card"><h2>ساعات كل يوم</h2>
        <div class="bars">${bars}</div>
        <p class="muted legend"><i class="sw"></i> يوم عمل <i class="sw leave"></i> إجازة أسبوعية مدفوعة</p></div>
    </div>
    <div class="card"><h2>آخر التسجيلات</h2><ul class="feed">${latest || '<li class="muted">لا توجد تسجيلات بعد</li>'}</ul></div>`);
};

// ---------- الموظفون ----------
VIEWS.employees = async () => {
  await loadBasics();
  const rows = state.employees.map((e) => `
    <tr>
      <td class="num">${esc(e.code)}</td><td>${esc(e.name)}</td><td>${esc(e.job_title)}</td>
      <td>${esc(e.department)}</td><td>${esc(e.schedule_name || '')}</td>
      <td class="num">${fmt(e.base_salary)}</td>
      <td class="num">${e.active ? '✔' : 'موقوف'}</td>
      <td class="num">
        <button class="sm ghost" onclick="editEmp(${e.id})">تعديل</button>
        <button class="sm ghost" onclick="empContract(${e.id})">العقد</button>
        ${e.active ? `<button class="sm danger" onclick="delEmp(${e.id})">إيقاف</button>` : ''}
        ${e.id !== 1 && state.me.role === 'admin' ? `<button class="sm danger" onclick="purgeEmp(${e.id})">حذف</button>` : ''}
      </td>
    </tr>`).join('');
  const banner = await complianceBanner(thisMonth());
  render('employees', `
    ${banner}<div class="card">
      <h2>الموظفون <button class="sm" style="float:left" onclick="editEmp()">+ موظف جديد</button></h2>
      <table class="grid"><thead><tr>
        <th>الكود</th><th>الاسم</th><th>الوظيفة</th><th>القسم</th><th>الوردية</th><th>الأساسي</th><th>الحالة</th><th></th>
      </tr></thead><tbody>${rows || '<tr><td colspan="8" class="muted">لا يوجد موظفون بعد</td></tr>'}</tbody></table>
    </div>`);
};

function editEmp(id) {
  const e = id ? state.employees.find((x) => x.id === id) : {};
  const bg = modal(id ? 'تعديل موظف' : 'موظف جديد', `
    <form id="empForm">
      <label class="f">الكود (يُولَّد تلقائيًا لو فاضي)<input name="code" value="${esc(e.code || '')}" placeholder="تلقائي"></label>
      <label class="f">الاسم<input name="name" required value="${esc(e.name || '')}"></label>
      <label class="f">الوظيفة<input name="job_title" value="${esc(e.job_title || '')}"></label>
      <label class="f">القسم<input name="department" value="${esc(e.department || '')}"></label>
      <label class="f">الرقم القومي<input name="national_id" value="${esc(e.national_id || '')}"></label>
        <label class="f">البنك<input name="bank_name" value="${esc(e.bank_name || '')}" placeholder="اسم البنك"></label>
        <label class="f">رقم الحساب / IBAN<input name="bank_account" value="${esc(e.bank_account || '')}" placeholder="للتحويل البنكي"></label>
      <label class="f">التليفون<input name="phone" value="${esc(e.phone || '')}"></label>
      <label class="f">تاريخ التعيين<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(esc(e.hire_date || ''))}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="hire_date" value="${esc(e.hire_date || '')}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
      <label class="f">تاريخ انتهاء الخدمة (اختياري)<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(esc(e.end_date || ''))}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="end_date" value="${esc(e.end_date || '')}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
      <label class="f">نوع العقد<select name="contract_type">${['', 'دوام كامل', 'دوام جزئي', 'عقد مؤقت', 'تدريب'].map((t) => `<option value="${t}" ${e.contract_type === t ? 'selected' : ''}>${t || '— غير محدد —'}</option>`).join('')}</select></label>
      <label class="f">بداية العقد<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(esc(e.contract_start || ''))}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="contract_start" value="${esc(e.contract_start || '')}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
      <label class="f">نهاية العقد (اختياري)<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(esc(e.contract_end || ''))}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="contract_end" value="${esc(e.contract_end || '')}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
      <label class="f">المرتب الأساسي<input name="base_salary" type="number" step="0.01" required value="${e.base_salary || ''}"></label>
      <label class="f">نظام الأجر<select name="pay_model">
        <option value="monthly" ${e.pay_model !== 'hourly' ? 'selected' : ''}>شهري ثابت</option>
        <option value="hourly" ${e.pay_model === 'hourly' ? 'selected' : ''}>بالساعة</option>
      </select></label>
      <label class="f">سعر الساعة (لنظام الساعة)<input name="hourly_rate" type="number" step="0.0001" value="${e.hourly_rate || ''}"></label>
      <label class="f">الأجر التأميني (اختياري)<input name="insurance_salary" type="number" step="0.01" value="${e.insurance_salary || ''}"></label>
      <label class="f">الوردية<select name="schedule_id">${schOpts(e.schedule_id)}</select></label>
      <label class="f" style="flex-direction:row;align-items:center;gap:8px"><input type="checkbox" name="insured" ${e.insured === 0 ? '' : 'checked'} style="width:auto"> خاضع للتأمينات</label>
      <label class="f" style="flex-direction:row;align-items:center;gap:8px"><input type="checkbox" name="taxed" ${e.taxed === 0 ? '' : 'checked'} style="width:auto"> خاضع للضريبة</label>
      <label class="f" style="flex-direction:row;align-items:center;gap:8px"><input type="checkbox" name="geo_checkin" ${e.geo_checkin === 0 ? '' : 'checked'} style="width:auto"> مسموح له بتسجيل الحضور بالموقع (لو الميزة مفعّلة)</label>
      ${id && e.bio_count ? '<button type="button" class="ghost" id="bioReset">🔒 فك ربط بصمة جهاز الموظف (لو غيّر تليفونه)</button>' : ''}
      <div class="actions">
        <button type="submit">حفظ</button>
        <button type="button" class="ghost" onclick="this.closest('.modal-bg').remove()">إلغاء</button>
      </div>
    </form>`);
  const br = bg.querySelector('#bioReset');
  if (br) br.onclick = async () => { if (!await appConfirm('فك ربط البصمة؟ الموظف يسجّلها من جديد على جهازه.')) return; await api('/api/bio/' + id, 'DELETE'); br.remove(); toast('تم فك الربط'); };
  bg.querySelector('#empForm').onsubmit = async (ev) => {
    ev.preventDefault();
    const f = Object.fromEntries(new FormData(ev.target));
    f.schedule_id = f.schedule_id ? Number(f.schedule_id) : null;
    f.insured = f.insured === 'on';
    f.taxed = f.taxed === 'on';
    f.geo_checkin = f.geo_checkin === 'on';
    try {
      if (id) await api('/api/employees/' + id, 'PUT', f);
      else await api('/api/employees', 'POST', f);
      bg.remove(); toast('تم الحفظ'); VIEWS.employees();
    } catch (err) { toast(err.message, true); }
  };
}

async function empContract(id) {
  const st = await api('/api/employees/' + id + '/structure');
  const e = st.employee, sch = st.schedule;
  const CT = { 'دوام كامل': 'دوام كامل', 'دوام جزئي': 'دوام جزئي', 'عقد مؤقت': 'عقد مؤقت', 'تدريب': 'تدريب' };
  const daysLeft = e.contract_end ? Math.ceil((new Date(e.contract_end + 'T12:00:00') - Date.now()) / 86400000) : null;
  const row = (k, v2) => `<tr><td>${k}</td><td><b>${v2}</b></td></tr>`;
  modal('عقد الموظف وهيكل الراتب', `
    <table class="grid" style="width:100%"><tbody>
      ${row('الموظف', esc(e.name) + ' (' + esc(e.code) + ')')}
      ${row('الوظيفة / القسم', esc(e.job_title || '—') + ' / ' + esc(e.department || '—'))}
      ${row('نوع العقد', esc(CT[e.contract_type] || 'غير محدد'))}
      ${row('مدة العقد', (e.contract_start || '—') + ' إلى ' + (e.contract_end || 'مفتوح') + (daysLeft !== null ? (daysLeft >= 0 ? ` <span class="tag ${daysLeft <= 30 ? '' : 'off'}">${daysLeft <= 30 ? 'ينتهي خلال ' + daysLeft + ' يوم' : 'باقي ' + daysLeft + ' يوم'}</span>` : ' <span class="tag">منتهي منذ ' + (-daysLeft) + ' يوم</span>') : ''))}
      ${row('تاريخ التعيين', e.hire_date || '—')}
      ${row('تاريخ انتهاء الخدمة', e.end_date || '—')}
      ${row('نظام الأجر', e.pay_model === 'hourly' ? 'بالساعة (' + fmt(e.hourly_rate) + ' ج/ساعة)' : 'شهري ثابت')}
      ${row('المرتب الأساسي', fmt(e.base_salary) + ' ج.م')}
      ${row('الأجر التأميني', e.insurance_salary ? fmt(e.insurance_salary) + ' ج.م' : '—')}
      ${row('التأمينات / الضريبة', (e.insured ? 'خاضع للتأمينات' : 'غير خاضع') + ' · ' + (e.taxed ? 'خاضع للضريبة' : 'غير خاضع'))}
      ${row('الوردية', sch ? esc(sch.name) + (sch.start_time ? ' (' + sch.start_time + ' - ' + sch.end_time + ')' : '') : '— بدون وردية')}
      ${row('استحقاق الإجازة السنوية (' + st.leave.year + ')', st.leave.entitlement + ' يوم')}
    </tbody></table>
    <p class="muted">العرض ده توثيق للعقد وهيكل الراتب زي دفترة، مش بيغيّر أي حساب. المستحقات والمستقطعات الشهرية بتتسجل من شاشة «مستحقات ومستقطعات» وتظهر في كشف الموظف والقسيمة.</p>
    <div class="actions"><button type="button" class="ghost" onclick="this.closest('.modal-bg').remove()">قفل</button></div>`);
}

async function purgeEmp(id) {
  const e = state.employees.find((x) => x.id === id) || {};
  if (!await appConfirm(`حذف نهائي للموظف «${e.name || id}»؟\nهيتمسح كل حضوره وسلفه ومستحقاته ومستقطعاته وإجازاته وكشوف راتبه، وأي يوزر مربوط بيه هيتفك ربطه. لا يمكن التراجع. (لو عايز تخفيه بس استخدم «إيقاف»)`)) return;
  if (!await appConfirm('تأكيد أخير: حذف نهائي؟')) return;
  try {
    const r = await api('/api/employees/' + id + '/purge', 'POST', { confirm: true });
    toast('تم حذف ' + r.name + (r.unlinked_users.length ? ' وفك ربط: ' + r.unlinked_users.join('، ') : ''));
    VIEWS.employees();
  } catch (err) { toast(err.message, true); }
}

async function delEmp(id) {
  if (!await appConfirm('إيقاف هذا الموظف؟ (سيظل سجله محفوظًا)')) return;
  await api('/api/employees/' + id, 'DELETE');
  toast('تم الإيقاف'); VIEWS.employees();
}

// ---------- المواعيد ----------
VIEWS.schedules = async () => {
  await loadBasics();
  const rows = state.schedules.map((s) => `
    <tr>
      <td>${esc(s.name)}</td><td class="num">${s.start_time}</td><td class="num">${s.end_time}</td>
      <td>${workdaysText(s.workdays)}</td><td class="num">${s.grace_minutes} د</td>
      <td class="num">
        <button class="sm ghost" onclick="editSch(${s.id})">تعديل</button>
        <button class="sm danger" onclick="delSch(${s.id})">حذف</button>
      </td>
    </tr>`).join('');
  render('schedules', `
    <div class="card">
      <h2>مواعيد العمل (الورديات) <button class="sm" style="float:left" onclick="editSch()">+ وردية جديدة</button></h2>
      <table class="grid"><thead><tr>
        <th>الاسم</th><th>من</th><th>إلى</th><th>أيام العمل</th><th>سماح التأخير</th><th></th>
      </tr></thead><tbody>${rows || '<tr><td colspan="6" class="muted">لا توجد ورديات</td></tr>'}</tbody></table>
      <p class="muted" style="margin-top:8px">لو الانصراف بعد منتصف الليل (وردية ليلية) النظام يحسبها صح تلقائيًا.</p>
    </div>`);
};

function editSch(id) {
  const s = id ? state.schedules.find((x) => x.id === id) : { workdays: '1,2,3,4,5,6', grace_minutes: 0 };
  const sel = (s.workdays || '').split(',');
  const checks = DAY_NAMES.map((d, i) =>
    `<label><input type="checkbox" name="wd" value="${i}" ${sel.includes(String(i)) ? 'checked' : ''}> ${d}</label>`).join('');
  const bg = modal(id ? 'تعديل وردية' : 'وردية جديدة', `
    <form id="schForm">
      <label class="f">الاسم<input name="name" required value="${esc(s.name || '')}"></label>
      <label class="f">سماح التأخير (دقائق)<input name="grace_minutes" type="number" value="${s.grace_minutes || 0}"></label>
      <label class="f">من<input name="start_time" type="time" required value="${s.start_time || '09:00'}"></label>
      <label class="f">إلى<input name="end_time" type="time" required value="${s.end_time || '17:00'}"></label>
      <div class="full days-checks">${checks}</div>
      <div class="actions">
        <button type="submit">حفظ</button>
        <button type="button" class="ghost" onclick="this.closest('.modal-bg').remove()">إلغاء</button>
      </div>
    </form>`);
  bg.querySelector('#schForm').onsubmit = async (ev) => {
    ev.preventDefault();
    const fd = new FormData(ev.target);
    const body = {
      name: fd.get('name'), start_time: fd.get('start_time'), end_time: fd.get('end_time'),
      grace_minutes: Number(fd.get('grace_minutes')) || 0,
      workdays: fd.getAll('wd').join(','),
    };
    try {
      if (id) await api('/api/schedules/' + id, 'PUT', body);
      else await api('/api/schedules', 'POST', body);
      bg.remove(); toast('تم الحفظ'); VIEWS.schedules();
    } catch (err) { toast(err.message, true); }
  };
}

async function delSch(id) {
  if (!await appConfirm('حذف هذه الوردية؟')) return;
  await api('/api/schedules/' + id, 'DELETE');
  toast('تم الحذف'); VIEWS.schedules();
}
