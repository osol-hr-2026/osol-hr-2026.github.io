// views4.js - الإعدادات والمستخدمون (للمدير)
'use strict';

// ---------- نشاط الشركة (v905) ----------
// شاشة كاملة (مش نافذة): العميل بيختار نشاطه، وكل نشاط بيبان تحته الموديولات اللي بيفتحها
VIEWS.acc_activity = async () => {
  const data = await api('/api/company-activity');
  const acts = data.activities || [];
  const cur = data.activity || '';
  const curName = (acts.find((a) => a.id === cur) || {}).name || '';
  const ICON = {
    contracting: '<path d="M3 21h18M6 21V9l6-4 6 4v12M10 21v-6h4v6"/><path d="M6 12h12"/>',
    hospitals: '<path d="M12 4v16M4 12h16"/><rect x="3" y="3" width="18" height="18" rx="4"/>',
    trading: '<circle cx="9" cy="20" r="1.6"/><circle cx="18" cy="20" r="1.6"/><path d="M3 4h2l2.5 11h11L21 8H6"/>',
  };
  const card = (a) => `
    <div class="act-card${a.id === cur ? ' on' : ''}">
      ${a.id === cur ? '<span class="act-badge">النشاط الحالي</span>' : ''}
      <div class="act-ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${ICON[a.id] || ICON.trading}</svg></div>
      <h3>${esc(a.name)}</h3>
      <p class="act-desc">${esc(a.desc)}</p>
      <div class="act-mods">${(a.modules || []).map((m) => `<span class="act-mod">${esc(m)}</span>`).join('')}</div>
      ${(a.upcoming || []).length ? `<div class="act-mods">${a.upcoming.map((m) => `<span class="act-mod soon">${esc(m)}<b>قريباً في سند</b></span>`).join('')}</div>` : ''}
      <button type="button" class="${a.id === cur ? 'ghost' : ''}" data-pick-act="${a.id}"${a.id === cur ? ' disabled' : ''}>${a.id === cur ? 'النشاط المختار' : 'اختار النشاط ده'}</button>
    </div>`;
  render('acc_activity', `
    <div class="act-page">
      <div class="act-head">
        <h1>نشاط شركتك إيه؟</h1>
        <p>كل نشاط له دورة عمل وموديولات لوحده. اختار نشاطك والبرنامج هيفتح شاشات النشاط ده بس، والباقي يفضل مخفي — واللي لسه بيتبني مكتوب عليه «قريباً في سند».</p>
        ${curName ? `<p class="act-cur">النشاط المختار دلوقتي: <b>${esc(curName)}</b>${cur === 'all' ? '' : ''}</p>` : ''}
      </div>
      <div class="act-grid">${acts.map(card).join('')}</div>
      <p class="act-skip"><button type="button" class="linkbtn" data-pick-act="all">متابعة من غير تحديد نشاط (كل الأقسام زي ما هي)</button></p>
    </div>`);
  for (const b of document.querySelectorAll('[data-pick-act]')) {
    b.onclick = async () => {
      const id = b.getAttribute('data-pick-act');
      b.disabled = true;
      try {
        const r = await api('/api/company-activity', 'POST', { activity: id });
        if (state.me) { state.me.activity = r.activity; if (r.enabled_sections !== undefined) state.me.enabled_sections = r.enabled_sections; }
        // إعدادات الشركة (منها تفعيل موديول المقاولات) بتتقرأ من جديد عشان القائمة تتظبط فورًا
        try { state.settings = await api('/api/settings'); } catch (e) { /* keep */ }
        toast(id === 'all' ? 'تمام — سيبنا كل الأقسام زي ما هي' : 'تم اختيار النشاط، والقائمة اتظبطت على موديولاته');
        const dest = homeKey();
        if (location.hash === '#/' + dest) { await router(); } else location.hash = '#/' + dest;
      } catch (e) { toast(e.message, true); b.disabled = false; }
    };
  }
};

