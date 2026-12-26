// acct6.js — الأصول الثابتة والإهلاك (v245): بطاقة الأصل، المجموعات، تشغيل الإهلاك الشهري، الاستبعاد/البيع، سجل الأصول
'use strict';

const AST = { list: [], groups: [], accs: [], cur: null, dep: null };
const aN = (n) => (Math.round(Number(n || 0) * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const aToday = () => cairoDate();
const aMonthNow = () => cairoDate().slice(0, 7);
const A_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const aMonthOpts = () => {
  const [cy, cm] = cairoDate().split('-').map(Number);
  let out = '';
  for (let i = 0; i < 24; i++) {
    const d = new Date(Date.UTC(cy, cm - 1 - i, 1));
    const ym = d.toISOString().slice(0, 7);
    out += `<option value="${ym}" ${i === 0 ? 'selected' : ''}>${A_MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}</option>`;
  }
  return out;
};
const aLeaf = () => (AST.accs || []).filter((a) => !Number(a.is_group) && Number(a.active) !== 0);
async function astAccs() { if (!AST.accs.length) AST.accs = await api('/api/acc/accounts'); return AST.accs; }
function astOpts(sel, types) {
  const list = aLeaf().filter((a) => !types || types.includes(a.type));
  return '<option value="">— اختر حساب —</option>' + list.map((a) => `<option value="${a.id}" ${Number(sel) === Number(a.id) ? 'selected' : ''}>${esc(a.code)} — ${esc(a.full_name || a.name)}</option>`).join('');
}
const astById = (id) => (AST.accs || []).find((a) => Number(a.id) === Number(id)) || {};

// ───────── قائمة الأصول ─────────
// v1124: الحالة بتبقى «في الخدمة» بعد أول إهلاك مرحّل، وقبل كده «قيد الاستخدام»
const astState = (a) => a.status === 'disposed' ? 'مستبعد' : (!Number(a.in_use) ? 'لم يُستخدم بعد' : (Number(a.dep_done) > 0.004 ? 'في الخدمة' : 'قيد الاستخدام'));
VIEWS.acc_assets = async () => {
  await astAccs();
  const usp = new URLSearchParams(location.hash.split('?')[1] || '');
  const storePage = location.hash.split('?')[0].includes('acc_asset_store');
  const onlyStore = storePage || usp.get('loc') === 'asset';
  const onlyUnused = onlyStore || usp.get('unused') === '1';
  AST.list = await api('/api/acc/assets');
  const list = onlyUnused ? AST.list.filter((a) => a.status === 'active' && !Number(a.in_use)) : AST.list;
  const rows = list.map((a) => `<tr>
    <td data-l="الكود">${esc(a.code)}</td>
    <td data-l="الأصل"><a href="#/acc_asset?id=${a.id}">${esc(a.name)}</a>${obWhoLine(a.created_by, a.created_at)}</td>
    <td data-l="المجموعة">${esc(a.group_name || '—')}</td>
    <td data-l="مركز التكلفة">${esc(a.cost_center || '—')}</td>
    <td data-l="الموقع">${esc(a.location || '—')}</td>
    <td data-l="وضع الإضافة">${a.origin === 'opening' ? 'رصيد افتتاحي' : 'شراء'}</td>
    <td data-l="طريقة الإهلاك">${({ sl: 'قسط ثابت', pct: 'نسبة مئوية', declining: 'متناقص', units: 'وحدات', none: 'بدون إهلاك' })[a.method || 'sl'] || 'قسط ثابت'}</td>
    <td data-l="بداية الخدمة">${esc(a.in_service_date || '')}</td>
    <td data-l="التكلفة" class="num">${aN(a.cost)}</td>
    <td data-l="مجمع الإهلاك" class="num">${aN(a.dep_done)}</td>
    <td data-l="القيمة الدفترية" class="num">${aN(a.book)}</td>
    <td data-l="القسط الشهري" class="num">${aN(a.monthly)}</td>
    <td data-l="الحالة"><span>${astState(a)}</span>${a.status === 'disposed' && a.dispose_date ? ` <span class="muted">${esc(a.dispose_date)}</span>` : ''}</td>
  </tr>`).join('');
  const tc = list.reduce((t, a) => t + Number(a.cost || 0), 0);
  const td = list.reduce((t, a) => t + Number(a.dep_done || 0), 0);
  render(storePage ? 'acc_asset_store' : 'acc_assets', `<div class="card">
    <h2>${onlyStore ? 'مخزن أصول ثابتة' : (onlyUnused ? 'أصول لم تُستخدم بعد' : 'الأصول الثابتة')}</h2>
    <p class="muted">${onlyStore ? 'أصول متحمّلة بالتكلفة لا تزال في مخزن الأصول الثابتة (لم تدخل الخدمة): لا يوجد عليها إهلاك، وبتخرج من المخزن أول ما تحدد بداية الخدمة. هذا المخزن موقع للأصول، لا مخزن بضاعة، ولا يدخل تقييم مخزون ولا جرد. <b>العمر المتبقي والقسط الشهري بيتحسبوا من «بداية الخدمة»</b>: ما دامت بداية الخدمة فارغة يظهر الأصل «لم يُستخدم بعد» والعمر المتبقي كامل من غير أي إهلاك، وبمجرد كتابة تاريخ بداية الخدمة يبدأ العمر يُعدّ من هذا التاريخ.' : (onlyUnused ? 'أصول متحمّلة بالتكلفة ولم دخلتش الخدمة: لا يوجد عليها إهلاك ومش بتظهر في تشغيل الإهلاك لحد ما تحدد بداية الخدمة.' : 'كل أصل بقسط ثابت (تكلفة ناقص خردة ÷ العمر). أول شهر نسبي بالأيام من تاريخ بداية الخدمة، والفرق يتظبط في آخر شهر. الأصول التي لم تدخل الخدمة لا إهلاك لها.')}</p>
    <div class="row no-print" style="gap:8px;margin-bottom:10px;flex-wrap:wrap">
      <button onclick="location.hash='#/acc_asset'">+ أصل جديد</button>
      ${onlyUnused ? `<button class="secondary" onclick="location.hash='#/acc_assets'">كل الأصول</button>` : `<button class="secondary" onclick="location.hash='#/acc_assets?unused=1'">أصول لم تُستخدم بعد</button><button class="secondary" onclick="location.hash='#/acc_assets?loc=asset'">مخزن أصول ثابتة</button>`}
      <button class="secondary" onclick="location.hash='#/acc_asset_groups'">مجموعات الأصول</button>
      <button class="secondary" onclick="location.hash='#/acc_dep_rules'">قواعد الإهلاك</button>
      <button class="secondary" onclick="location.hash='#/acc_asset_dep'">تشغيل الإهلاك</button>
      <button class="secondary" onclick="location.hash='#/acc_fareg'">سجل أصول ثابتة</button>
      <button class="secondary" onclick="astXlsx()">Excel</button>
      <button class="secondary" onclick="window.print()">طباعة</button>
    </div>
    <div class="table-wrap" style="overflow-x:auto"><table class="grid" style="width:100%;font-size:12px">
      <thead><tr><th>الكود</th><th>الأصل</th><th>المجموعة</th><th>مركز التكلفة</th><th>الموقع</th><th>وضع الإضافة</th><th>طريقة الإهلاك</th><th>بداية الخدمة</th><th class="num">التكلفة</th><th class="num">مجمع الإهلاك</th><th class="num">القيمة الدفترية</th><th class="num">القسط الشهري</th><th>الحالة</th></tr></thead>
      <tbody>${rows || `<tr><td colspan="13" class="muted">${onlyUnused ? 'لا توجد أصول لم دخلتش الخدمة.' : 'لا توجد أصول مسجلة. اضغط «+ أصل جديد».'}</td></tr>`}</tbody>
      <tfoot><tr><th colspan="8">الإجمالي</th><th class="num">${aN(tc)}</th><th class="num">${aN(td)}</th><th class="num">${aN(tc - td)}</th><th colspan="2"></th></tr></tfoot>
    </table></div>
  </div>`);
};
// ───────── قواعد الإهلاك: القواعد اللي التطبيق ماشي عليها، مكتوبة ومحرّرة من هنا ─────────
const DEPR = { list: [] };
VIEWS.acc_dep_rules = async () => {
  DEPR.list = await api('/api/acc/dep-rules');
  const rows = (DEPR.list || []).map((r) => `<tr>
    <td data-l="القاعدة" style="white-space:normal">${esc(r.text)}${Number(r.active) ? '' : ' <span class="muted">(موقوفة)</span>'}</td>
    <td data-l="الحالة">${Number(r.active) ? '<span class="pos">مطبقة</span>' : '<span class="muted">موقوفة</span>'}</td>
    <td data-l="تعديل"><button class="secondary sm" onclick="depRuleEdit(${r.id})">تعديل</button></td>
    <td data-l="إيقاف/تشغيل"><button class="secondary sm" onclick="depRuleToggle(${r.id}, ${Number(r.active) ? 0 : 1})">${Number(r.active) ? 'إيقاف' : 'تشغيل'}</button></td>
  </tr>`).join('');
  render('acc_dep_rules', `<div class="card">
    <h2>قواعد الإهلاك</h2>
    <p class="muted">القواعد اللي البرنامج بيحسب بيها الإهلاك، مكتوبة هنا عشان تفضل مرجع واحد. تقدر تضيف قاعدة جديدة أو تعدّل نص قاعدة أو توقفها مؤقتًا — الإيقاف بيسيبها في القايمة معلّمة «موقوفة» من غير ما تتمسح.</p>
    <div class="row no-print" style="gap:8px;margin-bottom:10px;flex-wrap:wrap;align-items:end">
      <label class="f" style="flex:1;min-width:240px;margin:0">قاعدة جديدة<input id="depr-new" placeholder="اكتب القاعدة"></label>
      <button onclick="depRuleAdd()">إضافة القاعدة</button>
      <button class="secondary" onclick="VIEWS.acc_dep_rules()">تحديث</button>
      <button class="secondary" onclick="location.hash='#/acc_assets'">رجوع للأصول</button>
    </div>
    <div class="table-wrap"><table class="grid" style="width:100%;font-size:12.5px"><thead><tr><th>القاعدة</th><th style="width:90px">الحالة</th><th style="width:80px">تعديل</th><th style="width:100px">إيقاف/تشغيل</th></tr></thead>
      <tbody>${rows || '<tr><td colspan="4" class="muted">لا يوجد قواعد.</td></tr>'}</tbody></table></div>
    <p class="muted" style="margin-top:10px">تقدر تضيف قواعد تانية بأي وقت — القايمة مش مقفولة على الستة دول.</p>
  </div>`);
};
window.depRuleAdd = async () => {
  const el = document.getElementById('depr-new');
  const t = el ? String(el.value || '').trim() : '';
  if (!t) { toast('اكتب نص القاعدة', true); return; }
  try { await api('/api/acc/dep-rules', 'POST', { text: t }); toast('اتضافت'); VIEWS.acc_dep_rules(); } catch (e) { toast(e.message || 'خطأ', true); }
};
window.depRuleToggle = async (id, active) => {
  try { await api('/api/acc/dep-rules/' + id, 'PUT', { active }); VIEWS.acc_dep_rules(); } catch (e) { toast(e.message || 'خطأ', true); }
};
window.depRuleEdit = async (id) => {
  const r = (DEPR.list || []).find((x) => Number(x.id) === Number(id)); if (!r) return;
  const t = window.prompt('عدّل نص القاعدة:', r.text);
  if (t == null) return;
  if (!String(t).trim()) { toast('لا يمكن أن يكون نص القاعدة فارغًا', true); return; }
  try { await api('/api/acc/dep-rules/' + id, 'PUT', { text: t }); toast('اتعدلت'); VIEWS.acc_dep_rules(); } catch (e) { toast(e.message || 'خطأ', true); }
};

// صفحة «مخزن أصول ثابتة» في القائمة الجانبية — نفس شاشة الأصول بفلتر المخزن
VIEWS.acc_asset_store = () => VIEWS.acc_assets();
window.astXlsx = () => { location.href = '/api/acc/assets.xlsx'; };

// ───────── سجل أصول ثابتة: التكلفة التاريخية ومجمع الإهلاك والقيمة الدفترية + حركة السنة ─────────
VIEWS.acc_fareg = async () => {
  const sp = new URLSearchParams(location.hash.split('?')[1] || '');
  const year = sp.get('year') || String(new Date().getFullYear());
  if (!state.settings.company_name) { try { state.settings = await api('/api/settings'); } catch { } }
  const r = await api('/api/acc/fa-register?year=' + encodeURIComponent(year));
  const mv = r.movement, gl = r.gl;
  const dash = '—';
  const zero = (v) => Math.abs(Number(v || 0)) < 0.005;
  const cell = (v) => zero(v) ? dash : aN(v);
  const mvTbl = `<div class="table-wrap"><table class="grid" style="width:100%">
    <thead><tr><th>البيان</th><th class="num">التكلفة</th><th class="num">مجمع الإهلاك</th><th class="num">القيمة الدفترية</th></tr></thead>
    <tbody>
      <tr><td>رصيد أول المدة</td><td class="num">${aN(mv.open_cost)}</td><td class="num">${aN(mv.open_accum)}</td><td class="num">${aN(mv.open_nbv)}</td></tr>
      <tr><td>إضافات السنة</td><td class="num">${cell(mv.additions)}</td><td class="num">${dash}</td><td class="num">${dash}</td></tr>
      <tr><td>إهلاك السنة</td><td class="num">${dash}</td><td class="num">${cell(mv.charge)}</td><td class="num">${zero(mv.charge) ? dash : aN(-mv.charge)}</td></tr>
      <tr><td>استبعادات السنة</td><td class="num">${zero(mv.disposals_cost) ? dash : aN(-mv.disposals_cost)}</td><td class="num">${zero(mv.disposals_accum) ? dash : aN(-mv.disposals_accum)}</td><td class="num">${dash}</td></tr>
    </tbody>
    <tfoot><tr><th>رصيد آخر المدة</th><th class="num">${aN(mv.close_cost)}</th><th class="num">${aN(mv.close_accum)}</th><th class="num">${aN(mv.close_nbv)}</th></tr></tfoot></table></div>`;
  const rows = r.assets.map((a) => `<tr>
    <td data-l="الكود">${esc(a.code)}</td>
    <td data-l="الأصل"><a href="#/acc_asset?id=${a.id}">${esc(a.name)}</a></td>
    <td data-l="المجموعة">${esc(a.group_name || '—')}</td>
    <td data-l="بداية الخدمة">${esc(a.acquired || '—')}</td>
    <td data-l="التكلفة" class="num">${aN(a.cost)}</td>
    <td data-l="مجمع الإهلاك" class="num">${aN(a.accum_close)}</td>
    <td data-l="القيمة الدفترية" class="num">${aN(a.nbv)}</td>
    <td data-l="الحالة">${esc(astState(a))}${a.status === 'disposed' && a.dispose_date ? ' · ' + esc(a.dispose_date) : ''}</td>
  </tr>`).join('');
  const totCost = r.assets.reduce((t, a) => t + Number(a.cost || 0), 0);
  const totAcc = r.assets.reduce((t, a) => t + Number(a.accum_close || 0), 0);
  const assetsTbl = `<div class="table-wrap" style="overflow-x:auto"><table class="grid" style="width:100%;font-size:12px">
    <thead><tr><th>الكود</th><th>الأصل</th><th>المجموعة</th><th>بداية الخدمة</th><th class="num">التكلفة</th><th class="num">مجمع الإهلاك</th><th class="num">القيمة الدفترية</th><th>الحالة</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="8" class="muted">لا توجد أصول مسجلة.</td></tr>'}</tbody>
    <tfoot><tr><th colspan="4">الإجمالي</th><th class="num">${aN(totCost)}</th><th class="num">${aN(totAcc)}</th><th class="num">${aN(totCost - totAcc)}</th><th></th></tr></tfoot></table></div>`;
  const okCost = Math.abs(Number(gl.cost_1601) - Number(totCost)) < 0.02;
  const okAcc = Math.abs(Number(gl.accum_1602) - Number(totAcc)) < 0.02;
  const checkHtml = `<p style="margin-top:8px;font-weight:600;color:${okCost ? '#15803d' : '#b91c1c'}">${okCost ? '✓' : '✗'} التكلفة: سجل الأصول ${aN(totCost)} = رصيد حساب 1601 في الدفاتر ${aN(gl.cost_1601)}</p>
    <p style="font-weight:600;color:${okAcc ? '#15803d' : '#b91c1c'}">${okAcc ? '✓' : '✗'} مجمع الإهلاك: سجل الأصول ${aN(totAcc)} = رصيد حساب 1602 في الدفاتر ${aN(gl.accum_1602)}</p>`;
  const card = docCardHtml({
    title: 'سجل أصول ثابتة — سنة ' + year,
    info: `<b>السنة المالية:</b> ${year} &nbsp; <b>عدد الأصول:</b> ${r.assets.length} &nbsp; <b>القيمة الدفترية:</b> ${aN(mv.close_nbv)}`,
    blocks: [
      { title: 'حركة الأصول الثابتة', html: mvTbl },
      { title: 'تفصيل الأصول: التكلفة التاريخية ومجمع الإهلاك والقيمة الدفترية', html: assetsTbl }
    ],
    notes: ['الإهلاك بيتقرأ من قيود الإهلاك المسجّلة فعلاً في الدفاتر (لا يوجد أي تقدير). الأصول الآتية برصيد افتتاحي تظهر في أول المدة لا في الإضافات.'],
    empty: 'لا توجد أصول مسجلة.'
  });
  render('acc_fareg', `<div class="no-print docbar" style="display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap;margin-bottom:10px">
      <button class="ghost sm" onclick="location.hash='#/acc_assets'">رجوع للأصول</button>
      <label class="f">السنة<input type="number" id="faYear" min="2000" max="2100" value="${esc(year)}" style="width:110px"></label>
      <button class="sm" onclick="location.hash='#/acc_fareg?year='+(document.getElementById('faYear').value||'')">عرض</button>
      <button class="sm ghost" onclick="window.print()">طباعة</button>
    </div>` + card + `<div class="no-print">${checkHtml}</div>`);
};

// ───────── الأصول والإهلاك حسب مركز التكلفة ─────────
VIEWS.acc_asset_cc = async () => {
  const list = await api('/api/acc/assets');
  const NONE = 'بدون مركز تكلفة';
  const g = new Map();
  for (const a of list) { const k = String(a.cost_center || '').trim() || NONE; if (!g.has(k)) g.set(k, []); g.get(k).push(a); }
  const keys = [...g.keys()].sort((x, y) => (x === NONE ? 1 : y === NONE ? -1 : x.localeCompare(y, 'ar')));
  let gc = 0, gd = 0;
  const blocks = keys.map((k) => {
    const rows = g.get(k);
    const tc = rows.reduce((t, a) => t + Number(a.cost || 0), 0);
    const td = rows.reduce((t, a) => t + Number(a.dep_done || 0), 0);
    gc += tc; gd += td;
    return `<h3 style="margin:16px 0 6px">${esc(k)} <span class="muted">— ${rows.length} أصل</span></h3>
    <div class="table-wrap" style="overflow-x:auto"><table class="grid" style="width:100%;font-size:12px">
      <thead><tr><th>الكود</th><th>الأصل</th><th>الوصف</th><th>المجموعة</th><th>الموقع</th><th>الحالة</th><th class="num">التكلفة</th><th class="num">مجمع الإهلاك</th><th class="num">القيمة الدفترية</th></tr></thead>
      <tbody>${rows.map((a) => `<tr><td>${esc(a.code)}</td><td><a href="#/acc_asset?id=${a.id}">${esc(a.name)}</a></td><td>${esc(a.detail || '—')}</td><td>${esc(a.group_name || '—')}</td><td>${esc(a.location || '—')}</td><td>${astState(a)}</td><td class="num">${aN(a.cost)}</td><td class="num">${aN(a.dep_done)}</td><td class="num">${aN(a.book)}</td></tr>`).join('')}</tbody>
      <tfoot><tr><th colspan="6">إجمالي ${esc(k)}</th><th class="num">${aN(tc)}</th><th class="num">${aN(td)}</th><th class="num">${aN(tc - td)}</th></tr></tfoot>
    </table></div>`;
  }).join('');
  render('acc_asset_cc', `<div class="card"><h2>الأصول والإهلاك حسب مركز التكلفة</h2>
    <p class="muted">كل أصل تحت مركز التكلفة المكتوب في بطاقته (نص حر). التكلفة ومجمع الإهلاك والقيمة الدفترية من سجل الأصول وقيود الإهلاك المرحّلة — نفس أرقام شاشة الأصول.</p>
    <div class="row no-print" style="gap:8px;margin-bottom:10px;flex-wrap:wrap">
      <button class="secondary" onclick="location.href='/api/acc/assets-cc.xlsx'">Excel</button>
      <button class="secondary" onclick="window.print()">طباعة</button>
      <button class="secondary" onclick="location.hash='#/acc_assets'">سجل الأصول</button>
    </div>
    ${blocks || '<p class="muted">لا توجد أصول مسجلة.</p>'}
    ${keys.length ? `<div class="table-wrap"><table class="grid" style="width:100%;font-size:13px"><tfoot><tr><th colspan="6">الإجمالي العام (${list.length} أصل)</th><th class="num">${aN(gc)}</th><th class="num">${aN(gd)}</th><th class="num">${aN(gc - gd)}</th></tr></tfoot></table></div>` : ''}
  </div>`);
};

// ───────── كومبو بوكس أسماء الأصول: بحث وفلترة وترتيب، أو كتابة اسم جديد ─────────
const ACN = { list: null, openKey: null };
async function acnLoad() {
  if (ACN.list) return ACN.list;
  try {
    const l = await api('/api/acc/asset-names');
    ACN.list = (l || []).map((n) => ({ name: String(n.name || ''), active: Number(n.active) }))
      .sort((a, b) => (b.active - a.active) || a.name.localeCompare(b.name, 'ar'));
  } catch (e) { ACN.list = []; }
  return ACN.list;
}
function acnBox(key, value, ph, inputId) {
  const id = inputId || ('acn-in-' + key);
  return `<div style="position:relative"><input id="${id}" autocomplete="off" value="${esc(value || '')}" placeholder="${esc(ph || 'اكتب أو اختار اسم الأصل')}" oninput="acnType('${key}', this.value)" onfocus="acnShow('${key}', this)" onblur="acnHideSoon('${key}')" onkeydown="acnKey(event,'${key}')" style="width:100%"></div>
    <div id="acn-pn-${key}" style="display:none;position:fixed;z-index:9999;max-height:230px;overflow:auto;background:#fff;border:1px solid #cfd8dd;border-radius:8px;box-shadow:0 8px 22px rgba(0,0,0,.16)"></div>`;
}
function acnDraw(key, term, inp) {
  const p = document.getElementById('acn-pn-' + key); if (!p || !inp) return;
  const t = String(term || '').trim();
  const list = ACN.list || [];
  const hit = !t ? list : list.filter((x) => x.name.toLowerCase().includes(t.toLowerCase()));
  const exact = hit.some((x) => x.name.toLowerCase() === t.toLowerCase());
  const addRow = (t.length >= 2 && !exact)
    ? `<div data-v="${esc(t)}" onmousedown="acnPick('${key}', this.dataset.v)" style="padding:8px 10px;cursor:pointer;background:#eef7f5;color:#0b6b5f;font-weight:600;border-bottom:1px solid #e3ecea">+ إضافة «${esc(t)}» للقائمة</div>` : '';
  const rows = hit.map((x) => `<div data-v="${esc(x.name)}" onmousedown="acnPick('${key}', this.dataset.v)" style="padding:8px 10px;cursor:pointer;border-bottom:1px solid #f2f5f6;${x.active ? '' : 'color:#98a2a8'}">${esc(x.name)}${x.active ? '' : ' <small>(موقوف)</small>'}</div>`).join('');
  // الموجود الأول وبعده «إضافة» — عشان Enter يختار الاسم الموجود مش يعمل اسم جديد قريب منه
  p.innerHTML = rows + addRow || `<div style="padding:8px 10px" class="muted">اكتب الاسم كامل وهيتضاف للقائمة وقت الحفظ</div>`;
  const r = inp.getBoundingClientRect();
  p.style.top = Math.round(r.bottom + 2) + 'px';
  p.style.left = Math.round(r.left) + 'px';
  p.style.width = Math.max(200, Math.round(r.width)) + 'px';
  p.style.display = 'block';
  ACN.openKey = key;
}
function acnShow(key, inp) { if (!ACN.list) acnLoad().then(() => acnDraw(key, inp.value, inp)); else acnDraw(key, inp.value, inp); }
function acnType(key, val) {
  acnSync(key, val);
  const inp = document.getElementById('acn-in-' + key) || document.getElementById('a_name');
  acnDraw(key, val, inp);
}
function acnHideSoon(key) { setTimeout(() => { const p = document.getElementById('acn-pn-' + key); if (p) p.style.display = 'none'; if (ACN.openKey === key) ACN.openKey = null; }, 160); }
function acnPick(key, v) {
  const inp = document.getElementById('acn-in-' + key) || document.getElementById('a_name');
  if (inp) { inp.value = v; acnSync(key, v); }
  const p = document.getElementById('acn-pn-' + key); if (p) p.style.display = 'none';
  ACN.openKey = null;
}
function acnKey(ev, key) {
  if (ev.key === 'Escape') { const p = document.getElementById('acn-pn-' + key); if (p) p.style.display = 'none'; return; }
  if (ev.key === 'Enter') {
    const p = document.getElementById('acn-pn-' + key);
    const first = p && p.querySelector('[data-v]');
    if (first) { ev.preventDefault(); acnPick(key, first.getAttribute('data-v')); }
  }
}
// ربط القيمة بالشاشة اللي فيها الكومبو (سطر الأرصدة الافتتاحية)
function acnSync(key, v) {
  if (String(key).indexOf('ob-') === 0 && typeof window.obAssetSet === 'function') obAssetSet(Number(String(key).slice(3)), 'name', v);
}

// ───────── أسماء الأصول (قائمة يديرها المستخدم) ─────────
VIEWS.acc_asset_names = async () => {
  const list = await api('/api/acc/asset-names');
  const rows = list.map((n) => `<tr class="${Number(n.active) ? '' : 'muted'}"><td>${esc(n.name)}</td><td>${Number(n.active) ? 'متاح' : 'موقوف'}</td>
    <td class="num"><button class="sm ghost" onclick="astRenameName(${n.id})">تعديل الاسم</button> <button class="sm ghost" onclick="astToggleName(${n.id})">${Number(n.active) ? 'إيقاف' : 'تفعيل'}</button></td></tr>`).join('');
  render('acc_asset_names', `<div class="card"><h2>أسماء الأصول</h2>
    <p class="muted">الأسماء اللي بتختار منها في بند الأصل (عرض سعر / أمر شراء / فاتورة شراء). الأصل الجديد بيتسمى بالاسم + رقم تلقائي: «تكييفات 1»، «تكييفات 2»… والأصل الواحد بياخد كود FA لوحده.</p>
    <form onsubmit="event.preventDefault();astAddName(this.aname.value)">
      <div class="row" style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end"><label class="f">اسم جديد<input name="aname" required minlength="2" placeholder="مثال: غسالات"></label><button type="submit">إضافة للقائمة</button></div>
    </form>
    <div class="table-wrap"><table class="grid" style="width:100%"><thead><tr><th>الاسم</th><th>الحالة</th><th></th></tr></thead><tbody>${rows || '<tr><td colspan="3" class="muted">لا توجد أسماء في القائمة.</td></tr>'}</tbody></table></div></div>`);
};
window.astAddName = async (name) => {
  try { const r = await api('/api/acc/asset-names', 'POST', { name }); toast('اتضاف «' + r.name + '»'); VIEWS.acc_asset_names(); } catch (e) { toast(e.message, true); }
};
window.astRenameName = async (id) => {
  const cur = (await api('/api/acc/asset-names')).find((x) => Number(x.id) === Number(id));
  const name = await appPrompt('الاسم الجديد:', cur ? cur.name : '');
  if (!name || !name.trim()) return;
  try { await api('/api/acc/asset-names/' + id, 'PUT', { name: name.trim() }); toast('اتعدل'); VIEWS.acc_asset_names(); } catch (e) { toast(e.message, true); }
};
window.astToggleName = async (id) => {
  try { await api('/api/acc/asset-names/' + id + '/toggle', 'POST', {}); VIEWS.acc_asset_names(); } catch (e) { toast(e.message, true); }
};

// ───────── بطاقة الأصل ─────────
// افتراضي «الإهلاك محسوب لحد تاريخ»: التاريخ المخزّن، ولو فاضي آخر شهر إهلاك مرحّل على الأصل
function aDepThroughDefault(a) {
  if (a && a.dep_through) return String(a.dep_through).slice(0, 10);
  const deps = (AST.cur && AST.cur.deps) || [];
  if (!deps.length) return '';
  const last = deps.map((d) => String(d.date || '').slice(0, 10)).filter(Boolean).sort().pop();
  return last || '';
}
VIEWS.acc_asset = async () => {
  await astAccs();
  await acnLoad();
  const sp = new URLSearchParams(location.hash.split('?')[1] || '');
  const id = Number(sp.get('id') || 0);
  if (AST.editFor !== id) { AST.edit = false; AST.editFor = id; }
  if (!AST.groups.length) AST.groups = await api('/api/acc/asset-groups');
  AST.cur = id ? await api('/api/acc/asset/' + id) : null;
  const a = AST.cur ? AST.cur.asset : { method: 'sl', life_months: 60, salvage: 0, in_service_date: aToday(), purchase_date: aToday() };
  const gsel = '<option value="">— بدون مجموعة —</option>' + AST.groups.map((g) => `<option value="${g.id}" ${Number(a.group_id) === Number(g.id) ? 'selected' : ''}>${esc(g.name)}</option>`).join('');
  const locked = id && AST.cur && (AST.cur.deps.length > 0);
  const editable = !id || !!AST.edit;   // وضع التعديل: البطاقة المحفوظة بتتفتح للعرض الأول ولازم تضغط «تعديل»
  const ro = editable ? '' : 'readonly';
  const lk = (locked || !editable) ? 'disabled' : '';
  const fld = (lbl, inner, hint) => `<label class="f"><span>${lbl}</span>${inner}${hint ? `<small class="muted">${hint}</small>` : ''}</label>`;
  const locs = Array.from(new Set(['مخزن أصول ثابتة'].concat((AST.list || []).map((x) => String(x.location || '').trim()).filter(Boolean))));
  const locList = `<datalist id="a_loc_list">${locs.map((l) => `<option value="${esc(l)}"></option>`).join('')}</datalist>`;
  const stateBadge = id ? `<p style="margin:6px 0 10px"><b>الحالة:</b> <span style="padding:2px 8px;border-radius:10px;background:${Number(a.in_use) && a.status === 'active' ? '#e6f2ef' : '#fdf1d8'}">${astState(a)}</span>${a.status === 'active' && !Number(a.in_use) ? ' <span class="muted">— متحمّل بالتكلفة، بدون إهلاك، ومش بيظهر في تشغيل الإهلاك.</span>' : ''}</p>` : '';
  const form = `<div class="card">
    <h2>${id ? 'بطاقة الأصل — ' + esc(a.code) : 'أصل جديد'}</h2>
    ${stateBadge}${locList}
    ${locked ? '<p class="muted">الأصل بدأ إهلاكه: التكلفة وتاريخ بداية الخدمة والعمر والخردة والحسابات مقفولين. لا يزال مفتوحًا: البيانات الوصفية، «مجمع إهلاك سابق»، و«الإهلاك محسوب لحد تاريخ».</p>' : ''}
    <div class="grid2" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px">
      ${fld('اسم الأصل *', editable ? acnBox('card', a.name || '', 'اكتب أو اختار اسم الأصل', 'a_name') : `<input id="a_name" value="${esc(a.name || '')}" readonly>`)}
      ${fld('وصف تفصيلي', `<input id="a_detail" value="${esc(a.detail || '')}" placeholder="اختياري — مثال: سبليت ٢.٢٥ حصان، الدور الثاني" ${ro}>`, 'بييجي من بند الأصل في عرض السعر / أمر الشراء / فاتورة الشراء، وتقدر تعدله هنا')}
      ${fld('مركز التكلفة', `<input id="a_cc" value="${esc(a.cost_center || '')}" placeholder="اختياري — مثال: الإدارة / الفرع / القسم" maxlength="80" ${ro}>`, 'نص حر. لو حددته في بند الأصل بييجي هنا أوتوماتيك')}
      ${fld('الكود', `<input id="a_code" value="${esc(a.code || '')}" placeholder="تلقائي FA-0001" ${ro}>`)}
      ${fld('المجموعة', `<select id="a_group" onchange="astGroupFill()" ${editable ? '' : 'disabled'}>${gsel}</select>`)}
      ${fld('حساب الأصل *', `<select id="a_asset_acc" ${lk}>${astOpts(a.asset_acc, ['asset'])}</select>`)}
      ${fld('حساب مصروف الإهلاك *', `<select id="a_dep_acc" ${lk}>${astOpts(a.dep_acc, ['expense'])}</select>`)}
      ${fld('حساب مجمع الإهلاك *', `<select id="a_accum_acc" ${lk}>${astOpts(a.accum_acc, ['asset'])}</select>`)}
      ${fld('تاريخ الشراء', `<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(esc((a.purchase_date || '').slice(0, 10)))}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" id="a_pdate" value="${esc((a.purchase_date || '').slice(0, 10))}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span>`)}
      ${id ? '' : fld('الحالة عند التسجيل', `<select id="a_inuse" onchange="astInuseToggle()"><option value="1">قيد الاستخدام (بيبدأ إهلاك من بداية الخدمة)</option><option value="0">لم يُستخدم بعد (في المخزن — بدون إهلاك)</option></select>`)}
      ${fld('تاريخ بداية الخدمة', `<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(esc((a.in_service_date || '').slice(0, 10)))}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" id="a_sdate" onchange="astPriorHint()" value="${esc((a.in_service_date || '').slice(0, 10))}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span>`, id ? ((a.planned_service_date ? 'التاريخ المخطط من المستند: ' + esc(a.planned_service_date) + ' — مخزَّن للمرجع فقط ولا يشغّل إهلاكًا. ' : '') + (!Number(a.in_use) ? 'بدء الاستخدام من الكارت الذي بالأسفل.' : '')) : 'مطلوب لو الحالة «قيد الاستخدام»؛ اتركه فارغًا إن كان لا يزال في المخزن')}
      ${fld('التكلفة', `<input type="number" step="0.01" id="a_cost" value="${a.cost || ''}" ${lk} oninput="astPriorHint()">`, locked ? 'مقفول بعد أول إهلاك' : 'سيبها فاضية لو التكلفة هتتحدد من فاتورة شراء (الأصل يتسجل «لم يُستخدم بعد»)')}
      ${fld('قيمة الخردة', `<input type="number" step="0.01" id="a_salvage" value="${a.salvage || 0}" ${lk} oninput="astPriorHint()">`, locked ? 'مقفول بعد أول إهلاك' : '')}
      ${id ? fld('وضع الإضافة', `<input value="${a.origin === 'opening' ? 'رصيد افتتاحي' : (a.invoice_id ? 'شراء من فاتورة ' + esc(a.invoice_number || '') : 'شراء جديد')}" readonly>`) : fld('وضع الإضافة', `<select id="a_mode" onchange="astModeToggle()"><option value="purchase">شراء جديد (بيعمل قيد شراء)</option><option value="opening">رصيد افتتاحي (موجود قبل النظام)</option></select>`)}
      ${fld('مجمع إهلاك سابق', `<input type="number" step="0.01" id="a_prior" value="${a.prior_accum || 0}" ${editable ? '' : 'readonly'} oninput="astPriorHint()"><div id="a_prior_hint" class="muted" style="font-size:10.5px;margin-top:2px"></div>`, 'مجمع الإهلاك المحتسب سابقًا. مفتوح للتعديل حتى بعد بدء الإهلاك — يكمل الجدول من هذا الرصيد، لا من التكلفة كلها')}
      ${fld('الإهلاك محسوب لحد تاريخ', `<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(esc(aDepThroughDefault(a)))}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" id="a_dep_through" onchange="astPriorHint()" value="${esc(aDepThroughDefault(a))}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span>`, 'أي شهر إهلاكه في أو قبل هذا التاريخ يُتخطى — يبدأ الإهلاك الجديد من الشهر التالي. فارغة = لا يوجد إهلاك سابق')}
      ${fld('العمر الإنتاجي (بالشهور) *', `<input type="number" step="1" id="a_life" value="${a.life_months || 60}" ${lk} oninput="astPriorHint()">`, locked ? 'مقفول بعد أول إهلاك' : '')}
      ${fld('طريقة الإهلاك', `<select id="a_method" onchange="astMethodToggle()" ${lk}>${[['sl', 'قسط ثابت'], ['pct', 'نسبة مئوية من التكلفة'], ['declining', 'قسط متناقص (نسبة من القيمة الدفترية)'], ['units', 'وحدات الإنتاج'], ['none', 'بدون إهلاك']].map(([v, l]) => `<option value="${v}" ${(a.method || 'sl') === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`)}
      <div id="a_rate_wrap" style="display:none">${fld('النسبة السنوية %', `<input type="number" step="0.01" id="a_rate" value="${a.rate || ''}" ${lk}>`)}</div>
      <div id="a_units_wrap" style="display:none">${fld('إجمالي الوحدات المتوقعة', `<input type="number" step="1" id="a_tunits" value="${a.total_units || ''}" ${lk}>`)}</div>
      ${fld('الرقم التسلسلي', `<input id="a_serial" value="${esc(a.serial || '')}" ${ro}>`)}
      ${fld('العهدة / المستخدم', `<input id="a_holder" value="${esc(a.holder || '')}" ${ro}>`)}
      ${fld('الموقع', `<input id="a_loc" list="a_loc_list" value="${esc(a.location || '')}" placeholder="مخزن أصول ثابتة" ${ro}>`, 'قائمة تختار منها أو تكتب فيها — ليست مخزن جرد')}
      ${fld('ملاحظات', `<input id="a_note" value="${esc(a.note || '')}" ${ro}>`)}
    </div>
    ${id ? '' : `<div id="a_pay_box"><h3 style="margin-top:14px">قيد الشراء</h3>
    <div class="grid2" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px">
      ${fld('الدفع', `<select id="a_pay" onchange="astPayToggle()"><option value="cash">من الخزنة (نقدية)</option><option value="bank">من البنك</option><option value="supplier">على حساب مورد (دائن)</option></select>`)}
      <div id="a_cash_wrap">${fld('الخزنة', `<select id="a_cash">${(AST.accs || []).filter((x) => !x.is_group && (x.system_key === 'cash' || String(x.code || '').startsWith('1101'))).map((x) => `<option value="${x.id}">${esc(x.code)} ${esc(x.name)}</option>`).join('')}</select>`, 'الخزنة اللي هيتخصم منها ثمن الأصل')}</div>
      <div id="a_bank_wrap" style="display:none">${fld('حساب البنك', `<select id="a_bank">${astOpts(null, ['asset'])}</select>`)}</div>
      <div id="a_party_wrap" style="display:none">${fld('المورد', '<select id="a_party"></select>')}</div>
    </div></div>
    <p class="muted" id="a_ob_note" style="display:none">وضع الرصيد الافتتاحي: الأصل محمّل على القيد الافتتاحي، فلا يوجد قيد شراء هيتعمل. الإهلاك بيبدأ من تاريخ بداية الخدمة بعد خصم الشهور اللي عدّت حسب مجمع الإهلاك السابق.</p>`}
    <div class="row no-print" style="gap:8px;margin-top:14px">
      ${id && !AST.edit ? `<button onclick="astEdit(${id})">تعديل</button>` : `<button onclick="astSave(${id})">${id ? 'حفظ التعديلات' : 'حفظ'}</button>`}
      ${id && AST.edit ? `<button class="secondary" onclick="astEditCancel(${id})">إلغاء التعديل</button>` : ''}
      <button class="secondary" onclick="location.hash='#/acc_assets'">رجوع للقائمة</button>
    </div>
    ${id && !AST.edit ? `<p class="muted">للتعديل اضغط «تعديل». البيانات الوصفية (الاسم، الرقم التسلسلي، العهدة، الموقع، الملاحظات) مفتوحة دائمًا، والمالية (التكلفة، الخردة، العمر، الحسابات، الطريقة) مفتوحة حتى أول قيد إهلاك وبعد ذلك تُقفل.</p>` : ''}
  </div>`;
  let obBanner = '';
  if (AST.cur && a.origin === 'opening') {
    obBanner = a.ob_match
      ? `<div class="card" style="border-right:4px solid #0b6b5f"><b>رصيد افتتاحي:</b> فيه سطر مطابق في الأرصدة الافتتاحية بنفس الاسم والتكلفة ✓ · مجمع إهلاك سابق ${aN(a.prior_accum)} · القيمة الدفترية ${aN(a.book)}</div>`
      : `<div class="card" style="border-right:4px solid #b3261e"><b>تنبيه:</b> هذا الأصل مسجل كرصيد افتتاحي فقط ولا يوجد سطر مطابق (نفس الاسم والتكلفة) في شاشة الأرصدة الافتتاحية — راجعها لتطابق الميزانية السجل.</div>`;
  }
  let sched = '';
  if (AST.cur) {
    const rows = AST.cur.schedule.map((r) => `<tr><td>${r.period}</td><td class="num">${aN(r.amount)}</td><td class="num">${aN(r.acc)}</td><td>${r.posted ? 'مرحّل' : 'لم يُرحَّل'}</td></tr>`).join('');
    sched = `<div class="card"><h2>جدول الإهلاك المتوقع</h2>${!Number(a.in_use) ? '<p class="muted" style="color:#b38f00">الأصل «لم يُستخدم بعد»: لا يوجد جدول إهلاك لحد ما تحدد بداية الخدمة من «بدء استخدام الأصل» فوق.</p>' : ''}
      <p class="muted">القسط الشهري ${aN(AST.cur.asset.monthly)} · المنتهي ${aN(AST.cur.asset.dep_done)} · القيمة الدفترية ${aN(AST.cur.asset.book)}</p>
      <div class="table-wrap" style="max-height:420px;overflow:auto"><table class="grid" style="width:100%;font-size:12px"><thead><tr><th>الشهر</th><th class="num">قسط الشهر</th><th class="num">مجمع الإهلاك</th><th>الحالة</th></tr></thead><tbody>${rows}</tbody></table></div></div>`;
  }
  let useCard = '';
  if (id && a.status === 'active' && !Number(a.in_use)) {
    useCard = `<div class="card no-print" style="border-right:4px solid #b38f00"><h2>بدء استخدام الأصل</h2>
      <p class="muted">الأصل الآن «لم يُستخدم بعد»: متحمّل بالتكلفة ${aN(a.cost)} ولا يوجد عليه إهلاك. حدد تاريخ بداية الخدمة، والإهلاك يبدأ من الشهر ده — من غير أي قيد محاسبي.</p>
      <div class="grid2" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px">
        ${fld('تاريخ بداية الخدمة *', `<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(aToday())}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" id="u_date" value="${aToday()}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span>`)}
      </div>
      <div class="row" style="gap:8px;margin-top:12px"><button onclick="astActivate(${id})">بدء الاستخدام</button></div></div>`;
  } else if (id && a.status === 'active' && Number(a.in_use) && !(AST.cur.deps || []).length) {
    useCard = `<div class="card no-print"><h2>رجوع لحالة «لم يُستخدم بعد»</h2>
      <p class="muted">مسموح لأنه بعد لا يوجد إهلاك مرحّل على الأصل. بيرجع للمخزن بدون إهلاك ومن غير أي قيد.</p>
      <div class="row"><button class="secondary" onclick="astUnuse(${id})">إرجاع لم يُستخدم بعد</button></div></div>`;
  }
  let disp = '';
  if (id && a.status === 'active' && !(Number(a.cost) > 0.004)) {
    disp = `<div class="card no-print"><h2>استبعاد / بيع الأصل</h2><p class="muted">الأصل لا يزال بلا تكلفة: لا يمكن استبعاده قبل أن تحدد فاتورة الشراء تكلفته.</p></div>`;
  } else if (id && a.status === 'active') {
    disp = `<div class="card no-print"><h2>استبعاد / بيع الأصل</h2>
      <p class="muted">القيمة الدفترية الآن ${aN(AST.cur.asset.book)}. البيع بأقل منها = خسارة، وأعلى = ربح، والفرق بيتسجل تلقائي.</p>
      <div class="grid2" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px">
        ${fld('تاريخ الاستبعاد', `<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(aToday())}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" id="d_date" value="${aToday()}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span>`)}
        ${fld('مبلغ البيع', `<input type="number" step="0.01" id="d_proceeds" value="0">`)}
        ${fld('يُقبض في', `<select id="d_cash">${astOpts((AST.accs.find((x) => x.system_key === 'cash') || {}).id, ['asset'])}</select>`)}
        ${fld('حساب أرباح البيع', `<select id="d_gain">${astOpts((AST.accs.find((x) => x.code === '4201') || {}).id, ['revenue'])}</select>`)}
        ${fld('حساب خسائر البيع', `<select id="d_loss">${astOpts((AST.accs.find((x) => x.code === '6199') || {}).id, ['expense'])}</select>`)}
      </div>
      <div class="row" style="gap:8px;margin-top:12px"><button class="secondary" onclick="astDispose(${id})">تنفيذ الاستبعاد</button></div>
    </div>`;
  } else if (id && a.status === 'disposed') {
    disp = `<div class="card"><h2>الأصل مستبعد</h2><p class="muted">تاريخ الاستبعاد ${esc(a.dispose_date || '')} · مبلغ البيع ${aN(a.dispose_amount)}</p></div>`;
  }
  let resetCard = '';
  if (id && AST.cur && (AST.cur.deps || []).length) {
    resetCard = `<div class="card no-print" style="border-right:4px solid #b3261e"><h2>إعادة ضبط إهلاك الأصل</h2>
      <p class="muted">بيمسح قيود الإهلاك المرحّلة للأصل ده من الدفتر نهائيًا (لا يوجد قيد عكسي)، ويفرّغ شهور الإهلاك من سجله عشان ترجع «لم اتحسبتش»، ويفتح حقول التكلفة والخردة والعمر وتاريخ بداية الخدمة والمجمع السابق. نص القيود بيتسجّل في سجل التدقيق قبل الحذف. بياخد نسخة احتياطية الأول، وبيسجّل كل حاجة في سجل إعادة الضبط.</p>
      <div id="dep_reset_pv"><p class="muted">بيتحمّل...</p></div>
      <label class="f" style="max-width:280px"><span>اكتب «إعادة ضبط» عشان زرار التنفيذ يفتح</span><input id="dep_reset_word" placeholder="إعادة ضبط" oninput="astDepResetCheck()"></label>
      <div class="row" style="gap:8px;margin-top:10px"><button class="danger" id="dep_reset_btn" disabled onclick="astDepReset(${id})">إعادة ضبط الإهلاك</button></div></div>`;
  }
  let invBanner = '';
  if (id && a.invoice_id) {
    invBanner = `<div class="card" style="border-right:4px solid #0b6b5f"><b>هذا الأصل آتٍ من فاتورة شراء</b> <a href="#/acc_invoice?id=${a.invoice_id}">${esc(a.invoice_number || '')}</a> بتاريخ ${esc((a.purchase_date || '').slice(0, 10))} — التكلفة ${aN(a.cost)} مسجلة في قيد الفاتورة، فلا يوجد قيد شراء آخر على هذه البطاقة.</div>`;
  }
  render('acc_asset', form + invBanner + obBanner + useCard + sched + disp + resetCard);
  if (!id) { astPayToggle(); astParties(); astModeToggle(); astInuseToggle(); }
  astMethodToggle();
  astPriorHint();
  if (resetCard) astDepResetPreview(id);
};
window.astMethodToggle = () => {
  const m = (document.getElementById('a_method') || {}).value || 'sl';
  const r = document.getElementById('a_rate_wrap'), u = document.getElementById('a_units_wrap');
  if (r) r.style.display = (m === 'pct' || m === 'declining') ? '' : 'none';
  if (u) u.style.display = m === 'units' ? '' : 'none';
};
window.astModeToggle = () => {
  const m = (document.getElementById('a_mode') || {}).value;
  const box = document.getElementById('a_pay_box'), note = document.getElementById('a_ob_note'), prior = document.getElementById('a_prior');
  if (box) box.style.display = m === 'opening' ? 'none' : '';
  if (note) note.style.display = m === 'opening' ? '' : 'none';
  if (prior) prior.disabled = m !== 'opening';
};
window.astPayToggle = () => {
  const v = (document.getElementById('a_pay') || {}).value;
  const b = document.getElementById('a_bank_wrap'), p = document.getElementById('a_party_wrap'), c = document.getElementById('a_cash_wrap');
  if (c) c.style.display = v === 'cash' ? '' : 'none';
  if (b) b.style.display = v === 'bank' ? '' : 'none';
  if (p) p.style.display = v === 'supplier' ? '' : 'none';
};
window.astParties = async () => {
  try {
    const list = await api('/api/acc/parties?kind=supplier');
    const sel = document.getElementById('a_party');
    if (sel) sel.innerHTML = '<option value="">— اختر مورد —</option>' + (list || []).map((x) => `<option value="${x.id}">${esc(x.name)}</option>`).join('');
  } catch (_) { /* الموردين غير متاحين */ }
};
window.astGroupFill = () => {
  const gid = Number((document.getElementById('a_group') || {}).value || 0);
  const g = AST.groups.find((x) => Number(x.id) === gid);
  if (!g) return;
  const set = (id, v) => { const el = document.getElementById(id); if (el && v) el.value = v; };
  set('a_asset_acc', g.asset_acc); set('a_dep_acc', g.dep_acc); set('a_accum_acc', g.accum_acc); set('a_life', g.life_months);
};
window.astEdit = (id) => { AST.edit = true; AST.editFor = Number(id); VIEWS.acc_asset(); };
window.astEditCancel = (id) => { AST.edit = false; AST.editFor = Number(id); VIEWS.acc_asset(); };
// نفس معاملة شاشة الأرصدة الافتتاحية: المجمع السابق = round2((التكلفة − الخردة) ÷ العمر) × الشهور
// من بداية الخدمة لحد «الإهلاك محسوب لحد تاريخ» (شامل الشهرين). الرقم المكتوب بإيده بيفضل زي ما هو وبيتعلم «يدوي».
function astPriorCalc() {
  const v = (k) => { const el = document.getElementById(k); return el ? el.value : ''; };
  const cost = Number(v('a_cost')) || 0, salv = Number(v('a_salvage')) || 0, life = Number(v('a_life')) || 0;
  const sd = String(v('a_sdate') || ''), dt = String(v('a_dep_through') || '');
  if (!(cost > 0) || !(life > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(sd) || !/^\d{4}-\d{2}-\d{2}$/.test(dt)) return null;
  const u = new Date(sd + 'T00:00:00'), e = new Date(dt + 'T00:00:00');
  if (isNaN(u.getTime()) || isNaN(e.getTime()) || e < u) return null;
  // الشهور الكاملة بس (نفس قاعدة شاشة الأرصدة الافتتاحية)
  let months = 0;
  let cur = new Date(u.getFullYear(), u.getMonth(), 1);
  const stop = new Date(e.getFullYear(), e.getMonth(), 1);
  while (cur <= stop) {
    const first = new Date(cur.getFullYear(), cur.getMonth(), 1);
    const last = new Date(cur.getFullYear(), cur.getMonth() + 1, 0);
    if (u <= first && e >= last) months++;
    cur = new Date(cur.getFullYear(), cur.getMonth() + 1, 1);
  }
  const monthly = Math.round(((cost - salv) / life) * 100) / 100;
  if (!(monthly > 0) || !(months > 0)) return null;
  return { monthly, months, accum: Math.round(Math.min(cost, monthly * months) * 100) / 100 };
}
window.astPriorUse = () => { const c = astPriorCalc(); const el = document.getElementById('a_prior'); if (!c || !el) return; el.value = c.accum; astPriorHint(); };
window.astPriorHint = () => {
  const el = document.getElementById('a_prior_hint'); if (!el) return;
  const c = astPriorCalc();
  const cur = Number((document.getElementById('a_prior') || {}).value) || 0;
  if (!c) { el.innerHTML = ''; return; }
  const same = Math.abs(cur - c.accum) < 0.005;
  el.innerHTML = same
    ? `<span>محسوب: ${aN(c.monthly)} × ${c.months} شهر = ${aN(c.accum)}</span>`
    : `<span style="color:#b3261e">يدوي (الحساب ${aN(c.monthly)} × ${c.months} = ${aN(c.accum)})</span> · <a href="javascript:void(0)" onclick="astPriorUse()">استخدم الحساب</a>`;
};
window.astSave = async (id) => {
  const v = (k) => { const el = document.getElementById(k); return el ? el.value : ''; };
  const body = {
    name: v('a_name'), code: v('a_code'), group_id: v('a_group') || null,
    asset_acc: v('a_asset_acc'), dep_acc: v('a_dep_acc'), accum_acc: v('a_accum_acc'),
    purchase_date: v('a_pdate'), in_service_date: v('a_sdate'),
    cost: v('a_cost') || 0, salvage: v('a_salvage'), life_months: v('a_life'),
    serial: v('a_serial'), holder: v('a_holder'), location: v('a_loc'), note: v('a_note'), detail: v('a_detail'), cost_center: v('a_cc'),
    pay: v('a_pay') || 'cash', bank_account_id: v('a_bank') || null, cash_account_id: v('a_cash') || null, party_id: v('a_party') || null,
    mode: v('a_mode') || 'purchase', prior_accum: v('a_prior') || 0, dep_through: v('a_dep_through') || '',
    method: v('a_method') || 'sl', rate: v('a_rate') || 0, total_units: v('a_tunits') || 0,
    // أصل من غير تكلفة بيتسجل «لم يُستخدم بعد» أوتوماتيك (التكلفة هتتحدد من فاتورة الشراء)
    in_use: id ? undefined : ((v('a_inuse') === '0' || !(Number(v('a_cost')) > 0)) ? 0 : 1),
  };
  try {
    toast('بيتحفظ...');
    const d = id ? await api('/api/acc/assets/' + id, 'PUT', body) : await api('/api/acc/assets', 'POST', body);
    toast(id ? 'اتحفظ' : (d.journal ? 'اتسجل الأصل وقيد الشراء — ' + d.journal.number : 'اتسجل الأصل من غير قيد — تكلفته هتتحدد من فاتورة الشراء'));
    AST.accs = []; AST.groups = [];
    location.hash = id ? '#/acc_asset?id=' + id : '#/acc_asset?id=' + d.id;
    if (id) VIEWS.acc_asset();
  } catch (e) { toast(e.message || 'خطأ', true); }
};
window.astInuseToggle = () => {
  const sel = document.getElementById('a_inuse'), d = document.getElementById('a_sdate');
  if (!sel || !d) return;
  const unused = sel.value === '0';
  d.disabled = unused;
  if (unused) { d.value = ''; const loc = document.getElementById('a_loc'); if (loc && !loc.value) loc.value = 'مخزن أصول ثابتة'; }
};
window.astActivate = async (id) => {
  const v = (k) => { const el = document.getElementById(k); return el ? el.value : ''; };
  if (!v('u_date')) return toast('حدد تاريخ بداية الخدمة', true);
  try {
    toast('بيتحفظ...');
    await api('/api/acc/assets/' + id + '/activate', 'POST', { in_service_date: v('u_date') });
    toast('أصبح الأصل «قيد الاستخدام» — الإهلاك بيبدأ من الشهر ده، ولا يوجد قيد اتعمل');
    AST.list = []; VIEWS.acc_asset();
  } catch (e) { toast(e.message || 'خطأ', true); }
};
window.astUnuse = async (id) => {
  if (!await appConfirm('إرجاع الأصل لحالة «لم يُستخدم بعد»؟')) return;
  try {
    await api('/api/acc/assets/' + id + '/unuse', 'POST', {});
    toast('رجع «لم يُستخدم بعد» — بدون إهلاك');
    AST.list = []; VIEWS.acc_asset();
  } catch (e) { toast(e.message || 'خطأ', true); }
};
window.astDispose = async (id) => {
  const v = (k) => { const el = document.getElementById(k); return el ? el.value : ''; };
  if (!await appConfirm('تنفيذ استبعاد الأصل؟ القيد بيتعمل نهائي ومش بيتحذف.')) return;
  try {
    toast('بيتنفذ...');
    const d = await api('/api/acc/asset/' + id + '/dispose', 'POST', {
      date: v('d_date'), proceeds: v('d_proceeds'), cash_account_id: v('d_cash') || null,
      gain_acc: v('d_gain') || null, loss_acc: v('d_loss') || null,
    });
    toast('اتعمل الاستبعاد — ' + d.journal.number + (d.gain ? ' · ربح ' + aN(d.gain) : d.loss ? ' · خسارة ' + aN(d.loss) : ''));
    VIEWS.acc_asset();
  } catch (e) { toast(e.message || 'خطأ', true); }
};

// ───────── مجموعات الأصول ─────────
VIEWS.acc_asset_groups = async () => {
  await astAccs();
  AST.groups = await api('/api/acc/asset-groups');
  const rows = AST.groups.map((g) => `<tr>
    <td>${esc(g.name)}</td>
    <td>${esc((astById(g.asset_acc).code || '') + ' — ' + (astById(g.asset_acc).name || ''))}</td>
    <td>${esc((astById(g.dep_acc).code || '') + ' — ' + (astById(g.dep_acc).name || ''))}</td>
    <td>${esc((astById(g.accum_acc).code || '') + ' — ' + (astById(g.accum_acc).name || ''))}</td>
    <td class="num">${g.life_months}</td>
    <td class="num">${g.assets}</td>
    <td class="no-print"><span class="row-act" style="cursor:pointer;color:#0b6b5f" onclick="astGroupEdit(${g.id})">تعديل</span></td>
  </tr>`).join('');
  render('acc_asset_groups', `<div class="card">
    <h2>مجموعات الأصول</h2>
    <p class="muted">المجموعة بتحدد حسابات الأصل والإهلاك والعمر الافتراضي، وبتملّي بطاقة الأصل تلقائي.</p>
    <div class="grid2" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px">
      <label class="f"><span>اسم المجموعة</span><input id="g_name" placeholder="مثال: سيارات"></label>
      <label class="f"><span>حساب الأصل</span><select id="g_asset">${astOpts(null, ['asset'])}</select></label>
      <label class="f"><span>مصروف الإهلاك</span><select id="g_dep">${astOpts(null, ['expense'])}</select></label>
      <label class="f"><span>مجمع الإهلاك</span><select id="g_accum">${astOpts(null, ['asset'])}</select></label>
      <label class="f"><span>العمر (شهور)</span><input type="number" id="g_life" value="60"></label>
    </div>
    <div class="row no-print" style="gap:8px;margin:12px 0"><button onclick="astGroupSave()">حفظ المجموعة</button><button class="secondary" onclick="location.hash='#/acc_assets'">رجوع للأصول</button></div>
    <table class="grid" style="width:100%;font-size:12px"><thead><tr><th>المجموعة</th><th>حساب الأصل</th><th>مصروف الإهلاك</th><th>مجمع الإهلاك</th><th class="num">العمر</th><th class="num">أصول قائمة</th><th class="no-print"></th></tr></thead>
    <tbody>${rows || '<tr><td colspan="7" class="muted">لا توجد مجموعات بعد.</td></tr>'}</tbody></table>
  </div>`);
};
window.astGroupEdit = (id) => {
  const g = AST.groups.find((x) => Number(x.id) === Number(id));
  if (!g) return;
  AST.gEdit = g.id;
  const set = (k, v) => { const el = document.getElementById(k); if (el) el.value = v; };
  set('g_name', g.name); set('g_asset', g.asset_acc); set('g_dep', g.dep_acc); set('g_accum', g.accum_acc); set('g_life', g.life_months);
  toast('بيانات المجموعة اتحملت — عدّل واحفظ');
};
window.astGroupSave = async () => {
  const v = (k) => { const el = document.getElementById(k); return el ? el.value : ''; };
  try {
    const body = { name: v('g_name'), asset_acc: v('g_asset'), dep_acc: v('g_dep'), accum_acc: v('g_accum'), life_months: v('g_life') };
    if (AST.gEdit) await api('/api/acc/asset-groups/' + AST.gEdit, 'PUT', body);
    else await api('/api/acc/asset-groups', 'POST', body);
    toast('اتحفظت المجموعة');
    AST.gEdit = 0;
    VIEWS.acc_asset_groups();
  } catch (e) { toast(e.message || 'خطأ', true); }
};

// ───────── تشغيل الإهلاك: كارت واحد (نطاق تواريخ بالتقويم + معاينة + جدول الأصول) ─────────
const depLabel = (ym) => { const [y, m] = String(ym).split('-').map(Number); return (A_MONTHS[m - 1] || ym) + ' ' + y; };
const depDate = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '')); return m ? m[3] + '/' + m[2] + '/' + m[1] : String(iso || ''); };
// بيقبل 2026-03-01 (تقويم المتصفح) أو 01/03/2026
const depIso = (v) => {
  const s = String(v || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  if (!m) return '';
  const d = Number(m[1]), mo = Number(m[2]), y = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return '';
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCDate() !== d || dt.getUTCMonth() !== mo - 1) return '';
  return y + '-' + String(mo).padStart(2, '0') + '-' + String(d).padStart(2, '0');
};
const depLastDay = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const depIsoOf = (y, m, d) => y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');

// دوسة واحدة على شهر: من = أول يوم في الشهر، إلى = آخر يوم فيه
window.depPickMonth = (ym) => {
  const [y, m] = ym.split('-').map(Number);
  const f = document.getElementById('dep_from_date'), t = document.getElementById('dep_to_date');
  if (f) f.value = depIsoOf(y, m, 1);
  if (t) t.value = depIsoOf(y, m, depLastDay(y, m));
  astDepRangePreview();
};

// دوسة على التاريخ بتفتح تقويم المتصفح نفسه (زي شاشة فاتورة المشتريات)
window.depShowPicker = (el) => { try { if (el && el.showPicker) el.showPicker(); } catch (_) { /* المتصفح مش بيدعم */ } };

window.depPickRange = (a, b) => {
  const [y1, m1] = a.split('-').map(Number), [y2, m2] = b.split('-').map(Number);
  const f = document.getElementById('dep_from_date'), t = document.getElementById('dep_to_date');
  if (f) f.value = depIsoOf(y1, m1, 1);
  if (t) t.value = depIsoOf(y2, m2, depLastDay(y2, m2));
  astDepRangePreview();
};

VIEWS.acc_asset_dep = async () => {
  let mo = { months: [], pending: [], default: '' };
  try { mo = await api('/api/acc/asset-dep/months'); } catch (_) { /* لو الخدمة غير متاحة */ }
  const months = (mo.months && mo.months.length) ? mo.months : [aToday().slice(0, 7)];
  const pendingList = (mo.pending || []).slice();
  const firstDue = pendingList[0] || months[0] || aToday().slice(0, 7);
  const lastEnded = months[0] || firstDue;
  const fromIso = depIsoOf(Number(firstDue.slice(0, 4)), Number(firstDue.slice(5, 7)), 1);
  const toIso = depIsoOf(Number(lastEnded.slice(0, 4)), Number(lastEnded.slice(5, 7)), depLastDay(Number(lastEnded.slice(0, 4)), Number(lastEnded.slice(5, 7))));
  // شهور في سطر واحد بترتيب زمني (الأقدم يمين)، ولو مش مكفية بتتزحلق أفقي بدل ما تتكسر على سطرين
  const monthChips = pendingList.map((ym) => '<button type="button" class="secondary" style="flex:0 0 auto;white-space:nowrap" onclick="depPickMonth(\'' + ym + '\')">' + depLabel(ym) + '</button>').join('');
  const allBtn = pendingList.length > 1
    ? '<button type="button" class="secondary" onclick="depPickRange(\'' + pendingList[0] + '\',\'' + pendingList[pendingList.length - 1] + '\')">كل الشهور المستحقة</button>'
    : '';
  const chipsHtml = pendingList.length
    ? '<div style="margin-top:10px;min-width:0"><div class="muted" style="font-size:12px;margin-bottom:4px">أو اختار شهر بدوسة:</div><div style="display:flex;gap:6px;flex-wrap:nowrap;overflow-x:auto;min-width:0;padding-bottom:4px">' + monthChips + '</div></div>'
    : '<div class="muted" style="font-size:12px;margin-top:8px">لا توجد شهور مستحقة الآن — كل الشهور المنتهية مترحّلة.</div>';
  render('acc_asset_dep', `<div class="card">
    <h2>تشغيل الإهلاك</h2>
    <p class="muted">اختار نطاق التواريخ: بيترحّل كل شهر منتهي جوه النطاق بقيد واحد مجمّع لكل شهر (مصروف الإهلاك مدين / مجمع الإهلاك دائن، بسطر لكل أصل). الشهر مايتعدّش مستحق قبل آخر يوم فيه، والشهور المترحّلة قبل كده بتتخطى، والشهور اللي لم خلصتش مش بتتحسب، والفترة المقفولة بتوقف النطاق كله. لو التاريخين في نفس الشهر بيترحّل الشهر ده بس.</p>
    <div class="row" style="display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap">
      <label class="f"><span>من تاريخ</span><span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(fromIso)}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" id="dep_from_date" onchange="astDepRangePreview()" value="${fromIso}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
      <label class="f"><span>إلى تاريخ</span><span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(toIso)}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" id="dep_to_date" onchange="astDepRangePreview()" value="${toIso}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
      ${allBtn}
      <button class="secondary" onclick="astDepRangePreview()">معاينة</button>
      <button onclick="astDepRunRange()">ترحيل الشهور في النطاق</button>
    </div>
    ${chipsHtml}
    <div id="dep_range_out" style="margin-top:12px"></div>
    <div class="card no-print" style="border-right:4px solid #0b6b5f;margin-top:14px">
      <h2>ترحيل الإهلاك التلقائي</h2>
      <p class="muted">عند تفعيله: أول ما الشهر يخلص، إهلاك الشهر ده بيترحّل لوحده لكل الأصول المستحقة، بعد نسخة احتياطية، ومش بيتكرر لشهر اترحّل قبل كده. لو السيرفر كان نايم، بيتلحق أول ما يرجع يشتغل. تقدر توقفه في أي وقت، ولو رحّل شهر غلط تشيله من «إعادة ضبط الإهلاك» تحت.</p>
      <div id="dep_auto_box"><p class="muted">بيتحمّل...</p></div>
    </div>
    <div class="card no-print" style="border-right:4px solid #b3261e;margin-top:14px">
      <h2>إعادة ضبط الإهلاك (كل الأصول)</h2>
      <p class="muted">نفس العملية لكل أصل عليه إهلاك مرحّل: قيود الإهلاك بتتمسح من الدفتر نهائيًا (لا يوجد قيد عكسي)، وشهور الإهلاك بتتشال من سجلات الأصول عشان ترجع «لم اتحسبتش»، وحقول التكلفة والخردة والعمر وتاريخ بداية الخدمة والمجمع السابق تتفتح في البطاقات. نص القيود بيتسجّل في سجل التدقيق قبل الحذف. بياخد نسخة احتياطية الأول، وكل حاجة تتسجل في سجل إعادة الضبط.</p>
      <div id="dep_reset_pv"><p class="muted">بيتحمّل...</p></div>
      <label class="f" style="max-width:280px"><span>اكتب «إعادة ضبط الكل» عشان زرار التنفيذ يفتح</span><input id="dep_reset_word" placeholder="إعادة ضبط الكل" oninput="astDepResetCheck()"></label>
      <div class="row" style="gap:8px;margin-top:10px"><button class="danger" id="dep_reset_btn" disabled onclick="astDepReset()">إعادة ضبط إهلاك كل الأصول</button></div>
    </div>
  </div>`);
  astDepRangePreview();
  astDepResetPreview();
  astAutoDepLoad();
};
const depDmy = (d) => { const t = String(d || ''); return t.length >= 10 ? t.slice(8, 10) + '/' + t.slice(5, 7) + '/' + t.slice(0, 4) : ''; };
window.astAutoDepLoad = async () => {
  const box = document.getElementById('dep_auto_box'); if (!box) return;
  try {
    const s = await api('/api/acc/asset-dep/auto');
    const on = !!s.enabled;
    const pend = s.pending || [];
    const pendTxt = pend.length
      ? 'مستحق ومتأخر: ' + pend.map((x) => depLabel(x.period) + ' (' + aN(x.amount) + ')' + (x.closed ? ' — مقفول، افتح الفترة' : '')).join(' · ')
      : 'لا توجد شهور متأخرة — كله مترحّل.';
    const lastTxt = s.last_run_at ? ('آخر ترحيل تلقائي: ' + depLabel(s.last_period || '') + ' — ' + depDmy(String(s.last_run_at).slice(0, 10))) : 'لم يحدث ترحيل تلقائي بعد.';
    box.innerHTML = '<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:6px">'
      + '<span style="font-weight:700;font-size:15px;color:' + (on ? '#0a6b2d' : '#b3261e') + '">' + (on ? 'مفعّل' : 'متوقف') + '</span>'
      + '<button type="button" class="' + (on ? 'secondary' : '') + '" onclick="astAutoDepToggle(' + (on ? 'false' : 'true') + ')">' + (on ? 'إيقاف الترحيل التلقائي' : 'تشغيل الترحيل التلقائي') + '</button></div>'
      + '<p class="muted" style="margin:2px 0">' + (on
        ? ('الشهر الجاي: ' + depLabel(s.next_period) + ' — بيتستحق ' + depDmy(s.next_run_date) + ' وبيترحّل لوحده.')
        : 'الشهور لن تُرحَّل وحدها — يجب ترحيلها يدويًا من الأعلى.') + '</p>'
      + '<p class="muted" style="margin:2px 0">' + lastTxt + ' · ' + pendTxt + '</p>';
  } catch (e) { box.innerHTML = '<p class="muted">تعذّر تحميل حالة الترحيل التلقائي.</p>'; }
};
window.astAutoDepToggle = async (on) => {
  try { await api('/api/acc/asset-dep/auto', 'POST', { enabled: !!on }); toast(on ? 'الترحيل التلقائي اتفعّل' : 'الترحيل التلقائي اتوقف'); astAutoDepLoad(); }
  catch (e) { toast(e.message || 'خطأ', true); }
};

window.astDepRangePreview = async () => {
  const toTxt = (document.getElementById('dep_to_date') || {}).value;
  const fromTxt = (document.getElementById('dep_from_date') || {}).value || '';
  const to = depIso(toTxt), from = depIso(fromTxt);
  if (!to || !from) {
    const box = document.getElementById('dep_range_out');
    if (box) box.innerHTML = `<div class="card app-note" style="background:#fff3f3;border:1px solid #e0a0a0;padding:10px"><b>اختار التاريخ:</b> دوس على «من تاريخ» أو «إلى تاريخ» واختار اليوم من التقويم.</div>`;
    return;
  }
  try {
    const d = await api('/api/acc/asset-dep/range-preview?to=' + encodeURIComponent(to) + '&from=' + encodeURIComponent(from));
    AST.depRange = d;
    const covered = (d.months || []).map((x) => depLabel(x.period));
    const warnStart = d.start_warning
      ? `<div class="card app-note" style="background:#fff3f3;border:1px solid #e0a0a0;padding:10px;margin-bottom:10px"><b>غير ممكن:</b> ${esc(d.start_warning)}</div>`
      : '';
    const warn = d.closed.length
      ? `<div class="card app-note" style="background:#fff3f3;border:1px solid #e0a0a0;padding:10px;margin-bottom:10px"><b>تنبيه:</b> شهر ${d.closed.map(depLabel).join(' و ')} واقع في فترة مالية مقفولة. لا يوجد أي قيد سيُرحَّل حتى تفتح هذه الفترة من شاشة «الفترات المالية» أو تختار نهاية قبلها.</div>`
      : '';
    const notDueNote = (d.not_due && d.not_due.length)
      ? `<div class="card app-note" style="background:#fffbe6;border:1px solid #e5d59a;padding:10px;margin-bottom:10px"><b>ملاحظة:</b> ${d.not_due.map(depLabel).join('، ')} لم خلصش، فمش مستحق ومش داخل في الترحيل. الشهر بيتستحق في آخر يوم فيه.</div>`
      : '';
    const rangeLine = `<p class="muted" style="margin:0 0 8px">النطاق: من ${depDate(fromTxt)} إلى ${depDate(toTxt)}${d.earliest && d.from && d.from !== d.earliest ? ' — أول شهر مستحق فعلاً ' + depLabel(d.earliest) : ''}</p>`;
    const blocked = !!d.start_warning || (d.closed || []).length > 0;
    const postLine = blocked
      ? `<div class="card" style="background:#f7f7f7;border:1px solid #ddd;padding:10px;margin-bottom:10px">لا يوجد أي قيد سيُعمل في هذه الحالة — اضبط «من تاريخ» على أول شهر ناقص، أو افتح الفترة المالية أولًا.</div>`
      : ((d.posting && d.posting.length)
      ? `<div class="card" style="background:#f2fbf4;border:1px solid #a9d5b4;padding:10px;margin-bottom:10px"><b>هيترحّل ${d.count} شهر — إجمالي ${aN(d.total)}</b> — قيد واحد لكل شهر، والتفاصيل في جدول الشهور تحت.</div>`
      : `<div class="card" style="background:#f7f7f7;border:1px solid #ddd;padding:10px;margin-bottom:10px">لن يُرحَّل شيء في هذا النطاق — كل شهوره مترحّلة أو لا يوجد قسط مستحق.</div>`);
    const assetRows = (d.assets || []).map((a) => `<tr><td>${esc(a.code)}</td><td>${esc(a.name)}</td><td class="num">${aN(a.monthly)}</td><td class="num">${aN(a.accum_after)}</td><td class="num">${aN(a.book_after)}</td><td>${a.add > 0 ? (blocked ? '<span class="muted">معلّق</span>' : 'هيترحّل ' + aN(a.add)) : '<span class="muted">' + esc(a.status) + '</span>'}</td></tr>`).join('');
    const assetTable = `<h3 style="margin:6px 0">حالة الأصول بعد ترحيل النطاق</h3>
      <table class="grid" style="width:100%;font-size:12px;margin-bottom:14px"><thead><tr><th>الكود</th><th>الأصل</th><th class="num">قسط الشهر</th><th class="num">مجمع الإهلاك بعد الترحيل</th><th class="num">القيمة الدفترية بعد الترحيل</th><th>الحالة</th></tr></thead>
      <tbody>${assetRows || '<tr><td colspan="6" class="muted">لا توجد أصول قائمة.</td></tr>'}</tbody></table>`;
    const rows = d.months.map((x) => {
      const st = blocked ? '<b style="color:#b00">معلّق — لن يُرحَّل</b>' : x.not_due ? '<span class="muted">الشهر لم ينتهِ — غير مستحق (يستحق ' + depDate(x.ends_on) + ')</span>'
        : (x.posted ? '<span class="muted">مُرحَّل سابقًا (سيُتخطى)</span>' : (x.closed ? '<b style="color:#b00">مقفول — لن يُرحَّل</b>' : (x.amount > 0 ? 'هيترحّل' : '<span class="muted">لا يوجد قسط مستحق</span>')));
      return `<tr><td>${depLabel(x.period)}</td><td class="num">${x.not_due ? '—' : aN(x.amount)}</td><td class="num">${x.not_due ? '—' : (x.assets || 0)}</td><td>${st}</td></tr>`;
    }).join('');
    const monthsTable = `<h3 style="margin:6px 0">الشهور</h3>
      <table class="grid" style="width:100%;font-size:12px"><thead><tr><th>الشهر</th><th class="num">المبلغ</th><th class="num">عدد الأصول</th><th>الحالة</th></tr></thead>
      <tbody>${rows || '<tr><td colspan="4" class="muted">لا توجد شهور في النطاق.</td></tr>'}</tbody>
      <tfoot><tr><th>${blocked ? 'إجمالي (لن يُرحَّل)' : 'إجمالي ما سيُرحَّل'} (${d.count} شهر)</th><th class="num">${aN(d.total)}</th><th colspan="2"></th></tr></tfoot></table>
      ${d.units_assets ? `<p class="muted">يوجد ${d.units_assets} أصل بطريقة الوحدات — لا يُحتسب في الترحيل الجماعي، رحّل شهره من بطاقة الأصل.</p>` : ''}`;
    document.getElementById('dep_range_out').innerHTML = warnStart + warn + notDueNote + rangeLine + postLine + assetTable + monthsTable;
  } catch (e) { toast(e.message || 'خطأ', true); }
};

window.astDepRunRange = async () => {
  const toTxt = (document.getElementById('dep_to_date') || {}).value;
  const fromTxt = (document.getElementById('dep_from_date') || {}).value || '';
  const to = depIso(toTxt), from = depIso(fromTxt);
  if (!to || !from) { toast('اختار التاريخ من التقويم الأول', true); return; }
  try {
    const d = await api('/api/acc/asset-dep/range-preview?to=' + encodeURIComponent(to) + '&from=' + encodeURIComponent(from));
    AST.depRange = d;
    if (d.start_warning) { toast(d.start_warning, true); astDepRangePreview(); return; }
    if (d.closed.length) { toast('شهر ' + d.closed.map(depLabel).join(' و ') + ' مقفول — لم يُرحَّل شيء', true); astDepRangePreview(); return; }
    const list = (d.posting || []).filter((x) => x.amount > 0);
    if (!list.length) { toast('لا توجد شهور مستحقة في هذا النطاق', true); astDepRangePreview(); return; }
    const msg = 'النطاق من ' + depDate(fromTxt) + ' إلى ' + depDate(toTxt) + '\nهيترحّل ' + list.length + ' شهر (' + depLabel(list[0].period) + ' → ' + depLabel(list[list.length - 1].period) + ') بإجمالي ' + aN(d.total) + '، قيد منفصل لكل شهر.\n\nالقيد نهائي. تكمل؟';
    if (!await appConfirm(msg)) return;
    toast('بيترحّل...');
    const r = await api('/api/acc/asset-dep/run-range', 'POST', { to, from });
    toast('اترحّل ' + r.count + ' شهر بإجمالي ' + aN(r.total) + ' — ' + (r.months || []).map((x) => x.journal).join(', '));
    // v1067: بعد الترحيل الشاشة كانت بتحدّث المعاينة بس — الشهور المستحقة والترحيل التلقائي كانوا بيفضلوا زي ما هما
    // v1124: وبنصفّر كاش الأصول عشان البطاقة والقايمة ياخدوا أرقام جديدة (الحالة بتبقى «في الخدمة»)
    AST.list = []; AST.cur = null;
    await VIEWS.acc_asset_dep();
  } catch (e) { toast(e.message || 'خطأ', true); }
};

// ───────── الفترات المالية والإقفال (v246) ─────────
const PER = { d: null, year: null };
const A_MONTH_NAMES = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
function periodOptsHtml(sel) {
  const [cy, cm] = cairoDate().split('-').map(Number);
  let out = '<option value="">من بداية الدفاتر</option>';
  for (let i = 0; i < 24; i++) {
    const d = new Date(Date.UTC(cy, cm - 1 - i, 1));
    const y = d.getUTCFullYear(), m = d.getUTCMonth() + 1;
    const s = y + '-' + String(m).padStart(2, '0') + '-01';
    const e = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
    const v = s + '|' + e;
    out += `<option value="${v}" ${sel === v ? 'selected' : ''}>${A_MONTH_NAMES[m - 1]} ${y}</option>`;
  }
  return out;
}
window.periodPick = (el) => {
  const f = el.form;
  const [a, b] = String(el.value || '').split('|');
  if (f && f.from && f.to) { f.from.value = a || ''; f.to.value = b || ''; }
  if (f && f.requestSubmit) f.requestSubmit(); else if (f) f.submit();
};

VIEWS.acc_periods = async () => {
  const sp = new URLSearchParams(location.hash.split('?')[1] || '');
  const y = sp.get('year') || '';
  PER.d = await api('/api/acc/periods' + (y ? '?year=' + encodeURIComponent(y) : ''));
  const d = PER.d;
  const rows = d.months.map((m) => `<tr>
    <td>${esc(m.label)}</td>
    <td>${esc(m.start_date)}</td>
    <td>${esc(m.end_date)}</td>
    <td class="num">${m.entries}</td>
    <td class="num">${aN(m.debit)}</td>
    <td class="num">${aN(m.credit)}</td>
    <td>${m.status === 'closed' ? '<span class="chk-ok">✓</span> مقفولة' : 'مفتوحة'}</td>
    <td class="no-print"><a href="#/acc_trial?from=${esc(m.start_date)}&to=${esc(m.end_date)}&tx=1">ميزان الشهر</a></td>
    <td class="no-print">${m.status === 'closed'
      ? `<span style="cursor:pointer;color:#b3261e" onclick="periodReopen(${m.id})">إعادة فتح</span>`
      : `<span style="cursor:pointer;color:#0b6b5f" onclick="periodClose(${m.id})">إقفال</span>`}</td>
  </tr>`).join('');
  const audit = (d.audit || []).map((a) => `<tr>
    <td>${a.kind === 'close' ? 'إقفال شهر' : a.kind === 'reopen' ? 'إعادة فتح شهر' : a.kind === 'fy_close' ? 'إقفال سنة' : 'إلغاء إقفال سنة'}</td>
    <td>${esc(a.reason || '')}</td>
    <td>${esc(a.usr || '')}</td>
    <td>${esc((a.at || '').replace('T', ' ').slice(0, 16))}</td>
  </tr>`).join('');
  const yrs = (d.years || []).map((x) => `<option value="${x}" ${Number(x) === Number(d.year) ? 'selected' : ''}>${x}</option>`).join('');
  render('acc_periods', `<div class="card">
    <h2>الفترات المالية والإقفال</h2>
    <p class="muted">إقفال الشهر بيمنع أي ترحيل أو تعديل أو عكس قيود فيه. إقفال السنة بيعمل قيد إقفال واحد بيصفّي الإيرادات والمصروفات في «أرباح مرحّلة» وينقل النتيجة للسنة الجديدة، وبيتسجل في آخر يوم في السنة حتى لو الشهر مقفول لأنه جزء من عملية الإقفال. إلغاء الإقفال بيعمل قيد عكسي ويرجّع الشهور اللي اتقفلت معاه.</p>
    <div class="row no-print" style="gap:8px;align-items:flex-end;flex-wrap:wrap;margin-bottom:10px">
      <label class="f" style="max-width:140px"><span>السنة المالية</span><select onchange="location.hash='#/acc_periods?year='+this.value">${yrs}</select></label>
      <span class="muted">حالة السنة: ${d.fy && d.fy.status === 'closed' ? 'مقفولة' : 'مفتوحة'}</span>
      ${d.fy && d.fy.status === 'closed'
        ? `<button class="secondary" onclick="fyReopen(${d.fy.id})">إلغاء إقفال السنة</button>`
        : `<button onclick="fyClose(${d.fy.id})">إقفال السنة ${d.fy ? esc(d.fy.name) : ''}</button>`}
      <button class="secondary" onclick="window.print()">طباعة</button>
    </div>
    <table class="grid periods-tbl" style="width:100%;font-size:12px">
      <thead><tr><th>الشهر</th><th>من</th><th>إلى</th><th class="num">قيود</th><th class="num">مدين</th><th class="num">دائن</th><th>الحالة</th><th class="no-print">ميزان</th><th class="no-print"></th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <h3 style="margin-top:16px">سجل الإقفال وإعادة الفتح</h3>
    <table class="grid periods-tbl" style="width:100%;font-size:12px">
      <thead><tr><th>العملية</th><th>السبب</th><th>المستخدم</th><th>الوقت</th></tr></thead>
      <tbody>${audit || '<tr><td colspan="4" class="muted">لا توجد عمليات إقفال بعد.</td></tr>'}</tbody>
    </table>
  </div>`);
};
window.periodClose = async (id) => {
  if (!await appConfirm('إقفال الشهر؟ لن يمكن الترحيل أو التعديل فيه بعد ذلك إلا بإعادة فتح من الأدمن.')) return;
  try { await api('/api/acc/periods/' + id + '/close', 'POST', {}); toast('اتقفل الشهر'); VIEWS.acc_periods(); }
  catch (e) { toast(e.message || 'خطأ', true); }
};
window.periodReopen = async (id) => {
  const r = await appPrompt('سبب إعادة فتح الشهر (إلزامي):');
  if (!r) return;
  try { await api('/api/acc/periods/' + id + '/reopen', 'POST', { reason: r }); toast('اتفتح الشهر'); VIEWS.acc_periods(); }
  catch (e) { toast(e.message || 'خطأ', true); }
};
window.fyClose = async (id) => {
  if (!await appConfirm('إقفال السنة المالية؟ هيتعمل قيد إقفال واحد بيصفّي الإيرادات والمصروفات في الأرباح المرحّلة، وكل شهور السنة هتتقفل.')) return;
  try { const d = await api('/api/acc/fiscal-years/' + id + '/close', 'POST', {}); toast('اتقفلت السنة — ' + d.journal.number + ' بصافي ' + aN(d.net)); VIEWS.acc_periods(); }
  catch (e) { toast(e.message || 'خطأ', true); }
};
window.fyReopen = async (id) => {
  const r = await appPrompt('سبب إلغاء إقفال السنة (إلزامي):');
  if (!r) return;
  try { const d = await api('/api/acc/fiscal-years/' + id + '/reopen', 'POST', { reason: r }); toast('اتلغى الإقفال' + (d.reversal ? ' — قيد عكسي ' + d.reversal.id : '')); VIEWS.acc_periods(); }
  catch (e) { toast(e.message || 'خطأ', true); }
};

// ===== إعادة ضبط الإهلاك: معاينة + تأكيد بالكتابة + تنفيذ (سيرفر بيعمل نسخة احتياطية ويعكس ويفرّغ ويسجّل) =====
window.astDepResetPreview = async (assetId) => {
  const box = document.getElementById('dep_reset_pv');
  if (!box) return;
  try {
    const p = await api('/api/acc/asset-dep/reset-preview' + (assetId ? '?asset_id=' + encodeURIComponent(assetId) : ''));
    AST.resetPv = p;
    const a = p.scope === 'asset' ? p.assets[0] : null;
    if (!p.assets_count) { box.innerHTML = '<p class="muted">لا يوجد إهلاك مرحّل يتشال — لن يُنفَّذ شيء.</p>'; return; }
    const jl = a ? a.journals.map((j) => j.number + ' (' + aN(j.amount) + ')').join(' · ') : '';
    const head = a
      ? `<b>${esc(a.code)} ${esc(a.name)}</b> — هيتشال <b>${a.journals.length}</b> قيد بإجمالي <b>${aN(a.total)}</b>، وهيتشال <b>${a.months}</b> شهر من سجله (${esc(String(a.first || '').slice(0, 7))} → ${esc(String(a.last || '').slice(0, 7))}).`
      : `<b>${p.assets_count}</b> أصل عليهم إهلاك — هيتشال <b>${p.journals}</b> قيد بإجمالي <b>${aN(p.total)}</b>، وهيتشال <b>${p.months}</b> شهر من سجلاتهم.`;
    const list = a ? '' : '<div class="muted" style="font-size:12px;margin-top:6px">' + p.assets.map((x) => esc(x.code) + ' ' + esc(x.name) + ' — ' + x.journals.length + ' قيد · ' + aN(x.total)).join('<br>') + '</div>';
    box.innerHTML = `<div class="card app-note" style="background:#fff6f5;border:1px solid #e0a0a0;padding:10px">
      ${head}${list}
      ${jl ? `<div class="muted" style="font-size:12px;margin-top:4px">القيود: ${esc(jl)}</div>` : ''}
      ${a && a.journals_shared ? `<div class="muted" style="font-size:12px;margin-top:4px">منها <b>${a.journals_shared}</b> قيد مشترك مع أصول أخرى: سيُحذف، ويُعمل قيد جديد بحصة الأصول الأخرى بنفس الشهر حتى لا تتأثر أرصدتها.</div>` : ''}
      <div class="muted" style="font-size:12px;margin-top:4px">بعد التنفيذ: الشهور ترجع «لم اتحسبتش» فتقدر تشغّل الإهلاك من جديد، وحقول ${p.unlocks.join(' · ')} تتفتح. أرقام القيود الممسوحة بتسيب فراغ في الترقيم، ونصّها الكامل بيتحفظ في سجل التدقيق.</div>
    </div>`;
  } catch (e) { box.innerHTML = '<p class="muted">' + esc(e.message || 'تعذر قراءة المعاينة') + '</p>'; }
};
window.astDepResetCheck = () => {
  const p = AST.resetPv || {};
  const inp = document.getElementById('dep_reset_word'), btn = document.getElementById('dep_reset_btn');
  if (!inp || !btn) return;
  btn.disabled = String(inp.value || '').trim() !== String(p.word || '');
};
window.astDepReset = async (assetId) => {
  const p = AST.resetPv || {};
  if (!p.assets_count) return toast('لا يوجد إهلاك مرحّل يتشال', true);
  const all = !assetId;
  const msg = all
    ? 'إعادة ضبط إهلاك ' + p.assets_count + ' أصل؟\nهيتمسح ' + p.journals + ' قيد إهلاك من الدفتر نهائيًا بإجمالي ' + aN(p.total) + '، وهيتشال ' + p.months + ' شهر من سجلاتهم.\nهتاخد نسخة احتياطية الأول.'
    : 'إعادة ضبط إهلاك الأصل؟\nهيتمسح ' + p.journals + ' قيد إهلاك من الدفتر نهائيًا بإجمالي ' + aN(p.total) + '، وهيتشال ' + p.months + ' شهر.\nهتاخد نسخة احتياطية الأول.';
  if (!await appConfirm(msg)) return;
  try {
    toast('بياخد نسخة احتياطية...');
    const r = await api('/api/acc/asset-dep/reset', 'POST', { all, asset_id: assetId || null, confirm: (document.getElementById('dep_reset_word') || {}).value || '' });
    toast('اتعمل ✓ ' + r.deleted_count + ' قيد اتمسح · ' + r.cleared_months + ' شهر اتشال' + (r.reposted_count ? ' · ' + r.reposted_count + ' قيد جديد لحصة باقي الأصول' : ''));
    if (assetId) VIEWS.acc_asset(); else VIEWS.acc_asset_dep();
  } catch (e) { toast(e.message || 'خطأ', true); }
};
