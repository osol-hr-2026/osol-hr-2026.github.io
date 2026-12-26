// acct.js - واجهة مديول الحسابات (المرحلة 1)
'use strict';

const VAT_NAMES = { std: 'ضريبة قيمة مضافة', tbl: 'ضريبة جدول', zero: 'صفرية (0%)', exempt: 'معفاة' };
const PAY_METHODS = { cash: 'نقدي', bank: 'تحويل بنكي', wallet: 'محفظة', cheque: 'شيك' };
// نوع السداد في المستند (مش طريقة التحصيل): نقدي / آجل / استحقاق
const PAY_TERM_LABELS = { cash: 'نقدي', credit: 'آجل', accrual: 'استحقاق' };
const todayStr = () => cairoDate();
const n2 = (n) => { const s = (Number(n) || 0).toLocaleString('en-EG', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); return s.startsWith('-') ? '\u200E' + s : s; };
// خيارات الضريبة على مستوى المستند: بدون ضريبة + ضريبة الخصم والإضافة (للمبيعات)
const taxOptsHtml = (wht) => {
  const st = (state.inv && state.inv.st) || {};
  const wg = Number(st.acc_wht_goods) || 0, ws = Number(st.acc_wht_services) || 0;
  return `<div class="row no-print" style="display:flex;gap:14px;flex-wrap:wrap;align-items:center;margin:6px 0">
  <label class="f" style="flex-direction:row;gap:6px;align-items:center"><input type="checkbox" id="noVat"> <span>بدون ضريبة (كل البنود معفاة، وتقدر تغيّر أي بند)</span></label>
  ${wht ? `<label class="f" style="flex-direction:row;gap:6px;align-items:center"><input type="checkbox" id="whtOn"> <span>ضريبة الخصم والإضافة</span></label>
  <span class="muted" id="whtBox" style="display:none">بتتحسب أوتوماتيك على كل سطر: منتجات <b>${wg}%</b> · خدمات <b>${ws}%</b> (من إعدادات الضريبة)</span>` : ''}</div>`;
};
// نسبة الضريبة الافتراضية لبند: بدون ضريبة على المستند كله = معفى، وغير كده نسبة كارت الصنف (من غير تأثر بنسب البنود التانية)
function lineVatDefault(tr) {
  const nvEl = document.getElementById('noVat');
  if (nvEl && nvEl.checked) return 'exempt';
  if (typeof invIsExport === 'function' && invIsExport()) return 'zero';
  const it = state.inv.items.find((x) => x.id === Number(tr.querySelector('.li-item').value));
  return it ? it.vat_code : 'std';
}
function wireTaxOpts() {
  const nv = document.getElementById('noVat');
  if (nv) nv.onchange = () => { document.querySelectorAll('#invLines .li-vat').forEach((s) => { const tr = s.closest('tr'); if (nv.checked) { s.value = 'exempt'; delete tr.dataset.vatManual; } else if (!tr.dataset.vatManual) s.value = lineVatDefault(tr); }); calcInv(); };
  const w = document.getElementById('whtOn');
  if (w) { w.onchange = () => { const b = document.getElementById('whtBox'); if (b) b.style.display = w.checked ? '' : 'none'; calcInv(); }; }
}
const taxBody = () => ({ no_vat: document.getElementById('noVat') && document.getElementById('noVat').checked ? 1 : 0, wht_on: document.getElementById('whtOn') && document.getElementById('whtOn').checked ? 1 : 0 });
const vatOpts = (sel) => Object.entries(VAT_NAMES).map(([k, v]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${v}</option>`).join('');
// نفس خيارات الضريبة بس بالنسب من الإعدادات، عشان كل سطر يبان فيه نسبته
const vatOptsRated = (sel) => { const st = (state.inv && state.inv.st) || {}; const rg = Number(st.acc_vat_std) || 0, rt = Number(st.acc_vat_table) || 0;
  const lbl = { std: `ضريبة ${rg}%`, tbl: `ضريبة جدول ${rt}%`, zero: 'صفرية 0%', exempt: 'معفاة' };
  return Object.keys(VAT_NAMES).map((k) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${lbl[k] || VAT_NAMES[k]}</option>`).join(''); };
const NOT_ETA = 'هذه الفاتورة داخلية للمتابعة وكشف الحساب، ولا تُرسل تلقائيًا لمنظومة الفاتورة الإلكترونية بمصلحة الضرائب.';