// ---------- الإعدادات ----------
VIEWS.payroll_set = async () => { location.hash = '#/settings'; };
VIEWS.settings = async () => {
  const s = await api('/api/settings');
  const actList = (typeof COMPANY_ACTIVITIES !== 'undefined' ? COMPANY_ACTIVITIES : []);
  const actId = (state.me && state.me.activity) || '';
  const actName = (actList.find((a) => a.id === actId) || {}).name || 'مش محدد';
  render('settings', `
    <div class="card">
      <h2>نشاط الشركة</h2>
      <p class="muted" style="margin:0 0 8px">النشاط بيحدد الموديولات اللي بتظهر لشركتك. النشاط الحالي: <b>${esc(actName)}</b></p>
      <button type="button" onclick="location.hash='#/acc_activity'">تغيير النشاط</button>
    </div>
    <div class="card">
      <h2>إعدادات الشركة والقواعد</h2>
      <form id="setForm" style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
        <label class="f">اسم الشركة<input name="company_name" value="${esc(s.company_name)}"></label>
        <label class="f">العملة<input name="currency" value="${esc(s.currency)}"></label>
        <label class="f">لون الشركة<select name="company_color_ui" id="coColorSel">
          <option value="teal"${((state.me && state.me.company_color) || 'teal') === 'teal' ? ' selected' : ''}>الفيروزي (الافتراضي)</option>
          <option value="gold"${(state.me && state.me.company_color) === 'gold' ? ' selected' : ''}>الذهبي</option>
          <option value="navy"${(state.me && state.me.company_color) === 'navy' ? ' selected' : ''}>الأزرق الداكن</option>
        </select><small class="muted">يظهر لكل مستخدمي الشركة — كل مستخدم يقدر يغيّره لنفسه من زرار اللون في الشريط العلوي</small></label>
        <label class="f">عنوان الشركة (يُطبع في المستندات)<input name="company_address" value="${esc(s.company_address || '')}"></label>
        <label class="f">رقم التسجيل الضريبي<input name="company_tax_reg" value="${esc(s.company_tax_reg || '')}" dir="ltr"></label>
        <label class="f">رقم البطاقة الضريبية<input name="company_tax_card" value="${esc(s.company_tax_card || '')}" dir="ltr"></label>
        <label class="f">رقم السجل التجاري<input name="company_cr" value="${esc(s.company_cr || '')}" dir="ltr"></label>
        <label class="f">تليفون الشركة<input name="company_phone" value="${esc(s.company_phone || '')}" dir="ltr"></label>
        <label class="f">تليفون إضافي<input name="company_phone2" value="${esc(s.company_phone2 || '')}" dir="ltr"></label>
        <label class="f">إيميل الشركة<input name="company_email" value="${esc(s.company_email || '')}" dir="ltr"></label>
        <label class="f">الموقع الإلكتروني<input name="company_website" value="${esc(s.company_website || '')}" dir="ltr"></label>
        <label class="f">ملاحظة تحت المستند (فوتر)<input name="company_footer" value="${esc(s.company_footer || '')}"></label>
        <div class="f" style="grid-column:1/-1"><b>شعار الشركة</b> <span class="muted">— بيطبع في ترويسة كل المستندات (فاتورة، سند، إيصال راتب)</span>
          <div style="display:flex;gap:10px;align-items:center;margin-top:6px;flex-wrap:wrap">
            <img id="logoPrev" src="${esc(s.company_logo || '')}" alt="" style="height:52px;max-width:200px;object-fit:contain;background:#fff;border:1px solid #e3ecee;border-radius:8px;padding:4px;${s.company_logo ? '' : 'display:none'}">
            <input type="file" id="logoPick" accept="image/png,image/jpeg,image/svg+xml" style="max-width:220px">
            <button type="button" class="ghost sm" id="logoClear">مسح الشعار</button>
          </div>
          <input type="hidden" name="company_logo" id="logoVal" value="${esc(s.company_logo || '')}">
          <small class="muted">PNG أو JPG أو SVG — بحد أقصى ٢ ميجا، ويُصغَّر تلقائيًا ويُحفظ مع إعدادات الشركة</small>
        </div>
        <label class="f">التأمينات الاجتماعية (اختياري)<select name="si_enabled"><option value="0"${Number(s.si_enabled) === 1 ? '' : ' selected'}>موقوفة — لا يوجد خصم تأمينات</option><option value="1"${Number(s.si_enabled) === 1 ? ' selected' : ''}>مفعّلة — بتتخصم للموظف المؤمَّن عليه</option></select></label>
        <label class="f">ضريبة كسب العمل (اختياري)<select name="tax_enabled"><option value="0"${Number(s.tax_enabled) === 1 ? '' : ' selected'}>موقوفة — لا يوجد خصم ضريبة</option><option value="1"${Number(s.tax_enabled) === 1 ? ' selected' : ''}>مفعّلة — بتتخصم ضريبة كسب العمل</option></select></label>
        <label class="f">تأمينات - حصة الموظف %<input name="si_employee_pct" type="number" step="0.01" value="${s.si_employee_pct}"></label>
        <label class="f">تأمينات - حصة صاحب العمل %<input name="si_employer_pct" type="number" step="0.01" value="${s.si_employer_pct}"></label>
        <label class="f">حد الأجر التأميني الأدنى<input name="si_wage_floor" type="number" value="${s.si_wage_floor}"></label>
        <label class="f">حد الأجر التأميني الأقصى<input name="si_wage_cap" type="number" value="${s.si_wage_cap}"></label>
        <label class="f">الإعفاء الشخصي السنوي (ضريبة)<input name="tax_personal_exemption" type="number" value="${s.tax_personal_exemption}"></label>
        <label class="f">معامل الإضافي<input name="overtime_multiplier" type="number" step="0.01" value="${s.overtime_multiplier}"></label>
        <label class="f">أيام احتساب اليومية<input name="days_per_month" type="number" value="${s.days_per_month}"></label>
        <label class="f">ساعات اليوم الافتراضية<input name="default_hours_per_day" type="number" step="0.5" value="${s.default_hours_per_day}"></label>
        <label class="f">طريقة حساب التأخير<select name="late_calc_mode"><option value="after_grace" ${String(s.late_calc_mode || 'after_grace') !== 'from_start' ? 'selected' : ''}>بعد مهلة السماحية (المعتاد)</option><option value="from_start" ${String(s.late_calc_mode) === 'from_start' ? 'selected' : ''}>من بداية الوردية</option></select></label>
        <label class="f">أساس خصم الغياب<select name="absence_deduct_basis"><option value="days_30" ${String(s.absence_deduct_basis || 'days_30') !== 'month_days' ? 'selected' : ''}>الأساسي ÷ 30 (المعتاد)</option><option value="month_days" ${String(s.absence_deduct_basis) === 'month_days' ? 'selected' : ''}>الأساسي ÷ أيام الشهر</option></select></label>
        <label class="f">أساس تناسب الشهر الجزئي<select name="partial_month_basis"><option value="days_30" ${String(s.partial_month_basis || 'days_30') !== 'work_days' ? 'selected' : ''}>أيام الشهر (30): (الأساسي ÷ 30) × الأيام المستحقة</option><option value="work_days" ${String(s.partial_month_basis) === 'work_days' ? 'selected' : ''}>أيام العمل: نسبة من أيام عمل الشهر</option></select></label>
        <label class="f">ترحيل «مدفوع من الراتب» لسند صرف تلقائيًا<select name="var_payment_voucher"><option value="1" ${String(s.var_payment_voucher == null ? '1' : s.var_payment_voucher) !== '0' ? 'selected' : ''}>مفعّل (المعتاد): يتعمل قيد صرف مرتبط بالموظف أول ما تتسجل</option><option value="0" ${String(s.var_payment_voucher) === '0' ? 'selected' : ''}>مقفول: تتسجل بس في المسير</option></select></label>
        <label class="f">تقييد الرواتب في الدفتر<select name="payroll_posting_mode"><option value="accrual" ${String(s.payroll_posting_mode || 'accrual') !== 'payment' ? 'selected' : ''}>استحقاق شهري ثم سداد (المعتاد)</option><option value="payment" ${String(s.payroll_posting_mode) === 'payment' ? 'selected' : ''}>قيد واحد عند السداد</option></select></label>
        <label class="f">الإضافي: إمتى يتدفع<select name="overtime_policy"><option value="by_punch" ${String(s.overtime_policy || 'by_punch') !== 'approved_only' ? 'selected' : ''}>اللي بالبصمة زي ما هو (المعتاد)</option><option value="approved_only" ${String(s.overtime_policy) === 'approved_only' ? 'selected' : ''}>المعتمد بطلب بس</option></select></label>
        <label class="f">مهلة الرد على تنبيه الحضور (يوم)<input name="att_alert_deadline_days" type="number" min="1" max="90" value="${esc(s.att_alert_deadline_days || '7')}"></label>
        <label class="f">تسجيل الحضور بالموقع (GPS) للموظفين<select name="geo_checkin_enabled"><option value="0" ${String(s.geo_checkin_enabled) !== '1' ? 'selected' : ''}>مقفول</option><option value="1" ${String(s.geo_checkin_enabled) === '1' ? 'selected' : ''}>مفعّل</option></select></label>
        <label class="f">تأكيد بصمة الإصبع قبل التسجيل<select name="geo_bio_mode"><option value="0" ${!['1', '2'].includes(String(s.geo_bio_mode)) ? 'selected' : ''}>مقفول</option><option value="2" ${String(s.geo_bio_mode) === '2' ? 'selected' : ''}>إلزامي: بصمة الإصبع بس، من غير بديل (الموصى به)</option><option value="1" ${String(s.geo_bio_mode) === '1' ? 'selected' : ''}>اختياري: اللي جهازه من غير حساس يسجل بالزرار</option></select></label>
        <h3 style="grid-column:1/-1;margin:8px 0 0">قانون العمل: الإضافي والعطلات والإجازات</h3>
        <label class="f">معامل الإضافي الليلي (مادة 121: 1.7)<input name="ot_night_multiplier" type="number" step="0.01" value="${s.ot_night_multiplier}"></label>
        <label class="f">معامل العمل في عطلة رسمية (قرار 294: مضاعف)<input name="holiday_work_multiplier" type="number" step="0.01" value="${s.holiday_work_multiplier}"></label>
        <label class="f">معامل العمل في يوم الراحة (غير مؤكد، عدّله حسب سياستك)<input name="rest_day_multiplier" type="number" step="0.01" value="${s.rest_day_multiplier}"></label>
        <label class="f">بداية الليل (HH:MM، فاضي = غير مفعّل)<input name="night_start" placeholder="مثال 22:00" value="${esc(s.night_start)}"></label>
        <label class="f">نهاية الليل (HH:MM)<input name="night_end" placeholder="مثال 06:00" value="${esc(s.night_end)}"></label>
        <label class="f">الحد الأدنى للأجر الشهري الحالي<input name="min_wage" type="number" value="${s.min_wage}"></label>
        <label class="f">الحد الأدنى القادم<input name="min_wage_next" type="number" value="${s.min_wage_next}"></label>
        <label class="f">يسري من تاريخ<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(esc(s.min_wage_next_from))}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="min_wage_next_from" value="${esc(s.min_wage_next_from)}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
        <label class="f">أقصى ساعات يوميًا (تنبيه فقط)<input name="max_daily_hours" type="number" step="0.5" value="${s.max_daily_hours}"></label>
        <label class="f">أقصى ساعات أسبوعيًا (تنبيه فقط)<input name="max_weekly_hours" type="number" step="0.5" value="${s.max_weekly_hours}"></label>
        <label class="f">ترصيد الإجازة السنوية<select name="carry_over_mode"><option value="all" ${s.carry_over_mode === 'all' ? 'selected' : ''}>يُرحَّل كامل المتبقي</option><option value="cap" ${s.carry_over_mode === 'cap' ? 'selected' : ''}>حتى حد أقصى</option><option value="none" ${s.carry_over_mode === 'none' ? 'selected' : ''}>لا يُرحَّل</option></select></label>
        <label class="f">الحد الأقصى للمُرحَّل (يوم، لو «حتى حد أقصى»)<input name="carry_over_cap" type="number" value="${s.carry_over_cap}"></label>
        <label class="f">أول سنة يُحسب فيها الرصيد بالنظام<input name="leave_tracking_start_year" type="number" value="${s.leave_tracking_start_year}"></label>
        <label class="f">إجازة سنوية: أول سنة (يوم)<input name="annual_leave_y1" type="number" value="${s.annual_leave_y1}"></label>
        <label class="f">إجازة سنوية: بعد سنة (يوم)<input name="annual_leave_y2" type="number" value="${s.annual_leave_y2}"></label>
        <label class="f">إجازة سنوية: 10 سنين أو سن 50 (يوم)<input name="annual_leave_y10" type="number" value="${s.annual_leave_y10}"></label>
        <label class="f">إجازة عارضة (يوم/سنة)<input name="casual_leave_days" type="number" value="${s.casual_leave_days}"></label>
        <label class="f full" style="grid-column:1/-1">شرائح الضريبة [حد الشريحة السنوي, النسبة %]
          <textarea name="tax_brackets" rows="3" dir="ltr">${esc(s.tax_brackets)}</textarea></label>
        <div class="actions" style="grid-column:1/-1"><button type="submit">حفظ الإعدادات</button></div>
      </form>
      <p class="muted" style="margin-top:10px">
        القيم الافتراضية مطابقة للقواعد المصرية لسنة 2026: تأمينات 11% موظف و18.75% صاحب عمل بحد أقصى للأجر التأميني 16,700،
        وإعفاء شخصي 20,000 وشرائح الضريبة الحالية. لو القواعد اتغيرت عدّلها من هنا، لا يوجد شيء ثابت في الكود.
      </p>
    </div>
    <div class="card" id="locCard"></div>`);
  drawLocations();
  const lp = document.getElementById('logoPick');
  if (lp) {
    lp.onchange = () => {
      const f = lp.files && lp.files[0]; if (!f) return;
      if (f.size > 2 * 1024 * 1024) return toast('حجم الصورة أكبر من ٢ ميجا — اختر صورة أصغر', true);
      const rd = new FileReader();
      const isSvg = /svg/i.test(f.type || '') || /\.svg$/i.test(f.name || '');
      rd.onload = () => {
        if (isSvg) {
          const url = String(rd.result || '');
          document.getElementById('logoVal').value = url;
          const pv0 = document.getElementById('logoPrev'); pv0.src = url; pv0.style.display = '';
          toast('تم تجهيز الشعار — اضغط حفظ الإعدادات');
          return;
        }
        const img = new Image();
        img.onload = () => {
          const k = Math.min(1, 360 / img.width, 180 / img.height);
          const w = Math.max(1, Math.round(img.width * k)), h = Math.max(1, Math.round(img.height * k));
          const c = document.createElement('canvas'); c.width = w; c.height = h;
          const cx = c.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, w, h); cx.drawImage(img, 0, 0, w, h);
          const url = c.toDataURL('image/png');
          document.getElementById('logoVal').value = url;
          const pv = document.getElementById('logoPrev'); pv.src = url; pv.style.display = '';
          toast('تم تجهيز الشعار — اضغط حفظ الإعدادات');
        };
        img.onerror = () => toast('هذا الملف ليس صورة مقروءة', true);
        img.src = rd.result;
      };
      rd.readAsDataURL(f);
    };
    document.getElementById('logoClear').onclick = () => {
      document.getElementById('logoVal').value = '';
      const pv = document.getElementById('logoPrev'); pv.src = ''; pv.style.display = 'none';
      toast('تم مسح الشعار — اضغط حفظ الإعدادات');
    };
  }
  document.getElementById('setForm').onsubmit = async (ev) => {
    ev.preventDefault();
    const f = Object.fromEntries(new FormData(ev.target));
    const pickedColor = f.company_color_ui || '';
    delete f.company_color_ui;
    try { JSON.parse(f.tax_brackets); } catch { return toast('صيغة شرائح الضريبة غير صحيحة', true); }
    try {
      await api('/api/settings', 'PUT', f);
      if (pickedColor && pickedColor !== ((state.me && state.me.company_color) || 'teal')) {
        await api('/api/company/color', 'PUT', { color: pickedColor });
        state.me.company_color = pickedColor;
        if (typeof applyCoColor === 'function') applyCoColor();
      }
      toast('تم حفظ الإعدادات');
    } catch (e) { toast(e.message, true); }
  };
};

// ---------- أماكن العمل (تسجيل الحضور بالموقع) ----------
async function drawLocations() {
  const list = await api('/api/locations');
  const rows = list.map((l) => `<tr><td>${esc(l.name)}</td><td class="num" dir="ltr">${l.lat.toFixed(5)}, ${l.lng.toFixed(5)}</td><td class="num">${l.radius_m} م</td><td class="num">${l.active ? 'شغال' : 'موقوف'}</td>
    <td class="num"><button class="sm ghost" onclick="editLoc(${l.id})">تعديل</button> <button class="sm danger" onclick="delLoc(${l.id})">حذف</button></td></tr>`).join('');
  state.locs = list;
  document.getElementById('locCard').innerHTML = `
    <h2>أماكن العمل (للتسجيل بالموقع)</h2>
    <p class="muted">الموظف يقدر يسجّل حضور وانصراف بس لو موقعه جوه دايرة أي مكان من دول.</p>
    ${list.length ? `<div class="tablewrap"><table><thead><tr><th>الاسم</th><th>الإحداثيات</th><th>النطاق</th><th>الحالة</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>` : '<p class="muted">لا يوجد مكان بعد. أضف مكان العمل.</p>'}
    <div class="actions" style="margin-top:10px"><button onclick="editLoc(0)">+ مكان عمل جديد</button></div>`;
}
function editLoc(id) {
  const l = id ? state.locs.find((x) => x.id === id) : { name: '', lat: '', lng: '', radius_m: 100, active: 1 };
  const bg = modal(id ? 'تعديل مكان العمل' : 'مكان عمل جديد', `
    <form id="locForm">
      <label class="f">الاسم<input name="name" required value="${esc(l.name)}"></label>
      <button type="button" class="ghost" id="useLoc">📍 استخدم موقعي الحالي (أنا واقف في مكان العمل)</button>
      <label class="f">خط العرض (lat)<input name="lat" type="number" step="any" required dir="ltr" value="${l.lat}"></label>
      <label class="f">خط الطول (lng)<input name="lng" type="number" step="any" required dir="ltr" value="${l.lng}"></label>
      <label class="f">النطاق بالمتر (افتراضي 100)<input name="radius_m" type="number" min="20" max="5000" required value="${l.radius_m}"></label>
      <label class="f" style="flex-direction:row;align-items:center;gap:8px"><input type="checkbox" name="active" ${l.active ? 'checked' : ''} style="width:auto"> شغال</label>
      <p class="muted" id="locInfo"></p>
      <div class="actions"><button type="submit">حفظ</button><button type="button" class="ghost" onclick="this.closest('.modal-bg').remove()">إلغاء</button></div>
    </form>`);
  bg.querySelector('#useLoc').onclick = () => {
    const info = bg.querySelector('#locInfo'); info.textContent = 'بنحدد موقعك...';
    navigator.geolocation.getCurrentPosition((p) => {
      bg.querySelector('[name=lat]').value = p.coords.latitude.toFixed(6);
      bg.querySelector('[name=lng]').value = p.coords.longitude.toFixed(6);
      info.textContent = 'تم. دقة الموقع حوالي ' + Math.round(p.coords.accuracy) + ' متر.';
    }, (e) => { info.textContent = 'تعذر تحديد الموقع: ' + (e.code === 1 ? 'الإذن مرفوض' : 'حاول تاني في مكان مفتوح'); }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
  };
  bg.querySelector('#locForm').onsubmit = async (ev) => {
    ev.preventDefault();
    const f = Object.fromEntries(new FormData(ev.target)); f.active = f.active === 'on';
    try { await api('/api/locations' + (id ? '/' + id : ''), id ? 'PUT' : 'POST', f); bg.remove(); toast('تم الحفظ'); drawLocations(); } catch (e) { toast(e.message, true); }
  };
}
async function delLoc(id) { if (!await appConfirm('حذف مكان العمل؟')) return; await api('/api/locations/' + id, 'DELETE'); drawLocations(); }

// ---------- المستخدمون ----------
// شاشة صلاحيات مستخدم: 9 صلاحيات + الافتراضي من الدور + سجل التغييرات
async function userPerms(id) {
  const d = await api('/api/users/' + id + '/perms');
  const cat = [
    ['edit_doc', 'تعديل مستند', 'تعديل أي مستند (فاتورة، عرض سعر، طلبية، سند) قبل الترحيل'],
    ['cancel_doc', 'إلغاء/حذف مستند', 'إلغاء مستند مُرحَّل أو حذف مسودة'],
    ['post_journal', 'ترحيل قيود', 'قيود اليومية اليدوية والترحيل'],
    ['edit_settings', 'تعديل الإعدادات', 'بيانات الشركة والضرائب والحسابات الافتراضية'],
    ['opening_balances', 'الأرصدة الافتتاحية', 'فتح وتعديل الأرصدة الافتتاحية'],
    ['payroll', 'المرتبات', 'كشوف الرواتب وصرفها'],
    ['warehouse', 'أذون المخزن', 'أذون الإضافة والصرف والمردودات'],
    ['view_cost', 'رؤية التكلفة والأرباح', 'أعمدة التكلفة والربح والقوائم المالية'],
    ['manage_users', 'إدارة المستخدمين', 'إنشاء المستخدمين وتعديل صلاحياتهم']
  ];
  const rows = cat.map(([k, label, desc]) => {
    const on = d.effective[k], def = d.defaults[k], ov = Object.prototype.hasOwnProperty.call(d.overrides, k);
    return `<tr><td><b>${label}</b><br><small class="muted">${desc}</small></td>
      <td><input type="checkbox" ${on ? 'checked' : ''} ${d.locked ? 'disabled' : ''} onchange="setPerm(${id},'${k}',this.checked)"></td>
      <td>${def ? 'مسموح' : 'ممنوع'}${ov ? ' <span class="chip">مخصّص</span>' : ''}</td></tr>`;
  }).join('');
  const audit = (d.audit || []).map((a) => `<tr><td class="num">${esc((a.ts || '').slice(0, 16).replace('T', ' '))}</td><td>${esc(a.actor || '')}</td><td>${esc(cat.find((c) => c[0] === a.perm) ? cat.find((c) => c[0] === a.perm)[1] : a.perm)}</td><td>${a.allowed === -1 ? 'رجوع للافتراضي' : (a.allowed ? 'تشغيل' : 'إيقاف')}</td></tr>`).join('');
  modal('صلاحيات: ' + esc(d.user.username), `
    <p class="muted">${d.locked ? 'الأدمن فوق كل الصلاحيات ولا يمكن تقييده.' : 'الافتراضي جاي من الدور؛ أي تغيير هنا يخص هذا المستخدم وحده.'}</p>
    <table class="grid"><thead><tr><th>الصلاحية</th><th>مسموح</th><th>افتراضي الدور</th></tr></thead><tbody>${rows}</tbody></table>
    <h4>آخر التغييرات</h4>
    <h4 style="margin:14px 0 6px">سجل تغييرات صلاحيات: ${esc(d.user ? d.user.username : '')}</h4>
    <p class="muted" style="margin:0 0 6px;font-size:12px">«غيّرها» هو الأدمن اللي عدّل صلاحيات المستخدم ده — مش صلاحيات الأدمن نفسه (صلاحيات الأدمن ثابتة ومش بتتسجل هنا).</p>
    <table class="grid"><thead><tr><th>الوقت</th><th>غيّرها</th><th>الصلاحية</th><th>القيمة</th></tr></thead><tbody>${audit || '<tr><td colspan="4" class="muted">لا توجد تغييرات</td></tr>'}</tbody></table>
    <div class="actions"><button type="button" class="ghost" onclick="this.closest('.modal-bg').remove()">إغلاق</button></div>`);
}
// محرّر صلاحيات المستخدم: الأقسام ← الشاشات جواها، والحقول الحساسة. الدور بيملّي البداية بس.
async function userAccess(id, base) {
  base = base || ('/api/users/' + id);
  const d = await api(base + '/access');
  const role = d.role;
  const roleDef = (typeof COMPANY_ROLES !== 'undefined' ? COMPANY_ROLES : []).find((r) => r.id === role);
  const sections = d.access && d.access.sections ? d.access.sections : (d.defaults.sections === null ? null : d.defaults.sections);
  const screens = d.access && d.access.screens ? d.access.screens : null;
  const fields = d.access && d.access.fields ? d.access.fields : d.defaults.fields;
  const secOn = (sid) => sections === null || sections.includes(sid);
  const scrOn = (key) => screens === null || screens.includes(key);
  const fieldOn = (f) => fields.includes(f);
  const secRows = COMPANY_SECTIONS.map(([sid, label]) => {
    const screensOf = PAGES.filter(([k, lbl, roles, hidden]) => !hidden && (COMPANY_PAGE_SECTIONS.get(k) === sid || COMPANY_PAGE_SECTIONS.get(NAV_PARENT[k]) === sid) && roles.includes(role));
    const kids = screensOf.map(([k, lbl]) => `<label class="acc-screen"><input type="checkbox" data-screen="${k}" ${scrOn(k) ? 'checked' : ''} ${secOn(sid) ? '' : 'disabled'}> ${esc(lbl)}</label>`).join('');
    return `<div class="acc-sec" data-sec="${sid}">
      <label class="acc-sec-h"><input type="checkbox" data-section="${sid}" ${secOn(sid) ? 'checked' : ''}> <b>${esc(label)}</b> <small class="muted">(${screensOf.length} شاشة)</small></label>
      <div class="acc-screens">${kids || '<span class="muted">لا توجد شاشات لهذا الدور في هذا القسم</span>'}</div>
    </div>`;
  }).join('');
  const fieldRows = d.catalog.fields.map((f) => `<label class="acc-field"><input type="checkbox" data-field="${f}" ${fieldOn(f) ? 'checked' : ''}> ${esc(d.catalog.labels[f] || f)}</label>`).join('');
  const roleOpts = (typeof COMPANY_ROLES !== 'undefined' ? COMPANY_ROLES : []).map((r) => `<option value="${r.id}" ${r.id === role ? 'selected' : ''}>${esc(r.label)}</option>`).join('');
  const bg = modal('صلاحيات: ' + esc(d.username), `
    <p class="muted" style="margin-top:0">اختار اللي المستخدم ده يشوفه. الدور بيملّي البداية بس، واللي تختاره هنا هو اللي بيسري على السيرفر — الشاشات المقفولة بترجع «غير متاح» والحقول المقفولة مش بتوصل للمستخدم أصلًا.</p>
    <label class="f" style="display:block;margin-bottom:10px">الدور <select id="accRole" style="max-width:220px">${roleOpts}</select></label>
    <div class="acc-grid">${secRows}</div>
    <h4 style="margin:14px 0 6px">الحقول الحساسة</h4>
    <div class="acc-fields">${fieldRows}</div>
    <div class="actions"><button type="button" id="accSave">حفظ الصلاحيات</button>
      <button type="button" class="ghost" id="accReset">رجوع لصلاحيات الدور</button>
      <button type="button" class="ghost" id="accAdvanced">صلاحيات الحركة (تفصيلية)</button>
      <button type="button" class="ghost" onclick="this.closest('.modal-bg').remove()">إلغاء</button></div>`, { xwide: true });
  const q = (sel) => [...bg.querySelectorAll(sel)];
  const sync = () => {
    q('[data-section]').forEach((box) => {
      const sec = box.dataset.section;
      const on = box.checked;
      bg.querySelectorAll(`.acc-sec[data-sec="${sec}"] input[data-screen]`).forEach((k) => { k.disabled = !on; if (!on) k.checked = false; });
    });
  };
  sync();
  q('[data-section]').forEach((b) => { b.onchange = sync; });
  bg.querySelector('#accRole').onchange = (ev) => {
    const def = (COMPANY_ROLES.find((r) => r.id === ev.target.value) || {});
    q('[data-section]').forEach((b) => { b.checked = def.sections === null || (def.sections || []).includes(b.dataset.section); });
    sync();
    q('[data-screen]').forEach((b) => { if (!b.disabled) b.checked = true; });
    const fdef = (d.catalog && d.catalog.role_fields && d.catalog.role_fields[ev.target.value]) || null;
    if (fdef) q('[data-field]').forEach((b) => { b.checked = fdef.includes(b.dataset.field); });
  };
  bg.querySelector('#accAdvanced').onclick = () => { bg.remove(); userPerms(id); };
  bg.querySelector('#accReset').onclick = async () => {
    try { await api(base + '/access', 'PUT', { sections: null, screens: null, fields: null }); bg.remove(); toast('رجع لصلاحيات الدور'); VIEWS.users(); }
    catch (e) { toast(e.message, true); }
  };
  bg.querySelector('#accSave').onclick = async () => {
    const picked = q('[data-section]').filter((b) => b.checked).map((b) => b.dataset.section);
    const allSecs = COMPANY_SECTIONS.map(([sid]) => sid);
    const scr = q('[data-screen]').filter((b) => b.checked && !b.disabled).map((b) => b.dataset.screen);
    const allScreens = q('[data-screen]').length;
    try {
      await api(base + '/access', 'PUT', {
        role: bg.querySelector('#accRole').value,
        sections: picked.length === allSecs.length ? null : picked,
        screens: scr.length === allScreens ? null : scr,
        fields: q('[data-field]').filter((b) => b.checked).map((b) => b.dataset.field),
        actions_v: 2,   // v737: التفضيلات دي بتشمل مفاتيح أفعال المستندات كمان
      });
      bg.remove(); toast('اتحفظت الصلاحيات'); if (base.startsWith('/api/platform')) companyUsers(currentCompanyId); else VIEWS.users();
    } catch (e) { toast(e.message, true); }
  };
}
window.userAccess = userAccess;

// مالك المنصة: سجل أخطاء الخادم
window.serverErrors = async () => {
  let rows = [];
  try { rows = await api('/api/platform/errors'); } catch (e) { toast(e.message, true); return; }
  const body = (rows || []).map((v) => `<tr><td class="num">${v.id}</td><td dir="ltr">${esc(String(v.ts || '').slice(0, 16).replace('T', ' '))}</td><td dir="ltr">${esc((v.method || '') + ' ' + (v.path || ''))}</td><td>${esc(v.message || '')}</td><td>${esc(v.username || '—')}</td><td>${esc(v.company_name || (v.company_id ? '#' + v.company_id : '—'))}</td></tr>`).join('');
  modal('أخطاء النظام (آخر ٢٠٠)', `<div class="tablewrap"><table class="grid"><thead><tr><th>#</th><th>الوقت</th><th>المسار</th><th>الخطأ</th><th>المستخدم</th><th>الشركة</th></tr></thead><tbody>${body || '<tr><td colspan="6" class="muted">لا توجد أخطاء مسجلة.</td></tr>'}</tbody></table></div>
    <div class="actions">${(rows || []).length ? '<button type="button" class="sm danger" onclick="clearServerErrors()">مسح السجل</button>' : ''}<button type="button" class="ghost" onclick="this.closest('.modal-bg').remove()">إغلاق</button></div>`, { wide: true });
};
window.clearServerErrors = async () => {
  if (!await appConfirm('تمسح سجل الأخطاء كله؟')) return;
  try { await api('/api/platform/errors/clear', 'POST', {}); toast('اتمسح'); document.querySelector('.modal-bg').remove(); platformRefresh(); } catch (e) { toast(e.message, true); }
};

// مالك المنصة: دخول شركة عميل للاطلاع، مع تسجيل الزيارة، وزرار رجوع في الشريط العلوي
window.enterCompany = async (id) => {
  if (!await appConfirm('تدخل على هذه الشركة كمدير وتطّلع على عملها؟ يُسجل الدخول باسمك ووقته.')) return;
  try {
    const r = await api('/api/platform/enter-company', 'POST', { company_id: Number(id) });
    toast('دخلت شركة ' + ((r && r.company && r.company.name) || ''));
    setTimeout(() => { location.hash = '#/acc_dash'; location.reload(); }, 600);
  } catch (e) { toast((e && e.message) || 'تعذّر الدخول إلى الشركة', true); }
};
window.leaveCompany = async () => {
  try { await api('/api/platform/leave-company', 'POST', {}); toast('رجعت لحساب المالك'); setTimeout(() => { location.hash = '#/platform'; location.reload(); }, 500); }
  catch (e) { toast((e && e.message) || 'تعذّر الرجوع', true); }
};
window.ownerVisits = async () => {
  let rows = [];
  try { rows = await api('/api/platform/owner-visits'); } catch (e) { toast(e.message, true); return; }
  const body = (rows || []).map((v) => `<tr><td class="num">${v.id}</td><td dir="ltr">${esc(v.username || '')}</td><td>${esc(v.company_name || '')} <small class="muted">#${v.company_id}</small></td><td dir="ltr">${esc(String(v.entered_at || '').slice(0, 16).replace('T', ' '))}</td><td dir="ltr">${v.left_at ? esc(String(v.left_at).slice(0, 16).replace('T', ' ')) : '<span class="pill warn">جوّه الشركة</span>'}</td></tr>`).join('');
  modal('سجل دخول المالك للشركات', `<div class="tablewrap"><table class="grid"><thead><tr><th>#</th><th>المستخدم</th><th>الشركة</th><th>دخل</th><th>خرج</th></tr></thead><tbody>${body || '<tr><td colspan="5" class="muted">لا يوجد سجل بعد.</td></tr>'}</tbody></table></div>
    <div class="actions"><button type="button" class="ghost" onclick="this.closest('.modal-bg').remove()">إغلاق</button></div>`, { wide: true });
};

// مالك المنصة: مستخدمو الشركة وصلاحياتهم من كارت الشركة
let currentCompanyId = null;
async function companyUsers(companyId) {
  currentCompanyId = companyId;
  const d = await api('/api/platform/companies/' + companyId + '/users');
  const roleName = { admin: 'مدير', hr: 'موارد بشرية', employee: 'موظف', accountant: 'محاسب', sales: 'مبيعات', storekeeper: 'أمين مخزن' };
  const rows = (d.users || []).map((u) => `<tr><td>${esc(u.username)}</td><td>${roleName[u.role] || u.role}</td>
    <td class="num">${u.has_access ? '<span class="chip">مخصّص</span>' : '<span class="muted">افتراضي الدور</span>'}</td>
    <td class="num"><button class="sm ghost" onclick="userAccess(${u.id}, '/api/platform/companies/${companyId}/users/${u.id}')">الصلاحيات</button></td></tr>`).join('');
  modal('مستخدمو: ' + esc(d.company.name), `<table class="grid"><thead><tr><th>المستخدم</th><th>الاسم</th><th>الدور</th><th>الصلاحيات</th><th></th></tr></thead>
    <tbody>${rows || '<tr><td colspan="4" class="muted">لا يوجد مستخدمون</td></tr>'}</tbody></table>
    <div class="actions"><button type="button" class="ghost" onclick="this.closest('.modal-bg').remove()">إغلاق</button></div>`, { wide: true });
}
window.companyUsers = companyUsers;

async function setPerm(id, perm, allowed) {
  try { await api('/api/users/' + id + '/perms', 'PUT', { perm, allowed }); toast('اتحفظ'); }
  catch (e) { toast(e.message, true); }
}
window.setUserBranch = async (id, v) => {
  try { await api('/api/users/' + id, 'PUT', { branch_id: v ? Number(v) : null }); toast('تم ربط المستخدم بالفرع'); }
  catch (e) { toast(e.message, true); }
};
VIEWS.users = async () => {
  await loadBasics();
  const list = await api('/api/users');
  const brs = await api('/api/acc/branches').catch(() => []); // v1070: ربط المستخدم بفرع
  const brOpts = (sel) => '<option value="">— كل الفروع —</option>' + (brs || []).filter((b) => Number(b.active)).map((b) => `<option value="${b.id}"${Number(sel) === Number(b.id) ? ' selected' : ''}>${esc(b.code)} - ${esc(b.name)}</option>`).join('');
  const roleName = { admin: 'مدير', hr: 'موارد بشرية', employee: 'موظف', accountant: 'محاسب', sales: 'مبيعات', storekeeper: 'أمين مخزن' };
  const rows = list.map((u) => `
    <tr>
      <td>${esc(u.username)}</td>
      <td><input class="inp" id="nm${u.id}" value="${esc(u.name || '')}" placeholder="الاسم" style="max-width:150px;padding:4px 6px"> <button class="sm ghost" onclick="saveUserName(${u.id})">حفظ</button></td>
      <td class="num">${roleName[u.role] || u.role}</td>
      <td>${u.employee_id ? esc(empName(u.employee_id)) : '—'}</td>
      <td><select class="inp" onchange="setUserBranch(${u.id}, this.value)" style="max-width:170px;padding:4px 6px">${brOpts(u.branch_id)}</select></td>
      <td class="num">
        <button class="sm ghost" onclick="renameUser(${u.id},'${esc(u.username)}')">تغيير الاسم</button>
        <button class="sm ghost" onclick="resetPass(${u.id},'${esc(u.username)}')">كلمة مرور جديدة</button>
        <button class="sm ghost" onclick="userAccess(${u.id})">الصلاحيات</button>
        <button class="sm danger" onclick="delUser(${u.id})">حذف</button>
      </td>
    </tr>`).join('');
  render('users', `
    <div class="card">
      <h2>مستخدم جديد</h2>
      <form class="row" id="userForm">
        <label class="f">اسم المستخدم<input name="username" required></label>
        <label class="f">كلمة المرور<input name="password" type="password" required minlength="6"></label>
        <label class="f">الصلاحية<select name="role">
          <option value="admin">مدير (كل شيء)</option>
          <option value="hr">موارد بشرية (تشغيل يومي)</option>
          <option value="employee">موظف (كشفه فقط)</option>
          <option value="accountant">محاسب (إدخال وحساب وعرض وطباعة — بدون اعتماد أو ترحيل أو سندات أو إعدادات)</option>
          <option value="sales">مبيعات (عروض الأسعار والطلبيات والعملاء — بدون تكلفة أو مخزون)</option>
          <option value="storekeeper">أمين مخزن (أذون الإضافة والصرف والكميات فقط — بدون أسعار)</option>
        </select></label>
        <label class="f">الاسم (يظهر في الترحيب)<input name="name" maxlength="80"></label>
        <label class="f">مرتبط بموظف (لو صلاحية موظف)<select name="employee_id"><option value="">—</option>${empOpts()}</select></label>
        <label class="f">الفرع<select name="branch_id">${brOpts('')}</select><small class="muted">لو اخترت فرع، المستخدم يشوف بيانات الفرع ده بس</small></label>
        <button type="submit">إضافة</button>
      </form>
    </div>
    <div class="card">
      <h2>المستخدمون</h2>
      <table class="grid"><thead><tr><th>المستخدم</th><th>الصلاحية</th><th>الموظف المرتبط</th><th>الفرع</th><th></th></tr></thead>
      <tbody>${rows}</tbody></table>
    </div>`);
  document.getElementById('userForm').onsubmit = async (ev) => {
    ev.preventDefault();
    const f = Object.fromEntries(new FormData(ev.target));
    f.employee_id = f.employee_id ? Number(f.employee_id) : null;
    f.branch_id = f.branch_id ? Number(f.branch_id) : null;
    try {
      await api('/api/users', 'POST', f);
      toast('تمت الإضافة'); VIEWS.users();
    } catch (e) { toast(e.message, true); }
  };
};

// v773: حفظ اسم العرض للمستخدم (اللي بيظهر في الترحيب)
window.saveUserName = async (id) => {
  const el = document.getElementById('nm' + id);
  if (!el) return;
  try {
    await api('/api/users/' + id, 'PUT', { name: el.value || '' });
    // تحديث بيانات الجلسة عشان الترحيب يظهر بالاسم الجديد على طول
    try { const me = await api('/api/me'); if (me) { state.me = Object.assign({}, state.me, me); if (typeof applyCoColor === 'function') applyCoColor(); } } catch (e2) { /* الترحيب هيتحدث مع أول تحميل */ }
    toast('تم حفظ الاسم');
  }
  catch (e) { toast(e.message, true); }
};

async function renameUser(id, username) {
  const n = await appPrompt('اسم المستخدم الجديد (بدل ' + username + '):', username);
  if (!n || n.trim() === username) return;
  try { await api('/api/users/' + id, 'PUT', { username: n.trim() }); toast('تم تغيير الاسم'); VIEWS.users(); }
  catch (e) { toast(e.message, true); }
}

async function resetPass(id, username) {
  const p = await appPrompt('كلمة مرور جديدة للمستخدم ' + username + ':', '', { label: 'كلمة المرور الجديدة', type: 'password' });
  if (!p || p.length < 6) return toast('كلمة المرور قصيرة', true);
  await api('/api/users/' + id, 'PUT', { password: p });
  toast('تم تغيير كلمة المرور');
}

async function delUser(id) {
  if (!await appConfirm('حذف هذا المستخدم؟')) return;
  try {
    await api('/api/users/' + id, 'DELETE');
    toast('تم الحذف'); VIEWS.users();
  } catch (e) { toast(e.message, true); }
}


// ===== مالك المنصة: إدارة الشركات =====
// v645: شاشة الاشتراك — بتظهر لما التجربة تخلص (البيانات بتفضل مقروءة، والكتابة بس هي المقفولة)
VIEWS.subscribe = async function () {
  const d = await api('/api/subscription');
  const co = d.company || {};
  const plan = d.suggested_plan || {};
  const reqDone = d.request && d.request.status;
  const priceLine = plan.is_launch ? 'سعر إطلاق (الشركة سجّلت في فترة العرض)' : 'السعر العادي';
  const plansOpts = (d.plans || []).map((p) => `<option value="${p.code}" ${p.code === plan.code ? 'selected' : ''}>${esc(p.name)} — ${Number(p.monthly).toLocaleString('en-US')} جنيه/شهر · لحد ${p.employees} موظف</option>`).join('');
  const stLbl = { new: 'مستني تواصل', contacted: 'اتواصلنا', subscribed: 'اتشترك', declined: 'مرفوض' };
  render('subscribe', `<div class="card print-area">
    <h2>${d.trial_ended ? 'خلصت فترة التجربة' : 'الاشتراك في سند فاينانس'}</h2>
    <p class="muted">بياناتك كلها محفوظة وبتفتح وتشوف وتطبع زي ما هي. الإضافة والتعديل بس هي اللي بتتوقف لحد ما الاشتراك يتفعل.</p>
    <div class="table-wrap"><table class="grid"><tbody>
      <tr><td>الشركة</td><td><b>${esc(co.name || '')}</b></td></tr>
      <tr><td>عدد الموظفين</td><td>${co.employees || 0}</td></tr>
      <tr><td>الباقة المقترحة</td><td><b>${esc(plan.name || '')}</b> (لحد ${plan.employees || 0} موظف)</td></tr>
      <tr><td>السعر الشهري</td><td><b>${Number(plan.monthly || 0).toLocaleString('en-US')} جنيه</b> — ${esc(priceLine)}</td></tr>
      <tr><td>الدفع السنوي</td><td>${Number(plan.annual || 0).toLocaleString('en-US')} جنيه (خصم 20%)</td></tr>
      <tr><td>رسوم التنفيذ</td><td>${Number(d.setup_fee || 0).toLocaleString('en-US')} جنيه مرة واحدة</td></tr>
    </tbody></table></div>
    ${reqDone ? `<div class="ok-box" style="margin-top:12px"><b>طلبك مسجل.</b> الباقة ${esc(d.request.plan_name)} بسعر ${Number(d.request.monthly).toLocaleString('en-US')} جنيه/شهر — حالته: ${esc(stLbl[d.request.status] || d.request.status)}. هنتواصل معاك على ${esc(d.request.phone || d.contact.phone || '')}.</div>` : `
    <h3 style="margin-top:16px">اطلب الاشتراك</h3>
    <form id="subForm" class="row" onsubmit="event.preventDefault();subRequest()">
      <label class="f" style="max-width:320px">الباقة<select name="plan_code">${plansOpts}</select></label>
      <label class="f" style="max-width:220px">اسم المسؤول<input name="contact_name" value="${esc(d.contact.name || '')}"></label>
      <label class="f" style="max-width:200px">رقم الموبايل<input name="phone" dir="ltr" value="${esc(d.contact.phone || '')}"></label>
      <label class="f" style="max-width:240px">البريد<input name="email" dir="ltr" value="${esc(d.contact.email || '')}"></label>
      <label class="f" style="max-width:300px">ملاحظة (اختياري)<input name="note" placeholder="مثال: عايز فاتورة باسم الشركة"></label>
      <button type="submit">اطلب الاشتراك</button>
    </form>`}
  </div>`);
};
window.subRequest = async () => {
  const f = document.getElementById('subForm'); if (!f) return;
  try {
    const r = await api('/api/subscription/request', 'POST', { plan_code: f.plan_code.value, contact_name: f.contact_name.value, phone: f.phone.value, email: f.email.value, note: f.note.value });
    toast('طلب الاشتراك اتسجل — ' + r.plan.name + ' بسعر ' + Number(r.plan.monthly).toLocaleString('en-US') + ' جنيه/شهر');
    VIEWS.subscribe();
  } catch (e) { toast(e.message || 'خطأ', true); }
};
// v789: نافذة تعديل نهاية التجربة بشكل سند (بدل prompt المتصفح)
function trialIsoToLocal(iso) {
  const d = new Date(iso);
  if (!iso || isNaN(d.getTime())) return '';
  try {
    const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(d);
    const g = (t) => (p.find((x) => x.type === t) || {}).value || '';
    const hh = g('hour') === '24' ? '00' : g('hour');
    return g('year') + '-' + g('month') + '-' + g('day') + 'T' + hh + ':' + g('minute');
  } catch (e) { return ''; }
}
function trialLabel(iso) {
  const loc = trialIsoToLocal(iso);
  return loc ? loc.replace('T', ' ') : '';
}
function editTrial(id, current) {
  const loc = trialIsoToLocal(current);
  const bg = modal('نهاية التجربة', `<form class="trial-form">
    <div class="trial-hint full" style="margin:0 0 12px;font-size:13px;color:#64748b;line-height:1.6">حدد تاريخ ووقت انتهاء التجربة المجانية. بعد الوقت ده الشركة تقدر تشوف وتطبع كل حاجة، بس ممنوع تعدّل. لو «بدون نهاية» التجربة مش هتنتهي تلقائيًا.</div>
    <label class="f full">تاريخ ووقت نهاية التجربة<input type="datetime-local" name="trial_at" value="${esc(loc)}"${loc ? '' : ' disabled'}></label>
    <label class="f full" style="flex-direction:row;align-items:center;gap:8px;margin-top:10px"><input type="checkbox" name="no_end"${loc ? '' : ' checked'} style="width:auto;margin:0"> بدون نهاية</label>
    <div class="trial-err full" style="color:#b91c1c;font-size:13px;margin:8px 0 0;display:none"></div>
    <div class="actions" style="display:flex;gap:8px;margin-top:16px"><button type="submit">حفظ</button><button type="button" class="ghost trial-cancel">إلغاء</button></div>
  </form>`);
  const form = bg.querySelector('form');
  const input = form.querySelector('[name=trial_at]');
  const noEnd = form.querySelector('[name=no_end]');
  const err = form.querySelector('.trial-err');
  const btn = form.querySelector('[type=submit]');
  const showErr = (m) => { err.textContent = m; err.style.display = 'block'; };
  noEnd.onchange = () => { input.disabled = noEnd.checked; if (!noEnd.checked) { err.style.display = 'none'; if (!input.value) input.value = loc || ''; input.focus(); } };
  form.querySelector('.trial-cancel').onclick = () => bg.remove();
  form.onsubmit = async (ev) => {
    ev.preventDefault();
    err.style.display = 'none';
    let val = '';
    if (!noEnd.checked) {
      val = String(input.value || '').trim();
      if (!val) return showErr('حدد تاريخ ووقت نهاية التجربة، أو اختر «بدون نهاية».');
      if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(val)) return showErr('صيغة التاريخ غير صحيحة — استخدم منتقي التاريخ والوقت.');
      if (isNaN(new Date(val).getTime())) return showErr('التاريخ غير صحيح.');
    }
    if (btn.disabled) return;
    btn.disabled = true;
    try {
      const r = await api('/api/platform/companies/' + id, 'PUT', { trial_end: val });
      bg.remove();
      toast(r.trial_ends_at ? 'اتحفظت نهاية التجربة: ' + trialLabel(r.trial_ends_at) : 'اتحفظ: التجربة بدون نهاية');
      platformRefresh().catch((e) => toast(e.message, true));
    } catch (e) { btn.disabled = false; showErr(e.message || 'تعذر الحفظ'); }
  };
}
window.editTrial = editTrial;