// ---------- الأصناف والمخازن ----------
VIEWS.acc_items = async () => {
  const [items, whs, stock, st, brands, groups, brs, revAccs, curs] = await Promise.all([api('/api/acc/items'), api('/api/acc/warehouses'), api('/api/acc/stock'), api('/api/acc/settings'), api('/api/acc/brands'), api('/api/acc/groups'), api('/api/acc/branches').catch(() => []), api('/api/acc/revenue-accounts').catch(() => []), api('/api/acc/currencies').catch(() => [])]);
  // أمين المخزن والمبيعات: السيرفر بيرجّع الكميات بس من غير أسعار، فالواجهة ماتهيّئش أعمدة فاضية.
  const canPrice = ['admin', 'accountant'].includes(state.me.role);
  const canEditItems = canPrice;
  state.accItems = items; state.accWhs = whs; state.accBrands = brands; state.accGroups = groups; state.accBranches = brs; state.accRevAccs = revAccs;
  // العملات الأجنبية الشغالة: ليها خانة سعر في بطاقة الصنف
  state.accCurs = (curs || []).filter((c) => c.active && String(c.code).toUpperCase() !== 'EGP');
  state.itemsKind = 'all';
  const rows = items.map((i) => `
    <tr class="${i.active ? '' : 'muted'}" data-kind="${i.track_stock ? 'product' : 'service'}" data-cat="${esc(String(i.category || '').trim())}" data-group="${esc(String(i.category || '').trim())}" data-brand="${esc(String(i.brand || '').trim())}">
      <td>${esc(i.code)}</td><td>${esc(i.name)}${i.track_stock ? '' : ' <span style="display:inline-block;background:#eef2ff;color:#3730a3;border-radius:10px;padding:1px 8px;font-size:11px;font-weight:600">خدمة</span>'}${i.rev_account ? `<br><small class="muted">حساب الإيراد: ${esc(revAccName(i.rev_account))}</small>` : ''}</td><td>${esc(i.brand || '—')}</td><td>${esc(i.category || '—')}</td><td>${esc(i.unit)}</td>
      ${canPrice ? `<td class="num">${n2(i.price)}${Number(i.wholesale_price) > 0 ? `<br><small class="muted">جملة ${n2(i.wholesale_price)}</small>` : ''}${(state.accCurs || []).filter((c) => i.prices && i.prices[c.code] != null).map((c) => `<br><small class="muted">${esc(c.code)} ${n2(i.prices[c.code])}</small>`).join('')}</td><td class="num">${n2(i.cost)}</td>` : ''}<td>${VAT_NAMES[i.vat_code]}</td>
      <td class="num col-stock">${i.track_stock ? i.stock : '—'}</td>
      <td class="num col-stock" ${i.track_stock && (i.min_stock || 0) > 0 && Number(i.stock) < Number(i.min_stock) ? 'style="color:#b91c1c;font-weight:700"' : ''}>${i.track_stock && (i.min_stock || 0) > 0 ? i.min_stock : '—'}</td><td>${i.active ? '' : 'موقوف'}</td>
      <td class="num">${canEditItems ? `<button class="sm ghost" onclick="editAccItem(${i.id})">تعديل</button>` : ''}
      ${i.track_stock ? `<button class="sm ghost" onclick="location.hash='#/acc_itemcard?id=${i.id}'">كارت</button>${canEditItems ? ` <button class="sm ghost" onclick="adjustStock(${i.id})">رصيد/تسوية</button>` : ''}` : ''}</td>
    </tr>`).join('');
  const wrows = whs.map((w) => `<tr><td>${esc(w.name)}</td><td>${esc(w.branch_name || '—')}</td><td>${w.active ? '' : 'موقوف'}</td><td class="num">${canEditItems ? `<button class="sm ghost" onclick="editWh(${w.id})">تعديل</button>` : ''}</td></tr>`).join('');
  const srows = stock.filter((s) => Number(s.qty) !== 0).map((s) => `<tr data-cat="${esc(String(s.category || '').trim())}"><td>${esc(s.code)}</td><td>${esc(s.name)}</td><td>${esc(s.category || '—')}</td><td>${esc(s.warehouse)}</td><td class="num">${Math.round(s.qty * 1000) / 1000}</td></tr>`).join('');
  const catSum = {};
  stock.forEach((s) => { const c = String(s.category || '').trim() || 'بدون تصنيف'; catSum[c] = (catSum[c] || 0) + Number(s.qty || 0); });
  const crows = Object.keys(catSum).sort((a, b) => a.localeCompare(b, 'ar')).map((c) => `<tr data-cat="${esc(c === 'بدون تصنيف' ? '' : c)}"><td>${esc(c)}</td><td class="num">${Math.round(catSum[c] * 1000) / 1000}</td></tr>`).join('');
  const cats = [...new Set(items.map((i) => String(i.category || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ar'));
  const groupNames = [...new Set([...(groups || []).map((g) => String(g.name || '').trim()).filter(Boolean), ...cats])].sort((a, b) => a.localeCompare(b, 'ar'));
  const brandNames = [...new Set(items.map((i) => String(i.brand || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ar'));
  render('acc_items', `
    <div class="card">
      <h2>الأصناف (${items.length}) <span style="float:left">${canEditItems ? `<button class="sm" id="itemAddBtn" onclick="editAccItem()">+ صنف جديد</button> <button class="sm ghost" onclick="importItems()">استيراد من ملف</button> <button class="sm ghost" onclick="updatePrices()">تحديث الأسعار من ملف</button> <button class="sm ghost" onclick="accSettings()">إعدادات الضريبة والفاتورة</button>` : ''}</span></h2>
      <div class="no-print" id="itemsTabs" style="display:flex;gap:6px;flex-wrap:wrap;margin:8px 0 4px">
        <button type="button" class="sm" data-k="all" onclick="itemsTab('all')">الكل (${items.length})</button>
        <button type="button" class="sm ghost" data-k="product" onclick="itemsTab('product')">منتجات (${items.filter((i) => i.track_stock).length})</button>
        <button type="button" class="sm ghost" data-k="service" onclick="itemsTab('service')">خدمات (${items.filter((i) => !i.track_stock).length})</button>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin:6px 0"><input type="search" id="itemSearch" placeholder="بحث بالكود أو الاسم أو الماركة أو التصنيف" oninput="filterItems(this.value)" style="flex:1;min-width:150px"><select id="itemCat" onchange="filterItems()" style="max-width:180px"><option value="">كل المجموعات</option>${groupNames.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join('')}</select><select id="itemBrand" onchange="filterItems()" style="max-width:180px"><option value="">كل الماركات</option>${brandNames.map((b) => `<option value="${esc(b)}">${esc(b)}</option>`).join('')}</select></div>
      <div class="table-wrap"><table class="grid" id="itemsTbl"><thead><tr><th>الكود</th><th>الاسم</th><th style="cursor:pointer" title="اضغط للترتيب حسب الماركة" onclick="sortItemsByBrand()">الماركة</th><th style="cursor:pointer" title="اضغط للترتيب حسب المجموعة" onclick="sortItemsByGroup()">المجموعة</th><th>الوحدة</th>${canPrice ? '<th>سعر التجزئة / الجملة</th><th>التكلفة</th>' : ''}<th>الضريبة</th><th class="col-stock">المخزون</th><th class="col-stock">حد الطلب</th><th></th><th></th></tr></thead>
      <tbody>${rows || `<tr><td colspan="${canPrice ? 12 : 10}" class="muted">لا توجد أصناف. أضف أول صنف.</td></tr>`}</tbody></table></div>
      ${canPrice ? `<p class="muted" style="margin-top:8px">نسب الضريبة الحالية: عادية ${st.acc_vat_std}% ، جدول ${st.acc_vat_table}% (من إعدادات الضريبة). الأسعار ${st.acc_prices_include_vat === '1' ? 'شاملة' : 'غير شاملة'} الضريبة.</p>` : ''}
    </div>
    <div class="card">
      <h2>المخازن ${canEditItems ? '<button class="sm" style="float:left" onclick="editWh()">+ مخزن جديد</button>' : ''}</h2>
      <table class="grid"><thead><tr><th>الاسم</th><th>الفرع</th><th>الحالة</th><th></th></tr></thead><tbody>${wrows || '<tr><td colspan="4" class="muted">لا توجد مخازن. أضف مخزنًا قبل أول فاتورة بأصناف مخزنية.</td></tr>'}</tbody></table>
    </div>
    <div class="card">
      <h2>أرصدة المخزون</h2>
      <div class="table-wrap"><table class="grid" id="stockTbl"><thead><tr><th>الكود</th><th>الصنف</th><th>التصنيف</th><th>المخزن</th><th>الكمية</th></tr></thead><tbody>${srows || '<tr><td colspan="5" class="muted">لا توجد أرصدة. سجّل رصيدًا افتتاحيًا من زر «رصيد/تسوية».</td></tr>'}</tbody></table></div>
    </div>
    <div class="card">
      <h2>إجمالي المخزون بالتصنيف</h2>
      <table class="grid" id="stockCatTbl"><thead><tr><th>التصنيف</th><th>الكمية</th></tr></thead><tbody>${crows || '<tr><td colspan="2" class="muted">لا توجد أرصدة.</td></tr>'}</tbody></table>
      <p class="muted">الكميات على كل المخازن. فلتر التصنيف اللي فوق بيطبّق على الجدولين.</p>
    </div>`);
};

window.sortItemsByBrand = () => {
  const tb = document.querySelector('#itemsTbl tbody');
  if (!tb) return;
  const asc = tb.dataset.brandSort !== 'asc';
  tb.dataset.brandSort = asc ? 'asc' : 'desc';
  const rows = [...tb.querySelectorAll('tr')];
  rows.sort((a, b) => {
    const x = (a.dataset.brand || '').trim(), y = (b.dataset.brand || '').trim();
    if (!x && y) return 1; if (x && !y) return -1;
    const r = x.localeCompare(y, 'ar');
    return asc ? r : -r;
  });
  rows.forEach((r) => tb.appendChild(r));
};

window.sortItemsByGroup = () => {
  const tb = document.querySelector('#itemsTbl tbody');
  if (!tb) return;
  const asc = tb.dataset.groupSort !== 'asc';
  tb.dataset.groupSort = asc ? 'asc' : 'desc';
  const rows = [...tb.querySelectorAll('tr')];
  rows.sort((a, b) => {
    const x = (a.dataset.group || '').trim(), y = (b.dataset.group || '').trim();
    if (!x && y) return 1; if (x && !y) return -1;
    const r = x.localeCompare(y, 'ar');
    return asc ? r : -r;
  });
  rows.forEach((r) => tb.appendChild(r));
};

// ---------- المجموعات: قايمة رئيسية (كود + اسم) ----------
VIEWS.acc_groups = async () => {
  const list = await api('/api/acc/groups');
  const rows = list.map((g) => `<tr class="${Number(g.active) ? '' : 'muted'}"><td>${esc(g.code)}</td><td>${esc(g.name)}</td><td class="num">${g.items || 0}</td><td>${Number(g.active) ? 'متاح' : 'موقوف'}</td>
    <td class="num"><button class="sm ghost" onclick="groupEdit(${g.id})">تعديل</button> <button class="sm ghost" onclick="groupToggle(${g.id},${Number(g.active) ? 0 : 1})">${Number(g.active) ? 'إيقاف' : 'تفعيل'}</button></td></tr>`).join('');
  render('acc_groups', `<div class="card"><h2>المجموعات (${list.length})</h2>
    <p class="muted">مجموعات الأصناف (التصنيف): كل مجموعة بتتسجل مرة واحدة بكود واسم، وبعدها بتختارها من قايمة «التصنيف / المجموعة» في بطاقة الصنف. الكود بيتولّد تلقائي لو سيبته فاضي، وتقدر تكتبه أو تعدّله.</p>
    <form onsubmit="event.preventDefault();groupAdd(this)">
      <div class="row" style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end">
        <label class="f">الكود (تلقائي لو فاضي)<input name="code" placeholder="تلقائي" style="max-width:120px"></label>
        <label class="f">اسم المجموعة<input name="name" required minlength="2" placeholder="مثال: لمبات"></label>
        <button type="submit">إضافة مجموعة</button>
      </div>
    </form>
    <div class="table-wrap"><table class="grid" style="width:100%"><thead><tr><th>الكود</th><th>المجموعة</th><th>أصناف</th><th>الحالة</th><th></th></tr></thead><tbody>${rows || '<tr><td colspan="5" class="muted">لا توجد مجموعات بعد. أضف أول مجموعة.</td></tr>'}</tbody></table></div></div>`);
};
window.groupAdd = async (f) => {
  try { const r = await api('/api/acc/groups', 'POST', { code: f.code.value, name: f.name.value }); toast('اتضافت «' + r.name + '» بكود ' + r.code); VIEWS.acc_groups(); } catch (e) { toast(e.message, true); }
};
window.groupEdit = async (id) => {
  const list = await api('/api/acc/groups');
  const g = list.find((x) => Number(x.id) === Number(id));
  if (!g) return;
  const code = await appPrompt('كود المجموعة:', g.code); if (code === null) return;
  const name = await appPrompt('اسم المجموعة:', g.name); if (name === null || !name.trim()) return;
  try { await api('/api/acc/groups/' + id, 'PUT', { code, name: name.trim() }); toast('اتعدلت'); VIEWS.acc_groups(); } catch (e) { toast(e.message, true); }
};
window.groupToggle = async (id, active) => {
  try { await api('/api/acc/groups/' + id, 'PUT', { active }); VIEWS.acc_groups(); } catch (e) { toast(e.message, true); }
};

// ---------- الماركات: قايمة رئيسية (كود + اسم) ----------
VIEWS.acc_brands = async () => {
  const list = await api('/api/acc/brands');
  const rows = list.map((b) => `<tr class="${Number(b.active) ? '' : 'muted'}"><td>${esc(b.code)}</td><td>${esc(b.name)}</td><td class="num">${b.items || 0}</td><td>${Number(b.active) ? 'متاح' : 'موقوف'}</td>
    <td class="num"><button class="sm ghost" onclick="brandEdit(${b.id})">تعديل</button> <button class="sm ghost" onclick="brandToggle(${b.id},${Number(b.active) ? 0 : 1})">${Number(b.active) ? 'إيقاف' : 'تفعيل'}</button></td></tr>`).join('');
  render('acc_brands', `<div class="card"><h2>الماركات (${list.length})</h2>
    <p class="muted">ماركات الأصناف: كل ماركة بتتسجل مرة واحدة بكود واسم، وبعدها بتختارها من قايمة الماركة في بطاقة الصنف. الكود بيتولّد تلقائي لو سيبته فاضي، وتقدر تكتبه أو تعدّله.</p>
    <form onsubmit="event.preventDefault();brandAdd(this)">
      <div class="row" style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end">
        <label class="f">الكود (تلقائي لو فاضي)<input name="code" placeholder="تلقائي" style="max-width:120px"></label>
        <label class="f">اسم الماركة<input name="name" required minlength="2" placeholder="مثال: سامسونج"></label>
        <button type="submit">إضافة ماركة</button>
      </div>
    </form>
    <div class="table-wrap"><table class="grid" style="width:100%"><thead><tr><th>الكود</th><th>الماركة</th><th>أصناف</th><th>الحالة</th><th></th></tr></thead><tbody>${rows || '<tr><td colspan="5" class="muted">لا توجد ماركات بعد. أضف أول ماركة.</td></tr>'}</tbody></table></div></div>`);
};
window.brandAdd = async (f) => {
  try { const r = await api('/api/acc/brands', 'POST', { code: f.code.value, name: f.name.value }); toast('اتضافت «' + r.name + '» بكود ' + r.code); VIEWS.acc_brands(); } catch (e) { toast(e.message, true); }
};
window.brandEdit = async (id) => {
  const list = await api('/api/acc/brands');
  const b = list.find((x) => Number(x.id) === Number(id));
  if (!b) return;
  const code = await appPrompt('كود الماركة:', b.code); if (code === null) return;
  const name = await appPrompt('اسم الماركة:', b.name); if (name === null || !name.trim()) return;
  try { await api('/api/acc/brands/' + id, 'PUT', { code, name: name.trim() }); toast('اتعدلت'); VIEWS.acc_brands(); } catch (e) { toast(e.message, true); }
};
window.brandToggle = async (id, active) => {
  try { await api('/api/acc/brands/' + id, 'PUT', { active }); VIEWS.acc_brands(); } catch (e) { toast(e.message, true); }
};

// ---------- الفروع: قايمة رئيسية (كود + اسم) ----------
// ===== مراكز التكلفة: قائمة موحدة + تقرير =====
VIEWS.acc_costcenters = async () => {
  const list = await api('/api/acc/cost-centers');
  const par = list.filter((c) => Number(c.active));
  render('acc_costcenters', `<div class="card"><h2>مراكز التكلفة (${list.length})</h2>
    <p class="muted">مركز التكلفة وسم على القيد المحاسبي يبين «لمين» أو «لأي نشاط» تخص: فرع، مشروع، قسم، سيارة توزيع. القيود بتاخده من المستند (فاتورة/إذن/سند) أو من القيد اليدوي، والتقرير بيجمع إيراد ومصروف وصافي كل مركز.</p>
    <form id="ccForm" class="row" style="align-items:flex-end;gap:8px;flex-wrap:wrap">
      <label class="f" style="min-width:220px">الاسم<input name="name" required maxlength="80" placeholder="مثال: فرع مدينة نصر"></label>
      <label class="f" style="width:120px">الكود (اختياري)<input name="code" maxlength="30"></label>
      <label class="f" style="min-width:180px">يتبع مركز<select name="parent_id"><option value="">— رئيسي —</option>${par.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></label>
      <button>إضافة</button>
      <button type="button" class="ghost" onclick="location.hash='#/acc_cc_report'">تقرير مراكز التكلفة</button>
    </form>
    <div class="table-wrap"><table class="grid"><thead><tr><th>الكود</th><th>المركز</th><th>يتبع</th><th>قيود</th><th>الحالة</th><th></th></tr></thead><tbody>
    ${list.map((c) => `<tr><td>${esc(c.code)}</td><td><b>${esc(c.name)}</b></td><td class="muted">${esc(c.parent_name || '—')}</td><td class="num">${Number(c.uses) || 0}</td><td>${Number(c.active) ? '<span class="tag on">نشط</span>' : '<span class="tag off">موقوف</span>'}</td><td><button class="sm ghost" onclick="ccEdit(${c.id})">تعديل</button> <button class="sm ghost" onclick="ccToggle(${c.id},${Number(c.active) ? 0 : 1})">${Number(c.active) ? 'إيقاف' : 'تنشيط'}</button></td></tr>`).join('') || '<tr><td colspan="6" class="muted">لا يوجد مراكز تكلفة بعد</td></tr>'}
    </tbody></table></div></div>`);
  document.getElementById('ccForm').onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    try { const r = await api('/api/acc/cost-centers', 'POST', { name: f.name.value, code: f.code.value, parent_id: f.parent_id.value || null }); toast('اتضاف «' + r.name + '» بكود ' + r.code); VIEWS.acc_costcenters(); } catch (er) { toast(er.message, true); }
  };
};
window.ccEdit = async (id) => {
  const list = await api('/api/acc/cost-centers');
  const c = list.find((x) => Number(x.id) === Number(id));
  if (!c) return;
  const name = await appPrompt('اسم مركز التكلفة:', c.name); if (name == null) return;
  const code = await appPrompt('الكود:', c.code); if (code == null) return;
  try { await api('/api/acc/cost-centers/' + id, 'PUT', { name, code }); toast('اتعدل'); VIEWS.acc_costcenters(); } catch (e) { toast(e.message, true); }
};
window.ccToggle = async (id, active) => {
  try { await api('/api/acc/cost-centers/' + id, 'PUT', { active }); VIEWS.acc_costcenters(); } catch (e) { toast(e.message, true); }
};
VIEWS.acc_cc_report = async () => {
  const q = new URLSearchParams(location.hash.split('?')[1] || '');
  const from = q.get('from') || (new Date().getFullYear() + '-01-01'), to = q.get('to') || todayStr();
  const d = await api('/api/acc/reports/cost-centers?from=' + from + '&to=' + to);
  const t = d.totals || {};
  render('acc_cc_report', `<div class="card"><h2>تقرير مراكز التكلفة</h2>
    <form class="row no-print" style="align-items:flex-end;gap:8px;flex-wrap:wrap" onsubmit="event.preventDefault();location.hash='#/acc_cc_report?from='+this.from.value+'&to='+this.to.value">
      <label class="f">من<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(from)}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="from" value="${from}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
      <label class="f">إلى<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(to)}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="to" value="${to}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
      <button>عرض</button><button type="button" class="ghost" onclick="window.print()">طباعة</button>
    </form>
    <p class="muted">الإيراد والمصروف من القيود المرحّلة على كل مركز تكلفة (مش من الفواتير). القيود اللي ملهاش مركز بتظهر تحت «بدون مركز تكلفة».</p>
    <div class="table-wrap"><table class="grid"><thead><tr><th>مركز التكلفة</th><th>إيراد</th><th>مصروف</th><th>الصافي (ربح/خسارة)</th><th>مدين</th><th>دائن</th></tr></thead><tbody>
    ${(d.rows || []).map((r) => `<tr><td>${esc(r.name)}</td><td class="num">${n2(r.income)}</td><td class="num">${n2(r.expense)}</td><td class="num ${r.profit < 0 ? 'neg' : ''}">${n2(r.profit)}</td><td class="num muted">${n2(r.debit)}</td><td class="num muted">${n2(r.credit)}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">لا توجد قيود في الفترة</td></tr>'}
    <tr style="font-weight:700;background:#f8fafc"><td>الإجمالي</td><td class="num">${n2(t.income)}</td><td class="num">${n2(t.expense)}</td><td class="num">${n2(t.profit)}</td><td colspan="2"></td></tr>
    </tbody></table></div></div>`);
};
VIEWS.acc_branches = async () => {
  const list = await api('/api/acc/branches');
  const rows = list.map((b) => `<tr class="${Number(b.active) ? '' : 'muted'}"><td>${esc(b.code)}</td><td>${esc(b.name)}${Number(b.main) ? ' <span class="tag" style="font-size:11px">رئيسي</span>' : ''}</td><td class="num">${b.docs || 0}</td><td>${Number(b.active) ? 'متاح' : 'موقوف'}</td>
    <td class="num"><button class="sm ghost" onclick="branchEdit(${b.id})">تعديل</button>${Number(b.main) ? '' : ` <button class="sm ghost" onclick="branchToggle(${b.id},${Number(b.active) ? 0 : 1})">${Number(b.active) ? 'إيقاف' : 'تفعيل'}</button>`}</td></tr>`).join('');
  render('acc_branches', `<div class="card"><h2>الفروع (${list.length})</h2>
    <p class="muted">كل فرع بيتسجل مرة واحدة بكود واسم، وبعدها بتختاره على الفاتورة والسند، والتقارير بتتفلتر بالفرع. الفرع الرئيسي هو اللي المستندات القديمة اتسندت له، ومينفعش يتوقف.</p>
    <form onsubmit="event.preventDefault();branchAdd(this)">
      <div class="row" style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end">
        <label class="f">الكود (تلقائي لو فاضي)<input name="code" placeholder="تلقائي" style="max-width:120px"></label>
        <label class="f">اسم الفرع<input name="name" required minlength="2" placeholder="مثال: فرع مدينة نصر"></label>
        <button type="submit">إضافة فرع</button>
      </div>
    </form>
    <div class="table-wrap"><table class="grid" style="width:100%"><thead><tr><th>الكود</th><th>الفرع</th><th>مستندات</th><th>الحالة</th><th></th></tr></thead><tbody>${rows || '<tr><td colspan="5" class="muted">لا توجد فروع بعد.</td></tr>'}</tbody></table></div></div>`);
};
window.branchAdd = async (f) => {
  try { const r = await api('/api/acc/branches', 'POST', { code: f.code.value, name: f.name.value }); toast('اتضاف «' + r.name + '» بكود ' + r.code); VIEWS.acc_branches(); } catch (e) { toast(e.message, true); }
};
window.branchEdit = async (id) => {
  const list = await api('/api/acc/branches');
  const b = list.find((x) => Number(x.id) === Number(id));
  if (!b) return;
  const code = await appPrompt('كود الفرع:', b.code); if (code === null) return;
  const name = await appPrompt('اسم الفرع:', b.name); if (name === null || !name.trim()) return;
  try { await api('/api/acc/branches/' + id, 'PUT', { code, name: name.trim() }); toast('اتعدل'); VIEWS.acc_branches(); } catch (e) { toast(e.message, true); }
};
window.branchToggle = async (id, active) => {
  try { await api('/api/acc/branches/' + id, 'PUT', { active }); VIEWS.acc_branches(); } catch (e) { toast(e.message, true); }
};

// ---------- مندوبي المبيعات: قايمة رئيسية (كود + اسم) ----------
VIEWS.acc_reps = async () => {
  const list = await api('/api/acc/salesreps');
  const rows = list.map((b) => `<tr class="${Number(b.active) ? '' : 'muted'}"><td>${esc(b.code)}</td><td>${esc(b.name)}</td><td class="num">${b.docs || 0}</td><td>${Number(b.active) ? 'متاح' : 'موقوف'}</td>
    <td class="num"><button class="sm ghost" onclick="repEdit(${b.id})">تعديل</button> <button class="sm ghost" onclick="repToggle(${b.id},${Number(b.active) ? 0 : 1})">${Number(b.active) ? 'إيقاف' : 'تفعيل'}</button></td></tr>`).join('');
  render('acc_reps', `<div class="card"><h2>مندوبي المبيعات (${list.length})</h2>
    <p class="muted">كل مندوب بيتسجل مرة واحدة بكود واسم، وبعدها بتختاره في عرض السعر والطلبية والفاتورة، واسمه بيطبع على المستند. الكود بيتولّد تلقائي لو سيبته فاضي، وتقدر تكتبه أو تعدّله.</p>
    <form onsubmit="event.preventDefault();repAdd(this)">
      <div class="row" style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end">
        <label class="f">الكود (تلقائي لو فاضي)<input name="code" placeholder="تلقائي" style="max-width:120px"></label>
        <label class="f">اسم المندوب<input name="name" required minlength="2" placeholder="مثال: محمد علي"></label>
        <button type="submit">إضافة مندوب</button>
      </div>
    </form>
    <div class="table-wrap"><table class="grid" style="width:100%"><thead><tr><th>الكود</th><th>المندوب</th><th>مستندات</th><th>الحالة</th><th></th></tr></thead><tbody>${rows || '<tr><td colspan="5" class="muted">لا يوجد مندوبون بعد. أضف أول مندوب.</td></tr>'}</tbody></table></div></div>`);
};
window.repAdd = async (f) => {
  try { const r = await api('/api/acc/salesreps', 'POST', { code: f.code.value, name: f.name.value }); toast('اتضاف «' + r.name + '» بكود ' + r.code); VIEWS.acc_reps(); } catch (e) { toast(e.message, true); }
};
window.repEdit = async (id) => {
  const list = await api('/api/acc/salesreps');
  const b = list.find((x) => Number(x.id) === Number(id));
  if (!b) return;
  const code = await appPrompt('كود المندوب:', b.code); if (code === null) return;
  const name = await appPrompt('اسم المندوب:', b.name); if (name === null || !name.trim()) return;
  try { await api('/api/acc/salesreps/' + id, 'PUT', { code, name: name.trim() }); toast('اتعدل'); VIEWS.acc_reps(); } catch (e) { toast(e.message, true); }
};
window.repToggle = async (id, active) => {
  try { await api('/api/acc/salesreps/' + id, 'PUT', { active }); VIEWS.acc_reps(); } catch (e) { toast(e.message, true); }
};

window.itemsTab = (k) => {
  state.itemsKind = k === 'product' || k === 'service' ? k : 'all';
  document.querySelectorAll('#itemsTabs button').forEach((b) => b.classList.toggle('ghost', b.dataset.k !== state.itemsKind));
  const svc = state.itemsKind === 'service';
  document.querySelectorAll('#itemsTbl .col-stock').forEach((el) => { el.style.display = svc ? 'none' : ''; });
  const btn = document.getElementById('itemAddBtn');
  if (btn) { btn.textContent = svc ? '+ خدمة جديدة' : '+ صنف جديد'; btn.onclick = () => editAccItem(null, svc ? 'service' : null); }
  filterItems();
};
window.filterItems = (q) => {
  const box = document.getElementById('itemSearch');
  const s = String(q != null ? q : (box ? box.value : '')).trim().toLowerCase();
  const cs = document.getElementById('itemCat');
  const cat = cs ? cs.value : '';
  const bs = document.getElementById('itemBrand');
  const br = bs ? bs.value : '';
  const kind = state.itemsKind || 'all';
  document.querySelectorAll('#itemsTbl tbody tr').forEach((tr) => {
    const okCat = !cat || (tr.dataset.cat || '') === cat;
    const okBrand = !br || (tr.dataset.brand || '') === br;
    const okKind = kind === 'all' || (tr.dataset.kind || 'product') === kind;
    const code = String(tr.children[0] ? tr.children[0].textContent : '').trim().toLowerCase();
    const bare = code.replace(/^s/, '');
    const okQ = !s || tr.textContent.toLowerCase().includes(s) || code === s || bare === s;
    tr.style.display = okCat && okBrand && okKind && okQ ? '' : 'none';
  });
  document.querySelectorAll('#stockTbl tbody tr, #stockCatTbl tbody tr').forEach((tr) => { tr.style.display = !cat || (tr.dataset.cat || '') === cat ? '' : 'none'; });
};
function brandOpts(it) {
  const bs = state.accBrands || [];
  const legacy = String(it.brand || '').trim() && !Number(it.brand_id);
  const opts = ['<option value="">— بدون —</option>'].concat(bs.map((b) => `<option value="${b.id}" ${Number(it.brand_id) === Number(b.id) ? 'selected' : ''}>${esc(b.code)} - ${esc(b.name)}${Number(b.active) ? '' : ' (موقوف)'}</option>`));
  if (legacy) opts.push(`<option value="legacy" selected>${esc(it.brand)} (نص قديم — مش من القايمة)</option>`);
  return opts.join('');
}
function revAccName(id) {
  const a = (state.accRevAccs || []).find((x) => Number(x.id) === Number(id));
  return a ? (a.code + ' - ' + (a.full_name || a.name)) : ('حساب رقم ' + id);
}
function revAccOpts(it) {
  const accs = state.accRevAccs || [];
  const cur = Number(it.rev_account) || 0;
  const opts = ['<option value="">— حساب الإيرادات العام (إيرادات المبيعات) —</option>'].concat(accs.map((a) => `<option value="${a.id}" ${cur === Number(a.id) ? 'selected' : ''}>${esc(a.code)} - ${esc(a.full_name || a.name)}</option>`));
  if (cur && !accs.some((a) => Number(a.id) === cur)) opts.push(`<option value="${cur}" selected>حساب رقم ${cur} (مش في القايمة)</option>`);
  return opts.join('');
}
function groupOpts(it) {
  const gs = state.accGroups || [];
  const legacy = String(it.category || '').trim() && !Number(it.group_id);
  const opts = ['<option value="">— بدون —</option>'].concat(gs.map((g) => `<option value="${g.id}" ${Number(it.group_id) === Number(g.id) ? 'selected' : ''}>${esc(g.code)} - ${esc(g.name)}${Number(g.active) ? '' : ' (موقوف)'}</option>`));
  if (legacy) opts.push(`<option value="legacy" selected>${esc(it.category)} (نص قديم — مش من القايمة)</option>`);
  return opts.join('');
}
function fxItemPriceFields(it) {
  const cs = state.accCurs || [];
  if (!cs.length) return '';
  return cs.map((c) => `<label class="f">سعر ${esc(c.code)} — ${esc(c.name)}<input name="fxp_${esc(c.code)}" type="number" step="0.01" min="0" value="${it.prices && it.prices[c.code] != null ? it.prices[c.code] : ''}" placeholder="فاضي = لا يوجد سعر ${esc(c.code)}"></label>`).join('')
    + `<p class="muted" style="margin:-4px 0 8px;grid-column:1/-1">سعر العملة سعر صريح للصنف بهذه العملة. إذا تركته فارغًا، تُحوَّل الفاتورة بهذه العملة من سعر الجنيه بسعر يوم الفاتورة، ويبيّن السطر أن السعر محوّل.</p>`;
}
async function editAccItem(id, kind) {
  const isSvc = kind === 'service';
  const it = id ? state.accItems.find((x) => x.id === id) : { unit: isSvc ? 'خدمة' : 'قطعة', vat_code: 'std', track_stock: isSvc ? 0 : 1, active: 1, price: 0, cost: 0 };
  // رصيد أول المدة الحالي للصنف (حركة «رصيد افتتاحي») عشان يبان ويتعدل من الكارت
  let ob = { qty: 0, unit_cost: 0, warehouse_id: null };
  if (id) { try { ob = await api('/api/acc/items/' + id + '/opening'); } catch (e) { ob = { qty: 0, unit_cost: 0, warehouse_id: null }; } }
  const whOpts = (sel) => (state.accWhs || []).filter((w) => w.active).map((w) => `<option value="${w.id}" ${Number(w.id) === Number(sel) ? 'selected' : ''}>${esc(w.name)}</option>`).join('') || '<option value="">أضف مخزنًا الأول</option>';
  const bg = modal(id ? 'تعديل صنف' : 'صنف جديد', `
    <form id="aiForm">
      <label class="f">الكود (يُولَّد تلقائيًا لو فاضي)<input name="code" value="${esc(it.code || '')}" placeholder="تلقائي"></label>
      <label class="f">الاسم<input name="name" required value="${esc(it.name || '')}"></label>
      <label class="f">الماركة / الشركة<select name="brand_id">${brandOpts(it)}</select></label>
      <label class="f">التصنيف / المجموعة<select name="group_id">${groupOpts(it)}</select></label>
      <label class="f">الوحدة<input name="unit" value="${esc(it.unit || 'قطعة')}"></label>
      <label class="f">الضريبة<select name="vat_code">${vatOpts(it.vat_code)}</select></label>
      <label class="f">سعر التجزئة<input name="price" type="number" step="0.01" min="0" value="${it.price}"></label>
      <label class="f">سعر الجملة (اختياري)<input name="wholesale_price" type="number" step="0.01" min="0" value="${Number(it.wholesale_price) > 0 ? it.wholesale_price : ''}" placeholder="فاضي = نفس سعر التجزئة"></label>
      <label class="f">كود الصنف (GS1/HS)<input name="hs_code" value="${esc(it.hs_code || '')}" placeholder="فاضي = يطبع كود الصنف"><small class="muted">بيطبع في فاتورة التصدير بس</small></label>
      ${fxItemPriceFields(it)}
      <label class="f">التكلفة<input name="cost" type="number" step="0.01" min="0" value="${it.cost}"></label>
      <label class="f">حد الطلب (تنبيه نواقص)<input name="min_stock" type="number" step="0.001" min="0" value="${it.min_stock || 0}"></label>
      <label class="f full">نوع الصنف<select name="item_type" onchange="aiTypeToggle(this.value)"><option value="product" ${it.track_stock ? 'selected' : ''}>منتج مخزني — بيتابع مخزونه</option><option value="service" ${it.track_stock ? '' : 'selected'}>خدمة — من غير مخزون</option></select></label>
      <label class="f full">حساب الإيراد (اختياري)<select name="rev_account">${revAccOpts(it)}</select></label>
      <p class="muted" style="margin:-4px 0 8px;grid-column:1/-1">لو سيبته فاضي، إيراد الصنف بيروح لحساب «إيرادات المبيعات» زي الأول. لو اخترت حساب، إيراد الصنف ده بس يتحوّل عليه في الفاتورة والمردود.</p>
      ${id ? `<label class="f full"><span><input type="checkbox" name="active" ${it.active ? 'checked' : ''}> نشط</span></label>` : ''}
      <label class="f" data-open><span>كمية افتتاحية${id ? ' (رصيد أول المدة)' : ' (اختياري)'}</span><input name="open_qty" type="number" step="0.001" min="0" value="${id && Number(ob.qty) > 0 ? ob.qty : ''}" placeholder="0"></label>
      <label class="f" data-open>المخزن<select name="open_wh">${whOpts(id ? ob.warehouse_id : null)}</select></label>
      <div class="actions"><button type="submit">حفظ</button>${id ? `<button type="button" class="ghost" style="color:#b3261e" onclick="deleteAccItem(${id})">حذف الصنف</button>` : ''}<button type="button" class="ghost" onclick="this.closest('.modal-bg').remove()">إلغاء</button></div>
    </form>`);
  window.aiTypeToggle = (v) => {
    const svc = v === 'service';
    document.querySelectorAll('#aiForm [data-open]').forEach((e) => { e.style.display = svc ? 'none' : ''; });
  };
  aiTypeToggle(bg.querySelector('[name=item_type]').value);
  bg.querySelector('#aiForm').onsubmit = async (ev) => {
    ev.preventDefault();
    const fd = new FormData(ev.target);
    const bsel = fd.get('brand_id');
    const gsel = fd.get('group_id');
    const body = { code: fd.get('code'), name: fd.get('name'), brand_id: bsel && bsel !== 'legacy' ? Number(bsel) : null, brand: bsel === 'legacy' ? String(it.brand || '') : '', unit: fd.get('unit'), vat_code: fd.get('vat_code'), price: fd.get('price'), cost: fd.get('cost'), wholesale_price: fd.get('wholesale_price'), hs_code: fd.get('hs_code'), track_stock: fd.get('item_type') !== 'service', rev_account: fd.get('rev_account') || null, active: id ? fd.has('active') : true, min_stock: fd.get('min_stock'), category: gsel === 'legacy' ? String(it.category || '') : '', group_id: gsel && gsel !== 'legacy' ? Number(gsel) : null };
    { const prices = {};
      for (const c of (state.accCurs || [])) { const v = fd.get('fxp_' + c.code); prices[c.code] = v === null || v === '' ? '' : Number(v); }
      if (Object.keys(prices).length) body.prices = prices; }
    const oq = Number(fd.get('open_qty')) || 0;
    if (!id && oq > 0 && !fd.get('open_wh')) return toast('اختر مخزنًا للكمية الافتتاحية', true);
    const obChanged = id ? (Math.abs(oq - Number(ob.qty || 0)) > 0.0005 || (oq > 0 && Number(fd.get('open_wh')) !== Number(ob.warehouse_id))) : false;
    try {
      const r = await api(id ? '/api/acc/items/' + id : '/api/acc/items', id ? 'PUT' : 'POST', body);
      if (!id && oq > 0 && body.track_stock) await api('/api/acc/stock/adjust', 'POST', { item_id: r.id, warehouse_id: Number(fd.get('open_wh')), qty: oq, unit_cost: fd.get('cost'), date: todayStr(), note: 'رصيد افتتاحي' });
      // في التعديل: لو الكمية الافتتاحية اتغيرت، بنستبدل حركة «رصيد افتتاحي» بالكمية والتكلفة الجديدة (من غير ما نلمس أي حركة تانية)
      if (id && obChanged) await api('/api/acc/ob/stock/save', 'POST', { rows: [{ item_id: Number(id), qty: oq, unit_cost: fd.get('cost'), warehouse_id: Number(fd.get('open_wh')) || null }] });
      bg.remove(); toast('تم الحفظ'); VIEWS.acc_items(); } catch (e) { toast(e.message, true); }
  };
}

window.deleteAccItem = async (id) => {
  const it = (state.accItems || []).find((x) => Number(x.id) === Number(id)) || {};
  if (!await appConfirm('حذف الصنف «' + (it.name || '') + '» نهائيًا؟ لا يمكن التراجع.')) return;
  try {
    await api('/api/acc/items/' + id, 'DELETE');
    const bg = document.querySelector('.modal-bg'); if (bg) bg.remove();
    toast('اتحذف الصنف'); VIEWS.acc_items();
  } catch (e) { toast(e.message || 'مينفعش يتحذف', true); }
};
function adjustStock(id) {
  const it = state.accItems.find((x) => x.id === id);
  if (!state.accWhs.length) return toast('أضف مخزنًا الأول', true);
  const bg = modal('رصيد / تسوية: ' + esc(it.name), `
    <form id="stForm">
      <label class="f">المخزن<select name="warehouse_id">${state.accWhs.filter((w) => w.active).map((w) => `<option value="${w.id}">${esc(w.name)}</option>`).join('')}</select></label>
      <label class="f">الكمية (موجب يزيد، سالب ينقص)<input name="qty" type="number" step="0.001" required></label>
      <label class="f">تكلفة الوحدة (للزيادة، اختياري)<input name="unit_cost" type="number" step="0.01" min="0" placeholder="متوسط التكلفة الحالي"></label>
      <label class="f"><span>التاريخ <span class="req">*</span><small class="hint">من التقويم</small></span><span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(todayStr())}" onchange="dtSync(this);if(window.invFxHint)invFxHint()" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="date" value="${todayStr()}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
      <label class="f">ملاحظة<input name="note" placeholder="رصيد افتتاحي"></label>
      <div class="actions"><button type="submit">حفظ</button><button type="button" class="ghost" onclick="this.closest('.modal-bg').remove()">إلغاء</button></div>
    </form>`);
  bg.querySelector('#stForm').onsubmit = async (ev) => {
    ev.preventDefault();
    const fd = new FormData(ev.target);
    try { await api('/api/acc/stock/adjust', 'POST', { item_id: id, warehouse_id: Number(fd.get('warehouse_id')), qty: Number(fd.get('qty')), unit_cost: fd.get('unit_cost'), date: fd.get('date'), note: fd.get('note') }); bg.remove(); toast('تم'); VIEWS.acc_items(); } catch (e) { toast(e.message, true); }
  };
}

function editWh(id) {
  const w = id ? state.accWhs.find((x) => x.id === id) : { name: '', active: 1 };
  const bg = modal(id ? 'تعديل مخزن' : 'مخزن جديد', `
    <form id="whForm">
      <label class="f full">الاسم<input name="name" required value="${esc(w.name)}"></label>
      <label class="f full">الفرع<select name="branch_id">${(state.accBranches || []).filter((b) => b.active !== 0).map((b) => `<option value="${b.id}" ${Number(w.branch_id) === Number(b.id) ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select></label>
      ${id ? `<label class="f full"><span><input type="checkbox" name="active" ${w.active ? 'checked' : ''}> نشط</span></label>` : ''}
      <div class="actions"><button type="submit">حفظ</button><button type="button" class="ghost" onclick="this.closest('.modal-bg').remove()">إلغاء</button></div>
    </form>`);
  bg.querySelector('#whForm').onsubmit = async (ev) => {
    ev.preventDefault();
    const fd = new FormData(ev.target);
    try { await api(id ? '/api/acc/warehouses/' + id : '/api/acc/warehouses', id ? 'PUT' : 'POST', { name: fd.get('name'), branch_id: Number(fd.get('branch_id')) || null, active: id ? fd.has('active') : true }); bg.remove(); toast('تم الحفظ'); VIEWS.acc_items(); } catch (e) { toast(e.message, true); }
  };
}

async function accSettings() {
  const s = await api('/api/acc/settings');
  const bg = modal('إعدادات الضريبة والفاتورة', `
    <form id="asForm">
      <label class="f">نسبة القيمة المضافة العادية %<input name="acc_vat_std" type="number" step="0.01" value="${s.acc_vat_std}"></label>
      <label class="f">نسبة ضريبة الجدول %<input name="acc_vat_table" type="number" step="0.01" value="${s.acc_vat_table}"></label>
      <label class="f">خصم وإضافة — نسبة المنتجات %<input name="acc_wht_goods" type="number" step="0.01" min="0" max="100" value="${Number(s.acc_wht_goods) || 0}"><small class="muted">بتتحسب أوتوماتيك على كل بند منتج في الفواتير</small></label>
      <label class="f">خصم وإضافة — نسبة الخدمات %<input name="acc_wht_services" type="number" step="0.01" min="0" max="100" value="${Number(s.acc_wht_services) || 0}"><small class="muted">بتتحسب أوتوماتيك على كل بند خدمة</small></label>
      <label class="f">رقم التسجيل الضريبي للشركة<input name="acc_tax_reg_no" value="${esc(s.acc_tax_reg_no)}"></label>
      <label class="f">بادئة رقم الفاتورة<input name="acc_invoice_prefix" value="${esc(s.acc_invoice_prefix)}"></label>
      <label class="f full">عنوان الشركة على الفاتورة<input name="acc_address" value="${esc(s.acc_address)}"></label>
      <label class="f full">ملاحظة أسفل الفاتورة<input name="acc_invoice_footer" value="${esc(s.acc_invoice_footer)}"></label>
      <label class="f full"><span><input type="checkbox" name="acc_prices_include_vat" ${s.acc_prices_include_vat === '1' ? 'checked' : ''}> الأسعار المُدخلة شاملة الضريبة</span></label>
      <label class="f full"><span><input type="checkbox" name="acc_allow_negative_stock" ${s.acc_allow_negative_stock === '1' ? 'checked' : ''}> السماح بالبيع بأكثر من رصيد المخزون</span></label>
      <label class="f full"><span><input type="checkbox" name="acc_transfers_mode" ${s.acc_transfers_mode === '1' ? 'checked' : ''}> شركة تحويلات (فودافون كاش / إنستاباي) — يظهر رقم الموبايل والعمولة والشبكة في سندات القبض والصرف</span></label>
      <label class="f full"><span><input type="checkbox" name="acc_contracting_mode" ${s.acc_contracting_mode === '1' ? 'checked' : ''}> موديول المقاولات — المشروعات وجداول الكميات والمستخلصات (يظهر قسم «المقاولات» في القائمة)</span></label>
      <p class="muted full">النسب الافتراضية 14% و5% حسب قانون الضريبة على القيمة المضافة. راجع محاسبك قبل الاعتماد عليها لكل صنف.</p>
      <div class="actions"><button type="submit">حفظ</button><button type="button" class="ghost" onclick="this.closest('.modal-bg').remove()">إلغاء</button></div>
    </form>`);
  bg.querySelector('#asForm').onsubmit = async (ev) => {
    ev.preventDefault();
    const fd = new FormData(ev.target);
    const body = {};
    for (const k of ['acc_vat_std', 'acc_vat_table', 'acc_wht_goods', 'acc_wht_services', 'acc_tax_reg_no', 'acc_invoice_prefix', 'acc_address', 'acc_invoice_footer']) body[k] = fd.get(k);
    body.acc_prices_include_vat = fd.has('acc_prices_include_vat') ? '1' : '0';
    body.acc_allow_negative_stock = fd.has('acc_allow_negative_stock') ? '1' : '0';
    body.acc_transfers_mode = fd.has('acc_transfers_mode') ? '1' : '0';
    body.acc_contracting_mode = fd.has('acc_contracting_mode') ? '1' : '0';
    try { await api('/api/acc/settings', 'PUT', body); bg.remove(); toast('تم الحفظ'); router(); } catch (e) { toast(e.message, true); }
  };
}

// ---------- العملاء والموردون ----------
function partiesView(kind) {
  const isC = kind === 'customer';
  return async () => {
    const list0 = await api('/api/acc/parties?kind=' + kind);
    const stype = isC ? 'all' : 'trade';   // قائمة الموردين للبضاعة بس — موردو الأصول ليهم قائمتهم
    if (!isC) state.suppList = 'trade';
    const list = stype === 'all' ? list0 : list0.filter((p) => (p.supplier_type || 'trade') === stype);
    state.accParties = list0; state.accKind = kind;
    const tot = list.reduce((t, p) => t + p.balance, 0);
    const totAr = list.reduce((t, p) => t + Number(p.ledger_balance || 0), 0);
    const totAdv = list.reduce((t, p) => t + Number(p.advance_balance || 0), 0);
    // v617: إجمالي الدفعات المقدمة غير المخصصة لكل عميل (رصيد 2402) — عمود معلوماتي
    const advMap = {};
    if (isC) { try { for (const a of (await api('/api/acc/defer-advances')) || []) { const k = Number(a.party_id) || 0; advMap[k] = Number(advMap[k] || 0) + Number(a.available || 0); } } catch (e) {} }
    const rows = list.map((p) => `
      <tr class="${p.active ? '' : 'muted'}"><td>${esc(p.code)}</td><td>${esc(p.name)}${isC && p.cust_type === 'export' ? ' <span style="display:inline-block;background:#eef2ff;color:#3730a3;border-radius:10px;padding:1px 8px;font-size:11px;font-weight:600">تصدير</span>' : ''}</td><td>${esc(p.phone)}</td><td>${esc(p.tax_id)}</td>
      <td class="num">${isC ? n2(Number(p.ledger_balance || 0)) : n2(p.balance)}</td>
      ${isC ? '' : `<td class="num">${Number(p.sub_balance || 0) > 0.004 ? n2(p.sub_balance) : '—'}</td>`}
      <td class="num">${isC ? (Number(p.advance_balance || 0) > 0.004 ? n2(p.advance_balance) : '—') : (Number(advMap[p.id] || 0) > 0.004 ? n2(advMap[p.id]) : '—')}</td>
      ${isC ? `<td class="num ${p.balance > 0 ? 'pos' : ''}"><b>${n2(p.balance)}</b></td>` : ''}
      <td class="num"><div style="display:flex;gap:4px;flex-wrap:wrap;min-width:170px"><button class="sm ghost" onclick="editParty(${p.id})">تعديل</button>
      <button class="sm" onclick="location.hash='#/${isC ? 'acc_cstatement' : 'acc_sstatement'}?party=${p.id}'">كشف حساب</button>${isC ? ` <button class="sm ghost" onclick="location.hash='#/acc_cfollow?party=${p.id}'">متابعة</button>` : ''} ${isC ? `<button class="sm ghost" onclick="receiptModal(${p.id})">تحصيل</button>` : `<button class="sm ghost" onclick="payModal(${p.id})">سداد</button>`} <button class="sm danger" onclick="delParty(${p.id})">حذف</button></div></td></tr>`).join('');
    render(isC ? 'acc_customers' : 'acc_suppliers', `
      <div class="card">
        <h2>${isC ? 'العملاء' : 'الموردون'}<button class="sm" style="float:left" onclick="editParty()">+ ${isC ? 'عميل' : 'مورد'} جديد</button></h2>
        <div class="kpis small">
          <div class="kpi accent"><div class="kn">${n2(tot)}</div><div class="kl">${isC ? 'إجمالي مديونية العملاء = 1201 + 2402' : 'الرصيد الافتتاحي للموردين'}</div></div>
          ${isC ? `<div class="kpi"><div class="kn">${n2(totAr)}</div><div class="kl">مدين 1201 — أرصدة العملاء</div></div><div class="kpi"><div class="kn">${n2(totAdv)}</div><div class="kl">دفعات مقدمة 2402 — التزام علينا</div></div>` : ''}
        </div>
        <div class="table-wrap"><table class="grid"><thead><tr><th>الكود</th><th>الاسم</th><th>التليفون</th><th>الرقم الضريبي</th><th>${isC ? 'مدين 1201' : 'الرصيد (مشتريات)'}</th>${isC ? '' : '<th title="مستخلصات مقاولي الباطن والمحتجزات — التزام منفصل عن رصيد المشتريات">مستحقات مستخلصات</th>'}<th title="دفعة مقدمة مقبوضة ولم اتخصصتش على فاتورة — على حساب 2402">${isC ? 'دفعات مقدمة 2402' : 'دفعة مقدمة غير مخصصة'}</th>${isC ? '<th>الصافي</th>' : ''}<th></th></tr></thead>
        <tbody>${rows || `<tr><td colspan="${isC ? 8 : 8}" class="muted">لا يوجد بعد.</td></tr>`}</tbody></table></div>
        ${isC ? '' : (() => { const st = list.reduce((t, p) => t + Number(p.sub_balance || 0), 0); return st > 0.004 ? `<p style="margin:8px 0 0;padding:8px 12px;background:#f6f8f9;border-radius:8px"><b>مستحقات مستخلصات (مقاولو الباطن + المحتجزات): ${n2(st)}</b> — بند منفصل، مش داخل في عمود الرصيد فوق. الرصيد فوق = مشتريات المورد فقط.</p>` : ''; })()}
        <p class="muted" style="margin-top:8px">${isC ? 'مدين 1201 = رصيد حساب العميل في الدفتر. دفعات مقدمة 2402 = مبالغ مقبوضة قبل الفاتورة (التزام علينا). الصافي = الفرق بينهم، والموجب يعني مستحق لنا على العميل.' : 'هذه القائمة لموردي البضاعة فقط. الرصيد الموجب = مبلغ مستحق للمورد علينا. موردو الأصول الثابتة لا يظهرون هنا — يظهرون في قائمة الموردين على بند الأصل في فاتورة الشراء.'}</p>
      </div>`);
  };
}
window.delParty = async (id) => {
  const p = (state.accParties || []).find((x) => x.id === id); if (!p) return;
  if (!await appConfirm('حذف ' + (state.accKind === 'supplier' ? 'المورد' : 'العميل') + ' «' + p.name + '» نهائيًا؟ (بيتحذف بس لو مالوش أي حركة)')) return;
  try { await api('/api/acc/parties/' + id, 'DELETE'); toast('اتحذف'); VIEWS[state.accKind === 'supplier' ? 'acc_suppliers' : 'acc_customers'](); } catch (e) { toast(e.message, true); }
};
VIEWS.acc_customers = partiesView('customer');
VIEWS.acc_suppliers = partiesView('supplier');

// ---------- موردين أصول ثابتة: قائمة لوحدها جانب موردين البضاعة ----------
const ASS_ST = { q: '' };
VIEWS.acc_assetsuppliers = async () => {
  state.suppList = 'asset';
  const list0 = (await api('/api/acc/parties?kind=supplier')).filter((p) => (p.supplier_type || 'trade') === 'asset');
  state.accParties = list0; state.accKind = 'supplier';
  const tot = list0.reduce((t, p) => t + Number(p.balance || 0), 0);
  const rows = list0.map((p) => {
    const hay = [p.code, p.name, p.acct_code, p.phone, p.tax_id].join(' ').toLowerCase();
    return `<tr class="${p.active ? '' : 'muted'}" data-s="${esc(hay)}">
      <td>${esc(p.code)}</td>
      <td><a href="#/acc_assetsuppliers" onclick="state.accKind='supplier';editParty(${p.id});return false">${esc(p.name)}</a></td>
      <td dir="ltr" style="font-family:monospace">${esc(p.acct_code || '—')}</td>
      <td>${esc(p.phone)}</td><td>${esc(p.tax_id)}</td>
      <td class="num ${p.balance > 0 ? 'neg' : ''}">${n2(p.balance)}</td>
      <td class="num"><div style="display:flex;gap:4px;flex-wrap:wrap;min-width:210px">
        <button class="sm ghost" onclick="state.accKind='supplier';editParty(${p.id})">تعديل</button>
        ${p.acct_id ? `<button class="sm ghost" onclick="location.hash='#/acc_account?id=${p.acct_id}'">الحساب</button>` : ''}
        <button class="sm" onclick="location.hash='#/acc_sstatement?party=${p.id}'">كشف حساب</button>
        <button class="sm ghost" onclick="payModal(${p.id})">سداد</button>
        <button class="sm danger" onclick="delParty(${p.id})">حذف</button></div></td></tr>`;
  }).join('');
  render('acc_assetsuppliers', `
    <div class="card">
      <h2>موردين أصول ثابتة<button class="sm" style="float:left" onclick="editPartyAsset()">+ مورد جديد</button></h2>
      <div class="row no-print" style="gap:10px;margin-bottom:8px;flex-wrap:wrap">
        <label class="f" style="max-width:340px">بحث<input type="search" id="assQ" placeholder="بالاسم أو كود المورد أو كود الحساب" value="${esc(ASS_ST.q)}"></label>
      </div>
      <div class="kpis small"><div class="kpi accent"><div class="kn">${n2(tot)}</div><div class="kl">إجمالي المستحق لموردين الأصول</div></div>
        <div class="kpi"><div class="kn" id="assCnt">${list0.length}</div><div class="kl">عدد الموردين</div></div></div>
      <div class="table-wrap"><table class="grid"><thead><tr><th>الكود</th><th>الاسم</th><th>كود الحساب</th><th>التليفون</th><th>الرقم الضريبي</th><th>الرصيد</th><th></th></tr></thead>
      <tbody id="assBody">${rows || '<tr><td colspan="7" class="muted">لا يوجد موردون أصول ثابتة بعد. اضغط «+ مورد جديد».</td></tr>'}</tbody></table></div>
      <p class="muted" style="margin-top:8px">دول الموردين اللي بنشتري منهم أصول ثابتة بس. حساباتهم كلها تحت «موردين أصول ثابتة 2103» في شجرة الحسابات، وفواتير شراء الأصول هي اللي بتتحسب عليهم — مش فواتير البضاعة.</p>
    </div>`);
  const q = document.getElementById('assQ');
  if (q) q.oninput = () => {
    ASS_ST.q = q.value.trim().toLowerCase();
    let shown = 0;
    document.querySelectorAll('#assBody tr[data-s]').forEach((tr) => {
      const ok = !ASS_ST.q || (tr.dataset.s || '').includes(ASS_ST.q);
      tr.style.display = ok ? '' : 'none'; if (ok) shown++;
    });
    const c = document.getElementById('assCnt'); if (c) c.textContent = shown;
  };
};
window.editPartyAsset = () => { state.accKind = 'supplier'; state.suppPreset = 'asset'; editParty(); };

window.partyTypeToggle = (v) => {
  document.querySelectorAll('#pForm [data-ex]').forEach((e) => { e.style.display = v === 'export' ? '' : 'none'; });
  const cs = document.querySelector('#pForm [name=currency]');
  if (cs && v === 'export' && cs.value === 'EGP' && Array.from(cs.options).some((o) => o.value === 'USD')) cs.value = 'USD';
};
async function editParty(id) {
  const kind = state.accKind;
  const presetType = (!id && kind === 'supplier' && state.suppPreset) ? state.suppPreset : null;
  if (presetType) state.suppPreset = null;
  const p = id ? state.accParties.find((x) => x.id === id) : { code: '', name: '', phone: '', address: '', tax_id: '', opening_balance: 0, active: 1, supplier_type: presetType || 'trade' };
  // عملات شاشة العملات، عشان تختار عملة الكارت (افتراضي جنيه)
  let curs = [];
  try { const l = await api('/api/acc/currencies'); curs = (Array.isArray(l) ? l : []).filter((c) => c && c.active !== 0).map((c) => String(c.code).toUpperCase()); } catch (e) { curs = []; }
  if (!curs.includes('EGP')) curs.unshift('EGP');
  // عملة الكارت: المحفوظة، ولو فاضية بنفس القاعدة القديمة (خارجي = دولار، غيره = جنيه)
  const pcur = String(p.currency || (kind === 'customer' && p.cust_type === 'export' ? 'USD' : 'EGP')).toUpperCase();
  if (!curs.includes(pcur)) curs.push(pcur);
  const natural = kind === 'customer' ? 'D' : 'C';
  const obRaw = Number(p.opening_balance) || 0;
  const obAmt0 = Math.abs(obRaw) || '';
  const obSide0 = obRaw ? (obRaw > 0 ? natural : (natural === 'D' ? 'C' : 'D')) : natural;
  const bg = modal((id ? 'تعديل ' : 'جديد: ') + (kind === 'customer' ? 'عميل' : 'مورد'), `
    <form id="pForm">
      <label class="f">الكود (يُولَّد تلقائيًا لو فاضي)<input name="code" value="${esc(p.code)}"></label>
      <label class="f">الاسم<input name="name" required value="${esc(p.name)}"></label>
      ${kind === 'supplier' ? `<label class="f">نوع المورد<select name="supplier_type"><option value="trade" ${(p.supplier_type || 'trade') === 'trade' ? 'selected' : ''}>مورد بضاعة</option><option value="asset" ${p.supplier_type === 'asset' ? 'selected' : ''}>مورد أصول ثابتة</option></select><small class="muted">مورد الأصول حساباته تحت «موردين أصول ثابتة 2103»</small></label>` : ''}
      <label class="f">العملة (افتراضي جنيه — سطر الرصيد الافتتاحي بياخدها)<select name="currency">${curs.map((c) => `<option value="${esc(c)}" ${c === pcur ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
      <label class="f">التليفون<input name="phone" value="${esc(p.phone)}"></label>
      ${kind === 'customer' ? `<label class="f">نوع العميل<select name="cust_type" onchange="partyTypeToggle(this.value)"><option value="local" ${(p.cust_type || 'local') === 'local' ? 'selected' : ''}>محلي</option><option value="export" ${p.cust_type === 'export' ? 'selected' : ''}>خارجي / تصدير</option></select><small class="muted">الخارجي فواتيره بتطلع بورقة فاتورة تصدير، وعملته بتتحول دولار افتراضيًا — غيّرها من خانة العملة</small></label>` : ''}
      <label class="f">الرقم الضريبي${kind === 'customer' ? ' / السجل التجاري' : ''}<input name="tax_id" value="${esc(p.tax_id)}"></label>
      ${kind === 'customer' ? `<label class="f" data-ex>الدولة<input name="ex_country" value="${esc(p.ex_country || '')}" placeholder="مثال: السعودية"></label>
      <label class="f" data-ex>ميناء الوصول<input name="ex_port" value="${esc(p.ex_port || '')}" placeholder="مثال: جدة"></label>
      <label class="f" data-ex>شرط التسليم (Incoterms)<input name="ex_incoterm" value="${esc(p.ex_incoterm || '')}" placeholder="فاضي = يتكتب في الفاتورة" list="incolist"><datalist id="incolist">${['FOB', 'CIF', 'CFR', 'EXW', 'FCA', 'CPT', 'CIP', 'DAP', 'DPU', 'DDP'].map((x) => `<option value="${x}">`).join('')}</datalist></label>` : ''}
      <label class="f">أيام الأجل (net)<input name="term_days" type="number" min="0" step="1" inputmode="numeric" value="${p.term_days === null || p.term_days === undefined ? '' : p.term_days}" placeholder="فاضي = التعمير على تاريخ الفاتورة"></label>
      <label class="f">نوع السداد الافتراضي<select name="payment_term"><option value="" ${!p.payment_term ? 'selected' : ''}>غير محدد</option><option value="cash" ${p.payment_term === 'cash' ? 'selected' : ''}>نقدي</option><option value="credit" ${p.payment_term === 'credit' ? 'selected' : ''}>آجل</option><option value="accrual" ${p.payment_term === 'accrual' ? 'selected' : ''}>استحقاق</option></select><small class="muted">بينزل تلقائي في مستندات الطرف، وتقدر تغيّره في المستند نفسه</small></label>
      <label class="f">نوع الطرف<select name="is_company"><option value="0" ${Number(p.is_company) ? '' : 'selected'}>فرد</option><option value="1" ${Number(p.is_company) ? 'selected' : ''}>شركة</option></select><small class="muted">الشركة بس عليها خصم وإضافة</small></label>
      <label class="f full">العنوان<input name="address" value="${esc(p.address)}"></label>
      <label class="f">رصيد أول المدة (المبلغ)<input name="opening_balance" type="number" step="0.01" min="0" inputmode="decimal" value="${obAmt0}"></label>
      <label class="f">حد الائتمان (اختياري)<input name="credit_limit" type="number" step="0.01" min="0" inputmode="decimal" value="${p.credit_limit === null || p.credit_limit === undefined ? '' : p.credit_limit}" placeholder="فاضي = غير محدد"></label>
      ${kind === 'customer' ? `<label class="f">سياسة السعر<select name="price_policy"><option value="retail" ${(p.price_policy || 'retail') === 'retail' ? 'selected' : ''}>تجزئة</option><option value="wholesale" ${p.price_policy === 'wholesale' ? 'selected' : ''}>جملة</option></select><small class="muted">تحدد السعر الذي يُوضع تلقائيًا في بنود عروض الأسعار وفواتير البيع</small></label>` : ''}
      <label class="f">مدين/دائن<select name="ob_side"><option value="D" ${obSide0 === 'D' ? 'selected' : ''}>مدين${natural === 'D' ? ' (عليه لنا)' : ''}</option><option value="C" ${obSide0 === 'C' ? 'selected' : ''}>دائن${natural === 'C' ? ' (له علينا)' : ''}</option></select></label>
      ${id ? `<label class="f full"><span><input type="checkbox" name="active" ${p.active ? 'checked' : ''}> نشط</span></label>` : ''}
      <div class="actions"><button type="submit">حفظ</button><button type="button" class="ghost" onclick="this.closest('.modal-bg').remove()">إلغاء</button></div>
    </form>`);
  if (bg.querySelector('[name=cust_type]')) partyTypeToggle(bg.querySelector('[name=cust_type]').value);
  bg.querySelector('#pForm').onsubmit = async (ev) => {
    ev.preventDefault();
    const fd = new FormData(ev.target);
    const obAmt = Math.abs(Math.round((Number(fd.get('opening_balance')) || 0) * 100) / 100);
    const obSide = fd.get('ob_side') === 'C' ? 'C' : 'D';
    const obSigned = obAmt === 0 ? 0 : (obSide === natural ? obAmt : -obAmt);
    const body = { kind, code: fd.get('code'), name: fd.get('name'), phone: fd.get('phone'), tax_id: fd.get('tax_id'), address: fd.get('address'), opening_balance: obSigned, active: id ? fd.has('active') : true, credit_limit: String(fd.get('credit_limit') || '').trim() === '' ? null : Number(fd.get('credit_limit')), price_policy: fd.get('price_policy') || 'retail', is_company: fd.get('is_company') === '1' ? 1 : 0, payment_term: fd.get('payment_term') || null, term_days: String(fd.get('term_days') || '').trim() === '' ? null : Number(fd.get('term_days')) };
    body.currency = String(fd.get('currency') || 'EGP').toUpperCase();
    if (kind === 'supplier') body.supplier_type = fd.get('supplier_type') || 'trade';
    if (kind === 'customer') {
      body.cust_type = fd.get('cust_type') === 'export' ? 'export' : 'local';
      body.ex_country = String(fd.get('ex_country') || '').trim();
      body.ex_port = String(fd.get('ex_port') || '').trim();
      body.ex_incoterm = String(fd.get('ex_incoterm') || '').trim();
    }
    try {
      await api(id ? '/api/acc/parties/' + id : '/api/acc/parties', id ? 'PUT' : 'POST', body); bg.remove(); toast('تم الحفظ');
      VIEWS[kind === 'customer' ? 'acc_customers' : (state.suppList === 'asset' ? 'acc_assetsuppliers' : 'acc_suppliers')]();
    } catch (e) { toast(e.message, true); }
  };
}

async function setCredit(id, val) {
  const list = await api('/api/acc/parties?kind=customer');
  const p = list.find((x) => Number(x.id) === Number(id)) || {};
  const body = { kind: 'customer', code: p.code, name: p.name, phone: p.phone, tax_id: p.tax_id, address: p.address, opening_balance: p.opening_balance, active: p.active, credit_limit: String(val || '').trim() === '' ? null : Number(val) };
  try { await api('/api/acc/parties/' + id, 'PUT', body); toast('تم حفظ حد الائتمان'); router(); } catch (e) { toast(e.message, true); }
}
async function reminderPrep(id) {
  const ag = await api('/api/acc/aging?party_id=' + id);
  const co = (state.company && state.company.name) || '';
  const txt = 'السيد/ ' + ag.party.name + '\nتحية طيبة،\nرصيد حسابكم' + (co ? ' لدى ' + co : '') + ' حتى ' + ag.as_of + ' هو ' + n2(ag.total) + ' ج.م، عبارة عن ' + ag.count + ' فاتورة' + (ag.oldest ? '، أقدمها ' + ag.oldest.number + ' بتاريخ ' + ag.oldest.date : '') + '.\nبرجاء مراجعة كشف الحساب وسداد المستحق. شكراً لتعاملكم معنا.';
  modal('رسالة تذكير (للمراجعة فقط — مش هتتبعت)', '<p class="muted">النص جاهز للمراجعة. لا يوجد إرسال من النظام.</p><textarea id="remTxt" rows="9" style="width:100%">' + esc(txt) + '</textarea><div class="actions"><button type="button" class="ghost" onclick="navigator.clipboard&&navigator.clipboard.writeText(document.getElementById(\'remTxt\').value);toast(\'اتنقل\')">نسخ</button><button type="button" class="ghost" onclick="this.closest(\'.modal-bg\').remove()">إغلاق</button></div>');
}
function receiptModal(partyId, invoiceId, maxAmt) { return voucherModal('receipt', partyId, invoiceId, maxAmt); }

// ---------- فواتير المبيعات ----------
const KIND_TAG = { return: 'مردود', scn: 'إشعار دائن', sdn: 'إشعار مدين', preturn: 'مردودات', pcn: 'إشعار دائن', pdn: 'إشعار مدين' };
VIEWS.acc_sales = async () => {
  const month = new URLSearchParams(location.hash.split('?')[1] || '').get('month') || '';
  const q = month ? `?from=${month}-01&to=${month}-31` : '';
  const allInv = await api('/api/acc/invoices' + q);
  // المردودات ليها شاشتها لوحدها — مش بتظهر في فواتير المبيعات ولا في كروتها
  const list = allInv.filter((i) => (i.kind || 'sale') !== 'return');
  const live = list.filter((i) => i.status === 'posted');
  const sum = (k) => live.reduce((t, i) => t + i[k], 0);
  const rows = list.map((i) => `
    <tr class="${i.status === 'void' ? 'muted' : ''}"><td>${esc(i.number)}${KIND_TAG[i.kind] ? ` <small class="muted">${KIND_TAG[i.kind]}</small>` : ''}${i.doc_type === 'export' ? ' <small class="muted">تصدير</small>' : ''}</td><td class="num">${i.date}</td><td>${esc(i.party_name)}</td><td>${esc(i.branch_name || '—')}</td>
    <td class="num">${n2(i.subtotal)}</td><td class="num">${Number(i.discount_total) ? n2(i.discount_total) : '—'}</td><td class="num">${n2(i.vat_total)}</td><td class="num"><b>${n2(i.total)}</b></td>
    <td class="num">${n2(i.paid)}</td><td class="num ${i.remaining > 0 ? 'neg' : ''}">${n2(i.remaining)}</td><td>${i.status === 'void' ? 'ملغاة' : (i.return_state === 'full' ? 'مردود بالكامل' : i.return_state === 'partial' ? 'مردود جزئي' : '')}</td>
    <td class="num"><button class="sm ghost" onclick="location.hash='#/acc_invoice?id=${i.id}'">عرض</button></td></tr>`).join('');
  render('acc_sales', `
    <div class="card">
      <h2>فواتير المبيعات <span style="float:left"><button class="sm" onclick="location.hash='#/acc_newinvoice'">+ فاتورة جديدة</button></span></h2>
      <div class="no-print" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px"><button class="sm ghost" onclick="location.hash='#/acc_rep_sinv'">📊 تقرير المبيعات</button><button class="sm ghost" onclick="location.hash='#/acc_rep_returns'">↩ تقرير المردودات</button><button class="sm ghost" onclick="location.hash='#/acc_rep_notes'">📝 إشعارات الخصم والإضافة</button></div>
      <form class="row no-print fbar" onsubmit="event.preventDefault();location.hash='#/acc_sales'+(this.month.value?'?month='+this.month.value:'')">
        <label class="f">الشهر<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="شهر/سنة" value="${moyOf(month)}" onchange="dtmSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="month" name="month" value="${month}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtmOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label><button type="submit" class="ghost">عرض</button>
      </form>
      <div class="kpis small">
        <div class="kpi"><div class="kn">${n2(sum('subtotal'))}</div><div class="kl">المبيعات قبل الضريبة</div></div>
        <div class="kpi"><div class="kn">${n2(sum('vat_total'))}</div><div class="kl">ضريبة القيمة المضافة</div></div>
        <div class="kpi accent"><div class="kn">${n2(sum('total'))}</div><div class="kl">الإجمالي</div></div>
        <div class="kpi"><div class="kn">${n2(sum('remaining'))}</div><div class="kl">غير محصّل</div></div>
      </div>
      <div class="table-wrap"><table class="grid"><thead><tr><th>الرقم</th><th>التاريخ</th><th>العميل</th><th>الفرع</th><th>قبل الضريبة</th><th>الخصم</th><th>الضريبة</th><th>الإجمالي</th><th>المحصّل</th><th>المتبقي</th><th></th><th></th></tr></thead>
      <tbody>${rows || '<tr><td colspan="12" class="muted">لا توجد فواتير.</td></tr>'}</tbody></table></div>
    </div>`);
};

window.fxOpenHtml = (s) => !(s.fx_open && s.fx_open.length) ? '' : `<div class="card" style="margin:12px 0"><h3 style="margin:0 0 8px">الرصيد المفتوح بالعملة الأجنبية</h3><div class="table-wrap"><table class="grid"><thead><tr><th>الفاتورة</th><th>العملة</th><th>المتبقي بالعملة</th><th>سعر الفاتورة</th><th>بالجنيه بسعر الفاتورة</th></tr></thead><tbody>${s.fx_open.map((r) => `<tr><td><a href="#/acc_invoice?id=${r.id}">${esc(r.number)}</a></td><td>${esc(r.currency)}</td><td class="num">${Number(r.fx_open).toLocaleString('en-US', { minimumFractionDigits: 2 })}</td><td class="num">${Number(r.fx_rate)}</td><td class="num">${Number(r.egp_open).toLocaleString('en-US', { minimumFractionDigits: 2 })}</td></tr>`).join('')}</tbody></table></div></div>`;
// ---- فواتير التصدير: قائمة مستقلة، كل واحدة بورقتها الثنائية اللغة ----
VIEWS.acc_packinglist = async () => {
  const id = new URLSearchParams(location.hash.split('?')[1] || '').get('id');
  if (!id) return needDoc('acc_packinglist', 'قائمة التعبئة', 'اختار الفاتورة التصديرية من القايمة الأول، وبعدين افتح قائمة التعبئة.', '#/acc_exports', 'الفواتير التصديرية');
  const inv = await api('/api/acc/invoices/' + id);
  render('acc_exports', `<div class="no-print docbar"><button class="sm ghost" onclick="history.back()">رجوع</button><button class="sm" onclick="window.print()">طباعة</button><button class="sm ghost" onclick="location.hash='#/acc_invoice?id=${inv.id}'">الفاتورة</button></div>
    <div class="card print-area">${packingListHtml({ doc: inv.export_doc || {}, docNo: inv.number, date: inv.date, lines: inv.lines.map((l) => ({ code: l.hs_code || l.item_code || '', desc: l.description, qty: l.qty, unit: l.unit })) })}</div>`);
};
VIEWS.acc_coo = async () => {
  const id = new URLSearchParams(location.hash.split('?')[1] || '').get('id');
  if (!id) return needDoc('acc_coo', 'شهادة المنشأ', 'اختار الفاتورة التصديرية من القايمة الأول، وبعدين افتح شهادة المنشأ.', '#/acc_exports', 'الفواتير التصديرية');
  const inv = await api('/api/acc/invoices/' + id);
  render('acc_exports', `<div class="no-print docbar"><button class="sm ghost" onclick="history.back()">رجوع</button><button class="sm" onclick="window.print()">طباعة</button><button class="sm ghost" onclick="location.hash='#/acc_invoice?id=${inv.id}'">الفاتورة</button></div>
    <div class="card print-area">${certOriginHtml({ doc: inv.export_doc || {}, docNo: inv.number, date: inv.date, lines: inv.lines.map((l) => ({ code: l.hs_code || l.item_code || '', desc: l.description, qty: l.qty, unit: l.unit })) })}</div>`);
};
VIEWS.acc_exports = async () => {
  const allInv = await api('/api/acc/invoices');
  const list = allInv.filter((i) => i.doc_type === 'export' && (i.kind || 'sale') === 'sale');
  const rows = list.map((i) => `<tr class="${i.status === 'void' ? 'muted' : ''}"><td>${esc(i.number)}</td><td class="num">${esc(i.date)}</td><td>${esc(i.party_name)}</td><td class="num">${esc(i.currency || 'USD')} ${n2(Number(i.fx_total) || Number(i.total))}</td><td class="num">${n2(i.total)}</td><td class="num">${n2(i.paid)}</td><td class="num ${Number(i.remaining) > 0 ? 'neg' : ''}">${n2(i.remaining)}</td><td>${i.status === 'void' ? 'ملغاة' : 'مرحّل'}</td><td class="num"><button class="sm ghost" onclick="location.hash='#/acc_invoice?id=${i.id}'">عرض</button></td></tr>`).join('');
  render('acc_exports', `<div class="card"><h2>فواتير التصدير <span style="float:left"><button class="sm" onclick="location.hash='#/acc_newinvoice'">+ فاتورة تصدير</button></span></h2>
    <p class="muted">الفاتورة بتطلع برقمها الخاص (EXP-) وبورقة عربي/إنجليزي للجمارك وغرفة التجارة والبنك، وض.ق.م 0%. بتتعمل من عميل نوعه «خارجي / تصدير».</p>
    <div class="table-wrap"><table class="grid"><thead><tr><th>الرقم</th><th>التاريخ</th><th>المستورد</th><th>الإجمالي بالعملة</th><th>بالجنيه</th><th>المحصّل</th><th>المتبقي</th><th>الحالة</th><th></th></tr></thead><tbody>${rows || '<tr><td colspan="9" class="muted">لا توجد فواتير تصدير.</td></tr>'}</tbody></table></div></div>`);
};
// عملة الفاتورة: اختيار عملة أجنبية + سعر اختياري (من غيره بيتاخد سعر يوم الفاتورة من جدول الأسعار ويتقفل على الفاتورة)
window.fxFieldsHtml = (curs) => `<label class="f">العملة<select name="currency" onchange="document.getElementById('fxRateBox').style.display=this.value==='EGP'?'none':'';invFxHint()">${(curs || [{ code: 'EGP' }]).map((c) => `<option value="${esc(c.code)}">${esc(c.code)}</option>`).join('')}</select></label><label class="f" id="fxRateBox" style="display:none">سعر الصرف<input name="fx_rate" type="number" step="any" min="0" readonly style="background:#eef2f5" placeholder="من جدول الأسعار"><div class="muted" id="fxRateSrc" style="font-size:12px;margin-top:2px"></div><label style="display:inline-flex;gap:6px;align-items:center;font-size:12px;margin-top:4px"><input type="checkbox" id="fxRateManual" onchange="invFxHint()"> تعديل يدوي للسعر</label></label><span class="muted" id="fxHint" style="align-self:center"></span>`;
window.invFxHint = () => {
  const f = document.querySelector('#invForm, #docForm'); const h = document.getElementById('fxHint'); if (!f || !h) return;
  const c = f.currency && f.currency.value;
  h.textContent = c && c !== 'EGP' ? 'الأسعار بتتكتب بـ ' + c + '. يأخذ البند سعر الصنف بهذه العملة إذا كان مسجلًا في بطاقة الصنف؛ وإن لم يكن مسجلًا يُحوَّل من سعر الجنيه بسعر يوم الفاتورة ويُعلَّم على السطر.' : '';
  // v704: سعر الصرف بيتقرا من جدول الأسعار المؤرخ — والتعديل اليدوي ورا تشيك بوكس
  const box = document.getElementById('fxRateBox'), inp = f.querySelector('input[name="fx_rate"]'), src = document.getElementById('fxRateSrc'), chk = document.getElementById('fxRateManual');
  if (box && inp) {
    const fxCur = c && c !== 'EGP';
    box.style.display = fxCur ? '' : 'none';
    if (fxCur) {
      const dt = (f.date && f.date.value) || (typeof todayStr === 'function' ? todayStr() : '');
      const x = (typeof fxRateFor === 'function') ? fxRateFor(c, dt) : null;
      const manual = !!(chk && chk.checked);
      inp.readOnly = !manual; inp.style.background = manual ? '' : '#eef2f5';
      if (!manual) inp.value = x ? String(Number(x.rate)) : '';
      if (src) {
        if (!x) src.innerHTML = '<span style="color:#b3261e">لا يوجد سعر مسجّل لـ ' + c + ' في ' + (dt || 'هذا التاريخ') + ' — حدّث جدول الأسعار أو افتح «تعديل يدوي».</span>';
        else src.textContent = (typeof fxN === 'function' ? fxN(x.rate, 5) : x.rate) + ' · سعر ' + (typeof dmyD === 'function' ? dmyD(x.start_date) : x.start_date) + ' ' + (x.source === 'cbe' ? 'من البنك المركزي' : 'سعر يدوي مسجّل');
      }
    }
  }
  if (typeof invRepriceLines === 'function') invRepriceLines();
};
window.fxBody = (fd) => {
  const c = fd.get('currency');
  if (!c || c === 'EGP') return {};
  const chk = document.getElementById('fxRateManual');
  const manual = !!(chk && chk.checked);
  return { currency: c, fx_rate: manual ? (fd.get('fx_rate') || null) : null };
};
// خصم من دفعة مقدمة على فاتورة المبيعات: بيسدد رصيد العميل بس (مدين 2402 / دائن حساب العميل) — من غير إيراد
window.invAdvLoad = async () => {
  const box = document.getElementById('advBox'); if (!box) return;
  const ps = document.querySelector('#invForm [name=party_id]');
  const pid = ps ? Number(ps.value) : 0;
  if (!pid) { box.innerHTML = ''; return; }
  let advs = [];
  try { advs = (await api('/api/acc/defer-advances?party_id=' + pid)) || []; } catch (e) { advs = []; }
  advs = (advs || []).filter((a) => Number(a.available) > 0.004);
  if (!advs.length) { box.innerHTML = ''; return; }
  // v680: لو الفاتورة مسحوبة من أمر بيع، الدفعة المربوطة بالأمر بتيجي الأول وبتتختار لوحدها
  const ordId = state.fromOrder ? Number(state.fromOrder.id) : 0;
  advs = advs.slice().sort((a, b) => (Number(b.order_id) === ordId && ordId ? 1 : 0) - (Number(a.order_id) === ordId && ordId ? 1 : 0));
  box.innerHTML = `<div class="row" style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end;margin:8px 0;padding:8px;border:1px solid #e5e7eb;border-radius:10px;background:#f8fafc">
    <label class="f" style="min-width:240px">دفعة مقدمة متاحة<select name="advance_voucher_id"><option value="">— بدون —</option>${advs.map((a) => `<option value="${a.id}" data-avail="${a.available}" data-order="${a.order_id || ''}">${esc(a.voucher_no)} · متاح ${n2(a.available)}${a.order_no ? ' · أمر بيع ' + esc(a.order_no) : ''}${a.adv_status_label ? ' · ' + esc(a.adv_status_label) : ''}</option>`).join('')}</select></label>
    <label class="f" style="max-width:190px">خصم من الدفعة المقدمة<input name="advance_amount" type="number" step="0.01" min="0" value="0" oninput="invAdvHint()"></label>
    <button type="button" class="sm ghost" onclick="invAdvLoad()" title="تحديث قايمة الدفعات المتاحة">تحديث الدفعات</button>
    <span class="muted" id="advHint" style="align-self:center;font-size:12.5px"></span></div>`;
  const sel = box.querySelector('[name=advance_voucher_id]');
  if (sel) sel.onchange = () => { const am = box.querySelector('[name=advance_amount]'); if (am) am.value = '0'; invAdvHint(); };
  // v683: الدفعة المتاحة بتتختار لوحدها لو فيه واحدة بس (المبلغ بيفضل صفر لحد ما يكتبه بنفسه)،
  // ولو الفاتورة من أمر بيع بتتختار دفعة الأمر — عشان القايمة ماتفتحش على «بدون» والدفعة موجودة
  if (sel) {
    // دفعة الأمر الأول (لو الفاتورة من أمر بيع)، وبعدها لو فيه دفعة متاحة واحدة بس تتختار هي —
    // حتى لو الفاتورة من أمر والدفعة القديمة غير مربوطة بأمر (الدفعات القديمة شغالة بالعميل زي الأول)
    const mOrd = ordId ? advs.find((a) => Number(a.order_id) === ordId) : null;
    if (mOrd) sel.value = String(mOrd.id);
    else if (advs.length === 1) sel.value = String(advs[0].id);
  }
  invAdvHint();
};
window.invAdvHint = () => {
  const box = document.getElementById('advBox'); if (!box) return;
  const sel = box.querySelector('[name=advance_voucher_id]');
  const am = box.querySelector('[name=advance_amount]');
  const h = box.querySelector('#advHint');
  if (!sel || !am || !h) return;
  const o = sel.selectedOptions[0];
  const avail = o ? Number(o.dataset.avail || 0) : 0;
  if (!sel.value) { h.textContent = ''; return; }
  let v = Number(am.value) || 0;
  if (v > avail + 0.004) { v = avail; am.value = String(avail); }
  h.textContent = v > 0 ? ('القيد: 2402 إيرادات مقدمة مدين ' + n2(v) + ' / حساب العميل دائن ' + n2(v) + ' — من غير إيراد') : 'اكتب المبلغ (المتاح ' + n2(avail) + ')';
};
VIEWS.acc_newinvoice = async () => {
  const [items, whs, parties, st, reps, brs, fxCurs, fxr] = await Promise.all([api('/api/acc/items'), api('/api/acc/warehouses'), api('/api/acc/parties?kind=customer'), api('/api/acc/settings'), api('/api/acc/salesreps'), api('/api/acc/branches').catch(() => []), api('/api/acc/currencies').catch(() => []), api('/api/acc/fxrates').catch(() => ({ rates: [] }))]);
  state.inv = { items: items.filter((i) => i.active), st, lines: [], stockWarn: true, parties: parties || [], defer: true, fxrates: (fxr && fxr.rates) || [] };
  const whOpts = whs.filter((w) => w.active).map((w) => `<option value="${w.id}">${esc(w.name)}</option>`).join('');
  render('acc_sales', `
    <div class="card inv-form">
      <h2>فاتورة مبيعات جديدة</h2>
      ${parties.length ? '' : '<p class="neg">أضف عميلًا من صفحة «العملاء» الأول.</p>'}
      <form id="invForm">
        <div class="inv-block"><div class="inv-block-h">بيانات الفاتورة</div>
        <div class="row inv-grid">
          <label class="f"><span>العميل <span class="req">*</span><small class="hint">من قائمة الاختيار</small></span><select name="party_id" required onchange="invPartyType()"><option value="">اختر</option>${parties.filter((p) => p.active).map((p) => `<option value="${p.id}" data-stype="trade">${esc(p.name)}</option>`).join('')}</select><small class="muted" id="partyTypeHint"></small></label>
          <label class="f">التاريخ<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(todayStr())}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="date" value="${todayStr()}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
          <label class="f">الاستحقاق<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="due_date" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
          ${fxFieldsHtml(fxCurs)}
          <label class="f">مندوب المبيعات<select name="rep_id"><option value="">— بدون —</option>${reps.filter((r) => Number(r.active)).map((r) => `<option value="${r.id}">${esc(r.code)} - ${esc(r.name)}</option>`).join('')}</select></label>
          <label class="f">مصاريف نقل (اختياري)<input id="transportInp" name="transport" type="number" step="0.01" min="0" placeholder="0" oninput="calcInv()"></label>
          <label class="f">الفرع<select name="branch_id">${(brs || []).filter((b) => Number(b.active)).map((b) => `<option value="${b.id}"${Number(b.main) ? ' selected' : ''}>${esc(b.code)} - ${esc(b.name)}</option>`).join('')}</select></label>
          <label class="f"><span>المخزن <span class="req">*</span><small class="hint">من قائمة الاختيار</small></span><select name="warehouse_id"><option value="">—</option>${whOpts}</select></label>
        </div></div>
        <div id="fromOrderBox" class="no-print"></div>
        <div id="expBox" class="no-print" style="display:none"></div>
        <div id="advBox" class="no-print"></div>
        <div class="inv-block"><div class="inv-block-h">بنود الفاتورة</div>
        <div id="manual">
        ${taxOptsHtml(true)}
        <div class="table-wrap"><table class="grid doc-lines fixed" id="invLines"><colgroup>${['15%','12%','6%','8%','6%','13%','9%','7%','10%','8%','6%'].map((w) => `<col style="width:${w}">`).join('')}</colgroup><thead><tr><th>الصنف</th><th>الوصف</th><th>الكمية</th><th>السعر</th><th>خصم البند %</th><th>ض.ق.م</th><th>خصم وإضافة</th><th title="عدد الشهور التي يُوزع عليها إيراد البند — فارغ = إيراد فوري">تأجيل (شهور)</th><th title="شهر بداية فك التأجيل — فاضي = شهر الفاتورة">بداية التأجيل</th><th class="li-totalcol">الإجمالي</th><th></th></tr></thead><tbody></tbody></table></div>
        <p class="inv-addline"><button type="button" class="sm ghost" onclick="addInvLine()">+ بند</button> <button type="button" class="sm" onclick="pullOrderModal()">سحب من طلبية</button></p></div></div>
        <div class="row inv-grid">
          <label class="f">المدفوع الآن<input name="paid_now" type="number" step="0.01" min="0" value="0"></label>
          <label class="f">طريقة الدفع<select name="method">${Object.entries(PAY_METHODS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
          <label class="f" style="flex:1">ملاحظة<input name="note"></label>
        </div>
        <p class="muted">الأسعار ${st.acc_prices_include_vat === '1' ? 'شاملة' : 'غير شاملة'} الضريبة (من إعدادات الضريبة). بعد الحفظ لا تُعدَّل الفاتورة، وتُلغى وتُصدر من جديد لو فيها خطأ. ${NOT_ETA}</p>
        <div class="inv-actions"><div class="inv-act-btns"><button type="submit" class="btn-save">إصدار الفاتورة</button><button type="button" class="btn-back ghost" onclick="location.hash='#/acc_sales'">رجوع</button></div><div id="invTotals" class="kpis small"></div></div>
      </form>
    </div>`);
  state.fromOrder = null;
  addInvLine();
  wireTaxOpts();
  { const dEl = document.querySelector('#invForm [name=date]');
    if (dEl) dEl.addEventListener('change', () => { if (typeof invRepriceLines === 'function') invRepriceLines(); }); }
  { const ps = document.querySelector('#invForm [name=party_id]');
    if (ps) ps.addEventListener('change', () => { if (typeof invExportToggle === 'function') invExportToggle(); });
  { const ps2 = document.querySelector('#invForm [name=party_id]');
    if (ps2) ps2.addEventListener('change', () => { if (typeof invAdvLoad === 'function') invAdvLoad(); }); }
    if (typeof invExportToggle === 'function') invExportToggle(); }
  document.getElementById('invForm').onsubmit = async (ev) => {
    ev.preventDefault();
    const fd = new FormData(ev.target);
    const fo = state.fromOrder;
    if (!fo) { const prep = docLinesPrep('#invLines'); if (!prep.ok) { unstickBtn(document.getElementById('invForm')); return toast(prep.msg, true); } }
    { const wc = whBranchCheck(); if (!wc.ok) { unstickBtn(document.getElementById('invForm')); return toast(wc.msg, true); } }
    const lines = fo ? [...document.querySelectorAll('#fromOrderBox .oq')].map((el) => ({ delivery_line_id: Number(el.dataset.id) || null, order_line_id: Number(el.dataset.ol) || null, qty: Number(el.value) })).filter((l) => l.qty > 0) : readInvLines();
    if (!lines.length) return toast('أضف بندًا واحدًا على الأقل', true);
    if (!stockShortBlock()) return;
    if (!await appConfirm('إصدار الفاتورة؟ لا تُعدَّل بعد الإصدار.')) return;
    try {
      // v601: نفس اللي بيتبعت من شاشة الفاتورة المباشرة — الفاتورة من إذن صرف/طلبية كمان لازم تنقل علم التصدير وبياناته والعملة وسعر الصرف
      // v684: خانة المخزن بتتقفل (disabled) لما الفاتورة مسحوبة من أمر/إذن، والحقل المقفول مش بيدخل في FormData —
      // فالمخزن كان بيروح null. بناخده من سطور الإذن نفسه (مخزن التسليم) بدل الحقل.
      const foWh = fo ? ([...new Set((fo.lines || []).map((l) => Number(l.warehouse_id)).filter(Boolean))][0] || null) : null;
      const r = await apiAck('/api/acc/invoices', 'POST', { ...(fo ? { order_id: fo.id } : taxBody()), party_id: fo ? fo.party_id : Number(fd.get('party_id')), ...fxBody(fd), ...(invIsExport() ? { doc_type: 'export', export: invExportBody() } : {}), date: fd.get('date'), due_date: fd.get('due_date') || null, rep_id: Number(fd.get('rep_id')) || null, transport: fd.get('transport') || 0, branch_id: Number(fd.get('branch_id')) || null, warehouse_id: fo ? foWh : (fd.get('warehouse_id') ? Number(fd.get('warehouse_id')) : null), advance_voucher_id: Number(fd.get('advance_voucher_id')) || null, advance_amount: Number(fd.get('advance_amount')) || 0, paid_now: fd.get('paid_now'), method: fd.get('method'), note: fd.get('note'), lines });
      toast('تم إصدار ' + r.number); location.hash = '#/acc_invoice?id=' + r.id;
    } catch (e) { toast(e.message, true); }
  };
};


// ---- منتقي الأصناف: بحث وأنت بتكتب + الرصيد (يتطبّق على كل بنود المستندات) ----
const arNorm = (s) => String(s == null ? '' : s).toLowerCase()
  .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
  .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/[ىي]/g, 'ي')
  .replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
  .replace(/\s+/g, ' ').trim();
const IPK = { stock: null, at: 0, loading: null, cat: '' };
async function ipStock(force) {
  if (!force && IPK.stock && Date.now() - IPK.at < 20000) return IPK.stock;
  if (IPK.loading) return IPK.loading;
  IPK.loading = api('/api/acc/stock').then((rows) => {
    const m = {};
    for (const r of rows) { const q = Number(r.qty) || 0; (m[r.item_id] = m[r.item_id] || { total: 0, whs: [] }).total += q; if (q !== 0) m[r.item_id].whs.push({ id: r.warehouse_id, name: r.warehouse, qty: q }); }
    IPK.stock = m; IPK.at = Date.now(); return m;
  }).catch(() => IPK.stock || {}).finally(() => { IPK.loading = null; });
  return IPK.loading;
}
function ipSearch(items, q) {
  const toks = arNorm(q).split(' ').filter(Boolean);
  if (!toks.length) return items.slice(0, 40);
  const out = [];
  for (const i of items) {
    const code = arNorm(i.code), name = arNorm(i.name), hay = code + ' ' + name;
    if (!toks.every((t) => hay.includes(t))) continue;
    let rank = 3;
    if (code === toks[0]) rank = 0; else if (code.startsWith(toks[0])) rank = 1; else if (name.startsWith(toks[0])) rank = 2;
    out.push({ i, rank });
  }
  out.sort((a, b) => a.rank - b.rank || String(a.i.code).localeCompare(String(b.i.code), 'ar', { numeric: true }));
  return out.slice(0, 40).map((x) => x.i);
}
let ipBox = null;
function ipClose() { if (ipBox) { ipBox.remove(); ipBox = null; } IPK.cat = ''; }
function attachItemPicker(sel, items, opt = {}) {
  sel.style.display = 'none';
  const inp = document.createElement('input');
  inp.type = 'text'; inp.className = 'ip-input'; inp.autocomplete = 'off'; inp.setAttribute('enterkeyhint', 'search');
  inp.placeholder = 'اكتب اسم الصنف';
  sel.parentNode.insertBefore(inp, sel);
  const label = (i) => i.code + ' - ' + i.name;
  const sync = () => { const it = items.find((x) => String(x.id) === String(sel.value)); inp.value = it ? label(it) : ''; };
  const whSel = () => { const f = inp.closest('form'); const w = f && f.querySelector('[name=warehouse_id]'); return w && w.value ? Number(w.value) : null; };
  const stockTxt = (i, st) => {
    if (!i.track_stock) return '<span class="ip-svc">خدمة</span>';
    const s = st && st[i.id]; const tot = s ? Math.round(s.total * 1000) / 1000 : 0;
    const w = whSel(); let cur = '';
    if (w && s) { const x = s.whs.find((y) => y.id === w); cur = ` · في المخزن المختار: <b>${Math.round((x ? x.qty : 0) * 1000) / 1000}</b>`; } else if (w) cur = ' · في المخزن المختار: <b>0</b>';
    const per = s && s.whs.length > 1 ? '<br><span class="ip-wh">' + s.whs.map((y) => esc(y.name) + ' ' + Math.round(y.qty * 1000) / 1000).join(' · ') + '</span>' : '';
    return `<span class="${tot > 0 ? 'ip-ok' : 'ip-zero'}">رصيد: <b>${tot}</b></span>${cur}${per}`;
  };
  let st = IPK.stock;
  const show = async () => {
    const rect = inp.getBoundingClientRect();
    if (!ipBox) { ipBox = document.createElement('div'); ipBox.className = 'ip-box'; document.body.appendChild(ipBox); }
    const below = window.innerHeight - rect.bottom;
    ipBox.style.cssText = `position:fixed;z-index:9999;left:${Math.max(6, Math.min(rect.left, window.innerWidth - 320))}px;width:${Math.min(Math.max(rect.width, 300), window.innerWidth - 12)}px;` + (below > 220 ? `top:${rect.bottom + 2}px;max-height:${Math.min(380, below - 10)}px` : `bottom:${window.innerHeight - rect.top + 2}px;max-height:${Math.min(380, rect.top - 10)}px`);
    ipBox._for = inp;
    const q = inp.dataset.q != null ? inp.dataset.q : inp.value;
    const typing = arNorm(q).length > 0;
    const cats = [...new Set(items.map((i) => String(i.category || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ar'));
    if (IPK.cat && !cats.includes(IPK.cat)) IPK.cat = '';
    const pool = IPK.cat ? items.filter((i) => String(i.category || '').trim() === IPK.cat) : items;
    const list = ipSearch(pool, q);
    const shown = typing ? list : list.slice(0, 12);
    const rows = shown.map((i) => `<div class="ip-row" data-id="${i.id}"><div class="ip-t"><b>${esc(i.code)}</b> ${esc(i.name)}</div><div class="ip-s">${stockTxt(i, st)} · سعر ${n2(i.price)}${i.category ? ' · ' + esc(i.category) : ''}</div></div>`).join('');
    const more = !typing && list.length > shown.length ? `<div class="ip-more">اكتب حرفين من اسم الصنف أو الكود للبحث في باقي الأصناف (${pool.length} صنف)</div>` : '';
    const catRow = cats.length ? `<div class="ip-catrow"><select class="ip-cat"><option value="">كل التصنيفات (${items.length})</option>${cats.map((c) => `<option value="${esc(c)}" ${c === IPK.cat ? 'selected' : ''}>${esc(c)} (${items.filter((i) => String(i.category || '').trim() === c).length})</option>`).join('')}</select></div>` : '';
    ipBox.innerHTML = catRow + (opt.free ? '<div class="ip-row ip-free" data-id=""><div class="ip-t">— بند حر (من غير صنف) —</div></div>' : '') + (rows || `<div class="ip-empty">${typing ? 'لا يوجد صنف بهذا الاسم' : 'اكتب حرفين من اسم الصنف أو الكود'}</div>`) + more;
    const pick = (r) => {
      sel.value = r.dataset.id; sync(); delete inp.dataset.q; ipClose();
      sel.dispatchEvent(new Event('change', { bubbles: true })); sel.dispatchEvent(new Event('input', { bubbles: true }));
      const row = inp.closest('tr'); const nx = row && (row.querySelector('.li-qty') || row.querySelector('.rc-qty') || row.querySelector('.is-qty') || row.querySelector('.wo-qty')); if (nx) { nx.focus(); nx.select && nx.select(); }
    };
    const catSel = ipBox.querySelector('.ip-cat');
    if (catSel) { catSel.onchange = () => { IPK.cat = catSel.value; show(); }; }
    ipBox.onmousedown = (e) => { if (e.target.closest('.ip-cat')) return; e.preventDefault(); };
    ipBox.onclick = (e) => { const r = e.target.closest('.ip-row'); if (r) pick(r); };
    ipBox.ontouchstart = (e) => { const r = e.target.closest('.ip-row'); if (r) { e.preventDefault(); pick(r); } };
  };
  const refresh = async () => { await show(); if (!st || Date.now() - IPK.at > 20000) { st = await ipStock(); if (ipBox && ipBox._for === inp) await show(); } };
  inp.addEventListener('focus', () => { inp.select(); inp.dataset.q = ''; st = IPK.stock; refresh(); });
  inp.addEventListener('input', () => { inp.dataset.q = inp.value; if (!inp.value && opt.free) { sel.value = ''; sel.dispatchEvent(new Event('change', { bubbles: true })); } st = IPK.stock; refresh(); });
  inp.addEventListener('blur', () => setTimeout(() => { const c = ipBox && ipBox.querySelector('.ip-cat'); if (c && document.activeElement === c) return; if (ipBox && ipBox._for === inp) ipClose(); sync(); delete inp.dataset.q; }, 300));
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); const r = ipBox && ipBox.querySelector('.ip-row:not(.ip-free)'); if (r) r.click(); } else if (e.key === 'Escape') ipClose(); });
  sync();
  return inp;
}

// بنعرض بس الأصول اللي لسه «لم يُستخدم بعد» ومن غير تكلفة: الفاتورة هي اللي بتحدد تكلفتها
// قائمة أسماء الأصول اللي بيديرها المستخدم + إضافة اسم جديد من نفس المكان
function assetNameOpts() {
  const list = (state.inv.anames || []).filter((n) => Number(n.active));
  return '<option value="">— اختر اسم الأصل —</option>' + list.map((n) => `<option value="${esc(n.name)}">${esc(n.name)}</option>`).join('') + '<option value="__new">+ اسم جديد…</option>';
}
async function assetNameAdd(sel) {
  const name = await appPrompt('اسم الأصل الجديد (مثال: غسالات):') || '';
  if (!name.trim()) { sel.value = ''; return; }
  try {
    const r = await api('/api/acc/asset-names', 'POST', { name: name.trim() });
    if (!(state.inv.anames || []).some((x) => x.name === r.name)) state.inv.anames.push(r);
    document.querySelectorAll('#invLines .li-aname').forEach((el) => { const cur = el.value; el.innerHTML = assetNameOpts(); el.value = cur === '__new' ? '' : cur; });
    sel.value = r.name;
    toast('اتضاف «' + r.name + '» للقائمة');
  } catch (e) { toast(e.message, true); sel.value = ''; }
}
function assetPickOpts() {
  const list = (state.inv.assets || []).filter((a) => a.status === 'active' && !Number(a.in_use) && !(Number(a.cost) > 0.004) && !a.invoice_id);
  return '<option value="">— أصل جديد —</option>' + list.map((a) => `<option value="${a.id}">${esc(a.code)} — ${esc(a.full_name || a.name)} (من غير تكلفة)</option>`).join('');
}
function accPickOpts(sel, code) {
  const list = (state.inv.accs || []).filter((a) => !Number(a.is_group));
  return '<option value="">— اختر حساب —</option>' + list.map((a) => `<option value="${a.id}" ${(sel ? Number(a.id) === Number(sel) : String(a.code) === String(code)) ? 'selected' : ''}>${esc(a.code)} — ${esc(a.full_name || a.name)}</option>`).join('');
}
function assetGroupFill(sel) {
  const ar = sel.closest('.li-assetrow'); if (!ar) return;
  const o = sel.options[sel.selectedIndex]; if (!o || !o.value) return;
  if (o.dataset.life) ar.querySelector('.la-life').value = o.dataset.life;
  const set = (cls, v) => { const el = ar.querySelector(cls); if (el && v) el.value = v; };
  set('.la-acc', o.dataset.a); set('.la-dep', o.dataset.d); set('.la-accum', o.dataset.c);
}
// مورد الفاتورة لازم يطابق نوع البنود: بنود أصول = مورد أصول ثابتة بس، وبنود بضاعة = مورد بضاعة بس
// اختيار نوع المورد (بضاعة / أصول) بيقلّي القايمة على النوع ده، وبيحدد نوع البنود الجديدة
// v733: نوع المورد مش اختيار في الشاشة — بيتحدد من المستند نفسه (بند أصل ← موردين أصول، غير كده ← موردين)
function setSupType(ty) {
  if (!state.inv) return;
  ty = ty === 'asset' ? 'asset' : 'trade';
  const sel = document.querySelector('#invForm [name=party_id]');
  const all = (state.inv.partiesAll && state.inv.partiesAll[ty]) || null;
  if (state.inv.supType === ty && (!sel || !all || sel.dataset.suptype === ty)) return;
  state.inv.supType = ty;
  if (!sel || !all) return;
  const keep = sel.value;
  sel.innerHTML = '<option value="">اختر</option>' + all.filter((p) => p.active).map((p) => `<option value="${p.id}" data-stype="${p.supplier_type || 'trade'}">${esc(p.name)}</option>`).join('');
  sel.dataset.suptype = ty;
  state.inv.parties = all;
  if (keep && all.some((p) => String(p.id) === String(keep))) sel.value = keep;
  else if (keep) { sel.value = ''; toast(ty === 'asset' ? 'المستند محدد على موردين أصول ثابتة — اختر المورد' : 'المستند محدد على الموردين — اختر المورد', true); }
}
function invSupKind() {
  if (!state.inv) return;
  if (state.inv.assetOnly) { setSupType('asset'); invPartyFilter(); return; }
  if (state.inv.supLocked) { setSupType(state.inv.supLocked); invPartyFilter(); return; }
  if (!(state.inv.purchase || state.inv.assetLines)) { setSupType('trade'); return; }
  const kinds = [...document.querySelectorAll('#invLines tbody tr.docline .li-kind')].map((s) => s.value);
  setSupType(kinds.includes('asset') ? 'asset' : 'trade');
  invPartyFilter();
}
// اختيار المورد نفسه بيحدد نوع البنود الجديدة
// سياسة سعر العميل: «جملة» بتاخد سعر الجملة لو متسجل، ولو فاضي بترجع لسعر التجزئة
function invPricePolicy() {
  const s = state.inv || {};
  if (s.purchase || s.costPrice) return 'retail';
  const p = (s.parties || []).find((x) => Number(x.id) === Number(s.partyId));
  return p && p.price_policy === 'wholesale' ? 'wholesale' : 'retail';
}
function invItemPrice(it) {
  if (!it) return 0;
  const w = Number(it.wholesale_price) || 0;
  return invPricePolicy() === 'wholesale' && w > 0 ? w : (Number(it.price) || 0);
}
// عملة المستند وتاريخه: الفاتورة بعملة أجنبية بيكتب فيها السعر بالعملة دي
function invDocCur() { const f = document.querySelector('#invForm, #docForm'); const v = f && f.currency ? f.currency.value : 'EGP'; return v || 'EGP'; }
function invDocDate() { const f = document.querySelector('#invForm, #docForm'); return f && f.date && f.date.value ? f.date.value : todayStr(); }
// سعر يوم المستند من جدول الأسعار (نفس اليوم أو آخر سعر منشور قبله — مفيش اختراع سعر)
function invRateOn(cur, date) {
  const rs = ((state.inv && state.inv.fxrates) || []).filter((r) => String(r.from_cur) === String(cur) && String(r.start_date) <= String(date)).sort((a, b) => (a.start_date < b.start_date ? 1 : -1));
  return rs[0] ? Number(rs[0].rate) : 0;
}
// سعر البند: سعر الصنف بالعملة لو مسجل، وإلا تحويل سعر الجنيه بسعر يوم المستند (ومعلّم على السطر)
function invLinePrice(it) {
  const cur = invDocCur();
  if (!it) return { price: 0, src: 'none' };
  if (cur === 'EGP') return { price: invItemPrice(it), src: 'egp' };
  // فاتورة شراء: السعر سعر المورد، فمفيش سعر بيع بالعملة يتاخد — بيتحوّل من التكلفة وبيتعلم على السطر
  if (state.inv && state.inv.purchase) {
    const rate = invRateOn(cur, invDocDate());
    const base = invItemPrice(it);
    if (!(rate > 0)) return { price: base, src: 'norate', cur };
    return { price: Math.round((base / rate) * 100) / 100, src: 'conv', cur, rate };
  }
  const own = it.prices && it.prices[cur] != null ? Number(it.prices[cur]) : null;
  if (own != null && own >= 0) return { price: own, src: 'own', cur };
  const rate = invRateOn(cur, invDocDate());
  const base = invItemPrice(it);
  if (!(rate > 0)) return { price: base, src: 'norate', cur };
  return { price: Math.round((base / rate) * 100) / 100, src: 'conv', cur, rate };
}
function invLinePriceTag(tr, info) {
  const el = tr && tr.querySelector('.li-fxsrc');
  if (!el) return;
  if (info.src === 'own') { el.textContent = 'سعر ' + info.cur + ' مسجل للصنف'; el.style.color = '#0f766e'; }
  else if (info.src === 'conv') { el.textContent = 'سعر محوّل من الجنيه بسعر ' + info.rate; el.style.color = '#b45309'; }
  else if (info.src === 'norate') { el.textContent = 'لا يوجد سعر ' + info.cur + ' للصنف ولا سعر يوم — اكتب السعر'; el.style.color = '#b45309'; }
  else el.textContent = '';
}
function invApplyLinePrice(tr, it) {
  if (!tr || !it) return;
  const info = invLinePrice(it);
  tr.querySelector('.li-price').value = info.price;
  delete tr.dataset.priceManual;
  tr.dataset.priceSrc = info.src;
  invLinePriceTag(tr, info);
}
// تغيير عملة المستند أو تاريخه: البنود اللي مااتعدلتش بإيده بيتحسب لها السعر من جديد
function invRepriceLines() {
  if (!state.inv) return;
  document.querySelectorAll('#invLines tbody tr.docline').forEach((tr) => {
    if (tr.dataset.priceManual === '1') return;
    const sel = tr.querySelector('.li-item');
    const it = sel && sel.value ? (state.inv.items || []).find((x) => Number(x.id) === Number(sel.value)) : null;
    if (!it) return;
    invApplyLinePrice(tr, it);
  });
  if (typeof calcInv === 'function') calcInv();
}
// ---- فاتورة التصدير: نوع عميل خارجي + ورقة ثنائية اللغة بنفس سعر الصرف المقفول ----
function invPartyRec() {
  const s = state.inv || {};
  const sel = document.querySelector('#invForm [name=party_id]');
  const id = sel ? Number(sel.value) : Number(s.partyId || 0);
  return (s.parties || []).find((p) => Number(p.id) === id) || null;
}
function invIsExport() { const p = invPartyRec(); return !!(p && p.cust_type === 'export'); }
function invExportBody() {
  const f = document.querySelector('#invForm');
  const g = (n) => (f && f[n] ? String(f[n].value || '').trim() : '');
  return { exporter_name: g('ex_exporter_name'), exporter_address: g('ex_exporter_address'), exporter_tax: g('ex_exporter_tax'), exporter_reg: g('ex_exporter_reg'), importer_name: g('ex_importer_name'), importer_country: g('ex_importer_country'), importer_address: g('ex_importer_address'), importer_id: g('ex_importer_id'), incoterm: g('ex_incoterm'), port_loading: g('ex_port_loading'), port_discharge: g('ex_port_discharge'), country_origin: g('ex_country_origin') };
}
window.invExportToggle = () => {
  const box = document.getElementById('expBox');
  const f = document.querySelector('#invForm');
  if (!box || !f) return;
  const p = invPartyRec();
  const isEx = !!(p && p.cust_type === 'export');
  box.style.display = isEx ? '' : 'none';
  if (!isEx) return;
  // عملة العميل الخارجي: دولار افتراضيًا، وخانة العملة في الفاتورة تفضل مفتوحة لو الحالة مختلفة
  const cur = String(p.currency || 'USD').toUpperCase();
  if (f.currency && f.currency.value !== cur) { f.currency.value = cur; f.currency.dispatchEvent(new Event('change', { bubbles: true })); }
  const st = (state.inv && state.inv.st) || {};
  const co = (typeof sheetCo === 'function') ? sheetCo() : {};
  const inc = ['FOB', 'CIF', 'CFR', 'EXW', 'FCA', 'CPT', 'CIP', 'DAP', 'DPU', 'DDP'];
  box.innerHTML = `<div class="card" style="margin:8px 0;padding:10px">
    <h3 style="margin:0 0 6px">بيانات فاتورة التصدير</h3>
    <div class="row" style="display:flex;gap:10px;flex-wrap:wrap">
      <label class="f">المُصدِّر<input name="ex_exporter_name" value="${esc(co.name || '')}"></label>
      <label class="f">الرقم الضريبي للمُصدِّر<input name="ex_exporter_tax" value="${esc(co.tax || '')}"></label>
      <label class="f">سجل المُصدِّرين<input name="ex_exporter_reg" placeholder="من بطاقة المصدر"></label>
      <label class="f full">عنوان المُصدِّر<input name="ex_exporter_address" value="${esc(co.address || '')}"></label>
      <label class="f">المستورد<input name="ex_importer_name" value="${esc(p.name || '')}"></label>
      <label class="f">الدولة<input name="ex_importer_country" value="${esc(p.ex_country || '')}"></label>
      <label class="f">الرقم الضريبي/التجاري للمستورد<input name="ex_importer_id" value="${esc(p.tax_id || '')}"></label>
      <label class="f full">عنوان المستورد<input name="ex_importer_address" value="${esc(p.address || '')}"></label>
      <label class="f">Incoterms<input name="ex_incoterm" value="${esc(p.ex_incoterm || '')}" list="incolist2"><datalist id="incolist2">${inc.map((x) => `<option value="${x}">`).join('')}</datalist></label>
      <label class="f">ميناء الشحن<input name="ex_port_loading"></label>
      <label class="f">ميناء الوصول<input name="ex_port_discharge" value="${esc(p.ex_port || '')}"></label>
      <label class="f">بلد المنشأ<input name="ex_country_origin"></label>
    </div>
    <p class="muted" style="margin:4px 0 0">هذه الفاتورة بتطلع برقمها الخاص (EXP-) وبورقة «فاتورة تصدير» عربي وإنجليزي، وض.ق.م 0%.</p>
  </div>`;
  document.querySelectorAll('#invLines .li-vat').forEach((s2) => { const tr = s2.closest('tr'); if (tr && !tr.dataset.vatManual) s2.value = 'zero'; });
  if (typeof calcInv === 'function') calcInv();
};
// تغيير العميل: أسعار البنود اللي مااتعدلتش بإيده بتتحدّث حسب سياسته
function invPartyPriceRefresh() {
  const s = state.inv;
  if (!s) return;
  const sel = document.querySelector('#invForm [name=party_id]');
  s.partyId = sel && sel.value ? Number(sel.value) : null;
  const pol = invPricePolicy();
  document.querySelectorAll('#invLines tbody tr.docline').forEach((tr) => {
    if (tr.dataset.priceManual === '1') return;
    const sEl = tr.querySelector('.li-item');
    const it = sEl && sEl.value ? (s.items || []).find((x) => Number(x.id) === Number(sEl.value)) : null;
    if (!it) return;
    invApplyLinePrice(tr, it);
  });
  const hint = document.getElementById('partyTypeHint');
  if (hint) {
    const SUF = 'الأسعار بأسعار الجملة';
    let base = hint.dataset.polBase;
    if (base == null) { base = (hint.textContent || '').replace(SUF, '').replace(/·\s*$/, '').trim(); hint.dataset.polBase = base; }
    hint.textContent = pol === 'wholesale' ? (base ? base + ' · ' : '') + SUF : base;
  }
  if (typeof calcInv === 'function') calcInv();
}
// ضريبة الخصم والإضافة في الفاتورة: مفتاح تفعيل زي ض.ق.م، مفتوح افتراضي لو الطرف شركة (بنسبته الافتراضية)
// ومقفول لو فرد. المستخدم يقدر يغيّره في أي فاتورة. النسبة مش بتتخترع: صفر لو الطرف مش محدد له نسبة
function applyPartyWhtDefault() {
  const sel = document.querySelector('#invForm [name=party_id]');
  const w = document.getElementById('whtOn'), box = document.getElementById('whtBox');
  if (!sel || !w || !box) return;
  const p = (state.inv && state.inv.parties || []).find((x) => String(x.id) === String(sel.value));
  const company = !!(p && Number(p.is_company) === 1);
  w.checked = company;   // الشركة بس عليها خصم وإضافة، والفرد مفيش — والنسب بتتحسب أوتوماتيك من الإعدادات
  box.style.display = company ? '' : 'none';
  if (typeof calcInv === 'function') calcInv();
}
function invPartyType() {
  if (!state.inv) return;
  applyPartyWhtDefault();                       // خصم وإضافة: مفعّل افتراضي للشركة ومقفول للفرد
  invPartyPriceRefresh();                       // أسعار البنود تتبع سياسة العميل (تجزئة/جملة)
  if (!(state.inv.purchase || state.inv.assetLines)) return;
  const sel = document.querySelector('#invForm [name=party_id]');
  if (!sel) return;
  const o = sel.options[sel.selectedIndex];
  const ty = o && o.value ? (o.dataset.stype || 'trade') : 'trade';
  state.inv.supType = ty;
  // البنود الفاضية بتتحول على طول على نوع المورد المختار — في التلات شاشات (الفاتورة كمان، إلا لو بنودها جاية من إذن)
  if (state.inv.assetLines || state.inv.purchase) {
    document.querySelectorAll('#invLines tbody tr.docline').forEach((tr) => {
      const k = tr.querySelector('.li-kind');
      if (!k) return;
      const an = tr.querySelector('.li-aname');
      const d = tr.querySelector('.li-desc');
      const pr = tr.querySelector('.li-price');
      const blank = !(an && an.value && an.value !== '__new') && !(d && d.value.trim()) && !(Number(pr && pr.value) > 0);
      if (!blank) return;
      k.value = ty === 'asset' ? 'asset' : 'item';
      invLineKind(tr);
    });
    calcInv();
  }
  invPartyFilter();
}
function invPartyFilter() {
  if (!state.inv || !(state.inv.purchase || state.inv.assetLines)) return;
  const sel = document.querySelector('#invForm [name=party_id]');
  if (!sel) return;
  // الفاتورة: القفل في الاتجاهين (أصول ← مورد أصول، بضاعة ← مورد بضاعة). عرض السعر/أمر الشراء: بيقفل على موردين الأصول بس لما يكون فيه بند أصل، وغير كده زي ما هو
  const selOpt = sel.options[sel.selectedIndex];
  const ty = selOpt && selOpt.value ? (selOpt.dataset.stype || 'trade') : '';
  const kinds = [...document.querySelectorAll('#invLines tbody tr.docline .li-kind')].map((s) => s.value);
  const hasA = kinds.includes('asset'), hasI = kinds.some((k) => k !== 'asset');
  const hint = document.getElementById('partyTypeHint');
  let msg = '';
  if (hasA && hasI) msg = 'المستند فيه بنود أصل وبنود بضاعة مع بعض — افصلهم في مستندين.';
  else if (hasA && ty === 'trade') msg = 'المورد المختار «مورد بضاعة» وفيه بند أصل ثابت — بدّل المورد لمورد أصول ثابتة، أو رجّع البند «صنف».';
  else if (hasI && ty === 'asset' && state.inv.purchase) msg = 'المورد المختار «مورد أصول ثابتة» والبنود بضاعة — بدّل المورد لمورد بضاعة، أو حوّل البند «أصل».';
  if (hint) hint.textContent = msg;
}
function invLineKind(tr) {
  const k = tr.querySelector('.li-kind') ? tr.querySelector('.li-kind').value : 'item';
  const isA = k === 'asset';
  if (typeof invSupKind === 'function' && !state.inv.assetOnly) setTimeout(() => { try { invSupKind(); } catch (e) {} }, 0);
  const ar = tr.nextElementSibling && tr.nextElementSibling.classList.contains('li-assetrow') ? tr.nextElementSibling : null;
  const itemSel = tr.querySelector('.li-item');
  // v732: لو فيه خانة بحث عن الصنف، القايمة المخفية بتفضل مخفية — مش بنرجّعها للعرض
  const hasPicker = !!(itemSel.parentNode && itemSel.parentNode.querySelector('.ip-input'));
  itemSel.style.display = (isA || hasPicker) ? 'none' : '';
  // بند الأصل: خانة الأصناف وصندوق بحث الأصناف والتصنيفات بيتشالوا نهائيًا — اسم الأصل بيتكتب في خانة الوصف
  const ipInp = itemSel.parentNode ? itemSel.parentNode.querySelector('.ip-input') : null;
  if (ipInp) { ipInp.style.display = isA ? 'none' : ''; ipInp.disabled = isA; }
  if (isA && typeof ipClose === 'function') ipClose();
  tr.querySelector('.li-asset').style.display = isA ? '' : 'none';
  const q = tr.querySelector('.li-qty'); q.disabled = false; q.min = isA ? 1 : 0;
  const d = tr.querySelector('.li-desc'); d.placeholder = isA ? 'اسم الأصل' : '';
  // بند الأصل: الاسم من القائمة، والوصف التفصيلي في خانة لوحده
  const anSel2 = tr.querySelector('.li-aname'), det2 = tr.querySelector('.li-detail');
  const exAsset = isA && Number(tr.querySelector('.li-asset').value) > 0;
  if (exAsset) { q.value = 1; q.disabled = true; }   // أصل مسجل: بطاقة واحدة = كمية 1
  if (anSel2) { anSel2.style.display = isA && !exAsset ? '' : 'none'; anSel2.disabled = exAsset; }
  if (det2) det2.style.display = isA ? '' : 'none';
  d.style.display = isA ? 'none' : '';
  if (ar) {
    ar.style.display = isA ? '' : 'none';
    const ex = isA && Number(tr.querySelector('.li-asset').value) > 0;
    // الأصل المسجل: الاسم من السجل، لكن العمر والحسابات مفتوحين لو الأصل لسه من غير تكلفة
    d.readOnly = !!ex;
  }
}
function delInvLine(btn) {
  const tr = btn.closest('tr');
  const nx = tr.nextElementSibling;
  if (nx && nx.classList.contains('li-assetrow')) nx.remove();
  tr.remove(); calcInv();
}
function addInvLine() {
  const tb = document.querySelector('#invLines tbody');
  const tr = document.createElement('tr');
  tr.className = 'docline';
  const opts = '<option value="">بند حر</option>' + state.inv.items.map((i) => `<option value="${i.id}">${esc(i.code)} - ${esc(i.name)}${Number(i.track_stock) ? '' : ' · خدمة'}</option>`).join('');
  const assetOnly = !!state.inv.assetOnly;
  const kindHidden = assetOnly ? '<select class="li-kind" style="display:none"><option value="asset" selected>أصل</option></select>' : '';
  const kindCell = assetOnly ? ''
    : ((state.inv.purchase || state.inv.assetLines) ? '<td><select class="li-kind" ><option value="item">صنف</option><option value="asset">أصل</option></select></td>' : '');
  const anameCell = (state.inv.purchase || state.inv.assetLines) ? `<select class="li-aname" style="display:none">${assetNameOpts()}</select>` : '';
  const detailCell = (state.inv.purchase || state.inv.assetLines) ? `<input class="li-detail" style="display:none" placeholder="وصف تفصيلي (اختياري)"><small class="hint" style="display:block;font-size:11.5px;color:#7b8794">كتابة حرة</small>` : '';
  // v915: ربط سطر فاتورة الشراء بمشروع وبند جدول كميات (مقاول باطن) — من غير شاشة توزيع
  const projCell = state.inv.contracting ? `<div class="li-projbox"><select class="li-proj" title="المشروع"><option value="">بدون مشروع</option>${(state.inv.projects || []).map((p2) => `<option value="${p2.id}">${esc(p2.name)}</option>`).join('')}</select><select class="li-boq" title="بند جدول الكميات"><option value="">بدون بند</option></select></div>` : '';
  tr.innerHTML = `${kindCell}<td>${kindHidden}<select class="li-item" ${assetOnly ? 'style="display:none"' : ''}>${opts}</select><select class="li-asset" ${assetOnly ? '' : 'style="display:none"'}>${assetPickOpts()}</select>${anameCell}</td><td><input class="li-desc">${detailCell}${projCell}</td>
    <td><input class="li-qty" type="number" step="0.001" min="0" value="1"></td>
    <td><input class="li-price" type="number" step="0.01" min="0" value="0"><small class="li-fxsrc" style="display:block;font-size:11px;line-height:1.2"></small></td>
    <td><input class="li-disc" type="number" step="0.01" min="0" max="100" value="0"></td>
    <td><select class="li-vat">${vatOptsRated('std')}</select></td><td class="li-whtcell"><span class="li-wu">%</span><input class="li-wr" type="number" step="0.01" min="0" max="100" placeholder="%" title="نسبة الخصم والإضافة — فاضي = أوتوماتيك حسب نوع البند"><input class="li-wa" type="number" step="0.01" min="0" placeholder="مبلغ" title="المبلغ المخصوم — تعديله بيلغي النسبة على السطر"><span class="li-wu">مبلغ</span></td>${state.inv.defer ? '<td><input class="li-dmonths" type="number" step="1" min="0" max="120" placeholder="—" title="عدد شهور تأجيل الإيراد (فاضي = إيراد فوري)"></td><td><span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t li-dstart" dir="ltr" placeholder="يوم/شهر/سنة" value="" onchange="dtSync(this)" style="flex:1;min-width:64px;padding:4px 5px;font-size:12px;text-align:center"><input type="date"  tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"></span></td>' : ''}<td class="num li-total">0.00</td>
    <td><button type="button" class="sm danger" onclick="delInvLine(this)">×</button></td>`;
  tb.appendChild(tr);
  // الخصم والإضافة على السطر: أوتوماتيك حسب نوع البند، والمحاسب يقدر يعدّل النسبة أو المبلغ بإيده
  { const wrEl = tr.querySelector('.li-wr'), waEl = tr.querySelector('.li-wa');
    if (wrEl) wrEl.oninput = () => { wrEl.dataset.manual = wrEl.value === '' ? '' : '1'; if (waEl && wrEl.value !== '') waEl.dataset.manual = ''; calcInv(); };
    if (waEl) waEl.oninput = () => { waEl.dataset.manual = waEl.value === '' ? '' : '1'; if (wrEl && waEl.value !== '') wrEl.dataset.manual = ''; calcInv(); }; }
  if (state.inv.contracting) {
    const pj = tr.querySelector('.li-proj'), bq = tr.querySelector('.li-boq');
    if (pj && bq) pj.onchange = async () => {
      bq.innerHTML = '<option value="">بدون بند</option>';
      if (!pj.value) return;
      try {
        const pr = await api('/api/acc/projects/' + pj.value);
        bq.innerHTML = '<option value="">بدون بند</option>' + ((pr.items || []).map((it) => `<option value="${it.id}">${esc(it.code || '')} ${esc(it.name)}</option>`).join(''));
      } catch (e) { toast(e.message, true); }
    };
  }
  if (state.inv.purchase || state.inv.assetLines) {
    const ar = document.createElement('tr');
    ar.className = 'li-assetrow';
    ar.style.display = 'none';
    ar.innerHTML = `<td></td><td colspan="${(state.inv.purchase || state.inv.assetLines) ? 9 : 8}"><div class="li-assetbox fa-stack">
      <div class="fa-box"><div class="fa-box-h"><span class="n">أ</span> بيانات الأصل</div><div class="fa-grid">
        <label class="f"><span>المجموعة<small class="hint">من قائمة الاختيار — بتجيب العمر والحسابات أوتوماتيك</small></span><select class="la-group" onchange="assetGroupFill(this)"><option value="">— بدون —</option>${(state.inv.agroups || []).map((g) => `<option value="${g.id}" data-life="${g.life_months || 60}" data-a="${g.asset_acc || ''}" data-d="${g.dep_acc || ''}" data-c="${g.accum_acc || ''}">${esc(g.name)}</option>`).join('')}</select></label>
        <label class="f"><span>بداية الخدمة (اختياري)<small class="hint">من التقويم — مش مطلوبة وقت الشراء، الإهلاك يبدأ من تاريخ بدء الاستخدام</small></span><span class="dtb" style="display:inline-flex;gap:6px;align-items:center;width:100%"><input type="text" class="dtb-t la-date" dir="ltr" placeholder="يوم/شهر/سنة" value="" onchange="dtSync(this)" style="flex:1;min-width:96px;text-align:center"><input type="date"  tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary" onclick="dtOpen(this)" title="تقويم">📅</button></span></label>
      </div></div>
      <div class="fa-box"><div class="fa-box-h"><span class="n">ب</span> الإهلاك</div><div class="fa-grid">
        <label class="f"><span>العمر (شهور) <span class="req">*</span><small class="hint">رقم — الافتراضي 60 شهر</small></span><input type="number" class="la-life" step="1" min="1" value="60"></label>
        <label class="f"><span>طريقة الإهلاك<small class="hint">من قائمة الاختيار</small></span><select class="la-method">${[['sl', 'قسط ثابت'], ['pct', 'نسبة من التكلفة'], ['declining', 'قسط متناقص'], ['units', 'وحدات الإنتاج'], ['none', 'بدون إهلاك']].map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></label>
      </div></div>
      <div class="fa-box"><div class="fa-box-h"><span class="n">ج</span> الحسابات</div><div class="fa-grid">
        <label class="f"><span>حساب الأصل <span class="req">*</span><small class="hint">من شجرة الحسابات</small></span><select class="la-acc">${accPickOpts(null, '1601')}</select></label>
        <label class="f"><span>مصروف الإهلاك <span class="req">*</span><small class="hint">من شجرة الحسابات</small></span><select class="la-dep">${accPickOpts(null, '6106')}</select></label>
        <label class="f"><span>مجمع الإهلاك <span class="req">*</span><small class="hint">من شجرة الحسابات</small></span><select class="la-accum">${accPickOpts(null, '1602')}</select></label>
        <label class="f"><span>مركز التكلفة<small class="hint">كتابة حرة — اختياري</small></span><input class="la-cc" placeholder="مثال: الإدارة / الفرع" maxlength="80"></label>
      </div></div>
    </div></td>`;
    tr.after(ar);
    const kSel0 = tr.querySelector('.li-kind');
    if (kSel0 && (state.inv.assetOnly || state.inv.supType === 'asset')) { kSel0.value = 'asset'; invLineKind(tr); if (state.inv.assetOnly) ar.style.display = ''; }
    tr.querySelector('.li-kind').onchange = () => { invLineKind(tr); invPartyFilter(); calcInv(); };
    tr.querySelector('.li-asset').onchange = () => {
      const a = (state.inv.assets || []).find((x) => Number(x.id) === Number(tr.querySelector('.li-asset').value));
      const ar0 = tr.nextElementSibling && tr.nextElementSibling.classList.contains('li-assetrow') ? tr.nextElementSibling : null;
      if (a) {
        tr.querySelector('.li-desc').value = a.name;
        if (ar0) {
          // العمر والحسابات من بطاقة الأصل لو موجودة، والتكلفة بيكتبها هو (الأصل من غير تكلفة)
          if (a.life_months) ar0.querySelector('.la-life').value = a.life_months;
          if (a.method) ar0.querySelector('.la-method').value = a.method;
          const setSel = (sel, v) => { const el = ar0.querySelector(sel); if (el && v) el.value = String(v); };
          setSel('.la-acc', a.asset_acc); setSel('.la-dep', a.dep_acc); setSel('.la-accum', a.accum_acc);
        }
      }
      invLineKind(tr); calcInv();
    };
  }
  const anSel = tr.querySelector('.li-aname');
  if (anSel) anSel.onchange = () => { if (anSel.value === '__new') assetNameAdd(anSel); calcInv(); };
  tr.querySelector('.li-vat').value = lineVatDefault(tr);
  tr.querySelector('.li-vat').addEventListener('change', () => { tr.dataset.vatManual = '1'; });
  attachItemPicker(tr.querySelector('.li-item'), state.inv.items, { free: true });
  tr.querySelector('.li-item').onchange = (e) => {
    const it = state.inv.items.find((x) => x.id === Number(e.target.value));
    if (it) { invApplyLinePrice(tr, it); if (!tr.dataset.vatManual) tr.querySelector('.li-vat').value = lineVatDefault(tr); tr.querySelector('.li-desc').value = it.name; }
    calcInv();
  };
  tr.querySelectorAll('input,select').forEach((el) => el.addEventListener('input', calcInv));
  tr.querySelector('.li-price').addEventListener('input', () => { tr.dataset.priceManual = '1'; const el = tr.querySelector('.li-fxsrc'); if (el) { el.textContent = 'سعر مكتوب بإيدك'; el.style.color = ''; } });
  calcInv();
}
function readInvLines() {
  return [...document.querySelectorAll('#invLines tbody tr.docline')].filter((tr) => tr.dataset.docEmpty !== '1').map((tr) => {
    const kind = tr.querySelector('.li-kind') ? tr.querySelector('.li-kind').value : 'item';
    const o = {
      id: tr.dataset.lid ? Number(tr.dataset.lid) : undefined, kind,
      item_id: tr.querySelector('.li-item').value ? Number(tr.querySelector('.li-item').value) : null,
      description: tr.querySelector('.li-desc').value, qty: Number(tr.querySelector('.li-qty').value), price: Number(tr.querySelector('.li-price').value),
      discount_pct: Number(tr.querySelector('.li-disc').value) || 0, vat_code: tr.querySelector('.li-vat').value,
    };
    { const pj = tr.querySelector('.li-proj'), bq = tr.querySelector('.li-boq');
      if (pj && pj.value) { o.project_id = Number(pj.value) || null; o.project_item_id = bq && bq.value ? Number(bq.value) : null; } }
    { const dm = tr.querySelector('.li-dmonths'), ds = tr.querySelector('.li-dstart');
      if (dm) o.defer_months = Number(dm.value) || 0;
      if (ds) o.defer_start = ds.value || ''; }
    { const wr = tr.querySelector('.li-wr'), wa = tr.querySelector('.li-wa');
      o.wht_rate = wr && wr.dataset.manual === '1' && wr.value !== '' ? Number(wr.value) : null;
      o.wht_amount = wa && wa.dataset.manual === '1' && wa.value !== '' ? Number(wa.value) : null; }
    if (kind === 'asset') {
      o.item_id = null;
      const anEl = tr.querySelector('.li-aname');
      o.description = anEl && anEl.value && anEl.value !== '__new' ? anEl.value : '';
      const detEl = tr.querySelector('.li-detail');
      o.detail = detEl ? detEl.value : '';
      const aid = Number(tr.querySelector('.li-asset').value) || 0;
      o.asset_id = aid || null;
      const ar = tr.nextElementSibling && tr.nextElementSibling.classList.contains('li-assetrow') ? tr.nextElementSibling : null;
      if (!aid && ar) {
        o.in_service_date = ar.querySelector('.la-date').value;
        o.life_months = Number(ar.querySelector('.la-life').value);
        o.method = ar.querySelector('.la-method').value;
        o.asset_acc = Number(ar.querySelector('.la-acc').value) || null;
        o.dep_acc = Number(ar.querySelector('.la-dep').value) || null;
        o.accum_acc = Number(ar.querySelector('.la-accum').value) || null;
        o.cost_center = (ar.querySelector('.la-cc') || {}).value || '';
      }
    }
    return o;
  }).filter((l) => l.item_id || (l.description || '').trim());
}
// ---- تحذير الرصيد: نفس نص رسالة الخادم بالظبط، بيتقفل بيه زرار الحفظ لحد ما المستخدم يوافق صراحة ----
function stockAvail(itemId, whId) {
  const m = IPK.stock; if (!m) return null;
  const e = m[itemId]; if (!e) return 0;
  if (whId) { const w = (e.whs || []).find((x) => Number(x.id) === Number(whId)); return w ? Number(w.qty) : 0; }
  return Number(e.total) || 0;
}
// v852: الفرع يتبع المخزن — اختيار المخزن بيحدد فرعه، وتغيير الفرع بيقصر المخازن على مخازنه
async function whListCached() {
  if (state.whList && state.whListAt && Date.now() - state.whListAt < 60000) return state.whList;
  try { state.whList = await api('/api/acc/warehouses'); state.whListAt = Date.now(); } catch (e) { state.whList = state.whList || []; }
  return state.whList;
}
function whBranchCheck() {
  const f = document.getElementById('invForm'); if (!f) return { ok: true };
  const wSel = f.querySelector('select[name=warehouse_id]'), bSel = f.querySelector('select[name=branch_id]');
  if (!wSel || !bSel || !wSel.value || !bSel.value) return { ok: true };
  const w = (state.whList || []).find((x) => Number(x.id) === Number(wSel.value));
  if (!w || !w.branch_id) return { ok: true };
  if (Number(w.branch_id) === Number(bSel.value)) return { ok: true };
  const bname = (w.branch_name || '');
  return { ok: false, msg: 'المخزن «' + w.name + '» تابع لفرع «' + bname + '» — اختار الفرع ده أو غيّر المخزن' };
}
function wireWhBranch() {
  const f = document.getElementById('invForm'); if (!f) return;
  const wSel = f.querySelector('select[name=warehouse_id]'), bSel = f.querySelector('select[name=branch_id]');
  if (!wSel || !bSel) return;
  if (wSel.dataset.brWired !== '1') {
    wSel.dataset.brWired = '1';
    wSel.addEventListener('change', async () => {
      const list = await whListCached();
      const w = list.find((x) => Number(x.id) === Number(wSel.value));
      if (w && w.branch_id) { bSel.value = String(w.branch_id); }
      try { stockWarnApply(); } catch (e) {}
    });
  }
  if (bSel.dataset.brWired !== '1') {
    bSel.dataset.brWired = '1';
    bSel.addEventListener('change', async () => {
      const list = await whListCached();
      const cur = list.find((x) => Number(x.id) === Number(wSel.value));
      const inBranch = list.filter((x) => Number(x.active) && Number(x.branch_id) === Number(bSel.value));
      if (cur && Number(cur.branch_id) === Number(bSel.value)) { try { stockWarnApply(); } catch (e) {} return; }
      // المخزن الحالي مش تابع للفرع الجديد: نختار أول مخزن في الفرع (أو فاضي)
      wSel.value = inBranch.length ? String(inBranch[0].id) : '';
      try { stockWarnApply(); } catch (e) {}
    });
  }
}
// v851: تغيير المخزن يعيد حساب «المتاح» على طول (كان بيفضل رقم المخزن القديم/الإجمالي)
function wireWarehouseStock() {
  const f = document.getElementById('invForm'); if (!f) return;
  const w = f.querySelector('[name=warehouse_id]'); if (!w || w.dataset.stockWired === '1') return;
  w.dataset.stockWired = '1';
  w.addEventListener('change', () => { try { stockWarnApply(); } catch (e) {} try { calcInv(); } catch (e) {} });
}
function stockShortages() {
  const whEl = document.querySelector('#invForm [name=warehouse_id]');
  const whId = whEl && whEl.value ? Number(whEl.value) : null;
  const out = [];
  document.querySelectorAll('#invLines tbody tr.docline').forEach((tr) => {
    const sel = tr.querySelector('.li-item'), qEl = tr.querySelector('.li-qty');
    if (!sel || !qEl) return;
    const iid = sel.value ? Number(sel.value) : null;
    const it = (state.inv.items || []).find((i) => Number(i.id) === iid);
    const q = Number(qEl.value) || 0;
    const cell = qEl.parentNode;
    let b = cell.querySelector('.li-avail');
    const av = !iid || (it && Number(it.track_stock) === 0) ? null : stockAvail(iid, whId);
    if (av === null) { if (b) b.remove(); tr.classList.remove('over-stock'); return; }
    if (!b) { b = document.createElement('div'); b.className = 'li-avail'; cell.appendChild(b); }
    const over = q > av + 1e-9;
    b.textContent = whId ? ('المتاح ' + av + ' في المخزن') : ('المتاح ' + av + ' في كل المخازن');
    b.className = 'li-avail' + (over ? ' over' : '');
    tr.classList.toggle('over-stock', over);
    if (over) {
      out.push({ name: (it && it.name) || (tr.querySelector('.li-desc') ? tr.querySelector('.li-desc').value : ''), qty: q, avail: av });
    }
  });
  return out;
}
// يرسم صندوق التحذير ويقفل/يفتح زرار الحفظ
function stockWarnApply() {
  if (!state.inv || !state.inv.stockWarn) return [];
  const form = document.getElementById('invForm');
  if (!form) return [];
  const st = state.inv.st || {};
  const allow = String(st.acc_allow_negative_stock) === '1';
  const short = stockShortages();
  let box = document.getElementById('stockWarnBox');
  const btn = form.querySelector('button[type=submit]');
  if (!short.length) {
    if (box) box.remove();
    if (btn) btn.disabled = false;
    return short;
  }
  if (!box) {
    box = document.createElement('div');
    box.id = 'stockWarnBox';
    box.className = 'stock-warn';
    const t = document.getElementById('invTotals');
    if (t && t.parentNode) t.parentNode.insertBefore(box, t); else form.appendChild(box);
  }
  const msgs = short.map((x) => '⚠ المخزون لا يكفي للصنف «' + esc(x.name) + '»: المتاح ' + x.avail + ' والمطلوب ' + x.qty);
  if (allow) {
    box.innerHTML = msgs.join('<br>');
    if (btn) btn.disabled = false;
    return short;
  }
  const chk = box.querySelector('#stockWarnOk');
  const ok = chk ? chk.checked : false;
  box.innerHTML = msgs.join('<br>') + '<label class="stock-warn-ok"><input type="checkbox" id="stockWarnOk" ' + (ok ? 'checked' : '') + '> أوافق على الحفظ رغم إن الكمية أكبر من رصيد المخزون</label>';
  const c = box.querySelector('#stockWarnOk');
  c.onchange = () => stockWarnApply();
  if (btn) btn.disabled = !c.checked;
  return short;
}
// حارس أخير وقت الحفظ
function stockShortBlock() {
  if (!state.inv || !state.inv.stockWarn) return true;
  const st = state.inv.st || {};
  if (String(st.acc_allow_negative_stock) === '1') return true;
  const short = stockShortages();
  if (!short.length) return true;
  const box = document.getElementById('stockWarnBox');
  const chk = box && box.querySelector('#stockWarnOk');
  if (chk && chk.checked) return true;
  const first = short[0];
  toast('المخزون لا يكفي للصنف «' + first.name + '»: المتاح ' + first.avail + ' والمطلوب ' + first.qty, true);
  stockWarnApply();
  return false;
}
function calcInv() {
  try { wireWarehouseStock(); } catch (e) {}
  try { wireWhBranch(); } catch (e) {}
  if (typeof syncAssetStoreOption === 'function') syncAssetStoreOption();
  const st = state.inv.st, incl = st.acc_prices_include_vat === '1';
  const rate = { std: Number(st.acc_vat_std), tbl: Number(st.acc_vat_table), zero: 0, exempt: 0 };
  let sub = 0, vat = 0;
  { const codes = [...new Set([...document.querySelectorAll('#invLines .li-vat')].map((x) => x.value))]; let mn = document.getElementById('vatMix'); if (!mn) { mn = document.createElement('p'); mn.id = 'vatMix'; mn.className = 'neg'; const t = document.getElementById('invLines'); if (t) t.parentNode.insertAdjacentElement('afterend', mn); } mn.textContent = codes.length > 1 ? '⚠ البنود مختلفة في الضريبة، راجع عمود الضريبة لكل بند' : ''; }
  // مفتاح «خصم وإضافة» موجود في شاشات البيع بس. في شاشات الشراء (عرض سعر المورد/أمر الشراء) مفيش مفتاح:
  // بنحسب اللي المستخدم يكتبه على السطر (نسبة أو مبلغ) وبنعرض المبلغ المحسوب في الخانة وفي الإجماليات.
  const wOnCb = document.getElementById('whtOn');
  const purchaseMode = !!(state.inv && (state.inv.purchase || state.inv.assetLines));
  const wOn = !!(wOnCb && wOnCb.checked);
  const wrG = Number(st.acc_wht_goods) || 0, wrS = Number(st.acc_wht_services) || 0;
  let wht = 0, anyManual = false;
  document.querySelectorAll('#invLines tbody tr.docline').forEach((tr) => {
    const q = Number(tr.querySelector('.li-qty').value) || 0, p = Number(tr.querySelector('.li-price').value) || 0, d = Number(tr.querySelector('.li-disc').value) || 0;
    const r = rate[tr.querySelector('.li-vat').value] || 0;
    const after = q * p * (1 - d / 100);
    const net = incl ? after / (1 + r / 100) : after, v = incl ? after - net : after * r / 100;
    const netR = Math.round(net * 100) / 100;
    sub += netR; vat += Math.round(v * 100) / 100;
    const itm = state.inv.items.find((x) => x.id === Number(tr.querySelector('.li-item').value));
    const wrEl = tr.querySelector('.li-wr'), waEl = tr.querySelector('.li-wa');
    const manR = wrEl && wrEl.dataset.manual === '1' && wrEl.value !== '';
    const manA = waEl && waEl.dataset.manual === '1' && waEl.value !== '';
    let lr = 0, lAmt = 0;
    if (manA || manR) anyManual = true;
    if (wOn || (purchaseMode && (manA || manR))) {
      if (manA) { lAmt = Math.round((Number(waEl.value) || 0) * 100) / 100; lr = netR ? Math.round(lAmt / netR * 10000) / 100 : 0; }
      else if (manR) { lr = Number(wrEl.value) || 0; lAmt = Math.round(netR * lr) / 100; }
      else { lr = (itm && !Number(itm.track_stock)) ? wrS : wrG; lAmt = Math.round(netR * lr) / 100; }   // أوتوماتيك حسب نوع البند
    }
    wht += lAmt;
    // نعكس المحسوب على الخانتين، من غير ما نلمس اللي المستخدم كتبه بإيده
    if (wrEl && !manR) wrEl.value = lr ? lr : '';
    if (waEl && !manA) waEl.value = lAmt ? lAmt.toFixed(2) : '';
    tr.querySelector('.li-total').textContent = n2(netR + Math.round(v * 100) / 100);
  });
  wht = Math.round(wht * 100) / 100;
  const el = document.getElementById('invTotals');
  const trInp = document.getElementById('transportInp');
  const trn = trInp ? Math.max(0, Number(trInp.value) || 0) : 0;
  const grand = Math.round((sub + vat - wht + trn) * 100) / 100;
  if (el) el.innerHTML = docTotalsHtml({ sub, vat, wht, trn, grand, note: wht && (wrG || wrS) ? 'خصم وإضافة: ' + (anyManual ? 'تعديل يدوي على السطر' : 'منتجات ' + wrG + '% · خدمات ' + wrS + '%') : '' });
  if (el) setTafqitLive(el, grand);
  if (state.inv && state.inv.stockWarn) { if (IPK.stock) stockWarnApply(); else ipStock().then(() => { if (state.inv && state.inv.stockWarn) stockWarnApply(); }); }
}

VIEWS.acc_invoice = async () => {
  const spInv = new URLSearchParams(location.hash.split('?')[1] || '');
  const id = docGuard('#/acc_sales', 'فاتورة', 'افتح الفاتورة من قايمة المبيعات أو المشتريات.');
  if (!id) return;
  const invTab = spInv.get('tab') || 'doc';
  if (!state.settings.company_name) state.settings = await api('/api/settings');
  const inv = await api('/api/acc/invoices/' + id);
  const K = inv.kind || 'sale';
  const TITLE = { sale: 'فاتورة مبيعات', purchase: 'فاتورة شراء', return: 'مردود مبيعات', preturn: 'مردودات مشتريات', scn: 'إشعار دائن مبيعات', sdn: 'إشعار مدين مبيعات', pcn: 'إشعار دائن مشتريات (من المورد)', pdn: 'إشعار مدين مشتريات (من المورد)' }[K];
  const PSIDE = ['purchase', 'preturn', 'pcn', 'pdn'].includes(K), ISNOTE = ['scn', 'sdn', 'pcn', 'pdn'].includes(K);
  const backHash = PSIDE ? '#/acc_purchases' : (K === 'return' ? '#/acc_returns' : '#/acc_sales');
  const rel = [...(inv.related || []).map((r) => `<a href="#/acc_invoice?id=${r.id}">${esc(r.number)}</a>`), ...(inv.notes || []).map((n) => `<a href="#/acc_note?id=${n.id}">${esc(n.number)}</a>`), ...(inv.return_note ? [`<a href="#/acc_note?id=${inv.return_note.id}">${esc(inv.return_note.number)}</a>`] : [])].join(' · ');
  const rows = inv.lines.map((l, i) => `<tr><td class="num">${i + 1}</td><td>${l.kind === 'asset' ? `<span style="background:#e8f0ee;padding:1px 6px;border-radius:6px;font-size:11px">أصل ثابت${l.asset_code ? ' ' + esc(l.asset_code) : ''}</span> ` : ''}${esc(l.description)}</td><td class="num">${l.qty} ${esc(l.unit || '')}</td><td class="num">${n2(l.price)}</td><td class="num">${l.discount_pct || ''}</td><td class="num">${n2(l.net)}</td><td class="num">${l.vat_code === 'exempt' ? 'معفاة' : l.vat_rate + '%'}</td><td class="num">${n2(l.vat)}</td><td class="num">${n2(l.total)}</td></tr>`).join('');
  const vs = inv.vat_summary.map((v) => `<tr><td>${VAT_NAMES[v.vat_code]} ${v.vat_code === 'exempt' ? '' : v.vat_rate + '%'}</td><td class="num">${n2(v.net)}</td><td class="num">${n2(v.vat)}</td></tr>`).join('');
  const pays = inv.payments.map((p) => `<tr><td class="num">${p.date}</td><td>${PAY_METHODS[p.method] || p.method}</td><td class="num">${n2(p.amount)}</td></tr>`).join('');
  // سلسلة المستند في الهيدر: بيع = عرض سعر ← طلبية ← إذن صرف ← فاتورة، شراء = إذن ← فاتورة
  const chainHtml = (() => {
    if (ISNOTE) return '';
    const notes = (inv.pulled || []).map((r) => `<a href="#/acc_note?id=${r.id}">${esc(r.number)}</a>`).join('، ');
    if (PSIDE) {
      if (!notes) return '';
      return `<p class="no-print" style="background:#f1f5f9;padding:8px 12px;border-radius:8px"><b>سلسلة الشراء:</b> الإذن ${notes} ← هذه الفاتورة (تسحب بنود الإذن)</p>`;
    }
    if (K !== 'sale') return '';
    const parts = [];
    if (inv.quote) parts.push(`عرض السعر <a href="#/acc_cquote?id=${inv.quote.id}">${esc(inv.quote.number)}</a>`);
    if (inv.order) parts.push(`الطلبية <a href="#/acc_order?id=${inv.order.id}">${esc(inv.order.number)}</a>`);
    if (notes) parts.push(`الإذن ${notes}`);
    parts.push('هذه الفاتورة');
    if (parts.length < 2) return '';
    return `<p class="no-print" style="background:#f1f5f9;padding:8px 12px;border-radius:8px"><b>سلسلة البيع:</b> ${parts.join(' ← ')}</p>`;
  })();
  const retNote = (K === 'return' || K === 'preturn') ? (inv.return_note || null) : null;
  const retStage = K === 'return' ? (inv.status === 'posted' ? 'مكتمل (قيد الاستحقاق مسجل)' : 'مستند عن إذن الإضافة ' + (retNote ? `<a href="#/acc_note?id=${retNote.id}">${esc(retNote.number)}</a>` : '') + ': مستني قيد الاستحقاق') : '';
  render(PSIDE ? 'acc_purchases' : (K === 'return' ? 'acc_returns' : 'acc_sales'), `
    <div class="no-print docbar">
      <button class="sm ghost" onclick="location.hash='${backHash}'">رجوع</button>${(K === 'purchase' && String((state.settings||{}).acc_contracting_mode||'0') === '1') ? `<button class="sm" onclick="location.hash='#/acc_project_alloc?doc_type=invoice&doc_id=${id}'">توزيع على مشروع</button>` : ''}
      <button class="sm" onclick="window.print()">طباعة</button>
      <button class="sm ghost" onclick="printForm('invoice',${inv.id})">🖨 فورم الطباعة</button>
      ${inv.doc_type === 'export' ? `<button class="sm ghost" onclick="location.hash='#/acc_packinglist?id=${inv.id}'">قائمة تعبئة</button><button class="sm ghost" onclick="location.hash='#/acc_coo?id=${inv.id}'">شهادة منشأ</button>` : ''}
      ${K === 'return' && inv.status === 'draft' ? (['admin', 'accountant'].includes(state.me.role) ? `<button class="sm" onclick="returnStep(${inv.id})">تسجيل قيد الاستحقاق</button>` : '<span class="muted no-print">مستني المحاسب يسجل قيد الاستحقاق</span>') : ''}
      ${(K === 'sale' || K === 'purchase') && !ISNOTE ? `<button class="sm ghost" onclick="location.hash='#/acc_ientry?id=${inv.id}'">طباعة القيد</button>` : ''}
      ${inv.status === 'posted' && inv.remaining > 0 && K === 'sale' ? `<button class="sm ghost" onclick="receiptModal(${inv.party_id},${inv.id},${inv.remaining})">تحصيل</button>` : ''}
      ${inv.status === 'posted' && inv.remaining > 0 && K === 'purchase' ? `<button class="sm ghost" onclick="payModal(${inv.party_id},${inv.id},${inv.remaining})">سداد</button>` : ''}
      ${inv.status === 'posted' && (K === 'sale' || K === 'purchase') ? `<button class="sm ghost" onclick="${K === 'sale' ? 'newNoteModal' : 'returnModal'}(${inv.id})">${K === 'sale' ? 'إذن إضافة (رجوع)' : 'مردودات'}</button>` : ''}
      ${inv.status === 'posted' && (K === 'sale' || K === 'purchase') ? `<button class="sm ghost" onclick="noteModal(${inv.id},'credit')">إشعار دائن</button><button class="sm ghost" onclick="noteModal(${inv.id},'debit')">إشعار مدين</button>` : ''}
      ${(inv.status === 'posted' || (K === 'return' && inv.status === 'draft')) && (K !== 'return' || ['admin', 'accountant'].includes(state.me.role)) ? `<button class="sm danger" onclick="voidInvoice(${inv.id})">${ISNOTE ? 'إلغاء الإشعار' : K === 'return' ? 'إلغاء المردود' : 'إلغاء الفاتورة'}</button>` : ''}
      ${inv.currency ? `<span class="muted" style="margin-inline-start:auto;font-size:.85em">سعر الصرف ${Number(inv.fx_rate)} ${esc(inv.currency)} — ${inv.fx_source === 'cbe_page' ? 'صفحة البنك المركزي' : inv.fx_source === 'manual' ? 'إدخال يدوي' : 'تغذية البنك المركزي'}</span>` : ''}
    </div>
    <div class="card print-area">${inv.doc_type === 'export' ? exportSheetHtml({
      doc: inv.export_doc || {},
      docNo: inv.number, date: inv.date, currency: inv.currency || 'USD', rate: inv.fx_rate,
      statusText: inv.status === 'void' ? 'ملغاة / Void' : 'مرحّل / Posted',
      lines: inv.lines.map((l) => ({ code: l.hs_code || l.item_code || '', desc: l.description, unit: l.unit, qty: l.qty, fxPrice: l.fx_price != null ? Number(l.fx_price) : Number(l.price) / Number(inv.fx_rate || 1), fxTotal: Number(l.total) / Number(inv.fx_rate || 1), egp: Number(l.total) })),
    }) : sheetDoc({
      title: TITLE + (inv.status === 'void' ? ' (ملغاة)' : ''),
      company: inv.company,
      docNo: inv.number, date: inv.date, dueDate: inv.due_date, fx: inv.currency ? { cur: inv.currency, rate: inv.fx_rate, total: inv.fx_total } : null,
      terms: (K === 'sale' || K === 'purchase') ? (PAY_TERM_LABELS[inv.payment_term] || (inv.due_date ? 'آجل' : (K === 'sale' ? 'استحقاق' : 'نقدي'))) : '',
      rep: inv.rep_name ? { code: inv.rep_code, name: inv.rep_name } : null,
      statusText: inv.claim ? 'مفوتر' : docStatusText(inv),
      extraMeta: inv.claim ? `<div><b>المستخلص:</b> ${esc(inv.claim.claim_no || '')} · ${esc({ final: 'ختامى', variation: 'أعمال إضافية' }[String(inv.claim.claim_type || '')] || 'جارى')}${inv.claim.project_name ? ' · ' + esc(inv.claim.project_name) : ''}</div>${inv.claim.approved_by ? `<div><b>معتمد من:</b> ${esc(inv.claim.approved_by)}${inv.claim.approved_at ? ' — ' + esc(String(inv.claim.approved_at).slice(0, 10)) : ''}</div>` : ''}` : '',
      partyLabel: PSIDE ? 'المورد' : 'العميل',
      party: { name: inv.party_name, tax: inv.party_tax_id, phone: inv.party_phone, address: inv.party_address },
      showCode: true,
      lines: inv.lines.map((l) => ({ ...(inv.currency ? { fxPrice: l.fx_price != null ? Number(l.fx_price) : Number(l.price) / Number(inv.fx_rate), fxTotal: Number(l.total) / Number(inv.fx_rate) } : {}), code: l.asset_code || l.item_code || l.code || '', desc: (l.kind === 'asset' ? 'أصل ثابت — ' : '') + l.description, unit: l.unit, qty: l.qty, price: l.price, disc: l.discount_pct ? l.discount_pct + '%' : '', vat: l.vat_code === 'exempt' ? 'معفاة' : (l.vat_rate || 0) + '%', total: l.total })),
      totals: (() => {
        const fxr = inv.currency ? Number(inv.fx_rate) : 0, m = (x) => n2(fxr ? Number(x) / fxr : x);
        const paidFx = fxr ? (inv.payments || []).filter((p) => !p.status || p.status === 'posted').reduce((t, p) => t + (p.fx_amount != null ? Number(p.fx_amount) : Number(p.amount) / fxr), 0) : 0;
        const remFx = fxr ? Math.max(0, Number(inv.fx_total) - paidFx - Number(inv.returned || 0) / fxr - Number(inv.debited || 0) / fxr) : 0;
        // v964: التأمين المحتجز والمسحوب من الدفعة المقدمة بيتعرضوا كخصم قبل المتبقي، عشان الورقة تطابق دفتر الأستاذ
        const retHeld = Number(inv.retention_withheld || 0), advHeld = Number(inv.advance_withheld || 0);
        const pctOf = inv.claim && Number(inv.claim.retention_pct) > 0 ? ' (' + Number(inv.claim.retention_pct) + '%)' : '';
        return [['الإجمالي قبل الضريبة', m(inv.subtotal)], ...(Number(inv.discount_total) ? [['الخصم', m(inv.discount_total)]] : []), ['ضريبة القيمة المضافة', m(inv.vat_total)], ...(Number(inv.wht_amount) ? [['خصم وإضافة', m(inv.wht_amount)]] : []), ...(Number(inv.transport) > 0 ? [['مصاريف نقل', m(inv.transport)]] : []), ['الإجمالي', fxr ? n2(inv.fx_total) : n2(inv.total), true], ...(retHeld > 0.004 ? [['التأمين المحتجز' + pctOf, '\u200E− ' + m(retHeld)]] : []), ...(advHeld > 0.004 ? [['مسترد من الدفعة المقدمة', '\u200E− ' + m(advHeld)]] : []), ...(ISNOTE || K === 'return' || K === 'preturn' ? [] : [...(Number(inv.returned) > 0.004 ? [['المرتجع', m(inv.returned)]] : []), ...(Number(inv.debited) > 0.004 ? [['إشعار مدين', m(inv.debited)]] : []), [PSIDE ? 'المسدد' : 'المحصّل', fxr ? n2(paidFx) : n2(inv.paid)], ['المتبقي', fxr ? n2(remFx) : n2(inv.remaining), true]])];
      })(),
      tafqitTotal: inv.currency ? inv.fx_total : inv.total,
      notes: [((inv.pulled || []).length ? (String((inv.pulled[0] || {}).kind || '').startsWith('receipt') ? 'من إذن الإضافة ' : 'من إذن الصرف ') + (inv.pulled || []).map((x) => x.number).filter(Boolean).join('، ') : ''), inv.no_vat ? 'فاتورة بدون ضريبة قيمة مضافة' : '', inv.supplier_ref ? 'رقم فاتورة المورد: ' + inv.supplier_ref : '', inv.note ? (ISNOTE ? 'السبب: ' + inv.note : 'ملاحظة: ' + inv.note) : ''],
      sigs: ['المحاسب', 'المخزن', 'المستلم'],
      warn: ((K === 'return' || K === 'preturn') && !retNote)
        ? 'هذا المردود غير مربوط بإذن ' + (K === 'return' ? 'إضافة' : 'صرف للمورد') + ': الكميات ما اتحركتش في المخزن من خلاله.'
        : ((K === 'return' || K === 'preturn') && retNote && retNote.status !== 'posted')
          ? 'إذن ' + retNote.number + ' لا يزال ملغيًا أو غير مرحّل: راجع حركة المخزون قبل اعتماد المردود.'
          : '',
      sideHtml: chainHtml
    })}</div>`);
  if (invTab === 'doc') { jeAttach('invoice', id, K === 'return' && inv.status === 'draft' ? 'لم يُسجَّل: قيد الاستحقاق يُسجل بالزر بالأعلى.' : null); docAttach('invoice', id); }
  // مردود مبيعات لسه مستند: نعرض القيد اللي هيتسجل (زي الفاتورة) بزرار التسجيل
  if (invTab === 'doc' && K === 'return' && inv.status === 'draft') {
    const costSum = (inv.lines || []).reduce((t, l) => t + Number(l.qty || 0) * Number(l.unit_cost || 0), 0);
    const wht = Number(inv.wht_amount || 0);
    const netRet = Number(inv.subtotal || 0) - Number(inv.discount_total || 0);
    const row = (name, dr, cr) => `<tr><td>${esc(name)}</td><td class="num">${dr ? n2(dr) : ''}</td><td class="num">${cr ? n2(cr) : ''}</td></tr>`;
    const rows = [
      row('4102 مردودات المبيعات', netRet, 0),
      row('2201 ضريبة القيمة المضافة (مخرجات)', Number(inv.vat_total || 0), 0),
      row(inv.party_name || 'العميل', 0, Number(inv.total || 0)),
      ...(wht > 0 ? [row('ضريبة الخصم والإضافة', 0, wht)] : []),
      ...(costSum > 0 ? [row('1301 مخزون البضاعة', costSum, 0), row('5101 تكلفة البضاعة المباعة', 0, costSum)] : []),
    ].join('');
    const html = `<div class="no-print" style="margin-top:12px"><h3>قيد الاستحقاق (لم اتسجلش)</h3>
      <table class="grid" style="width:auto"><thead><tr><th>الحساب</th><th>مدين</th><th>دائن</th></tr></thead><tbody>${rows}</tbody>
      <tfoot><tr><td>الإجمالي</td><td class="num">${n2(Number(inv.total || 0) + wht + costSum)}</td><td class="num">${n2(Number(inv.total || 0) + wht + costSum)}</td></tr></tfoot></table>
      <p class="muted">المردود بيتسجل مستند أول، وقيده بيتسجل بزرار واحد بعد ما البضاعة تدخل المخزن.</p>
      ${['admin', 'accountant'].includes(state.me.role) ? `<p><button class="sm" onclick="returnStep(${inv.id})">تسجيل قيد الاستحقاق الآن</button></p>` : '<p class="muted">مستني المحاسب يسجل قيد الاستحقاق.</p>'}
    </div>`;
    const card = [...document.querySelectorAll('.card')].pop();
    if (card) card.insertAdjacentHTML('beforeend', html);
  }
  // تبويبات المستند زي دفترة: المستند / المخزون / سجل الحركة / الملاحظات
  const tabBtns = `<div class="tabs no-print">${[['doc', 'المستند'], ['log', 'سجل الحركة'], ['stock', 'المخزون'], ['notes', 'الملاحظات']].map(([k, lb]) => `<a href="#/acc_invoice?id=${id}&tab=${k}" class="tab ${invTab === k ? 'on' : ''}">${lb}</a>`).join('')}</div>`;
  document.querySelector('.print-area').insertAdjacentHTML('beforebegin', tabBtns);
  // سلسلة المستندات (زي Next ERP): عرض سعر ← طلبية ← إذن ← فاتورة ← إذن المردود ← المردود
  {
    const ch = inv.chain || [];
    if (ch.length) {
      const html = ch.map((c, i) => `${i ? ' <span class="muted">←</span> ' : ''}<a href="#/${c.page}?id=${c.id}" title="${esc(c.label)}">${esc(c.number)}</a> <span class="muted" style="font-size:11px">${esc(c.label)}</span>`).join('');
      document.querySelector('.tabs').insertAdjacentHTML('beforebegin', `<div class="no-print" style="margin:0 0 6px;font-size:13px">سلسلة المستندات: ${html}</div>`);
    }
  }
  // لينكات المستند المرتبط فوق المستند (زي دفترة): الفاتورة الأصلية / القيد / الإذن / حركة المخزون
  {
    const jl = (inv.journals || []).map((j) => `<button class="sm ghost" onclick="location.hash='#/acc_jview?id=${j.id}&from=${encodeURIComponent('acc_invoice?id=' + inv.id)}'">القيد ${esc(j.number)}</button>`).join(' ');
    const origNo = inv.related && inv.related[0] ? inv.related[0].number : '';
    const links = [
      inv.ref_invoice_id ? `<button class="sm ghost" onclick="location.hash='#/acc_invoice?id=${inv.ref_invoice_id}'">الفاتورة الأصلية${origNo ? ' ' + esc(origNo) : ''}</button>` : '',
      jl,
      inv.return_note ? `<button class="sm ghost" onclick="location.hash='#/acc_note?id=${inv.return_note.id}'">${K === 'preturn' ? 'إذن الصرف للمورد' : 'إذن الإضافة'} ${esc(inv.return_note.number)}</button>` : '',
      `<button class="sm ghost" onclick="location.hash='#/acc_invoice?id=${id}&tab=stock'">حركة المخزون</button>`,
      `<button class="sm ghost" onclick="location.hash='#/acc_invoice?id=${id}&tab=log'">سجل الحركة</button>`,
    ].filter(Boolean).join(' ');
    document.querySelector('.tabs').insertAdjacentHTML('beforebegin', `<div class="no-print" style="display:flex;gap:6px;flex-wrap:wrap;margin:0 0 8px">${links}</div>`);
  }
  if (invTab !== 'doc') {
    const card = document.querySelector('.print-area');
    if (invTab === 'stock') {
      const KN = { sale: 'صرف بيع', purchase: 'إضافة شراء', return: 'مردود من عميل', preturn: 'مردود لمورد', void: 'عكس إلغاء', cost_adjust: 'تسوية تكلفة', opening: 'رصيد افتتاحي', adjust: 'تسوية' };
      const mrows = (inv.moves || []).map((m) => `<tr><td>${dmyD(m.date)}</td><td>${esc(m.item_name || '')}</td><td>${esc(m.warehouse_name || '')}</td><td>${KN[m.kind] || esc(m.kind)}</td><td class="num">${m.qty}</td><td class="num">${m.unit_cost ? round4n(m.unit_cost) : ''}</td><td class="num">${n2(m.value)}</td><td>${esc(m.note || '')}</td></tr>`).join('');
      card.innerHTML = `<h2>حركات المخزون المرتبطة بالمستند</h2><div class="table-wrap"><table class="grid"><thead><tr><th>التاريخ</th><th>الصنف</th><th>المخزن</th><th>النوع</th><th>الكمية</th><th>التكلفة</th><th>القيمة</th><th>البيان</th></tr></thead><tbody>${mrows || '<tr><td colspan="8" class="muted">لا توجد حركات مخزون لهذا المستند</td></tr>'}</tbody></table></div>`;
    } else if (invTab === 'log') {
      const js = await api('/api/acc/doc-journals?type=invoice&id=' + id);
      const jrows = js.map((j) => `<tr><td>${dmyD(j.date)}</td><td>قيد يومية</td><td><a href="#/acc_jview?id=${j.id}">${esc(j.number)}</a></td><td>${esc(j.memo || '')}${j.reversed ? ' <span class="tag off">معكوس</span>' : j.reversal_of ? ' <span class="tag off">عكسي</span>' : ''}</td><td class="num">${n2(j.total)}</td></tr>`).join('');
      const ev = [[`${String(inv.created_at || '').slice(0, 10)}`, 'إنشاء المستند', inv.number, 'بواسطة ' + (inv.created_by || '-'), ''], ...(inv.voided_at ? [[`${String(inv.voided_at).slice(0, 10)}`, 'إلغاء المستند', inv.number, '', '']] : [])];
      const erows = ev.map((x) => `<tr><td>${x[0]}</td><td>${x[1]}</td><td>${esc(x[2])}</td><td>${esc(x[3])}</td><td></td></tr>`).join('');
      card.innerHTML = `<h2>سجل الحركة</h2><div class="table-wrap"><table class="grid"><thead><tr><th>التاريخ</th><th>الحدث</th><th>الرقم</th><th>البيان</th><th>الإجمالي</th></tr></thead><tbody>${erows}${jrows || ''}</tbody></table></div>`;
    } else if (invTab === 'notes') {
      const nrows = (inv.doc_notes || []).map((nt) => `<tr><td>${esc(nt.note)}</td><td>${esc(nt.created_by || '')}</td><td>${String(nt.created_at || '').slice(0, 16).replace('T', ' ')}</td><td><button class="ghost sm" onclick="delDocNote(${nt.id},${id})">حذف</button></td></tr>`).join('');
      card.innerHTML = `<h2>الملاحظات</h2>
        <form class="row no-print" onsubmit="event.preventDefault();addDocNote(${id},this)"><label class="f" style="flex:1">ملاحظة جديدة<input name="note" maxlength="500" required></label><button>إضافة</button></form>
        <div class="table-wrap"><table class="grid"><thead><tr><th>الملاحظة</th><th>بواسطة</th><th>التاريخ</th><th></th></tr></thead><tbody>${nrows || '<tr><td colspan="4" class="muted">لا توجد ملاحظات</td></tr>'}</tbody></table></div>`;
    }
  }
};
window.addDocNote = async (id, form) => {
  const note = new FormData(form).get('note');
  try { await api('/api/acc/doc-notes', 'POST', { doc_kind: 'invoice', doc_id: id, note }); toast('اتضافت'); router(); } catch (e) { toast(e.message, true); }
};
window.delDocNote = async (nid, id) => {
  if (!await appConfirm('حذف الملاحظة؟')) return;
  try { await api('/api/acc/doc-notes/' + nid, 'DELETE'); toast('اتحذفت'); router(); } catch (e) { toast(e.message, true); }
};
function round4n(v) { return (Math.round(Number(v) * 10000) / 10000).toLocaleString('en-EG', { maximumFractionDigits: 4 }); }
async function voidInvoice(id) {
  if (!await appConfirm('إلغاء الفاتورة؟ هتفضل ظاهرة بحالة «ملغاة» والمخزون هيرجع.')) return;
  try { await api('/api/acc/invoices/' + id + '/void', 'POST'); toast('تم الإلغاء'); router(); } catch (e) { toast(e.message, true); }
}

// ---------- كشف حساب العميل ----------
async function stmtView(kind, detail) {
  const isSupV = kind === 'supplier';
  const PAGE = (isSupV ? 'acc_sstatement' : 'acc_cstatement') + (detail ? 'd' : '');
  const sp = new URLSearchParams(location.hash.split('?')[1] || '');
  const [customersRaw, curList] = await Promise.all([api('/api/acc/parties?kind=' + kind), api('/api/acc/currencies').catch(() => [])]);
  const customers = (customersRaw || []).map((p) => ({ ...p, _k: isSupV ? 'مورد' : 'عميل' }));
  const wanted = sp.get('party');
  // مفيش اختيار تلقائي: الشاشة بتفتح فاضية لحد ما هو يختار الطرف بنفسه
  const pid = customers.some((c) => String(c.id) === String(wanted)) ? wanted : null;
  const from = sp.get('from') || '', to = sp.get('to') || '';
  const cur = String(sp.get('cur') || '').toUpperCase();
  const det = !!detail;
  // v676: الحركات الملغاة مخفية افتراضيًا، والتوجل بيوريها
  const voids = sp.get('voids') === '1';
  let voidsHidden = 0;
  // قايمة العملات في الفلتر: العملات الأجنبية المضافة + أي عملة ظهرت في حركات الطرف
  let cursAvail = [...new Set((curList || []).filter((c) => c && !c.is_base).map((c) => String(c.code).toUpperCase()))].sort();
  let body = customers.length
    ? `<div class="card" style="background:var(--accent);border:0"><p style="margin:0;font-weight:700">اختار ${isSupV ? 'المورد' : 'العميل'} من القايمة فوق، وحدد الفترة لو عايز، وبعدين اضغط «عرض».</p><p class="muted" style="margin:6px 0 0">لا يوجد أي كشف بيتحمّل قبل ما تختار بنفسك.</p></div>`
    : `<p class="muted">${isSupV ? 'لا يوجد موردون مسجلون بعد.' : 'لا يوجد عملاء مسجلون بعد.'}</p>`;
  if (pid) {
    if (!state.settings || !state.settings.company_name) { try { state.settings = await api('/api/settings'); } catch (e) {} }
    const co = sheetCo();
    const coLines = [co.address ? '<div>' + esc(co.address) + '</div>' : '', co.cr ? '<div>س.ت: <span dir="ltr">' + esc(co.cr) + '</span></div>' : '', co.tax ? '<div>ر.ض: <span dir="ltr">' + esc(co.tax) + '</span></div>' : '', co.taxCard ? '<div>ب.ض: <span dir="ltr">' + esc(co.taxCard) + '</span></div>' : '', (co.phone || co.phone2) ? '<div>ت: <span dir="ltr">' + esc([co.phone, co.phone2].filter(Boolean).join(' / ')) + '</span></div>' : '', co.email ? '<div dir="ltr">' + esc(co.email) + '</div>' : '', co.website ? '<div dir="ltr">' + esc(co.website) + '</div>' : ''].filter(Boolean).join('');
    const s = await api(`/api/acc/statement?party_id=${pid}${from ? '&from=' + from : ''}${to ? '&to=' + to : ''}${cur ? '&cur=' + cur : ''}${det ? '&detail=1' : ''}${voids ? '&voids=1' : ''}`);
    voidsHidden = Number(s.voids_hidden || 0);
    const ag = await api('/api/acc/aging?party_id=' + pid);
    const rows = s.rows.map((r) => `<tr><td class="num">${r.date}</td><td>${r.type === 'invoice' ? `<a href="#/acc_invoice?id=${r.id}">${esc(r.ref)}</a>` : (r.type === 'journal' || r.type === 'advance') ? `<a href="#/acc_jview?id=${r.id}">${esc(r.ref)}</a>` : `<a href="#/acc_voucher?no=${encodeURIComponent(r.ref)}">${esc(r.ref)}</a>` + (r.method ? ' (' + (PAY_METHODS[r.method] || r.method) + ')' : '')}</td><td>${esc(r.note)}</td>
      <td class="num">${r.debit ? n2(r.debit) : ''}</td><td class="num">${r.credit ? n2(r.credit) : ''}</td><td class="num"><b>${n2(r.balance)}</b></td>
      <td class="num no-print">${r.type === 'payment' && (r.label === 'سند قبض' || r.label === 'سند دفع') ? `<button class="sm danger" onclick="voidReceipt(${r.id})">إلغاء</button>` : ''}</td></tr>`).join('');
    const sum = (f) => s.rows.filter(f).reduce((t, r) => t + (r.debit || 0) - (r.credit || 0), 0);
    const invT = s.rows.filter((r) => r.type === 'invoice').reduce((t, r) => t + (r.debit || 0), 0);
    const cnT = s.rows.filter((r) => r.type === 'invoice').reduce((t, r) => t + (r.credit || 0), 0);
    const payT = -sum((r) => r.type === 'payment' || r.type === 'voucher'), jT = sum((r) => r.type === 'journal');
    const isSup = s.party.kind === 'supplier';
    const U = cur ? ' ' + cur : '';
    const box = (l, v, cls) => `<div style="flex:1 1 30%;min-width:120px;background:var(--accent);border-radius:8px;padding:5px 9px;${cls || ''}"><div class="muted" style="font-size:.75em;line-height:1.2">${l}</div><div class="num" style="font-size:.95em"><b>${n2(v)}</b></div></div>`;
    const refLnk = (r) => r.type === 'invoice' ? `<a href="#/acc_invoice?id=${r.id}">${esc(r.ref)}</a>` : (r.type === 'journal' || r.type === 'advance') ? `<a href="#/acc_jview?id=${r.id}">${esc(r.ref)}</a>` : `<a href="#/acc_voucher?no=${encodeURIComponent(r.ref)}">${esc(r.ref)}</a>` + (r.method ? ' (' + esc(PAY_METHODS[r.method] || r.method) + ')' : '');
    const vtag = (r) => r.voided ? ' <span class="chip" style="background:#fdecea;color:#b3261e;font-size:.7em;padding:1px 5px">ملغاة</span>' : '';
    const act = s.rows.map((r) => `<tr${r.voided ? ' style="opacity:.65"' : ''}><td class="num">${r.date}</td><td>${esc(r.label || '')}${vtag(r)}</td><td>${esc(r.note || '')}${(r.allocs && r.allocs.length) ? r.allocs.map((a) => `<div style="font-size:12px;color:#0d5c63;font-weight:600">تخصيص فاتورة ${esc(a.invoice_number || '')} — ${n2(a.amount)}</div>`).join('') : ''}</td><td>${refLnk(r)}</td>
      <td class="num">${r.debit ? n2(r.debit) : ''}</td><td class="num">${r.credit ? n2(r.credit) : ''}</td><td class="num"><b>${n2(r.balance)}</b></td>
      <td class="num no-print">${r.type === 'payment' && (r.label === 'سند قبض' || r.label === 'سند دفع') ? `<button class="sm danger" onclick="voidReceipt(${r.id})">إلغاء</button>` : ''}</td></tr>`).join('');
    const lnk = (r) => r.type === 'invoice' ? `<a href="#/acc_invoice?id=${r.id}">${esc(r.label)} ${esc(r.ref)}</a>` : (r.type === 'journal' || r.type === 'advance') ? `<a href="#/acc_jview?id=${r.id}">${esc(r.label)} ${esc(r.ref)}</a>` : `<a href="#/acc_voucher?no=${encodeURIComponent(r.ref)}">${esc(r.label)} ${esc(r.ref)}</a>` + (r.method ? ' (' + esc(PAY_METHODS[r.method] || r.method) + ')' : '');
    const dRows = s.rows.map((r) => `<tr style="${r.type === 'invoice' ? 'background:#f1f5f9;font-weight:600' : ''}${r.voided ? ';opacity:.65' : ''}"><td class="num">${r.date}</td><td>${lnk(r)}${vtag(r)}</td><td></td><td>${esc(r.note || '')}</td><td></td><td></td><td></td><td class="num">${r.debit ? n2(r.debit) : ''}</td><td class="num">${r.credit ? n2(r.credit) : ''}</td><td class="num"><b>${n2(r.balance)}</b></td></tr>`
      + (r.lines || []).map((l) => `<tr><td></td><td></td><td>${esc(l.item_code || '')}</td><td>${esc(l.description)}</td><td class="num">${l.qty}${l.unit ? ' ' + esc(l.unit) : ''}</td><td class="num">${n2(l.price)}${Number(l.discount_pct) ? ' <small class="muted">-' + l.discount_pct + '%</small>' : ''}</td><td class="num">${n2(l.net)}</td><td></td><td></td><td></td></tr>`).join('')).join('');
    const detTable = `<div class="table-wrap"><table class="grid stmt-det"><thead><tr><th>التاريخ</th><th>المستند</th><th>كود الصنف</th><th>البيان / الصنف</th><th>الكمية</th><th>سعر الوحدة</th><th>إجمالي البند</th><th>مدين${cur ? ' (' + cur + ')' : ''}</th><th>دائن${cur ? ' (' + cur + ')' : ''}</th><th>الرصيد${cur ? ' (' + cur + ')' : ''}</th></tr></thead><tbody>
          <tr><td></td><td colspan="8"><b>رصيد أول الفترة</b></td><td class="num"><b>${n2(s.opening)}</b></td></tr>
          ${dRows}
          <tr style="font-weight:700;background:var(--accent)"><td></td><td colspan="6">الإجمالي</td><td class="num">${n2(s.total_debit)}</td><td class="num">${n2(s.total_credit)}</td><td class="num">${n2(s.closing)}</td></tr>
        </tbody></table></div><p class="muted">إجمالي البند قبل الضريبة؛ الضريبة داخلة في مدين الفاتورة.</p>`;
    let agingHtml = '';
    if (ag) {
      const tot = ag.total || 0;
      const seg = (v, col, lbl) => { const w = tot ? Math.round((v / tot) * 100) : 0; return `<div style="width:${w}%;background:${col};height:26px;display:flex;align-items:center;justify-content:center;color:#fff;font-size:.75em;font-weight:700" title="${lbl}">${w >= 14 ? lbl + ' · ' + n2(v) : ''}</div>`; };
      const cl = ag.party.credit_limit;
      const used = cl ? Math.min(100, Math.round((tot / cl) * 100)) : 0;
      agingHtml = `<div class="card no-print" style="margin:6px 0;padding:10px">
        <h3 style="margin:0 0 8px">أعمار الدين</h3>
        <div style="display:flex;border-radius:8px;overflow:hidden;background:var(--accent)">
          ${tot ? seg(ag.buckets.d0_30, '#0d5c63', '٠-٣٠') + seg(ag.buckets.d31_60, '#e8a33d', '٣١-٦٠') + seg(ag.buckets.d61_90, '#d97706', '٦١-٩٠') + seg(ag.buckets.d90p, '#c0392b', '+٩٠') : '<div style="padding:8px;color:#6b8286">لا توجد مستحقات</div>'}
        </div>
        <div style="display:flex;gap:16px;flex-wrap:wrap;margin-top:8px;font-size:.85em">
          <span>٠-٣٠: <b class="num">${n2(ag.buckets.d0_30)}</b></span><span>٣١-٦٠: <b class="num">${n2(ag.buckets.d31_60)}</b></span><span>٦١-٩٠: <b class="num">${n2(ag.buckets.d61_90)}</b></span><span>+٩٠: <b class="num">${n2(ag.buckets.d90p)}</b></span>
        </div>
        <div class="chip-row" style="margin-top:10px">
          <span class="chip">${ag.count} فاتورة مستحقة</span>
          ${ag.oldest ? `<span class="chip">أقدم فاتورة: ${esc(ag.oldest.number)} · ${esc(ag.oldest.date)} · ${ag.oldest.days} يوم</span>` : ''}
          <span class="chip">آخر تذكير: لا يوجد سجل</span>
          ${ag.payments_count ? '' : '<span class="chip gold">لا توجد أي مدفوعات مسجلة</span>'}
        </div>
        <div style="margin-top:12px;display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end">
          <label class="f" style="flex:1 1 150px">حد الائتمان${cl === null || cl === undefined ? ' (غير محدد)' : ''}<input type="number" step="0.01" min="0" id="clIn" value="${cl === null || cl === undefined ? '' : cl}" placeholder="فاضي = غير محدد"></label>
          <button class="sm" onclick="setCredit(${pid}, document.getElementById('clIn').value)">حفظ الحد</button>
          ${cl ? `<div style="flex:1 1 150px"><div class="muted" style="font-size:.8em">مستخدم ${used}% من الحد</div><div style="background:var(--accent);border-radius:6px;height:8px"><div style="width:${used}%;height:8px;border-radius:6px;background:${used > 90 ? '#c0392b' : '#12868f'}"></div></div></div>` : ''}
          ${ag.count ? `<button class="sm ghost" onclick="reminderPrep(${pid})">جهّز رسالة تذكير</button>` : ''}
        </div>
        <div style="margin-top:10px;border-top:1px solid var(--line);padding-top:8px;font-size:.85em">
          <div style="margin-top:4px">الرصيد المستحق: <b class="num">${n2(Number(s.closing))}</b></div>
          <div class="muted" style="margin-top:2px">حركة الفترة: <b class="num">${n2(Number(s.closing) - Number(s.opening || 0))}</b></div>
        </div>
      </div>`;
    }
    cursAvail = [...new Set([...(s.currencies || []), ...cursAvail])].sort();
    body = `
      <div class="print-area">
        <div class="print-only">
          <div class="sheet-head">
            <div class="sheet-logo"><img src="${co.logo ? esc(co.logo) : '/logo.svg'}" alt=""><div><b>${esc(co.name)}</b><small>سند فاينانس | نظام الموارد البشرية والمحاسبة</small></div></div>
            <div class="sheet-co">${coLines}</div>
          </div>
          <h2 style="text-align:center">كشف حساب ${isSup ? 'مورد' : 'عميل'}${det ? ' تفصيلي بالأصناف' : ''}</h2>
        </div>
        <p style="margin:0 0 6px;font-size:13px"><b>${esc(s.party.name)}</b> (${esc(s.party.code)}) ${s.party.phone ? '· ' + esc(s.party.phone) : ''}<br>الفترة: ${from || 'من البداية'} إلى ${to || 'اليوم'}${cur ? ' · <b>العملة: ' + cur + '</b> (حركات هذه العملة فقط)' : ''}${voids ? ' · <b style="color:#b3261e">يشمل الحركات الملغاة</b>' : ''}</p>
        <div class="stmt-sum" style="display:flex;flex-wrap:wrap;gap:6px;margin:6px 0">
          ${box('الرصيد المستحق', s.closing, 'background:#e8f4ff;flex-basis:100%')}${(s.advances || []).filter((a) => Number(a.available) > 0.004).map((a) => box('دفعة مقدمة متبقية — ' + a.voucher_no, a.available, 'background:#fff7e6')).join('')}${box('رصيد أول الفترة', s.opening)}${box('إجمالي الفواتير (مدين)' + U, invT)}${box((isSup ? 'المدفوع للمورد' : 'المدفوع (التحصيلات)') + ' (دائن)' + U, payT)}${box('إشعارات دائنة / مردودات (دائن)' + U, cnT)}${jT ? box('قيود يومية', jT) : ''}
        </div>
        ${det ? detTable : ''}<div class="table-wrap" style="${det ? 'display:none' : ''}"><table class="grid"><thead><tr><th>التاريخ</th><th>النوع</th><th>وصف العملية</th><th>المرجع</th><th class="num">مدين${cur ? ' (' + cur + ')' : ''}</th><th class="num">دائن${cur ? ' (' + cur + ')' : ''}</th><th class="num">الرصيد${cur ? ' (' + cur + ')' : ''}</th><th class="no-print"></th></tr></thead><tbody>
          <tr><td></td><td colspan="5"><b>رصيد أول الفترة</b></td><td class="num"><b>${n2(s.opening)}</b></td><td class="no-print"></td></tr>
          ${act}
          <tr style="font-weight:700;background:var(--accent)"><td></td><td colspan="3">الإجمالي</td><td class="num">${n2(s.total_debit)}</td><td class="num">${n2(s.total_credit)}</td><td class="num">${n2(s.closing)}</td><td class="no-print"></td></tr>
        </tbody></table></div>
        ${Number(s.adv_used) > 0.004 ? `<p style="margin:8px 0 0;font-size:13.5px"><b>اتصرف من الدفعة المقدمة: ${n2(s.adv_used)}</b> <span class="muted">— حركة داخلية بين الإيرادات المقدمة وحساب ${isSup ? 'المورد' : 'العميل'}، مالهاش أثر على الرصيد.</span></p>` : ''}
        ${fxOpenHtml(s)}
        ${agingHtml}
        <p class="muted">الرصيد الموجب = ${isSup ? 'مستحق للمورد علينا' : 'مستحق لنا على العميل'}.</p>
      </div>`;
  }
  render(PAGE, `
    <div class="card rep" style="padding-top:10px">
      <div class="no-print">${typeof repHead === 'function' ? repHead((isSupV ? 'كشف حساب مورد' : 'كشف حساب عميل') + (det ? ' تفصيلي' : ''), '') : `<h2>${isSupV ? 'كشف حساب مورد' : 'كشف حساب عميل'}${det ? ' تفصيلي' : ''}</h2>`}</div>
      <form class="row no-print" onsubmit="event.preventDefault();const f=this;if(!f.party.value){toast('اختار ${isSupV ? 'المورد' : 'العميل'} الأول، وبعدين اضغط عرض', true);unstickBtn(f);return;}location.hash='#/'+'${PAGE}'+'?party='+f.party.value+'&from='+f.from.value+'&to='+f.to.value+(f.cur.value?'&cur='+f.cur.value:'')+(f.voids&&f.voids.checked?'&voids=1':'')+'${det ? '&det=1' : ''}'">
        <label class="f">${isSupV ? 'المورد' : 'العميل'}<select name="party"><option value="">— اختار ${isSupV ? 'المورد' : 'العميل'} —</option>${customers.map((c) => `<option value="${c.id}" ${String(c.id) === String(pid) ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
        <label class="f">من<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(from)}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="from" value="${from}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
        <label class="f">إلى<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(to)}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="to" value="${to}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
        <label class="f">العملة<select name="cur"><option value="">كل العملات</option>${(cursAvail || []).map((c) => `<option value="${esc(c)}" ${String(c) === cur ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
        <label class="f" style="flex:0 0 auto;flex-direction:row;gap:6px;align-items:center;align-self:flex-end;padding-bottom:7px;white-space:nowrap"><input type="checkbox" name="voids" ${voids ? 'checked' : ''} style="width:auto;margin:0" onchange="stmtVoidsToggle(this)"> <span>إظهار الحركات الملغاة${(!voids && voidsHidden) ? ` <small class="muted">(${voidsHidden} مخفية)</small>` : ''}</span></label>
        <button type="submit">عرض</button>
        <button type="button" class="ghost" onclick="window.print()">طباعة</button>
        ${pid ? `<button type="button" class="ghost" onclick="stmtXlsx(${pid},'${from}','${to}',${det},'${cur}',${voids})">Excel</button>` : ''}
        ${pid ? (((customers.find((c) => String(c.id) === String(pid)) || {})._k === 'مورد') ? `<button type="button" class="ghost" onclick="payModal(${pid})">+ سداد</button>` : `<button type="button" class="ghost" onclick="receiptModal(${pid})">+ تحصيل</button>`) : ''}
      </form>
      ${body}
    </div>`);
};
// v676: توجل «إظهار الحركات الملغاة» بيطبّق فورًا على نفس الكشف
window.stmtVoidsToggle = (cb) => {
  const sp = new URLSearchParams(location.hash.split('?')[1] || '');
  if (cb && cb.checked) sp.set('voids', '1'); else sp.delete('voids');
  const page = location.hash.split('?')[0].replace('#/', '');
  location.hash = '#/' + page + '?' + sp.toString();
};
VIEWS.acc_cstatement = () => stmtView('customer', false);
VIEWS.acc_cstatementd = () => stmtView('customer', true);
VIEWS.acc_sstatement = () => stmtView('supplier', false);
VIEWS.acc_sstatementd = () => stmtView('supplier', true);
// رابط قديم: يحوّل للشاشة الصح حسب نوع الطرف
VIEWS.acc_statement = async () => {
  const sp = new URLSearchParams(location.hash.split('?')[1] || '');
  const sups = await api('/api/acc/parties?kind=supplier');
  const isSup = sups.some((x) => String(x.id) === String(sp.get('party')));
  sp.delete('mode'); location.replace('#/' + (isSup ? 'acc_sstatement' : 'acc_cstatement') + '?' + sp.toString());
};
async function stmtXlsx(pid, from, to, det, cur, voids) {
  try {
    const r = await fetch(`/api/acc/statement.xlsx?party_id=${pid}${from ? '&from=' + from : ''}${to ? '&to=' + to : ''}${cur ? '&cur=' + cur : ''}${det ? '&detail=1' : ''}${voids ? '&voids=1' : ''}`, { credentials: 'same-origin' });
    if (!r.ok) throw new Error('تعذّر تحميل الملف');
    const blob = await r.blob();
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'كشف-حساب' + (det ? '-تفصيلي' : '') + '.xlsx'; document.body.appendChild(a); a.click(); a.remove();
  } catch (e) { toast(e.message, true); }
}
async function voidReceipt(id) {
  if (!await appConfirm('إلغاء السند؟ الرصيد هيرجع يزيد (ولو السند موزّع على كذا فاتورة هيتلغي كله).')) return;
  try { await api('/api/acc/payments/' + id + '/void', 'POST'); toast('تم الإلغاء'); router(); } catch (e) { toast(e.message, true); }
}


// ---- استيراد الأصناف من Excel/CSV ----
window.itemsTemplate = async () => {
  try {
    const r = await fetch('/api/acc/items/template.xlsx', { credentials: 'same-origin' });
    if (!r.ok) throw new Error('تعذّر تحميل القالب');
    const blob = await r.blob();
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'قالب-الأصناف.xlsx'; document.body.appendChild(a); a.click(); a.remove();
  } catch (e) { toast(e.message, true); }
};
window.importItems = () => {
  const bg = modal('استيراد أصناف من ملف', `<div id="impBox">
    <p class="muted">الملف Excel (xlsx) أو CSV. اختار الملف، وبعدها طابق أعمدة ملفك على الخانات (الاسم إجباري والباقي اختياري)، وشوف المعاينة قبل الحفظ. لا يُحفظ شيء قبل ما تدوس «حفظ».</p>
    <p><button type="button" class="sm ghost" onclick="itemsTemplate()">تحميل القالب</button></p>
    <label class="f">اختر الملف<input type="file" id="impFile" accept=".xlsx,.csv,.txt,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"></label>
    <div id="impMap"></div>
    <div id="impOut"></div>
    <div class="actions"><button type="button" id="impGo" style="display:none">حفظ</button><button type="button" class="ghost" onclick="this.closest('.modal-bg').remove()">إغلاق</button></div></div>`, { xwide: true });
  let b64 = '', fname = '', headers = [], fields = [];
  const out = bg.querySelector('#impOut'), go = bg.querySelector('#impGo'), mapBox = bg.querySelector('#impMap');
  const STAT = { new: '✓ جديد', exists: '⏭ موجود', dup: '⏭ مكرر في الملف', error: '✗ خطأ' };
  const mapVal = () => { const m = {}; mapBox.querySelectorAll('select[data-imp]').forEach((el) => { if (el.value !== '') m[el.dataset.imp] = Number(el.value); }); return m; };
  const renderMap = (hs, mp, flds) => {
    headers = hs || []; if (flds && flds.length) fields = flds;
    if (!headers.length || !fields.length) { mapBox.innerHTML = ''; return; }
    mapBox.innerHTML = `<div class="card" style="padding:10px"><b>تطابق الأعمدة</b><p class="muted" style="margin:4px 0 8px">اختار من ملفك العمود اللي يقابل كل خانة. الاسم إجباري، والباقي اختياري.</p>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:8px">${fields.map(([k, l, req]) => `<label class="f">${esc(l)}${req ? ' *' : ''}<select data-imp="${k}"><option value="">— بدون —</option>${headers.map((h, i) => `<option value="${i}" ${String(mp[k]) === String(i) ? 'selected' : ''}>${esc(h || ('عمود ' + (i + 1)))}</option>`).join('')}</select></label>`).join('')}</div></div>`;
    mapBox.querySelectorAll('select[data-imp]').forEach((el) => { el.onchange = () => preview(); });
  };
  const preview = async () => {
    if (!b64) return;
    go.style.display = 'none';
    out.innerHTML = '<p class="muted">⏳ بيقرأ الملف...</p>';
    try {
      const r = await api('/api/acc/items/import', 'POST', { data: b64, filename: fname, mapping: mapVal() });
      renderMap(r.headers, r.mapping, r.fields);
      if (r.error) { out.innerHTML = `<p class="neg">${esc(r.error)}</p><p class="muted">اختار الأعمدة من «تطابق الأعمدة» فوق وشوف المعاينة تاني.</p>`; return; }
      const sm = r.summary;
      const bad = r.rows.filter((x) => x.status === 'error'), rest = r.rows.filter((x) => x.status !== 'error');
      const show = [...bad, ...rest].slice(0, 60);
      out.innerHTML = `<p><b>${sm.total}</b> صف: ✓ جديد ${sm.new} · ⏭ موجود/مكرر ${sm.exists + sm.dup} · ✗ أخطاء ${sm.error}${sm.auto_code ? ' · كود تلقائي ' + sm.auto_code : ''}</p>
        <div class="table-wrap"><table class="grid" style="min-width:840px"><thead><tr><th>صف</th><th>الحالة</th><th>الكود</th><th>الاسم</th><th>الماركة</th><th>وحدة</th><th>تكلفة</th><th>تجزئة</th><th>جملة</th><th>كمية</th><th>المخزن</th></tr></thead><tbody>${show.map((x) => `<tr class="${x.status === 'error' ? 'neg' : x.status === 'new' ? '' : 'muted'}"><td class="num">${x.n}</td><td>${STAT[x.status]}${x.errors.length ? '<br><small>' + esc(x.errors.join('، ')) + '</small>' : ''}</td><td>${esc(x.code)}${x.auto_code ? ' <small>(تلقائي)</small>' : ''}</td><td>${esc(x.name)}</td><td>${esc(x.brand || '—')}</td><td>${esc(x.unit || '')}</td><td class="num">${n2(x.cost)}</td><td class="num">${n2(x.price)}</td><td class="num">${Number(x.wholesale) > 0 ? n2(x.wholesale) : '—'}</td><td class="num">${x.qty || ''}</td><td>${esc(x.warehouse || '')}</td></tr>`).join('')}</tbody></table></div>
        ${r.rows.length > 60 ? '<p class="muted">معروض أول 60 صف (الأخطاء الأول).</p>' : ''}
        ${sm.error ? '<p class="neg">صلّح الأخطاء (في الملف أو في تطابق الأعمدة) وشوف المعاينة تاني. لم يُحفظ شيء.</p>' : sm.new ? '' : '<p class="muted">لا توجد أصناف جديدة.</p>'}`;
      if (!sm.error && sm.new) { go.textContent = `حفظ ${sm.new} صنف`; go.style.display = ''; }
    } catch (e) { out.innerHTML = `<p class="neg">${esc(e.message)}</p>`; }
  };
  bg.querySelector('#impFile').onchange = (ev) => {
    const f = ev.target.files[0]; if (!f) return;
    go.style.display = 'none'; out.innerHTML = ''; mapBox.innerHTML = ''; headers = [];
    if (f.size > 600000) return toast('الملف كبير (أكتر من 600 كيلو). قسّمه.', true);
    const rd = new FileReader();
    rd.onload = async () => { b64 = String(rd.result).split(',')[1] || ''; fname = f.name; await preview(); };
    rd.readAsDataURL(f);
  };
  go.onclick = async () => {
    go.disabled = true; const old = go.textContent; go.textContent = 'بيحفظ... استنى (ممكن ياخد دقيقة)';
    out.insertAdjacentHTML('afterbegin', '<p id="impWait" class="muted">⏳ بيحفظ الأصناف، متقفلش الصفحة.</p>');
    try {
      const r = await api('/api/acc/items/import', 'POST', { data: b64, filename: fname, commit: true, mapping: mapVal() });
      const list = await api('/api/acc/items');
      go.style.display = 'none';
      out.innerHTML = `<p class="pos"><b>✓ اتحفظ ${r.items} صنف</b> (${r.moves} منهم برصيد افتتاحي، واتخطّى ${r.skipped}).</p>
        ${r.opening_value ? `<p class="muted">قيمة المخزون الافتتاحي التي سُجلت: <b>${n2(r.opening_value)}</b> ج.م — بتظهر في «المحاسبة ← الأرصدة الافتتاحية»، والقيد الافتتاحي بيتعمل من هناك.</p>` : ''}
        <p class="muted">إجمالي الأصناف الآن في القايمة: <b>${list.length}</b>.</p>`;
      bg.querySelector('.actions').innerHTML = '<button type="button" onclick="this.closest(\'.modal-bg\').remove()">عرض الأصناف</button>';
      VIEWS.acc_items();
    } catch (e) {
      go.disabled = false; go.textContent = old; const w = bg.querySelector('#impWait'); if (w) w.remove();
      out.insertAdjacentHTML('afterbegin', `<p class="neg">✗ ما اتحفظش: ${esc(e.message)}. اتأكد من القايمة قبل ما ترفع تاني.</p>`);
    }
  };
};


// ---- تحديث الأسعار من ملف ----
window.downloadItemsXlsx = async () => {
  try {
    const r = await fetch('/api/acc/items/export.xlsx', { credentials: 'same-origin' });
    if (!r.ok) throw new Error('تعذّر تحميل الأصناف');
    const blob = await r.blob();
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'الأصناف-الحالية.xlsx'; document.body.appendChild(a); a.click(); a.remove();
  } catch (e) { toast(e.message, true); }
};
window.updatePrices = () => {
  const bg = modal('تحديث الأسعار من ملف', `<div>
    <p class="muted">1) حمّل الأصناف الحالية. 2) املا عمود «سعر البيع» (وممكن «التكلفة» و«الضريبة»). 3) ارفع الملف هنا. الخلية الفاضية = من غير تغيير. الأكواد لازم تكون موجودة، وأي خطأ = لا يُعدَّل شيء.</p>
    <p><button type="button" class="sm ghost" onclick="downloadItemsXlsx()">تحميل الأصناف الحالية (Excel)</button></p>
    <label class="f">اختر الملف<input type="file" id="prFile" accept=".xlsx,.csv,.txt,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"></label>
    <div id="prOut"></div>
    <div class="actions"><button type="button" id="prGo" style="display:none">تطبيق</button><button type="button" class="ghost" onclick="this.closest('.modal-bg').remove()">إغلاق</button></div></div>`);
  let b64 = '', fname = '';
  const out = bg.querySelector('#prOut'), go = bg.querySelector('#prGo');
  const chg = (o) => (o.old === o.new ? `<span class="muted">${n2(o.new)}</span>` : `<s class="muted">${n2(o.old)}</s> ← <b>${n2(o.new)}</b>`);
  const vchg = (o) => (o.old === o.new ? `<span class="muted">${VAT_NAMES[o.new]}</span>` : `<s class="muted">${VAT_NAMES[o.old]}</s> ← <b>${VAT_NAMES[o.new]}</b>`);
  bg.querySelector('#prFile').onchange = (ev) => {
    const f = ev.target.files[0]; if (!f) return;
    go.style.display = 'none'; out.innerHTML = '';
    if (f.size > 600000) return toast('الملف كبير (أكتر من 600 كيلو). قسّمه.', true);
    const rd = new FileReader();
    rd.onload = async () => {
      b64 = String(rd.result).split(',')[1] || ''; fname = f.name;
      try {
        const r = await api('/api/acc/items/prices', 'POST', { data: b64, filename: fname });
        const sm = r.summary;
        const order = { error: 0, change: 1, same: 2 };
        const show = [...r.rows].sort((x, y) => order[x.status] - order[y.status]).slice(0, 80);
        out.innerHTML = `<p><b>${sm.total}</b> صف: ✏️ هيتغيّر ${sm.change} · ⏭ من غير تغيير ${sm.same} · ✗ أخطاء ${sm.error}</p>
          <div class="table-wrap"><table class="grid"><thead><tr><th>الكود / الحالة</th><th>الاسم</th><th>سعر البيع</th><th>التكلفة</th><th>الضريبة</th></tr></thead><tbody>${show.map((x) => `<tr class="${x.status === 'error' ? 'neg' : x.status === 'same' ? 'muted' : ''}"><td><b>${esc(x.code)}</b> <span class="muted">(صف ${x.n})</span><br>${x.status === 'error' ? '✗ ' + esc(x.errors.join('، ')) : x.status === 'change' ? '✏️ تغيير' : '⏭ ثابت'}${x.stock_qty != null ? ' ⚠️ عليه رصيد' : ''}</td><td>${esc(x.name)}</td>${x.price ? `<td class="num">${chg(x.price)}</td><td class="num">${chg(x.cost)}</td><td>${vchg(x.vat)}</td>` : '<td></td><td></td><td></td>'}</tr>`).join('')}</tbody></table></div>
          ${r.rows.length > 80 ? '<p class="muted">معروض أول 80 صف (الأخطاء والتغييرات الأول).</p>' : ''}
          ${sm.stock_cost ? `<div class="card" style="border:1px solid #d97706"><p>⚠️ <b>${sm.stock_cost}</b> صنف عليهم رصيد في المخزن وتكلفتهم هتتغيّر. تغيير التكلفة بيغيّر التكلفة الافتراضية للصنف (للحركات الجاية) بس، <b>مش بيغيّر قيمة الرصيد الحالي</b> في المخزون والدفتر.</p>
          <label><input type="checkbox" id="prReval"> كمان قيّم الرصيد الحالي بالتكلفة الجديدة (فرق التقييم <b>${n2(sm.reval_total)}</b> ج.م بيتسجل في قيد مخزون واحد)</label></div>` : ''}
          ${sm.error ? '<p class="neg">صلّح الأخطاء في الملف وارفعه تاني. لم يُعدَّل شيء.</p>' : sm.change ? '' : '<p class="muted">لا يوجد أي تغيير في الملف.</p>'}`;
        if (!sm.error && sm.change) { go.textContent = `تطبيق على ${sm.change} صنف`; go.style.display = ''; }
      } catch (e) { out.innerHTML = `<p class="neg">${esc(e.message)}</p>`; }
    };
    rd.readAsDataURL(f);
  };
  go.onclick = async () => {
    const rv = bg.querySelector('#prReval'); const revalue = !!(rv && rv.checked);
    go.disabled = true; const old = go.textContent; go.textContent = 'بيطبّق... استنى';
    try {
      const r = await api('/api/acc/items/prices', 'POST', { data: b64, filename: fname, commit: true, revalue });
      go.style.display = 'none';
      out.innerHTML = `<p class="pos"><b>✓ اتعدّل ${r.updated} صنف</b>${r.revalued ? ` · اتقيّم رصيد ${r.revalued} صنف بفرق ${n2(r.reval_total)} ج.م` : ''}.</p>`;
      bg.querySelector('.actions').innerHTML = '<button type="button" onclick="this.closest(\'.modal-bg\').remove()">عرض الأصناف</button>';
      VIEWS.acc_items();
    } catch (e) {
      go.disabled = false; go.textContent = old;
      out.insertAdjacentHTML('afterbegin', `<p class="neg">✗ ما اتعدّلش: ${esc(e.message)}</p>`);
    }
  };
};


// ---- سحب بنود فاتورة من طلبية عميل (المسلَّم ولم تُفوتر، أو الكمية كاملة) ----
const ordProg = (o) => `تسليم ${o.q_del}/${o.q_ord} · فوترة ${o.q_inv}/${o.q_ord}`;
async function pullOrderModal() {
  const [list, whs] = await Promise.all([api('/api/acc/orders'), api('/api/acc/warehouses')]);
  const open = list.filter((o) => o.status !== 'cancelled' && o.q_inv + 1e-9 < o.q_ord);
  const bg = modal('سحب من طلبية', `<div class="f"><input id="poQ" placeholder="ابحث برقم الطلبية أو اسم العميل" autocomplete="off"></div>
    <div class="f"><label><input type="radio" name="poMode" value="del" checked> المسلَّم ولم تُفوتر (الأساسي)</label>
    <label><input type="radio" name="poMode" value="full"> الكمية المطلوبة كاملة</label></div>
    <div id="poWh" class="f" style="display:none"><span class="muted">هيتعمل إذن صرف تلقائي للكمية اللي لم اتسلّمتش، والمخزون هيتخصم مرة واحدة من المخزن ده:</span><select id="poWhSel">${whOptions(whs)}</select></div>
    <div id="poList" style="max-height:48vh;overflow:auto"></div>`);
  const draw = () => {
    const q = arNorm(bg.querySelector('#poQ').value), mode = bg.querySelector('[name=poMode]:checked').value;
    const rows = open.filter((o) => (mode === 'full' || o.q_del > o.q_inv + 1e-9) && (!q || arNorm(o.number + ' ' + o.party_name).includes(q)));
    bg.querySelector('#poList').innerHTML = rows.length ? `<table class="grid"><tbody>${rows.map((o) => `<tr data-id="${o.id}" style="cursor:pointer"><td><b>${esc(o.number)}</b><br><span class="muted">${esc(o.party_name)} · ${o.date}</span></td><td class="muted">${ordProg(o)}</td><td><button type="button" class="sm" data-pick="${o.id}">اختر</button></td></tr>`).join('')}</tbody></table>` : '<p class="muted">لا توجد طلبيات مطابقة.</p>';
    bg.querySelectorAll('[data-pick]').forEach((b) => { b.onclick = () => pickOrder(bg, Number(b.dataset.pick), mode, Number(bg.querySelector('#poWhSel').value) || null); });
  };
  bg.querySelector('#poQ').oninput = draw;
  bg.querySelectorAll('[name=poMode]').forEach((r) => { r.onchange = () => { bg.querySelector('#poWh').style.display = r.value === 'full' && r.checked ? '' : bg.querySelector('#poWh').style.display; if (r.checked) bg.querySelector('#poWh').style.display = r.value === 'full' ? '' : 'none'; draw(); }; });
  draw();
}
async function pickOrder(bg, id, mode, whId) {
  try {
    const o = await api('/api/acc/orders/' + id);
    if (mode === 'full') {
      const left = o.lines.filter((l) => l.qty - l.delivered > 1e-9);
      if (left.length) {
        if (!whId) return toast('اختر المخزن', true);
        if (!await appConfirm('الكمية المطلوبة كاملة: سيُعمل إذن صرف تلقائي للكمية التي لم تُستلم، وسيخصم من المخزون الآن. هل تكمل؟')) return;
        await apiAck('/api/acc/deliveries', 'POST', { order_id: id, warehouse_id: whId, date: todayStr(), note: 'صرف تلقائي عند الفوترة بالكمية الكاملة', lines: left.map((l) => ({ order_line_id: l.id, qty: Math.round((l.qty - l.delivered) * 1000) / 1000 })) });
      }
    }
    const b = await api('/api/acc/orders/' + id + '/billable');
    if (!b.lines.length) { bg.remove(); return toast('لا توجد كميات مسلَّمة ولم تُفوتر في هذه الطلبية', true); }
    state.fromOrder = { id, number: o.number, party_id: o.party_id, lines: b.lines };
    // المخزن من إذن الصرف تلقائي
    const whIds = [...new Set(b.lines.map((l) => l.warehouse_id).filter(Boolean))];
    const whNames = [...new Set(b.lines.map((l) => l.warehouse_name).filter(Boolean))];
    const wsel = document.querySelector('#invForm [name=warehouse_id]');
    if (wsel) { wsel.value = whIds.length === 1 ? String(whIds[0]) : ''; wsel.disabled = true; }
    const dsel = document.querySelector('#invForm [name=due_date]'); if (dsel) dsel.value = o.due_date || ''; // الاستحقاق من الطلبية (فاضي لو مفيش)
    const sel = document.querySelector('#invForm [name=party_id]');
    sel.value = o.party_id; sel.disabled = true;
    // v680: الدفعات المتاحة تتعرض مربوطة بأمر البيع، والمربوطة بالأمر ده بتتختار لوحدها
    if (typeof invAdvLoad === 'function') invAdvLoad();
    // v601: لو العميل خارجي/تصدير، بلوك بيانات التصدير يظهر فورًا باللي متسجل على كارت العميل
    if (typeof invExportToggle === 'function') invExportToggle();
    document.getElementById('manual').style.display = 'none';
    document.getElementById('fromOrderBox').innerHTML = `<p><b>من طلبية ${esc(o.number)}</b> — ${esc(o.party_name)}${whNames.length ? ' · <b>المخزن: ' + whNames.map(esc).join(' و ') + '</b> (من إذن الصرف)' : ''} <span class="muted">(${ordProg(o)})</span>${o.no_vat ? ' · <b>بدون ضريبة</b>' : ''}${Number(o.wht_rate) ? ' · ضريبة خصم وإضافة ' + Number(o.wht_rate) + '%' : ''}</p>
      <div class="table-wrap"><table class="grid doc-lines"><thead><tr><th>الإذن</th><th class="c-item">البند</th><th class="num">المتاح للفوترة</th><th>الكمية</th><th>السعر</th></tr></thead><tbody>${b.lines.map((l) => `<tr><td>${esc(l.delivery_number)}</td><td>${esc(l.description)}</td><td class="num">${l.available}</td><td><input class="oq" data-id="${l.delivery_line_id || ''}" data-ol="${l.order_line_id || ''}" type="number" step="0.001" min="0" max="${l.available}" value="${l.available}" style="width:80px"></td><td class="num">${n2(l.price)}</td></tr>`).join('')}</tbody></table></div>
      <p class="muted">السعر والخصم والضريبة من الطلبية. الفاتورة بتتسجل مربوطة بالطلبية، ومش هتقدر تفوتر نفس الكمية مرتين. <button type="button" class="sm ghost" onclick="clearFromOrder()">إلغاء السحب</button></p>`;
    document.querySelectorAll('#fromOrderBox .oq').forEach((el) => { el.oninput = recalcFromOrder; });
    recalcFromOrder();
    bg.remove(); toast('اتسحبت بنود الطلبية ' + o.number);
  } catch (e) { toast(e.message, true); }
}
// إجماليات الفاتورة وهي مسحوبة من طلبية/إذن صرف: بتتحسب أوتوماتيك من الكميات والأسعار والضريبة
function recalcFromOrder() {
  const fo = state.fromOrder; if (!fo || !fo.lines) return;
  const st = state.inv.st, incl = st.acc_prices_include_vat === '1';
  const rate = { std: Number(st.acc_vat_std) || 0, tbl: Number(st.acc_vat_table) || 0, zero: 0, exempt: 0 };
  let sub = 0, vat = 0;
  document.querySelectorAll('#fromOrderBox .oq').forEach((el) => {
    const l = fo.lines.find((x) => String(x.delivery_line_id) === String(el.dataset.id)); if (!l) return;
    const q = Number(el.value) || 0, p = Number(l.price) || 0, d = Number(l.discount_pct) || 0, r = rate[l.vat_code] || 0;
    const after = q * p * (1 - d / 100);
    const net = incl ? after / (1 + r / 100) : after, v = incl ? after - net : after * r / 100;
    sub += Math.round(net * 100) / 100; vat += Math.round(v * 100) / 100;
  });
  const el2 = document.getElementById('invTotals');
  if (el2) el2.innerHTML = `<div class="kpi"><div class="kn">${n2(sub)}</div><div class="kl">قبل الضريبة</div></div><div class="kpi"><div class="kn">${n2(vat)}</div><div class="kl">الضريبة</div></div><div class="kpi accent"><div class="kn">${n2(sub + vat)}</div><div class="kl">الإجمالي</div></div>`;
  if (el2) setTafqitLive(el2, sub + vat);
}
function clearFromOrder() {
  state.fromOrder = null; document.getElementById('fromOrderBox').innerHTML = '';
  const t = document.getElementById('invTotals'); if (t) { t.innerHTML = ''; setTafqitLive(t, 0); }
  const sel = document.querySelector('#invForm [name=party_id]'); sel.disabled = false; document.getElementById('manual').style.display = '';
  const wsel = document.querySelector('#invForm [name=warehouse_id]'); if (wsel) { wsel.disabled = false; wsel.value = ''; }
}

// ---------- التحويل بين المخازن ----------
VIEWS.acc_transfers = async () => {
  const [list, whs, items, stock] = await Promise.all([api('/api/acc/transfers'), api('/api/acc/warehouses'), api('/api/acc/items'), api('/api/acc/stock')]);
  state.accWhs = whs; state.accItems = items; state.accStock = stock;
  const rows = list.map((t) => `<tr><td>${esc(t.number)}</td><td>${esc(t.date)}</td><td>${esc(t.from_name || '—')}</td><td>${esc(t.to_name || '—')}</td><td class="num">${t.lines_count}</td><td class="num">${n2(t.qty_total)}</td><td class="num">${n2(t.value_total)}</td><td>${esc(t.note || '')}</td></tr>`).join('');
  render('acc_transfers', `
    <div class="card">
      <h2>التحويل بين المخازن <button class="sm" style="float:left" onclick="newTransfer()">+ تحويل جديد</button></h2>
      <div class="table-wrap"><table class="grid"><thead><tr><th>الرقم</th><th>التاريخ</th><th>من مخزن</th><th>إلى مخزن</th><th>الأصناف</th><th>الكمية</th><th>القيمة الدفترية</th><th>ملاحظات</th></tr></thead>
      <tbody>${rows || '<tr><td colspan="8" class="muted">لا توجد تحويلات.</td></tr>'}</tbody></table></div>
      <p class="muted" style="margin-top:8px">التحويل بينقل الكمية من مخزن لمخزن <b>بقيمة التكلفة الدفترية</b> (من غير سعر تحويل). لو المخزنين في نفس الفرع: قيد واحد مخزون بمخزون. لو في فرعين مختلفين: قيدين — واحد في كل فرع على حساب 1150 «جاري فروع» — والحساب بيقفل بصفر على مستوى الشركة. القيمة والكمية بتتسجل على المخازن، وكل قيد بيتقيّد على فرعه.</p>
    </div>`);
};
let TR_BG = null;
function trAvail(itemId, whId) {
  const r = (state.accStock || []).find((s) => Number(s.item_id) === Number(itemId) && Number(s.warehouse_id) === Number(whId));
  return r ? Number(r.qty) : 0;
}
function trItemOpts() {
  return (state.accItems || []).filter((i) => i.active && i.track_stock).map((i) => `<option value="${i.id}">${esc(i.code)} - ${esc(i.name)}</option>`).join('');
}
function trRefreshAvail() {
  if (!TR_BG) return;
  const whId = Number(TR_BG.querySelector('[name=from_wh]').value);
  TR_BG.querySelectorAll('#trLines .tr-row').forEach((tr) => {
    const sel = tr.querySelector('.tri');
    const av = trAvail(sel.value, whId);
    const cell = tr.querySelector('.av');
    cell.textContent = Math.round(av * 1000) / 1000;
    cell.style.color = av > 0 ? '' : '#b91c1c';
  });
}
window.trAddLine = () => {
  if (!TR_BG) return;
  const tb = TR_BG.querySelector('#trLines');
  const tr = document.createElement('div');
  tr.className = 'tr-row';
  tr.style.cssText = 'border:1px solid var(--line);border-radius:10px;padding:8px;margin-bottom:8px';
  tr.innerHTML = `<select class="tri" style="width:100%">${trItemOpts()}</select>
    <div style="display:flex;gap:8px;align-items:center;margin-top:8px"><span class="muted" style="white-space:nowrap">المتاح: <b class="av">0</b></span><input class="trq" type="number" step="0.001" min="0" placeholder="الكمية" style="width:110px"><button type="button" class="sm danger" style="margin-inline-start:auto" onclick="this.closest('.tr-row').remove()">حذف</button></div>`;
  tb.appendChild(tr);
  tr.querySelector('.tri').onchange = trRefreshAvail;
  trRefreshAvail();
};
window.newTransfer = () => {
  const whs = (state.accWhs || []).filter((w) => w.active !== 0);
  if (whs.length < 2) return toast('محتاج مخزنين على الأقل عشان تعمل تحويل', true);
  const whOpts = (sel) => whs.map((w) => `<option value="${w.id}" ${Number(sel) === Number(w.id) ? 'selected' : ''}>${esc(w.name)}${w.branch_name ? ' — ' + esc(w.branch_name) : ''}</option>`).join('');
  const bg = modal('تحويل بين المخازن', `
    <form id="trForm">
      <label class="f">من مخزن<select name="from_wh">${whOpts(whs[0].id)}</select></label>
      <label class="f">إلى مخزن<select name="to_wh">${whOpts(whs[1].id)}</select></label>
      <label class="f">التاريخ<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(todayStr())}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="date" value="${todayStr()}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
      <label class="f">ملاحظات<input name="note" placeholder="مثال: تحويل لبضاعة الفرع التاني"></label>
      <div class="full"><div id="trLines"></div>
      <button type="button" class="sm ghost" style="margin-top:6px" onclick="trAddLine()">+ بند</button></div>
      <div class="actions"><button type="submit">حفظ التحويل</button><button type="button" class="ghost" onclick="this.closest('.modal-bg').remove()">إلغاء</button></div>
    </form>`);
  TR_BG = bg;
  bg.querySelector('[name=from_wh]').onchange = trRefreshAvail;
  trAddLine();
  bg.querySelector('#trForm').onsubmit = async (ev) => {
    ev.preventDefault();
    const fd = new FormData(ev.target);
    const lines = [];
    bg.querySelectorAll('#trLines .tr-row').forEach((tr) => {
      const q = Number(tr.querySelector('.trq').value);
      if (q > 0) lines.push({ item_id: Number(tr.querySelector('.tri').value), qty: q });
    });
    if (!lines.length) return toast('أضف صنفًا بكمية', true);
    try {
      const r = await api('/api/acc/transfers', 'POST', { from_wh: Number(fd.get('from_wh')), to_wh: Number(fd.get('to_wh')), date: fd.get('date'), note: fd.get('note'), lines });
      bg.remove(); TR_BG = null; toast('اتحفظ التحويل ' + r.number); VIEWS.acc_transfers();
    } catch (e) { toast(e.message, true); }
  };
};


// ================= متابعات العملاء =================
// أربع حالات بس: مهتم / عرض سعر / اتفقنا / اتأجل. مفيش أي إشعار أو تذكير بيتبعت لحد.
const FU_STATUS = [['interested', 'مهتم'], ['quote', 'عرض سعر'], ['agreed', 'اتفقنا'], ['postponed', 'اتأجل']];
const FU_KINDS = [['call', 'مكالمة'], ['meeting', 'ميعاد'], ['note', 'ملاحظة']];
const fuSt = (k) => (FU_STATUS.find((x) => x[0] === k) || FU_STATUS[0])[1];
const fuKind = (k) => (FU_KINDS.find((x) => x[0] === k) || FU_KINDS[0])[1];
const fuToday = () => { try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); } catch (e) { return new Date().toISOString().slice(0, 10); } };
const hashParty = () => Number(((location.hash.split('?')[1] || '').split('&').map((x) => x.split('=')).find((x) => x[0] === 'party') || [])[1] || 0);

// متابعة عميل واحد: قائمة + إضافة + تعديل + حذف
VIEWS.acc_cfollow = async () => {
  const pid = hashParty();
  const parties = await api('/api/acc/parties?kind=customer');
  const party = parties.find((p) => p.id === pid);
  if (!party) { render('acc_cfollow', '<div class="card"><h2>العميل غير موجود</h2><p class="muted">ارجع لقائمة العملاء واختار عميل.</p><button class="sm" onclick="location.hash=\'#/acc_customers\'">رجوع</button></div>'); return; }
  state.fuParty = pid;
  const rows = await api('/api/acc/followups?party_id=' + pid);
  const opts = (list, sel) => list.map(([k, v]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${v}</option>`).join('');
  render('acc_cfollow', `
    <div class="card">
      <h2>متابعة العميل: ${esc(party.name)} <button class="sm ghost" style="float:left" onclick="location.hash='#/acc_customers'">رجوع للعملاء</button></h2>
      <form id="fuForm" class="grid" style="margin-top:8px">
        <label class="f">التاريخ<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(fuToday())}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="due_date" value="${fuToday()}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
        <label class="f">النوع<select name="kind">${opts(FU_KINDS, 'call')}</select></label>
        <label class="f">الحالة<select name="status">${opts(FU_STATUS, 'interested')}</select></label>
        <label class="f full">ملاحظة<input name="note" maxlength="500"></label>
        <div class="actions"><button type="submit">إضافة متابعة</button></div>
      </form>
      <div class="table-wrap" style="margin-top:12px"><table class="grid"><thead><tr><th>التاريخ</th><th>النوع</th><th>الحالة</th><th>ملاحظة</th><th></th></tr></thead><tbody>
        ${rows.map((f) => `<tr><td class="num">${esc(f.due_date)}</td><td>${fuKind(f.kind)}</td><td>${fuSt(f.status)}</td><td>${esc(f.note)}</td>
          <td><div style="display:flex;gap:4px;flex-wrap:wrap"><button class="sm ghost" onclick="fuEdit(${f.id})">تعديل</button><button class="sm danger" onclick="fuDel(${f.id})">حذف</button></div></td></tr>`).join('') || '<tr><td colspan="5" class="muted">لا يوجد متابعات بعد.</td></tr>'}
      </tbody></table></div>
    </div>`);
  document.getElementById('fuForm').onsubmit = async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.target));
    body.party_id = pid;
    try { await api('/api/acc/followups', 'POST', body); toast('اتضافت'); VIEWS.acc_cfollow(); } catch (err) { toast(err.message, true); }
  };
};
window.fuEdit = async (id) => {
  const pid = state.fuParty;
  const rows = await api('/api/acc/followups?party_id=' + pid);
  const f = rows.find((x) => x.id === id); if (!f) return;
  const opts = (list, sel) => list.map(([k, v]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${v}</option>`).join('');
  const bg = document.createElement('div'); bg.className = 'modal-bg';
  bg.innerHTML = `<div class="modal"><h2>تعديل المتابعة</h2><form id="fuEditForm">
    <label class="f">التاريخ<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(esc(f.due_date))}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="due_date" value="${esc(f.due_date)}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
    <label class="f">النوع<select name="kind">${opts(FU_KINDS, f.kind)}</select></label>
    <label class="f">الحالة<select name="status">${opts(FU_STATUS, f.status)}</select></label>
    <label class="f">ملاحظة<input name="note" maxlength="500" value="${esc(f.note || '')}"></label>
    <div class="actions"><button type="submit">حفظ</button><button type="button" class="ghost" onclick="this.closest('.modal-bg').remove()">إلغاء</button></div></form></div>`;
  document.body.appendChild(bg);
  bg.querySelector('#fuEditForm').onsubmit = async (ev) => {
    ev.preventDefault();
    try { await api('/api/acc/followups/' + id, 'PUT', Object.fromEntries(new FormData(ev.target))); bg.remove(); toast('اتحفظت'); VIEWS.acc_cfollow(); } catch (e) { toast(e.message, true); }
  };
};
window.fuDel = async (id) => {
  if (!await appConfirm('حذف المتابعة دي؟')) return;
  try { await api('/api/acc/followups/' + id, 'DELETE'); toast('اتحذفت'); VIEWS.acc_cfollow(); } catch (e) { toast(e.message, true); }
};

// شاشة المتابعات: المستحق النهاردة والمتأخر
VIEWS.acc_followups = async () => {
  const r = await api('/api/acc/followups');
  const today = r.today, rows = r.rows || [];
  const late = rows.filter((f) => f.due_date < today), due = rows.filter((f) => f.due_date === today);
  const tbl = (list) => `<div class="table-wrap"><table class="grid"><thead><tr><th>التاريخ</th><th>العميل</th><th>النوع</th><th>آخر حالة</th><th>ملاحظة</th><th></th></tr></thead><tbody>
    ${list.map((f) => `<tr><td class="num">${esc(f.due_date)}</td><td>${esc(f.party_name)}</td><td>${fuKind(f.kind)}</td><td>${fuSt(f.status)}</td><td>${esc(f.note)}</td>
      <td><button class="sm" onclick="location.hash='#/acc_cfollow?party=${f.party_id}'">فتح العميل</button></td></tr>`).join('') || '<tr><td colspan="6" class="muted">لا توجد.</td></tr>'}
  </tbody></table></div>`;
  render('acc_followups', `
    <div class="card"><h2>متابعات متأخرة (${late.length})</h2>${tbl(late)}</div>
    <div class="card"><h2>متابعات مستحقة النهاردة (${due.length})</h2>${tbl(due)}</div>`);
};


// ================= العملات وأسعار الصرف =================
VIEWS.acc_currencies = async () => {
  const [curs, fx] = await Promise.all([api('/api/acc/currencies'), api('/api/acc/fxrates')]);
  const srcLabel = (s) => (s === 'cbe' ? 'البنك المركزي (تغذية)' : s === 'cbe_page' ? 'البنك المركزي (الصفحة)' : '⚠ إدخال يدوي');
  const bsLabel = (s) => (s === 'cbe_page' ? 'صفحة البنك المركزي' : s === 'manual' ? 'إدخال يدوي' : '—');
  state.fxCurs = curs;
  // v600: آخر تاريخ نشر رسمي من البنك المركزي في جدوله (أحدث صف مصدره البنك) — عرض بس، بيتحدّث لوحده أول ما ينزل نشر جديد
  const lastPub = (fx.rates || []).filter((r) => r.source === 'cbe').reduce((m, r) => (String(r.start_date) > m ? String(r.start_date) : m), '');
  render('acc_currencies', `
    <div class="card">
      <h2>العملات <button class="sm" style="float:left" onclick="curAdd()">+ عملة</button></h2>
      <div class="table-wrap"><table class="grid"><thead><tr><th>الكود</th><th>الاسم</th><th>الرمز</th><th>أساسية</th><th>أحدث سعر مقابل الجنيه</th><th>سعر الشراء</th><th>سعر البيع</th></tr></thead><tbody>
        ${curs.map((c) => `<tr><td>${esc(c.code)}</td><td>${esc(c.name)}</td><td>${esc(c.symbol || '')}</td><td>${c.is_base ? 'أيوه' : ''}</td>
          <td class="num">${c.is_base ? '1' : (fx.latest[c.code] ? Number(fx.latest[c.code].rate).toLocaleString('en-EG', { maximumFractionDigits: 4 }) + ' · ' + srcLabel(fx.latest[c.code].source) + ' · من ' + esc(fx.latest[c.code].start_date) : 'لا يوجد سعر مسجل')}</td>
          <td class="num">${c.is_base ? '' : (fx.latest[c.code] && fx.latest[c.code].buy_rate ? Number(fx.latest[c.code].buy_rate).toLocaleString('en-EG', { maximumFractionDigits: 4 }) : '<span class="muted">—</span>')}</td>
          <td class="num">${c.is_base ? '' : (fx.latest[c.code] && fx.latest[c.code].sell_rate ? Number(fx.latest[c.code].sell_rate).toLocaleString('en-EG', { maximumFractionDigits: 4 }) : '<span class="muted">—</span>')}</td></tr>`).join('')}
      </tbody></table></div>
      <p class="muted" style="font-size:13px;margin:8px 0 0">سعر الشراء وسعر البيع هما الرقمين اللي البنك المركزي بينشرهم لكل عملة. المصدر اللي بنقراه بيدي رقم واحد بس، فالاتنين بيتكتبوا بإيدك من صفحة البنك المركزي، والسعر المفرد بيفضل هوا اللي بيستخدمه النظام لما محدش يختار.</p>
    </div>
    <div class="card">
      <h2>أسعار الصرف مقابل الجنيه المصري <button class="sm ghost" style="float:left" onclick="fxFetchCbe()">تحديث من البنك المركزي</button></h2>
      <p class="muted" style="font-size:13px;margin:4px 0 8px">الأسعار بتتسحب تلقائي من البنك المركزي. أيام الإجازة آخر سعر منشور هو الساري. أي سعر تكتبه بإيدك بيمشي محل سعر البنك.</p>
      <form id="fxForm" class="grid">
        <label class="f">العملة<select name="from_cur">${curs.filter((c) => !c.is_base).map((c) => `<option value="${esc(c.code)}">${esc(c.code)} — ${esc(c.name)}</option>`).join('')}</select></label>
        <label class="f">السعر (جنيه لكل وحدة)<input name="rate" type="number" step="any" min="0" required></label>
        <label class="f">سعر الشراء (اختياري)<input name="buy_rate" type="number" step="any" min="0"></label>
        <label class="f">سعر البيع (اختياري)<input name="sell_rate" type="number" step="any" min="0"></label>
        <label class="f">تاريخ السريان<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(fuToday())}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="start_date" value="${fuToday()}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
        <label class="f">ملاحظة<input name="note" maxlength="200"></label>
        <div class="actions"><button type="submit">حفظ السعر</button></div>
      </form>
      <div class="table-wrap" style="margin-top:12px"><table class="grid"><thead><tr><th>العملة</th><th>السعر</th><th>سعر الشراء</th><th>سعر البيع</th><th>مصدر الشراء/البيع</th><th>تاريخ السريان</th><th>المصدر</th><th>ملاحظة</th><th></th></tr></thead><tbody>
        ${fx.rates.map((r) => `<tr><td>${esc(r.from_cur)}</td><td class="num">${Number(r.rate).toLocaleString('en-EG', { maximumFractionDigits: 6 })}</td><td class="num">${r.buy_rate ? Number(r.buy_rate).toLocaleString('en-EG', { maximumFractionDigits: 6 }) : '<span class="muted">—</span>'}</td><td class="num">${r.sell_rate ? Number(r.sell_rate).toLocaleString('en-EG', { maximumFractionDigits: 6 }) : '<span class="muted">—</span>'}</td><td>${esc(bsLabel(r.buy_sell_source))}</td><td class="num">${esc(r.start_date)}</td><td>${srcLabel(r.source)}</td><td>${esc(r.note || '')}</td>
          <td><button class="sm ghost" onclick="fxDel(${r.id})">حذف</button></td></tr>`).join('') || '<tr><td colspan="9" class="muted">لا توجد أسعار مسجلة.</td></tr>'}
      </tbody></table></div>
      <p class="muted" style="font-size:13px;margin:8px 0 0">آخر نشر من البنك المركزي: <b dir="ltr">${esc(lastPub || '—')}</b></p>
    </div>`);
  document.getElementById('fxForm').onsubmit = async (e) => {
    e.preventDefault();
    try { await api('/api/acc/fxrates', 'POST', Object.fromEntries(new FormData(e.target))); toast('اتحفظ السعر'); VIEWS.acc_currencies(); } catch (err) { toast(err.message, true); }
  };
};

// ---- تسوية فاتورة بعملة أجنبية: تحصيل من عميل / سداد لمورد ----
const fxN = (v, d = 2) => Number(v || 0).toLocaleString('en-EG', { minimumFractionDigits: d, maximumFractionDigits: d });
VIEWS.acc_fxsettle = async () => {
  const [d, fx] = await Promise.all([api('/api/acc/fx/open'), api('/api/acc/fxrates')]);
  state.fxs = { d, fx };
  const rows = d.rows.map((r) => `<tr><td>${r.kind === 'sale' ? 'مبيعات' : 'مشتريات'}</td><td>${esc(r.number)}</td><td>${esc(r.party_name)}</td><td class="num">${esc(r.date)}</td><td>${esc(r.currency)}</td><td class="num">${fxN(r.fx_rate, 4)}${r.fx_manual ? ' ⚠' : ''}</td><td class="num">${fxN(r.fx_total)}</td><td class="num">${fxN(r.fx_paid)}</td><td class="num"><b>${fxN(r.fx_open)}</b></td><td class="num">${fxN(r.egp_open)}</td><td class="num">${r.realised_diff ? fxN(r.realised_diff) : ''}</td>
    <td>${r.fx_open > 0.004 ? `<button class="sm" onclick="fxSettleModal(${r.id})">${r.kind === 'sale' ? 'تحصيل' : 'سداد'}</button>` : '<span class="muted">مسدّدة</span>'}</td></tr>`).join('');
  render('acc_fxsettle', `<div class="card"><h2>تسوية بعملة أجنبية</h2>
    <div class="table-wrap"><table class="grid"><thead><tr><th>النوع</th><th>الفاتورة</th><th>الطرف</th><th>التاريخ</th><th>العملة</th><th>سعر الفاتورة</th><th>الإجمالي</th><th>المسدد</th><th>المتبقي</th><th>المتبقي بالجنيه</th><th>فرق عملة محقق</th><th></th></tr></thead><tbody>${rows || '<tr><td colspan="12" class="muted">لا توجد فواتير بعملة أجنبية.</td></tr>'}</tbody></table></div></div>`);
};
window.fxRateFor = (cur, date) => { const rs = (state.fxs.fx.rates || []).filter((r) => r.from_cur === cur && r.start_date <= date).sort((a, b) => (a.start_date < b.start_date ? 1 : -1)); return rs[0] || null; };
window.fxSettleModal = (id) => {
  const r = state.fxs.d.rows.find((x) => x.id === id); if (!r) return;
  const boxes = state.fxs.d.boxes.filter((b) => b.currency === r.currency);
  const sale = r.kind === 'sale', td = state.fxs.d.today;
  const bg = modal((sale ? 'تحصيل من ' : 'سداد لـ ') + r.party_name + ' — ' + r.number, `<form id="fxsForm">
    <label class="f">${sale ? 'الخزنة/البنك المستلم' : 'الخزنة/البنك الدافع'} (${esc(r.currency)})<select name="box_id" required>${boxes.length ? boxes.map((b) => `<option value="${b.id}">${esc(b.name)}</option>`).join('') : '<option value="">لا توجد خزنة بعملة ' + esc(r.currency) + '</option>'}</select></label>
    <label class="f">المبلغ بـ ${esc(r.currency)} (المتبقي ${fxN(r.fx_open)})<input name="amount" type="number" step="0.01" min="0.01" value="${r.fx_open}" required></label>
    <label class="f">التاريخ<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(td)}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="date" value="${td}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
    <label class="f">سعر الصرف يوم التسوية<input name="rate" type="number" step="any" min="0" required readonly style="background:#eef2f5"><div class="muted" id="fxsRateSrc" style="font-size:12px;margin-top:2px"></div><label style="display:inline-flex;gap:6px;align-items:center;font-size:12px;margin-top:4px"><input type="checkbox" id="fxsRateManual"> تعديل يدوي للسعر</label></label>
    <div id="fxsPrev" class="muted" style="margin:6px 0"></div>
    <div class="actions"><button type="submit">${sale ? 'تحصيل' : 'سداد'}</button><button type="button" class="ghost" onclick="this.closest('.modal-bg').remove()">إلغاء</button></div></form>`);
  const f = bg.querySelector('#fxsForm'); let auto = null;
  const prev = () => { const F = Number(f.amount.value) || 0, r2 = Number(f.rate.value) || 0; if (!F || !r2) { bg.querySelector('#fxsPrev').textContent = ''; return; }
    const doc = F >= r.fx_open - 0.005 ? r.egp_open : F * r.fx_rate, cash = F * r2, diff = cash - doc; const gain = sale ? diff > 0 : diff < 0;
    bg.querySelector('#fxsPrev').innerHTML = `قيمة الفاتورة بالجنيه: <b>${fxN(doc)}</b> (سعر ${fxN(r.fx_rate, 4)}) · ${sale ? 'المستلم' : 'المدفوع'} بالجنيه: <b>${fxN(cash)}</b> · فرق عملة ${Math.abs(diff) < 0.005 ? 'صفر' : (gain ? 'ربح' : 'خسارة') + ' <b>' + fxN(Math.abs(diff)) + '</b>'}`; };
  // v703: السعر بيتقرا من جدول الأسعار المؤرخ لتاريخ السند، وممنوع يتكتب بإيد إلا بعد ما يفتح «تعديل يدوي»
  const rateSrc = () => {
    const x = fxRateFor(r.currency, f.date.value);
    const el = bg.querySelector('#fxsRateSrc');
    if (!el) return;
    if (!x) { el.innerHTML = '<span style="color:#b3261e">لا يوجد سعر مسجّل للعملة دي في هذا التاريخ — حدّث جدول الأسعار أو افتح «تعديل يدوي».</span>'; return; }
    const src = x.source === 'cbe' ? 'من البنك المركزي' : 'سعر يدوي مسجّل';
    el.textContent = fxN(x.rate, 5) + ' · سعر ' + dmyD(x.start_date) + ' ' + src;
  };
  const setRate = () => { const x = fxRateFor(r.currency, f.date.value); auto = x ? String(Number(x.rate)) : null; f.rate.value = auto || ''; rateSrc(); prev(); };
  { const chk = bg.querySelector('#fxsRateManual');
    if (chk) chk.onchange = () => { f.rate.readOnly = !chk.checked; f.rate.style.background = chk.checked ? '' : '#eef2f5'; if (!chk.checked) { setRate(); } else { f.rate.focus(); } }; }
  f.date.onchange = setRate; f.amount.oninput = prev; f.rate.oninput = prev; setRate();
  f.onsubmit = async (e) => { e.preventDefault();
    try { const body = { invoice_id: id, box_id: Number(f.box_id.value), amount: Number(f.amount.value), date: f.date.value }; if (String(f.rate.value) !== String(auto)) body.rate = Number(f.rate.value);
      const o = await api('/api/acc/fx/settle', 'POST', body); bg.remove(); toast((sale ? 'اتحصّل ' : 'اتسدد ') + fxN(o.fx_amount) + ' ' + o.currency + ' — فرق العملة ' + fxN(o.realised_diff) + ' ج.م'); VIEWS.acc_fxsettle(); } catch (err) { toast(err.message, true); } };
};
window.curAdd = async () => {
  const code = await appPrompt('كود العملة (3 حروف إنجليزي، مثال: SAR)');
  if (!code) return;
  const name = await appPrompt('اسم العملة');
  if (!name) return;
  try { await api('/api/acc/currencies', 'POST', { code, name }); toast('اتضافت'); VIEWS.acc_currencies(); } catch (e) { toast(e.message, true); }
};
window.fxDel = async (id) => {
  if (!await appConfirm('حذف السعر ده؟')) return;
  try { await api('/api/acc/fxrates/' + id, 'DELETE'); VIEWS.acc_currencies(); } catch (e) { toast(e.message, true); }
};
window.fxFetchCbe = async () => {
  try {
    const r = await api('/api/acc/fxrates/sync', 'POST', {});
    const pg = r.page || {};
    const parts = (r.results || []).map((x) => x.cur + (x.ok ? ': +' + x.added : ': تعذر')).join(' · ');
    const bs = pg.filled && pg.filled.length ? 'شراء/بيع اتقرأ لـ ' + pg.filled.join('، ') : '';
    const miss = pg.missing && pg.missing.length ? 'لا توجد عمليات شراء/بيع لـ ' + pg.missing.join('، ') + ' — اكتبه بإيدك' : '';
    const err = pg.error ? pg.error : '';
    if (!r.ok && !(pg.filled && pg.filled.length)) { toast([r.message, err, miss].filter(Boolean).join(' — ') || 'لا يوجد سعر متاح من البنك المركزي — اكتبه بإيدك', true); VIEWS.acc_currencies(); return; }
    toast(['اتحدّثت الأسعار', parts, bs, miss, err].filter(Boolean).join(' · '));
    VIEWS.acc_currencies();
  } catch (e) { toast(e.message, true); }
};