function companySectionsEditor(company) {
  const selected = new Set(company.enabled_sections ?? COMPANY_SECTIONS.map(([id]) => id));
  const bg = modal('الأقسام: ' + esc(company.name), `<form data-own-submit class="company-sections-form">
    <div class="company-sections-grid">${COMPANY_SECTIONS.map(([id, name]) => `<label><input type="checkbox" name="section" value="${id}"${selected.has(id) ? ' checked' : ''}> ${esc(name)}</label>`).join('')}</div>
    <div class="actions"><button type="submit">حفظ الأقسام</button> <button type="button" class="ghost co-sections-cancel">إلغاء</button></div>
  </form>`, { wide: true });
  const form = bg.querySelector('form');
  const button = form.querySelector('[type=submit]');
  form.querySelector('.co-sections-cancel').onclick = () => bg.remove();
  form.onsubmit = async (ev) => {
    ev.preventDefault();
    if (button.disabled) return;
    button.disabled = true;
    try {
      await api('/api/platform/companies/' + company.id + '/sections', 'PUT', { enabled_sections: new FormData(form).getAll('section') });
    } catch (e) { button.disabled = false; toast(e.message, true); return; }
    bg.remove();
    toast('اتحفظت أقسام الشركة');
    platformRefresh().catch((e) => toast(e.message, true));
  };
}


// ===== v853/v857: تصميم جديد لشاشة شركات مالك المنصة (معاينة) =====
window.platformRefresh = function () {
  const key = (String(location.hash).match(/#\/([a-z0-9_]+)/) || [])[1];
  const fn = (key && VIEWS[key]) ? VIEWS[key] : VIEWS.platform;
  return Promise.resolve(fn()).catch((e) => toast(e.message, true));
};
VIEWS.platform = async function () {
  const [list, reqs, subs] = await Promise.all([
    api('/api/platform/companies'),
    api('/api/platform/requests').catch(() => []),
    api('/api/platform/subscriptions').catch(() => []),
  ]);
  const pending = (reqs || []).filter((r) => r.status === 'pending');
  const newSubs = (subs || []).filter((x) => x.status === 'new');
  const panel = state.pvPanel === undefined ? (pending.length ? 'reqs' : '') : state.pvPanel;
  const q = String(state.coSearch || '').trim().toLowerCase();
  const shown = q ? list.filter((c) => (c.name + ' ' + (c.email || '') + ' ' + (c.phone || '') + ' #' + c.id).toLowerCase().includes(q)) : list;
  const statusOf = (c) => {
    if (!Number(c.active)) return '<span class="pill">موقوفة</span>';
    const t = c.trial_ends_at ? Date.parse(c.trial_ends_at) : 0;
    if (t && t < Date.now()) return '<span class="pill warn">التجربة خلصت</span>';
    return '<span class="pill ok">نشطة</span>';
  };
  const coDate = (iso) => {
    const d = new Date(iso); if (isNaN(d.getTime())) return '';
    const M = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
    return d.getDate() + ' ' + M[d.getMonth()] + ' ' + d.getFullYear();
  };
  const trialOf = (c) => c.trial_ends_at
    ? (Date.parse(c.trial_ends_at) < Date.now() ? 'انتهت ' + esc(coDate(c.trial_ends_at)) : 'تجربة لحد ' + esc(coDate(c.trial_ends_at)))
    : '<span class="muted">بدون نهاية</span>';
  const rows = shown.map((c) => `<tr>
    <td class="co-name"><b>${esc(c.name)}</b>${(c.email || c.phone) ? `<div class="co-contact-wrap"><button type="button" class="linkbtn co-contact-btn" data-co-contact="${c.id}">التواصل</button><div class="co-contact" id="coContact${c.id}" hidden>${c.email ? `<div dir="ltr">${esc(c.email)}</div>` : ''}${c.phone ? `<div dir="ltr">${esc(c.phone)}</div>` : ''}</div></div>` : ''}</td>
    <td>${statusOf(c)}</td>
    <td class="num">${c.users || 0}</td>
    <td class="co-trial">${trialOf(c)}</td>
    <td class="co-actions-cell">
      <button class="sm" data-enter-company="${c.id}">دخول</button>
      <button class="ghost sm" onclick="toggleCompany(${c.id}, ${c.active ? 0 : 1})">${c.active ? 'إيقاف' : 'تفعيل'}</button>
      <button class="ghost sm" onclick="editTrial(${c.id}, '${esc(String(c.trial_ends_at || ''))}')">التجربة</button>
      ${state.me.role === 'platform' ? `<button type="button" class="ghost sm" data-company-sections="${c.id}">الأقسام</button>` : ''}
      ${state.me.role === 'platform' ? `<button type="button" class="ghost sm" data-company-users="${c.id}">المستخدمون</button>` : ''}
      ${c.unverified_users ? `<button class="sm" onclick="platformVerifyEmail(${c.id})">تأكيد الإيميل</button>` : ''}
      <button class="sm danger" onclick="deleteCompany(${c.id})">حذف</button>
    </td></tr>`).join('');
  // v861: كارت مختصر للموبايل — سطرين وزراير صغيرة، بدل صفوف التسميات الطويلة
  const cards = shown.map((c) => `<div class="co-card">
    <div class="co-card-top"><b>${esc(c.name)}</b>${statusOf(c)}</div>
    <div class="co-card-meta">${c.users || 0} مستخدم · ${trialOf(c)}</div>
    ${(c.email || c.phone) ? `<div class="co-contact" id="coContactM${c.id}" hidden>${c.email ? `<div dir="ltr">${esc(c.email)}</div>` : ''}${c.phone ? `<div dir="ltr">${esc(c.phone)}</div>` : ''}</div>` : ''}
    <div class="co-card-btns">
      <button class="sm" data-enter-company="${c.id}">دخول</button>
      <button class="ghost sm" onclick="toggleCompany(${c.id}, ${c.active ? 0 : 1})">${c.active ? 'إيقاف' : 'تفعيل'}</button>
      <button class="ghost sm" onclick="editTrial(${c.id}, '${esc(String(c.trial_ends_at || ''))}')">التجربة</button>
    </div>
    <div class="co-card-links">
      ${state.me.role === 'platform' ? `<button type="button" class="linkbtn" data-company-users="${c.id}">المستخدمون</button><span class="dot">·</span>` : ''}
      ${state.me.role === 'platform' ? `<button type="button" class="linkbtn" data-company-sections="${c.id}">الأقسام</button><span class="dot">·</span>` : ''}
      ${c.unverified_users ? `<button class="linkbtn" onclick="platformVerifyEmail(${c.id})">تأكيد الإيميل</button><span class="dot">·</span>` : ''}
      ${(c.email || c.phone) ? `<button type="button" class="linkbtn co-contact-btn" data-co-contact="${c.id}">التواصل</button><span class="dot">·</span>` : ''}
      <button class="linkbtn danger" onclick="deleteCompany(${c.id})">حذف</button>
    </div></div>`).join('');
  const subLbl = { new: 'مستني تواصل', contacted: 'اتواصلنا', subscribed: 'اتشترك', declined: 'مرفوض' };
  const reqRows = (reqs || []).map((r) => `<tr>
    <td>${esc(r.company_name)}<div class="muted" style="font-size:12px">${esc(r.contact_name || '')}</div></td>
    <td dir="ltr">${esc(r.email || '')}<div class="muted" dir="ltr" style="font-size:12px">${esc(r.phone || '')}</div></td>
    <td>${esc(String(r.created_at || '').slice(0, 10))}</td>
    <td>${r.status === 'pending' ? '<span class="pill warn">مستني</span>' : r.status === 'approved' ? '<span class="pill ok">اتوافق</span>' : '<span class="pill">مرفوض</span>'}${r.note ? '<div class="muted" style="font-size:12px">' + esc(r.note) + '</div>' : ''}</td>
    <td class="co-actions-cell">${r.status === 'pending' ? `<button class="sm" onclick="approveReq(${r.id})">موافقة</button> <button class="sm danger" onclick="rejectReq(${r.id})">رفض</button>` : (r.company_id ? '<span class="muted">شركة #' + r.company_id + '</span>' : '')}</td></tr>`).join('');
  const subRows = (subs || []).map((x) => `<tr>
    <td>${esc(x.company_name || '')} <small class="muted">#${x.company_id || ''}</small></td>
    <td>${esc(x.plan_name || '')}${Number(x.launch_locked) ? ' <span class="pill ok">سعر إطلاق</span>' : ''}</td>
    <td class="num">${Number(x.monthly || 0).toLocaleString('en-US')} / ${Number(x.annual || 0).toLocaleString('en-US')}</td>
    <td dir="ltr">${esc(x.phone || '')}<div class="muted" dir="ltr" style="font-size:12px">${esc(x.email || '')}</div></td>
    <td>${esc(subLbl[x.status] || x.status || '')}</td>
    <td class="co-actions-cell"><button class="ghost sm" onclick="subStatus(${x.id},'contacted')">اتواصلنا</button> <button class="sm" onclick="subStatus(${x.id},'subscribed')">اتشترك</button></td></tr>`).join('');
  const newForm = `<div class="pv-panel"><form id="coForm" class="row" data-own-submit>
      <label class="f">اسم الشركة<input name="name" required></label>
      <label class="f">اسم مستخدم مدير الشركة (إنجليزي)<input name="admin_username" required pattern="[A-Za-z0-9_.@+&#92;-]{3,80}" dir="ltr" autocapitalize="none" spellcheck="false"></label>
      <label class="f">كلمة المرور (اختيارية)<input name="password" type="password" minlength="8" maxlength="72" autocomplete="new-password" placeholder="سيبها فاضية والبرنامج يولّدها"></label>
      <label class="f">نهاية التجربة<input name="trial_end" type="date"></label>
      <div class="f" style="flex:1 1 100%"><span style="display:block;margin-bottom:6px">أقسام الشركة (كلها مفعّلة — شيل اللي مش عايزه)</span>
        <div class="company-sections-grid">${COMPANY_SECTIONS.map(([id, label]) => `<label><input type="checkbox" name="section" value="${id}" checked> ${esc(label)}</label>`).join('')}</div></div>
      <button type="submit">إنشاء الشركة</button>
    </form><div id="coResult"></div></div>`;
  const panelHtml = panel === 'new' ? newForm
    : panel === 'reqs' ? `<div class="pv-panel">${(reqs || []).length ? `<div class="tablewrap"><table class="grid"><thead><tr><th>الشركة</th><th>التواصل</th><th>الطلب</th><th>الحالة</th><th>إجراءات</th></tr></thead><tbody>${reqRows}</tbody></table></div>` : '<p class="muted">لا توجد طلبات شركات جديدة.</p>'}</div>`
    : panel === 'subs' ? `<div class="pv-panel">${(subs || []).length ? `<div class="tablewrap"><table class="grid"><thead><tr><th>الشركة</th><th>الباقة</th><th class="num">شهري / سنوي</th><th>التواصل</th><th>الحالة</th><th>إجراءات</th></tr></thead><tbody>${subRows}</tbody></table></div>` : '<p class="muted">لا توجد طلبات اشتراك لحد الآن.</p>'}</div>`
    : '';
  render('platform', `<div class="card">
    <div class="co-top">
      <h2 style="margin:0">الشركات (${shown.length}${q ? ' من ' + list.length : ''})</h2>
      <input id="coSearchInp" class="co-search" placeholder="ابحث باسم الشركة أو الإيميل أو الرقم" value="${esc(state.coSearch || '')}">
    </div>
    <div class="pv-bar">
      <button class="sm" data-pv="new">＋ شركة جديدة</button>
      <button class="ghost sm${pending.length ? ' pv-alert' : ''}" data-pv="reqs">طلبات شركات (${pending.length})</button>
      <button class="ghost sm${newSubs.length ? ' pv-alert' : ''}" data-pv="subs">اشتراكات (${newSubs.length})</button>
      <span class="pv-links">
        <button class="ghost sm" type="button" onclick="serverErrors()">الأخطاء</button>
        <button class="ghost sm" type="button" onclick="ownerVisits()">سجل الدخول</button>
      </span>
    </div>
    ${panelHtml}
    ${shown.length ? `<div class="co-desktop"><div class="tablewrap"><table class="grid co-table"><thead><tr>
      <th>الشركة</th><th>الحالة</th><th class="num">المستخدمون</th><th>التجربة / الاشتراك</th><th>إجراءات</th>
    </tr></thead><tbody>${rows}</tbody></table></div></div>
    <div class="co-mobile">${cards}</div>` : '<p class="muted">مفيش شركات مطابقة.</p>'}
    <p class="muted" style="font-size:12.5px;margin-top:10px">بيانات كل شركة معزولة تمامًا — من هنا بتشوف الأسماء والأرقام بس، مش بيانات الشركة.</p>
  </div>`);
  const inp = document.getElementById('coSearchInp');
  if (inp) inp.oninput = () => { state.coSearch = inp.value; clearTimeout(window.__coT); window.__coT = setTimeout(() => VIEWS.platform().catch(() => {}), 250); };
  for (const b of document.querySelectorAll('[data-pv]')) b.onclick = () => { state.pvPanel = (state.pvPanel === b.dataset.pv) ? '' : b.dataset.pv; platformRefresh(); };
  for (const b of document.querySelectorAll('[data-enter-company]')) b.onclick = () => enterCompany(Number(b.dataset.enterCompany));
  for (const b of document.querySelectorAll('[data-company-sections]')) {
    b.onclick = () => { const c = list.find((x) => String(x.id) === b.dataset.companySections); if (c) companySectionsEditor(c); };
  }
  for (const b of document.querySelectorAll('[data-company-users]')) b.onclick = () => companyUsers(Number(b.dataset.companyUsers));
  // v864: بيانات التواصل تظهر بالضغط بس
  for (const b of document.querySelectorAll('.co-contact-btn')) {
    b.onclick = () => {
      const host = b.closest('.co-card') || b.closest('tr') || document;
      const box = host.querySelector('.co-contact');
      if (!box) return;
      box.hidden = !box.hidden;
      b.textContent = box.hidden ? 'التواصل' : 'إخفاء';
    };
  }
  const form = document.getElementById('coForm');
  if (form) {
    const submit = form.querySelector('button[type="submit"]');
    form.onsubmit = async (ev) => {
      ev.preventDefault();
      if (submit.disabled) return;
      const fd = new FormData(form);
      const f = Object.fromEntries(fd);
      if (!f.password) delete f.password;
      f.enabled_sections = fd.getAll('section');
      submit.disabled = true;
      try {
        const r = await api('/api/platform/companies', 'POST', f);
        form.reset(); form.hidden = true; form.style.display = 'none';
        const result = document.getElementById('coResult');
        result.innerHTML = `<div class="card" style="border-color:#12868f"><b>تم إنشاء الشركة.</b> المستخدم: <code>${esc(r.admin_username)}</code>
          ${r.password ? '<label class="f">كلمة المرور (تظهر هنا مرة واحدة)<input class="co-generated-password" dir="ltr" readonly autocomplete="off"></label><button type="button" class="sm co-copy-password">نسخ كلمة المرور</button>' : ''}
          <button type="button" class="ghost sm co-dismiss">تم</button></div>`;
        if (r.password) {
          const pinp = result.querySelector('.co-generated-password');
          const copy = result.querySelector('.co-copy-password');
          pinp.value = r.password; delete r.password;
          copy.onclick = async () => { try { await navigator.clipboard.writeText(pinp.value); copy.textContent = 'اتنسخت'; } catch { pinp.focus(); pinp.select(); toast('كلمة المرور متحددة. انسخها من الخانة.', true); } };
          pinp.focus(); pinp.select();
        }
        result.querySelector('.co-dismiss').onclick = () => { state.pvPanel = ''; platformRefresh(); };
      } catch (e) { submit.disabled = false; toast(e.message, true); }
    };
  }
};

VIEWS.platform_old = async function () {
  state.settings = state.settings || {};
  const [list, reqs, subs] = await Promise.all([api('/api/platform/companies'), api('/api/platform/requests'), api('/api/platform/subscriptions').catch(() => [])]);
  const pending = reqs.filter((r) => r.status === 'pending');
  const reqRows = reqs.map((r) => `<tr>
    <td>${r.id}</td><td>${esc(r.company_name)}</td><td>${esc(r.contact_name)}</td>
    <td dir="ltr">${esc(r.email)}</td><td dir="ltr">${esc(r.phone)}</td>
    <td>${esc(String(r.created_at || '').slice(0, 16).replace('T', ' '))}</td>
    <td>${r.status === 'pending' ? '<span class="pill warn">مستني</span>' : r.status === 'approved' ? '<span class="pill ok">اتوافق</span>' : '<span class="pill">مرفوض</span>'}${r.note ? '<div class="muted" style="font-size:12px">' + esc(r.note) + '</div>' : ''}</td>
    <td>${r.status === 'pending' ? `<button class="sm" onclick="approveReq(${r.id})">موافقة</button> <button class="sm danger" onclick="rejectReq(${r.id})">رفض</button>` : (r.company_id ? 'شركة #' + r.company_id : '')}</td></tr>`).join('');
  const rows = list.map((c) => `<div class="co-item">
    <div class="co-head"><b>${esc(c.name)}</b>${c.active ? '<span class="pill ok">نشطة</span>' : '<span class="pill">موقوفة</span>'}</div>
    <div class="co-meta"><span>#${c.id} · ${esc(c.schema_name)}</span><span dir="ltr">${esc(c.email || '—')}</span><span dir="ltr">${esc(c.phone || 'بدون رقم')}</span>${c.signup_ip ? `<span dir="ltr" title="IP وقت التسجيل">IP: ${esc(c.signup_ip)}</span>` : '<span class="muted">IP غير مسجل</span>'}${c.signup_ua ? `<span dir="ltr" title="${esc(c.signup_ua)}">جهاز: ${esc(c.signup_ua.slice(0, 42))}${c.signup_ua.length > 42 ? '…' : ''}</span>` : ''}<span>موظفون ${c.employees}</span><span>مستخدمون ${c.users}</span><span>أُنشئت ${esc((c.created_at || '').slice(0, 10))}</span></div>
    <div class="co-actions">
      ${c.unverified_users ? `<button class="sm" onclick="platformVerifyEmail(${c.id})" title="يفتح الحساب من غير كود">تأكيد الإيميل (${c.unverified_users} حساب مقفول)</button>` : '<span class="muted" style="align-self:center">الإيميل مؤكد ✓</span>'}
      <button class="ghost sm" onclick="toggleCompany(${c.id}, ${c.active ? 0 : 1})">${c.active ? 'إيقاف' : 'تفعيل'}</button>
      <button class="ghost sm" onclick="editTrial(${c.id}, '${esc(String(c.trial_ends_at || ''))}')">${c.trial_ends_at ? 'تجربة لحد ' + esc(trialLabel(c.trial_ends_at)) : 'بدون نهاية تجربة'} — تعديل</button>
      ${state.me.role === 'platform' ? `<button type="button" class="ghost sm" data-company-sections="${c.id}">الأقسام (${c.enabled_sections?.length ?? COMPANY_SECTIONS.length}/${COMPANY_SECTIONS.length})</button> <button type="button" class="ghost sm" data-company-users="${c.id}">المستخدمون</button> <button type="button" class="sm" data-enter-company="${c.id}">دخول كشركة</button>` : ''}
      <button class="sm danger" onclick="deleteCompany(${c.id})">حذف الشركة</button>
    </div></div>`).join('');
  const subLbl = { new: 'مستني تواصل', contacted: 'اتواصلنا', subscribed: 'اتشترك', declined: 'مرفوض' };
  const subRows = (subs || []).map((x) => `<tr>
    <td>${x.id}</td><td>${esc(x.company_name || '')} <small class="muted">#${x.company_id || ''}</small></td>
    <td>${esc(x.plan_name || '')}${Number(x.launch_locked) ? ' <span class="pill ok">سعر إطلاق</span>' : ''}</td>
    <td class="num">${Number(x.monthly || 0).toLocaleString('en-US')}</td>
    <td class="num">${Number(x.annual || 0).toLocaleString('en-US')}</td>
    <td>${esc(x.employees == null ? '' : x.employees)}</td>
    <td dir="ltr">${esc(x.phone || '')}<div class="muted" style="font-size:12px">${esc(x.email || '')}</div></td>
    <td>${esc(String(x.created_at || '').slice(0, 16).replace('T', ' '))}</td>
    <td>${esc(subLbl[x.status] || x.status || '')}</td>
    <td class="no-print"><button class="sm ghost" onclick="subStatus(${x.id},'contacted')">اتواصلنا</button> <button class="sm" onclick="subStatus(${x.id},'subscribed')">اتشترك</button></td></tr>`).join('');
  render('platform_old', `
    <div class="card"><h2>طلبات الاشتراك (${(subs || []).filter((x) => x.status === 'new').length} جديد)</h2>
      <p class="muted" style="font-size:13px">طلبات جاية من جوه البرنامج بعد ما التجربة تخلص، بالسعر المسجّل للشركة (سعر الإطلاق لو سجّلت في فترة العرض).</p>
      ${(subs || []).length ? `<div class="tablewrap"><table class="grid"><thead><tr><th>#</th><th>الشركة</th><th>الباقة</th><th class="num">شهري</th><th class="num">سنوي</th><th>موظفين</th><th>التواصل</th><th>الطلب</th><th>الحالة</th><th></th></tr></thead><tbody>${subRows}</tbody></table></div>` : '<p class="muted">لا توجد طلبات اشتراك لحد الآن.</p>'}
    </div>
    <div class="card"><h2>طلبات شركات جديدة (${pending.length})</h2>
      <p class="muted" style="font-size:13px">الطلب بيفضل مستني لحد ما توافق. الموافقة بتجهّز الشركة بمستخدمها الأول بنفس كلمة المرور اللي اختارها صاحب الطلب.</p>
      ${reqs.length ? `<div class="tablewrap"><table class="grid"><thead><tr><th>#</th><th>الشركة</th><th>المسؤول</th><th>البريد</th><th>الهاتف</th><th>الطلب</th><th>الحالة</th><th></th></tr></thead><tbody>${reqRows}</tbody></table></div>` : '<p class="muted">لا توجد طلبات بعد.</p>'}
    </div>
    <div class="card"><h2>الشركات (${list.length})</h2>
      <div class="co-list">${rows || '<p class="muted">لا توجد شركات.</p>'}</div>
      <p class="muted">بيانات كل شركة معزولة تمامًا عن الأخرى. لا يمكنك من هنا الاطلاع على بيانات الشركات.</p>
    </div>
    ${state.me.role === 'platform' ? `<div class="card"><h2>أخطاء النظام</h2><p class="muted" style="font-size:13px">كل خطأ 500 بيحصل في البرنامج بيتسجل هنا: وقته، المسار، نص الخطأ، المستخدم والشركة.</p><button class="sm ghost" type="button" onclick="serverErrors()">عرض الأخطاء</button></div>` : ''}
    ${state.me.role === 'platform' ? `<div class="card"><h2>سجل دخول المالك للشركات</h2><p class="muted" style="font-size:13px">كل مرة تدخل شركة عميل بتتسجل هنا: مين دخل، أنهي شركة، وإمتى.</p><button class="sm ghost" type="button" onclick="ownerVisits()">عرض السجل</button></div>` : ''}
    <div class="card"><h2>إضافة شركة جديدة</h2>
      <form id="coForm" class="row" data-own-submit>
        <label class="f">اسم الشركة<input name="name" required></label>
        <label class="f">اسم مستخدم مدير الشركة (إنجليزي)<input name="admin_username" required pattern="[A-Za-z0-9_.@+&#92;-]{3,80}" dir="ltr" autocapitalize="none" spellcheck="false"></label>
        <label class="f">كلمة المرور (اختيارية)<input name="password" type="password" minlength="8" maxlength="72" autocomplete="new-password" placeholder="سيبها فاضية والبرنامج يولّدها"></label>
        <label class="f">نهاية التجربة<input name="trial_end" type="date"></label>
        <div class="f" style="flex:1 1 100%">
          <span style="display:block;margin-bottom:6px">أقسام الشركة (كلها مفعّلة — شيل اللي مش عايزه)</span>
          <div class="company-sections-grid">${COMPANY_SECTIONS.map(([id, label]) => `<label><input type="checkbox" name="section" value="${id}" checked> ${esc(label)}</label>`).join('')}</div>
        </div>
        <button type="submit">إنشاء الشركة</button>
      </form>
      <div id="coResult"></div>
    </div>
`);
  for (const button of document.querySelectorAll('[data-company-users]')) button.onclick = () => companyUsers(Number(button.dataset.companyUsers));
  for (const button of document.querySelectorAll('[data-enter-company]')) button.onclick = () => enterCompany(Number(button.dataset.enterCompany));
  for (const button of document.querySelectorAll('[data-company-sections]')) {
    button.onclick = () => { const c = list.find((x) => String(x.id) === button.dataset.companySections); if (c) companySectionsEditor(c); };
  }
  const form = document.getElementById('coForm');
  const submit = form.querySelector('button[type="submit"]');
  form.onsubmit = async (ev) => {
    ev.preventDefault();
    if (submit.disabled) return;
    const fd = new FormData(form);
    const f = Object.fromEntries(fd);
    if (!f.password) delete f.password;
    f.enabled_sections = fd.getAll('section');
    submit.disabled = true;
    try {
      const r = await api('/api/platform/companies', 'POST', f);
      form.reset();
      form.hidden = true;
      form.style.display = 'none';
      const result = document.getElementById('coResult');
      result.innerHTML = `<div class="card" style="border-color:#12868f"><b>تم إنشاء الشركة.</b> المستخدم: <code>${esc(r.admin_username)}</code>
        ${r.password ? '<label class="f">كلمة المرور (تظهر هنا مرة واحدة)<input class="co-generated-password" dir="ltr" readonly autocomplete="off"></label><button type="button" class="sm co-copy-password">نسخ كلمة المرور</button>' : ''}
        <button type="button" class="ghost sm co-dismiss">تم</button></div>`;
      if (r.password) {
        const inp = result.querySelector('.co-generated-password');
        const copy = result.querySelector('.co-copy-password');
        inp.value = r.password;
        delete r.password;
        copy.onclick = async () => {
          try { await navigator.clipboard.writeText(inp.value); copy.textContent = 'اتنسخت'; }
          catch { inp.focus(); inp.select(); toast('كلمة المرور متحددة. انسخها من الخانة.', true); }
        };
        inp.focus();
        inp.select();
      }
      result.querySelector('.co-dismiss').onclick = () => { result.replaceChildren(); form.hidden = false; form.style.display = ''; submit.disabled = false; platformRefresh().catch((e) => toast(e.message, true)); };
    } catch (e) { submit.disabled = false; toast(e.message, true); }
  };
};

window.subStatus = async (id, status) => {
  try { await api('/api/platform/subscriptions/' + id + '/status', 'POST', { status }); toast('اتحدّثت الحالة'); platformRefresh(); }
  catch (e) { toast(e.message || 'خطأ', true); }
};
async function approveReq(id) {
  if (!await appConfirm('الموافقة على الطلب رقم ' + id + '؟ هتتعمل شركة جديدة بمستخدمها الأول.')) return;
  try { const r = await api('/api/platform/requests/' + id + '/approve', 'POST', {}); toast('اتوافقت — الشركة #' + r.company_id + ' جاهزة'); platformRefresh(); }
  catch (e) { toast(e.message, true); }
}
async function rejectReq(id) {
  const note = await appPrompt('سبب الرفض (اختياري، بيظهر لصاحب الطلب لما يحاول يدخل):') || '';
  try { await api('/api/platform/requests/' + id + '/reject', 'POST', { note }); toast('الطلب اترفض'); platformRefresh(); }
  catch (e) { toast(e.message, true); }
}

async function toggleCompany(id, active) {
  if (!active && !await appConfirm('إيقاف هذه الشركة؟ لن يستطيع مستخدموها الدخول (تبقى البيانات محفوظة).')) return;
  await api('/api/platform/companies/' + id, 'PUT', { active: !!active });
  platformRefresh();
}

// ===== تغيير كلمة المرور للحساب الحالي (مالك المنصة) =====
VIEWS.account = async function () {
  render('account', `
    <div class="card" style="max-width:560px">
      <h2>تغيير كلمة المرور</h2>
      <p class="muted">اكتب كلمة المرور الحالية، وبعدها الجديدة مرتين. الحد الأدنى 8 حروف.</p>
      <form id="pwForm">
        <label class="f">كلمة المرور الحالية<input type="password" name="current" required autocomplete="current-password"></label>
        <label class="f">كلمة المرور الجديدة<input type="password" name="next" required minlength="8" autocomplete="new-password"></label>
        <label class="f">تأكيد كلمة المرور الجديدة<input type="password" name="confirm" required minlength="8" autocomplete="new-password"></label>
        <button type="submit">حفظ كلمة المرور</button>
      </form>
      <div id="pwMsg"></div>
    </div>`);
  const msg = (t) => { document.getElementById('pwMsg').innerHTML = '<div class="card" style="border-color:' + (t.ok ? '#12868f' : '#c62828') + '"><b>' + esc(t.text) + '</b></div>'; };
  document.getElementById('pwForm').onsubmit = async (ev) => {
    ev.preventDefault();
    const f = Object.fromEntries(new FormData(ev.target));
    document.getElementById('pwMsg').innerHTML = '';
    if (f.next !== f.confirm) return msg({ text: 'كلمتا المرور الجديدتان غير متطابقتين.' });
    if (f.next.length < 8) return msg({ text: 'كلمة المرور الجديدة قصيرة — 8 حروف على الأقل.' });
    if (f.next === f.current) return msg({ text: 'كلمة المرور الجديدة لازم تختلف عن القديمة.' });
    try {
      await api('/api/me/password', 'POST', { current: f.current, next: f.next });
      ev.target.reset();
      msg({ ok: true, text: 'تم تغيير كلمة المرور. استخدم الجديدة من المرة الجاية.' });
    } catch (e) { msg({ text: e.message }); }
  };
};

// ===== حذف شركة نهائيًا: أرقامها، تأكيد باسمها، والسيرفر بياخد نسخة كاملة الأول =====
async function deleteCompany(id) {
  let s;
  try { s = await api('/api/platform/companies/' + id + '/summary'); } catch (e) { return toast(e.message, true); }
  const num = (v) => (v === null || v === undefined ? '—' : v);
  const blockers = s.blocked || [];
  if (blockers.length) {
    return modal('حذف شركة نهائيًا', `
      <p class="neg" style="margin:0 0 8px"><b>مش هينفع تتحذف.</b> فيها ${esc(blockers.join(' و'))}.</p>
      <p class="delnote">الحذف مقصور على الشركات التجريبية اللي مفيهاش ناس شغالة ولا مستخدمين غير حساب التسجيل. «${esc(s.name)}» فيها بيانات ناس شغالين، فبتفضل زي ما هي.</p>
      <div class="actions"><button class="ghost" onclick="this.closest('.modal-bg').remove()">تمام</button></div>`);
  }
  modal('حذف شركة نهائيًا', `
    <p class="neg" style="margin:0 0 6px"><b>ده حذف نهائي.</b> الشركة بكل بياناتها بتتشال من قاعدة البيانات، ولا يوجد زرار بيرجّعها.</p>
    <p class="delnote" style="margin:0 0 6px"><b>${esc(s.name)}</b> (#${s.id} · ${esc(s.schema)}) · ${s.active ? 'نشطة' : 'موقوفة'} · أُنشئت ${esc(String(s.created_at || '').slice(0, 10))}</p>
    <table class="grid" style="margin:0 0 6px">
      <tbody>
        <tr><td>فواتير مرحّلة</td><td class="num">${num(s.invoices)}</td></tr>
        <tr><td>سندات قبض وصرف</td><td class="num">${num(s.vouchers)}</td></tr>
        <tr><td>قيود يومية</td><td class="num">${num(s.journals)}</td></tr>
        <tr><td>حركات مخزون</td><td class="num">${num(s.stock_moves)}</td></tr>
      </tbody>
    </table>
    <p class="delnote" style="margin:0 0 8px">ومعاهم: مدفوعات ${num(s.payments)} · عملاء وموردون ${num(s.parties)} · موظفون ${num(s.employees)} · مستخدمون ${num(s.users)}</p>
    <p class="delnote" style="margin:0 0 8px"><b>قبل الحذف بياخد نسخة كاملة من الشركة</b> على السيرفر، ولو النسخة فشلت مفيش حذف.</p>
    <label class="f">اكتب اسم الشركة للتأكيد<input id="delConfirm" autocomplete="off" placeholder="${esc(s.name)}"></label>
    <div class="actions"><button class="danger" onclick="doDeleteCompany(${id})">حذف نهائي</button><button class="ghost" onclick="this.closest('.modal-bg').remove()">إلغاء</button></div>`);
}
window.deleteCompany = deleteCompany;

async function doDeleteCompany(id) {
  const v = ((document.getElementById('delConfirm') || {}).value || '').trim();
  if (!v) return toast('اكتب اسم الشركة الأول', true);
  const btns = document.querySelectorAll('.modal .actions button');
  if (btns[0]) { btns[0].disabled = true; btns[0].textContent = 'بياخد نسخة وبيحذف…'; }
  try {
    const r = await api('/api/platform/companies/' + id + '/delete', 'POST', { confirm: v });
    document.querySelectorAll('.modal-bg').forEach((m) => m.remove());
    toast('اتحذفت «' + r.deleted.name + '» · النسخة اتحفظت على السيرفر (' + Math.round(((r.backup || {}).size || 0) / 1024) + ' كيلو)');
    platformRefresh();
  } catch (e) {
    if (btns[0]) { btns[0].disabled = false; btns[0].textContent = 'حذف نهائي'; }
    toast(e.message, true);
  }
}
window.doDeleteCompany = doDeleteCompany;

// ===== v833: شاشة تأكيد الإيميل =====
VIEWS.verify = async function () {
  const me = state.me || {};
  // v936: الكود مش إجباري دلوقتي — الشاشة بتفضل موجودة ومحدش بيتقفل بره البرنامج
  const req = me.code_required !== false;
  const head = req ? 'أكد بريدك الإلكتروني' : 'تأكيد بريدك الإلكتروني (اختياري)';
  const lead = req
    ? 'بعتنالك كود ٦ أرقام على <b dir="ltr">' + esc(me.username || '') + '</b>. اكتبه تحت عشان تفتح حسابك.'
    : 'بعتنالك كود ٦ أرقام على <b dir="ltr">' + esc(me.username || '') + '</b>. اكتبه تحت لو عايز تأكد بريدك — مش إجباري، وتقدر تكمل في البرنامج.';
  render('verify', `<div class="card" style="max-width:520px;margin:24px auto">
    <h2>${head}</h2>
    <p class="muted" style="margin:0 0 14px;font-size:15px">${lead}</p>
    <form id="vForm" onsubmit="event.preventDefault();verifyConfirm()">
      <label class="f">الكود<input id="vCode" dir="ltr" inputmode="numeric" maxlength="6" placeholder="000000" style="font-size:24px;letter-spacing:8px;text-align:center"></label>
      <p class="muted" style="margin:6px 0 0;font-size:13px">لو مش لاقي الكود، بص في مجلد الرسائل غير المرغوب فيها (Spam).</p>
      <div class="row" style="margin-top:10px;gap:8px">
        <button type="submit">تأكيد</button>
        <button type="button" class="ghost" id="vResend" onclick="verifyResend()">ابعته تاني</button>
        <button type="button" class="ghost" onclick="location.hash='#/';router()">رجوع للبرنامج</button>
      </div>
    </form>
    <div class="muted" id="vMsg" style="margin-top:12px;font-size:14px"></div>
  </div>`);
  const el = document.getElementById('vCode'); if (el) el.focus();
};
function vMsg(t, bad) { const m = document.getElementById('vMsg'); if (m) { m.textContent = t || ''; m.style.color = bad ? '#b42318' : '#067647'; } }
window.verifyConfirm = async function () {
  const code = (document.getElementById('vCode').value || '').replace(/\D/g, '');
  if (code.length !== 6) return vMsg('اكتب الكود ٦ أرقام', true);
  try {
    await api('/api/verify/confirm', 'POST', { code });
    state.me = null; DATA_VER++;
    // لو الشركة لسه مستنية موافقة مالك المنصة، منسيبش المستخدم يدور على شاشة الدخول
    try {
      const me = await api('/api/me');
      if (me && me.pending_verify) { vMsg('تم تأكيد بريدك ✓ — طلب شركتك مستني موافقة مالك المنصة، وهنبلغك على بريدك أول ما يتوافق عليه'); return; }
    } catch (e) {
      vMsg('تم تأكيد بريدك ✓ — طلب شركتك مستني موافقة مالك المنصة، وهنبلغك على بريدك أول ما يتوافق عليه');
      return;
    }
    vMsg('تم التأكيد ✓');
    location.hash = '#/';
    router();
  } catch (e) { vMsg(e.message || 'الكود غلط', true); }
};
window.verifyResend = async function () {
  const b = document.getElementById('vResend');
  try {
    const r = await api('/api/verify/send', 'POST', {});
    vMsg(r.sent ? 'بعتنالك كود جديد على بريدك' : 'الكود اتجدد بس البريد مش متظبط — كلم الدعم', !r.sent);
    if (b) { b.disabled = true; let n = 60; const t = setInterval(() => { n--; b.textContent = 'ابعته تاني (' + n + ')'; if (n <= 0) { clearInterval(t); b.disabled = false; b.textContent = 'ابعته تاني'; } }, 1000); b.textContent = 'ابعته تاني (60)'; }
  } catch (e) { vMsg(e.message || 'استنى شوية', true); }
};
window.platformVerifyEmail = async function (id) {
  if (!await appConfirm('تأكيد إيميل كل حسابات الشركة رقم ' + id + ' وفتحها؟')) return;
  try { const r = await api('/api/platform/companies/' + id + '/verify-email', 'POST', {}); toast('اتفتح ' + r.updated + ' حساب'); platformRefresh(); } catch (e) { toast(e.message || 'خطأ', true); }
};

// v867: رابط المعاينة القديم يفضل شغال على نفس الشاشة الجديدة
VIEWS.platform_preview = VIEWS.platform;
