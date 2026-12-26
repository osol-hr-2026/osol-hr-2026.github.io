// acct2.js - المرحلة 2: طلبيات العملاء، أذونات المخزن (صرف/إضافة)، فواتير الشراء، المردودات، تقييم المخزون
'use strict';

const ORDER_STATE = { new: 'جديدة', partial: 'مسلَّمة جزئيًا', delivered: 'مسلَّمة', invoiced: 'مفوترة', cancelled: 'ملغاة' };
const NOTE_KIND = { issue_customer: 'إذن صرف لعميل', issue_supplier: 'إذن صرف لمورد (مردودات المشتريات)', issue_internal: 'إذن صرف داخلي (مصروف)', receipt_supplier: 'إذن إضافة من مورد', receipt_customer: 'إذن إضافة (مرتجعات المبيعات)', receipt_other: 'إذن إضافة' };
const docNo = (n) => (n && String(n).trim()) ? String(n) : 'مسودة';
// v746: الملغي مالوش رقم — بيتعرض «ملغاة» بدل الرقم
const docNoOf = (o) => { if (!o) return 'مسودة'; const st = String(o.status || ''); if (!String(o.number || '').trim() && (st === 'cancelled' || st === 'void')) return 'ملغاة'; return docNo(o.number); };
const whOptions = (whs, prefer) => { const act = whs.filter((w) => w.active); const sel = Number(prefer) || (act.length === 1 ? Number(act[0].id) : 0); return act.map((w) => `<option value="${w.id}"${Number(w.id) === sel ? ' selected' : ''}>${esc(w.name)}</option>`).join(''); };
// مخزن الأصول الثابتة: اختيار في مستندات المشتريات بس، مش مخزن بضاعة (مش بيدخل تقييم مخزون ولا جرد)
const whOptionsPA = (whs) => '<option value="asset">مخزن أصول ثابتة</option>' + whOptions(whs);
// «مخزن أصول ثابتة» يظهر ويتفعّل بس لما المستند كله بنود أصول؛ أول ما يبقى فيه صنف بيتقفل
function syncAssetStoreOption() {
  const sel = document.querySelector('#invForm [name=warehouse_id]');
  if (!sel) return;
  const opt = [...sel.options].find((o) => o.value === 'asset');
  if (!opt) return;
  const kinds = [...document.querySelectorAll('#invLines tbody tr.docline')].map((tr) => (tr.querySelector('.li-kind') ? tr.querySelector('.li-kind').value : 'item'));
  const anyItem = kinds.some((k) => k !== 'asset');
  const anyAsset = kinds.some((k) => k === 'asset');
  opt.hidden = !(anyAsset && !anyItem);   // يظهر بس لما المستند كله بنود أصول
  opt.disabled = anyItem;
  if (anyItem && sel.value === 'asset') { sel.value = ''; toast('«مخزن أصول ثابتة» لبنود الأصول بس — هذا المستند يحتوي أصنافًا، فاختر مخزن البضاعة', true); }
}

// ---------- طلبيات العملاء ----------
VIEWS.acc_orders = async () => {
  const list = await api('/api/acc/orders');
  const rows = list.map((o) => `<tr class="${o.status === 'cancelled' ? 'muted' : ''}"><td>${esc(docNoOf(o))}</td><td class="num">${o.date}</td><td>${esc(o.party_name)}</td><td class="num">${n2(o.total)}</td><td>${ORDER_STATE[o.state] || o.state}<br><span class="muted">${ordProg(o)}</span></td>
    <td class="num"><button class="sm ghost" onclick="location.hash='#/acc_order?id=${o.id}'">عرض</button></td></tr>`).join('');
  render('acc_orders', `<div class="card"><h2>طلبيات العملاء <span style="float:left"><button class="sm" onclick="location.hash='#/acc_neworder'">+ طلبية جديدة</button></span></h2>
    <p class="muted">الطلبية ← إذن صرف (بيخصم المخزون) ← فاتورة من اللي اتسلّم بس.</p>
    <div class="table-wrap"><table class="grid"><thead><tr><th>الرقم</th><th>التاريخ</th><th>العميل</th><th>الإجمالي</th><th>الحالة</th><th></th></tr></thead><tbody>${rows || '<tr><td colspan="6" class="muted">لا توجد طلبيات.</td></tr>'}</tbody></table></div></div>`);
};

// وصل من إذن إضافة: نوع المورد والمخزن بيتحددوا من الإذن نفسه وبيبقوا مقروءين (مش إجباريين) — الحفظ بيمشي عادي
function lockReceiptFields(ty, whVal, whLabel) {
  state.inv.supLocked = ty === 'asset' ? 'asset' : 'trade';
  if (typeof setSupType === 'function') setSupType(state.inv.supLocked);
  const wh = document.getElementById('whSel');
  if (wh && !wh.disabled) {
    // لو الخانة مش فيها الاختيار ده (نسخة قديمة في المتصفح مثلًا) بنضيفه بنفسنا عشان يظهر مش فاضي
    if (whVal && ![...wh.options].some((o) => o.value === String(whVal))) {
      wh.insertAdjacentHTML('afterbegin', `<option value="${esc(String(whVal))}">${esc(whLabel || 'مخزن أصول ثابتة')}</option>`);
    }
    wh.value = whVal;
    let hid = document.getElementById('whHidden');
    if (!hid) { hid = document.createElement('input'); hid.type = 'hidden'; hid.name = 'warehouse_id'; hid.id = 'whHidden'; wh.parentNode.appendChild(hid); }
    hid.value = whVal;
    wh.disabled = true; wh.title = 'اتحدد من إذن الإضافة';
    const h = document.getElementById('whHint'); if (h) h.textContent = 'من الإذن';
  }
}
function unlockReceiptFields() {
  state.inv.supLocked = null;
  const hid = document.getElementById('whHidden');
  if (hid) hid.remove();
  const wh = document.getElementById('whSel');
  if (wh) { wh.disabled = false; wh.title = ''; }
  const h = document.getElementById('whHint'); if (h) h.textContent = '';
}
// تعبئة نسبة/مبلغ الخصم والإضافة على سطر عند تعديل مستند محفوظ (بيفضل محسوب زي ما اتسجل)
function fillLineWht(tr, l) {
  const wr = tr.querySelector('.li-wr'), wa = tr.querySelector('.li-wa');
  if (wr && l.wht_rate != null && Number(l.wht_rate) > 0) { wr.value = Number(l.wht_rate); wr.dataset.manual = '1'; }
  if (wa && l.wht_amount != null && Number(l.wht_amount) > 0) { wa.value = Number(l.wht_amount).toFixed(2); wa.dataset.manual = '1'; }
}
async function docForm({ page, title, partyKind, partyLabel, endpoint, back, purchase, assetLines, assetOnly, order, extra, after, costPrice, hint, editOrder, editQuote, pullQuote, recur }) {
  // v973: فاتورة مشتريات مدفوعة من عهدة موقع (نقدي من العهدة — مش آجل)
  const custId = Number(new URLSearchParams(location.hash.split('?')[1] || '').get('custody')) || 0;
  const custInfo = custId ? await api('/api/acc/site-custodies/' + custId).catch(() => null) : null;
  const withAssets = !!(purchase || assetLines || assetOnly);
  const fxCurs = ((purchase && endpoint === '/api/acc/purchases') || partyKind === 'customer') ? await api('/api/acc/currencies').catch(() => []) : null;
  const fxr = fxCurs ? await api('/api/acc/fxrates').catch(() => ({ rates: [] })) : { rates: [] };
  const ccs = await api('/api/acc/cost-centers').catch(() => []);
  // v733: الموردين بيتجابوا من السيرفر مفلترين بنوع المستند — مورد البضاعة مش بيظهر في مستند الأصول والعكس
  const supTy0 = partyKind === 'supplier' ? (assetOnly ? 'asset' : 'trade') : '';
  const [items, whs, parties, partiesAlt, st, invAccs, invAssets, invGroups, invNames, reps, brs] = await Promise.all([api('/api/acc/items'), api('/api/acc/warehouses'), api('/api/acc/parties?kind=' + partyKind + (supTy0 ? '&supplier_type=' + supTy0 : '')), supTy0 && !assetOnly ? api('/api/acc/parties?kind=supplier&supplier_type=asset').catch(() => []) : null, api('/api/acc/settings'),
    withAssets ? api('/api/acc/accounts') : null, withAssets ? api('/api/acc/assets') : null, withAssets ? api('/api/acc/asset-groups') : null, withAssets ? api('/api/acc/asset-names') : null, api('/api/acc/salesreps'), api('/api/acc/branches').catch(() => [])]);
  state.inv = { items: items.filter((i) => i.active).map((i) => ((purchase || costPrice) ? { ...i, price: i.cost || i.price } : i)), st, lines: [], stockWarn: !order && !purchase && !costPrice && !recur, purchase: !!purchase, assetLines: !!assetLines, assetOnly: !!assetOnly, supType: assetOnly ? 'asset' : 'trade',
    partiesAll: partyKind === 'supplier' ? { trade: assetOnly ? [] : (parties || []), asset: assetOnly ? (parties || []) : (partiesAlt || []) } : null,
    accs: invAccs || [], agroups: invGroups || [], parties: parties || [], anames: (invNames || []).filter((n) => Number(n.active)),
    assets: (invAssets || []).filter((a) => a.status === 'active' && !a.acquire_journal_id && !a.invoice_id && a.origin !== 'opening'), reps: reps || [], fxrates: (fxr && fxr.rates) || [], projects: [], contracting: false }; // فحص المخزون للمبيعات بس
  // v915: فاتورة مقاول الباطن — المشروع وبند جدول الكميات من سطر الفاتورة نفسه
  if (purchase && String(st.acc_contracting_mode || '0') === '1') {
    try { state.inv.projects = (await api('/api/acc/projects')).filter((p2) => String(p2.status) !== 'closed'); } catch (e) { state.inv.projects = []; }
    state.inv.contracting = state.inv.projects.length > 0;
  }
  render(page, `<div class="card inv-form"><h2>${title}</h2>
    ${custId ? `<div class="card" style="background:#f2faf9;border:1px solid #bfe0dd;margin-bottom:10px;padding:10px 12px">
      <b>مدفوعة من عهدة موقع</b> — ${esc((custInfo && custInfo.site_name) || '')}${custInfo ? ' · باقى العهدة ' + n2(custInfo.remaining) : ''}
      <div class="muted" style="font-size:12.5px;margin-top:4px">القيد: مدين المخزون/المصروف + الضريبة / دائن حساب عهدة الموظف — مفيش حساب مورد ومفيش سداد آجل.</div></div>` : ''}
    ${parties.length ? '' : `<p class="neg">أضف ${partyLabel} من صفحته الأول.</p>`}
    <form id="invForm">
      ${pullQuote ? `<div class="no-print" id="pullBox" style="margin-bottom:10px"><label class="f" style="max-width:460px">سحب من عرض سعر معتمد<select id="pullQuote"><option value="">— بدون —</option></select></label><div id="pullInfo" class="muted"></div></div>` : ''}
      <div class="inv-block"><div class="inv-block-h">بيانات الفاتورة</div>
      <div class="row inv-grid">
        <label class="f"><span>${partyLabel} <span class="req">*</span><small class="hint">من قائمة الاختيار</small></span><select name="party_id" required onchange="invPartyType()"><option value="">اختر</option>${parties.filter((p) => p.active).map((p) => `<option value="${p.id}" data-stype="${p.supplier_type || 'trade'}">${esc(p.name)}</option>`).join('')}</select><small class="muted" id="partyTypeHint"></small></label>
        <label class="f">الفرع<select name="branch_id">${(brs || []).filter((b) => Number(b.active)).map((b) => `<option value="${b.id}"${Number(b.main) ? ' selected' : ''}>${esc(b.code)} - ${esc(b.name)}</option>`).join('')}</select></label>
        <label class="f">مركز التكلفة<select name="cost_center"><option value="">— بدون —</option>${(ccs || []).filter((c) => Number(c.active)).map((c) => `<option value="${esc(c.name)}">${esc(c.name)}</option>`).join('')}</select></label>
        ${partyKind === 'customer' ? `<label class="f">مندوب المبيعات<select name="rep_id"><option value="">— بدون —</option>${(reps || []).filter((r) => Number(r.active)).map((r) => `<option value="${r.id}">${esc(r.code)} - ${esc(r.name)}</option>`).join('')}</select></label>
        <label class="f">مصاريف نقل (اختياري)<input id="transportInp" name="transport" type="number" step="0.01" min="0" placeholder="0" oninput="calcInv()"></label>` : ''}
        <label class="f"><span>التاريخ <span class="req">*</span><small class="hint">من التقويم</small></span><span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(todayStr())}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="date" value="${todayStr()}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
        ${custId
          ? `<label class="f"><span>نوع السداد</span><input value="عهدة موقع" readonly disabled><small class="muted">ثابت — الشراء نقدى من العهدة</small></label>`
          : `<label class="f"><span>نوع السداد<small class="hint">من قائمة الاختيار</small></span><select name="payment_term">${[['cash', 'نقدي'], ['credit', 'آجل'], ['accrual', 'استحقاق']].map(([k, v]) => `<option value="${k}"${k === (partyKind === 'customer' ? 'accrual' : 'credit') ? ' selected' : ''}>${v}</option>`).join('')}</select><small class="muted">بينتقل من الطلبية للفاتورة تلقائيًا</small></label>`}
        ${order ? '<label class="f">الاستحقاق<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="due_date" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>' : ''}
        ${purchase ? '<label class="f">رقم فاتورة المورد<input name="supplier_ref"></label>' : ''}
        <label class="f"><span>المخزن <span class="req">*</span><small class="hint">${custId ? 'مخزن الموقع بيتعمل تلقائيًا باسم الموقع أول شراء' : 'من قائمة الاختيار'}</small></span><select name="warehouse_id" id="whSel"><option value="">—</option>${withAssets ? whOptionsPA(whs) : whOptions(whs)}</select><small class="muted" id="whHint"></small></label>
      </div></div>
      ${purchase ? '<div id="recBox" class="no-print"></div>' : ''}
      ${recur ? `<div class="row" style="display:flex;gap:10px;flex-wrap:wrap;border:1px solid #e3e8ef;border-radius:8px;padding:8px;margin:6px 0">
        <label class="f" style="min-width:240px">اسم الفاتورة المتكررة<input name="recur_name" required placeholder="مثال: اشتراك صيانة شهري"></label>
        <label class="f">تتكرر كل<input name="freq_n" type="number" min="1" max="120" value="1" style="width:70px"></label>
        <label class="f">المدة<select name="freq_unit"><option value="day">يوم</option><option value="week">أسبوع</option><option value="month" selected>شهر</option><option value="year">سنة</option></select></label>
        <label class="f">تاريخ أول فاتورة<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(todayStr())}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="start_date" value="${todayStr()}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
        <label class="f">تنتهي<select name="end_kind" onchange="var r=this.closest('.row');r.querySelector('.endc').style.display=this.value==='count'?'':'none';r.querySelector('.endd').style.display=this.value==='date'?'':'none'"><option value="count">بعد عدد مرات</option><option value="date">في تاريخ</option></select></label>
        <label class="f endc">عدد المرات<input name="occurrences" type="number" min="1" max="600" value="12" style="width:80px"></label>
        <label class="f endd" style="display:none">تاريخ النهاية<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="end_date" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
      </div>` : ''}
      <div class="inv-block"><div class="inv-block-h">بنود الفاتورة</div><div id="manual">${taxOptsHtml(true)}<div class="table-wrap"><table class="grid doc-lines fixed" id="invLines"><colgroup>${((purchase || assetLines) && !assetOnly ? ['7%', '19%', '12%', '7%', '9%', '7%', '14%', '11%', '9%', '5%'] : ['19%', '15%', '7%', '10%', '7%', '14%', '12%', '8%', '8%']).map((w) => `<col style="width:${w}">`).join('')}</colgroup><thead><tr>${(purchase || assetLines) && !assetOnly ? '<th>النوع</th>' : ''}<th>الصنف</th><th>الوصف</th><th>الكمية</th><th>${(purchase || costPrice) ? 'سعر الشراء' : 'السعر'}</th><th>خصم %</th><th>الضريبة</th><th>خصم وإضافة</th><th>الإجمالي</th><th></th></tr></thead><tbody></tbody></table></div>
      <p class="inv-addline"><button type="button" class="sm ghost" onclick="addInvLine()">+ بند</button></p></div></div>
      <div class="row inv-grid">
        ${fxCurs ? fxFieldsHtml(fxCurs) : ''}
        ${purchase && !custId ? `<label class="f">المدفوع الآن<input name="paid_now" type="number" step="0.01" min="0" value="0"></label>
        <label class="f">طريقة الدفع<select name="method">${Object.entries(PAY_METHODS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>` : ''}
        <label class="f" style="flex:1">ملاحظة<input name="note"></label>
      </div>
      <p class="muted">${editOrder ? 'تعديل الطلبية متاح قبل أي إذن صرف أو فاتورة بس. أول ما يتصرف منها أي حاجة بتتقفل. ' : ''}${hint ? hint + ' ' : ''}${hint ? '' : purchase ? 'فاتورة الشراء بتزوّد المخزون وبتحدّث متوسط التكلفة. لو البند أصل ثابت: الصافي على حساب الأصل والضريبة على ضريبة المدخلات، والأصل بيتعمل أوتوماتيك على بطاقة أصل وبيبدأ إهلاكه من تاريخ بداية الخدمة. ' : 'الطلبية مش بتخصم مخزون؛ الخصم بيحصل عند إذن الصرف. '}${editOrder || editQuote || (endpoint || '').includes('cquotes') ? '' : 'بعد الحفظ لا تُعدَّل.'}</p>
      <div class="inv-actions"><div class="inv-act-btns"><button type="submit" class="btn-save">${purchase ? 'حفظ واعتماد' : 'حفظ'}</button><button type="button" class="btn-back ghost" onclick="location.hash='${back}'">رجوع</button></div><div id="invTotals" class="kpis small"></div></div>
    </form></div>`);
  addInvLine();
  wireTaxOpts();
  invSupKind();
  { const dEl = document.querySelector('#invForm [name=date]');
    if (dEl) dEl.addEventListener('change', () => { if (typeof invRepriceLines === 'function') invRepriceLines(); }); }
  // العميل الخارجي: العملة بتتحول للدولار أوتوماتيك في عرض السعر والطلبية، وتقدر تغيّرها
  if (fxCurs) { const ps = document.querySelector('#invForm [name=party_id]');
    if (ps) ps.addEventListener('change', () => {
      const p = (state.inv.parties || []).find((x) => Number(x.id) === Number(ps.value));
      const f = document.getElementById('invForm');
      const cur = p && p.cust_type === 'export' ? String(p.currency || 'USD').toUpperCase() : 'EGP';
      if (f && f.currency && f.currency.value !== cur) { f.currency.value = cur; f.currency.dispatchEvent(new Event('change', { bubbles: true })); }
    }); }
  // v981: فاتورة من عهدة موقع — مخزن الموقع ومركز التكلفة (المشروع) متعبّيين تلقائيًا (المستخدم يقدر يغيّرهم)
  if (custId) {
    try {
      const sw = await api('/api/acc/site-warehouse?custody=' + custId);
      const sel = document.querySelector('#invForm [name=warehouse_id]');
      if (sel && sw && sw.id) {
        if (![...sel.options].some((o) => String(o.value) === String(sw.id))) sel.insertAdjacentHTML('afterbegin', `<option value="${sw.id}">${esc(sw.name)}</option>`);
        sel.value = String(sw.id);
      }
      if (sw && sw.cost_center) {
        const cc = document.querySelector('#invForm [name=cost_center]');
        if (cc && !cc.value && [...cc.options].some((o) => o.value === sw.cost_center)) cc.value = sw.cost_center;
      }
    } catch (e) { /* اختياري */ }
  }
  state.recLines = null;
  if (editOrder) {
    const f = document.getElementById('invForm'), eo = editOrder;
    f.party_id.value = eo.party_id; f.date.value = eo.date; if (f.due_date) f.due_date.value = eo.due_date || ''; if (f.rep_id) f.rep_id.value = eo.rep_id || ''; if (f.transport) f.transport.value = Number(eo.transport) > 0 ? eo.transport : ''; if (f.branch_id && eo.branch_id) f.branch_id.value = eo.branch_id; f.note.value = eo.note || ''; if (f.payment_term && eo.payment_term) f.payment_term.value = eo.payment_term;
    if (eo.no_vat) document.getElementById('noVat').checked = true;
    if ((Number(eo.wht_rate) > 0 || Number(eo.wht_amount) > 0) && document.getElementById('whtOn')) { document.getElementById('whtOn').checked = true; const wb = document.getElementById('whtBox'); if (wb) wb.style.display = ''; }
    document.querySelector('#invLines tbody').innerHTML = '';
    for (const l of eo.lines) {
      addInvLine();
      const tr = document.querySelector('#invLines tbody tr:last-child');
      tr.dataset.lid = l.id;
      const sel = tr.querySelector('.li-item'), it = state.inv.items.find((x) => x.id === l.item_id);
      sel.value = l.item_id || ''; const ip = tr.querySelector('.ip-input'); if (ip) ip.value = it ? it.code + ' - ' + it.name : '';
      tr.querySelector('.li-desc').value = l.description; tr.querySelector('.li-qty').value = l.qty; tr.querySelector('.li-price').value = l.price;
      tr.querySelector('.li-disc').value = l.discount_pct || 0; tr.querySelector('.li-vat').value = l.vat_code; tr.dataset.vatManual = '1';
      fillLineWht(tr, l);
    }
    calcInv();
  }
  if (editQuote) {
    const f = document.getElementById('invForm'), eq = editQuote;
    f.party_id.value = eq.party_id; f.date.value = eq.date; if (f.due_date) f.due_date.value = eq.due_date || ''; if (f.rep_id) f.rep_id.value = eq.rep_id || ''; if (f.transport) f.transport.value = Number(eq.transport) > 0 ? eq.transport : ''; if (f.branch_id && eq.branch_id) f.branch_id.value = eq.branch_id; f.note.value = eq.note || ''; if (f.payment_term && eq.payment_term) f.payment_term.value = eq.payment_term;
    if (eq.no_vat) document.getElementById('noVat').checked = true;
    if ((Number(eq.wht_rate) > 0 || Number(eq.wht_amount) > 0) && document.getElementById('whtOn')) { document.getElementById('whtOn').checked = true; const wb = document.getElementById('whtBox'); if (wb) wb.style.display = ''; }
    document.querySelector('#invLines tbody').innerHTML = '';
    for (const l of eq.lines) {
      addInvLine();
      const tr = document.querySelector('#invLines tbody tr:last-child');
      const sel = tr.querySelector('.li-item'), it = state.inv.items.find((x) => x.id === l.item_id);
      sel.value = l.item_id || ''; const ip = tr.querySelector('.ip-input'); if (ip) ip.value = it ? it.code + ' - ' + it.name : '';
      tr.querySelector('.li-desc').value = l.description; tr.querySelector('.li-qty').value = l.qty; tr.querySelector('.li-price').value = l.price;
      tr.querySelector('.li-disc').value = l.discount_pct || 0; tr.querySelector('.li-vat').value = l.vat_code; tr.dataset.vatManual = '1';
      fillLineWht(tr, l);
    }
    calcInv();
  }
  if (purchase) {
    const box = document.getElementById('recBox');
    const form = document.getElementById('invForm');
    // بنود إذون الإضافة الجاهزة للفوترة: بتتسحب أوتوماتيك (بالكمية وسعر الشراء والضريبة) ومحتاجة مراجعة وحفظ بس
    const loadRec = async (partyId, deliveryId) => {
      state.recLines = null; document.getElementById('manual').style.display = ''; box.innerHTML = '';
      if (deliveryId) { /* القفل بيتحسب من جديد تحت */ } else { unlockReceiptFields(); }
      if (!partyId) return;
      const rec = await api('/api/acc/receipts/billable?party_id=' + partyId + (deliveryId ? '&delivery_id=' + deliveryId : ''));
      if (!rec.length) {
        if (deliveryId) box.innerHTML = '<p class="neg">لا توجد بنود متاحة للفوترة في هذا الإذن (مفوترة سابقًا أو ملغاة).</p>';
        return;
      }
      const show = () => {
        state.recLines = rec; document.getElementById('manual').style.display = 'none';
        if (deliveryId && rec[0].delivery_date) form.date.value = rec[0].delivery_date;
        // بند أصل ← موردين أصول ثابتة + مخزن أصول ثابتة، بند بضاعة ← موردين + مخزن الإذن (أو أول مخزن نشط لو الإذن قديم من غير مخزن)
        const allAsset = rec.every((r) => !r.item_id), allGoods = rec.every((r) => !!r.item_id);
        const recMixed = !allAsset && !allGoods;
        const firstWh = (whs.find((w) => w.active) || {}).id;
        const whVal = allAsset ? 'asset' : String(rec[0].warehouse_id || firstWh || 'asset');
        const whLabel = allAsset ? 'مخزن أصول ثابتة' : ((whs.find((w) => String(w.id) === String(whVal)) || {}).name || 'المخزن الرئيسي');
        const whEl = document.getElementById('whSel');
        if (deliveryId) {
          const ty = allGoods ? 'trade' : 'asset';
          lockReceiptFields(ty, whVal, whLabel);
        } else if (whEl && !whEl.value) {
          // الطريق التاني: «فوتِر من إذونات الإضافة» بعد اختيار المورد — المخزن كان بيفضل فاضي
          if (![...whEl.options].some((o) => o.value === String(whVal))) whEl.insertAdjacentHTML('afterbegin', `<option value="${esc(String(whVal))}">${esc(whLabel)}</option>`);
          whEl.value = whVal;
        }
        box.innerHTML = `<p class="muted">البنود دي مسحوبة من إذن الإضافة ${esc(rec.map((r) => r.delivery_number).filter((v, i, a) => a.indexOf(v) === i).join('، '))} — راجع الكميات والأسعار واحفظ.${deliveryId ? ' نوع المورد والمخزن اتحددوا من الإذن لوحدهم ولا يحتاج تختارهم.' : ''}${recMixed ? ' الإذن فيه بند أصل وبند بضاعة مع بعض: النوع اتحدد «موردين أصول ثابتة» والمخزن مخزن الإذن — الأفضل تفصلهم في مستندين.' : ''}</p>
          <div class="table-wrap"><table class="grid"><thead><tr><th>الإذن</th><th>الصنف</th><th>المتاح</th><th>كمية الفاتورة</th><th>سعر الشراء</th></tr></thead><tbody>${rec.map((r, i) => `<tr><td>${esc(r.delivery_number)}</td><td>${esc(r.description)}</td><td class="num">${r.available}</td>
          <td><input class="rq" data-i="${i}" type="number" step="0.001" min="0" max="${r.available}" value="${r.available}" style="width:80px"></td><td><input class="rp" data-i="${i}" type="number" step="0.01" min="0" value="${r.cost || 0}" style="width:90px"></td></tr>`).join('')}</tbody></table></div>
          <p><button type="button" class="sm ghost" onclick="state.recLines=null;document.getElementById('manual').style.display='';document.getElementById('recBox').innerHTML=''">بدّل للإدخال اليدوي</button></p>`;
        // إجمالي الفاتورة من بنود الإذون (قبل الضريبة/الضريبة/الإجمالي) بيتحدّث مع أي تعديل
        const recTotals = () => {
          const st = state.inv.st, rate = { std: Number(st.acc_vat_std) || 0, tbl: Number(st.acc_vat_table) || 0, zero: 0, exempt: 0 };
          let sub = 0, vat = 0;
          rec.forEach((r, i) => {
            const qEl = box.querySelector('.rq[data-i="' + i + '"]'), pEl = box.querySelector('.rp[data-i="' + i + '"]');
            const q = Number(qEl && qEl.value) || 0, pr = Number(pEl && pEl.value) || 0;
            const net = q * pr, v = net * (rate[r.vat_code] || 0) / 100;
            sub += Math.round(net * 100) / 100; vat += Math.round(v * 100) / 100;
          });
          const el = document.getElementById('invTotals');
          if (el) el.innerHTML = docTotalsHtml({ sub, vat, grand: sub + vat });
          if (el) setTafqitLive(el, sub + vat);
        };
        box.querySelectorAll('.rq,.rp').forEach((el) => { el.oninput = recTotals; });
        recTotals();
      };
      if (deliveryId) { show(); return; }
      box.innerHTML = `<p><button type="button" class="sm" id="useRec">فوتِر من إذونات الإضافة (${rec.length} بند)</button></p>`;
      document.getElementById('useRec').onclick = show;
    };
    form.party_id.onchange = (e) => { applyPartyWhtDefault(); loadRec(e.target.value, 0); };
    // وصل من شاشة إذن إضافة: المورد والمخزن والتاريخ والبنود كلهم متسحبين جاهزين
    const sp = new URLSearchParams(location.hash.split('?')[1] || '');
    const preParty = Number(sp.get('party_id')) || 0, preDl = Number(sp.get('delivery_id')) || 0, preWh = Number(sp.get('warehouse_id')) || 0;
    if (preParty) { form.party_id.value = preParty; if (preWh) form.warehouse_id.value = preWh; loadRec(preParty, preDl); }
  }
  if (pullQuote) {
    const sel = document.getElementById('pullQuote'), info = document.getElementById('pullInfo');
    const qs = (await api('/api/acc/pdocs?kind=quote')).filter((q) => q.status === 'approved');
    sel.innerHTML = qs.length
      ? '<option value="">— بدون —</option>' + qs.map((q) => `<option value="${q.id}">${esc(docNo(q.number))} · ${esc(q.party_name)} · ${n2(q.total)}</option>`).join('')
      : '<option value="">لا توجد عروض أسعار معتمدة لم تتحوّل بعد لطلبية</option>';
    sel.disabled = !qs.length;
    sel.onchange = async () => {
      state.pullQuoteId = null; info.textContent = '';
      const qid = Number(sel.value); if (!qid) return;
      const q = await api('/api/acc/pdocs/' + qid);
      const f = document.getElementById('invForm');
      f.party_id.value = q.party_id; if (q.date) f.date.value = q.date;
      if (f.note) f.note.value = 'عن عرض السعر ' + docNo(q.number);
      document.querySelector('#invLines tbody').innerHTML = '';
      for (const l of q.lines) {
        addInvLine();
        const tr = document.querySelector('#invLines tbody tr:last-child');
        const isA = String(l.kind || '') === 'asset';
        if (isA) {
          const k = tr.querySelector('.li-kind'); if (k) { k.value = 'asset'; k.dispatchEvent(new Event('change', { bubbles: true })); }
          const an = tr.querySelector('.li-aname');
          if (an) { if (![...an.options].some((o) => o.value === l.description)) an.insertAdjacentHTML('beforeend', `<option value="${esc(l.description)}">${esc(l.description)}</option>`); an.value = l.description; }
          const det = tr.querySelector('.li-detail'); if (det) det.value = l.detail || '';
          const ar = tr.nextElementSibling;
          if (ar && ar.classList.contains('li-assetrow')) {
            const set = (sel, v) => { const el = ar.querySelector(sel); if (el && v) el.value = String(v); };
            set('.la-life', l.life_months); set('.la-method', l.method); set('.la-acc', l.asset_acc); set('.la-dep', l.dep_acc); set('.la-accum', l.accum_acc); set('.la-cc', l.cost_center);
            if (l.in_service_date) set('.la-date', String(l.in_service_date).slice(0, 10));
          }
        } else {
          tr.querySelector('.li-item').value = l.item_id || '';
          const ip = tr.querySelector('.ip-input'); if (ip) ip.value = l.item_id ? ((state.inv.items.find((x) => x.id === l.item_id) || {}).code || '') + ' - ' + l.description : '';
          tr.querySelector('.li-desc').value = l.description;
        }
        tr.querySelector('.li-qty').value = l.qty; tr.querySelector('.li-price').value = l.price;
        tr.querySelector('.li-disc').value = l.discount_pct || 0; tr.querySelector('.li-vat').value = l.vat_code; tr.dataset.vatManual = '1';
      }
      calcInv(); state.pullQuoteId = qid;
      info.innerHTML = `اتسحب من <b>${esc(docNo(q.number))}</b> — ${esc(q.party_name)} — راجع البنود واحفظ.`;
    };
  }
  document.getElementById('invForm').onsubmit = async (ev) => {
    ev.preventDefault();
    const fd = new FormData(ev.target);
    let lines;
    if (!state.recLines) { const prep = docLinesPrep('#invLines'); if (!prep.ok) { unstickBtn(ev.target); return toast(prep.msg, true); } }
    { const wc = whBranchCheck(); if (!wc.ok) { unstickBtn(ev.target); return toast(wc.msg, true); } }
    if (state.recLines) lines = [...document.querySelectorAll('.rq')].map((el) => ({ delivery_line_id: state.recLines[el.dataset.i].delivery_line_id, qty: Number(el.value), price: Number(document.querySelector('.rp[data-i="' + el.dataset.i + '"]').value) })).filter((l) => l.qty > 0);
    else lines = readInvLines();
    if (!lines.length) return toast('أضف بندًا واحدًا على الأقل', true);
    if (lines.some((l) => l.kind === 'asset' && !l.asset_id && !String(l.description || '').trim())) return toast('بند أصل من غير اسم: اختار اسم الأصل من القائمة', true);
    if (!state.recLines && !stockShortBlock()) return;
    const vcodes = [...new Set(lines.map((l) => l.vat_code).filter(Boolean))];
    const VN = { std: 'ضريبة ' + (state.inv.st.acc_vat_std || 14) + '%', tbl: 'ضريبة جدول', zero: 'صفرية 0%', exempt: 'بدون ضريبة' };
    const mixed = !state.recLines && vcodes.length > 1 ? '\n\n⚠ البنود مختلفة في الضريبة (' + vcodes.map((c) => VN[c] || c).join(' / ') + '). راجع أن هذا هو المقصود.' : '';
    if (!await appConfirm((editOrder || editQuote ? 'تأكيد حفظ التعديل؟' : (endpoint || '').includes('cquotes') ? 'تأكيد حفظ عرض السعر؟' : 'تأكيد الحفظ؟ لا يُعدَّل بعد الحفظ.') + mixed)) return;
    const body = { ...(state.recLines ? {} : taxBody()), party_id: Number(fd.get('party_id')), date: fd.get('date'), payment_term: fd.get('payment_term') || null, due_date: fd.get('due_date') || null, rep_id: Number(fd.get('rep_id')) || null, transport: fd.get('transport') || 0, branch_id: Number(fd.get('branch_id')) || null, cost_center: String(fd.get('cost_center') || '').trim() || null, warehouse_id: fd.get('warehouse_id') && fd.get('warehouse_id') !== 'asset' ? Number(fd.get('warehouse_id')) : null, note: fd.get('note'), lines };
    if (extra) Object.assign(body, extra);
    if (recur) { body.name = String(fd.get('recur_name') || '').trim(); body.freq_n = Number(fd.get('freq_n')) || 1; body.freq_unit = fd.get('freq_unit') || 'month'; body.start_date = fd.get('start_date'); body.end_kind = fd.get('end_kind') === 'date' ? 'date' : 'count'; body.occurrences = Number(fd.get('occurrences')) || 0; body.end_date = fd.get('end_date') || null; }
    if (state.pullQuoteId) body.quote_id = state.pullQuoteId;
    if (purchase) { body.supplier_ref = fd.get('supplier_ref'); body.paid_now = custId ? 0 : fd.get('paid_now'); body.method = fd.get('method'); if (custId) { body.custody_id = custId; body.payment_term = 'cash'; } if (fxCurs) Object.assign(body, fxBody(fd)); }
    else if (fxCurs) Object.assign(body, fxBody(fd));
    try { const r = editOrder ? await apiAck('/api/acc/orders/' + editOrder.id, 'PUT', body) : editQuote ? await apiAck('/api/acc/cquotes/' + editQuote.id, 'PUT', body) : await apiAck(endpoint, 'POST', body); toast(r.number ? ('تم: ' + docNo(r.number)) : ((endpoint || '').includes('cquotes') ? 'اتحفظ عرض السعر كمسودة — الرقم بيتحدد وقت الإرسال أو التحويل لطلبية' : order ? 'اتحفظت الطلبية كمسودة — الرقم بيتحدد وقت الاعتماد' : 'اتحفظ')); location.hash = custId ? '#/acc_site_custody' : after ? after(r) : order ? '#/acc_order?id=' + r.id : '#/acc_invoice?id=' + r.id; } catch (e) { toast(e.message, true); }
  };
}
VIEWS.acc_neworder = () => docForm({ page: 'acc_orders', title: 'طلبية عميل جديدة', partyKind: 'customer', partyLabel: 'العميل', endpoint: '/api/acc/orders', back: '#/acc_orders', order: true });
VIEWS.acc_editorder = async () => {
  const id = new URLSearchParams(location.hash.split('?')[1] || '').get('id');
  if (!id) return needDoc('acc_editorder', 'تعديل طلبية', 'اختار الطلبية من قايمة طلبيات العملاء الأول.', '#/acc_orders', 'طلبيات العملاء');
  const o = await api('/api/acc/orders/' + id);
  if (o.status !== 'open' || o.deliveries.some((d) => d.status === 'posted')) { toast('الطلبية اتصرف منها أو ملغاة: مقفولة', true); location.hash = '#/acc_order?id=' + id; return; }
  return docForm({ page: 'acc_orders', title: 'تعديل طلبية ' + o.number, partyKind: 'customer', partyLabel: 'العميل', endpoint: '/api/acc/orders', back: '#/acc_order?id=' + id, order: true, editOrder: o });
};
VIEWS.acc_editcquote = async () => {
  const id = new URLSearchParams(location.hash.split('?')[1] || '').get('id');
  if (!id) return needDoc('acc_editcquote', 'تعديل عرض سعر', 'اختار عرض السعر من القايمة الأول.', '#/acc_cquotes', 'عروض أسعار العملاء');
  const q = await api('/api/acc/cquotes/' + id);
  if (q.status === 'converted' || q.order) { toast('عرض السعر اتحوّل لطلبية' + (q.order ? ' ' + docNo(q.order.number) : '') + ': مينفعش يتعدّل، التعديل يتم على الطلبية', true); location.hash = '#/acc_cquote?id=' + id; return; }
  if (q.status === 'cancelled') { toast('عرض السعر ملغي: مينفعش يتعدّل. اعمل عرض سعر جديد', true); location.hash = '#/acc_cquote?id=' + id; return; }
  return docForm({ page: 'acc_cquotes', title: 'تعديل عرض سعر ' + docNo(q.number), partyKind: 'customer', partyLabel: 'العميل', endpoint: '/api/acc/cquotes', back: '#/acc_cquote?id=' + q.id, editQuote: q, after: (r) => '#/acc_cquote?id=' + r.id, hint: 'تعديل عرض السعر متاح وهو مفتوح بس (قبل ما يتحوّل لطلبية). بعد الحفظ بيرجع لنفس الرقم.' });
};
VIEWS.acc_newpurchase = () => docForm({ page: 'acc_purchases', title: 'فاتورة شراء جديدة', partyKind: 'supplier', partyLabel: 'المورد', endpoint: '/api/acc/purchases', back: '#/acc_purchases', purchase: true });

// ---------- الفواتير المتكررة ----------
const RECUR_UNIT = { day: 'يوم', week: 'أسبوع', month: 'شهر', year: 'سنة' };
const RECUR_ST = { active: 'نشط', paused: 'موقوف', done: 'خلص تكراراته' };
VIEWS.acc_newrecur = () => docForm({ page: 'acc_recur', title: 'فاتورة متكررة جديدة', partyKind: 'customer', partyLabel: 'العميل', endpoint: '/api/acc/recur', back: '#/acc_recur', recur: true, after: () => '#/acc_recur', hint: 'القالب بيحفظ العميل والبنود والتكرار بس. الفواتير بتتولد في ميعادها وبتترحّل زي أي فاتورة مبيعات (إيراد وض.ق.م ومخزون).' });
VIEWS.acc_recur = async () => {
  const list = await api('/api/acc/recur');
  const rows = list.map((r) => {
    const tot = r.end_kind === 'count' ? (Number(r.occurrences) || 0) : '';
    const freq = (Number(r.freq_n) === 1 ? '' : r.freq_n + ' ') + (RECUR_UNIT[r.freq_unit] || '');
    return `<tr class="${r.status === 'done' ? 'muted' : ''}"><td>${esc(r.name)}</td><td>${esc(r.party_name || '—')}</td>
      <td>كل ${esc(freq)}</td><td class="num">${esc(r.next_date || '—')}</td>
      <td class="num">${r.issued_count}${tot ? ' / ' + tot : ''}</td>
      <td>${RECUR_ST[r.status] || esc(r.status)}${r.last_error ? '<br><span class="neg">' + esc(r.last_error) + '</span>' : ''}</td>
      <td class="num" style="white-space:nowrap">
        ${r.status === 'done' ? '' : `<button class="sm" onclick="recurRunNow(${r.id})">نفّذ الآن</button>`}
        ${r.status === 'active' ? `<button class="sm ghost" onclick="recurToggle(${r.id},'paused')">إيقاف</button>` : r.status === 'paused' ? `<button class="sm ghost" onclick="recurToggle(${r.id},'active')">تشغيل</button>` : ''}
        ${Number(r.issued_count) ? '' : `<button class="sm ghost" onclick="recurDel(${r.id})">حذف</button>`}
        ${r.last_invoice_id ? `<a class="sm ghost" href="#/acc_invoice?id=${r.last_invoice_id}">آخر فاتورة</a>` : ''}
      </td></tr>`;
  }).join('');
  render('acc_recur', `<div class="card"><h2>الفواتير المتكررة <span style="float:left"><button class="sm" onclick="location.hash='#/acc_newrecur'">+ فاتورة متكررة</button> <button class="sm ghost" onclick="recurRunDueNow()">توليد المستحق الآن</button></span></h2>
    <p class="muted">القالب بيتكرر لوحده كل مدة لحد تاريخ النهاية أو عدد المرات. الفاتورة بتتولد بنفس مسار الفاتورة اليدوية وبتترحّل زيها، وبتظهر في كشف العميل.</p>
    <div class="table-wrap"><table class="grid"><thead><tr><th>الاسم</th><th>العميل</th><th>التكرار</th><th>الفاتورة الجاية</th><th>اتصدر</th><th>الحالة</th><th></th></tr></thead><tbody>${rows || '<tr><td colspan="7" class="muted">لا توجد فواتير متكررة بعد.</td></tr>'}</tbody></table></div></div>`);
};
async function recurRunNow(id) { try { const r = await api('/api/acc/recur/' + id + '/run', 'POST', {}); toast('تم إصدار ' + r.number + ' — الجاية ' + r.next_date); VIEWS.acc_recur(); } catch (e) { toast(e.message, true); } }
async function recurToggle(id, st) { try { await api('/api/acc/recur/' + id, 'PUT', { status: st }); VIEWS.acc_recur(); } catch (e) { toast(e.message, true); } }
async function recurDel(id) { if (!await appConfirm('حذف القالب؟')) return; try { await api('/api/acc/recur/' + id, 'DELETE'); toast('اتحذف'); VIEWS.acc_recur(); } catch (e) { toast(e.message, true); } }
async function recurRunDueNow() { try { const r = await api('/api/acc/recur/run', 'POST', {}); toast(r.done.length ? 'اتصدرت ' + r.done.length + ' فاتورة' : (r.failed.length ? 'فشل: ' + r.failed[0].error : 'لا يوجد مستحق')); VIEWS.acc_recur(); } catch (e) { toast(e.message, true); } }


// ---------- دورة البيع: عرض سعر العميل ← طلبية ← إذن صرف ← فاتورة مبيعات ----------
const CQ_STATE = { draft: 'مسودة', sent: 'مرسل', accepted: 'مقبول', rejected: 'مرفوض', expired: 'منتهي', converted: 'محوّل لطلبية', cancelled: 'ملغي' };
const CQ_FLOW = '<p class="muted">عرض سعر العميل ← طلبية (من العرض) ← إذن صرف (بيحرّك المخزون) ← فاتورة مبيعات. العرض مش بيأثر على المخزون ولا الحسابات.</p>';
VIEWS.acc_cquotes = async () => {
  const showC = new URLSearchParams(location.hash.split('?')[1] || '').get('c') === '1';
  const all0 = await api('/api/acc/cquotes');
  const nC = all0.filter((o) => o.status === 'cancelled').length;
  const list = showC ? all0 : all0.filter((o) => o.status !== 'cancelled');
  const rows = list.map((o) => `<tr class="${o.status === 'cancelled' ? 'muted' : ''}"><td>${esc(docNoOf(o))}</td><td class="num">${o.date}</td><td>${esc(o.party_name)}</td><td class="num">${n2(o.total)}</td><td>${CQ_STATE[o.status] || o.status}${o.order ? (o.order.status === 'cancelled' ? ' → <span class="muted">طلبية ملغاة</span>' : ' → <a href="#/acc_order?id=' + o.order.id + '">' + esc(o.order.number) + '</a>') : ''}</td><td class="num"><button class="sm ghost" onclick="location.hash='#/acc_cquote?id=${o.id}'">عرض</button></td></tr>`).join('');
  render('acc_cquotes', `<div class="card"><h2>عروض أسعار العملاء <span style="float:left"><button class="sm" onclick="location.hash='#/acc_newcquote'">+ عرض سعر</button></span></h2>${nC ? `<p class="no-print"><button class="sm ghost" onclick="location.hash='#/acc_cquotes${showC ? '' : '?c=1'}'">${showC ? 'إخفاء الملغي' : 'عرض الملغي (' + nC + ')'}</button></p>` : ''}${CQ_FLOW}
    <div class="table-wrap"><table class="grid"><thead><tr><th>الرقم</th><th>التاريخ</th><th>العميل</th><th>الإجمالي</th><th>الحالة</th><th></th></tr></thead><tbody>${rows || '<tr><td colspan="6" class="muted">لا توجد عروض أسعار.</td></tr>'}</tbody></table></div></div>`);
};
VIEWS.acc_newcquote = () => docForm({ page: 'acc_cquotes', title: 'عرض سعر عميل جديد', partyKind: 'customer', partyLabel: 'العميل', endpoint: '/api/acc/cquotes', back: '#/acc_cquotes', after: (r) => '#/acc_cquote?id=' + r.id, hint: 'عرض السعر مش بيأثر على المخزون ولا الحسابات. من شاشته بيتحوّل لطلبية بزرار واحد، والبنود والأسعار والضريبة والعميل بينقلوا زي ما هما، وتقدر تعدّله وهو مفتوح قبل ما يتحوّل لطلبية.' });
VIEWS.acc_cquote = async () => {
  const id = docGuard('#/acc_cquotes', 'عرض سعر', 'افتح العرض من قايمة عروض الأسعار.');
  if (!id) return;
  const d = await api('/api/acc/cquotes/' + id);
  const rows = d.lines.map((l) => `<tr><td>${esc(l.description)}</td><td class="num">${l.qty}</td><td class="num">${n2(l.price)}</td><td class="num">${n2(l.net)}</td><td class="num">${l.vat_code === 'exempt' ? 'معفاة' : (l.vat_rate || 0) + '%'}</td><td class="num">${n2(l.total)}</td></tr>`).join('');
  const chain = `<p class="no-print" style="background:#f1f5f9;padding:8px 12px;border-radius:8px"><b>حالة السلسلة:</b> ${d.status === 'cancelled' ? 'العرض ملغي' : d.order ? 'عرض السعر ← ' + (d.order.status === 'cancelled' ? '<span class="muted">الطلبية ' + esc(d.order.number || '') + ' ملغاة</span>' : 'الطلبية <a href="#/acc_order?id=' + d.order.id + '">' + esc(d.order.number) + '</a>') + (d.invoices.length ? ' ← الفاتورة ' + d.invoices.map((v) => '<a href="#/acc_invoice?id=' + v.id + '">' + esc(v.number) + '</a>').join('، ') : ' ← لم اتفوترتش') : 'العرض مفتوح، لم اتحوّلش لطلبية'}</p>`;
  render('acc_cquotes', `<div class="no-print docbar"><button class="sm ghost" onclick="location.hash='#/acc_cquotes'">رجوع</button><button class="sm" onclick="window.print()">طباعة</button><button class="sm ghost" onclick="printForm('quote',${d.id})">🖨 فورم الطباعة</button>
      ${['draft', 'sent'].includes(d.status) && !d.order ? `<button class="sm" onclick="location.hash='#/acc_editcquote?id=${d.id}'">تعديل عرض السعر</button>` : ''}
      ${!['converted', 'cancelled'].includes(d.status) ? `<select class="sm" style="max-width:140px" onchange="cqSetStatus(${d.id},this.value)"><option value="">الحالة: ${CQ_STATE[d.status] || d.status}</option>${[['draft', 'مسودة'], ['sent', 'مرسل'], ['accepted', 'مقبول'], ['rejected', 'مرفوض'], ['expired', 'منتهي']].filter((x) => x[0] !== d.status).map((x) => `<option value="${x[0]}">${x[1]}</option>`).join('')}</select>` : ''}
      ${['draft', 'sent', 'accepted'].includes(d.status) ? `<button class="sm" onclick="cqToOrder(${d.id})">تحويل لطلبية</button>` : ''}
      ${d.status !== 'cancelled' ? `<button class="sm danger" onclick="cqCancel(${d.id})">إلغاء</button>` : ''}</div>
    <div class="no-print"><div class="card"><h2>عرض سعر ${esc(docNoOf(d))} <small>(${CQ_STATE[d.status] || d.status})</small></h2>
      <p><b>العميل:</b> ${esc(d.party_name)} &nbsp; <b>التاريخ:</b> ${d.date}${d.rep_name ? ' &nbsp; <b>مندوب المبيعات:</b> ' + esc((d.rep_code ? d.rep_code + ' - ' : '') + d.rep_name) : ''}${d.no_vat ? ' &nbsp; · بدون ضريبة' : ''}${d.note ? '<br>' + esc(d.note) : ''}</p>
      ${chain}
      <div class="table-wrap"><table class="grid"><thead><tr><th>البند</th><th>الكمية</th><th>السعر</th><th>الصافي</th><th>الضريبة</th><th>الإجمالي</th></tr></thead><tbody>${rows}</tbody></table></div>
      ${Number(d.wht_amount) > 0 ? `<p><b>خصم وإضافة: ${n2(d.wht_amount)}</b>${Number(d.wht_rate) > 0 ? ' (' + Number(d.wht_rate) + '%)' : ''}</p>` : ''}${Number(d.transport) > 0 ? `<p><b>مصاريف نقل: ${n2(d.transport)}</b></p>` : ''}<p><b>الإجمالي: ${n2(Number(d.total) + (Number(d.transport) || 0))}</b></p>${tafqitLine(Number(d.total) + (Number(d.transport) || 0))}</div></div>` + printDoc(d, 'عرض سعر عميل', 'العميل', ['إعداد', 'اعتماد العميل']));
};
async function cqToOrder(id) {
  if (!await appConfirm('تحويل عرض السعر لطلبية؟ البنود والأسعار والضريبة والعميل هيتنقلوا زي ما هما.')) return;
  try { const r = await api('/api/acc/cquotes/' + id + '/to-order', 'POST', {}); toast('اتعملت الطلبية ' + r.number); location.hash = '#/acc_order?id=' + r.id; } catch (e) { toast(e.message, true); }
}
async function cqSetStatus(id, st) {
  if (!st) return;
  try { const r = await api('/api/acc/cquotes/' + id + '/status', 'POST', { status: st }); toast('حالة العرض: ' + r.label); router(); } catch (e) { toast(e.message, true); }
}
async function cqCancel(id) {
  if (!await appConfirm('إلغاء عرض السعر؟ هيفضل ظاهر في السجل بحالة «ملغي»، ولو اتحول لطلبية لازم تلغي الطلبية الأول.')) return;
  try { await api('/api/acc/cquotes/' + id + '/cancel', 'POST', {}); toast('تم الإلغاء'); router(); } catch (e) { toast(e.message, true); }
}

// ---- طباعة موحّدة للطلبيات وعروض الأسعار وطلبيات الموردين (نفس شكل فاتورة المبيعات) ----
// v744: سطر حالة واحد موحّد لكل المستندات المطبوعة (مسودة / معتمدة / محوّل لطلبية / مفوتر / مرحّلة / ملغاة)
function docStatusText(d) {
  if (!d) return '';
  const st = String(d.status || '');
  const orderNo = (d.order && d.order.number) || (d.po && d.po.number) || '';
  if (st === 'cancelled' || st === 'void') return 'ملغاة';
  if (st === 'rejected') return 'مرفوضة';
  if (st === 'converted') return orderNo ? 'محوّل لطلبية ' + orderNo : 'محوّل لطلبية';
  if (st === 'invoiced') return 'مفوتر';
  if (st === 'draft') return 'مسودة';
  if (st === 'posted') return 'مرحّلة';
  if (st === 'open' || st === 'approved') return 'معتمدة';
  if (st === 'closed') return 'مقفولة';
  return '';
}
function printDoc(d, title, partyLabel, sigs, footNote) {
  const sub = Math.round(d.lines.reduce((t, l) => t + (Number(l.net) || 0), 0) * 100) / 100;
  const whtRate = Number(d.wht_rate) || 0;
  const whtAmt = Math.round((Number(d.wht_amount) || (whtRate ? sub * whtRate / 100 : 0)) * 100) / 100;
  const trn = Number(d.transport) || 0;
  const grandTotal = Math.round((Number(d.total) + trn) * 100) / 100;
  return '<div class="card print-area">' + sheetDoc({
    title,
    company: d.company,
    docNo: docNo(d.number), date: d.date, dueDate: d.due_date,
    terms: d.payment_term === 'cash' ? 'نقدي' : d.payment_term === 'credit' ? 'آجل' : d.payment_term === 'accrual' ? 'استحقاق' : (partyLabel === 'العميل' ? (d.due_date ? 'آجل' : 'استحقاق') : ''),
    rep: d.rep_name ? { code: d.rep_code, name: d.rep_name } : null,
    statusText: docStatusText(d),
    partyLabel, party: { name: d.party_name, tax: d.party_tax_id, phone: d.party_phone, address: d.party_address },
    showCode: true,
    fx: d.currency ? { cur: d.currency, rate: d.fx_rate, total: Math.round((grandTotal / Number(d.fx_rate || 1)) * 100) / 100 } : null,
    lines: d.lines.map((l) => ({ ...(d.currency ? { fxPrice: Number(l.price) / Number(d.fx_rate || 1), fxTotal: Number(l.total) / Number(d.fx_rate || 1) } : {}), code: l.item_code || l.code || '', desc: l.description, unit: l.unit, qty: l.qty, price: l.price, disc: l.discount_pct ? l.discount_pct + '%' : '', vat: l.vat_code === 'exempt' ? 'معفاة' : (l.vat_rate || 0) + '%', total: l.total })),
    totals: [['الإجمالي قبل الضريبة', d.currency ? n2(sub / Number(d.fx_rate || 1)) : n2(sub)], ['ضريبة القيمة المضافة', d.currency ? n2(d.vat_total / Number(d.fx_rate || 1)) : n2(d.vat_total)], ...(whtAmt > 0 ? [['خصم وإضافة' + (whtRate ? ' ' + whtRate + '%' : ''), d.currency ? n2(whtAmt / Number(d.fx_rate || 1)) : n2(whtAmt)]] : []), ...(trn > 0 ? [['مصاريف نقل', d.currency ? n2(trn / Number(d.fx_rate || 1)) : n2(trn)]] : []), ['الإجمالي', d.currency ? n2(grandTotal / Number(d.fx_rate || 1)) : n2(grandTotal), true]],
    tafqitTotal: d.currency ? Math.round((grandTotal / Number(d.fx_rate || 1)) * 100) / 100 : grandTotal,
    notes: [d.no_vat ? 'بدون ضريبة قيمة مضافة' : '', d.note ? 'ملاحظة: ' + d.note : '', footNote || ''],
    sigs: sigs || ['إعداد', 'اعتماد']
  }) + '</div>';
}
VIEWS.acc_order = async () => {
  const id = docGuard('#/acc_orders', 'طلبية بيع', 'افتح الطلبية من قايمة أوامر البيع.');
  if (!id) return;
  const o = await api('/api/acc/orders/' + id);
  const rows = o.lines.map((l) => `<tr><td>${esc(l.description)}</td><td class="num">${l.qty}</td><td class="num">${l.delivered}</td><td class="num">${l.invoiced}</td><td class="num">${n2(l.price)}</td><td class="num">${n2(l.total)}</td></tr>`).join('');
  const dn = o.deliveries.map((d) => `<tr class="${d.status === 'void' ? 'muted' : ''}"><td><a href="#/acc_note?id=${d.id}">${esc(d.number)}</a></td><td class="num">${d.date}</td><td>${d.status === 'void' ? 'ملغاة' : ''}</td></tr>`).join('');
  const iv = o.invoices.map((v) => `<tr class="${v.status === 'void' ? 'muted' : ''}"><td><a href="#/acc_invoice?id=${v.id}">${esc(v.number)}</a></td><td class="num">${v.date}</td><td class="num">${n2(v.total)}</td></tr>`).join('');
  const open = o.status === 'open';
  const draft = o.status === 'draft';
  render('acc_orders', `<div class="no-print docbar">
      <button class="sm ghost" onclick="location.hash='#/acc_orders'">رجوع</button>
      <button class="sm" onclick="window.print()">طباعة</button>
      <button class="sm ghost" onclick="printForm('order',${o.id})">🖨 فورم الطباعة</button>
      ${open && !o.deliveries.some((d) => d.status === 'posted') ? `<button class="sm" onclick="location.hash='#/acc_editorder?id=${o.id}'">✏️ تعديل الطلبية</button>` : ''}
      ${draft && canAct('approve_so') ? `<button class="sm" onclick="approveOrder(${o.id})">اعتماد الطلبية</button>` : ''}
      ${open && canAct('issue_from_so') ? `<button class="sm" onclick="location.hash='#/acc_newdelivery?id=${o.id}'">إذن صرف</button>` : ''}
      ${o.billable && canAct('invoice_from_note_so') ? `<button class="sm" onclick="location.hash='#/acc_orderinvoice?id=${o.id}'">فاتورة من المسلَّم</button>` : ''}
      ${o.status !== 'cancelled' ? `<button class="sm danger" onclick="cancelOrder(${o.id})">إلغاء الطلبية</button>` : ''}</div>
    <div class="no-print"><div class="card"><h2>طلبية ${esc(docNoOf(o))} <small>(${ORDER_STATE[o.state] || o.state})</small></h2>
      <p><b>${ordProg(o)}</b>${o.state !== 'cancelled' ? ' · ' + (o.q_inv + 1e-9 >= o.q_ord ? 'مفوترة بالكامل' : o.q_inv > 0 ? 'مفوترة جزئيًا' : 'لم اتفوترتش') : ''}${o.no_vat ? ' · بدون ضريبة' : ''}${Number(o.wht_rate) ? ' · ضريبة خصم وإضافة ' + Number(o.wht_rate) + '%' : ''}</p>
      ${o.status === 'closed' ? '<p class="muted">🔒 الطلبية مقفولة: اتصرفت واتفوترت بالكامل.</p>' : ''}${o.state !== 'new' && o.status === 'open' ? '<p class="muted">🔒 الطلبية اتصرف منها: مقفولة ومينفعش تتعدل.</p>' : ''}${o.edited_at ? '<p class="muted">اتعدّلت ' + String(o.edited_at).slice(0, 10) + ' بواسطة ' + esc(o.edited_by || '') + '</p>' : ''}
      <p><b>العميل:</b> ${esc(o.party_name)} &nbsp; <b>التاريخ:</b> ${o.date}${o.rep_name ? ' &nbsp; <b>مندوب المبيعات:</b> ' + esc((o.rep_code ? o.rep_code + ' - ' : '') + o.rep_name) : ''}${o.due_date ? ' &nbsp; <b>الاستحقاق:</b> ' + o.due_date : ''}${o.note ? '<br>' + esc(o.note) : ''}</p>
      ${o.quote ? `<p class="no-print" style="background:#f1f5f9;padding:8px 12px;border-radius:8px"><b>السلسلة:</b> عرض السعر <a href="#/acc_cquote?id=${o.quote.id}">${esc(o.quote.number)}</a> ← هذه الطلبية${dn ? ' ← إذن صرف' : ''}${iv ? ' ← فاتورة' : ''}</p>` : ''}
      <div class="table-wrap"><table class="grid"><thead><tr><th>البند</th><th>المطلوب</th><th>المسلَّم</th><th>المفوتر</th><th>السعر</th><th>الإجمالي</th></tr></thead><tbody>${rows}</tbody></table></div>
      ${Number(o.transport) > 0 ? `<p><b>مصاريف نقل: ${n2(o.transport)}</b></p>` : ''}<p><b>الإجمالي: ${n2(Number(o.total) + (Number(o.transport) || 0))}</b></p>
      ${tafqitLine(Number(o.total) + (Number(o.transport) || 0))}
      ${dn ? `<h3>أذونات الصرف</h3><table class="grid" style="width:auto"><tbody>${dn}</tbody></table>` : ''}
      ${iv ? `<h3>الفواتير</h3><table class="grid" style="width:auto"><tbody>${iv}</tbody></table>` : ''}</div></div>` + printDoc(o, 'طلبية عميل ' + (o.status === 'cancelled' ? '(ملغاة)' : ''), 'العميل', ['إعداد', 'اعتماد', 'استلام العميل']));
  jeAttach('order', id); docAttach('order', id);
};
async function cancelOrder(id) {
  if (!await appConfirm('إلغاء الطلبية؟ ستبقى ظاهرة برقمها وبحالة «ملغاة»، ويعود عرض السعر الذي أُنشئت منه قابلًا للتحويل مرة أخرى.')) return;
  try { await api('/api/acc/orders/' + id + '/cancel', 'POST'); toast('تم الإلغاء'); router(); } catch (e) { toast(e.message, true); }
}
// إذن صرف للعميل — صفحة كاملة بعرض الشاشة (مش مودال ضيق)
VIEWS.acc_newdelivery = async () => {
  const id = Number(new URLSearchParams(location.hash.split('?')[1] || '').get('id')) || 0;
  // v1037: الشاشة دي بتتفتح من الطلبية برقمها. من غير رقم كانت بتنادي /api/acc/orders/null وترجع 404 والتطبيق يقع على الرئيسية
  if (!id) return needDoc('acc_newdelivery', 'إذن صرف من طلبية', 'الشاشة دي بتتفتح من طلبية معيّنة: افتح الطلبية من القائمة وبعدين اضغط «إذن صرف».', '#/acc_orders', 'قائمة الطلبيات');
  const [o, whs, items] = await Promise.all([api('/api/acc/orders/' + id), api('/api/acc/warehouses'), api('/api/acc/items')]);
  const unitOf = (l) => { const it = items.find((x) => x.id === l.item_id); return it ? it.unit : (String(l.kind || '') === 'asset' ? 'أصل ثابت' : (l.unit || '—')); };
  const r3 = (x) => Math.round(x * 1000) / 1000;
  const left = o.lines.filter((l) => l.qty - l.delivered > 1e-9 && Number(l.track_stock) !== 0);
  const rows = left.map((l) => `<tr>
      <td class="c-item">${esc(l.description)}</td>
      <td class="num">${r3(l.qty)}</td>
      <td class="num">${r3(l.delivered)}</td>
      <td class="num">${r3(l.qty - l.delivered)}</td>
      <td class="num"><input class="dq" data-id="${l.id}" type="number" step="0.001" min="0" max="${r3(l.qty - l.delivered)}" value="${r3(l.qty - l.delivered)}" style="width:100px;max-width:100%"></td>
      <td class="c-unit">${esc(unitOf(l))}</td></tr>`).join('');
  render('acc_orders', `<div class="card">
    <h2>إذن صرف للعميل <small>${esc(o.number)}</small></h2>
    <p class="muted">العميل: <b>${esc(o.party_name)}</b> · تاريخ الطلبية: ${o.date} · الإذن بيخصم المخزون بقيد واحد (مدين 5101 / دائن 1301) ومش بيأثر على الفواتير.</p>
    ${left.length ? `<form id="dnForm">
      <div class="doc-head">
        <label class="f">المخزن<select name="warehouse_id" required>${whOptions(whs)}</select></label>
        <label class="f">التاريخ<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(todayStr())}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="date" value="${todayStr()}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
        <label class="f grow">اسم المستلم (اختياري)<input name="received_by" placeholder="الذي استلم البضاعة"></label>
      </div>
      <div class="table-wrap"><table class="grid doc-lines"><thead><tr><th class="c-item">الصنف</th><th class="num">كمية الطلبية</th><th class="num">المنصرف قبل</th><th class="num">المتبقي</th><th class="num">الكمية المنصرفة</th><th class="c-unit">الوحدة</th></tr></thead><tbody>${rows}</tbody></table></div>
      <label class="f" style="margin-top:10px">ملاحظة<input name="note"></label>
      <div class="actions" style="display:flex;gap:10px;flex-wrap:wrap"><button type="submit">تأكيد الصرف</button><button type="button" class="ghost" onclick="location.hash='#/acc_order?id=${o.id}'">رجوع للطلبية</button></div>
    </form>` : '<p class="muted">كل بنود الطلبية اتسلّمت بالفعل.</p>'}
  </div>`);
  const f = document.getElementById('dnForm');
  if (!f) return;
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    const fd = new FormData(ev.target);
    const lines = [...document.querySelectorAll('.dq')].map((el) => ({ order_line_id: Number(el.dataset.id), qty: Number(el.value) })).filter((l) => l.qty > 0);
    if (!lines.length) return toast('اكتب كمية', true);
    try { const r = await apiAck('/api/acc/deliveries', 'POST', { order_id: Number(id), warehouse_id: Number(fd.get('warehouse_id')), date: fd.get('date'), received_by: fd.get('received_by'), note: fd.get('note'), lines }); toast('تم ' + r.number); location.hash = '#/acc_note?id=' + r.id; } catch (e) { toast(e.message, true); }
  };
};
window.approveOrder = async (id) => {
  try { await api('/api/acc/orders/' + id + '/approve', 'POST', {}); toast('اتعمدت الطلبية'); VIEWS.acc_order(); }
  catch (e) { toast(e.message, true); }
};

// ===== أمين المخزن: استلام أمر شراء معتمد — كميات بس من غير أسعار =====
// ===== المحاسب: أذون مرحّلة بانتظار فاتورة =====
VIEWS.acc_notes_invoice = async () => {
  const d = await api('/api/acc/notes-awaiting-invoice');
  const tbl = (rows, label, link, btn) => `<div class="card"><h2>${label} (${rows.length})</h2>
    <div class="table-wrap"><table class="grid"><thead><tr><th>الإذن</th><th>التاريخ</th><th>الطرف</th><th>عدد البنود</th><th></th></tr></thead>
    <tbody>${rows.map((r) => `<tr><td><a href="#/acc_note?id=${r.id}">${esc(r.number)}</a></td><td class="num">${esc(r.date)}</td><td>${esc(r.party_name || '')}</td><td class="num">${r.items}</td>
      <td class="num"><a class="chip" href="${typeof link === 'function' ? link(r) : link}">${btn}</a></td></tr>`).join('') || '<tr><td colspan="5" class="muted">لا توجد أذون غير مفوترة</td></tr>'}</tbody></table></div></div>`;
  // v743: القسم الفاضي مش بيتعرض نهائيًا — مفيش بلوك ولا صف «لا توجد»
  const anyInv = (d.receipts || []).length || (d.issues || []).length;
  render('acc_notes_invoice', ((d.receipts || []).length ? tbl(d.receipts, 'أذون إضافة غير مفوترة — مورد', (r) => '#/acc_newpurchase?party_id=' + encodeURIComponent(r.party_id || '') + '&delivery_id=' + r.id + (r.warehouse_id ? '&warehouse_id=' + r.warehouse_id : ''), 'فاتورة شراء') : '')
    + ((d.issues || []).length ? tbl(d.issues, 'أذون صرف غير مفوترة — عميل', '#/acc_newinvoice', 'فاتورة بيع') : '')
    + (anyInv ? '' : '<div class="card"><p class="muted" style="margin:0">لا توجد أذون بانتظار الفوترة.</p></div>')
    + '<p class="muted">الفاتورة بتتعمل من الإذن نفسه (اختار الإذن في شاشة الفاتورة واضغط «سحب البنود») عشان المخزون مايتحركش مرتين — الحركة بتحصل وقت الإذن.</p>');
};

VIEWS.acc_store_receipts = async () => {
  const list = await api('/api/acc/warehouse-pos');
  const rows = (list || []).map((po) => `<tr><td>${esc(po.number)}</td><td class="num">${esc(po.date)}</td><td>${esc(po.party_name)}</td><td class="num">${po.items}</td>
    <td class="num"><button class="sm" onclick="location.hash='#/acc_store_receive?id=${po.id}'">إذن إضافة</button></td></tr>`).join('');
  render('acc_store_receipts', `<div class="card">
    <h2>أوامر شراء بانتظار استلام (${(list || []).length})</h2>
    <p class="muted">أوامر شراء معتمدة لسه فيها كميات ما استلمتش. الإذن بيتسجل بالكميات بس — من غير أسعار ولا تكلفة.</p>
    <div class="table-wrap"><table class="grid"><thead><tr><th>أمر الشراء</th><th>التاريخ</th><th>المورد</th><th>عدد الأصناف</th><th></th></tr></thead>
    <tbody>${rows || '<tr><td colspan="5" class="muted">لا يوجد أوامر شراء بانتظار استلام</td></tr>'}</tbody></table></div></div>`);
};

VIEWS.acc_store_receive = async () => {
  const sp = spOf(), id = Number(sp.get('id')) || 0;
  const [po, whs] = await Promise.all([api('/api/acc/warehouse-pos?id=' + id), api('/api/acc/warehouses')]);
  if (!po || !po.id) { toast('أمر الشراء غير موجود', true); location.hash = '#/acc_store_receipts'; return; }
  const whOpts = (whs || []).filter((w) => w.active).map((w) => `<option value="${w.id}">${esc(w.name)}</option>`).join('');
  const rows = po.lines.map((l) => `<tr><td>${esc(l.description)}</td><td>${esc(l.unit)}</td><td class="num">${l.qty}</td><td class="num">${l.received}</td>
    <td class="num"><input type="number" step="0.001" min="0" max="${l.remaining}" value="${l.remaining}" style="max-width:110px" data-qty="${l.po_line_id}"></td></tr>`).join('');
  render('acc_store_receipts', `<div class="card">
    <h2>إذن إضافة على أمر الشراء ${esc(po.number)}</h2>
    <p class="muted">المورد: ${esc(po.party_name)} · تاريخ أمر الشراء: ${esc(po.date)} · عدّل الكمية لو الاستلام جزئي.</p>
    <form id="srForm" data-own-submit>
      <div class="row">
        <label class="f">المخزن<select name="warehouse_id" required>${whOpts}</select></label>
        <label class="f">التاريخ<input type="date" name="date" value="${todayStr()}"></label>
        <label class="f">المستلم<input name="received_by" placeholder="اسم من استلم"></label>
      </div>
      <div class="table-wrap"><table class="grid"><thead><tr><th>الصنف</th><th>الوحدة</th><th>المطلوب</th><th>اتستلم</th><th>الكمية في الإذن</th></tr></thead><tbody>${rows}</tbody></table></div>
      <div class="actions"><button type="submit">حفظ الإذن</button> <a class="chip" href="#/acc_store_receipts">رجوع</a></div>
    </form></div>`);
  const form = document.getElementById('srForm');
  form.onsubmit = async (ev) => {
    ev.preventDefault();
    const fd = new FormData(form);
    const lines = [...form.querySelectorAll('[data-qty]')].map((el) => ({ po_line_id: Number(el.dataset.qty), qty: Number(el.value) })).filter((l) => l.qty > 0);
    if (!lines.length) return toast('اكتب كمية لبند واحد على الأقل', true);
    try {
      const r = await api('/api/acc/receipts', 'POST', { kind: 'receipt_supplier', party_id: po.party_id, po_id: po.id, warehouse_id: Number(fd.get('warehouse_id')), date: fd.get('date'), received_by: fd.get('received_by'), lines });
      toast('اتسجل الإذن');
      location.hash = '#/acc_note?id=' + (r && r.id ? r.id : '');
    } catch (e) { toast(e.message, true); }
  };
};

VIEWS.acc_orderinvoice = async () => {
  const id = new URLSearchParams(location.hash.split('?')[1] || '').get('id');
  const b = await api('/api/acc/orders/' + id + '/billable');
  const [reps, curs, fxr, parties] = await Promise.all([api('/api/acc/salesreps').catch(() => []), api('/api/acc/currencies').catch(() => []), api('/api/acc/fxrates').catch(() => ({ rates: [] })), api('/api/acc/parties?kind=customer').catch(() => [])]);
  // عميل خارجي: الفاتورة من الإذن بتطلع فاتورة تصدير بعملة المستند وسعر الصرف المقفول
  const party = (parties || []).find((p) => Number(p.id) === Number(b.order.party_id)) || {};
  const isEx = party.cust_type === 'export';
  const co = typeof sheetCo === 'function' ? sheetCo() : {};
  const cur0 = String(b.order.currency || party.currency || (isEx ? 'USD' : 'EGP')).toUpperCase();
  state.inv = state.inv || {};
  state.inv.fxrates = (fxr && fxr.rates) || [];
  const exBox = !isEx ? '' : `<div class="card" style="margin:8px 0;padding:10px"><h3 style="margin:0 0 6px">بيانات فاتورة التصدير</h3>
    <div class="row" style="display:flex;gap:10px;flex-wrap:wrap">
      <label class="f">المُصدِّر<input name="ex_exporter_name" value="${esc(co.name || '')}"></label>
      <label class="f">الرقم الضريبي للمُصدِّر<input name="ex_exporter_tax" value="${esc(co.tax || '')}"></label>
      <label class="f">سجل المُصدِّرين<input name="ex_exporter_reg" placeholder="من بطاقة المصدر"></label>
      <label class="f full">عنوان المُصدِّر<input name="ex_exporter_address" value="${esc(co.address || '')}"></label>
      <label class="f">المستورد<input name="ex_importer_name" value="${esc(party.name || '')}"></label>
      <label class="f">الدولة<input name="ex_importer_country" value="${esc(party.ex_country || '')}"></label>
      <label class="f">الرقم الضريبي/التجاري للمستورد<input name="ex_importer_id" value="${esc(party.tax_id || '')}"></label>
      <label class="f full">عنوان المستورد<input name="ex_importer_address" value="${esc(party.address || '')}"></label>
      <label class="f">Incoterms<input name="ex_incoterm" value="${esc(party.ex_incoterm || '')}"></label>
      <label class="f">ميناء الشحن<input name="ex_port_loading"></label>
      <label class="f">ميناء الوصول<input name="ex_port_discharge" value="${esc(party.ex_port || '')}"></label>
      <label class="f">بلد المنشأ<input name="ex_country_origin"></label>
    </div>
    <p class="muted" style="margin:4px 0 0">الفاتورة بتطلع برقمها الخاص (EXP-) وبورقة «فاتورة تصدير» عربي وإنجليزي، وض.ق.م 0%.</p></div>`;
  render('acc_orders', `<div class="card"><h2>فاتورة من طلبية ${esc(b.order.number)} — ${esc(b.order.party_name)}</h2>
    <form id="oiForm"><div class="table-wrap"><table class="grid"><thead><tr><th>الإذن</th><th>البند</th><th>المتاح للفوترة</th><th>الكمية</th><th>السعر</th></tr></thead><tbody>
    ${b.lines.map((l) => `<tr><td>${esc(l.delivery_number)}</td><td>${esc(l.description)}</td><td class="num">${l.available}</td><td><input class="oq" data-dl="${l.delivery_line_id || ''}" data-ol="${l.order_line_id || ''}" type="number" step="0.001" min="0" max="${l.available}" value="${l.available}" style="width:80px"></td><td class="num">${n2(l.price)}</td></tr>`).join('')}</tbody></table></div>
    <div class="row" style="display:flex;gap:10px;flex-wrap:wrap"><label class="f">التاريخ<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(todayStr())}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="date" value="${todayStr()}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
    <label class="f">مندوب المبيعات<select name="rep_id"><option value="">— بدون —</option>${(reps || []).filter((r) => Number(r.active)).map((r) => `<option value="${r.id}"${Number(r.id) === Number(b.order.rep_id) ? ' selected' : ''}>${esc(r.code)} - ${esc(r.name)}</option>`).join('')}</select></label>
    ${isEx ? `<label class="f">العملة<select name="currency">${(curs || [{ code: 'USD' }]).map((c) => `<option value="${esc(c.code)}"${esc(c.code) === cur0 ? ' selected' : ''}>${esc(c.code)}</option>`).join('')}</select></label><label class="f">سعر الصرف (اختياري)<input name="fx_rate" type="number" step="any" min="0" placeholder="تلقائي من جدول الأسعار"><span id="oiRateHint" class="muted" style="font-size:.82em;font-weight:400"></span><select id="oiRatePick" class="no-print" style="display:none;margin-top:4px;font-size:.9em"></select><input type="hidden" name="fx_source" id="oiFxSource" value=""></label>` : `<label class="f">المحصّل الآن<input name="paid_now" type="number" step="0.01" min="0" value="0"></label>
    <label class="f">الطريقة<select name="method">${Object.entries(PAY_METHODS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>`}</div>
    ${exBox}
    <p class="muted">السعر والخصم والضريبة من الطلبية، والكمية مقفولة على اللي اتسلّم ولسه ماتفوترش.</p>
    <div class="actions" style="display:flex;gap:10px"><button type="submit">إصدار الفاتورة</button><button type="button" class="ghost" onclick="location.hash='#/acc_order?id=${id}'">رجوع</button></div></form></div>`);
  // سعر الصرف بيتحط من جدول البنك المركزي لتاريخ الفاتورة، ويقدر المستخدم يعدّله (وقتها يتسجل إنه مكتوب بإيده)
  const ratePick = (cur, d) => {
    const rs = ((fxr && fxr.rates) || []).filter((r) => String(r.from_cur) === String(cur) && String(r.start_date) <= String(d)).sort((a, b) => (a.start_date < b.start_date ? 1 : -1));
    return rs[0] || null;
  };
  const rateEl = document.querySelector('#oiForm [name=fx_rate]');
  const dateEl = document.querySelector('#oiForm [name=date]');
  const curEl = document.querySelector('#oiForm [name=currency]');
  const rateHint = document.getElementById('oiRateHint');
  const ratePickEl = document.getElementById('oiRatePick');
  // لو العملة ليها سعر شراء وسعر بيع مسجلين، الاختيار بيبقى ظاهر ومش سايب، والسعر المفرد هو الافتراضي
  const fillPick = (r) => {
    if (!ratePickEl) return;
    const opts = [];
    if (r) opts.push('<option value="' + r.rate + '">السعر المفرد ' + r.rate + '</option>');
    if (r && r.buy_rate) opts.push('<option value="' + r.buy_rate + '">سعر الشراء ' + r.buy_rate + '</option>');
    if (r && r.sell_rate) opts.push('<option value="' + r.sell_rate + '">سعر البيع ' + r.sell_rate + '</option>');
    if (opts.length > 1) { ratePickEl.innerHTML = '<option value="">اختار السعر…</option>' + opts.join(''); ratePickEl.style.display = ''; }
    else { ratePickEl.innerHTML = ''; ratePickEl.style.display = 'none'; }
  };
  const fillRate = () => {
    const r = ratePick(curEl ? curEl.value : cur0, dateEl ? dateEl.value : todayStr());
    fillPick(r);
    if (!rateEl || rateEl.dataset.touched === '1') return;
    rateEl.value = r ? r.rate : '';
    rateEl.dataset.auto = '1';
    if (rateHint) rateHint.textContent = r ? ('سعر البنك المركزي ' + r.rate + ' بتاريخ ' + r.start_date) : 'لا يوجد سعر مسجل لهذا التاريخ — اكتب السعر أو حدّث شاشة العملات.';
  };
  fillRate();
  const srcEl = document.getElementById('oiFxSource');
  if (rateEl) rateEl.addEventListener('input', () => { rateEl.dataset.touched = '1'; rateEl.dataset.auto = '0'; if (srcEl) srcEl.value = 'manual'; });
  if (ratePickEl) ratePickEl.addEventListener('change', () => { if (!ratePickEl.value || !rateEl) return; rateEl.value = ratePickEl.value; rateEl.dataset.touched = '1'; rateEl.dataset.auto = '0'; if (srcEl) srcEl.value = 'cbe_page'; });
  if (dateEl) dateEl.addEventListener('change', fillRate);
  if (curEl) curEl.addEventListener('change', () => { if (rateEl) rateEl.dataset.touched = '0'; fillRate(); });
  document.getElementById('oiForm').onsubmit = async (ev) => {
    ev.preventDefault();
    const fd = new FormData(ev.target);
    const lines = [...document.querySelectorAll('.oq')].map((el) => ({ delivery_line_id: el.dataset.dl ? Number(el.dataset.dl) : null, order_line_id: el.dataset.ol ? Number(el.dataset.ol) : null, qty: Number(el.value) })).filter((l) => l.qty > 0);
    if (!lines.length) return toast('اكتب كمية', true);
    if (!await appConfirm('إصدار الفاتورة؟')) return;
    const body = { party_id: b.order.party_id, order_id: Number(id), date: fd.get('date'), rep_id: Number(fd.get('rep_id')) || null, lines };
    if (isEx) {
      Object.assign(body, fxBody(fd));
      if (rateEl && rateEl.dataset.auto === '1' && rateEl.value) body.fx_auto = 1;
      if (srcEl && srcEl.value) body.fx_source = srcEl.value;
      body.doc_type = 'export';
      const g = (n) => String(fd.get(n) || '').trim();
      body.export = { exporter_name: g('ex_exporter_name'), exporter_address: g('ex_exporter_address'), exporter_tax: g('ex_exporter_tax'), exporter_reg: g('ex_exporter_reg'), importer_name: g('ex_importer_name'), importer_country: g('ex_importer_country'), importer_address: g('ex_importer_address'), importer_id: g('ex_importer_id'), incoterm: g('ex_incoterm'), port_loading: g('ex_port_loading'), port_discharge: g('ex_port_discharge'), country_origin: g('ex_country_origin') };
    } else { body.paid_now = fd.get('paid_now'); body.method = fd.get('method'); }
    try { const r = await apiAck('/api/acc/invoices', 'POST', body); toast('تم إصدار ' + r.number); location.hash = '#/acc_invoice?id=' + r.id; } catch (e) { toast(e.message, true); }
  };
};

// ---------- أذونات المخزن ----------
VIEWS.acc_notes = async () => {
  const isStore = state.me.role === 'storekeeper';
  const t = new URLSearchParams(location.hash.split('?')[1] || '').get('type') || '';
  const [list, pend, waitingPo, waitingSo] = await Promise.all([
    api('/api/acc/stock-notes' + (t ? '?type=' + t : '')),
    api('/api/acc/preturns/pending').catch(() => []),
    // v738: المستندات المعتمدة اللي بانتظار إذن — عشان المخزنجي يشوف شغله على طول من هنا
    canAct('note_from_po') ? api('/api/acc/warehouse-pos').catch(() => []) : Promise.resolve([]),
    canAct('issue_from_so') ? api('/api/acc/warehouse-orders').catch(() => []) : Promise.resolve([]),
  ]);
  const waitBox = ((waitingPo || []).length || (waitingSo || []).length) ? `<div class="card" style="border-right:4px solid #0f766e;margin-bottom:12px">
    <h2 style="margin:0 0 6px">أوامر معتمدة بانتظار إذن <span class="chip">${(waitingPo || []).length + (waitingSo || []).length}</span></h2>
    <p class="muted" style="margin:0 0 10px">أوامر شراء وطلبيات بيع معتمدة لم يُنشأ لها إذن بعد. يُنشأ الإذن من الزر المقابل.</p>
    <div class="table-wrap"><table class="grid"><thead><tr><th>النوع</th><th>المستند</th><th>التاريخ</th><th>الطرف</th><th>بنود</th><th></th></tr></thead><tbody>
    ${(waitingPo || []).map((o) => `<tr><td>إذن إضافة</td><td>${esc(o.number || '—')}</td><td class="num">${esc(o.date || '')}</td><td>${esc(o.party_name || '—')}</td><td class="num">${o.items || (o.lines || []).length || ''}</td><td><button class="sm" onclick="location.hash='#/acc_newpreceipt?id=${o.id}'">إذن إضافة</button></td></tr>`).join('')}
    ${(waitingSo || []).map((o) => `<tr><td>إذن صرف</td><td>${esc(o.number || '—')}</td><td class="num">${esc(o.date || '')}</td><td>${esc(o.party_name || '—')}</td><td class="num">${o.items || (o.lines || []).length || ''}</td><td><button class="sm" onclick="location.hash='#/acc_store_issue?id=${o.id}'">إذن صرف</button></td></tr>`).join('')}
    </tbody></table></div></div>` : '';
  const pendRows = (pend || []).map((r) => `<tr><td><a href="#/acc_note?id=${r.id}">${esc(r.number)}</a></td><td>${esc(r.party_name || '—')}</td><td>${esc(r.invoice_number || '—')}</td><td class="num">${r.issued}</td><td class="num">${r.returned}</td><td class="num" style="color:#b45309;font-weight:600">${r.remaining}</td><td><button class="sm ghost" onclick="location.hash='#/acc_newpreturns'">إنشاء مردود</button></td></tr>`).join('');
  const pendBox = (pend || []).length ? `<div class="card" style="border-right:4px solid #f59e0b;margin-bottom:12px"><h2 style="margin:0 0 4px">⚠ أذون صرف لمورد لم اترحّعتش بالكامل (${pend.length})</h2>
    <p class="muted" style="margin:0 0 8px">الكمية اللي خرجت من المخزن أكبر من الكمية اللي رجعت في المردود — لازم يتعمل لها مردود بنفس الكمية، أو الإذن يتلغي ويتعمل بالكمية الصح.</p>
    <div class="table-wrap"><table class="grid"><thead><tr><th>الإذن</th><th>المورد</th><th>الفاتورة</th><th>المصروف</th><th>المرحّع</th><th>المتبقي</th><th></th></tr></thead><tbody>${pendRows}</tbody></table></div></div>` : '';
  const invState = (d) => d.status === 'void' ? '' : d.invoice_state === 'full' ? '<span class="chip">مفوتر</span>' : d.invoice_state === 'partial' ? '<span class="chip gold">مفوتر جزئي</span>' : '<span class="chip off">غير مفوتر</span>';
  const invFilter = new URLSearchParams(location.hash.split('?')[1] || '').get('inv') || '';
  const shown = list.filter((d) => !invFilter || (invFilter === 'no' ? d.status !== 'void' && d.invoice_state === 'none' : d.invoice_state === invFilter));
  const rows = shown.map((d) => `<tr class="${d.status === 'void' ? 'muted' : ''}" data-inv="${d.invoice_state || ''}"><td>${esc(d.number)}</td><td>${NOTE_KIND[d.kind] || d.kind}</td><td class="num">${d.date}</td><td>${esc(d.party_name || '—')}</td><td>${invState(d)}</td><td>${d.status === 'void' ? 'ملغاة' : ''}</td><td class="num"><button class="sm ghost" onclick="location.hash='#/acc_note?id=${d.id}'">عرض</button></td></tr>`).join('');
  render('acc_notes', `${waitBox}${pendBox}<div class="card"><h2>أذونات المخزن <span style="float:left"><button class="sm" onclick="location.hash='#/acc_newreceipt'">+ إذن إضافة</button><button class="sm" onclick="location.hash='#/acc_newpship'">+ صرف لمورد</button>${isStore ? '' : ` <button class="sm" onclick="location.hash='#/acc_newissue'">+ صرف داخلي</button>`}</span></h2>
    ${isStore ? '<p class="muted">إذن الإضافة هنا للبضاعة التي ترجع من العميل: تختار فاتورة المبيعات والكميات، والبضاعة تدخل المخزن، وبعدها يسجل المحاسب مردود مبيعات.</p>' : ''}
    <p style="display:flex;gap:8px;flex-wrap:wrap">${[['', 'الكل'], ['issue', 'صرف'], ['receipt', 'إضافة']].map(([k, l]) => `<button class="sm ${t === k ? '' : 'ghost'}" onclick="location.hash='#/acc_notes${k ? '?type=' + k : ''}'">${l}</button>`).join('')}
      <span class="muted" style="margin:0 8px">|</span>
      ${[['', 'كل الحالات'], ['no', 'غير مفوتر'], ['partial', 'مفوتر جزئي'], ['full', 'مفوتر']].map(([k, l]) => `<button class="sm ${invFilter === k ? '' : 'ghost'}" onclick="location.hash='#/acc_notes?${t ? 'type=' + t + '&' : ''}inv=${k}'">${l}</button>`).join('')}</p>
    <div class="table-wrap"><table class="grid"><thead><tr><th>الرقم</th><th>النوع</th><th>التاريخ</th><th>الفترة</th><th>الطرف</th><th style="cursor:pointer" title="اضغط للترتيب بالحالة" onclick="sortNotesByInvoice()">الحالة</th><th></th><th></th></tr></thead><tbody>${rows || `<tr><td colspan="6" class="muted">${t === 'issue' ? 'لا توجد أذونات صرف.' : t === 'receipt' ? 'لا توجد أذونات إضافة.' : 'لا توجد أذونات.'}</td></tr>`}</tbody></table></div>
</div>`);
};
VIEWS.acc_newreceipt = async () => {
  state.pullPo = null;
  const isStore = state.me.role === 'storekeeper';
  const [items, whs, pos, saleAll, nextNo] = await Promise.all([
    api('/api/acc/items').catch(() => []),
    api('/api/acc/warehouses'),
    isStore ? Promise.resolve([]) : api('/api/acc/pdocs?kind=po').catch(() => []),
    api('/api/acc/invoices').catch(() => []),
    api('/api/acc/stock-notes/next-no').catch(() => ({ number: '' })),
  ]);
  const saleInvs = (saleAll || []).filter((i) => (i.kind || 'sale') === 'sale' && i.status === 'posted' && i.return_state !== 'full');
  const openPos = (pos || []).filter((p) => p.status === 'open' && p.state !== 'received');
  const it = (items || []).filter((i) => i.active && i.track_stock);
  const unitOf = Object.fromEntries((items || []).map((i) => [i.id, i.unit || '']));
  const codeOf = Object.fromEntries((items || []).map((i) => [i.id, i.code || '']));
  const opts = '<option value="">— اختر الصنف —</option>' + it.map((i) => `<option value="${i.id}">${esc(i.code)} - ${esc(i.name)}</option>`).join('');
  const TYPES = isStore ? [['receipt_customer', 'مردودات مبيعات']]
    : [['receipt_customer', 'مردودات مبيعات'], ['receipt_supplier', 'فاتورة مشتريات'], ['receipt_other', 'أخرى (بدون طرف)']];
  render('acc_notes', `<div class="card">${isStore ? '<style>.no-store{display:none !important}</style>' : ''}<h2>إذن إضافة مخزن</h2><form id="rcpForm">
    <div class="row" style="display:flex;gap:12px;flex-wrap:wrap;align-items:flex-end">
      <label class="f">نوع الإذن<select name="kind">${TYPES.map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></label>
      <label class="f">مسلسل بندي<input id="seqLine" readonly value="1" style="width:90px"></label>
      <label class="f">مسلسل المستند<input id="seqDoc" readonly value="${esc(nextNo.number || '')}" style="width:140px"></label>
      <label class="f">التاريخ<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(todayStr())}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="date" value="${todayStr()}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
      <label class="f">مركز التكلفة<input name="cost_center" placeholder="مركز التكلفة" style="min-width:180px"></label>
      <label class="f">إلى المخزن<select name="warehouse_id" required>${whOptions(whs)}</select></label>
      <label class="f" id="partyWrap" style="min-width:240px">الطرف<select name="party_id" id="partySel"></select></label>
    </div>
    <div class="row" id="srcWrap" style="display:none;margin-top:8px"><label class="f" id="srcLabel" style="min-width:460px">المستند المصدر<select id="srcSel"></select></label></div>
    <div id="srcInfo" class="muted" style="margin:6px 0"></div>
    <div class="table-wrap"><table class="grid doc-lines" id="rcLines"><thead><tr>
      <th style="width:44px">م</th><th style="width:110px">كود الصنف</th><th>الصنف</th><th style="width:80px">الوحدة</th>
      <th style="width:100px">الكمية</th><th class="no-store" style="width:110px">السعر</th><th class="no-store" style="width:120px">الأجمالي</th><th>ملاحظات</th><th style="width:44px"></th>
    </tr></thead><tbody></tbody></table></div>
    <p><button type="button" class="sm ghost" id="addRc">+ بند</button></p>
    <label class="f">ملاحظات المستند<input name="note"></label>
    <div class="actions" style="display:flex;gap:10px"><button type="submit">حفظ</button><button type="button" class="ghost" onclick="location.hash='#/acc_notes'">رجوع</button></div>
  </form></div>`);
  const f = document.getElementById('rcpForm');
  const kindSel = f.querySelector('[name=kind]');
  const partyWrap = document.getElementById('partyWrap');
  const partySel = document.getElementById('partySel');
  const srcWrap = document.getElementById('srcWrap');
  const srcSel = document.getElementById('srcSel');
  const srcInfo = document.getElementById('srcInfo');
  const tbody = document.querySelector('#rcLines tbody');
  const addBtn = document.getElementById('addRc');
  const n2 = (x) => { const s = Number(x || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); return s.startsWith('-') ? '\u200E' + s : s; };
  const renum = () => {
    [...tbody.querySelectorAll('tr')].forEach((tr, i) => { const c = tr.querySelector('.rc-seq'); if (c) c.textContent = i + 1; });
    document.getElementById('seqLine').value = Math.max(1, tbody.querySelectorAll('tr').length);
  };
  const rowTotal = (tr) => {
    const q = Number(tr.querySelector('.rc-qty') ? tr.querySelector('.rc-qty').value : 0) || 0;
    const pr = Number(tr.querySelector('.rc-price') ? tr.querySelector('.rc-price').value : 0) || 0;
    const cell = tr.querySelector('.rc-total'); if (cell) cell.textContent = n2(q * pr);
  };
  const bindRow = (tr) => {
    tr.querySelectorAll('.rc-qty,.rc-price').forEach((el) => { el.oninput = () => rowTotal(tr); });
    const del = tr.querySelector('.rc-del'); if (del) del.onclick = () => { tr.remove(); renum(); };
    const sel = tr.querySelector('.rc-item');
    if (sel) sel.onchange = () => {
      const it0 = it.find((x) => x.id === Number(sel.value));
      tr.querySelector('.rc-code').value = it0 ? (it0.code || '') : '';
      tr.querySelector('.rc-unit').value = it0 ? (it0.unit || '') : '';
      if (it0 && !Number(tr.querySelector('.rc-price').value)) tr.querySelector('.rc-price').value = it0.cost || 0;
      rowTotal(tr);
    };
    rowTotal(tr);
  };
  const addRow = () => {
    const tr = document.createElement('tr');
    tr.innerHTML = `<td class="rc-seq num"></td><td><input class="rc-code" readonly style="width:100px"></td>
      <td><select class="rc-item" style="min-width:230px">${opts}</select></td><td><input class="rc-unit" readonly style="width:70px"></td>
      <td><input class="rc-qty" type="number" step="0.001" min="0" value="1" style="width:90px"></td>
      <td class="no-store"><input class="rc-price" type="number" step="0.01" min="0" style="width:100px"></td>
      <td class="rc-total num no-store">0.00</td><td><input class="rc-note" style="min-width:120px"></td>
      <td><button type="button" class="sm danger rc-del">×</button></td>`;
    tbody.appendChild(tr);
    attachItemPicker(tr.querySelector('.rc-item'), it, {});
    bindRow(tr); renum();
  };
  addBtn.onclick = addRow;
  const isCust = () => kindSel.value === 'receipt_customer';
  const isSup = () => kindSel.value === 'receipt_supplier';
  const drawSrc = () => {
    const pid = partySel.value;
    if (isCust()) {
      const list = saleInvs.filter((i) => !pid || String(i.party_id) === String(pid));
      srcSel.innerHTML = '<option value="">— اختر الفاتورة —</option>' + list.map((i) => `<option value="${i.id}">${esc(i.number)} — ${esc(i.party_name)} — ${n2(i.total)}</option>`).join('');
      if (pid && !list.length) srcInfo.textContent = 'لا توجد لهذا العميل فواتير مبيعات متاحة للرجوع.';
    } else if (isSup()) {
      const list = openPos.filter((p) => !pid || String(p.party_id) === String(pid));
      srcSel.innerHTML = '<option value="">— اختر أمر الشراء —</option>' + list.map((p) => `<option value="po:${p.id}">${esc(p.number)} · ${esc(p.party_name)} · ${n2(p.total)}</option>`).join('');
      if (pid && !list.length) srcInfo.textContent = 'لا توجد لهذا المورد أوامر شراء مفتوحة.';
    } else srcSel.innerHTML = '';
  };
  const fillParty = () => {
    const url = isCust() ? '/api/acc/parties' : '/api/acc/parties?kind=supplier';
    partySel.innerHTML = '<option value="">—</option>';
    if (!isCust() && !isSup()) return;
    api(url).catch(() => []).then((list) => { partySel.innerHTML = '<option value="">—</option>' + (list || []).filter((p) => p.active).map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join(''); drawSrc(); });
  };
  partySel.onchange = () => { srcInfo.textContent = ''; tbody.innerHTML = ''; addRow(); drawSrc(); };
  const syncKind = () => {
    const cust = isCust(), sup = isSup();
    partyWrap.style.display = cust || sup ? '' : 'none';
    srcWrap.style.display = cust || sup ? '' : 'none';
    document.getElementById('srcLabel').firstChild.textContent = cust ? 'فاتورة المبيعات' : 'المستند المصدر';
    srcInfo.textContent = '';
    tbody.innerHTML = ''; addRow();
    addBtn.style.display = sup ? 'none' : '';
    fillParty();
  };
  kindSel.onchange = syncKind;
  srcSel.onchange = async () => {
    tbody.innerHTML = ''; srcInfo.innerHTML = '';
    const v = srcSel.value;
    if (!v) { addRow(); return; }
    if (isCust()) {
      const inv = await api('/api/acc/invoices/' + v);
      const left = inv.lines.filter((l) => l.qty - (l.returned_qty || 0) > 1e-9);
      partySel.value = String(inv.party_id);
      srcInfo.innerHTML = `العميل: <b>${esc(inv.party_name)}</b> — الفاتورة ${esc(inv.number)} بتاريخ ${inv.date} <span class="no-store">— الإجمالي ${n2(inv.total)}</span>`;
      if (!left.length) { srcInfo.innerHTML += ' <span class="neg">— لا توجد كميات متاحة للرجوع.</span>'; return; }
      for (const l of left) {
        const a = Math.round((l.qty - (l.returned_qty || 0)) * 1000) / 1000;
        const pr = l.qty ? l.net / l.qty : 0;
        const tr = document.createElement('tr');
        tr.dataset.lineId = l.id;
        tr.innerHTML = `<td class="rc-seq num"></td><td><input class="rc-code" readonly value="${esc(codeOf[l.item_id] || '')}" style="width:100px"></td>
          <td style="white-space:normal;min-width:220px">${esc(l.description)}</td><td><input class="rc-unit" readonly value="${esc(unitOf[l.item_id] || '')}" style="width:70px"></td>
          <td><input class="rc-qty" type="number" step="0.001" min="0" max="${a}" value="${a}" style="width:90px"></td>
          <td class="no-store"><input class="rc-price" type="number" step="0.01" value="${pr.toFixed(2)}" style="width:100px"></td>
          <td class="rc-total num no-store">0.00</td><td><input class="rc-note" style="min-width:120px"></td>
          <td><button type="button" class="sm danger rc-del">×</button></td>`;
        tbody.appendChild(tr); bindRow(tr);
      }
      renum();
      return;
    }
    const [t, id0] = v.split(':');
    if (t === 'po' && isSup()) {
      const po = await api('/api/acc/pdocs/' + id0);
      const left = po.lines.filter((l) => l.qty - (l.received || 0) > 1e-9);
      partySel.value = String(po.party_id);
      state.pullPo = po.id;
      srcInfo.innerHTML = `مسحوب من <b>${esc(po.number)}</b> — ${esc(po.party_name)} — الكميات المتبقية بس.`;
      if (!left.length) { srcInfo.innerHTML += ' <span class="neg">— هذه الطلبية استُلمت بالكامل.</span>'; return; }
      for (const l of left) {
        const rest = Math.round((l.qty - (l.received || 0)) * 1000) / 1000;
        const tr = document.createElement('tr');
        tr.dataset.pol = l.id;
        tr.innerHTML = `<td class="rc-seq num"></td><td><input class="rc-code" readonly value="${esc(codeOf[l.item_id] || '')}" style="width:100px"></td>
          <td style="white-space:normal;min-width:220px">${esc(l.description)}</td><td><input class="rc-unit" readonly value="${esc(unitOf[l.item_id] || '')}" style="width:70px"></td>
          <td><input class="rc-qty" type="number" step="0.001" min="0" max="${rest}" value="${rest}" style="width:90px"></td>
          <td class="no-store"><input class="rc-price" type="number" step="0.01" value="${Number(l.price || 0).toFixed(2)}" style="width:100px"></td>
          <td class="rc-total num no-store">0.00</td><td><input class="rc-note" style="min-width:120px"></td>
          <td><button type="button" class="sm danger rc-del">×</button></td>`;
        tbody.appendChild(tr); bindRow(tr);
      }
      renum();
      return;
    }
    addRow();
  };
  syncKind();
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    const fd = new FormData(ev.target);
    const rows = [...tbody.querySelectorAll('tr')];
    const cost_center = String(fd.get('cost_center') || '').trim();
    const whId = Number(fd.get('warehouse_id'));
    const date = fd.get('date');
    if (!rows.length) return toast('أضف بندًا', true);
    if (isCust()) {
      if (!srcSel.value) return toast('اختار فاتورة المبيعات', true);
      const lines = rows.map((tr) => ({ line_id: Number(tr.dataset.lineId), qty: Number(tr.querySelector('.rc-qty').value), note: tr.querySelector('.rc-note').value })).filter((l) => l.qty > 0);
      if (!lines.length) return toast('اكتب الكمية الراجعة', true);
      try {
        const r = await api('/api/acc/returns/note', 'POST', { invoice_id: Number(srcSel.value), warehouse_id: whId, date, cost_center, lines });
        toast('تم إذن الإضافة ' + r.note_number + ' — مستني المحاسب يعمل المردود');
        location.hash = '#/acc_note?id=' + r.note_id;
      } catch (e) { toast(e.message, true); }
      return;
    }
    if (isSup()) {
      if (!srcSel.value) return toast('اختار المستند المصدر', true);
      const [t, id0] = srcSel.value.split(':');
      const lines = rows.map((tr) => ({ po_line_id: Number(tr.dataset.pol), qty: Number(tr.querySelector('.rc-qty').value), note: tr.querySelector('.rc-note').value })).filter((l) => l.qty > 0);
      if (!lines.length) return toast('أضف بندًا', true);
      try { const r = await api('/api/acc/receipts', 'POST', { kind: 'receipt_supplier', po_id: Number(id0), party_id: partySel.value ? Number(partySel.value) : null, warehouse_id: whId, date, cost_center, note: fd.get('note'), lines }); toast('تم ' + r.number); location.hash = '#/acc_note?id=' + r.id; }
      catch (e) { toast(e.message, true); }
      return;
    }
    const lines = rows.map((tr) => ({ item_id: Number(tr.querySelector('.rc-item').value), qty: Number(tr.querySelector('.rc-qty').value), unit_cost: tr.querySelector('.rc-price').value, note: tr.querySelector('.rc-note').value })).filter((l) => l.qty > 0);
    if (!lines.length) return toast('أضف بندًا', true);
    if (lines.some((l) => !l.item_id)) return toast('اختار الصنف في كل بند (اكتب اسمه واختاره من القايمة)', true);
    try { const r = await api('/api/acc/receipts', 'POST', { kind: 'receipt_other', party_id: null, warehouse_id: whId, date, cost_center, note: fd.get('note'), lines }); toast('تم ' + r.number); location.hash = '#/acc_note?id=' + r.id; }
    catch (e) { toast(e.message, true); }
  };
};
// ---------- تالف / عجز ----------
const WO_ST = { posted: 'مرحّل', pending: 'في انتظار اعتماد المدير', rejected: 'مرفوض', void: 'ملغى' };
VIEWS.acc_writeoffs = async () => {
  const list = await api('/api/acc/writeoffs');
  const rows = list.map((w) => `<tr class="${w.status === 'void' || w.status === 'rejected' ? 'muted' : ''}"><td>${esc(w.number)}</td><td class="num">${w.date}</td><td>${esc(w.reason_label)}</td><td class="num">${n2(w.total_cost)}</td><td>${WO_ST[w.status] || w.status}</td><td><button class="sm ghost" onclick="location.hash='#/acc_wo?id=${w.id}'">عرض</button></td></tr>`).join('');
  render('acc_writeoffs', `<div class="card"><h2>تالف وعجز مخزون <span style="float:left"><button class="sm" onclick="location.hash='#/acc_newwo'">+ تسجيل</button></span></h2>
    <div class="table-wrap"><table class="grid"><thead><tr><th>الرقم</th><th>التاريخ</th><th>السبب</th><th>التكلفة</th><th>الحالة</th><th></th></tr></thead><tbody>${rows || '<tr><td colspan="6" class="muted">لا يوجد.</td></tr>'}</tbody></table></div></div>`);
};
VIEWS.acc_newwo = async () => {
  const [items, whs] = await Promise.all([api('/api/acc/items'), api('/api/acc/warehouses')]);
  const it = items.filter((i) => i.active && i.track_stock);
  const opts = '<option value="">— اختر الصنف —</option>' + it.map((i) => `<option value="${i.id}">${esc(i.code)} - ${esc(i.name)}</option>`).join('');
  render('acc_writeoffs', `<div class="card"><h2>تسجيل تالف / عجز</h2><form id="woForm">
    <label class="f">السبب (إجباري)<select name="reason" required><option value="">— اختر —</option><option value="natural">هالك طبيعي (فاقد عادي)</option><option value="abnormal">تالف / خسارة غير عادية (كسر، حريق، سوء تخزين)</option><option value="count">عجز جرد (فرق عدّ)</option></select></label>
    <div class="row" style="display:flex;gap:10px;flex-wrap:wrap"><label class="f">المخزن<select name="warehouse_id" required>${whOptions(whs)}</select></label><label class="f">التاريخ<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(todayStr())}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="date" value="${todayStr()}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label></div>
    <div class="table-wrap"><table class="grid doc-lines" id="woLines"><thead><tr><th>الصنف</th><th>الكمية</th><th></th></tr></thead><tbody></tbody></table></div>
    <p><button type="button" class="sm ghost" id="addWo">+ بند</button></p>
    <label class="f">تفاصيل السبب (إيه اللي حصل؟)<input name="note" required></label>
    <p class="muted">بيخصم المخزون بمتوسط التكلفة. هالك طبيعي ← 5202، تالف غير عادي ← 5203، عجز جرد ← 5201. التالف غير العادي لو تكلفته فوق 1,000 جنيه بيستنى اعتماد المدير ومبيأثرش على المخزون قبله.</p>
    <div class="actions" style="display:flex;gap:10px"><button type="submit">حفظ</button><button type="button" class="ghost" onclick="location.hash='#/acc_writeoffs'">رجوع</button></div></form></div>`);
  const add = () => { const tr = document.createElement('tr'); tr.innerHTML = `<td><select class="wo-item">${opts}</select></td><td><input class="wo-qty" type="number" step="0.001" min="0" value="1" style="width:80px"></td><td><button type="button" class="sm danger" onclick="this.closest('tr').remove()">×</button></td>`; document.querySelector('#woLines tbody').appendChild(tr); attachItemPicker(tr.querySelector('.wo-item'), items, {}); };
  add(); document.getElementById('addWo').onclick = add;
  document.getElementById('woForm').onsubmit = async (ev) => {
    ev.preventDefault();
    const fd = new FormData(ev.target);
    const lines = [...document.querySelectorAll('#woLines tbody tr')].map((tr) => ({ item_id: Number(tr.querySelector('.wo-item').value), qty: Number(tr.querySelector('.wo-qty').value) })).filter((l) => l.qty > 0);
    if (!lines.length) return toast('أضف بندًا', true);
    if (lines.some((l) => !l.item_id)) return toast('اختار الصنف في كل بند', true);
    try { const r = await api('/api/acc/writeoffs', 'POST', { reason: fd.get('reason'), warehouse_id: Number(fd.get('warehouse_id')), date: fd.get('date'), note: fd.get('note'), lines }); toast(r.status === 'pending' ? 'اتسجل وفي انتظار اعتماد المدير: ' + r.number : 'تم ' + r.number); location.hash = '#/acc_wo?id=' + r.id; } catch (e) { toast(e.message, true); }
  };
};
VIEWS.acc_wo = async () => {
  const id = docGuard('#/acc_writeoffs', 'إذن إهلاك', 'افتح الإذن من قايمة الإهلاك.');
  if (!id) return;
  const w = await api('/api/acc/writeoffs/' + id);
  const isAdmin = state.me.role === 'admin';
  const rows = w.lines.map((l, i) => `<tr><td class="num">${i + 1}</td><td>${esc(l.item_code || '')}</td><td>${esc(l.description)}</td><td class="num">${l.qty}</td><td class="num">${l.unit_cost != null ? n2(l.unit_cost) : '—'}</td></tr>`).join('');
  render('acc_writeoffs', `<div class="no-print docbar"><button class="sm ghost" onclick="location.hash='#/acc_writeoffs'">رجوع</button>
    ${w.status === 'pending' && isAdmin ? `<button class="sm" onclick="woAct(${w.id},'approve')">اعتماد</button><button class="sm danger" onclick="woAct(${w.id},'reject')">رفض</button>` : ''}
    ${w.status === 'posted' && isAdmin ? `<button class="sm danger" onclick="woAct(${w.id},'void')">إلغاء</button>` : ''}</div>
    <div class="card"><h2>${esc(w.number)} · ${esc(w.reason_label)}</h2>
      <p><b>الحالة:</b> ${WO_ST[w.status] || w.status}${w.status === 'pending' ? ` (تكلفة تقديرية ${n2(w.total_cost)} أكبر من ${n2(w.limit)})` : ''}<br><b>التاريخ:</b> ${w.date} · <b>المخزن:</b> ${esc(w.warehouse_name || '')}<br><b>السبب:</b> ${esc(w.note)}<br><b>سجّله:</b> ${esc(w.created_by || '')}${w.decided_by ? '<br><b>القرار:</b> ' + esc(w.decided_by) : ''}</p>
      <div class="table-wrap"><table class="grid"><thead><tr><th>#</th><th>الكود</th><th>الصنف</th><th>الكمية</th><th>تكلفة الوحدة</th></tr></thead><tbody>${rows}</tbody></table></div>
      <p><b>إجمالي التكلفة: ${n2(w.total_cost)}</b></p></div>`);
};
window.woAct = async (id, act) => {
  if (!await appConfirm(act === 'approve' ? 'اعتماد وترحيل؟' : act === 'reject' ? 'رفض الطلب؟' : 'إلغاء وعكس القيد؟')) return;
  try { await api('/api/acc/writeoffs/' + id + '/' + act, 'POST', {}); toast('تم'); router(); } catch (e) { toast(e.message, true); }
};
VIEWS.acc_newissue = async () => {
  const [items, whs, projects] = await Promise.all([api('/api/acc/items'), api('/api/acc/warehouses'), api('/api/acc/projects').catch(() => [])]);
  const it = items.filter((i) => i.active && i.track_stock);
  const opts = '<option value="">— اختر الصنف —</option>' + it.map((i) => `<option value="${i.id}">${esc(i.code)} - ${esc(i.name)}</option>`).join('');
  render('acc_notes', `<div class="card"><h2>إذن صرف داخلي (مصروف)</h2><form id="isForm">
    <div class="row" style="display:flex;gap:10px;flex-wrap:wrap">
    <label class="f">المخزن<select name="warehouse_id" required>${whOptions(whs)}</select></label>
    <label class="f">المشروع (اختياري — التكلفة تروح على المشروع والبند)<select name="project_id" id="isProject"><option value="">— بدون مشروع —</option>${(projects || []).map((p) => `<option value="${p.id}">${esc(p.code || '')} — ${esc(p.name || '')}</option>`).join('')}</select></label>
    <label class="f">التاريخ<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(todayStr())}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="date" value="${todayStr()}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label></div>
    <div class="table-wrap"><table class="grid doc-lines" id="isLines"><thead><tr><th>الصنف</th><th>الكمية</th><th>بند المقايسة</th><th></th></tr></thead><tbody></tbody></table></div>
    <p><button type="button" class="sm ghost" id="addIs">+ بند</button></p>
    <label class="f">سبب الصرف / الجهة (إجباري)<input name="note" required></label>
    <label class="f">المستلم<input name="received_by"></label>
    <p class="muted">الصرف الداخلي بيتحسب مصروف دايمًا: بيخصم المخزون بتكلفة المتوسط ويقيّد مدين «مصروفات ومشتريات أخرى» (6199).</p>
    <div class="actions" style="display:flex;gap:10px"><button type="submit">حفظ الإذن</button><button type="button" class="ghost" onclick="location.hash='#/acc_notes'">رجوع</button></div></form></div>`);
  let boqItems = [];
  const boqOptsHtml = () => '<option value="">— بدون بند —</option>' + boqItems.map((x) => `<option value="${x.id}">${esc(x.code || '')} — ${esc(x.name || '')}</option>`).join('');
  const loadBoqForIssue = async () => {
    const pid = Number(document.getElementById('isProject').value) || 0;
    boqItems = pid ? (((await api('/api/acc/projects/' + pid).catch(() => null)) || {}).items || []) : [];
    document.querySelectorAll('.is-boq').forEach((sel) => { sel.innerHTML = boqOptsHtml(); });
  };
  const add = () => { const tr = document.createElement('tr'); tr.innerHTML = `<td><select class="is-item">${opts}</select></td><td><input class="is-qty" type="number" step="0.001" min="0" value="1" style="width:80px"></td><td><select class="is-boq">${boqOptsHtml()}</select></td><td><button type="button" class="sm ghost" onclick="this.closest('tr').remove()">×</button></td>`; document.querySelector('#isLines tbody').appendChild(tr); };
  document.getElementById('isProject').onchange = loadBoqForIssue;
  add(); document.getElementById('addIs').onclick = add;
  document.getElementById('isForm').onsubmit = async (ev) => {
    ev.preventDefault();
    const fd = new FormData(ev.target);
    const lines = [...document.querySelectorAll('#isLines tbody tr')].map((tr) => ({ item_id: Number(tr.querySelector('.is-item').value), qty: Number(tr.querySelector('.is-qty').value), project_item_id: Number((tr.querySelector('.is-boq') || {}).value) || null })).filter((l) => l.qty > 0);
    if (!lines.length) return toast('أضف بندًا', true);
    if (lines.some((l) => !l.item_id)) return toast('اختار الصنف في كل بند', true);
    try { const r = await api('/api/acc/internal-issues', 'POST', { warehouse_id: Number(fd.get('warehouse_id')), project_id: Number(fd.get('project_id')) || null, date: fd.get('date'), note: fd.get('note'), received_by: fd.get('received_by'), lines }); toast('تم ' + r.number); location.hash = '#/acc_note?id=' + r.id; } catch (e) { toast(e.message, true); }
  };
};
VIEWS.acc_newpship = async () => {
  const [items, whs, invAll, nextNo, sups] = await Promise.all([
    api('/api/acc/items').catch(() => []),
    api('/api/acc/warehouses'),
    api('/api/acc/invoices?kind=purchase').catch(() => []),
    api('/api/acc/stock-notes/next-no?kind=issue').catch(() => ({ number: '' })),
    api('/api/acc/parties?kind=supplier&supplier_type=trade').catch(() => []),
  ]);
  const codeOf = Object.fromEntries((items || []).map((i) => [i.id, i.code || '']));
  const unitOf = Object.fromEntries((items || []).map((i) => [i.id, i.unit || '']));
  const pinvs = (invAll || []).filter((i) => i.kind === 'purchase' && i.status === 'posted' && i.return_state !== 'full');
  render('acc_notes', `<div class="card"><h2>إذن صرف للمورد (مردودات مشتريات)</h2><form id="psForm">
    <div class="row" style="display:flex;gap:12px;flex-wrap:wrap;align-items:flex-end">
      <label class="f">نوع الإذن<input readonly value="مردودات مشتريات"></label>
      <label class="f">مسلسل المستند<input id="psSeq" readonly value="${esc(nextNo.number || '')}" style="width:150px"></label>
      <label class="f">التاريخ<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(todayStr())}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="date" value="${todayStr()}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
      <label class="f">من المخزن<select name="warehouse_id" required>${whOptions(whs)}</select></label>
      <label class="f" style="min-width:280px">المورد<select id="psParty"><option value="">— اختر المورد —</option>${(sups || []).map((x) => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select></label>
      <label class="f" style="min-width:320px">فاتورة المشتريات<select id="psInv" disabled><option value="">— اختر المورد الأول —</option></select></label>
      <label class="f"><button type="button" class="sm ghost" id="psPull">سحب البنود</button></label>
    </div>
    <div id="psInfo" class="muted" style="margin:6px 0"></div>
    <div class="table-wrap"><table class="grid doc-lines" id="psLines"><thead><tr>
      <th style="width:44px">م</th><th style="width:110px">كود الصنف</th><th>الصنف</th><th style="width:80px">الوحدة</th><th style="width:100px">الكمية</th><th>ملاحظات</th><th style="width:44px"></th>
    </tr></thead><tbody></tbody></table></div>
    <label class="f">ملاحظات المستند<input name="note"></label>
    <p class="muted">إذن مخزني بالكميات بس، من غير أي سعر أو تكلفة. المحاسب بيسحب منه مردود المشتريات بعد كده.</p>
    <div class="actions" style="display:flex;gap:10px"><button type="submit">حفظ</button><button type="button" class="ghost" onclick="location.hash='#/acc_notes'">رجوع</button></div>
  </form></div>`);
  const f = document.getElementById('psForm');
  const tbody = document.querySelector('#psLines tbody');
  const invSel = document.getElementById('psInv');
  const info = document.getElementById('psInfo');
  let lines = [];
  const draw = () => {
    tbody.innerHTML = lines.map((l, i) => `<tr data-i="${i}"><td class="num">${i + 1}</td><td><input readonly value="${esc(l.code)}" style="width:100px"></td>
      <td style="white-space:normal;min-width:220px">${esc(l.desc)}</td><td><input readonly value="${esc(l.unit)}" style="width:70px"></td>
      <td><input class="ps-qty" type="number" step="0.001" min="0" max="${l.max}" value="${l.qty}" style="width:90px"></td>
      <td><input class="ps-note" style="min-width:140px"></td>
      <td><button type="button" class="sm danger ps-del" title="شيل البند من الإذن">×</button></td></tr>`).join('');
    tbody.querySelectorAll('tr[data-i]').forEach((tr) => {
      const i = Number(tr.dataset.i);
      tr.querySelector('.ps-qty').oninput = (e) => { lines[i].qty = Number(e.target.value) || 0; };
      tr.querySelector('.ps-note').oninput = (e) => { lines[i].note = e.target.value; };
      tr.querySelector('.ps-del').onclick = () => { lines.splice(i, 1); draw(); }; // بيشيل السطر من الإذن بس، الفاتورة الأصلية ما تتلمسش
    });
  };
  const partySel = document.getElementById('psParty');
  const fillInv = () => {
    const pid = Number(partySel.value) || 0;
    const list = pid ? pinvs.filter((i) => Number(i.party_id) === pid) : [];
    invSel.innerHTML = '<option value="">' + (pid ? (list.length ? '— اختر الفاتورة —' : 'لا توجد فواتير لهذا المورد فيها كميات للرد') : '— اختر المورد الأول —') + '</option>' + list.map((i) => `<option value="${i.id}">${esc(i.number)} — ${esc(i.date)}</option>`).join('');
    invSel.disabled = !pid || !list.length;
    lines = []; draw(); info.innerHTML = '';
  };
  partySel.onchange = fillInv;
  invSel.onchange = () => { lines = []; draw(); info.innerHTML = ''; };
  document.getElementById('psPull').onclick = async () => {
    if (!partySel.value) return toast('اختار المورد الأول', true);
    if (!invSel.value) return toast('اختار فاتورة المشتريات', true);
    const inv = await api('/api/acc/invoices/' + invSel.value);
    info.innerHTML = `المورد: <b>${esc(inv.party_name)}</b> — الفاتورة ${esc(inv.number)} بتاريخ ${inv.date}`;
    lines = inv.lines.filter((l) => l.qty - (l.returned_qty || 0) > 1e-9).map((l) => {
      const left = Math.round((l.qty - (l.returned_qty || 0)) * 1000) / 1000;
      return { line_id: l.id, code: codeOf[l.item_id] || '', desc: l.description, unit: unitOf[l.item_id] || '', qty: left, max: left, note: '' };
    });
    if (!lines.length) info.innerHTML += ' <span class="neg">— لا توجد كميات متاحة للصرف.</span>';
    draw();
  };
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    if (!invSel.value) return toast('اختار فاتورة المشتريات', true);
    if (lines.some((l) => !(Number(l.qty) > 0))) {
      const bad = lines.find((l) => !(Number(l.qty) > 0));
      return toast('البند «' + bad.desc + '» كميته صفر — احذفه من الإذن بالزر × لو مش راجع منه حاجة', true);
    }
    const rows = lines.filter((l) => Number(l.qty) > 0);
    if (!rows.length) return toast('لا توجد كميات', true);
    try {
      const r = await api('/api/acc/preturns/note', 'POST', { invoice_id: Number(invSel.value), warehouse_id: Number(f.warehouse_id.value), date: f.date.value, cost_center: '', note: f.note.value, lines: rows.map((l) => ({ line_id: l.line_id, qty: Number(l.qty), note: l.note })) });
      toast('تم ' + r.note_number + ' — المحاسب بيسحب منه مردود المشتريات');
      location.hash = '#/acc_note?id=' + r.note_id;
    } catch (e) { toast(e.message, true); }
  };
};
// تصدير إذن المخزن CSV بالكميات بس — من غير أي أسعار
window.exportNoteCsv = async (id) => {
  try {
    const d = await api('/api/acc/deliveries/' + id);
    const q = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const lines = [['رقم الإذن', 'التاريخ', 'النوع', 'الطرف', 'المخزن', 'الكود', 'الصنف', 'الوحدة', 'الكمية']];
    for (const l of (d.lines || [])) lines.push([d.number, d.date, d.kind === 'receipt_supplier' ? 'إذن إضافة' : d.kind === 'issue_customer' ? 'إذن صرف' : d.kind, d.party_name || '', d.warehouse_name || '', l.item_code || '', l.description || '', l.unit || '', l.qty]);
    const csv = '\ufeff' + lines.map((r) => r.map(q).join(',')).join('\r\n');
    const a = document.createElement('a');
    a.href = 'data:text/csv;charset=utf-8,' + encodeURIComponent(csv);
    a.download = 'note-' + (d.number || id) + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
    toast('اتصدّر بالكميات بس');
  } catch (e) { toast(e.message, true); }
};

window.sortNotesByInvoice = () => {
  const tb = document.querySelector('table.grid tbody');
  if (!tb) return;
  const asc = tb.dataset.invSort !== 'asc';
  tb.dataset.invSort = asc ? 'asc' : 'desc';
  const rank = { none: 0, partial: 1, full: 2, '': 3 };
  [...tb.querySelectorAll('tr')].sort((a, b) => (rank[a.dataset.inv || ''] ?? 3) - (rank[b.dataset.inv || ''] ?? 3) || (asc ? 1 : -1) * a.dataset.inv.localeCompare(b.dataset.inv))
    .forEach((r) => tb.appendChild(r));
};

VIEWS.acc_note = async () => {
  const id = docGuard('#/acc_notes', 'إذن صرف/إضافة', 'افتح الإذن من قايمة الأذون.');
  if (!id) return;
  const d = await api('/api/acc/deliveries/' + id);
  if (!state.settings.company_name) state.settings = await api('/api/settings');
  const issue = d.kind.startsWith('issue');
  let chainHtml = '';
  if (d.ref_invoice_id) {
    try {
      const iv = await api('/api/acc/invoices/' + d.ref_invoice_id);
      const ch = iv.chain || [];
      if (ch.length) chainHtml = `<p class="no-print" style="background:#f1f5f9;padding:8px 12px;border-radius:8px"><b>سلسلة المستندات:</b> ${ch.map((c, i) => `${i ? ' <span class="muted">←</span> ' : ''}<a href="#/${c.page}?id=${c.id}" title="${esc(c.label)}">${esc(c.number)}</a>`).join('')}</p>`;
    } catch (e) {}
  }
  const noteAssets = (d.assets || []).length ? `<p class="no-print" style="background:#f1f5f9;padding:8px 12px;border-radius:8px"><b>بطاقة الأصل:</b> ${d.assets.map((a) => `<a href="#/acc_asset?id=${a.id}">${esc(a.code)} — ${esc(a.full_name || a.name)}</a>`).join('، ')}</p>` : '';
  const rows = d.lines.map((l, i) => `<tr><td class="num">${i + 1}</td><td>${esc(l.item_code || '')}</td><td>${esc(l.description)}</td><td class="num">${l.qty} ${esc(l.unit || '')}</td><td>${esc(l.note || '')}</td></tr>`).join('');
  // إذن أصل ثابت مالوش مخزن بضاعة: مكانه «مخزن أصول ثابتة» (نفس مكان بطاقة الأصل) — بنطبعه بدل ما يطلع فاضي
  const noteWhName = d.warehouse_name || ((d.assets || []).length ? 'مخزن أصول ثابتة' : '');
  // ورقة الطباعة: نفس شكل عرض سعر المورد بالظبط — الترويسة والمستند والبيانات والجدول والتوقيعات والفوتر
  const notePartyLabel = issue ? (d.kind === 'issue_supplier' ? 'المورد' : 'العميل') : (d.kind === 'receipt_customer' ? 'العميل' : 'المورد');
  const noteSheet = '<div class="card print-area">' + sheetDoc({
    title: NOTE_KIND[d.kind] + (d.status === 'void' ? ' (ملغاة)' : ''),
    docNo: d.number, date: d.date,
    statusText: d.status === 'void' ? 'ملغاة' : ((d.invoices || []).some((v) => v.status === 'posted') ? 'مفوتر' : (d.status === 'posted' ? 'مرحّلة' : 'مسودة')),
    partyLabel: notePartyLabel,
    party: d.party_name ? { name: d.party_name, phone: d.party_phone, address: d.party_address } : null,
    showCode: true, qtyOnly: true,
    lines: d.lines.map((l) => ({ code: l.item_code || '', desc: l.description, unit: l.unit, qty: l.qty, note: l.note || '' })),
    notes: [
      noteWhName ? 'المخزن: ' + noteWhName : '',
      d.cost_center ? 'مركز التكلفة: ' + d.cost_center : '',
      d.ref_invoice_number ? 'الفاتورة الأصلية: ' + d.ref_invoice_number : '',
      (d.po && d.po.number) ? 'من الطلبية: ' + d.po.number : '',
      d.order_number ? 'من الطلبية: ' + d.order_number : '',
      d.received_by ? 'المستلم: ' + d.received_by : '',
      d.note ? 'ملاحظة: ' + d.note : '',
      'إذن مخزني بالكميات بس — من غير أسعار؛ الأسعار في ' + (d.kind === 'receipt_supplier' ? 'فاتورة الشراء.' : d.kind === 'issue_customer' ? 'فاتورة البيع.' : d.kind === 'receipt_customer' ? 'فاتورة البيع أو الإشعار الدائن.' : 'المستند المالي.')
    ],
    warn: (d.kind === 'receipt_customer' && d.status === 'posted' && !(d.returns || []).some((k) => k.status === 'posted'))
      ? 'البضاعة رجعت المخزن ومحاسبتها لم اتسجلتش: لازم يتعمل «مردود مبيعات»' + (d.ref_invoice_number ? ' على ' + d.ref_invoice_number : '') + ' عشان الإيراد والضريبة وذمة العميل تتظبط.'
      : '',
    sigs: ['اعتماد', 'أمين المخزن', issue ? 'المستلم' : (d.kind === 'receipt_customer' ? 'العميل' : 'المورّد')]
  }) + '</div>';
  render('acc_notes', `<div class="no-print docbar"><button class="sm ghost" onclick="location.hash='#/acc_notes'">رجوع</button><button class="sm" onclick="window.print()">طباعة</button><button class="sm ghost" onclick="exportNoteCsv(${d.id})">تصدير CSV</button>
    ${d.kind === 'receipt_supplier' && d.status === 'posted' && d.party_id && canAct('invoice_from_note_po') ? `<button class="sm" onclick="location.hash='#/acc_newpurchase?party_id=${d.party_id}&delivery_id=${d.id}&warehouse_id=${d.warehouse_id || ''}'">فاتورة شراء من الإذن</button>` : ''}
    ${canVoidNote(d) ? `<button class="sm danger" onclick="voidNote(${d.id})">إلغاء الإذن</button>` : ''}</div>
    <div class="card no-print"><div class="sheet"><h2 class="sheet-vt">${NOTE_KIND[d.kind]} ${d.status === 'void' ? '(ملغاة)' : ''}</h2>
      <p style="text-align:center"><b>${esc(state.settings.company_name || '')}</b></p>
      ${chainHtml}
      ${d.po ? `<p class="no-print" style="background:#f1f5f9;padding:8px 12px;border-radius:8px"><b>حالة السلسلة:</b> ${d.quote ? 'العرض <a href="#/acc_pquote?id=' + d.quote.id + '">' + esc(d.quote.number) + '</a> معتمد ← ' : ''}الطلبية <a href="#/acc_porder?id=${d.po.id}">${esc(d.po.number)}</a> معتمدة ← هذا الإذن مسحوب من الطلبية${(d.invoices || []).filter((v) => v.status === 'posted').length ? ' ← الفاتورة ' + d.invoices.filter((v) => v.status === 'posted').map((v) => '<a href="#/acc_invoice?id=' + v.id + '">' + esc(v.number) + '</a>').join('، ') + ' مسحوبة من الإذن' : ' ← لم تُفوتر'}</p>` : d.order ? `<p class="no-print" style="background:#f1f5f9;padding:8px 12px;border-radius:8px"><b>سلسلة البيع:</b>${d.order_quote ? ' عرض السعر <a href="#/acc_cquote?id=' + d.order_quote.id + '">' + esc(d.order_quote.number) + '</a> ←' : ''} الطلبية <a href="#/acc_order?id=${d.order.id}">${esc(d.order.number)}</a> ← هذا الإذن${(d.invoices || []).filter((v) => v.status === 'posted').length ? ' ← الفاتورة ' + d.invoices.filter((v) => v.status === 'posted').map((v) => '<a href="#/acc_invoice?id=' + v.id + '">' + esc(v.number) + '</a>').join('، ') : ' ← لم تُفوتر'}</p>` : ((d.invoices || []).length ? `<p class="no-print"><b>الفاتورة:</b> ${d.invoices.map((v) => '<a href="#/acc_invoice?id=' + v.id + '">' + esc(v.number) + '</a>').join('، ')}</p>` : '')}
      ${noteAssets}
      <p><b>رقم:</b> ${esc(d.number)} &nbsp; <b>التاريخ:</b> ${d.date} &nbsp; <b>المخزن:</b> ${esc(noteWhName)}${d.cost_center ? ` &nbsp; <b>مركز التكلفة:</b> ${esc(d.cost_center)}` : ''}<br>
      ${d.party_name ? `<b>${issue ? (d.kind === 'issue_supplier' ? 'المورد' : 'العميل') : (d.kind === 'receipt_customer' ? 'العميل' : 'المورد')}:</b> ${esc(d.party_name)}<br>` : ''}${d.ref_invoice_number ? `<b>الفاتورة الأصلية:</b> ${state.me.role === 'storekeeper' ? esc(d.ref_invoice_number) : `<a href="#/acc_invoice?id=${d.ref_invoice_id}">${esc(d.ref_invoice_number)}</a>`}<br>` : ''}${(d.returns || []).length ? `<b>المردود:</b> ${state.me.role === 'storekeeper' ? 'اتعمل عليه مردود مبيعات' : d.returns.map((k) => `<a href="#/acc_invoice?id=${k.id}">${esc(k.number)}</a>`).join('، ')}<br>` : ''}${d.order_number ? '<b>الطلبية:</b> ' + esc(d.order_number) + '<br>' : ''}${d.note ? esc(d.note) : ''}</p>
      <div class="table-wrap"><table class="grid"><thead><tr><th>#</th><th>الكود</th><th>البيان</th><th>الكمية</th><th>ملاحظات</th></tr></thead><tbody>${rows}</tbody></table></div>
      <div style="display:flex;justify-content:space-between;margin-top:40px"><div>أمين المخزن: ______________</div><div>${issue ? 'المستلم' : (d.kind === 'receipt_customer' ? 'العميل' : 'المورّد')}: ${esc(d.received_by || '')} ______________</div></div>
      <p class="muted">إذن مخزني بدون أسعار.</p></div></div>` + noteSheet);
  jeAttach('delivery', id); docAttach('delivery', id);
};
// المخزنجي يلغي إذن الإضافة (رجوع بضاعة) طول ما مفيش مردود اتعمل منه. المدير والمحاسب: إلغاء الإذن بيلغي المردود المرتبط معاه
function canVoidNote(d) {
  if (d.status !== 'posted') return false;
  const isAcc = ['admin', 'accountant'].includes(state.me.role);
  // المخزنجي بيلغي إذن الإضافة (رجوع بضاعة) بس، وطول ما مفيش مردود اتعمل منه
  if (!isAcc) return d.kind === 'receipt_customer' && !(d.returns || []).length;
  // المحاسب والمدير: أي إذن مرحّل — والبرنامج بيرفض لوحده لو الإذن اتفوتر أو عليه مردود
  if (d.kind === 'receipt_customer' || d.kind === 'issue_supplier') return !(d.returns || []).length;
  return true;
}
async function voidNote(id) {
  if (!await appConfirm('إلغاء الإذن؟ البضاعة هترجع للمخزن، والقيد هيتعكس بقيد عكسي (مش بيتشال)، والإذن هيفضل ظاهر بحالة «ملغاة».')) return;
  try { await api('/api/acc/deliveries/' + id + '/void', 'POST'); toast('تم الإلغاء'); router(); } catch (e) { toast(e.message, true); }
}

// ---------- فواتير الشراء ----------
VIEWS.acc_purchases = async () => {
  const month = new URLSearchParams(location.hash.split('?')[1] || '').get('month') || '';
  const q = month ? `&from=${month}-01&to=${month}-31` : '';
  const allPur = await api('/api/acc/invoices?kind=purchase' + q);
  // مردودات المشتريات ليها شاشتها لوحدها
  const list = allPur.filter((i) => (i.kind || 'sale') !== 'preturn');
  const live = list.filter((i) => i.status === 'posted');
  const rows = list.map((i) => `<tr class="${i.status === 'void' ? 'muted' : ''}"><td>${esc(i.number)}${KIND_TAG[i.kind] ? ` <small class="muted">${KIND_TAG[i.kind]}</small>` : ''}</td><td class="num">${i.date}</td><td>${esc(i.party_name)}</td><td>${esc(i.branch_name || '—')}</td><td class="num">${n2(i.subtotal)}</td><td class="num">${Number(i.discount_total) ? n2(i.discount_total) : '—'}</td><td class="num">${n2(i.vat_total)}</td><td class="num"><b>${n2(i.total)}</b></td><td class="num ${i.remaining > 0 ? 'neg' : ''}">${n2(i.remaining)}</td><td>${i.status === 'void' ? 'ملغاة' : ''}</td><td class="num"><button class="sm ghost" onclick="location.hash='#/acc_invoice?id=${i.id}'">عرض</button></td></tr>`).join('');
  render('acc_purchases', `<div class="card"><h2>فواتير الشراء <span style="float:left"><button class="sm" onclick="location.hash='#/acc_newpurchase'">+ فاتورة شراء</button></span></h2>
    <div class="no-print" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px"><button class="sm ghost" onclick="location.hash='#/acc_rep_purchases'">📊 تقرير المشتريات</button><button class="sm ghost" onclick="location.hash='#/acc_rep_preturns'">↩ تقرير مردودات المشتريات</button><button class="sm ghost" onclick="location.hash='#/acc_rep_pnotes'">📝 إشعارات المشتريات</button></div>
    <form class="row no-print" onsubmit="event.preventDefault();location.hash='#/acc_purchases'+(this.month.value?'?month='+this.month.value:'')">
      <label class="f">الشهر<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="شهر/سنة" value="${moyOf(month)}" onchange="dtmSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="month" name="month" value="${month}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtmOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label><button type="submit" class="ghost">عرض</button>
    </form>
    <div class="kpis small"><div class="kpi accent"><div class="kn">${n2(live.reduce((t, i) => t + i.total, 0))}</div><div class="kl">إجمالي المشتريات</div></div><div class="kpi"><div class="kn">${n2(live.reduce((t, i) => t + i.remaining, 0))}</div><div class="kl">مستحق للموردين</div></div></div>
    <div class="table-wrap"><table class="grid"><thead><tr><th>الرقم</th><th>التاريخ</th><th>المورد</th><th>الفرع</th><th>قبل الضريبة</th><th>الخصم</th><th>الضريبة</th><th>الإجمالي</th><th>المتبقي</th><th></th><th></th></tr></thead><tbody>${rows || '<tr><td colspan="11" class="muted">لا توجد فواتير شراء.</td></tr>'}</tbody></table></div></div>`);
};

// ---------- إشعارات الخصم والإضافة (بالقيمة، بدون كمية) ----------
async function noteModal(invId, type) {
  const inv = await api('/api/acc/invoices/' + invId);
  const sale = inv.kind === 'sale', credit = type === 'credit';
  const title = (sale ? (credit ? 'إشعار دائن مبيعات (تخفيض على العميل)' : 'إشعار مدين مبيعات (زيادة على العميل)') : (credit ? 'إشعار دائن مشتريات (تخفيض من المورد)' : 'إشعار مدين مشتريات (زيادة من المورد)'));
  const rows = inv.lines.map((l) => `<tr><td>${esc(l.description)}</td><td class="num">${n2(l.net)}</td><td class="num">${l.vat_code === 'exempt' ? 'معفاة' : l.vat_rate + '%'}</td><td><input class="nl" data-id="${l.id}" type="number" step="0.01" min="0" inputmode="decimal" style="width:110px" placeholder="0"></td></tr>`).join('');
  const bg = modal(title, `<form id="ntForm">
    <p class="muted full">على الفاتورة ${esc(inv.number)} - ${esc(inv.party_name)}. اكتب القيمة قبل الضريبة لكل بند (الضريبة بتتحسب بنفس نسبة البند).</p>
    <div class="table-wrap full"><table class="grid note-grid"><thead><tr><th>البند</th><th>الصافي الأصلي</th><th>الضريبة</th><th>${credit ? 'قيمة التخفيض' : 'قيمة الزيادة'}</th></tr></thead><tbody>${rows}</tbody></table></div>
    <div class="row full" style="gap:6px;flex-wrap:wrap;margin:8px 0"><input id="ntDesc" placeholder="بند إضافي (اختياري): الوصف" style="flex:2;min-width:180px"><input id="ntNet" type="number" step="0.01" min="0" inputmode="decimal" placeholder="القيمة" style="width:110px"><select id="ntVat"><option value="std">14%</option><option value="tbl">جدول</option><option value="zero">صفر</option><option value="exempt">معفى</option></select></div>
    <label class="f full">السبب (إجباري)<input name="reason" required minlength="3" list="ntReasons" placeholder="مثال: خصم كمية بعد الفاتورة / تصحيح سعر / تصحيح ضريبة"></label>
    <datalist id="ntReasons"><option value="تخفيض سعر بعد الفاتورة"><option value="خصم كمية / خصم تعجيل سداد"><option value="تصحيح ضريبة القيمة المضافة"><option value="فرق سعر"><option value="مصاريف إضافية"></datalist>
    <label class="f">التاريخ<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(todayStr())}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="date" value="${todayStr()}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
    ${credit ? `<label class="f">${sale ? 'مبلغ نرده للعميل الآن' : 'مبلغ استلمناه من المورد الآن'}<input name="refund_now" type="number" step="0.01" min="0" value="0"></label>
    <label class="f">الطريقة<select name="method">${Object.entries(PAY_METHODS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>` : ''}
    <p class="muted full">${credit ? 'بيخفض ' + (sale ? 'مديونية العميل وإيراد المبيعات والضريبة' : 'المستحق للمورد علينا، ويخفض قيمة المخزون للأصناف المخزنية') : 'بيزود ' + (sale ? 'مديونية العميل والإيراد والضريبة' : 'المستحق للمورد علينا')}. لا توجد حركة مخزون كمية. المستند ما بيتعدلش بعد التسجيل، بيتلغى بقيد عكسي بس.</p>
    <div class="actions"><button type="submit">تسجيل الإشعار</button><button type="button" class="ghost" onclick="this.closest('.modal-bg').remove()">إلغاء</button></div></form>`);
  bg.querySelector('.modal').classList.add('wide');
  bg.querySelector('#ntForm').onsubmit = async (ev) => {
    ev.preventDefault();
    const fd = new FormData(ev.target);
    const lines = [...bg.querySelectorAll('.nl')].map((el) => ({ ref_line_id: Number(el.dataset.id), net: Number(el.value) })).filter((l) => l.net > 0);
    const d = bg.querySelector('#ntDesc').value.trim(), n = Number(bg.querySelector('#ntNet').value);
    if (d && n > 0) lines.push({ description: d, net: n, vat_code: bg.querySelector('#ntVat').value });
    if (!lines.length) return toast('اكتب قيمة لبند واحد على الأقل', true);
    try { const r = await api('/api/acc/notes', 'POST', { invoice_id: invId, type, reason: fd.get('reason'), date: fd.get('date'), refund_now: fd.get('refund_now') || 0, method: fd.get('method'), lines }); bg.remove(); toast('تم تسجيل ' + r.number); location.hash = '#/acc_invoice?id=' + r.id; } catch (e) { toast(e.message, true); }
  };
}

// ---------- تقرير ضريبة القيمة المضافة ----------
VIEWS.acc_vat = async () => {
  const sp = new URLSearchParams(location.hash.split('?')[1] || '');
  const from = sp.get('from') || '', to = sp.get('to') || '';
  const r = await api('/api/acc/vat-report' + (from || to ? `?from=${from}&to=${to}` : ''));
  const rows = r.docs.map((d) => `<tr><td>${esc(d.label)}</td><td><a href="#/acc_invoice?id=${d.id}">${esc(d.number)}</a></td><td class="num">${d.date}</td><td>${esc(d.party_name)}</td><td>${d.side === 'out' ? 'مخرجات' : 'مدخلات'}</td><td class="num">${n2(d.net)}</td><td class="num">${n2(d.vat)}</td></tr>`).join('');
  render('acc_vat', `<div class="card"><h2>تقرير ضريبة القيمة المضافة</h2>
    <form class="row no-print" style="gap:8px;margin-bottom:10px" onsubmit="event.preventDefault();location.hash='#/acc_vat?from='+this.f.value+'&to='+this.t.value">
      <label class="f">من<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(from)}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="f" value="${from}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label><label class="f">إلى<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(to)}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="t" value="${to}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label><button class="sm">عرض</button></form>
    <div class="kpis small"><div class="kpi"><div class="kn">${n2(r.out_vat)}</div><div class="kl">ضريبة المخرجات (بعد المردودات والإشعارات)</div></div><div class="kpi"><div class="kn">${n2(r.in_vat)}</div><div class="kl">ضريبة المدخلات (بعد المردودات والإشعارات)</div></div><div class="kpi accent"><div class="kn">${n2(r.payable)}</div><div class="kl">${r.payable >= 0 ? 'الضريبة المستحقة' : 'رصيد ضريبة مدين'}</div></div></div>
    <p class="muted">المستندات السارية فقط حسب تاريخ المستند (الملغي لا يظهر). المردودات والإشعارات الدائنة بالسالب. المعدلات وتوقيت الإقرار يراجعهم المحاسب القانوني.</p>
    <div class="table-wrap"><table class="grid"><thead><tr><th>النوع</th><th>الرقم</th><th>التاريخ</th><th>الطرف</th><th>الجهة</th><th>الصافي</th><th>الضريبة</th></tr></thead><tbody>${rows || '<tr><td colspan="7" class="muted">لا مستندات</td></tr>'}</tbody></table></div></div>`);
};

// ---------- تقرير ضريبة الخصم والإضافة (نموذج 41): المشتريات اللي بنخصمها من الموردين / المبيعات اللي العملاء بيخصموها مننا ----------
VIEWS.acc_wht = async () => {
  const sp = new URLSearchParams(location.hash.split('?')[1] || '');
  const side = sp.get('side') === 'out' ? 'out' : 'in';
  const from = sp.get('from') || '', to = sp.get('to') || '';
  const qs = `side=${side}${from ? '&from=' + from : ''}${to ? '&to=' + to : ''}`;
  const r = await api('/api/acc/reports/wht?' + qs);
  const partyRows = r.byParty.map((g) => `<tr><td>${esc(g.party)}</td><td>${esc(g.tax_id || '—')}</td><td class="num">${g.count}</td><td class="num">${n2(g.net)}</td><td class="num">${n2(g.wht)}</td></tr>`).join('');
  const docRows = r.docs.map((d) => `<tr><td class="num">${esc(d.month)}</td><td><a href="#/acc_invoice?id=${d.id}">${esc(d.number)}</a></td><td class="num">${d.date}</td><td>${esc(d.party)}</td><td class="num">${n2(d.net)}</td><td class="num">${d.rate}%</td><td class="num">${n2(d.wht)}</td></tr>`).join('');
  const tab = (k, label) => `<button class="sm ${side === k ? '' : 'ghost'}" onclick="location.hash='#/acc_wht?side=${k}${from ? '&from=' + from : ''}${to ? '&to=' + to : ''}'">${label}</button>`;
  render('acc_wht', `<div class="card"><h2>تقرير ضريبة الخصم والإضافة (نموذج 41)</h2>
    <div class="row no-print" style="gap:8px;margin-bottom:10px;align-items:flex-end">
      <div style="display:flex;gap:6px">${tab('in', 'مشتريات (بنخصم من الموردين)')}${tab('out', 'مبيعات (العملاء بيخصموا مننا)')}</div>
      <form class="row no-print fbar" style="gap:8px" onsubmit="event.preventDefault();location.hash='#/acc_wht?side=${side}&from='+this.f.value+'&to='+this.t.value">
        <label class="f">من<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(from)}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="f" value="${from}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label><label class="f">إلى<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(to)}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="t" value="${to}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label><button class="sm">عرض</button></form>
      <button class="sm ghost" onclick="location.href='/api/acc/reports/wht.xlsx?${qs}'">تصدير Excel</button>
    </div>
    <div class="kpis small">
      <div class="kpi"><div class="kn">${r.count}</div><div class="kl">عدد المستندات</div></div>
      <div class="kpi"><div class="kn">${n2(r.net)}</div><div class="kl">الصافي قبل الضريبة</div></div>
      <div class="kpi accent"><div class="kn">${n2(r.wht)}</div><div class="kl">${side === 'in' ? 'المستحق للمصلحة (2202)' : 'المخصوم مننا (1402)'}</div></div>
    </div>
    <p class="muted">المستندات السارية بس اللي عليها خصم وإضافة، حسب تاريخ المستند. الخصم بيتحسب على الصافي قبل ض.ق.م.</p>
    <h3 style="margin:14px 0 6px">إجماليات حسب الطرف</h3>
    <div class="table-wrap"><table class="grid"><thead><tr><th>الطرف</th><th>الرقم الضريبي</th><th>عدد المستندات</th><th>الصافي قبل الضريبة</th><th>المبلغ المخصوم</th></tr></thead><tbody>${partyRows || '<tr><td colspan="5" class="muted">لا توجد مستندات عليها خصم وإضافة في هذه الفترة</td></tr>'}</tbody>
    ${r.byParty.length ? `<tfoot><tr><td>الإجمالي</td><td></td><td class="num">${r.count}</td><td class="num">${n2(r.net)}</td><td class="num">${n2(r.wht)}</td></tr></tfoot>` : ''}</table></div>
    <h3 style="margin:14px 0 6px">تفصيل المستندات</h3>
    <div class="table-wrap"><table class="grid"><thead><tr><th>الشهر</th><th>المستند</th><th>التاريخ</th><th>الطرف</th><th>الصافي قبل الضريبة</th><th>النسبة</th><th>المبلغ المخصوم</th></tr></thead><tbody>${docRows || '<tr><td colspan="7" class="muted">لا مستندات</td></tr>'}</tbody></table></div>
  </div>`);
};

// ---------- المردودات ----------
async function returnModal(invId) {
  const [inv, whs] = await Promise.all([api('/api/acc/invoices/' + invId), api('/api/acc/warehouses')]);
  const sale = inv.kind === 'sale';
  const left = inv.lines.filter((l) => l.qty - (l.returned_qty || 0) > 1e-9);
  if (!left.length) return toast('لا توجد كميات للإرجاع', true);
  const bg = modal(sale ? 'إذن إضافة — بضاعة راجعة من عميل' : 'مردودات مشتريات', `<form id="rtForm">
    <label class="f">${sale ? 'المخزن الذي سيستلم' : 'المخزن الذي سيصرف'}<select name="warehouse_id">${whOptions(whs, inv.warehouse_id)}</select></label>
    <label class="f">التاريخ<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(todayStr())}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="date" value="${todayStr()}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
    <div class="table-wrap"><table class="grid"><thead><tr><th>البند</th><th>المتاح للإرجاع</th><th>الكمية</th></tr></thead><tbody>${left.map((l) => { const a = Math.round((l.qty - (l.returned_qty || 0)) * 1000) / 1000; return `<tr><td>${esc(l.description)}</td><td class="num">${a}</td><td><input class="rq" data-id="${l.id}" type="number" step="0.001" min="0" max="${a}" value="0" style="width:80px"></td></tr>`; }).join('')}</tbody></table></div>
    ${sale ? '' : `<label class="f" style="flex-direction:row;gap:8px;align-items:center"><input type="checkbox" name="refund_cash" value="1" style="width:auto" onchange="this.form.method.closest('label').style.display=this.checked?'':'none'"> استلمنا المبلغ من المورد الآن</label>
    <label class="f" style="display:none">الطريقة<select name="method">${Object.entries(PAY_METHODS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>`}
    <label class="f">ملاحظة<input name="note"></label>
    <p class="muted">${sale ? 'هذا إذن إضافة: البضاعة الراجعة تدخل المخزن بتكلفتها الأصلية. بعد ذلك يسجل المحاسب مردود مبيعات من هذا الإذن ويسجل قيد الاستحقاق.' : 'بيتعمل إذن صرف للمورد تلقائيًا، وبتخرج بمتوسط التكلفة.'}</p>
    <div class="actions"><button type="submit">تأكيد</button><button type="button" class="ghost" onclick="this.closest('.modal-bg').remove()">إلغاء</button></div></form>`);
  bg.querySelector('#rtForm').onsubmit = async (ev) => {
    ev.preventDefault();
    const fd = new FormData(ev.target);
    const lines = [...bg.querySelectorAll('.rq')].map((el) => ({ line_id: Number(el.dataset.id), qty: Number(el.value) })).filter((l) => l.qty > 0);
    if (!lines.length) return toast('اكتب كمية', true);
    try { const r = await api(sale ? '/api/acc/returns/note' : '/api/acc/purchase-returns', 'POST', { invoice_id: invId, warehouse_id: Number(fd.get('warehouse_id')), date: fd.get('date'), refund_cash: fd.get('refund_cash') ? 1 : 0, method: fd.get('method'), note: fd.get('note'), lines }); bg.remove(); toast(sale ? 'تم إذن الإضافة ' + r.note_number + ' — مستني المحاسب يعمل المردود' : 'تم ' + r.number); location.hash = sale ? '#/acc_newreturns' : '#/acc_invoice?id=' + r.id; } catch (e) { toast(e.message, true); }
  };
}
// ---------- مردودات المبيعات: (١) المخزنجي يعمل إذن إضافة ← (٢) المحاسب يعمل المردود ويقيد الاستحقاق ----------
async function returnStep(id) {
  try { await api(`/api/acc/returns/${id}/accrual`, 'POST', {}); toast('تم تسجيل قيد الاستحقاق'); VIEWS.acc_returns(); } catch (e) { toast(e.message, true); }
}
// المحاسب: معاينة الفاتورة والبنود والكميات قبل إنشاء المردود
async function makeReturnFromNote(noteId, number) {
  const note = await api('/api/acc/deliveries/' + noteId);
  if (!note.ref_invoice_id) return toast('الإذن غير مربوط بفاتورة مبيعات', true);
  const inv = await api('/api/acc/invoices/' + note.ref_invoice_id);
  const byId = {}; inv.lines.forEach((l) => { byId[l.id] = l; });
  const rows = note.lines.map((dl, i) => {
    const ol = dl.ref_line_id ? byId[dl.ref_line_id] : null;
    return { i, dl, ol, qty: Number(dl.qty), price: ol ? Number(ol.price) : 0, vr: ol ? Number(ol.vat_rate) : Number(state.settings.acc_vat_std || 14), src: null };
  });
  const calc = () => { let sub = 0, vat = 0; rows.forEach((r) => { r.net = Math.round(r.qty * r.price * 100) / 100; r.v = Math.round(r.net * r.vr / 100 * 100) / 100; sub += r.net; vat += r.v; }); return { sub: Math.round(sub * 100) / 100, vat: Math.round(vat * 100) / 100 }; };
  const draw = () => rows.map((r) => `<tr><td class="num">${r.i + 1}</td><td style="white-space:normal">${esc(r.dl.description)}</td><td class="num">${r.qty}</td>
      <td><input class="rp" data-i="${r.i}" type="number" step="0.01" min="0" value="${r.price.toFixed(2)}" style="width:100px">
        <div class="muted" style="font-size:11px">سعر الفاتورة الأصلية ${esc(inv.number)}</div></td>
      <td class="num">${r.vr}%</td><td class="num">${n2(r.net || 0)}</td><td class="num">${n2(r.v || 0)}</td><td class="num">${n2((r.net || 0) + (r.v || 0))}</td></tr>`).join('');
  calc();
  const bg = modal('مردود مبيعات من إذن الإضافة ' + number, `<div class="full">
    <p><b>العميل:</b> ${esc(inv.party_name)}<br><b>الفاتورة الأصلية:</b> ${esc(inv.number)} بتاريخ ${inv.date}<br><b>إذن الإضافة:</b> ${esc(note.number)} بتاريخ ${note.date} — المخزن: ${esc(note.warehouse_name || '')}</p>
    <div class="table-wrap"><table class="grid"><thead><tr><th>#</th><th>البند</th><th>الكمية</th><th>السعر</th><th>نسبة الضريبة</th><th>الصافي</th><th>الضريبة</th><th>الإجمالي</th></tr></thead><tbody id="retRows">${draw()}</tbody></table></div>
    <p style="margin:10px 0"><b>الصافي:</b> <span id="retSub">0</span> &nbsp; <b>الضريبة:</b> <span id="retVat">0</span> &nbsp; <b>الإجمالي:</b> <span id="retTot">0</span></p>
    <p class="muted">الكمية من إذن الإضافة، والسعر والتكلفة من سطر الفاتورة الأصلية بالظبط. السعر قابل للتعديل لو حبيت.</p>
    <div class="actions"><button type="button" id="mkRet">إنشاء مردود مبيعات</button><button type="button" class="ghost" onclick="this.closest('.modal-bg').remove()">إلغاء</button></div></div>`);
  const md = bg.querySelector('.modal'); if (md) md.classList.add('wide');
  const refresh = () => { const t = calc(); bg.querySelector('#retRows').innerHTML = draw(); bg.querySelector('#retSub').textContent = n2(t.sub); bg.querySelector('#retVat').textContent = n2(t.vat); bg.querySelector('#retTot').textContent = n2(t.sub + t.vat); bind(); };
  const bind = () => { bg.querySelectorAll('.rp').forEach((el) => { el.oninput = () => { rows[Number(el.dataset.i)].price = Number(el.value) || 0; const t = calc(); bg.querySelector('#retSub').textContent = n2(t.sub); bg.querySelector('#retVat').textContent = n2(t.vat); bg.querySelector('#retTot').textContent = n2(t.sub + t.vat); }; }); };
  bind();
  const t0 = calc(); bg.querySelector('#retSub').textContent = n2(t0.sub); bg.querySelector('#retVat').textContent = n2(t0.vat); bg.querySelector('#retTot').textContent = n2(t0.sub + t0.vat);
  bg.querySelector('#mkRet').onclick = async () => {
    try {
      const r = await api('/api/acc/returns', 'POST', { note_id: noteId, lines: rows.map((x) => ({ delivery_line_id: x.dl.id, qty: x.qty, price: x.price })) });
      bg.remove(); toast('تم مردود مبيعات ' + r.number + ' — سجّل قيد الاستحقاق'); location.hash = '#/acc_invoice?id=' + r.id;
    } catch (e) { toast(e.message, true); }
  };
}
async function voidReturnDoc(id, number) {
  if (!await appConfirm('إلغاء المردود ' + number + '؟')) return;
  try { await api('/api/acc/invoices/' + id + '/void', 'POST'); toast('تم إلغاء ' + number); VIEWS.acc_returns(); } catch (e) { toast(e.message, true); }
}
// إنشاء إذن إضافة: اختيار الفاتورة جوه النافذة (مش جدول على الشاشة)
async function newNoteModal(invId) {
  const [all, whs] = await Promise.all([api('/api/acc/invoices'), api('/api/acc/warehouses')]);
  const invs = all.filter((i) => (i.kind || 'sale') === 'sale' && i.status === 'posted' && i.return_state !== 'full');
  if (!invs.length) return toast('لا توجد فواتير مبيعات معتمدة قابلة للرجوع', true);
  if (invId && !invs.find((i) => String(i.id) === String(invId))) return toast('الفاتورة مش قابلة للرجوع', true);
  const bg = modal('إذن إضافة — بضاعة راجعة من عميل', `<form id="ntForm">
    <label class="f">الفاتورة<select name="invoice_id">${invs.map((i) => `<option value="${i.id}" ${String(i.id) === String(invId) ? 'selected' : ''}>${esc(i.number)} — ${esc(i.party_name)} — ${n2(i.total)}</option>`).join('')}</select></label>
    <label class="f">المخزن الذي سيستلم<select name="warehouse_id">${whOptions(whs)}</select></label>
    <label class="f">التاريخ<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(todayStr())}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="date" value="${todayStr()}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
    <div id="ntLines" class="muted full">بيحمّل بنود الفاتورة…</div>
    <p class="muted">الإذن بيدخل البضاعة المخزن بتكلفتها الأصلية وبيسجل قيد المخزون. بعد كده المحاسب بيعمل مردود مبيعات من الإذن ده ويسجل قيد الاستحقاق.</p>
    <div class="actions"><button type="submit">حفظ الإذن</button><button type="button" class="ghost" onclick="this.closest('.modal-bg').remove()">إلغاء</button></div></form>`);
  bg.querySelector('.modal').classList.add('wide');
  const sel = bg.querySelector('[name=invoice_id]');
  const draw = async () => {
    const inv = await api('/api/acc/invoices/' + sel.value);
    const left = inv.lines.filter((l) => l.qty - (l.returned_qty || 0) > 1e-9);
    bg.querySelector('#ntLines').innerHTML = left.length
      ? `<div class="table-wrap"><table class="grid" style="table-layout:fixed;width:100%"><thead><tr><th style="width:58%">البند</th><th style="width:18%;text-align:center">المتاح</th><th style="width:24%;text-align:center">الكمية</th></tr></thead><tbody>${left.map((l) => { const a = Math.round((l.qty - (l.returned_qty || 0)) * 1000) / 1000; return `<tr><td style="white-space:normal;min-width:220px">${esc(l.description)}</td><td class="num" style="text-align:center">${a}</td><td style="text-align:center"><input class="rq" data-id="${l.id}" type="number" step="0.001" min="0" max="${a}" value="0" style="width:70px"></td></tr>`; }).join('')}</tbody></table></div>`
      : '<p class="muted">لا توجد كميات متاحة للرجوع في هذه الفاتورة.</p>';
  };
  sel.onchange = draw; await draw();
  bg.querySelector('#ntForm').onsubmit = async (ev) => {
    ev.preventDefault();
    const fd = new FormData(ev.target);
    const lines = [...bg.querySelectorAll('.rq')].map((el) => ({ line_id: Number(el.dataset.id), qty: Number(el.value) })).filter((l) => l.qty > 0);
    if (!lines.length) return toast('اكتب كمية', true);
    try {
      const r = await api('/api/acc/returns/note', 'POST', { invoice_id: Number(fd.get('invoice_id')), warehouse_id: Number(fd.get('warehouse_id')), date: fd.get('date'), lines });
      bg.remove(); toast('تم إذن الإضافة ' + r.note_number + ' — مستني المحاسب يعمل المردود'); VIEWS.acc_newreturns();
    } catch (e) { toast(e.message, true); }
  };
}
VIEWS.acc_returns = async () => {
  const month = new URLSearchParams(location.hash.split('?')[1] || '').get('month') || '';
  const q = month ? `?from=${month}-01&to=${month}-31` : '';
  const [all, pend] = await Promise.all([api('/api/acc/invoices' + q), api('/api/acc/returns/pending').catch(() => [])]);
  const list = (all || []).filter((i) => (i.kind || 'sale') === 'return');
  // v1053: الكروت بتجمع المردودات المسجلة والمسودات (المستند موجود) — الملغي بس مش بيتجمع
  const live = list.filter((i) => !['void', 'cancelled'].includes(String(i.status)));
  const sum = (k) => live.reduce((t, i) => t + Number(i[k] || 0), 0);
  const rows = list.map((i) => `
    <tr class="${i.status === 'void' ? 'muted' : ''}"><td>${esc(i.number)}</td><td class="num">${dmyD(i.date)}</td><td>${esc(i.party_name)}</td>
    <td class="num">${n2(i.subtotal)}</td><td class="num">${n2(i.vat_total)}</td><td class="num"><b>${n2(i.total)}</b></td>
    <td class="num">${n2(i.paid)}</td><td class="num ${i.remaining > 0 ? 'neg' : ''}">${n2(i.remaining)}</td><td>${i.status === 'void' ? 'ملغي' : (i.status === 'draft' ? 'مستند' : 'مسجل')}${i.note_number ? '' : ' <span class="neg" title="غير مربوط بإذن إضافة">⚠</span>'}</td>
    <td class="num"><button class="sm ghost" onclick="location.hash='#/acc_invoice?id=${i.id}'">عرض</button></td></tr>`).join('');
  const pendCard = (pend && pend.length) ? `<div class="card" style="border-color:#f0b4b4;background:#fff7f7">
      <h2 style="margin:0 0 6px;color:#b91c1c">⚠ أذون إضافة اتسجلت ومحاسبتها لم اتعملتش (${pend.length})</h2>
      <p class="muted" style="margin:0 0 8px">البضاعة رجعت المخزن، لكن مردود المبيعات اللي بيسجل الإيراد والضريبة وذمة العميل لم اتسجلش. سجّل المردود من إذن الإضافة.</p>
      <table class="grid"><thead><tr><th>الإذن</th><th>التاريخ</th><th>العميل</th><th class="num">قيمة البضاعة</th><th></th></tr></thead><tbody>
      ${pend.map((x) => `<tr><td>${esc(x.number)}</td><td class="num">${dmyD(x.date)}</td><td>${esc(x.party_name || '')}</td><td class="num">${n2(x.cost)}</td><td class="num"><button class="sm" onclick="location.hash='#/acc_note?id=${x.id}'">فتح الإذن</button></td></tr>`).join('')}
      </tbody></table></div>` : '';
  render('acc_returns', `
    ${pendCard}
    <div class="card">
      <h2>مردودات المبيعات <span style="float:left"><button class="sm" onclick="location.hash='#/acc_newreturns'">+ مردود جديد</button></span></h2>
      <div class="no-print" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px"><button class="sm ghost" onclick="location.hash='#/acc_rep_returns'">↩ تقرير المردودات</button></div>
      <form class="row" onsubmit="event.preventDefault();location.hash='#/acc_returns'+(this.month.value?'?month='+this.month.value:'')">
        <label class="f">الشهر<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="شهر/سنة" value="${moyOf(month)}" onchange="dtmSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="month" name="month" value="${month}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtmOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label><button type="submit" class="ghost">عرض</button>
      </form>
      <div class="kpis small">
        <div class="kpi"><div class="kn">${n2(sum('subtotal'))}</div><div class="kl">المردودات قبل الضريبة</div></div>
        <div class="kpi"><div class="kn">${n2(sum('vat_total'))}</div><div class="kl">ضريبة القيمة المضافة</div></div>
        <div class="kpi accent"><div class="kn">${n2(sum('total'))}</div><div class="kl">الإجمالي</div></div>
        <div class="kpi"><div class="kn">${n2(sum('remaining'))}</div><div class="kl">غير محصّل</div></div>
      </div>
      <div class="table-wrap"><table class="grid"><thead><tr><th>الرقم</th><th>التاريخ</th><th>العميل</th><th>قبل الضريبة</th><th>الضريبة</th><th>الإجمالي</th><th>المحصّل</th><th>المتبقي</th><th></th><th></th></tr></thead>
      <tbody>${rows || '<tr><td colspan="10" class="muted">لا توجد مردودات.</td></tr>'}</tbody></table></div>
    </div>`);
};
VIEWS.acc_newreturns = async () => {
  const isAcc = ['admin', 'accountant'].includes(state.me.role);
  const [b, custs, whs, nextNo] = await Promise.all([
    api('/api/acc/returns/pending').catch(() => ({ notes: [], returns: [] })),
    api('/api/acc/parties').catch(() => []),
    api('/api/acc/warehouses').catch(() => []),
    api('/api/acc/returns/next-no').catch(() => ({ number: '' })),
  ]);
  const notes = b.notes || [], rets = b.returns || [];
  const openNotes = notes.filter((n) => !n.return_id);
  const waitNote = openNotes.length;
  const waitAcc = rets.filter((r) => r.status === 'draft').length;
  const custOpts = (custs || []).filter((p) => p.active).map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join('');
  render('acc_returns', `
    <div class="card">
      <h2 style="margin:0 0 8px">مردودات مبيعات — فاتورة مردود</h2>
      <form id="retForm">
        <div class="tabs no-print" id="retTabs">
          ${[['main', 'البيانات الرئيسية'], ['disc', 'الخصم الإضافي'], ['more', 'بيانات إضافية']].map(([k, l], i) => `<a href="javascript:void(0)" class="tab ${i === 0 ? 'on' : ''}" data-tab="${k}">${l}</a>`).join('')}
        </div>
        <div data-pane="main">
          <div class="row" style="display:flex;gap:12px;flex-wrap:wrap;align-items:flex-end">
            <label class="f" style="min-width:220px">بحث بالعميل<input id="custSearch" placeholder="اكتب حرفين أو أكتر"></label>
            <label class="f" style="min-width:260px">اسم العميل<select name="party_id" id="custSel"><option value="">— اختر العميل —</option>${custOpts}</select></label>
            <label class="f"><button type="button" class="sm ghost" id="custFind">🔍 بحث</button></label>
            <label class="f" style="min-width:320px">رقم إذن الصرف (إذن الإضافة)<select name="note_id" id="noteSel"><option value="">— اختر الإذن —</option>${openNotes.map((n) => `<option value="${n.id}" data-party="${n.party_id || ''}">${esc(n.number)} — ${esc(n.party_name || '')} — ${esc(n.inv_number || '')}</option>`).join('')}</select></label>
            ${openNotes.length ? '' : `<p class="muted" id="noNotesHint" style="font-size:12.5px;margin:0 0 8px;background:#fff7ed;border:1px solid #fed7aa;border-radius:8px;padding:8px 10px">مفيش أذون إضافة متاحة لعملاء عندهم فاتورة مبيعات سارية. المردود بيتبني على إذن إضافة بيرجع البضاعة للمخزن: افتح <b>فاتورة المبيعات</b> واضغط <b>«إرجاع»</b>، وبعد ما يتعمل الإذن هتلاقيه هنا وتقدر تسحب بنوده.</p>`}
            <label class="f"><button type="button" class="sm ghost" id="pullNote">سحب البنود</button></label>
          </div>
          <div class="row" style="display:flex;gap:12px;flex-wrap:wrap;align-items:flex-end;margin-top:8px">
            <label class="f">التاريخ<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(todayStr())}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="date" value="${todayStr()}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
            <label class="f">المخزن<input id="whName" readonly value="" style="min-width:170px"></label>
            <label class="f">المندوب<input name="rep" style="min-width:170px"></label>
            <label class="f">مسلسل الفاتورة<input id="seqNo" readonly value="${esc(nextNo.number || '')}" style="width:150px"></label>
          </div>
        </div>
        <div data-pane="disc" style="display:none">
          <div class="row" style="display:flex;gap:12px;flex-wrap:wrap;align-items:flex-end">
            <label class="f">خصم إضافي على الفاتورة<input name="extra_discount" id="extraDisc" type="number" step="0.01" min="0" value="0" style="width:170px"></label>
            <p class="muted" style="margin:0">بيتخصم من إجمالي المردود بعد الضريبة.</p>
          </div>
        </div>
        <div data-pane="more" style="display:none">
          <div class="row" style="display:flex;gap:12px;flex-wrap:wrap;align-items:flex-end">
            <label class="f">مدين / دائن<input readonly value="مردودات مبيعات" style="min-width:170px"></label>
            <label class="f">مركز التكلفة<input name="cost_center" placeholder="مركز التكلفة" style="min-width:180px"></label>
            <label class="f">المسلسل<input id="seqNo2" readonly value="${esc(nextNo.number || '')}" style="width:150px"></label>
            <label class="f">رقم إذن الصرف<input id="noteNo" readonly style="width:150px"></label>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
            <button type="button" class="sm ghost" id="btnTax">+ أضف الضريبة على الفاتورة</button>
            <button type="button" class="sm ghost" id="btnPull">أضف الأصناف على فاتورة مردود المبيعات</button>
            <button type="button" class="sm ghost" id="btnPullAll">أضف الأصناف على فاتورة مردود المبيعات بالكامل</button>
          </div>
        </div>
        <div class="table-wrap" style="margin-top:10px"><table class="grid doc-lines" id="retLines"><thead><tr>
          <th style="width:34px">م</th><th style="width:84px">كود الصنف</th><th>الصنف</th><th style="width:72px">الوحدة</th>
          <th style="width:84px">الكمية</th><th style="width:104px">السعر</th><th style="width:100px">الأجمالي</th><th>ملاحظات</th><th style="width:40px"></th>
        </tr></thead><tbody><tr><td colspan="9" class="muted">اختار إذن الصرف واسحب بنوده.</td></tr></tbody></table></div>
        <div class="kpis small" style="margin-top:10px">
          <div id="retTotals" style="flex:1"></div>
        </div>
        <div class="actions" style="display:flex;gap:10px;margin-top:10px">
          <button type="submit">حفظ</button>
          <button type="button" class="ghost" onclick="VIEWS.acc_newreturns()">جديد</button>
          <button type="button" class="ghost" id="btnFind2">بحث</button>
          <button type="button" class="ghost" onclick="location.hash='#/acc_returns'">رجوع</button>
        </div>
      </form>
    </div>`);
  const f = document.getElementById('retForm');
  const tbody = document.querySelector('#retLines tbody');
  const custSel = document.getElementById('custSel');
  const noteSel = document.getElementById('noteSel');
  const whName = document.getElementById('whName');
  const extraDisc = document.getElementById('extraDisc');
  const num = (x) => Number(x) || 0;
  const fmt = (x) => num(x).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  let lines = [];
  const totals = () => {
    const sub = lines.reduce((t, l) => t + num(l.qty) * num(l.price), 0);
    const vat = lines.reduce((t, l) => t + (num(l.qty) * num(l.price) * num(l.rate) / 100), 0);
    const disc = num(extraDisc.value);
    const box = document.getElementById('retTotals');
    if (box) box.innerHTML = docTotalsHtml({ sub, vat, wht: disc, grand: sub + vat - disc });
  };
  const draw = () => {
    if (!lines.length) { tbody.innerHTML = '<tr><td colspan="9" class="muted">اختار إذن الصرف واسحب بنوده.</td></tr>'; totals(); return; }
    tbody.innerHTML = lines.map((l, i) => `<tr data-i="${i}">
      <td class="num">${i + 1}</td><td><input class="rl-code" readonly value="${esc(l.code || '')}" style="width:100px"></td>
      <td style="white-space:normal;min-width:200px">${esc(l.desc)}</td><td><input class="rl-unit" readonly value="${esc(l.unit || '')}" style="width:70px"></td>
      <td><input class="rl-qty" type="number" step="0.001" min="0" max="${l.max}" value="${l.qty}" style="width:90px"></td>
      <td><input class="rl-price" type="number" step="0.01" min="0" value="${num(l.price).toFixed(2)}" style="width:100px"></td>
      <td class="num rl-total">${fmt(num(l.qty) * num(l.price))}</td>
      <td><input class="rl-note" style="min-width:120px" value="${esc(l.note || '')}"></td>
      <td><button type="button" class="sm danger rl-del">×</button></td></tr>`).join('');
    tbody.querySelectorAll('tr[data-i]').forEach((tr) => {
      const i = Number(tr.dataset.i);
      const q = tr.querySelector('.rl-qty'), pr = tr.querySelector('.rl-price'), nt = tr.querySelector('.rl-note');
      const upd = () => { lines[i].qty = num(q.value); lines[i].price = num(pr.value); lines[i].note = nt.value; tr.querySelector('.rl-total').textContent = fmt(num(q.value) * num(pr.value)); totals(); };
      q.oninput = upd; pr.oninput = upd; nt.oninput = upd;
      tr.querySelector('.rl-del').onclick = () => { lines.splice(i, 1); draw(); };
    });
    totals();
  };
  const pull = async (full) => {
    if (!noteSel.value) return toast('اختار إذن الصرف الأول', true);
    const note = await api('/api/acc/deliveries/' + noteSel.value);
    const inv = note.ref_invoice_id ? await api('/api/acc/invoices/' + note.ref_invoice_id) : null;
    const byLine = {};
    if (inv) for (const l of inv.lines) byLine[l.id] = l;
    whName.value = note.warehouse_name || '';
    document.getElementById('noteNo').value = note.number || '';
    if (note.party_id) custSel.value = String(note.party_id);
    lines = (note.lines || []).map((dl) => {
      const ol = byLine[dl.ref_line_id] || null;
      const qty = full ? Number(dl.qty) : Number(dl.qty);
      const price = ol && Number(ol.qty) ? Number(ol.net) / Number(ol.qty) : Number(dl.unit_cost || 0);
      return { delivery_line_id: dl.id, code: dl.item_code || '', desc: dl.description, unit: dl.unit || '', qty, max: Number(dl.qty), price, rate: ol ? Number(ol.vat_rate || 0) : 0, note: dl.note || '' };
    });
    draw();
  };
  document.getElementById('pullNote').onclick = () => pull(false);
  document.getElementById('btnPull').onclick = () => pull(false);
  document.getElementById('btnPullAll').onclick = () => pull(true);
  document.getElementById('btnTax').onclick = () => { lines.forEach((l) => { if (!l.rate) l.rate = Number(state.settings.acc_vat_std || 14); }); draw(); toast('الضريبة اتضافت على البنود'); };
  const doSearch = () => {
    const q = (document.getElementById('custSearch').value || '').trim();
    [...noteSel.options].forEach((o, i) => { if (!i) return; o.hidden = !!q && !o.textContent.includes(q); });
    [...custSel.options].forEach((o, i) => { if (!i) return; o.hidden = !!q && !o.textContent.includes(q); });
    if (q) { const first = [...noteSel.options].find((o, i) => i && !o.hidden); if (first) noteSel.value = first.value; }
    toast(q ? 'تم البحث' : 'كل المستندات ظاهرة');
  };
  document.getElementById('custFind').onclick = doSearch;
  document.getElementById('btnFind2').onclick = doSearch;
  document.getElementById('custSearch').oninput = doSearch;
  custSel.onchange = () => {
    const v = custSel.value;
    [...noteSel.options].forEach((o, i) => { if (!i) return; o.hidden = !!v && !!o.dataset.party && String(o.dataset.party) !== String(v); });
    if (v) { const first = [...noteSel.options].find((o, i) => i && !o.hidden); if (first) { noteSel.value = first.value; } }
    // v1054: لو العميل المختار مالوش إذن إضافة متاح، نقول له السبب والخطوة الجاية بدل قايمة فاضية
    let h = document.getElementById('noNoteForParty');
    const none = v && ![...noteSel.options].some((o, i) => i && !o.hidden);
    if (none) {
      if (!h) { h = document.createElement('p'); h.id = 'noNoteForParty'; h.className = 'muted'; h.style.cssText = 'font-size:12.5px;margin:0 0 8px;background:#fff7ed;border:1px solid #fed7aa;border-radius:8px;padding:8px 10px'; noteSel.closest('label').appendChild(h); }
      h.textContent = 'العميل ده مالوش إذن إضافة متاح: لازم يكون عنده فاتورة مبيعات سارية، وتعمل منها «إرجاع» الأول — ساعتها إذن الإضافة بيظهر هنا وبتقدر تسحب بنوده.';
    } else if (h) h.remove();
  };
  extraDisc.oninput = totals;
  document.querySelectorAll('#retTabs .tab').forEach((t) => { t.onclick = () => {
    document.querySelectorAll('#retTabs .tab').forEach((x) => x.classList.toggle('on', x === t));
    document.querySelectorAll('#retForm [data-pane]').forEach((p) => { p.style.display = p.dataset.pane === t.dataset.tab ? '' : 'none'; });
  }; });
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    if (!noteSel.value) return toast('اختار إذن الصرف', true);
    if (!lines.length) return toast('اسحب بنود الإذن الأول', true);
    if (lines.some((l) => !(num(l.qty) > 0))) {
      const bad = lines.find((l) => !(num(l.qty) > 0));
      return toast('البند «' + (bad.desc || bad.description || '') + '» كميته صفر — احذفه بالزر × لو مش راجع منه حاجة', true);
    }
    const body = {
      note_id: Number(noteSel.value),
      date: f.date.value,
      cost_center: f.cost_center.value,
      rep: f.rep.value,
      extra_discount: num(extraDisc.value),
      lines: lines.map((l) => ({ delivery_line_id: l.delivery_line_id, qty: num(l.qty), price: num(l.price), note: l.note })).filter((l) => l.qty > 0),
    };
    if (!body.lines.length) return toast('لا توجد كميات', true);
    try { const r = await api('/api/acc/returns', 'POST', body); toast('تم ' + r.number); location.hash = '#/acc_invoice?id=' + r.id; }
    catch (e) { toast(e.message, true); }
  };
};
window.pickNote = (id) => { const el = document.getElementById('noteSel'); if (!el) return; el.value = String(id); document.getElementById('pullNote').click(); };
VIEWS.acc_preturns = async () => {
  const month = new URLSearchParams(location.hash.split('?')[1] || '').get('month') || '';
  const q = month ? `?kind=purchase&from=${month}-01&to=${month}-31` : '?kind=purchase';
  const all = await api('/api/acc/invoices' + q);
  const list = (all || []).filter((i) => (i.kind || 'sale') === 'preturn');
  const live = list.filter((i) => i.status === 'posted');
  const sum = (k) => live.reduce((t, i) => t + Number(i[k] || 0), 0);
  const rows = list.map((i) => `<tr class="${i.status === 'void' ? 'muted' : ''}"><td>${esc(i.number)}</td><td class="num">${i.date}</td><td>${esc(i.party_name)}</td><td class="num">${n2(i.subtotal)}</td><td class="num">${n2(i.vat_total)}</td><td class="num"><b>${n2(i.total)}</b></td><td class="num ${i.remaining > 0 ? 'neg' : ''}">${n2(i.remaining)}</td><td>${i.status === 'void' ? 'ملغي' : (i.status === 'draft' ? 'مستند' : 'مسجل')}</td><td class="num"><button class="sm ghost" onclick="location.hash='#/acc_invoice?id=${i.id}'">عرض</button></td></tr>`).join('');
  render('acc_preturns', `<div class="card"><h2>مردودات المشتريات <span style="float:left"><button class="sm" onclick="location.hash='#/acc_newpreturns'">+ مردود جديد</button></span></h2>
    <div class="no-print" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px"><button class="sm ghost" onclick="location.hash='#/acc_rep_preturns'">↩ تقرير مردودات المشتريات</button></div>
    <form class="row no-print" onsubmit="event.preventDefault();location.hash='#/acc_preturns'+(this.month.value?'?month='+this.month.value:'')">
      <label class="f">الشهر<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="شهر/سنة" value="${moyOf(month)}" onchange="dtmSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="month" name="month" value="${month}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtmOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label><button type="submit" class="ghost">عرض</button>
    </form>
    <div class="kpis small"><div class="kpi accent"><div class="kn">${n2(sum('total'))}</div><div class="kl">إجمالي مردودات المشتريات</div></div><div class="kpi"><div class="kn">${n2(sum('remaining'))}</div><div class="kl">مستحق من الموردين</div></div></div>
    <div class="table-wrap"><table class="grid"><thead><tr><th>الرقم</th><th>التاريخ</th><th>المورد</th><th>قبل الضريبة</th><th>الضريبة</th><th>الإجمالي</th><th>المتبقي</th><th></th><th></th></tr></thead><tbody>${rows || '<tr><td colspan="9" class="muted">لا توجد مردودات مشتريات.</td></tr>'}</tbody></table></div></div>`);
};
VIEWS.acc_newpreturns = async () => {
  const [sups, whs, invAll, itemsAll] = await Promise.all([
    api('/api/acc/parties?kind=supplier&supplier_type=trade').catch(() => []),
    api('/api/acc/warehouses').catch(() => []),
    api('/api/acc/preturns/notes').catch(() => ({ notes: [], returns: [] })),
    api('/api/acc/items').catch(() => []),
  ]);
  const codeOf = Object.fromEntries((itemsAll || []).map((i) => [i.id, i.code || '']));
  const unitOf = Object.fromEntries((itemsAll || []).map((i) => [i.id, i.unit || '']));
  const usedNotes = new Set(((invAll && invAll.returns) || []).map((r) => Number(r.note_id)).filter(Boolean));
  const pinvs = ((invAll && invAll.notes) || []).filter((n) => !usedNotes.has(Number(n.id)));
  const supOpts = (sups || []).filter((p) => p.active).map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join('');
  render('acc_newpreturns', `
    <div class="card">
      <h2 style="margin:0 0 8px">مردودات مشتريات — فاتورة مردود</h2>
      <form id="pretForm">
        <div class="tabs no-print" id="pretTabs">
          ${[['main', 'البيانات الرئيسية'], ['disc', 'الخصم الإضافي'], ['more', 'بيانات إضافية']].map(([k, l], i) => `<a href="javascript:void(0)" class="tab ${i === 0 ? 'on' : ''}" data-tab="${k}">${l}</a>`).join('')}
        </div>
        <div data-pane="main">
          <div class="row" style="display:flex;gap:12px;flex-wrap:wrap;align-items:flex-end">
            <label class="f" style="min-width:220px">بحث بالمورد<input id="supSearch" placeholder="اكتب حرفين أو أكتر"></label>
            <label class="f" style="min-width:260px">اسم المورد<select name="party_id" id="supSel"><option value="">— اختر المورد —</option>${supOpts}</select></label>
            <label class="f"><button type="button" class="sm ghost" id="supFind">🔍 بحث</button></label>
            <label class="f" style="min-width:340px">إذن الصرف للمورد<select name="note_id" id="pinvSel"><option value="">— اختر الإذن —</option>${pinvs.map((i) => `<option value="${i.id}" data-party="${i.party_id || ''}">${esc(i.number)} — ${esc(i.invoice_number || '')} — ${esc(i.party_name || '')}</option>`).join('')}</select></label>
            <label class="f"><button type="button" class="sm ghost" id="pullInv">سحب البنود</button></label>
          </div>
          <div class="row" style="display:flex;gap:12px;flex-wrap:wrap;align-items:flex-end;margin-top:8px">
            <label class="f">التاريخ<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(todayStr())}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="date" value="${todayStr()}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
            <label class="f">المخزن<select name="warehouse_id" required>${whOptions(whs)}</select></label>
            <label class="f">المندوب<input name="rep" style="min-width:170px"></label>
            <label class="f">المستند المصدر<input readonly value="إذن صرف للمورد من المخازن" style="min-width:210px"></label>
          </div>
        </div>
        <div data-pane="disc" style="display:none">
          <div class="row" style="display:flex;gap:12px;flex-wrap:wrap;align-items:flex-end">
            <label class="f">خصم إضافي على الفاتورة<input name="extra_discount" id="pretDisc" type="number" step="0.01" min="0" value="0" style="width:170px"></label>
            <p class="muted" style="margin:0">بيتخصم من إجمالي مردود المشتريات بعد الضريبة.</p>
          </div>
        </div>
        <div data-pane="more" style="display:none">
          <div class="row" style="display:flex;gap:12px;flex-wrap:wrap;align-items:flex-end">
            <label class="f">مدين / دائن<input readonly value="مردودات مشتريات" style="min-width:170px"></label>
            <label class="f">مركز التكلفة<input name="cost_center" placeholder="مركز التكلفة" style="min-width:180px"></label>
            <label class="f">المسلسل<input readonly value="PR- (أوتوماتيك)" style="width:170px"></label>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
            <button type="button" class="sm ghost" id="pretTax">+ أضف الضريبة على الفاتورة</button>
            <button type="button" class="sm ghost" id="pretPull">أضف الأصناف على فاتورة مردود المشتريات</button>
            <button type="button" class="sm ghost" id="pretPullAll">أضف الأصناف على فاتورة مردود المشتريات بالكامل</button>
          </div>
        </div>
        <div class="table-wrap" style="margin-top:10px"><table class="grid doc-lines" id="pretLines"><thead><tr>
          <th style="width:38px">م</th><th style="width:84px">كود الصنف</th><th>الصنف</th><th style="width:56px">الوحدة</th>
          <th style="width:84px">الكمية</th><th style="width:104px">السعر</th><th style="width:100px">الأجمالي</th><th>ملاحظات</th><th style="width:40px"></th>
        </tr></thead><tbody><tr><td colspan="9" class="muted">اختار فاتورة المشتريات واسحب بنودها.</td></tr></tbody></table></div>
        <div class="kpis small" style="margin-top:10px">
          <div class="kpi"><div class="kn" id="pSub">0.00</div><div class="kl">الإجمالي قبل الضريبة</div></div>
          <div class="kpi"><div class="kn" id="pVat">0.00</div><div class="kl">الضريبة</div></div>
          <div class="kpi"><div class="kn" id="pDisc">0.00</div><div class="kl">خصم إضافي</div></div>
          <div class="kpi accent"><div class="kn" id="pTot">0.00</div><div class="kl">إجمالي المردود</div></div>
        </div>
        <p class="muted" style="margin:8px 0 0">الكمية مقفولة على كمية إذن الصرف — المردود لازم يطابق الإذن بالكامل. لو الإذن نفسه بالكمية الغلط، الغِه واعمله من جديد.</p>
        <div class="actions" style="display:flex;gap:10px;margin-top:10px">
          <button type="submit">حفظ</button>
          <button type="button" class="ghost" onclick="VIEWS.acc_newpreturns()">جديد</button>
          <button type="button" class="ghost" id="pretFind2">بحث</button>
          <button type="button" class="ghost" onclick="location.hash='#/acc_preturns'">رجوع</button>
        </div>
      </form>
    </div>`);
  const f = document.getElementById('pretForm');
  const tbody = document.querySelector('#pretLines tbody');
  const supSel = document.getElementById('supSel');
  const pinvSel = document.getElementById('pinvSel');
  const disc = document.getElementById('pretDisc');
  const num = (x) => Number(x) || 0;
  const fmt = (x) => num(x).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  let lines = [], invLines = [];
  const totals = () => {
    const sub = lines.reduce((t, l) => t + num(l.qty) * num(l.price), 0);
    const vat = lines.reduce((t, l) => t + (num(l.qty) * num(l.price) * num(l.rate) / 100), 0);
    const d = num(disc.value);
    document.getElementById('pSub').textContent = fmt(sub);
    document.getElementById('pVat').textContent = fmt(vat);
    document.getElementById('pDisc').textContent = fmt(d);
    document.getElementById('pTot').textContent = fmt(sub + vat - d);
  };
  const draw = () => {
    if (!lines.length) { tbody.innerHTML = '<tr><td colspan="9" class="muted">اختار فاتورة المشتريات واسحب بنودها.</td></tr>'; totals(); return; }
    tbody.innerHTML = lines.map((l, i) => `<tr data-i="${i}">
      <td class="num">${i + 1}</td><td><input class="pl-code" readonly value="${esc(l.code || '')}" style="width:74px"></td>
      <td style="white-space:normal;min-width:130px">${esc(l.desc)}</td><td><input class="pl-unit" readonly value="${esc(l.unit || '')}" style="width:66px"></td>
      <td><input class="pl-qty" type="number" step="0.001" min="0" max="${l.max}" value="${l.qty}" readonly title="كمية إذن الصرف ${l.max}" style="width:72px;background:#f1f5f9"></td>
      <td><input class="pl-price" type="number" step="0.01" min="0" value="${num(l.price).toFixed(2)}" style="width:98px"></td>
      <td class="num pl-total">${fmt(num(l.qty) * num(l.price))}</td>
      <td><input class="pl-note" style="min-width:86px" value="${esc(l.note || '')}"></td>
      <td><span class="muted" title="كمية المردود = كمية إذن الصرف">🔒</span></td></tr>`).join('');
    tbody.querySelectorAll('tr[data-i]').forEach((tr) => {
      const i = Number(tr.dataset.i);
      const q = tr.querySelector('.pl-qty'), pr = tr.querySelector('.pl-price'), nt = tr.querySelector('.pl-note');
      const upd = () => { lines[i].qty = num(q.value); lines[i].price = num(pr.value); lines[i].note = nt.value; tr.querySelector('.pl-total').textContent = fmt(num(q.value) * num(pr.value)); totals(); };
      q.oninput = upd; pr.oninput = upd; nt.oninput = upd;
      const delBtn = tr.querySelector('.pl-del'); if (delBtn) delBtn.onclick = () => { lines.splice(i, 1); draw(); };
    });
    totals();
  };
  const pull = async () => {
    if (!pinvSel.value) return toast('اختار إذن الصرف للمورد الأول', true);
    const note = await api('/api/acc/deliveries/' + pinvSel.value);
    const inv = await api('/api/acc/invoices/' + note.ref_invoice_id);
    invLines = inv.lines;
    if (inv.party_id) supSel.value = String(inv.party_id);
    const byId = Object.fromEntries(inv.lines.map((l) => [l.id, l]));
    lines = note.lines.filter((dl) => byId[dl.ref_line_id]).map((dl) => {
      const l = byId[dl.ref_line_id];
      return { delivery_line_id: dl.id, line_id: l.id, code: codeOf[l.item_id] || '', desc: l.description, unit: unitOf[l.item_id] || '', qty: dl.qty, max: dl.qty, price: l.qty ? l.net / l.qty : 0, rate: Number(l.vat_rate || 0), note: '' };
    });
    draw();
    toast('الأسعار والتكلفة من سطر الفاتورة الأصلية');
  };
  document.getElementById('pullInv').onclick = pull;
  document.getElementById('pretPull').onclick = pull;
  document.getElementById('pretPullAll').onclick = pull;
  document.getElementById('pretTax').onclick = () => { lines.forEach((l) => { if (!l.rate) l.rate = Number(state.settings.acc_vat_std || 14); }); draw(); toast('الضريبة اتضافت على البنود'); };
  const doSearch = () => {
    const q = (document.getElementById('supSearch').value || '').trim();
    [...pinvSel.options].forEach((o, i) => { if (!i) return; o.hidden = !!q && !o.textContent.includes(q); });
    [...supSel.options].forEach((o, i) => { if (!i) return; o.hidden = !!q && !o.textContent.includes(q); });
    if (q) { const first = [...pinvSel.options].find((o, i) => i && !o.hidden); if (first) pinvSel.value = first.value; }
    toast(q ? 'تم البحث' : 'كل المستندات ظاهرة');
  };
  document.getElementById('supFind').onclick = doSearch;
  document.getElementById('pretFind2').onclick = doSearch;
  document.getElementById('supSearch').oninput = doSearch;
  const allNotes = pinvs.slice();
  supSel.onchange = () => {
    const v = supSel.value;
    const list = allNotes.filter((n) => !v || String(n.party_id) === String(v));
    pinvSel.innerHTML = '<option value="">— اختر الإذن —</option>' + list.map((n) => `<option value="${n.id}">${esc(n.number)} — ${esc(n.invoice_number || '')} — ${esc(n.party_name || '')}</option>`).join('');
    lines = []; draw();
    if (v && !list.length) toast('لا توجد لهذا المورد أذون صرف متاحة للمردود', true);
  };
  disc.oninput = totals;
  document.querySelectorAll('#pretTabs .tab').forEach((t) => { t.onclick = () => {
    document.querySelectorAll('#pretTabs .tab').forEach((x) => x.classList.toggle('on', x === t));
    document.querySelectorAll('#pretForm [data-pane]').forEach((p) => { p.style.display = p.dataset.pane === t.dataset.tab ? '' : 'none'; });
  }; });
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    if (!pinvSel.value) return toast('اختار إذن الصرف للمورد', true);
    if (!lines.length) return toast('اسحب بنود الإذن الأول', true);
    if (lines.some((l) => !(num(l.qty) > 0))) {
      const bad = lines.find((l) => !(num(l.qty) > 0));
      return toast('البند «' + (bad.desc || bad.description || '') + '» كميته صفر — احذفه بالزر × لو مش راجع منه حاجة', true);
    }
    const body = {
      note_id: Number(pinvSel.value),
      warehouse_id: Number(f.warehouse_id.value),
      date: f.date.value,
      cost_center: f.cost_center.value,
      rep: f.rep.value,
      extra_discount: num(disc.value),
      lines: lines.map((l) => ({ line_id: l.line_id, delivery_line_id: l.delivery_line_id, qty: num(l.qty), price: num(l.price), note: l.note })).filter((l) => l.qty > 0),
    };
    if (!body.lines.length) return toast('لا توجد كميات', true);
    try { const r = await api('/api/acc/purchase-returns', 'POST', body); toast('تم ' + r.number + (r.note_number ? ' — إذن الصرف ' + r.note_number : '')); location.hash = '#/acc_invoice?id=' + r.id; }
    catch (e) { toast(e.message, true); }
  };
};
function payModal(partyId, invoiceId, maxAmt) { return voucherModal('payment', partyId, invoiceId, maxAmt); }


// سند قبض أو صرف بسطور متعددة: كل سطر نوعه واسمه/حسابه ومبلغه، وخزنة أو بنك واحد للسند، وقيد واحد متوازن
async function pvModal(kind) {
  const isR = kind === 'receipt';
  const [tr, sup, cus, exps, revs, emps, empAcc, allAccs, ordList, st] = await Promise.all([
    api('/api/acc/treasury'),
    isR ? Promise.resolve([]) : api('/api/acc/parties?kind=supplier').catch(() => []),
    api('/api/acc/parties?kind=customer').catch(() => []),
    isR ? Promise.resolve([]) : api('/api/acc/expense-accounts').catch(() => []),
    isR ? api('/api/acc/revenue-accounts').catch(() => []) : Promise.resolve([]),
    isR ? Promise.resolve([]) : api('/api/acc/emp-receivables').catch(() => []),
    isR ? Promise.resolve(null) : api('/api/acc/emp-accounts').catch(() => null),
    isR ? api('/api/acc/accounts').catch(() => []) : Promise.resolve([]),
    isR ? api('/api/acc/orders').catch(() => []) : Promise.resolve([]),
    api('/api/acc/settings').catch(() => ({})),
  ]);
  // v680: أوامر البيع المفتوحة — الدفعة المقدمة تتربط بأمر معيّن اختياريًا (لنفس العميل بس)
  const openOrders = (ordList || []).filter((o) => o.status === 'open');
  // v880: حقول التحويلات بتظهر بس للشركة اللي مفعّلة الإعداد ده
  const TRANSFERS = String((st && st.acc_transfers_mode) || '0') === '1';
  const pay = empAcc ? (empAcc.employees || []).filter((e) => e.active).map((e) => ({ id: e.employee_id, name: e.name, balance: e.balance })) : [];
  const TYPES = isR ? [['customer', 'عميل (تحصيل)'], ['revenue', 'إيراد آخر'], ['prepaid', 'دفعة مقدمة (إيراد مقدم)']] : [['supplier', 'مورد'], ['expense', 'مصروف'], ['salary', 'راتب / أجر موظف'], ['advance', 'سلفة موظف'], ['custody', 'عهدة موظف'], ['customer', 'عميل (رد رصيد)']];
  const list = (arr, fn) => arr.map(fn).join('');
  const empOpts = () => list(pay, (e) => `<option value="${e.id}">${esc(e.name)}${Number(e.balance) > 0 ? ' · مستحق له ' + n2(e.balance) : Number(e.balance) < 0 ? ' · عليه ' + n2(-e.balance) : ''}</option>`);
  const targets = (t) => {
    if (t === 'supplier') return list(sup, (p) => `<option value="${p.id}">${esc(p.name)}${Number(p.balance) ? ' · عليه ' + n2(p.balance) : ''}</option>`);
    if (t === 'customer') return list(cus, (p) => `<option value="${p.id}">${esc(p.name)}${Number(p.balance) ? (Number(p.balance) < 0 ? ' · له ' + n2(-p.balance) : ' · عليه ' + n2(p.balance)) : ''}</option>`);
    if (t === 'prepaid') return list(cus, (p) => `<option value="${p.id}">${esc(p.name)}</option>`);
    if (t === 'expense') return list(exps, (a) => `<option value="${a.id}"${a.salary ? ' data-salary="1"' : ''}>${esc(a.name)}</option>`);
    if (t === 'revenue') return list(revs, (a) => `<option value="${a.id}">${esc(a.name)}</option>`);
    if (t === 'salary') return empOpts();
    return list(emps, (e) => `<option value="${e.id}">${esc(e.name)}${Number(e.balance) > 0 ? ' · عليه ' + n2(e.balance) : Number(e.balance) < 0 ? ' · له ' + n2(-e.balance) : ''}</option>`);
  };
  // حساب الإيراد المقدم: 2402 افتراضيًا، وأي حساب التزام فرعي فعّال في الشجرة يختاره المحاسب
  // v1103: حساب الدفعة المقدمة = حساب العميل الفرعي تحت 2402، مش حساب التحكم الأب
  const deferCtrl = (allAccs || []).find((a) => a.system_key === 'defer_rev')
    || (allAccs || []).find((a) => String(a.code) === '2402') || null;
  const deferCtrlId = deferCtrl ? Number(deferCtrl.id) : null;
  const prepaidAccs = (allAccs || []).filter((a) => {
    if (Number(a.is_group) || Number(a.active) === 0) return false;
    if (!deferCtrl) return false;
    const byParent = deferCtrlId && Number(a.parent_id) === deferCtrlId;
    const byCode = String(a.code || '').startsWith(String(deferCtrl.code)) && String(a.code) !== String(deferCtrl.code);
    return !!(byParent || byCode);
  }).sort((a, b) => String(a.code).localeCompare(String(b.code)));
  // v1107: الحساب الفرعي بيتحدد من العميل تلقائيًا — القايمة للعرض بس (السيرفر بيربطه على حساب العميل)
  const prepaidAccOpts = (partyId) => {
    const mine = partyId ? prepaidAccs.filter((a) => Number(a.party_id) === Number(partyId)) : [];
    if (!partyId) return `<option value="">اختار العميل الأول — الحساب الفرعي بيتحدد تلقائي</option>`;
    if (mine.length) return `<option value="${mine[0].id}">${esc(mine[0].code)} — ${esc(mine[0].name)} (تلقائي)</option>`;
    return `<option value="">حساب العميل الفرعي — هيتعمل تلقائي عند الحفظ</option>`;
  };
  const fillOrders = (sel, pid) => {
    if (!sel) return;
    const keep = sel.value;
    const list = openOrders.filter((o) => (!pid || Number(o.party_id) === Number(pid)));
    sel.innerHTML = '<option value="">— بدون —</option>' + list.map((o) => `<option value="${o.id}">${esc(o.number)} · ${esc(o.date || '')}</option>`).join('');
    if ([...sel.options].some((o) => o.value === keep)) sel.value = keep;
  };
  const trCur = {}; tr.forEach((x) => { trCur[x.id] = String(x.currency || 'EGP').toUpperCase(); });
  const trOpts = (k) => tr.filter((x) => x.kind === k).map((x) => `<option value="${x.id}">${esc(x.name)}${trCur[x.id] !== 'EGP' ? ' · ' + trCur[x.id] : ''} · ${n2(x.balance)}</option>`).join('');
  const bg = modal(isR ? 'سند قبض (سطور متعددة)' : 'سند صرف (سطور متعددة)', `
    <form id="pvForm" style="display:block">
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;align-items:end;margin-bottom:10px">
        <label class="f">التاريخ<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(todayStr())}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="date" value="${todayStr()}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
        <label class="f">الطريقة<select name="method"><option value="cash">نقدي</option><option value="bank">تحويل بنكي</option></select></label>
        <label class="f"><span id="pvAccL">الخزينة</span><select name="account"></select><div class="muted" id="pvFxC" style="font-size:12px;display:none"></div></label>
        ${TRANSFERS ? `<label class="f">رقم الموبايل<input name="mobile" inputmode="tel" placeholder="01xxxxxxxxx"></label>
        <label class="f">الشبكة<select name="network"><option value="">— بدون —</option><option value="فودافون كاش">فودافون كاش</option><option value="اتصالات كاش">اتصالات كاش</option><option value="أورنج كاش">أورنج كاش</option><option value="وي">وي</option><option value="إنستاباي">إنستاباي</option><option value="أخرى">أخرى</option></select></label>
        <label class="f">العمولة<input name="commission" type="number" step="0.01" min="0" placeholder="0.00"></label>` : ''}
      </div>
      <div id="pvLines" style="margin-top:6px"></div>
      <button type="button" class="sm ghost" id="pvAdd" style="margin-top:6px">+ سطر جديد</button>
      <p style="margin:10px 0 6px">إجمالي السند (المستلم): <b id="pvTotal">0.00</b> <span id="pvCur">جنيه</span><span id="pvWhtWrap" style="display:none"> · خصم وإضافة محتجز: <b id="pvWhtTotal">0.00</b> · إجمالي المقفل على العملاء: <b id="pvWhtSum">0.00</b></span></p>
      <label class="f">ملاحظة<input name="note"></label>
      <div class="actions"><button type="submit">حفظ</button><button type="button" class="ghost" onclick="this.closest('.modal-bg').remove()">إلغاء</button></div>
    </form>`);
  const md = bg.querySelector('.modal'); if (md) md.classList.add('wide');
  const f = bg.querySelector('#pvForm');
  const box = bg.querySelector('#pvLines');
  const tot = () => {
    const t = [...box.querySelectorAll('.pvAmt')].reduce((a, e) => a + (Number(e.value) || 0), 0);
    bg.querySelector('#pvTotal').textContent = n2(t);
    const w = [...box.querySelectorAll('.pvWht')].reduce((a, e) => a + (Number(e.value) || 0), 0);
    const wrap = bg.querySelector('#pvWhtWrap');
    if (wrap) { wrap.style.display = w > 0 ? '' : 'none'; bg.querySelector('#pvWhtTotal').textContent = n2(w); bg.querySelector('#pvWhtSum').textContent = n2(t + w); }
  };
  const addRow = (t0) => {
    const row = document.createElement('div');
    row.className = 'row pv-row';
    row.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;align-items:flex-end;margin:6px 0;padding:8px;border:1px solid #e5e7eb;border-radius:10px';
    row.innerHTML = `<label class="f" style="flex:0 0 130px">النوع<select class="pvType">${TYPES.map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
      <label class="f" style="flex:1 1 200px;min-width:170px">الاسم / الحساب<select class="pvTarget"></select></label>
      <label class="f pvEmpBox" style="display:none;flex:1 1 190px;min-width:170px">الموظف<select class="pvEmp"></select></label>
      <label class="f" style="flex:0 0 110px">المبلغ<input class="pvAmt" type="number" step="0.01" min="0.01"></label>
      <label class="f pvWhtBox" style="display:none;flex:0 0 130px">خصم وإضافة محتجز<input class="pvWht" type="number" step="0.01" min="0" value="0" title="المبلغ الذي خصمه العميل من الفاتورة (ضريبة خصم وإضافة) — يُقفل على حساب 1402"></label>
      <label class="f pvPreBox" style="display:none;flex:1 1 220px;min-width:190px">حساب الإيراد المقدم<select class="pvPAcc" title="الافتراضي 2402 إيرادات مقدمة — غيّره لو الشركة بتستخدم حساب التزام تاني"></select></label>
      <label class="f pvOrdBox" style="display:none;flex:1 1 200px;min-width:170px">أمر بيع (اختياري)<select class="pvOrd" title="اربط الدفعة بأمر بيع معيّن: بعد ذلك تُحتسب على فواتير هذا الأمر فقط"></select></label>
      <label class="f" style="flex:1 1 150px;min-width:130px">البيان (اختياري)<input class="pvNote"></label>
      <button type="button" class="sm ghost pvDel">حذف</button>
      <div class="pvAlloc" style="display:none;flex:1 1 100%;border-top:1px dashed #d1d5db;margin-top:6px;padding-top:6px">
        <div class="muted" style="font-size:12px;margin-bottom:4px">تخصيص على فواتير (اختياري) — أي مبلغ مش مخصص بيفضل دفعة على الحساب</div>
        <div class="pvAllocList"></div>
      </div>`;
    box.appendChild(row);
    const ts = row.querySelector('.pvType'), tg = row.querySelector('.pvTarget');
    const eb = row.querySelector('.pvEmpBox'), es = row.querySelector('.pvEmp');
    ts.value = t0 || TYPES[0][0];
    const showEmp = (on) => { eb.style.display = on ? '' : 'none'; if (on) { es.innerHTML = empOpts(); es.focus(); } };
    const reset = () => {
      tg.dataset.acc = ''; tg.innerHTML = targets(ts.value); showEmp(false);
      row.querySelectorAll('.pvPreBox').forEach((b) => { b.style.display = ts.value === 'prepaid' ? '' : 'none'; });
      const pa = row.querySelector('.pvPAcc');
      if (pa) {
        // v1103: القايمة بتتبني حسب العميل المختار، ولو ليه حساب فرعي واحد بتتقفل عليه
        const pid = Number(tg.value) || 0;
        pa.innerHTML = prepaidAccOpts(pid);
        pa.disabled = true; // للعرض بس — الربط على السيرفر
        const mine2 = pid ? prepaidAccs.filter((a) => Number(a.party_id) === pid) : [];
        if (mine2.length) pa.value = String(mine2[0].id);
      }
      const ob = row.querySelector('.pvOrdBox');
      if (ob) ob.style.display = ts.value === 'prepaid' ? '' : 'none';
      if (ts.value === 'prepaid') fillOrders(row.querySelector('.pvOrd'), Number(tg.value));
      const wb = row.querySelector('.pvWhtBox');
      if (wb) wb.style.display = (isR && ts.value === 'customer') ? '' : 'none';
      tot();
    };
    reset();
    ts.onchange = () => { reset(); loadAllocs(); };
    // حساب الرواتب: قايمة الموظفين تفتح لوحدها جنبه على طول، والقيد بيروح على ذمة الموظف
    tg.onchange = () => {
      if (ts.value !== 'expense') return;
      const o = tg.selectedOptions[0];
      const isSal = o && o.dataset.salary === '1';
      tg.dataset.acc = isSal ? o.value : '';
      showEmp(!!isSal);
    };
    const allocBox = row.querySelector('.pvAlloc'), allocList = row.querySelector('.pvAllocList');
    const loadAllocs = async () => {
      const t2 = ts.value;
      if (!['customer', 'supplier'].includes(t2)) { allocBox.style.display = 'none'; allocList.innerHTML = ''; return; }
      const pid = Number(tg.value);
      if (!pid) { allocBox.style.display = 'none'; allocList.innerHTML = ''; return; }
      allocBox.style.display = '';
      allocList.innerHTML = '<div class="muted" style="font-size:12px">جاري تحميل الفواتير…</div>';
      const invs = await api('/api/acc/invoices?party_id=' + pid + '&kind=' + (isR ? 'sale' : 'purchase')).catch(() => []);
      const wantK2 = isR ? 'sale' : 'purchase';
      const open = (invs || []).filter((i) => i.status === 'posted' && (i.kind || 'sale') === wantK2 && Number(i.remaining) > 0.004);
      if (!open.length) { allocList.innerHTML = '<div class="muted" style="font-size:12px">لا توجد فواتير مفتوحة لهذا الطرف — سيُسجل المبلغ دفعة على الحساب</div>'; return; }
      allocList.innerHTML = open.map((i) => `<div style="display:flex;gap:8px;align-items:center;margin:2px 0"><label style="flex:1 1 auto;font-size:13px"><input type="checkbox" class="pvAllocChk" value="${i.id}" data-rem="${i.remaining}"> ${esc(i.number)} · متبقي ${n2(i.remaining)}</label><input class="pvAllocAmt" data-inv="${i.id}" type="number" step="0.01" min="0" placeholder="المبلغ" style="width:110px" disabled></div>`).join('');
      allocList.querySelectorAll('.pvAllocChk').forEach((chk) => {
        chk.onchange = () => {
          const inp = allocList.querySelector('.pvAllocAmt[data-inv="' + chk.value + '"]');
          if (!inp) return;
          inp.disabled = !chk.checked;
          if (chk.checked && !Number(inp.value)) inp.value = Number(chk.dataset.rem || 0).toFixed(2);
          if (!chk.checked) inp.value = '';
        };
      });
    };
    tg.addEventListener('change', loadAllocs);
    tg.addEventListener('change', () => { if (ts.value === 'prepaid') fillOrders(row.querySelector('.pvOrd'), Number(tg.value)); });
    row.querySelector('.pvAmt').oninput = tot;
    { const wEl = row.querySelector('.pvWht'); if (wEl) wEl.oninput = tot; }
    row.querySelector('.pvDel').onclick = () => { row.remove(); tot(); };
  };
  bg.querySelector('#pvAdd').onclick = () => addRow();
  const sync = () => {
    const m = f.method.value;
    const keep = f.account.value;
    f.account.innerHTML = trOpts(m === 'bank' ? 'bank' : 'cash');
    if (keep && [...f.account.options].some((o) => o.value === keep)) f.account.value = keep;
    bg.querySelector('#pvAccL').textContent = m === 'bank' ? 'الحساب البنكي' : 'الخزينة';
    const ac = trCur[f.account.value] || 'EGP';
    const h = bg.querySelector('#pvFxC');
    // v699: خزنة بعملة أجنبية = السند متعدد السطور مش بيمسكها، فبنقفل الحفظ من الأول بدل ما يملا الفورم كله ويترفض
    const fxBox = ac !== 'EGP';
    if (h) {
      h.style.display = fxBox ? '' : 'none';
      h.style.color = fxBox ? '#b3261e' : '';
      h.style.fontWeight = fxBox ? '600' : '';
      h.innerHTML = fxBox ? ('هذه الخزنة بعملة ' + ac + ': السند متعدد السطور مش بيمسك عملة أجنبية. اقفل الفواتير الدولارية من شاشة <a href="#/acc_fxsettle" onclick="this.closest(\'.modal-bg\').remove()">تسوية بعملة أجنبية</a> (بتاخد سعر اليوم وتحسب الفرق المحقق)، أو من زرار «تحصيل» جوه الفاتورة نفسها.') : '';
    }
    const sb = f.querySelector('button[type="submit"]');
    if (sb) { sb.disabled = fxBox; sb.title = fxBox ? 'السند متعدد السطور مش بيمسك عملة أجنبية' : ''; }
    const pvc = bg.querySelector('#pvCur'); if (pvc) pvc.textContent = fxBox ? ac : 'جنيه';
    bg.querySelectorAll('.pvAlloc').forEach((x) => {
      if (fxBox) { x.style.display = 'none'; x.querySelectorAll('.pvAllocChk').forEach((c) => { c.checked = false; const i2 = x.querySelector('.pvAllocAmt[data-inv="' + c.value + '"]'); if (i2) { i2.value = ''; i2.disabled = true; } }); }
    });
  };
  f.method.onchange = sync; f.account.onchange = sync; sync(); addRow(); tot();
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    const lines = [...box.querySelectorAll('.pv-row')].map((r) => {
      const t = r.querySelector('.pvType').value, tg = r.querySelector('.pvTarget');
      const ebx = r.querySelector('.pvEmpBox'), esx = r.querySelector('.pvEmp');
      const empMode = ebx && ebx.style.display !== 'none';
      return {
        ltype: t,
        party_id: ['supplier', 'customer', 'prepaid'].includes(t) ? Number(tg.value) : null,
        account_id: t === 'expense' ? (empMode ? Number(tg.dataset.acc) : Number(tg.value)) : t === 'revenue' ? Number(tg.value) : null,
        employee_id: empMode ? Number(esx.value) : ['advance', 'custody', 'salary'].includes(t) ? Number(tg.value) : null,
        amount: Number(r.querySelector('.pvAmt').value),
        defer_account_id: t === 'prepaid' ? (Number((r.querySelector('.pvPAcc') || {}).value) || null) : null,
        order_id: t === 'prepaid' ? (Number((r.querySelector('.pvOrd') || {}).value) || null) : null,

        wht: Number((r.querySelector('.pvWht') || {}).value) || 0,
        note: r.querySelector('.pvNote').value,
        allocs: [...r.querySelectorAll('.pvAllocChk')].filter((c) => c.checked).map((c) => {
          const inp = r.querySelector('.pvAllocAmt[data-inv="' + c.value + '"]');
          return { invoice_id: Number(c.value), amount: Number(inp ? inp.value : 0) || 0 };
        }).filter((a) => a.amount > 0),
      };
    }).filter((l) => l.amount > 0);
    if (!lines.length) return toast('اكتب مبلغ في سطر واحد على الأقل', true);
    if (lines.some((l) => !l.party_id && !l.account_id && !l.employee_id)) return toast('اختار الاسم أو الحساب في كل سطر', true);
    for (const l of lines) {
      const s2 = (l.allocs || []).reduce((t, a) => t + a.amount, 0);
      if (s2 > l.amount + 0.004) return toast('التخصيص على الفواتير أكبر من مبلغ السطر — قلّل التخصيص أو زوّد المبلغ', true);
    }
    try {
      const r = await api('/api/acc/v2vouchers', 'POST', { kind, date: f.date.value, method: f.method.value, bank_account_id: f.account.value, note: f.note.value, mobile: (f.mobile ? f.mobile.value : ''), network: (f.network ? f.network.value : ''), commission: (f.commission ? Number(f.commission.value) || 0 : 0), lines });
      bg.remove(); toast('تم حفظ السند ' + r.voucher_no + ' — ' + n2(r.total) + ' جنيه');
      modal('تم حفظ السند ' + esc(r.voucher_no), `<p>رقم السند: <b>${esc(r.voucher_no)}</b></p><p>الإجمالي المستلم: <b>${n2(r.total)}</b> جنيه${Number(r.wht) > 0 ? ' · خصم وإضافة محتجز: <b>' + n2(r.wht) + '</b> جنيه' : ''} · ${r.lines} سطر</p>${r.journal ? `<p>القيد: ${esc(r.journal)}</p>` : ''}
        <div class="actions"><button onclick="location.hash='#/acc_voucher?no=${encodeURIComponent(r.voucher_no)}';this.closest('.modal-bg').remove()">عرض وطباعة السند</button><button class="ghost" onclick="this.closest('.modal-bg').remove();router()">إغلاق</button></div>`);
    } catch (e) { toast(e.message, true); }
  };
}

// تسوية عهدة: الموظف اشترى للشركة من فلوس العهدة (مصروف أو فاتورة شراء من مورد)، والباقي بيرجّعه للخزينة.
// القيد: مدين المصروف/المورد ÷ دائن عهدة الموظف 1504، والمردود: مدين الخزينة ÷ دائن العهدة
async function custodySettleModal(empId) {
  const [emps, exps, sup, tr] = await Promise.all([
    api('/api/acc/emp-custody').catch(() => []),
    api('/api/acc/expense-accounts').catch(() => []),
    api('/api/acc/parties?kind=supplier').catch(() => []),
    api('/api/acc/treasury').catch(() => []),
  ]);
  const withBal = emps.filter((e) => Number(e.balance) > 0.004 || Number(e.id) === Number(empId));
  if (!withBal.length) return toast('لا توجد عهد مفتوحة على أي موظف', true);
  const supOpts = sup.map((p) => `<option value="${p.id}">${esc(p.name)}${Number(p.balance) ? ' · عليه ' + n2(p.balance) : ''}</option>`).join('');
  const expOpts = exps.filter((a) => !a.salary).map((a) => `<option value="${a.id}">${esc(a.name)}</option>`).join('');
  const bg = modal('تسوية عهدة موظف', `<form id="csForm" style="display:block">
    <div style="display:grid;grid-template-columns:minmax(200px,1fr) 160px;gap:8px;align-items:end;margin-bottom:10px">
      <label class="f">الموظف صاحب العهدة<select name="emp">${withBal.map((e) => `<option value="${e.id}"${Number(e.id) === Number(empId) ? ' selected' : ''}>${esc(e.name)}${Number(e.balance) ? ' · عهدة ' + n2(e.balance) : ''}</option>`).join('')}</select></label>
      <label class="f">التاريخ<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(todayStr())}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="date" value="${todayStr()}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
    </div>
    <p class="muted" style="font-size:13px">رصيد العهدة: <b id="csBal">0.00</b> جنيه</p>
    <h3 style="margin:12px 0 4px">بنود التسوية (اللي اتصرف من العهدة)</h3>
    <div id="csLines"></div>
    <button type="button" class="sm ghost" id="csAdd" style="margin-top:6px">+ بند جديد</button>
    <p style="margin:10px 0 6px">إجمالي البنود: <b id="csTot">0.00</b> · باقى العهدة: <b id="csLeft">0.00</b></p>
    <div style="display:grid;grid-template-columns:180px minmax(180px,1fr);gap:8px;align-items:end;margin-bottom:8px">
      <label class="f">مردود نقدي للخزينة<input name="cash" type="number" step="0.01" min="0" value="0"></label>
      <label class="f">يرجع إلى<select name="acc">${tr.map((t) => `<option value="${t.id}">${esc(t.name)} · ${n2(t.balance)}</option>`).join('')}</select></label>
    </div>
    <label class="f">ملاحظة<input name="note"></label>
    <p class="muted" style="font-size:13px">القيد: مدين المصروف/المورد ÷ دائن عهدة الموظف (1504). المردود النقدي: مدين الخزينة ÷ دائن العهدة.</p>
    <div class="actions"><button type="submit">تسوية</button><button type="button" class="ghost" onclick="this.closest('.modal-bg').remove()">إلغاء</button></div>
  </form>`);
  const md = bg.querySelector('.modal'); if (md) md.classList.add('wide');
  const f = bg.querySelector('#csForm'), box = bg.querySelector('#csLines');
  const balOf = () => { const e = withBal.find((x) => String(x.id) === String(f.emp.value)) || {}; return Number(e.balance) || 0; };
  const recalc = () => {
    const t = [...box.querySelectorAll('.csAmt')].reduce((a, el) => a + (Number(el.value) || 0), 0);
    const cash = Number(f.cash.value) || 0;
    bg.querySelector('#csBal').textContent = n2(balOf());
    bg.querySelector('#csTot').textContent = n2(t);
    bg.querySelector('#csLeft').textContent = n2(balOf() - t - cash);
  };
  const addRow = () => {
    const row = document.createElement('div');
    row.className = 'row cs-row';
    row.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;align-items:flex-end;margin:6px 0;padding:8px;border:1px solid #e5e7eb;border-radius:10px';
    row.innerHTML = `<label class="f" style="flex:0 0 160px">النوع<select class="csType"><option value="expense">مصروف</option><option value="supplier">فاتورة شراء (مورد)</option></select></label>
      <label class="f" style="flex:1 1 220px;min-width:180px">الحساب / المورد<select class="csTarget">${expOpts}</select></label>
      <label class="f" style="flex:0 0 110px">المبلغ<input class="csAmt" type="number" step="0.01" min="0.01"></label>
      <label class="f" style="flex:1 1 150px;min-width:130px">البيان<input class="csNote"></label>
      <button type="button" class="sm ghost csDel">حذف</button>`;
    box.appendChild(row);
    const ts = row.querySelector('.csType'), tg = row.querySelector('.csTarget');
    ts.onchange = () => { tg.innerHTML = ts.value === 'supplier' ? supOpts : expOpts; };
    row.querySelector('.csAmt').oninput = recalc;
    row.querySelector('.csDel').onclick = () => { row.remove(); recalc(); };
  };
  bg.querySelector('#csAdd').onclick = addRow;
  const histBox = document.createElement('div');
  histBox.id = 'csHist';
  f.appendChild(histBox);
  const loadHist = async () => {
    try {
      const hs = await api('/api/acc/custody-settlements?employee_id=' + f.emp.value);
      histBox.innerHTML = hs.length ? `<h3 style="margin:14px 0 4px">آخر التسويات</h3><div class="table-wrap"><table class="grid" style="width:100%"><thead><tr><th>رقم</th><th>التاريخ</th><th>المسوّى</th><th>مردود</th><th>القيد</th></tr></thead><tbody>${hs.map((h) => `<tr><td>${esc(h.settle_no)}</td><td>${h.date}</td><td class="num">${n2(h.total)}</td><td class="num">${n2(h.cash_return)}</td><td>${h.journal_id ? `<a href="#/acc_jview?id=${h.journal_id}" onclick="this.closest('.modal-bg').remove()">${esc(h.journal_no)}</a>` : '-'}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted" style="font-size:13px">لا توجد تسويات سابقة.</p>';
    } catch (e) { histBox.innerHTML = ''; }
  };
  f.emp.onchange = () => { recalc(); loadHist(); };
  f.cash.oninput = recalc;
  addRow(); recalc(); loadHist();
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    const lines = [...box.querySelectorAll('.cs-row')].map((r) => {
      const t = r.querySelector('.csType').value;
      return { kind: t, account_id: t === 'expense' ? Number(r.querySelector('.csTarget').value) : null, party_id: t === 'supplier' ? Number(r.querySelector('.csTarget').value) : null, amount: Number(r.querySelector('.csAmt').value), note: r.querySelector('.csNote').value };
    }).filter((l) => l.amount > 0);
    const cash = Number(f.cash.value) || 0;
    if (!lines.length && !cash) return toast('ضيف بند أو مبلغ مردود', true);
    try {
      const r = await api('/api/acc/custody-settle', 'POST', { employee_id: Number(f.emp.value), date: f.date.value, cash_amount: cash, bank_account_id: f.acc.value, note: f.note.value, lines });
      bg.remove();
      modal('تم تسوية العهدة ' + esc(r.settle_no), `<p>الموظف: <b>${esc(r.employee)}</b></p><p>إجمالي البنود: <b>${n2(r.total)}</b>${r.cash_return ? ' · مردود نقدي: <b>' + n2(r.cash_return) + '</b>' : ''}</p><p>رصيد العهدة بعد التسوية: <b>${n2(r.balance_after)}</b></p><p>القيد: <b>${esc(r.journal)}</b></p>
        <div class="actions"><button onclick="location.hash='#/acc_jview?id=${r.journal_id}';this.closest('.modal-bg').remove()">عرض وطباعة القيد</button><button class="ghost" onclick="this.closest('.modal-bg').remove()">إغلاق</button></div>`);
    } catch (e) { toast(e.message, true); }
  };
}
window.custodySettleModal = custodySettleModal;

// سند قبض/دفع: طريقة الدفع + خزينة أو بنك + بيانات الشيك، وتوزيع تلقائي على الأقدم لو مفيش فاتورة
async function voucherModal(kind, partyId, invoiceId, maxAmt) {
  if (!partyId) return pvModal(kind);
  const isR = kind === 'receipt';
  const [tr, brs] = await Promise.all([api('/api/acc/treasury'), api('/api/acc/branches').catch(() => [])]);
  let parties = null;
  if (!partyId) { try { parties = await api('/api/acc/parties?kind=' + (isR ? 'customer' : 'supplier')); } catch (e) { parties = []; } }
  const curOf = {}; tr.forEach((t) => { curOf[t.id] = String(t.currency || 'EGP').toUpperCase(); });
  const opts = (k) => tr.filter((t) => t.kind === k).map((t) => `<option value="${t.id}">${esc(t.name)}${curOf[t.id] !== 'EGP' ? ' · ' + curOf[t.id] : ''}</option>`).join('');
  const bg = modal(isR ? 'سند قبض (تحصيل من عميل)' : 'سند دفع (سداد لمورد)', `
    <form id="vcForm">
      ${partyId ? '' : `<label class="f">${isR ? 'العميل' : 'المورد'}<select name="party" required>${(parties || []).map((p) => `<option value="${p.id}">${esc(p.name)}${Number(p.balance) ? ' · رصيد ' + n2(p.balance) : ''}</option>`).join('') || `<option value="">لا يوجد ${isR ? 'عملاء' : 'موردين'} مسجّلين - ضيفهم الأول من شاشة ${isR ? 'العملاء' : 'الموردين'}</option>`}</select></label>`}
      <label class="f"><span id="vcAmtL">المبلغ</span><input name="amount" type="number" step="0.01" min="0.01" required value="${maxAmt || ''}"><div class="muted" id="vcFxC" style="font-size:12px;display:none"></div></label>
      <label class="f">التاريخ<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(todayStr())}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="date" value="${todayStr()}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
      <label class="f">الطريقة<select name="method">${Object.entries(PAY_METHODS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
      <label class="f" id="vcAcc"><span id="vcAccL">الخزينة</span><select name="account"></select></label>
      <div id="vcChq" style="display:none">
        <label class="f">رقم الشيك<input name="cheque_no"></label>
        <label class="f">البنك المسحوب عليه<div class="bank-pick"><input name="cheque_bank" data-obank autocomplete="off" placeholder="اختار بنك أو اكتب للبحث"><div class="bank-list"></div></div></label>
        <label class="f">تاريخ الاستحقاق<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="cheque_due" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
      </div>
      <label class="f">الفرع<select name="branch_id">${(brs || []).filter((b) => Number(b.active)).map((b) => `<option value="${b.id}"${Number(b.main) ? ' selected' : ''}>${esc(b.name)}</option>`).join('')}</select></label>
      <label class="f">مركز التكلفة<select name="cost_center"><option value="">— بدون —</option>${((await api('/api/acc/cost-centers').catch(() => [])) || []).filter((c) => Number(c.active)).map((c) => `<option value="${esc(c.name)}">${esc(c.name)}</option>`).join('')}</select></label>
      <label class="f">ملاحظة<input name="note"></label>
      ${invoiceId ? '' : `<div id="vcAllocBox"><div class="muted" style="font-size:12px;margin:4px 0">تخصيص على فواتير (اختياري) — سيبها فاضية والمبلغ بيتوزّع تلقائي على أقدم فاتورة، والزيادة تفضل دفعة على الحساب.</div><div id="vcAllocList"></div></div>`}
      <div class="actions"><button type="submit">حفظ</button><button type="button" class="ghost" onclick="this.closest('.modal-bg').remove()">إلغاء</button></div>
    </form>`);
  const f = bg.querySelector('#vcForm');
  const sync = () => {
    const m = f.method.value;
    bg.querySelector('#vcChq').style.display = m === 'cheque' ? '' : 'none';
    bg.querySelector('#vcAcc').style.display = m === 'cash' || m === 'bank' ? '' : 'none';
    f.account.innerHTML = opts(m === 'bank' ? 'bank' : 'cash');
    bg.querySelector('#vcAccL').textContent = m === 'bank' ? 'الحساب البنكي' : 'الخزينة';
    const ac = curOf[f.account.value] || 'EGP';
    const ab = bg.querySelector('#vcAllocBox'); if (ab) ab.style.display = ac === 'EGP' ? '' : 'none';
    bg.querySelector('#vcAmtL').textContent = ac === 'EGP' ? 'المبلغ' : 'المبلغ بعملة ' + ac;
    const h = bg.querySelector('#vcFxC');
    h.style.display = ac === 'EGP' ? 'none' : '';
    h.textContent = ac === 'EGP' ? '' : 'الخزنة بعملة ' + ac + ' — المبلغ بيتسجل بالعملة الأجنبية، وسعر الصرف بيتاخد من يوم السند تلقائيًا، ولو السند بيقفل فاتورة بعملة أجنبية الفرق المحقق بيتحسب لوحده.';
  };
  f.account.onchange = () => { const m = f.method.value; const ac = curOf[f.account.value] || 'EGP';
    { const ab = bg.querySelector('#vcAllocBox'); if (ab) ab.style.display = ac === 'EGP' ? '' : 'none'; } bg.querySelector('#vcAmtL').textContent = ac === 'EGP' ? 'المبلغ' : 'المبلغ بعملة ' + ac; const h = bg.querySelector('#vcFxC'); h.style.display = ac === 'EGP' ? 'none' : ''; h.textContent = ac === 'EGP' ? '' : 'الخزنة بعملة ' + ac + ' — المبلغ بالعملة الأجنبية، والسعر من يوم السند، والفرق المحقق بيتحسب لوحده.'; };
  f.method.onchange = sync; sync();
  const allocList = bg.querySelector('#vcAllocList');
  const loadAlloc = async () => {
    if (!allocList) return;
    const pid0 = partyId || Number((f.party || {}).value);
    if (!pid0) { allocList.innerHTML = ''; return; }
    allocList.innerHTML = '<div class="muted" style="font-size:12px">جاري تحميل الفواتير…</div>';
    const invs = await api('/api/acc/invoices?party_id=' + pid0 + '&kind=' + (isR ? 'sale' : 'purchase')).catch(() => []);
    const wantK = isR ? 'sale' : 'purchase';
    const open = (invs || []).filter((i) => i.status === 'posted' && (i.kind || 'sale') === wantK && Number(i.remaining) > 0.004);
    if (!open.length) { allocList.innerHTML = '<div class="muted" style="font-size:12px">لا توجد فواتير مفتوحة لهذا الطرف — سيُسجل المبلغ دفعة على الحساب.</div>'; return; }
    allocList.innerHTML = open.map((i) => `<div style="display:flex;gap:8px;align-items:center;margin:2px 0"><label style="flex:1 1 auto;font-size:13px"><input type="checkbox" class="vcChk" value="${i.id}" data-rem="${i.remaining}"> ${esc(i.number)} · متبقي ${n2(i.remaining)}</label><input class="vcAmt" data-inv="${i.id}" type="number" step="0.01" min="0" placeholder="المبلغ" style="width:120px" disabled></div>`).join('');
    allocList.querySelectorAll('.vcChk').forEach((chk) => {
      chk.onchange = () => {
        const inp = allocList.querySelector('.vcAmt[data-inv="' + chk.value + '"]');
        if (!inp) return;
        inp.disabled = !chk.checked;
        if (chk.checked && !Number(inp.value)) inp.value = Number(chk.dataset.rem || 0).toFixed(2);
        if (!chk.checked) inp.value = '';
      };
    });
  };
  if (f.party) f.party.onchange = loadAlloc;
  loadAlloc();
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    const fd = new FormData(f), m = fd.get('method');
    const pid = partyId || Number(fd.get('party'));
    if (!pid) return toast('اختار ' + (isR ? 'العميل' : 'المورد') + ' الأول', true);
    try {
      // على خزنة بعملة أجنبية المبلغ بعملة الخزنة والتوزيع بيتعمل على السيرفر بعملة الفاتورة
      const fxMode = (curOf[m === 'cash' || m === 'bank' ? fd.get('account') : ''] || 'EGP') !== 'EGP';
      const allocs = (!fxMode && allocList) ? [...allocList.querySelectorAll('.vcChk')].filter((c) => c.checked).map((c) => { const inp = allocList.querySelector('.vcAmt[data-inv="' + c.value + '"]'); return { invoice_id: Number(c.value), amount: Number(inp ? inp.value : 0) || 0 }; }).filter((a) => a.amount > 0) : [];
      const sumA = allocs.reduce((t, a) => t + a.amount, 0);
      if (sumA > Number(fd.get('amount')) + 0.004) return toast('التخصيص على الفواتير أكبر من مبلغ السند', true);
      const payload = { party_id: pid, invoice_id: invoiceId || null, allocs, amount: fd.get('amount'), date: fd.get('date'), method: m, note: fd.get('note'),
        branch_id: fd.get('branch_id') || null, cost_center: String(fd.get('cost_center') || '').trim() || null, bank_account_id: m === 'cash' || m === 'bank' ? fd.get('account') : null, cheque_no: fd.get('cheque_no'), cheque_bank: fd.get('cheque_bank'), cheque_due: fd.get('cheque_due') };
      window.__lastVoucherPayload = payload;
      const r = await api('/api/acc/payments', 'POST', payload);
      const al = (r.allocations || []).map((a) => `<li>${a.invoice_id ? 'فاتورة ' + esc(a.invoice_number || a.invoice_id) : 'دفعة على الحساب'}: ${n2(a.amount)}</li>`).join('');
      bg.remove();
      if (r.fx && Array.isArray(r.vouchers)) {
        const li = r.vouchers.map((v) => `<li>سند <b>${esc(v.voucher_no)}</b>${v.invoice ? ' — فاتورة ' + esc(v.invoice) : ' — دفعة على الحساب'}: <b>${n2(v.fx_amount)} ${esc(v.currency)}</b> بسعر ${n2(v.rate)} = <b>${n2(v.egp_cash)}</b> ج.م${v.realised_diff ? ' · فرق محقق ' + (v.realised_diff > 0 ? 'ربح ' : 'خسارة ') + n2(Math.abs(v.realised_diff)) + ' ج.م' : ''}${v.doc_rate && v.doc_rate !== v.rate ? ' (سعر الفاتورة ' + n2(v.doc_rate) + ')' : ''}</li>`).join('');
        return modal('تم حفظ السند ' + esc(r.voucher_no), `<p>رقم السند: <b>${esc(r.voucher_no)}</b> · الإجمالي بالجنيه: <b>${n2(r.total)}</b></p><ul>${li}</ul><p class="muted" style="font-size:12px">السعر من يوم السند، والفرق المحقق اترحّل على أرباح/خسائر فروق عملة.</p>
        <div class="actions"><button onclick="location.hash='#/acc_voucher?no=${encodeURIComponent(r.vouchers[0].voucher_no)}';this.closest('.modal-bg').remove()">عرض وطباعة السند</button><button class="ghost" onclick="this.closest('.modal-bg').remove();router()">إغلاق</button></div>`);
      }
      const b2 = modal('تم حفظ السند ' + esc(r.voucher_no), `<p>رقم السند: <b>${esc(r.voucher_no)}</b></p>${al ? `<p>التوزيع:</p><ul>${al}</ul>` : ''}
        <div class="actions"><button onclick="location.hash='#/acc_voucher?no=${encodeURIComponent(r.voucher_no)}';this.closest('.modal-bg').remove()">عرض وطباعة السند</button><button class="ghost" onclick="this.closest('.modal-bg').remove();router()">إغلاق</button></div>`);
    } catch (e) {
      // v1057: الصرف أكبر من رصيد الخزنة — المدير يقدر يكمّل بسبب مكتوب (بيتسجل في سجل التدقيق)
      if (/أكبر من الرصيد/.test(String(e.message || '')) && window.__lastVoucherPayload) {
        const why = await appPrompt(e.message + '\n\nاكتب سبب الصرف الزائد (إلزامي — بيتسجل):');
        if (why && why.trim()) {
          try {
            const r2 = await api('/api/acc/payments', 'POST', { ...window.__lastVoucherPayload, overdraft_reason: why.trim() });
            bg.remove(); toast('تم حفظ السند ' + r2.voucher_no + ' — سبب الصرف الزائد اتسجل'); router();
          } catch (e2) { toast(e2.message, true); }
        }
        return;
      }
      toast(e.message, true);
    }
  };
}

// ---------- سندات القبض والدفع + الشيكات المعلّقة ----------
VIEWS.acc_vouchers = async () => {
  const sp = new URLSearchParams(location.hash.split('?')[1] || '');
  const kind = sp.get('kind') === 'payment' ? 'P' : 'R';
  const ent = sp.get('e') || 'all', stf = sp.get('s') || 'all';
  const [list, tr, oc, preq, epr, vst] = await Promise.all([api('/api/acc/vouchers'), api('/api/acc/treasury'), api('/api/acc/open-cheques').catch(() => []), api('/api/acc/payroll-requests').catch(() => []), api('/api/acc/emp-pay-requests').catch(() => []), api('/api/acc/settings').catch(() => ({}))]);
  // v880: شركة التحويلات بس هي اللي بتشوف حقول الموبايل/العمولة/الشبكة
  const TRANSFERS = String((vst && vst.acc_transfers_mode) || '0') === '1';
  const nwF = sp.get('nw') || 'all';
  const OWNER = !state.me || state.me.role === 'admin';
  const firstCash = (tr.find((t) => t.kind === 'cash') || {}).id;
  const chqBtn = (v) => v.kind === 'payment' ? `<button class="sm" onclick="payChequeModal('${esc(v.no)}')">سداد الشيك</button>` : v.cheque_status === 'pending' ? `<button class="sm" onclick="depositChequeModal('${esc(v.no)}')">إيداع بالبنك</button>` : `<button class="sm" onclick="collectChequeModal('${esc(v.no)}')">تم تحصيل الشيك</button>`;
  const ocBtn = (c) => c.status === 'pending' ? (c.side === 'R' ? `<button class="sm" onclick="ochModal(${c.id},'deposit')">إيداع بالبنك</button>` : `<button class="sm" onclick="ochModal(${c.id},'pay')">سداد الشيك</button>`) : c.status === 'deposited' ? `<button class="sm" onclick="ochModal(${c.id},'collect')">تم تحصيل الشيك</button>` : '';
  const rows = [];
  const chqCount = list.filter((v) => v.method === 'cheque' && v.status !== 'void').length;
  list.filter((v) => v.method !== 'cheque' || v.status === 'void').forEach((v) => {
    const k = (v.kind === 'receipt' || v.kind === 'supplier_refund') ? 'R' : 'P';
    let st, acc;
    if (v.status === 'void') st = 'void';
    else if (v.method === 'cheque') { st = v.cheque_status === 'pending' ? 'pending' : v.cheque_status === 'deposited' ? 'deposited' : 'done'; acc = v.collected_account_id; }
    else { st = 'cash'; acc = v.bank_account_id; }
    rows.push({ k, st, acc, v2: v.v2, branch_name: v.branch_name || '', amount: v.total, date: v.date, party: v.party_name, head: v.no, link: '#/acc_voucher?no=' + encodeURIComponent(v.no), chq: v.method === 'cheque' ? v : null, method: v.method, mobile: v.mobile || '', commission: Number(v.commission) || 0, network: v.network || '', btn: v.status === 'posted' && (st === 'pending' || st === 'deposited') ? chqBtn(v) : '' });
  });
  [].forEach((c) => {
    const st = c.status === 'pending' ? 'pending' : c.status === 'deposited' ? 'deposited' : 'done';
    rows.push({ k: c.side, st, acc: c.bank_account_id, amount: c.amount, date: c.due, party: c.party_name || '', head: 'افتتاحي', chq: { cheque_no: c.cheque_no, cheque_bank: c.bank, cheque_due: c.due }, method: 'cheque', btn: ocBtn(c) + (st !== 'pending' ? ` <button class="sm ghost" onclick="ochUndo(${c.id})">رجوع</button>` : '') });
  });
  const byKind = rows.filter((r) => r.k === kind);
  const byEnt = byKind.filter((r) => r.st !== 'void' && (ent === 'all' || String(r.acc) === ent || (r.st === 'pending' && String(firstCash) === ent)) || (r.st === 'void' && ent === 'all'));
  const L = kind === 'R'
    ? { cash: 'تم استلام نقدية', pending: 'أوراق قبض في المحفظة', deposited: 'تحت التحصيل', done: 'أوراق اتحصّلت' }
    : { cash: 'تم الصرف', pending: 'أوراق دفع لم تُصرف بعد', deposited: 'مودع', done: 'أوراق اتسددت' };
  const stKeys = [];
  let shown = byEnt.filter((r) => stf === 'all' || r.st === stf);
  try { window.__vrows = shown; } catch (e) {}
  if (TRANSFERS && nwF !== 'all') shown = shown.filter((r) => (r.network || '') === nwF);
  const sumAmt = shown.filter((r) => r.st !== 'void').reduce((t, r) => t + (Number(r.amount) || 0), 0);
  const sumComm = shown.filter((r) => r.st !== 'void').reduce((t, r) => t + (Number(r.commission) || 0), 0);
  const nets = [...new Set(rows.map((r) => r.network).filter(Boolean))];
  const url = (o) => { const q = new URLSearchParams({ kind: kind === 'P' ? 'payment' : 'receipt', e: ent, s: stf, ...o }); return `location.hash='#/acc_vouchers?${q.toString()}'`; };
  const chip = (txt, on, o) => `<button class="sm ${on ? '' : 'ghost'}" onclick="${url(o)}">${txt}</button>`;
  const cardRow = (r) => `<div class="card" style="margin:8px 0;padding:10px;${r.st === 'void' ? 'opacity:.6;' : ''}"><div style="display:flex;justify-content:space-between;gap:8px;align-items:baseline"><b>${esc(r.party)}</b><b>${n2(r.amount)}</b></div>
    <div class="muted" style="font-size:13px">${r.link ? `<a href="${r.link}">${esc(r.head)}</a>` : esc(r.head)} · ${r.date || ''}${r.branch_name ? ' · ' + esc(r.branch_name) : ''} · ${r.method === 'cheque' && r.chq ? 'شيك رقم ' + esc(r.chq.cheque_no || '') + (r.chq.cheque_bank ? ' · ' + esc(r.chq.cheque_bank) : '') + (r.chq.cheque_due ? ' · استحقاق ' + r.chq.cheque_due : '') : (PAY_METHODS[r.method] || r.method)}</div>
    ${TRANSFERS && (r.network || r.mobile || r.commission) ? `<div style="font-size:13px">${r.network ? esc(r.network) : ''}${r.mobile ? ' · ' + esc(r.mobile) : ''}${r.commission ? ' · عمولة ' + n2(r.commission) : ''}</div>` : ''}
    <div style="font-size:13px;margin-top:4px">${r.st === 'void' ? 'ملغي' : L[r.st]}</div>
    <div class="row no-print" style="gap:6px;margin-top:8px;flex-wrap:wrap">${TRANSFERS ? `<button class="sm" onclick="transferReceipt('${esc(r.head)}')">إيصال</button>` : ''}<button class="sm ghost" onclick="printVoucher('${esc(r.head)}')">طباعة</button><button class="sm ghost" onclick="printVoucherJournal('${esc(r.head)}')">طباعة القيد</button>${r.v2 && r.st !== 'void' ? `<button class="sm ghost" onclick="voucherEditModal('${esc(r.head)}')">تعديل</button>` : ''}${r.btn || ''}</div></div>`;
  const preqCard = (preq && preq.length) ? `<div class="card" style="margin:0 0 12px;border-color:#cbb7dd;background:#faf7fd"><h3 style="margin:0 0 4px">طلبات صرف رواتب بانتظار</h3>
    <p class="muted" style="font-size:13px;margin:0 0 8px">المسير طلب صرف الشهر. بيتصدر سند صرف لكل موظف لوحده باسمه ومبلغه، وكل سند بيسدد ذمة موظفه ويعمل قيده.</p>
    ${preq.map((r) => `<div style="margin:8px 0;padding:10px;background:#fff;border:1px solid #e5e7eb;border-radius:10px">
      <div style="display:flex;justify-content:space-between;gap:8px;align-items:baseline"><b>راتب ${esc(r.month)}</b><b>${n2(r.total)}</b></div>
      <div class="muted" style="font-size:13px">${r.employees.map((e) => esc(e.name) + ' · ' + n2(e.net)).join(' — ')}</div>
      <div class="muted" style="font-size:12px">طلب ${esc(String(r.requested_by || ''))} · ${esc(new Date(r.requested_at).toLocaleString('ar-EG'))}</div>
      <div class="row no-print" style="gap:6px;margin-top:8px;flex-wrap:wrap">${OWNER ? `<button class="sm" onclick="payrollVoucherModal('${esc(r.month)}')">إصدار سندات الصرف</button>` : '<span class="muted" style="font-size:12px">إصدار السندات من صلاحية المدير.</span>'}</div></div>`).join('')}
  </div>` : '';
  const empReqCard = (epr && epr.length) ? `<div class="card" style="margin:0 0 12px;border-color:#cbb7dd;background:#faf7fd"><h3 style="margin:0 0 4px">طلبات صرف موظفين بانتظار</h3>
    <p class="muted" style="font-size:13px;margin:0 0 8px">دي طلبات صرف اتعملت من شاشة «ذمم الموظفين والرواتب» — لا يوجد قيد ولا يوجد سند لحد ما الخزينة تنفذها من هنا وتختار الخزنة أو البنك.</p>
    ${epr.map((r) => `<div style="margin:8px 0;padding:10px;background:#fff;border:1px solid #e5e7eb;border-radius:10px">
      <div style="display:flex;justify-content:space-between;gap:8px;align-items:baseline"><b>${esc(r.employee_name || '')}</b><b>${n2(r.amount)}</b></div>
      <div class="muted" style="font-size:13px">${r.kind === 'advance' ? 'سلفة' : esc(r.note || 'طلب صرف')}${r.req_date ? ' · ' + esc(r.req_date) : ''}</div>
      <div class="muted" style="font-size:12px">طلب ${esc(String(r.requested_by || ''))} · ${esc(new Date(r.created_at).toLocaleString('ar-EG'))}</div>
      <div class="row no-print" style="gap:6px;margin-top:8px;flex-wrap:wrap">${OWNER ? `<button class="sm" onclick="empPayVoucherModal(${r.id},'${esc(r.kind || 'emp')}')">إصدار سند الصرف</button><button class="sm ghost" onclick="empPayReqCancel(${r.id})">إلغاء الطلب</button>` : '<span class="muted" style="font-size:12px">إصدار السندات من صلاحية المدير.</span>'}</div></div>`).join('')}
  </div>` : '';
  render('acc_vouchers', `<div class="card"><div class="report-head"><h2>سندات القبض والصرف</h2>
    <div class="row no-print" style="gap:8px">${OWNER ? `<button class="sm" onclick="voucherModal('receipt')">+ سند قبض جديد</button><button class="sm" onclick="voucherModal('payment')">+ سند صرف جديد</button><button class="sm ghost" onclick="custodySettleModal()">تسوية عهدة</button>` : ''}</div></div>
    <p class="muted" style="font-size:13px;margin:0 0 10px;background:#f1f5f9;padding:8px 10px;border-radius:8px">هنا السندات النقدية والتحويلات البنكية. الشيكات من شاشة <a href="#/acc_chq_recv"><b>أوراق القبض</b></a> و<a href="#/acc_chq_pay"><b>أوراق الدفع</b></a>.</p>
    ${preqCard}
    ${empReqCard}
    <div class="row no-print" style="gap:8px;margin-bottom:10px">${chip('سندات قبض', kind === 'R', { kind: 'receipt', s: 'all' })}${chip('سندات صرف', kind === 'P', { kind: 'payment', s: 'all' })}</div>
    <div class="muted" style="font-size:13px">الخزنة / البنك</div>
    <div class="row no-print" style="gap:6px;margin:4px 0 10px;flex-wrap:wrap">${chip('الكل', ent === 'all', { e: 'all' })}${tr.map((t) => chip(esc(t.name), ent === String(t.id), { e: String(t.id) })).join('')}</div>
    ${TRANSFERS ? `<div class="muted" style="font-size:13px">الشبكة</div>
    <div class="row no-print" style="gap:6px;margin:4px 0 10px;flex-wrap:wrap">${chip('الكل', nwF === 'all', { nw: 'all' })}${nets.map((n) => chip(esc(n), nwF === n, { nw: n })).join('')}</div>
    <div class="card" style="margin:0 0 10px;padding:10px;background:#f8fafc"><b>إجمالي المبالغ: ${n2(sumAmt)}</b> · <b>إجمالي العمولات: ${n2(sumComm)}</b> · عدد السندات: ${shown.filter((r) => r.st !== 'void').length}</div>` : ''}
    <div class="row no-print" style="gap:6px;margin-bottom:10px;flex-wrap:wrap"></div>
    ${ent !== 'all' && String(firstCash) === ent ? '<p class="muted" style="font-size:13px">الأوراق التي لم تُصرف بعد تظهر هنا (الخزنة).</p>' : ''}
    ${shown.map(cardRow).join('') || '<p class="muted">لا يوجد شيء هنا.</p>'}
    <p class="muted">«سند قبض جديد» لاستلام نقدية أو تحويل من عميل، و«سند صرف جديد» لدفع لمورد. لو لا توجد فاتورة محددة المبلغ بيتوزّع تلقائي على أقدم الفواتير المفتوحة، والزيادة بتفضل دفعة على الحساب.</p>
    <p style="font-size:14px">الشيكات (مستلمة وصادرة وافتتاحية) في شاشة <a href="#/acc_chq_recv"><b>أوراق القبض</b></a> و<a href="#/acc_chq_pay"><b>أوراق الدفع</b></a>${chqCount ? ' (' + chqCount + ' شيك مسجّل من سندات)' : ''}.</p></div>`);
};
// v881: إيصال تحويلة — طباعة + إرسال واتساب (المستخدم هو اللي يبعته، إحنا مش بنبعت حاجة)
window.transferReceipt = (no) => {
  const r = ((window.__vrows || []).find((x) => x.head === no)) || null;
  if (!r) return toast('مش لاقي بيانات السند — حدّث الصفحة وجرب تاني', true);
  const co = (state.settings && state.settings.company_name) || '';
  const txt = [
    'إيصال تحويل — ' + co,
    'الخط: ' + (r.bank_account || ''),
    'التاريخ: ' + (r.date || ''),
    'المبلغ: ' + n2(r.amount) + ' جنيه',
    r.mobile ? 'رقم الموبايل: ' + r.mobile : '',
    r.network ? 'الشبكة: ' + r.network : '',
    Number(r.commission) ? 'العمولة: ' + n2(r.commission) + ' جنيه' : '',
    r.party ? 'البيان: ' + r.party : '',
    'رقم السند: ' + no,
    r.by ? 'سجّله: ' + r.by : '',
  ].filter(Boolean).join('\n');
  const dig = String(r.mobile || '').replace(/[^0-9]/g, '');
  const wa = dig ? ('https://wa.me/' + (dig.startsWith('20') ? dig : dig.startsWith('0') ? '2' + dig : '20' + dig) + '?text=' + encodeURIComponent(txt)) : '';
  const row = (k, v) => v ? '<tr><td style="padding:6px 0;color:#6b7280">' + esc(k) + '</td><td style="padding:6px 0;font-weight:700;text-align:left">' + esc(String(v)) + '</td></tr>' : '';
  const html = '<div style="max-width:420px;margin:0 auto;border:1px solid #d1d5db;border-radius:14px;padding:18px">'
    + '<div style="text-align:center;border-bottom:1px dashed #d1d5db;padding-bottom:10px;margin-bottom:10px">'
    + '<div style="font-size:18px;font-weight:800;color:#0a464b">' + esc(co || 'سند فاينانس') + '</div>'
    + '<div style="font-size:13px;color:#6b7280">إيصال تحويل</div></div>'
    + '<table style="width:100%;font-size:14px;border-collapse:collapse">'
    + row('الخط', r.bank_account) + row('التاريخ', r.date) + row('المبلغ', n2(r.amount) + ' جنيه')
    + row('رقم الموبايل', r.mobile) + row('الشبكة', r.network) + row('العمولة', Number(r.commission) ? n2(r.commission) + ' جنيه' : '')
    + row('البيان', r.party) + row('رقم السند', no) + row('سجّله', r.by)
    + '</table><div style="margin-top:12px;text-align:center;font-size:12px;color:#6b7280">سند فاينانس</div></div>';
  window.__receiptHtml = html;
  modal('إيصال التحويل', html + '<div class="actions" style="flex-wrap:wrap">'
    + '<button type="button" onclick="printTransferReceipt()">طباعة</button>'
    + (wa ? '<a href="' + wa + '" target="_blank" rel="noopener" style="display:inline-block;padding:10px 18px;background:#0d5c63;color:#fff;border-radius:10px;text-decoration:none">إرسال واتساب</a>' : '<span class="muted" style="font-size:13px">مفيش رقم موبايل على السند</span>')
    + '<button type="button" class="ghost" onclick="this.closest(\'.modal-bg\').remove()">إغلاق</button></div>');
};
window.printTransferReceipt = () => {
  const html = window.__receiptHtml || '';
  const f = document.createElement('iframe');
  f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(f);
  const d = f.contentWindow.document;
  d.open(); d.write('<html dir="rtl"><head><meta charset="utf-8"><style>body{font-family:Cairo,system-ui,sans-serif;padding:16px}</style></head><body>' + html + '</body></html>'); d.close();
  f.contentWindow.focus(); f.contentWindow.print();
  setTimeout(() => f.remove(), 2000);
};

// v590: إصدار سند صرف لطلب صرف موظف — الخزينة تختار الخزنة/البنك، وساعتها بيتولد السند + القيد
window.empPayVoucherModal = async (id, kind) => {
  const tr = await api('/api/acc/treasury').catch(() => []);
  const firstCash = (tr.find((t) => String(t.code || '').startsWith('1101')) || tr[0] || {}).id;
  const opts = tr.map((t) => `<option value="${t.id}"${String(t.id) === String(firstCash) ? ' selected' : ''}>${esc(t.code)} - ${esc(t.name)} · ${n2(t.balance)}</option>`).join('');
  const bg = modal(kind === 'advance' ? 'إصدار سند صرف لسلفة موظف' : 'إصدار سند صرف لطلب موظف', `<form id="epv" style="display:block">
    <label class="f">الخزينة / البنك<select name="account" required>${opts || '<option value="">لا توجد خزائن أو بنوك</option>'}</select></label>
    <label class="f">التاريخ<input type="date" name="date" value="${todayStr()}"></label>
    <div class="actions"><button type="submit">إصدار السند</button><button type="button" class="ghost" onclick="this.closest('.modal-bg').remove()">إلغاء</button></div></form>`);
  bg.querySelector('#epv').onsubmit = async (e) => {
    e.preventDefault(); const f = new FormData(e.target);
    try { const r = await api('/api/acc/emp-pay-requests/' + id + '/issue', 'POST', { bank_account_id: f.get('account'), date: f.get('date') }); bg.remove(); toast('اتصدر سند صرف ' + (r.voucher_no || '') + ' — ' + n2(r.total || 0)); location.hash = '#/acc_vouchers?kind=payment'; router(); }
    catch (er) { toast(er.message, true); }
  };
};
window.empPayReqCancel = async (id) => {
  if (!await appConfirm('إلغاء طلب الصرف؟')) return;
  try { await api('/api/acc/emp-pay-requests/' + id + '/cancel', 'POST', {}); toast('اتلغى الطلب'); router(); } catch (e) { toast(e.message, true); }
};
// إصدار سند صرف الرواتب من الخزينة: الموظف والشهر والمبلغ وتوقيع الاستلام، والقيد مدين ذمة الموظف / دائن الخزنة
async function payrollVoucherModal(month) {
  if (state.me && state.me.role !== 'admin') return toast('إصدار سندات الصرف من صلاحية المدير', true);
  const [reqs, tr] = await Promise.all([api('/api/acc/payroll-requests'), api('/api/acc/treasury')]);
  const r = (reqs || []).find((x) => x.month === month);
  if (!r) return toast('لا يوجد طلب صرف لهذا الشهر', true);
  const bg = modal('سندات صرف رواتب ' + month, `<form id="pvmForm" style="display:block">
    <p style="margin:0 0 8px">الشهر: <b>${esc(month)}</b> · هيتصدر سند لكل موظف لوحده بمبلغه</p>
    <table class="grid" style="width:100%;margin-bottom:10px"><thead><tr><th>الموظف</th><th>المبلغ</th></tr></thead><tbody>${r.employees.map((e) => `<tr><td>${esc(e.name)}</td><td class="num">${n2(e.net)}</td></tr>`).join('')}</tbody><tfoot><tr><td>الإجمالي</td><td class="num">${n2(r.total)}</td></tr></tfoot></table>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;align-items:end">
      <label class="f">التاريخ<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(todayStr())}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="date" value="${todayStr()}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
      <label class="f">الطريقة<select name="method"><option value="cash">نقدي</option><option value="bank">تحويل بنكي</option></select></label>
      <label class="f"><span id="pvmAccL">الخزينة</span><select name="account"></select></label>
    </div>
    <div class="actions"><button type="submit">إصدار السندات</button><button type="button" class="ghost" onclick="this.closest('.modal-bg').remove()">إلغاء</button></div></form>`);
  const f = bg.querySelector('#pvmForm');
  const sync = () => { const m = f.method.value; f.account.innerHTML = tr.filter((x) => x.kind === (m === 'bank' ? 'bank' : 'cash')).map((x) => `<option value="${x.id}">${esc(x.name)} · ${n2(x.balance)}</option>`).join(''); bg.querySelector('#pvmAccL').textContent = m === 'bank' ? 'الحساب البنكي' : 'الخزينة'; };
  f.method.onchange = sync; sync();
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    try {
      const o = await api('/api/acc/payroll-voucher', 'POST', { month, date: f.date.value, method: f.method.value, bank_account_id: f.account.value });
      bg.remove();
      modal('تم إصدار ' + o.vouchers.length + ' سند صرف', `<p style="margin:0 0 8px">الشهر: <b>${esc(month)}</b> · الإجمالي: <b>${n2(o.total)}</b> ج.م</p>
        <table class="grid" style="width:100%;margin-bottom:10px"><thead><tr><th>السند</th><th>الموظف</th><th>المبلغ</th><th class="no-print"></th></tr></thead><tbody>
        ${o.vouchers.map((v) => `<tr><td>${esc(v.voucher_no)}</td><td>${esc(v.employee)}</td><td class="num">${n2(v.total)}</td><td class="no-print"><a href="#/acc_voucher?no=${encodeURIComponent(v.voucher_no)}" onclick="this.closest('.modal-bg').remove()">عرض وطباعة</a></td></tr>`).join('')}
        </tbody></table>
        <div class="actions"><button class="ghost" onclick="this.closest('.modal-bg').remove();router()">إغلاق</button></div>`);
    } catch (e) { toast(e.message, true); }
  };
}
// تعديل سند: التاريخ والطريقة والخزنة/البنك والملاحظة — القيد بيتعدّل في نفس القيد بنفس رقمه
async function voucherEditModal(no) {
  const [v, tr] = await Promise.all([api('/api/acc/vouchers/' + encodeURIComponent(no)), api('/api/acc/treasury')]);
  if (!v || !v.v2) return toast('هذا السند ليس من السندات القابلة للتعديل', true);
  if (v.status !== 'posted') return toast('السند ملغي — لا يوجد تعديل', true);
  const payLine = (v.lines || []).find((l) => l.ltype === 'salary');
  const single = (v.lines || []).length === 1 && !payLine;
  const cur = v.treasury_account_id || null;
  const bg = modal('تعديل السند ' + no, `<form id="veForm" style="display:block">
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;align-items:end">
      <label class="f">التاريخ<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(esc(v.date))}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="date" value="${esc(v.date)}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
      <label class="f">الطريقة<select name="method"><option value="cash"${v.method === 'bank' ? '' : ' selected'}>نقدي</option><option value="bank"${v.method === 'bank' ? ' selected' : ''}>تحويل بنكي</option></select></label>
      <label class="f"><span id="veAccL">${v.method === 'bank' ? 'الحساب البنكي' : 'الخزينة'}</span><select name="account"></select></label>
      ${single ? `<label class="f">المبلغ<input name="amount" type="number" step="0.01" min="0.01" value="${n2(v.lines[0].amount).replace(/,/g, '')}"></label>` : payLine ? `<label class="f">المبلغ (راتب — ثابت = صافي المسير)<input value="${n2(v.total)}" disabled></label>` : `<label class="f">المبلغ (أكتر من سطر — ثابت)<input value="${n2(v.total)}" disabled></label>`}
    </div>
    <label class="f">ملاحظة<input name="note" value="${esc(v.note || '')}"></label>
    <div class="actions"><button type="submit">حفظ التعديل</button><button type="button" class="ghost" onclick="this.closest('.modal-bg').remove()">إلغاء</button></div></form>`);
  const f = bg.querySelector('#veForm');
  const sync = () => {
    const m = f.method.value;
    f.account.innerHTML = tr.filter((x) => x.kind === (m === 'bank' ? 'bank' : 'cash')).map((x) => `<option value="${x.id}"${String(x.id) === String(cur) ? ' selected' : ''}>${esc(x.name)} · ${n2(x.balance)}</option>`).join('');
    bg.querySelector('#veAccL').textContent = m === 'bank' ? 'الحساب البنكي' : 'الخزينة';
  };
  f.method.onchange = sync; sync();
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    const payload = {date: f.date.value, method: f.method.value, bank_account_id: f.account.value, note: f.note.value};
    if (single && f.amount) payload.amount = Number(f.amount.value);
    try {
      const r = await api('/api/acc/vouchers/' + encodeURIComponent(no) + '/edit', 'PUT', payload);
      bg.remove();
      toast('اتعدّل السند ' + r.no + ' — نفس القيد بنفس رقمه');
      router();
    } catch (e) { toast(e.message, true); }
  };
}
function payChequeModal(no) {
  api('/api/acc/treasury').then((tr) => {
    const bg = modal('سداد شيك ' + no, `<form id="pcForm"><label class="f">السداد من<select name="acc">${tr.map((t) => `<option value="${t.id}">${esc(t.name)}</option>`).join('')}</select></label>
      <label class="f">تاريخ السداد<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(todayStr())}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="date" value="${todayStr()}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
      <div class="actions"><button type="submit">تأكيد السداد</button><button type="button" class="ghost" onclick="this.closest('.modal-bg').remove()">إلغاء</button></div></form>`);
    bg.querySelector('#pcForm').onsubmit = async (ev) => { ev.preventDefault(); const fd = new FormData(ev.target);
      try { await api('/api/acc/vouchers/' + encodeURIComponent(no) + '/pay', 'POST', { bank_account_id: fd.get('acc'), date: fd.get('date') }); bg.remove(); toast('تم سداد الشيك'); router(); } catch (e) { toast(e.message, true); } };
  });
}
function ochModal(id, act) {
  const T = { deposit: 'إيداع الشيك بالبنك', collect: 'تحصيل الشيك', pay: 'سداد الشيك' };
  // v1056: تحصيل/سداد شيك بنكي بيتعمل على حساب بنكي — الخزنة النقدية مش الافتراضي (بترجع للكل لو مفيش بنك)
  (act === 'deposit' ? Promise.resolve([]) : api('/api/acc/treasury?kind=bank').then((r) => (r && r.length ? r : api('/api/acc/treasury')))).then((tr) => {
    const bg = modal(T[act], `<form id="ocForm">${act === 'deposit' ? '<p class="muted">الشيك هيتنقل من «أوراق القبض» إلى «شيكات تحت التحصيل».</p>' : `<label class="f">${act === 'pay' ? 'السداد من' : 'الإيداع في'}<select name="acc">${tr.map((t) => `<option value="${t.id}">${esc(t.name)}</option>`).join('')}</select></label>`}
      <label class="f">التاريخ<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(todayStr())}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="date" value="${todayStr()}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
      <div class="actions"><button type="submit">تأكيد</button><button type="button" class="ghost" onclick="this.closest('.modal-bg').remove()">إلغاء</button></div></form>`);
    bg.querySelector('#ocForm').onsubmit = async (ev) => { ev.preventDefault(); const fd = new FormData(ev.target);
      try { await api('/api/acc/open-cheques/' + id + '/' + act, 'POST', { bank_account_id: fd.get('acc'), date: fd.get('date') }); bg.remove(); toast('تم'); router(); } catch (e) { toast(e.message, true); } };
  });
}
async function ochUndo(id) { if (!await appConfirm('رجوع خطوة عن آخر عملية على الشيك؟ هيتعمل قيد عكسي.')) return; try { await api('/api/acc/open-cheques/' + id + '/undo', 'POST', {}); toast('اترجع'); router(); } catch (e) { toast(e.message, true); } }
function depositChequeModal(no) {
  const bg = modal('إيداع شيك ' + no + ' بالبنك', `<form id="dpForm"><p class="muted">الشيك هيتنقل من «أوراق القبض» إلى «شيكات تحت التحصيل» لحد ما البنك يحصّله.</p>
    <label class="f">تاريخ الإيداع<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(todayStr())}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="date" value="${todayStr()}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
    <div class="actions"><button type="submit">تأكيد الإيداع</button><button type="button" class="ghost" onclick="this.closest('.modal-bg').remove()">إلغاء</button></div></form>`);
  bg.querySelector('#dpForm').onsubmit = async (ev) => { ev.preventDefault(); const fd = new FormData(ev.target);
    try { await api('/api/acc/vouchers/' + encodeURIComponent(no) + '/deposit', 'POST', { date: fd.get('date') }); bg.remove(); toast('تم إيداع الشيك'); router(); } catch (e) { toast(e.message, true); } };
}
function collectChequeModal(no) {
  api('/api/acc/treasury?kind=bank').then((tr) => {
    const bg = modal('تحصيل شيك ' + no, `<form id="ccForm"><label class="f">إيداع في الحساب البنكي<select name="acc">${tr.map((t) => `<option value="${t.id}">${esc(t.name)}</option>`).join('')}</select></label>
      <label class="f">تاريخ التحصيل<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(todayStr())}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="date" value="${todayStr()}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
      <div class="actions"><button type="submit">تأكيد التحصيل</button><button type="button" class="ghost" onclick="this.closest('.modal-bg').remove()">إلغاء</button></div></form>`);
    bg.querySelector('#ccForm').onsubmit = async (ev) => { ev.preventDefault(); const fd = new FormData(ev.target);
      try { await api('/api/acc/vouchers/' + encodeURIComponent(no) + '/collect', 'POST', { bank_account_id: fd.get('acc'), date: fd.get('date') }); bg.remove(); toast('تم تحصيل الشيك'); router(); } catch (e) { toast(e.message, true); } };
  });
}
// ---------- أوراق القبض / أوراق الدفع (شاشة لوحدها) ----------
const CHQ_ST = { pending: ['في المحفظة', '#b45309', '#fef3c7'], deposited: ['تحت التحصيل', '#1d4ed8', '#dbeafe'], collected: ['اتحصّل', '#047857', '#d1fae5'], paid: ['اتسدد', '#047857', '#d1fae5'], endorsed: ['مُظهَّر', '#12868f', '#e6f2f2'], bounced: ['مرتدة', '#b91c1c', '#fee2e2'], void: ['ملغي', '#6b7280', '#e5e7eb'] };
function chqTag(c) { return c.origin === 'opening' ? ['رصيد افتتاحي', '#0a6b73', '#e6f2f2'] : (c.side === 'R' ? ['مستلم من العميل', '#0f766e', '#ccfbf1'] : ['صادر للمورد', '#0f766e', '#ccfbf1']); }
function chqPill(t) { return `<span style="display:inline-block;padding:2px 9px;border-radius:99px;font-size:12px;font-weight:700;color:${t[1]};background:${t[2]}">${t[0]}</span>`; }
function chqDueCls(c) {
  if (!c.due || !['pending', 'deposited'].includes(c.status)) return '';
  const d = Math.round((new Date(c.due + 'T00:00:00') - new Date(todayStr() + 'T00:00:00')) / 86400000);
  return d < 0 ? 'color:#b91c1c;font-weight:700' : d <= 7 ? 'color:#b45309;font-weight:700' : '';
}
function chqKey(c) { return c.origin === 'opening' ? 'o' + c.och_id : 'v' + c.voucher_no; }
async function chequesScreen(side) {
  const view = side === 'R' ? 'acc_chq_recv' : 'acc_chq_pay';
  const sp = new URLSearchParams(location.hash.split('?')[1] || '');
  const orig = sp.get('o') || 'all', stf = sp.get('s') || 'open', q = (sp.get('q') || '').trim();
  const all = await api('/api/acc/cheques?side=' + side);
  window.__chq = all;
  const live = all.filter((c) => c.status !== 'void');
  const byO = live.filter((c) => orig === 'all' || c.origin === orig);
  const open = (c) => c.status === 'pending' || c.status === 'deposited';
  const stKeys = side === 'R' ? ['pending', 'deposited', 'collected', 'endorsed', 'bounced'] : ['pending', 'paid'];
  const sum = (a) => a.reduce((t, c) => t + Number(c.amount || 0), 0);
  const stFilter = (c) => stf === 'all' ? true : stf === 'open' ? open(c) : c.status === stf;
  const shown = byO.filter(stFilter).filter((c) => !q || [c.party_name, c.cheque_no, c.bank, c.voucher_no].some((x) => String(x || '').includes(q)));
  const hash = (o) => { const p = new URLSearchParams({ o: orig, s: stf, q, ...o }); return `location.hash='#/${view}?${p.toString()}'`; };
  const tile = (key, label) => { const a = byO.filter((c) => c.status === key); const on = stf === key; return `<button class="card" style="flex:1;min-width:140px;text-align:right;cursor:pointer;margin:0;padding:12px;color:inherit;font:inherit;background:#fff;border:2px solid ${on ? '#0d5c63' : 'transparent'}" onclick="${hash({ s: key })}"><div class="muted" style="font-size:13px">${label}</div><div style="font-size:20px;font-weight:800">${n2(sum(a))}</div><div class="muted" style="font-size:12px">${a.length} ورقة</div></button>`; };
  const chip = (t, on, o) => `<button class="sm ${on ? '' : 'ghost'}" onclick="${hash(o)}">${t}</button>`;
  const btns = (c) => {
    const k = esc(chqKey(c)), b = [];
    if (side === 'R') {
      if (c.status === 'pending') { b.push(`<button class="sm" onclick="chqCollect('${k}')">تحصيل</button>`); b.push(`<button class="sm ghost" onclick="chqDeposit('${k}')">إيداع بالبنك</button>`); b.push(`<button class="sm ghost" onclick="chqEndorse('${k}')">تظهير</button>`); }
      else if (c.status === 'deposited') b.push(`<button class="sm" onclick="chqCollect('${k}')">تحصيل</button>`);
      if ((c.status === 'pending' || c.status === 'deposited' || c.status === 'endorsed') && c.origin !== 'opening' && c.voucher_no) b.push(`<button class="sm danger" onclick="chqBounce('${esc(c.voucher_no)}')">ارتداد</button>`);
    } else if (c.status === 'pending') b.push(`<button class="sm" onclick="chqPay('${k}')">سداد</button>`);
    if (['deposited', 'collected', 'paid', 'endorsed'].includes(c.status)) b.push(`<button class="sm ghost" onclick="chqUndo('${k}')">رجوع</button>`);
    if (c.voucher_no) b.push(`<a class="sm ghost" style="text-decoration:none;padding:4px 10px;border-radius:8px;border:1px solid #cbd5e1" href="#/acc_voucher?no=${encodeURIComponent(c.voucher_no)}">السند</a>`);
    return b.join(' ');
  };
  const row = (c) => `<tr><td>${chqPill(chqTag(c))}</td>
    <td><b>${esc(c.party_name || '')}</b>${(c.alloc && c.alloc.length) ? `<div style="font-size:12px;margin-top:3px;color:#0d5c63;font-weight:600">تخصيص: ${c.alloc.map((a) => esc(a.invoice_number || '') + ' ' + n2(a.amount)).join(' · ')}</div>` : ''}<div class="muted" style="font-size:12px;margin-top:3px">${c.journals.length ? c.journals.map((j) => 'قيد <bdi style="white-space:nowrap">' + esc(j.number) + '</bdi> (' + esc(j.stage) + ')').join(' · ') : 'بدون قيد'}</div></td>
    <td style="white-space:nowrap">${esc(c.cheque_no || '-')}</td><td>${esc(c.bank || '-')}</td><td style="white-space:nowrap;${chqDueCls(c)}">${c.due || '-'}</td><td class="num"><b>${n2(c.amount)}</b></td>
    <td>${chqPill(CHQ_ST[c.status] || CHQ_ST.pending)}${c.status === 'endorsed' ? `<div class="muted" style="font-size:12px;margin-top:3px">إلى ${esc(c.endorsed_to || '')}${c.done_date ? ' · ' + c.done_date : ''}</div>` : ''}${c.account && (c.status === 'collected' || c.status === 'paid') ? `<div class="muted" style="font-size:12px;margin-top:3px">${esc(c.account)}${c.done_date ? ' · ' + c.done_date : ''}</div>` : ''}</td>
    <td><div class="row" style="gap:6px;flex-wrap:wrap">${btns(c)}</div></td></tr>`;
  const title = side === 'R' ? 'أوراق القبض' : 'أوراق الدفع';
  const oLbl = side === 'R' ? 'مستلمة من العملاء' : 'صادرة للموردين';
  render(view, `<div class="card"><div class="report-head"><h2>${title}</h2>${side === 'R' ? `<button class="sm no-print" onclick="chqReceiveModal()">+ استلام أوراق قبض</button><button class="sm ghost no-print" onclick="chqSettleModal('deposit')">إيداع بالبنك</button><button class="sm ghost no-print" onclick="chqSettleModal('collect')">تحصيل</button><button class="sm ghost no-print" onclick="chqSettleModal('bounce')">ارتداد</button><a class="sm ghost no-print" style="text-decoration:none;padding:4px 10px;border-radius:8px;border:1px solid #cbd5e1" href="#/acc_chq_report">تقرير المحصّل وغير المحصّل</a>` : ''}</div>
    <p class="muted" style="font-size:13px;margin:0 0 10px;background:#f1f5f9;padding:8px 10px;border-radius:8px">${side === 'R' ? 'هنا الشيكات المستلمة من العملاء بس: استلام، إيداع بالبنك، تحصيل، ارتداد. السندات النقدية والتحويلات في «سندات القبض والصرف».' : 'هنا الشيكات الصادرة للموردين. السندات النقدية والتحويلات في «سندات القبض والصرف».'}</p>
    <div class="row" style="gap:10px;flex-wrap:wrap;margin-bottom:12px">${stKeys.map((k) => tile(k, side === 'R' ? { pending: 'في المحفظة', deposited: 'تحت التحصيل', collected: 'اتحصّلت', endorsed: 'مُظهَّرة', bounced: 'مرتدة' }[k] : { pending: 'لم اتسددتش', paid: 'اتسددت' }[k])).join('')}</div>
    <div class="row no-print" style="gap:6px;flex-wrap:wrap;margin-bottom:8px">${chip('الكل', orig === 'all', { o: 'all' })}${chip(oLbl, orig === 'received', { o: 'received' })}${chip('أرصدة افتتاحية', orig === 'opening', { o: 'opening' })}</div>
    <div class="row no-print" style="gap:6px;flex-wrap:wrap;margin-bottom:10px;align-items:center">${chip('المفتوحة', stf === 'open', { s: 'open' })}${chip('الكل', stf === 'all', { s: 'all' })}${stKeys.map((k) => chip(CHQ_ST[k][0], stf === k, { s: k })).join('')}
      <input id="chqQ" value="${esc(q)}" placeholder="بحث: عميل أو رقم شيك أو بنك" style="flex:1;min-width:180px;max-width:320px" onkeydown="if(event.key==='Enter'){location.hash='#/${view}?o=${orig}&s=${stf}&q='+encodeURIComponent(this.value)}"></div>
    ${shown.length ? `<div style="overflow-x:auto"><table class="grid" style="width:100%"><thead><tr><th>النوع</th><th>${side === 'R' ? 'العميل' : 'المورد'} / القيود</th><th>رقم الشيك</th><th>البنك</th><th>الاستحقاق</th><th>المبلغ</th><th>الحالة</th><th></th></tr></thead><tbody>${shown.map(row).join('')}</tbody>
      <tfoot><tr><td colspan="5"><b>الإجمالي (${shown.length})</b></td><td class="num"><b>${n2(sum(shown))}</b></td><td colspan="2"></td></tr></tfoot></table></div>` : '<p class="muted">لا توجد أوراق هنا.</p>'}
    <p class="muted" style="font-size:13px;margin-top:10px">${side === 'R' ? 'الشيك المستلم بيتسجل بزرار «+ استلام أوراق قبض» (القيد: مدين أوراق القبض / دائن العميل). التحصيل ممكن يكون نقدي في خزنة أو في حساب بنك، والإيداع بالبنك اختياري.' : 'الشيك الصادر بيتسجل من سند الدفع، والسداد من خزنة أو بنك.'} الأوراق الافتتاحية مبلغها محسوب في القيد الافتتاحي.</p></div>`);
}
async function chqBounce(no) {
  if (!await appConfirm('ارتداد الشيك؟ هيتعمل قيد عكسي والمبلغ يرجع على حساب العميل.')) return;
  try { await api('/api/acc/vouchers/' + encodeURIComponent(no) + '/bounce', 'POST', {}); toast('اتسجل الارتداد'); router(); } catch (e) { toast(e.message, true); }
}
window.chqBounce = chqBounce;
let __banks = null;
async function chqBanks() { if (!__banks) __banks = await api('/api/acc/banks').catch(() => ({ banks: [], last: {} })); return __banks; }
function bankNorm(s) { return String(s || '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[\u064B-\u0652]/g, '').toLowerCase(); }
function bankSortKey(s) { return String(s || '').replace(/^البنك\s*/, '').replace(/^بنك\s*/, '').replace(/^ال/, '').trim(); }
function bankWire(row, data) {
  const inp = row.querySelector('[name=bank]'); const list = row.querySelector('.bank-list'); if (!inp || !list) return;
  const all = [...new Set((data.banks || []).map((b) => String(b).trim()).filter(Boolean))].sort((a, b) => bankSortKey(a).localeCompare(bankSortKey(b), 'ar'));
  const extra = [];
  const names = () => [...all, ...extra];
  const draw = () => { const q = inp.value.trim();
    const f = names().filter((b) => !q || bankNorm(b).includes(bankNorm(q)));
    list.innerHTML = f.slice(0, 60).map((b) => `<div data-v="${esc(b)}">${esc(b)}</div>`).join('');
    if (q && !names().includes(q)) list.insertAdjacentHTML('beforeend', `<div data-new="1" style="color:#0d5c63;font-weight:700">+ إضافة «${esc(q)}» كبنك جديد (في الخزائن والبنوك)</div>`);
    list.classList.add('open'); };
  inp.onfocus = draw; inp.oninput = draw;
  list.onclick = async (ev) => { const t = ev.target.closest('[data-v],[data-new]'); if (!t) return;
    if (t.dataset.new) { const n = inp.value.trim(); inp.value = n; list.classList.remove('open'); try { await api('/api/acc/treasury', 'POST', { kind: 'bank', name: n }); if (!all.includes(n) && !extra.includes(n)) extra.push(n); } catch (e) {} return; }
    inp.value = t.dataset.v; list.classList.remove('open'); };
  inp.onblur = () => setTimeout(() => list.classList.remove('open'), 200);
}
async function chqReceiveModal() {
  const cus = await api('/api/acc/parties?kind=customer').catch(() => []);
  const bd = await chqBanks();
  if (!cus.length) return toast('ضيف عميل الأول من شاشة العملاء', true);
  const opts = cus.map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join('');
  const rowHtml = (i) => `<div class="chq-row" style="border:1px solid #cbd5e1;border-radius:10px;padding:8px;margin-bottom:8px;background:#fff">
    <div style="display:flex;justify-content:space-between;align-items:center"><b>شيك ${i}</b><button type="button" class="sm ghost" data-del>حذف</button></div>
    <label class="f">العميل<select name="party">${opts}</select></label>
    <label class="f">رقم الشيك<input name="no"></label>
    <label class="f">البنك</label><div class="bank-pick"><input name="bank" autocomplete="off" placeholder="اختار بنك أو اكتب للبحث"><div class="bank-list"></div></div>
    <label class="f">تاريخ الاستحقاق<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="due" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
    <label class="f">المبلغ<input name="amount" type="number" step="0.01" min="0"></label>
    <label class="f">ملاحظة / المندوب<input name="note"></label>
    <div style="margin-top:6px;border-top:1px dashed #cbd5e1;padding-top:6px">
      <div class="muted" style="font-size:12px">تخصيص على فواتير العميل (اختياري) — الباقي بيتسجل دفعة على الحساب.</div>
      <div data-alloc><div class="muted" style="font-size:12px">اختار العميل الأول.</div></div>
    </div></div>`;
  const bg = modal('استلام أوراق قبض', `<form id="crForm" style="display:block">
    <label class="f">التاريخ<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(todayStr())}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="date" value="${todayStr()}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
    <div id="crRows"></div>
    <button type="button" class="sm ghost" id="crAdd">+ شيك جديد</button>
    <p style="margin:10px 0 4px">عدد الشيكات: <b id="crCnt">0</b> · الإجمالي: <b id="crTot">0.00</b> جنيه</p>
    <p class="muted" style="font-size:13px">القيد: مدين أوراق القبض / دائن العميل، والشيك يظهر «في المحفظة». التخصيص بيخصم من متبقي الفاتورة، ولو الشيك ارتد أو اتلغى بيرجع المتبقي زي ما كان.</p>
    <div class="actions"><button type="submit">حفظ</button><button type="button" class="ghost" onclick="this.closest('.modal-bg').remove()">إلغاء</button></div></form>`);
  const box = bg.querySelector('#crRows');
  const upd = () => { const rs = [...box.querySelectorAll('.chq-row')]; rs.forEach((r, i) => { r.querySelector('b').textContent = 'شيك ' + (i + 1); });
    bg.querySelector('#crCnt').textContent = rs.length; bg.querySelector('#crTot').textContent = n2(rs.reduce((t, r) => t + Number(r.querySelector('[name=amount]').value || 0), 0)); };
  // فواتير العميل المفتوحة للتخصيص (بيع بس، مش مردودات)
  const loadAlloc = async (r) => {
    const ab = r.querySelector('[data-alloc]');
    const pid = Number(r.querySelector('[name=party]').value);
    if (!pid) { ab.innerHTML = ''; return; }
    ab.innerHTML = '<div class="muted" style="font-size:12px">جاري تحميل الفواتير…</div>';
    const invs = await api('/api/acc/invoices?party_id=' + pid + '&kind=sale').catch(() => []);
    const open = (invs || []).filter((i) => i.status === 'posted' && (i.kind || 'sale') === 'sale' && Number(i.remaining) > 0.004);
    if (!open.length) { ab.innerHTML = '<div class="muted" style="font-size:12px">لا توجد فواتير مفتوحة لهذا العميل — سيُسجل الشيك دفعة على الحساب.</div>'; return; }
    ab.innerHTML = open.map((i) => `<div style="display:flex;gap:8px;align-items:center;margin:2px 0"><label style="flex:1 1 auto;font-size:13px"><input type="checkbox" class="crChk" value="${i.id}" data-rem="${i.remaining}"> ${esc(i.number)} · متبقي ${n2(i.remaining)}</label><input class="crAmt" data-inv="${i.id}" type="number" step="0.01" min="0" placeholder="المبلغ" style="width:120px" disabled></div>`).join('');
    ab.querySelectorAll('.crChk').forEach((chk) => {
      chk.onchange = () => {
        const inp = ab.querySelector('.crAmt[data-inv="' + chk.value + '"]');
        if (!inp) return;
        inp.disabled = !chk.checked;
        if (chk.checked && !Number(inp.value)) inp.value = Number(chk.dataset.rem || 0).toFixed(2);
        if (!chk.checked) inp.value = '';
      };
    });
  };
  const add = () => { const d = document.createElement('div'); d.innerHTML = rowHtml(box.children.length + 1); const r = d.firstElementChild; box.appendChild(r);
    r.querySelector('[data-del]').onclick = () => { if (box.children.length > 1) { r.remove(); upd(); } };
    r.querySelector('[name=amount]').oninput = upd;
    bankWire(r, bd);
    const psel = r.querySelector('[name=party]');
    psel.onchange = () => { const b = r.querySelector('[name=bank]'); if (!b.value.trim()) b.value = (bd.last || {})[psel.value] || ''; loadAlloc(r); };
    if (box.children.length > 1) { const prev = box.children[box.children.length - 2]; psel.value = prev.querySelector('[name=party]').value; r.querySelector('[name=bank]').value = prev.querySelector('[name=bank]').value; }
    else { const b = r.querySelector('[name=bank]'); if (!b.value.trim()) b.value = (bd.last || {})[psel.value] || ''; }
    loadAlloc(r);
    upd(); };
  bg.querySelector('#crAdd').onclick = add; add();
  bg.querySelector('#crForm').onsubmit = async (ev) => { ev.preventDefault();
    const rows = [...box.querySelectorAll('.chq-row')].map((r) => {
      const amount = Number(r.querySelector('[name=amount]').value || 0);
      const allocs = [...r.querySelectorAll('.crChk')].filter((c) => c.checked).map((c) => {
        const inp = r.querySelector('.crAmt[data-inv="' + c.value + '"]');
        return { invoice_id: Number(c.value), amount: Number(inp ? inp.value : 0) || 0 };
      }).filter((a) => a.amount > 0);
      return { party_id: Number(r.querySelector('[name=party]').value), cheque_no: r.querySelector('[name=no]').value, bank: r.querySelector('[name=bank]').value, due: r.querySelector('[name=due]').value, amount, note: r.querySelector('[name=note]').value, allocs };
    });
    const over = rows.find((r) => r.allocs.reduce((t, a) => t + a.amount, 0) > Number(r.amount) + 0.004);
    if (over) return toast('التخصيص على الفواتير أكبر من مبلغ الشيك رقم ' + (rows.indexOf(over) + 1), true);
    try {
      const res = await api('/api/acc/cheques/receive', 'POST', { date: ev.target.date.value, rows });
      __banks = null; bg.remove();
      const al = res.cheques.filter((c) => c.allocs && c.allocs.length).map((c) => `<li>شيك ${esc(c.cheque_no)} (${esc(c.voucher_no)}): ${c.allocs.map((a) => 'فاتورة ' + esc(a.invoice_number || '') + ' ' + n2(a.amount)).join(' · ')}</li>`).join('');
      modal('تم حفظ أوراق القبض', `<p>عدد الشيكات: <b>${res.count}</b> · الإجمالي: <b>${n2(res.total)}</b> جنيه</p>${al ? '<p>التخصيص على الفواتير:</p><ul>' + al + '</ul>' : '<p class="muted">لا يوجد تخصيص على فواتير — الشيكات اتسجلت في المحفظة.</p>'}
        <div class="actions"><button onclick="this.closest('.modal-bg').remove();router()">تمام</button></div>`);
      router();
    } catch (e) { toast(e.message, true); } };
}
window.chqReceiveModal = chqReceiveModal;
// سداد أوراق القبض (مستند بعدة شيكات): إيداع بالبنك / تحصيل / ارتداد، زي شاشة «تسجيل سداد أوراق القبض» في نظامه
async function chqSettleModal(type) {
  const all = (window.__chq && window.__chq.length ? window.__chq : await api('/api/acc/cheques?side=R'));
  window.__chq = all;
  const okSt = type === 'deposit' ? ['pending'] : ['pending', 'deposited'];
  const pool = all.filter((c) => okSt.includes(c.status) && !(type === 'bounce' && (c.origin === 'opening' || !c.voucher_no)));
  if (!pool.length) return toast(type === 'deposit' ? 'لا توجد شيكات في المحفظة' : 'لا توجد شيكات مفتوحة', true);
  const tr = type === 'collect' ? await api('/api/acc/treasury') : [];
  const T = { deposit: ['إيداع بالبنك', 'الشيك بيتنقل من «أوراق القبض» (1104) إلى «شيكات تحت التحصيل» (1105): مدين 1105 / دائن 1104.'], collect: ['تحصيل', 'مدين الخزنة أو البنك / دائن 1105 (والشيك الذي لم يُصرف بعد يُحصَّل مباشرة من 1104).'], bounce: ['ارتداد / رد الشيك', 'قيد عكسي للاستلام والدين يرجع على العميل، والشيك يظهر «مرتدة».'] }[type];
  const popts = pool.map((c) => `<option value="${esc(chqKey(c))}">${esc(c.party_name || '')} · ${esc(c.cheque_no || '-')} · ${n2(c.amount)} · ${c.due || '-'}${c.status === 'deposited' ? ' (تحت التحصيل)' : ''}</option>`).join('');
  const rowHtml = () => `<div class="chq-row" style="border:1px solid #cbd5e1;border-radius:10px;padding:8px;margin-bottom:8px;background:#fff">
    <div style="display:flex;justify-content:space-between;align-items:center"><b>شيك</b><button type="button" class="sm ghost" data-del>حذف</button></div>
    <label class="f">الشيك<select name="chq"><option value="">اختر الشيك...</option>${popts}</select></label>
    <div class="muted" data-info style="font-size:13px;margin:4px 0"></div>
    ${type === 'collect' ? `<label class="f">اتحصّل في<select name="acc">${tr.map((t) => `<option value="${t.id}">${t.kind === 'bank' ? 'بنك: ' : 'خزنة: '}${esc(t.name)}</option>`).join('')}</select></label>` : ''}</div>`;
  const bg = modal('سداد أوراق القبض: ' + T[0], `<form id="stForm" style="display:block">
    <label class="f">التاريخ<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(todayStr())}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="date" value="${todayStr()}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
    <div id="stRows"></div><button type="button" class="sm ghost" id="stAdd">+ شيك</button>
    <p style="margin:10px 0 4px">عدد الشيكات: <b id="stCnt">0</b> · الإجمالي: <b id="stTot">0.00</b> جنيه</p>
    <p class="muted" style="font-size:13px">${T[1]}</p>
    <div class="actions"><button type="submit">حفظ</button><button type="button" class="ghost" onclick="this.closest('.modal-bg').remove()">إلغاء</button></div></form>`);
  const box = bg.querySelector('#stRows');
  const upd = () => { const rs = [...box.querySelectorAll('.chq-row')]; let n = 0, t = 0;
    rs.forEach((r) => { const c = chqFind(r.querySelector('[name=chq]').value); r.querySelector('[data-info]').textContent = c ? 'استحقاق ' + (c.due || '-') + ' · بنك العميل: ' + (c.bank || '-') + ' · ' + n2(c.amount) : ''; if (c) { n++; t += Number(c.amount || 0); } });
    bg.querySelector('#stCnt').textContent = n; bg.querySelector('#stTot').textContent = n2(t); };
  const add = () => { const d = document.createElement('div'); d.innerHTML = rowHtml(); const r = d.firstElementChild; box.appendChild(r);
    r.querySelector('[data-del]').onclick = () => { if (box.children.length > 1) { r.remove(); upd(); } };
    r.querySelector('[name=chq]').onchange = upd; upd(); };
  bg.querySelector('#stAdd').onclick = add; add();
  bg.querySelector('#stForm').onsubmit = async (ev) => { ev.preventDefault();
    const items = [...box.querySelectorAll('.chq-row')].map((r) => ({ k: r.querySelector('[name=chq]').value, acc: (r.querySelector('[name=acc]') || {}).value })).filter((x) => x.k);
    if (!items.length) return toast('اختار شيك واحد على الأقل', true);
    if (new Set(items.map((x) => x.k)).size !== items.length) return toast('شيك متكرر في المستند', true);
    const date = ev.target.date.value; let done = 0;
    try {
      for (const it of items) { const c = chqFind(it.k); await chqPost(c, type === 'bounce' ? 'bounce' : type, type === 'collect' ? { bank_account_id: it.acc, date } : { date }); done++; }
      bg.remove(); toast('تم: ' + done + ' شيك'); router();
    } catch (e) { toast((done ? 'اتنفذ ' + done + ' وبعدين وقف: ' : '') + e.message, true); if (done) router(); } };
}
window.chqSettleModal = chqSettleModal;
VIEWS.acc_chq_recv = () => chequesScreen('R');
VIEWS.acc_chq_pay = () => chequesScreen('P');

// ---------- تقرير أوراق القبض: محصّلة / تحت التحصيل / في المحفظة (قراءة فقط) ----------
VIEWS.acc_chq_report = async () => {
  const sp = new URLSearchParams(location.hash.split('?')[1] || '');
  const from = sp.get('from') || '', to = sp.get('to') || '';
  const r = await api('/api/acc/reports/notes-receivable' + (from || to ? `?from=${from}&to=${to}` : ''));
  const co = r.company || (state.settings && state.settings.company_name) || '';
  const sum = (a) => a.reduce((t, c) => t + Number(c.amount || 0), 0);
  const tile = (label, amount, n, color) => `<div class="card" style="flex:1;min-width:150px;margin:0;padding:12px;border-top:4px solid ${color}"><div class="muted" style="font-size:13px">${label}</div><div style="font-size:21px;font-weight:800">${n2(amount)}</div><div class="muted" style="font-size:12px">${n} ورقة</div></div>`;
  const detail = (c, kind) => {
    if (kind === 'endorsed') return 'إلى ' + esc(c.endorsed_to || '-') + (c.done_date ? ' · ' + c.done_date : '');
    if (kind === 'collected') return `${esc(c.account || '-')}${c.done_date ? ' · ' + c.done_date : ''}`;
    if (kind === 'deposited') return c.deposited_date ? 'مودع ' + c.deposited_date : 'تحت التحصيل';
    if (!c.due) return '-';
    const d = Math.round((new Date(c.due + 'T00:00:00') - new Date(todayStr() + 'T00:00:00')) / 86400000);
    return d < 0 ? `متأخر ${-d} يوم` : d === 0 ? 'يستحق اليوم' : `باقي ${d} يوم`;
  };
  const row = (c, kind) => `<tr><td><b>${esc(c.party_name)}</b>${c.alloc ? `<div style="font-size:12px;margin-top:3px;color:#0d5c63;font-weight:600">تخصيص: ${esc(c.alloc)}</div>` : ''}<div class="muted" style="font-size:12px;margin-top:3px">${c.origin === 'opening' ? 'رصيد افتتاحي' : 'مستلم من العميل'}${c.journals ? ' · <span style="white-space:nowrap">' + esc(c.journals) + '</span>' : ''}</div></td>
    <td style="white-space:nowrap">${esc(c.cheque_no || '-')}</td><td style="white-space:nowrap">${esc(c.bank || '-')}</td>
    <td style="white-space:nowrap">${c.due || '-'}</td><td class="num"><b>${n2(c.amount)}</b></td>
    <td style="white-space:nowrap;${kind === 'portfolio' && c.due && new Date(c.due + 'T00:00:00') < new Date(todayStr() + 'T00:00:00') ? 'color:#b91c1c;font-weight:700' : ''}">${chqPill(CHQ_ST[c.status] || CHQ_ST.pending)}</td>
    <td style="white-space:nowrap">${detail(c, kind)}</td></tr>`;
  const card = (c, kind) => `<div style="border:1px solid #e2e8f0;border-radius:10px;padding:10px;margin-bottom:8px;background:#fff">
      <div style="display:flex;justify-content:space-between;gap:8px;align-items:baseline"><b>${esc(c.party_name)}</b><b style="white-space:nowrap">${n2(c.amount)}</b></div>
      <div class="muted" style="font-size:12px;margin-top:4px">شيك ${esc(c.cheque_no || '-')} · ${esc(c.bank || '-')}${c.due ? ' · استحقاق ' + c.due : ''}</div>
      ${c.alloc ? `<div style="font-size:12px;margin-top:4px;color:#0d5c63;font-weight:600">تخصيص: ${esc(c.alloc)}</div>` : ''}
      <div style="margin-top:6px;display:flex;gap:8px;align-items:center;flex-wrap:wrap">${chqPill(CHQ_ST[c.status] || CHQ_ST.pending)}<span class="muted" style="font-size:12px">${detail(c, kind)}</span></div>
      <div class="muted" style="font-size:11px;margin-top:4px">${c.origin === 'opening' ? 'رصيد افتتاحي' : 'مستلم من العميل'}${c.journals ? ' · ' + esc(c.journals) : ''}</div></div>`;
  const sec = (title, list, kind, color) => `<h3 style="margin:16px 0 6px;color:${color}">${title} <span class="muted" style="font-weight:400;font-size:13px">(${list.length} ورقة · ${n2(sum(list))} جنيه)</span></h3>
    ${list.length ? `<div class="table-wrap nr-tbl"><table class="grid" style="width:100%"><thead><tr><th>العميل / القيود</th><th>رقم الشيك</th><th>البنك</th><th>الاستحقاق</th><th>المبلغ</th><th>الحالة</th><th>التفاصيل</th></tr></thead><tbody>${list.map((c) => row(c, kind)).join('')}</tbody></table></div><div class="nr-cards">${list.map((c) => card(c, kind)).join('')}</div>` : '<p class="muted">لا توجد أوراق في هذا القسم.</p>'}`;
  render('acc_chq_report', `<div class="no-print docbar">
      <button class="sm ghost" onclick="location.hash='#/acc_chq_recv'">رجوع لأوراق القبض</button>
      <button class="sm" onclick="window.print()">🖨 طباعة / حفظ PDF</button>
      <button class="sm ghost" id="nrXl">⬇ Excel</button>
      <form class="row" style="gap:8px;align-items:flex-end;margin:0" onsubmit="event.preventDefault();location.hash='#/acc_chq_report?from='+this.from.value+'&to='+this.to.value">
        <label class="f">من<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(from)}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="from" value="${from}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
        <label class="f">إلى<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(to)}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="to" value="${to}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
        <button type="submit" class="sm">عرض</button>
        ${from || to ? `<button type="button" class="sm ghost" onclick="location.hash='#/acc_chq_report'">كل الفترات</button>` : ''}
      </form></div>
    <div class="card print-area"><h2 style="text-align:center;margin-bottom:2px">تقرير أوراق القبض: المحصّلة وغير المحصّلة</h2>
      <p style="text-align:center" class="muted">${esc(co)} · بتاريخ ${todayStr()}${from || to ? ` · الفترة ${from || 'من البداية'} إلى ${to || 'الآن'}` : ''}</p>
      <div class="nr-tiles" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(165px,1fr));gap:10px;margin:12px 0">${tile('إجمالي أوراق القبض', r.totals.all, r.counts.all, '#0d5c63')}${tile('محصّلة', r.totals.collected, r.counts.collected, '#047857')}${tile('تحت التحصيل', r.totals.deposited, r.counts.deposited, '#1d4ed8')}${tile('غير محصّلة (في المحفظة)', r.totals.portfolio, r.counts.portfolio, '#b45309')}${tile('مُظهَّرة لموردين', r.totals.endorsed, r.counts.endorsed, '#12868f')}</div>
      ${sec('أوراق القبض المحصّلة', r.collected, 'collected', '#047857')}
      ${sec('أوراق القبض تحت التحصيل (مودعة بالبنك ولم اتحصّلتش)', r.deposited, 'deposited', '#1d4ed8')}
      ${sec('أوراق القبض غير المحصّلة (في المحفظة)', r.portfolio, 'portfolio', '#b45309')}
      ${sec('أوراق القبض المُظهَّرة لموردين (خرجت من المحفظة)', r.endorsed, 'endorsed', '#12868f')}
      <p class="muted" style="font-size:13px;margin-top:14px">«غير المحصّلة» = الشيكات اللي بعد في المحفظة. الشيكات المودعة بالبنك تحت التحصيل بتظهر في سطر لوحدها. الفلتر بالتاريخ بيستخدم تاريخ الاستحقاق لغير المحصّلة وتاريخ التحصيل للمحصّلة. الأرقام من القيود المسجّلة، لا يوجد أي تعديل على الدفاتر.</p></div>`);
  const bx = document.getElementById('nrXl');
  if (bx) bx.onclick = async () => {
    try { const x = await fetch('/api/acc/reports/notes-receivable.xlsx' + (from || to ? `?from=${from}&to=${to}` : ''), { credentials: 'same-origin' }); if (!x.ok) throw new Error('تعذّر تحميل الملف'); const b = await x.blob(); const l = document.createElement('a'); l.href = URL.createObjectURL(b); l.download = 'تقرير-أوراق-القبض.xlsx'; document.body.appendChild(l); l.click(); l.remove(); } catch (e) { toast(e.message, true); }
  };
};
function chqFind(k) { return (window.__chq || []).find((c) => chqKey(c) === k); }
async function chqPost(c, act, body) {
  if (c.origin === 'opening') return api('/api/acc/open-cheques/' + c.och_id + '/' + act, 'POST', body);
  return api('/api/acc/vouchers/' + encodeURIComponent(c.voucher_no) + '/' + act, 'POST', body);
}
function chqInfo(c) { return `<div class="card" style="margin:0 0 10px;padding:10px;background:#f8fafc"><b>${esc(c.party_name || '')}</b> · شيك ${esc(c.cheque_no || '-')}${c.bank ? ' · ' + esc(c.bank) : ''}<br><span class="muted">${n2(c.amount)} · استحقاق ${c.due || '-'}</span></div>`; }
function chqCollect(k) {
  const c = chqFind(k); if (!c) return;
  api('/api/acc/treasury').then((tr) => {
    const bg = modal('تحصيل الشيك', `<form id="cqForm">${chqInfo(c)}<label class="f">اتحصّل في<select name="acc">${tr.map((t) => `<option value="${t.id}">${t.kind === 'bank' ? 'بنك: ' : 'خزنة: '}${esc(t.name)}</option>`).join('')}</select></label>
      <label class="f">تاريخ التحصيل<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(todayStr())}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="date" value="${todayStr()}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
      <p class="muted" style="font-size:13px">${c.status === 'pending' ? 'الشيك لم يُصرف بعد: التحصيل المباشر دون إيداع مسموح (نقدي في خزنة أو بنك).' : 'الشيك مودع بالبنك تحت التحصيل.'}</p>
      <div class="actions"><button type="submit">تأكيد التحصيل</button><button type="button" class="ghost" onclick="this.closest('.modal-bg').remove()">إلغاء</button></div></form>`);
    bg.querySelector('#cqForm').onsubmit = async (ev) => { ev.preventDefault(); const fd = new FormData(ev.target);
      try { await chqPost(c, 'collect', { bank_account_id: fd.get('acc'), date: fd.get('date') }); bg.remove(); toast('تم التحصيل'); router(); } catch (e) { toast(e.message, true); } };
  });
}
function chqDeposit(k) {
  const c = chqFind(k); if (!c) return;
  const bg = modal('إيداع الشيك بالبنك', `<form id="cdForm">${chqInfo(c)}<p class="muted">الشيك هيتنقل من «أوراق القبض» إلى «شيكات تحت التحصيل» لحد ما البنك يحصّله.</p>
    <label class="f">تاريخ الإيداع<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(todayStr())}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="date" value="${todayStr()}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
    <div class="actions"><button type="submit">تأكيد الإيداع</button><button type="button" class="ghost" onclick="this.closest('.modal-bg').remove()">إلغاء</button></div></form>`);
  bg.querySelector('#cdForm').onsubmit = async (ev) => { ev.preventDefault(); const fd = new FormData(ev.target);
    try { await chqPost(c, 'deposit', { date: fd.get('date') }); bg.remove(); toast('تم الإيداع'); router(); } catch (e) { toast(e.message, true); } };
}
function chqEndorse(k) {
  const c = chqFind(k); if (!c) return;
  api('/api/acc/parties?kind=supplier').then((sp) => {
    if (!sp.length) return toast('لا يوجد موردون مسجلين', true);
    const bg = modal('تظهير الشيك لمورد', `<form id="ceForm">${chqInfo(c)}<label class="f">المورد الذي سيستلم الشيك<select name="sup">${sp.map((x) => `<option value="${x.id}">${esc(x.name)} (رصيده ${n2(x.balance)})</option>`).join('')}</select></label>
      <label class="f">تاريخ التظهير<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(todayStr())}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="date" value="${todayStr()}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
      <p class="muted" style="font-size:13px">القيد: مدين المورد / دائن أوراق القبض. الشيك بيخرج من المحفظة ومينفعش يتودع أو يتحصّل بعد كده. لو اترجع الشيك بيتعمل «رجوع» وبيرجع الدين للمورد.</p>
      <div class="actions"><button type="submit">تأكيد التظهير</button><button type="button" class="ghost" onclick="this.closest('.modal-bg').remove()">إلغاء</button></div></form>`);
    bg.querySelector('#ceForm').onsubmit = async (ev) => { ev.preventDefault(); const fd = new FormData(ev.target);
      try { await chqPost(c, 'endorse', { party_id: fd.get('sup'), date: fd.get('date') }); bg.remove(); toast('تم التظهير'); router(); } catch (e) { toast(e.message, true); } };
  });
}
function chqPay(k) {
  const c = chqFind(k); if (!c) return;
  api('/api/acc/treasury').then((tr) => {
    const bg = modal('سداد الشيك', `<form id="cyForm">${chqInfo(c)}<label class="f">السداد من<select name="acc">${tr.map((t) => `<option value="${t.id}">${t.kind === 'bank' ? 'بنك: ' : 'خزنة: '}${esc(t.name)}</option>`).join('')}</select></label>
      <label class="f">تاريخ السداد<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(todayStr())}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="date" value="${todayStr()}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
      <div class="actions"><button type="submit">تأكيد السداد</button><button type="button" class="ghost" onclick="this.closest('.modal-bg').remove()">إلغاء</button></div></form>`);
    bg.querySelector('#cyForm').onsubmit = async (ev) => { ev.preventDefault(); const fd = new FormData(ev.target);
      try { await chqPost(c, 'pay', { bank_account_id: fd.get('acc'), date: fd.get('date') }); bg.remove(); toast('تم السداد'); router(); } catch (e) { toast(e.message, true); } };
  });
}
async function chqUndo(k) {
  const c = chqFind(k); if (!c) return;
  if (!await appConfirm('رجوع خطوة عن آخر عملية على الشيك؟ هيتعمل قيد عكسي.')) return;
  try { await chqPost(c, 'undo', {}); toast('اترجع'); router(); } catch (e) { toast(e.message, true); }
}

function localToday() { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
// ورقة السند المطبوعة (سند صرف/قبض): ترويسة الشركة من الإعدادات، رقم السند والتاريخ ورقم القيد، الطرف،
// المبلغ رقمًا وكتابةً، طريقة الدفع والخزنة/البنك والبيان، جدول السطور، أربع توقيعات، وذيل بتاريخ الطباعة.
function voucherSheet(v) {
  const isR = v.kind === 'receipt' || v.kind === 'supplier_refund';
  const co = sheetCo();
  const ls = v.lines || [];
  const payLs = ls.filter((l) => l.ltype === 'salary');
  const pay = payLs[0];
  const oneEmp = pay && payLs.length === 1 ? String(pay.label || '').replace(/^ذمة: /, '') : '';
  const mm = pay ? /راتب\s+(\d{4}-\d{2})/.exec(pay.note || '') : null;
  const rel = pay ? (oneEmp ? ('راتب شهر' + (mm ? ' ' + mm[1] : '')) : 'مسير رواتب' + (mm ? ' — شهر ' + mm[1] : '')) : v.xkind === 'expense' ? 'مصروف' : v.xkind === 'advance' ? 'سلفة للموظف' : v.xkind === 'custody' ? 'عهدة للموظف' : v.kind === 'refund' ? 'رد مبلغ لعميل' : v.kind === 'supplier_refund' ? 'رد مبلغ من مورد' : '';
  const base = v.xlabel || (isR ? 'سند قبض' : 'سند صرف');
  const title = base + (v.method === 'cash' ? ' نقدية' : v.method === 'bank' ? ' — تحويل بنكي' : v.method === 'cheque' ? ' — شيك' : '');
  const coLines = [co.address ? '<div>' + esc(co.address) + '</div>' : '', co.cr ? '<div>س.ت: <span dir="ltr">' + esc(co.cr) + '</span></div>' : '', co.tax ? '<div>ر.ض: <span dir="ltr">' + esc(co.tax) + '</span></div>' : '', co.taxCard ? '<div>ب.ض: <span dir="ltr">' + esc(co.taxCard) + '</span></div>' : '', (co.phone || co.phone2) ? '<div>ت: <span dir="ltr">' + esc([co.phone, co.phone2].filter(Boolean).join(' / ')) + '</span></div>' : '', co.email ? '<div dir="ltr">' + esc(co.email) + '</div>' : '', co.website ? '<div dir="ltr">' + esc(co.website) + '</div>' : ''].filter(Boolean).join('');
  const p = v.party || {};
  const pInfo = (p.phone ? '<span>ت: ' + esc(p.phone) + '</span>' : '') + (p.tax_id ? '<span>ر.ض: ' + esc(p.tax_id) + '</span>' : '');
  // سند صرف الراتب: سند لكل موظف — الورقة بتطلع اسم الموظف ومبلغه بس، من غير أي موظف تاني
  const rowsHtml = pay
    ? '<tr><td class="d">' + (oneEmp ? 'راتب شهر' + (mm ? ' ' + esc(mm[1]) : '') : 'سداد رواتب' + (mm ? ' مسير ' + esc(mm[1]) : '')) + '</td><td class="n">' + n2(v.total) + '</td></tr>'
    : ls.length
    ? ls.map((l) => '<tr><td class="d">' + esc(l.ltype_label || '') + (l.label ? ' — ' + esc(l.label) : '') + (l.note ? '<div class="muted" style="font-size:.85em">' + esc(l.note) + '</div>' : '') + ((l.allocs && l.allocs.length) ? l.allocs.map((a) => '<div class="muted" style="font-size:.85em">تخصيص على فاتورة ' + esc(a.invoice_number || '') + ' — ' + n2(a.amount) + '</div>').join('') : '') + (l.adv ? '<div class="muted" style="font-size:.85em">حالة الدفعة: ' + esc(l.adv.status_label || '') + ' · المتبقي ' + n2(l.adv.remaining) + (l.adv.order_no ? ' · أمر بيع ' + esc(l.adv.order_no) : '') + '</div>' : '') + '</td><td class="n">' + n2(l.amount) + '</td></tr>').join('')
    : (v.allocations || []).map((a) => '<tr><td class="d">' + (a.invoice_id ? 'تخصيص على فاتورة ' + esc(a.invoice_number || '') : 'دفعة على الحساب') + '</td><td class="n">' + n2(a.amount) + '</td></tr>').join('');
  const chq = v.method === 'cheque'
    ? '<div class="vch-meta"><div><b>شيك رقم:</b> ' + esc(v.cheque_no || '') + '</div>' + (v.cheque_bank ? '<div><b>البنك:</b> ' + esc(v.cheque_bank) + '</div>' : '') + (v.cheque_due ? '<div><b>الاستحقاق:</b> ' + esc(dmyD(v.cheque_due)) + '</div>' : '') + '</div>'
    : '';
  return `<div class="sheet">
    <div class="sheet-head">
      <div class="sheet-logo"><img src="${co.logo ? esc(co.logo) : '/logo.svg'}" alt=""><div><b>${esc(co.name)}</b><small>سند فاينانس | نظام الموارد البشرية والمحاسبة</small></div></div>
      <div class="sheet-co">${coLines}</div>
    </div>
    <div class="sheet-title"><h1>${esc(title)}</h1>${v.status === 'void' ? '<div class="sheet-sub">ملغي</div>' : ''}</div>
    <div class="sheet-meta">
      <div><b>رقم السند:</b> ${esc(v.no)}</div>
      <div><b>التاريخ:</b> ${esc(dmyD(v.date))}</div>
      <div><b>رقم القيد:</b> ${esc(v.journal_no || '—')}</div>
    </div>
    <div class="sheet-party">
      <div class="ph">${isR ? 'استلمنا من' : 'دفعنا إلى'}</div>
      <div class="pb"><b>${pay ? (oneEmp ? esc(oneEmp) : 'رواتب موظفي الشركة') : esc(p.name || '')}</b>${pay ? '' : pInfo}${rel ? '<div class="pa">' + esc(rel) + '</div>' : ''}</div>
    </div>
    <div class="vch-amt"><div class="vch-amt-l">المبلغ</div><div class="vch-amt-n">${n2(v.total)} <small>ج.م</small></div><div class="vch-amt-w">فقط ${esc(tafqeet(v.total))}</div></div>
    <div class="vch-meta">
      <div><b>طريقة ${isR ? 'الاستلام' : 'الدفع'}:</b> ${esc(PAY_METHODS[v.method] || v.method || '')}</div>
      ${v.bank_account ? '<div><b>' + (v.method === 'bank' ? 'الحساب البنكي' : 'الخزينة') + ':</b> ' + esc(v.bank_account) + '</div>' : ''}
      ${v.note ? '<div class="span2"><b>البيان:</b> ' + esc(v.note) + '</div>' : ''}
      ${v.currency && String(v.currency).toUpperCase() !== 'EGP' ? `<div class="span2"><b>بعملة:</b> ${n2(v.fx_amount)} ${esc(v.currency)} · سعر الصرف ${n2(v.fx_rate)} · المقابل ${n2(Number(v.fx_amount) * Number(v.fx_rate))} ج.م${Number(v.doc_rate) && Number(v.doc_rate) !== Number(v.fx_rate) ? ' (سعر الفاتورة ' + n2(v.doc_rate) + ')' : ''}${Number(v.fx_diff) ? ' · فرق محقق ' + (Number(v.fx_diff) > 0 ? 'ربح ' : 'خسارة ') + n2(Math.abs(Number(v.fx_diff))) + ' ج.م' : ''}</div>` : ''}
    </div>
    ${chq}
    <table class="sheet-table">
      <thead><tr><th class="d">البيان</th><th class="n">المبلغ</th></tr></thead>
      <tbody>${rowsHtml || '<tr><td class="d">—</td><td class="n"></td></tr>'}</tbody>
      <tfoot><tr><td class="d">الإجمالي</td><td class="n">${n2(v.total)}</td></tr></tfoot>
    </table>
    ${pay ? `<div class="vch-recv">استلمت أنا الموقع أدناه مبلغ <b>${n2(v.total)} ج.م</b> فقط <b>${esc(tafqeet(v.total))}</b>، وذلك عن ${mm ? 'راتب شهر <b>' + esc(mm[1]) + '</b>' : 'راتب مسير الرواتب'}.</div>` : ''}
    <div class="sheet-sigs"><div class="sg"><span>${pay ? 'توقيع المستلم' : 'المستلم'}</span><i></i>${pay ? '<em>التاريخ: ......../......../................</em>' : ''}</div><div class="sg"><span>أمين الصندوق</span><i></i></div><div class="sg"><span>المحاسب</span><i></i></div><div class="sg"><span>المدير</span><i></i></div></div>
    <div class="sheet-foot"><span>${esc(co.footer || '')}</span><span>طُبع في ${esc(dmyD(localToday()))} · صفحة 1</span></div>
  </div>`;
}
VIEWS.acc_voucher = async () => {
  const dmy = dmyD;
  const spv = new URLSearchParams(location.hash.split('?')[1] || '');
  const no = spv.get('no');
  const v = await api('/api/acc/vouchers/' + encodeURIComponent(no));
  if (!state.settings || !state.settings.company_name) { try { state.settings = await api('/api/settings'); } catch {} }
  const LBL = { receipt: 'سند قبض', payment: 'سند صرف', refund: 'سند رد مبلغ لعميل', supplier_refund: 'سند رد مبلغ من مورد' };
  const isR = v.kind === 'receipt' || v.kind === 'supplier_refund';
  const c = v.company || {};
  const al = v.allocations.map((a) => `<tr class="${a.status === 'void' ? 'muted' : ''}"><td>${a.invoice_id ? `<a href="#/acc_invoice?id=${a.invoice_id}">${esc(a.invoice_number || '')}</a>` : 'دفعة على الحساب'}</td><td class="num">${n2(a.amount)}</td></tr>`).join('');
  render('acc_vouchers', `<div class="no-print docbar"><button class="sm ghost" onclick="history.back()">رجوع</button>${(v.kind === 'payment' && String((state.settings||{}).acc_contracting_mode||'0') === '1') ? `<button class="sm" onclick="location.hash='#/acc_project_alloc?doc_type=voucher&doc_id=${v.id || v.voucher_id}'">توزيع على مشروع</button>` : ''}<button class="sm" onclick="window.print()">طباعة</button><button class="sm ghost" onclick="location.hash='#/acc_vjview?no=${encodeURIComponent(v.no)}&p=1'">طباعة القيد</button>
      ${(v.lines || []).some((l) => l.ltype === 'custody' && l.employee_id) ? `<button class="sm" onclick="custodySettleModal(${(v.lines || []).filter((l) => l.ltype === 'custody' && l.employee_id)[0].employee_id})">تسوية العهدة</button>` : ''}
      ${v.status === 'posted' && v.cheque_status === 'pending' ? (v.kind === 'payment' ? `<button class="sm" onclick="payChequeModal('${esc(v.no)}')">سداد الشيك</button>` : `<button class="sm" onclick="depositChequeModal('${esc(v.no)}')">إيداع بالبنك</button>`) : ''}${v.status === 'posted' && v.cheque_status === 'deposited' ? `<button class="sm" onclick="collectChequeModal('${esc(v.no)}')">تم تحصيل الشيك</button>` : ''}
      ${v.status === 'posted' && v.v2 && can('edit_doc') ? `<button class="sm" onclick="voucherEditModal('${esc(v.no)}')">تعديل</button>` : ''}
      ${v.status === 'posted' && can('cancel_doc') ? `<button class="sm danger" onclick="voidVoucher('${esc(v.no)}')">إلغاء السند</button>` : ''}</div>
    <div class="card print-area">${voucherSheet(v)}</div>`);
  if (spv.get('p')) setTimeout(() => window.print(), 700);
}
async function voidVoucher(no) {
  if (!await appConfirm('إلغاء السند ' + no + '؟\nسيرجع الرصيد وكل الفواتير التي وُزّع عليها، وسيُحذف القيد المرتبط به من الدفتر.')) return;
  try { await api('/api/acc/vouchers/' + encodeURIComponent(no) + '/void', 'POST'); toast('تم الإلغاء'); router(); } catch (e) { toast(e.message, true); }
}

// طباعة السند أو قيده من غير ما تسيب قايمة السندات
function printVoucher(no) { location.hash = '#/acc_voucher?no=' + encodeURIComponent(no) + '&p=1'; }
function printVoucherJournal(no) { location.hash = '#/acc_vjview?no=' + encodeURIComponent(no) + '&p=1'; }
window.printVoucher = printVoucher; window.printVoucherJournal = printVoucherJournal;

// قيد السند للطباعة (لو السند اتوزّع على أكتر من فاتورة بيظهر كل قيوده)
VIEWS.acc_vjview = async () => {
  const sp = new URLSearchParams(location.hash.split('?')[1] || '');
  const no = sp.get('no') || '';
  const js = await api('/api/acc/vouchers/' + encodeURIComponent(no) + '/journals');
  if (!state.settings.company_name) { try { state.settings = await api('/api/settings'); } catch {} }
  const blk = (j) => `<div class="card print-area" style="margin-bottom:10px">${sheetJournal(j, { typeLabel: 'سند ' + no, ref: j.src_number || '' })}</div>`;
  render('acc_vouchers', `<div class="no-print docbar"><button class="ghost sm" onclick="location.hash='#/acc_vouchers?kind=payment'">رجوع</button><button class="sm" onclick="window.print()">طباعة</button><button class="sm ghost" onclick="location.hash='#/acc_voucher?no=${encodeURIComponent(no)}'">عرض السند</button></div>
    ${js.length ? js.map(blk).join('') : '<div class="card"><p class="muted">لا يوجد قيد مسجّل لهذا السند.</p></div>'}`);
  if (sp.get('p')) setTimeout(() => window.print(), 700);
};

// المبلغ كتابةً (تفقيط) لطباعة السندات
const AR_ONES = ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة', 'عشرة', 'أحد عشر', 'اثنا عشر', 'ثلاثة عشر', 'أربعة عشر', 'خمسة عشر', 'ستة عشر', 'سبعة عشر', 'ثمانية عشر', 'تسعة عشر'];
const AR_TENS = ['', '', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
const AR_HUND = ['', 'مائة', 'مائتان', 'ثلاثمائة', 'أربعمائة', 'خمسمائة', 'ستمائة', 'سبعمائة', 'ثمانمائة', 'تسعمائة'];
function arHundreds(n) {
  const out = [], h = Math.floor(n / 100), r = n % 100;
  if (h) out.push(AR_HUND[h]);
  if (r) { if (r < 20) out.push(AR_ONES[r]); else { const t = Math.floor(r / 10), o = r % 10; out.push((o ? AR_ONES[o] + ' و' : '') + AR_TENS[t]); } }
  return out.join(' و');
}
function tafqeet(amount) {
  const tot = Math.round((Number(amount) || 0) * 100);
  const pounds = Math.floor(tot / 100), piasters = tot % 100;
  if (!pounds && !piasters) return 'صفر جنيه';
  const G = [['', ''], ['ألف', 'آلاف'], ['مليون', 'ملايين'], ['مليار', 'مليارات']];
  const parts = []; let rest = pounds, g = 0;
  while (rest > 0) {
    const chunk = rest % 1000;
    if (chunk) {
      let w = arHundreds(chunk);
      if (g > 0) w = chunk === 1 ? G[g][0] : chunk === 2 ? G[g][0] + 'ان' : (chunk >= 3 && chunk <= 10 ? w + ' ' + G[g][1] : w + ' ' + G[g][0]);
      parts.unshift(w);
    }
    rest = Math.floor(rest / 1000); g++;
  }
  return (parts.length ? parts.join(' و') + ' جنيه' : '') + (piasters ? (parts.length ? ' و' : '') + arHundreds(piasters) + ' قرش' : '') + ' لا غير';
}

// ---------- الخزائن والبنوك ----------
VIEWS.acc_treasury = async () => {
  const [list, curs, brs] = await Promise.all([api('/api/acc/treasury'), api('/api/acc/currencies').catch(() => [{ code: 'EGP' }]), api('/api/acc/branches').catch(() => [])]);
  window._brList = brs || [];
  window._curList = curs.map((x) => x.code);
  const card = (t) => `<div class="card" style="margin:8px 0;padding:10px"><div style="display:flex;justify-content:space-between;gap:8px;align-items:baseline"><b>${esc(t.name)}${t.currency && t.currency !== 'EGP' ? ` <span class="chip">${esc(t.currency)}</span>` : ''}</b><b>${n2(t.balance)}</b></div>
    ${t.currency && t.currency !== 'EGP' ? `<div style="font-size:13px;margin-top:2px">${t.fx_ledger ? `الرصيد بالعملة: <b>${Number(t.foreign_balance).toLocaleString('en-EG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${esc(t.currency)}</b>${t.fx_rate ? ` · بسعر ${Number(t.fx_rate).toLocaleString('en-EG', { maximumFractionDigits: 4 })} (${t.fx_source === 'cbe' ? 'البنك المركزي' : '⚠ إدخال يدوي'} · ${esc(t.fx_date)}) = <b>${Number(t.egp_at_rate).toLocaleString('en-EG', { minimumFractionDigits: 2 })}</b> ج.م` : ''}` : t.foreign_balance === null || t.foreign_balance === undefined ? 'لا يوجد سعر صرف مسجل لهذه العملة — سجّله من شاشة العملات ليظهر المكافئ' : `المكافئ: <b>${Number(t.foreign_balance).toLocaleString('en-EG', { maximumFractionDigits: 2 })} ${esc(t.currency)}</b> بسعر ${Number(t.fx_rate).toLocaleString('en-EG', { maximumFractionDigits: 4 })} (${t.fx_source === 'cbe' ? 'البنك المركزي' : '⚠ إدخال يدوي'} · ${esc(t.fx_date)})`}</div>` : ''}
    <div class="muted" style="font-size:13px">كود ${esc(t.code)}${t.branch_name ? ' · فرع ' + esc(t.branch_name) : ' · <span style="color:#b45309">مش مربوط بفرع</span>'}${t.kind === 'bank' ? (t.bank_acc_no ? ' · رقم الحساب: ' + esc(t.bank_acc_no) : '') + (t.bank_branch ? ' · الفرع: ' + esc(t.bank_branch) : '') + (t.bank_iban ? ' · IBAN: ' + esc(t.bank_iban) : '') : (t.keeper ? ' · أمين الخزنة: ' + esc(t.keeper) : '')}</div>
    <div class="row" style="gap:6px;margin-top:8px;flex-wrap:wrap"><button class="sm ghost" onclick="location.hash='#/acc_tstatement?id=${t.id}'">كشف حساب</button><button class="sm ghost" onclick="treasuryModal(${t.id})">تعديل</button><button class="sm danger" onclick="treasuryDelete(${t.id})">حذف</button></div></div>`;
  window._tlist = list;
  render('acc_treasury', `<div class="card"><h2>الخزائن والبنوك</h2>
    <div class="row no-print" style="margin-bottom:8px"><button class="sm" onclick="treasuryModal(0,'bank')">+ بنك</button><button class="sm" onclick="treasuryModal(0,'cash')">+ خزنة</button><button class="sm" onclick="treasuryModal(0,'wallet')">+ محفظة</button><button class="sm ghost" onclick="treasuryTransfer()">تحويل بينهم</button></div>
    <h3>البنوك</h3>${list.filter((t) => t.kind === 'bank').map(card).join('') || '<p class="muted">لا توجد بنوك.</p>'}
    <h3>الخزائن</h3>${list.filter((t) => t.kind === 'cash').map(card).join('') || '<p class="muted">لا توجد خزائن.</p>'}
    <h3>المحافظ الإلكترونية</h3>${list.filter((t) => t.kind === 'wallet').map(card).join('') || '<p class="muted">لا توجد محافظ إلكترونية.</p>'}
    <p class="muted">كل بنك أو خزنة له حساب فرعي مستقل في الشجرة (تحت «البنوك» أو «الخزائن») ورصيده من القيود، وبتختاره في سند القبض والصرف.</p></div>`);
};
window.treasuryTransfer = () => {
  const list = window._tlist || [];
  if (list.length < 2) return toast('محتاج حسابين على الأقل عشان تحوّل بينهم', true);
  const opts = list.map((t) => `<option value="${t.id}">${t.kind === 'bank' ? 'بنك' : t.kind === 'wallet' ? 'محفظة' : 'خزنة'} — ${esc(t.name)} (${esc(t.code)})</option>`).join('');
  const bg = modal('تحويل بين الخزائن والبنوك والمحافظ', `<form id="trForm">
    <label class="f">من<select name="from_id">${opts}</select></label>
    <label class="f">إلى<select name="to_id">${opts}</select></label>
    <label class="f">التاريخ<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(todayStr())}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="date" value="${todayStr()}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
    <label class="f">المبلغ<input name="amount" type="number" step="0.01" min="0.01" inputmode="decimal" required></label>
    <label class="f">بيان (اختياري)<input name="note" maxlength="200"></label>
    <div class="actions"><button type="submit">تحويل</button><button type="button" class="ghost" onclick="this.closest('.modal-bg').remove()">إلغاء</button></div></form>`);
  bg.querySelector('#trForm').onsubmit = async (ev) => {
    ev.preventDefault();
    const fd = new FormData(ev.target);
    try {
      const r = await api('/api/acc/treasury/transfer', 'POST', { from_id: Number(fd.get('from_id')), to_id: Number(fd.get('to_id')), date: fd.get('date'), amount: Number(fd.get('amount')), note: fd.get('note') });
      bg.remove(); toast('اتحوّل — قيد ' + (r.journal || '')); router();
    } catch (e) { toast(e.message, true); }
  };
};
async function treasuryDelete(id) {
  const t = (window._tlist || []).find((x) => x.id === id); if (!t) return;
  if (!await appConfirm('حذف ' + (t.kind === 'bank' ? 'البنك' : t.kind === 'wallet' ? 'المحفظة' : 'الخزنة') + ' «' + t.name + '»؟ الحذف بيشتغل بس لو ما عليهاش أي حركة.')) return;
  try { await api('/api/acc/treasury/' + id, 'DELETE'); toast('اتحذفت'); router(); } catch (e) { toast(e.message, true); }
}
window.treasuryDelete = treasuryDelete;
function treasuryModal(id, kind) {
  const t = id ? (window._tlist || []).find((x) => x.id === id) : null;
  const k = t ? t.kind : kind, isB = k === 'bank', isW = k === 'wallet';
  const bg = modal((t ? 'تعديل ' : 'إضافة ') + (isB ? 'بنك' : isW ? 'محفظة' : 'خزنة'), `<form id="tmForm"><label class="f">${isB ? 'اسم البنك' : isW ? 'اسم المحفظة ورقم التليفون' : 'اسم الخزنة'}<input name="name" required value="${t ? esc(t.name) : ''}" ${isW ? 'placeholder="مثال: فودافون كاش 01000000000"' : ''}></label>
    ${isB ? `<label class="f">نوع الحساب<select name="bank_type"><option value="" ${!t || !t.bank_type ? 'selected' : ''}>— بدون —</option><option value="جاري" ${t && t.bank_type === 'جاري' ? 'selected' : ''}>جاري</option><option value="توفير" ${t && t.bank_type === 'توفير' ? 'selected' : ''}>توفير</option></select></label><label class="f">رقم الحساب<input name="acc_no" value="${t ? esc(t.bank_acc_no || '') : ''}"></label><label class="f">الفرع<input name="branch" value="${t ? esc(t.bank_branch || '') : ''}"></label><label class="f">IBAN<input name="iban" value="${t ? esc(t.bank_iban || '') : ''}"></label>` : `<label class="f">أمين الخزنة<input name="keeper" value="${t ? esc(t.keeper || '') : ''}"></label>`}
    <label class="f">العملة<select name="currency">${(window._curList || ['EGP']).map((cc) => `<option value="${esc(cc)}" ${t && (t.currency || 'EGP') === cc ? 'selected' : ''}>${esc(cc)}</option>`).join('')}</select></label>
    <label class="f">الفرع<select name="branch_id"><option value="">— بدون —</option>${(window._brList || []).filter((b) => Number(b.active)).map((b) => `<option value="${b.id}" ${t && Number(t.branch_id) === Number(b.id) ? 'selected' : ''}>${esc(b.code)} - ${esc(b.name)}</option>`).join('')}</select><small class="muted">حركات الخزنة بتتقيّد على فرعها</small></label>
    <div class="actions"><button type="submit">حفظ</button><button type="button" class="ghost" onclick="this.closest('.modal-bg').remove()">إلغاء</button></div></form>`);
  bg.querySelector('#tmForm').onsubmit = async (ev) => { ev.preventDefault(); const fd = new FormData(ev.target);
    const body = { kind: k, name: fd.get('name'), acc_no: fd.get('acc_no'), branch: fd.get('branch'), iban: fd.get('iban'), keeper: fd.get('keeper'), currency: fd.get('currency') || 'EGP', bank_type: fd.get('bank_type') || '', branch_id: fd.get('branch_id') || null };
    try { await api(t ? '/api/acc/treasury/' + t.id : '/api/acc/treasury', t ? 'PUT' : 'POST', body); bg.remove(); toast('تم الحفظ'); router(); } catch (e) { toast(e.message, true); } };
}
VIEWS.acc_tstatement = async () => {
  const sp = new URLSearchParams(location.hash.split('?')[1] || '');
  const id = sp.get('id') || '', from = sp.get('from') || '', to = sp.get('to') || '';
  const tlist = await api('/api/acc/treasury');
  const tpick = `<label class="f">الخزنة أو البنك<select name="tr"><option value="">— اختار الخزنة أو البنك —</option>${(tlist || []).map((t) => `<option value="${t.id}" ${String(t.id) === String(id) ? 'selected' : ''}>${t.kind === 'bank' ? 'بنك' : t.kind === 'wallet' ? 'محفظة' : 'خزنة'} — ${esc(t.name)} (${esc(t.code)})</option>`).join('')}</select></label>`;
  const tdates = `<label class="f">من<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(from)}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="from" value="${from}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label><label class="f">إلى<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(to)}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="to" value="${to}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>`;
  const tgo = `onsubmit="event.preventDefault();const f=this;if(!f.tr.value){toast('اختار الخزنة أو البنك الأول، وبعدين اضغط عرض',true);unstickBtn(f);return}location.hash='#/acc_tstatement?id='+f.tr.value+'&from='+f.from.value+'&to='+f.to.value"`;
  if (!id) {
    render('acc_treasury', `<div class="card"><h2>كشف حساب خزنة أو بنك</h2><p class="muted">${(tlist || []).length ? 'اختار الخزنة أو البنك، والفترة لو عايز، وبعدين اضغط «عرض».' : 'لا توجد خزائن أو بنوك بعد.'}</p>
      <form class="row no-print" ${tgo}>${tpick}${tdates}<button type="submit">عرض</button><button type="button" class="ghost" onclick="location.hash='#/acc_treasury'">رجوع</button></form></div>`);
    return;
  }
  const s = await api(`/api/acc/treasury/${id}/statement${from || to ? '?from=' + from + '&to=' + to : ''}`);
  const rows = s.rows.map((r) => `<tr><td class="num">${r.date}</td><td>${esc(r.number)}</td><td>${esc(r.memo || '')}</td><td class="num">${r.debit ? n2(r.debit) : ''}</td><td class="num">${r.credit ? n2(r.credit) : ''}</td><td class="num"><b>${n2(r.balance)}</b></td></tr>`).join('');
  render('acc_treasury', `<div class="card print-area"><h2>كشف حساب: ${esc(s.account.name)}</h2>
    <form class="row no-print" ${tgo}>${tpick}${tdates}<button type="submit">عرض</button><button type="button" class="ghost" onclick="window.print()">طباعة</button><button type="button" class="ghost" onclick="location.hash='#/acc_treasury'">رجوع</button></form>
    <div class="table-wrap"><table class="grid"><thead><tr><th>التاريخ</th><th>القيد</th><th>البيان</th><th>داخل (مدين)</th><th>خارج (دائن)</th><th>الرصيد</th></tr></thead><tbody>
      <tr><td></td><td></td><td><b>رصيد أول الفترة</b></td><td></td><td></td><td class="num"><b>${n2(s.opening)}</b></td></tr>${rows}
      <tr style="font-weight:700;background:var(--accent)"><td></td><td></td><td>الإجمالي / الرصيد الحالي</td><td class="num">${n2(s.total_debit)}</td><td class="num">${n2(s.total_credit)}</td><td class="num">${n2(s.closing)}</td></tr></tbody></table></div></div>`);
};

// ---------- تقييم المخزون ----------
VIEWS.acc_valuation = async () => {
  const [v, low] = await Promise.all([api('/api/acc/valuation'), api('/api/acc/stock/low').catch(() => [])]);
  const lowMap = {}; (low || []).forEach((x) => { lowMap[x.id] = x; });
  const rows = v.items.map((i) => { const l = lowMap[i.id]; return `<tr data-cat="${esc(String(i.category || '').trim())}" data-q="${esc((i.code + ' ' + i.name + ' ' + (i.category || '')).toLowerCase())}"><td>${esc(i.code)}</td><td>${esc(i.name)}${l ? ` <span class="chip low">منخفض</span>` : ''}</td><td>${esc(i.category || '—')}</td><td class="num">${i.qty}</td><td class="num">${n2(i.avg_cost)}</td><td class="num">${n2(i.value)}</td></tr>`; }).join('');
  const cs = {};
  v.items.forEach((i) => { const c = String(i.category || '').trim() || 'بدون تصنيف'; cs[c] = cs[c] || { n: 0, q: 0, val: 0 }; cs[c].n++; cs[c].q += Number(i.qty) || 0; cs[c].val += Number(i.value) || 0; });
  const crows = Object.keys(cs).sort((a, b) => a.localeCompare(b, 'ar')).map((c) => `<tr><td>${esc(c)}</td><td class="num">${cs[c].n}</td><td class="num">${Math.round(cs[c].q * 1000) / 1000}</td><td class="num">${n2(cs[c].val)}</td></tr>`).join('');
  render('acc_valuation', `<div class="card"><h2>تقييم المخزون (جرد مستمر · متوسط مرجح)</h2>
    <div class="no-print" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px"><button class="sm ghost" onclick="window.print()">طباعة</button><button class="sm ghost" id="valXl">⬇ Excel</button></div>
    <input id="valQ" class="val-q no-print" placeholder="ابحث باسم الصنف أو الكود…">
    <div class="kpis small"><div class="kpi accent"><div class="kn">${n2(v.total_value)}</div><div class="kl">قيمة المخزون</div></div><div class="kpi"><div class="kn">${n2(v.cogs)}</div><div class="kl">تكلفة البضاعة المباعة (بعد المردودات)</div></div>${Number(v.uninvoiced_receipts) > 0 ? `<div class="kpi"><div class="kn">${n2(v.uninvoiced_receipts)}</div><div class="kl">منها بضاعة مستلمة لم تُفوتر (لم تُسجَّل في الدفاتر بعد)</div></div>` : ''}${(low || []).length ? `<div class="kpi"><div class="kn">${low.length}</div><div class="kl">أصناف تحت الحد الأدنى</div></div>` : ''}</div>
    <div class="table-wrap"><table class="grid" id="valTbl"><thead><tr><th>الكود</th><th>الصنف</th><th>التصنيف</th><th>الكمية</th><th>متوسط التكلفة</th><th>القيمة</th></tr></thead><tbody>${rows || '<tr><td colspan="6" class="muted">لا توجد أصناف مخزنية.</td></tr>'}</tbody></table></div>
    <h3 style="margin:14px 0 6px">إجمالي المخزون بالتصنيف</h3>
    <div class="table-wrap"><table class="grid" id="valCatTbl"><thead><tr><th>التصنيف</th><th>عدد الأصناف</th><th>الكمية</th><th>القيمة</th></tr></thead><tbody>${crows || '<tr><td colspan="4" class="muted">لا توجد أصناف مخزنية.</td></tr>'}</tbody></table></div>
    <p class="muted">كل حركة مخزون بتحدّث الكمية والمتوسط. المتوسط لكل صنف على مستوى كل المخازن. الحركة بتاريخ قديم مش بتعيد حساب المتوسط بأثر رجعي. مشتريات: القيد المحاسبي بيتسجل مع فاتورة المشتريات (مدين المخزون والضريبة / دائن المورد)، فالبضاعة المستلمة قبل الفاتورة بتظهر هنا في القيمة وفي الدفاتر بعد الفوترة.</p></div>`);
  document.getElementById('valQ').oninput = (e) => {
    const q = e.target.value.trim().toLowerCase();
    document.querySelectorAll('#valTbl tbody tr').forEach((tr) => { const s = tr.getAttribute('data-q') || ''; tr.style.display = (!q || s.includes(q)) ? '' : 'none'; });
  };
  document.getElementById('valXl').onclick = async () => {
    try { const x = await fetch('/api/acc/valuation.xlsx', { credentials: 'same-origin' }); if (!x.ok) throw new Error('تعذّر تحميل الملف'); const b = await x.blob(); const l = document.createElement('a'); l.href = URL.createObjectURL(b); l.download = 'تقييم المخزون.xlsx'; document.body.appendChild(l); l.click(); l.remove(); } catch (e) { toast(e.message, true); }
  };
};


// ---------- دورة الشراء: عرض سعر المورد ← اعتماد المشتريات ← طلبية مورد ← إذن إضافة ← فاتورة شراء ----------
const PD_STATE = { draft: 'مستنى الاعتماد', approved: 'معتمد', rejected: 'مرفوض', converted: 'اتحوّل لطلبية', cancelled: 'ملغى', open: 'مفتوحة', partial: 'استلام جزئي', received: 'اتستلمت كاملة', closed: 'مقفولة' };
const PD_FLOW = '<p class="muted">عرض سعر المورد ← اعتماد ← طلبية المورد (من العرض) ← اعتماد ← إذن إضافة (من الطلبية) ← فاتورة شراء (من الإذن). المستند غير المعتمد لا يُسحب للخطوة التالية.</p>';
VIEWS.acc_pquotes = async () => {
  const showC = new URLSearchParams(location.hash.split('?')[1] || '').get('c') === '1';
  const all0 = await api('/api/acc/pdocs?kind=quote'); const nC = all0.filter((o) => o.status === 'cancelled').length; const list = showC ? all0 : all0.filter((o) => o.status !== 'cancelled');
  const rows = list.map((o) => `<tr class="${o.status === 'cancelled' || o.status === 'rejected' ? 'muted' : ''}"><td>${esc(docNoOf(o))}</td><td class="num">${o.date}</td><td>${esc(o.party_name)}</td><td>${esc(o.branch_name || '—')}</td><td class="num">${n2(o.total)}</td><td>${PD_STATE[o.state] || o.state}</td><td class="num"><button class="sm ghost" onclick="location.hash='#/acc_pquote?id=${o.id}'">عرض</button>${o.status === 'draft' || o.status === 'approved' || o.status === 'converted' ? ` <button class="sm danger" onclick="pdCancel(${o.id},'#/acc_pquotes')">إلغاء</button>` : ''}</td></tr>`).join('');
  render('acc_pquotes', `<div class="card"><h2>عروض أسعار الموردين <span style="float:left"><button class="sm" onclick="location.hash='#/acc_newpquote'">+ عرض سعر بضاعة</button> <button class="sm" onclick="location.hash='#/acc_newpquote_assets'">+ عرض سعر أصول ثابتة</button></span></h2>${nC ? `<p class="no-print"><button class="sm ghost" onclick="location.hash='#/acc_pquotes${showC ? '' : '?c=1'}'">${showC ? 'إخفاء الملغي' : 'عرض الملغي (' + nC + ')'}</button></p>` : ''}${PD_FLOW}
    <div class="table-wrap"><table class="grid"><thead><tr><th>الرقم</th><th>التاريخ</th><th>المورد</th><th>الفرع</th><th>الإجمالي</th><th>الحالة</th><th></th></tr></thead><tbody>${rows || '<tr><td colspan="7" class="muted">لا توجد عروض.</td></tr>'}</tbody></table></div></div>`);
};
VIEWS.acc_porders = async () => {
  const showC = new URLSearchParams(location.hash.split('?')[1] || '').get('c') === '1';
  const all0 = await api('/api/acc/pdocs?kind=po'); const nC = all0.filter((o) => o.status === 'cancelled').length; const list = showC ? all0 : all0.filter((o) => o.status !== 'cancelled');
  const rows = list.map((o) => `<tr class="${o.status === 'cancelled' ? 'muted' : ''}"><td>${esc(docNoOf(o))}</td><td class="num">${o.date}</td><td>${esc(o.party_name)}</td><td>${esc(o.branch_name || '—')}</td><td class="num">${n2(o.total)}</td><td>${PD_STATE[o.state] || o.state}</td><td class="num"><button class="sm ghost" onclick="location.hash='#/acc_porder?id=${o.id}'">عرض</button>${o.status === 'draft' || o.status === 'open' ? ` <button class="sm danger" onclick="pdCancel(${o.id},'#/acc_porders')">إلغاء</button>` : ''}</td></tr>`).join('');
  render('acc_porders', `<div class="card"><h2>طلبيات الموردين <span style="float:left"><button class="sm" onclick="location.hash='#/acc_newporder'">+ طلبية مورد</button></span></h2>${nC ? `<p class="no-print"><button class="sm ghost" onclick="location.hash='#/acc_porders${showC ? '' : '?c=1'}'">${showC ? 'إخفاء الملغي' : 'عرض الملغي (' + nC + ')'}</button></p>` : ''}${PD_FLOW}
    <div class="table-wrap"><table class="grid"><thead><tr><th>الرقم</th><th>التاريخ</th><th>المورد</th><th>الفرع</th><th>الإجمالي</th><th>الحالة</th><th></th></tr></thead><tbody>${rows || '<tr><td colspan="7" class="muted">لا توجد طلبيات.</td></tr>'}</tbody></table></div></div>`);
};
VIEWS.acc_newpquote = () => docForm({ page: 'acc_pquotes', title: 'عرض سعر بضاعة للبيع', partyKind: 'supplier', partyLabel: 'المورد', endpoint: '/api/acc/pdocs', back: '#/acc_pquotes', extra: { kind: 'quote' }, assetLines: false, after: (r) => '#/acc_pquote?id=' + r.id, costPrice: true, hint: 'عرض السعر بيستنى اعتماد المشتريات قبل ما يتحول لطلبية. مش بيأثر على المخزون ولا الحسابات. بعد الحفظ لا يُعدَّل.' });
// v728: عرض سعر أصول ثابتة شاشة مستقلة — بنودها أصول بس، وال٣ بوكسات (بيانات الأصل / الإهلاك / الحسابات) ظاهرة مع كل بند
VIEWS.acc_newpquote_assets = () => docForm({ page: 'acc_pquotes', title: 'عرض سعر أصول ثابتة', partyKind: 'supplier', partyLabel: 'المورد', endpoint: '/api/acc/pdocs', back: '#/acc_pquotes', extra: { kind: 'quote' }, assetLines: true, assetOnly: true, after: (r) => '#/acc_pquote?id=' + r.id, costPrice: true, hint: 'عرض سعر أصل ثابت: البنود أصول بس، وبيتحول لأمر شراء بنفس الطريقة. مش بيأثر على المخزون ولا الحسابات. بعد الحفظ لا يُعدَّل.' });
VIEWS.acc_newporder = () => docForm({ page: 'acc_porders', title: 'طلبية مورد جديدة', partyKind: 'supplier', partyLabel: 'المورد', endpoint: '/api/acc/pdocs', back: '#/acc_porders', extra: { kind: 'po' }, assetLines: true, after: (r) => '#/acc_porder?id=' + r.id, costPrice: true, pullQuote: true, hint: 'تقدر تسحب عرض سعر معتمد من فوق، أو تدخل البنود بإيدك. الطلبية مش بتزوّد المخزون؛ الزيادة بتحصل عند إذن الإضافة. بعد الحفظ لا تُعدَّل.' });
const PD_METHOD = { sl: 'قسط ثابت', pct: 'نسبة من التكلفة', declining: 'قسط متناقص', units: 'وحدات الإنتاج', none: 'بدون إهلاك' };
const pdLines = (d, withRec, accs) => {
  const codeOf = (x) => { const a = (accs || []).find((y) => Number(y.id) === Number(x)); return a ? a.code : ''; };
  const assetNote = (l) => String(l.kind || '') !== 'asset' ? '' : `<div class="muted" style="font-size:11px">أصل ثابت · العمر ${l.life_months || '—'} شهر · ${PD_METHOD[l.method || 'sl'] || ''} · حساب الأصل ${codeOf(l.asset_acc) || '—'} / مصروف الإهلاك ${codeOf(l.dep_acc) || '—'} / مجمع الإهلاك ${codeOf(l.accum_acc) || '—'}</div>`;
  // عمود الخصم والإضافة (ضريبة الخصم) على الشاشة زي الطباعة: النسبة والمبلغ على كل سطر، والصافي في الآخر
  const whtTot = Math.round((d.lines || []).reduce((a, l) => a + (Number(l.wht_amount) || 0), 0) * 100) / 100;
  const grossTot = Math.round((d.lines || []).reduce((a, l) => a + (Number(l.total) || 0), 0) * 100) / 100;
  const anyWht = whtTot > 0 || (d.lines || []).some((l) => Number(l.wht_rate) > 0);
  const foot = anyWht
    ? `<p><b>الإجمالي قبل الخصم: ${n2(grossTot)}</b> &nbsp;·&nbsp; <b>خصم وإضافة: ${n2(whtTot)}</b> &nbsp;·&nbsp; <b>الصافي المستحق: ${n2(d.total)}</b></p>${tafqitLine(d.total)}`
    : `<p><b>الإجمالي: ${n2(d.total)}</b></p>${tafqitLine(d.total)}`;
  return `<div class="table-wrap"><table class="grid"><thead><tr><th>البند</th><th>الكمية</th>${withRec ? '<th>المستلم</th>' : ''}<th>السعر</th>${anyWht ? '<th>خصم وإضافة</th>' : ''}<th>الإجمالي</th></tr></thead><tbody>${d.lines.map((l) => `<tr><td>${esc(l.description)}${assetNote(l)}</td><td class="num">${l.qty}</td>${withRec ? `<td class="num">${l.received}</td>` : ''}<td class="num">${n2(l.price)}</td>${anyWht ? `<td class="num">${Number(l.wht_rate) > 0 ? Number(l.wht_rate) + '%' : '—'}${Number(l.wht_amount) > 0 ? ' · ' + n2(l.wht_amount) : ''}</td>` : ''}<td class="num">${n2(l.total)}</td></tr>`).join('')}</tbody></table></div>${foot}`;
};
VIEWS.acc_pquote = async () => {
  const id = new URLSearchParams(location.hash.split('?')[1] || '').get('id');
  const d = await api('/api/acc/pdocs/' + id);
  const accs = d.lines.some((l) => String(l.kind || '') === 'asset') ? await api('/api/acc/accounts') : [];
  const act = d.status === 'draft' ? `<button class="sm" onclick="pdReview(${d.id},'approve')">اعتماد المشتريات</button><button class="sm danger" onclick="pdReview(${d.id},'reject')">رفض</button>` : '';
  const chain = `<p class="no-print" style="background:#f1f5f9;padding:8px 12px;border-radius:8px"><b>حالة السلسلة:</b> ${d.status === 'draft' ? 'العرض لا يزال بانتظار الاعتماد (لا يمكن سحبه لطلبية قبل اعتماده)' : d.status === 'rejected' ? 'العرض مرفوض' : d.status === 'cancelled' ? 'العرض ملغي' : d.status === 'approved' ? 'العرض معتمد، لم يُسحب لطلبية' : 'العرض معتمد'}${d.po ? ' ← الطلبية <a href="#/acc_porder?id=' + d.po.id + '">' + esc(d.po.number) + '</a> مسحوبة من العرض (' + (PD_STATE[d.po.status] || d.po.status) + ')' : ''}</p>`;
  const toPo = d.status === 'approved' ? `<button class="sm" onclick="pdToPo(${d.id})">تحويل لطلبية مورد</button>` : '';
  const cx = d.status === 'draft' || d.status === 'approved' || d.status === 'converted' ? `<button class="sm danger" onclick="pdCancel(${d.id},'#/acc_pquotes')">إلغاء</button>` : '';
  render('acc_pquotes', `<div class="no-print docbar"><button class="sm ghost" onclick="location.hash='#/acc_pquotes'">رجوع</button><button class="sm" onclick="window.print()">طباعة</button>${act}${toPo}${cx}</div>
    <div class="no-print"><div class="card"><h2>عرض سعر ${esc(docNoOf(d))} <small>(${PD_STATE[d.status] || d.status})</small></h2>
      <p><b>المورد:</b> ${esc(d.party_name)} &nbsp; <b>التاريخ:</b> ${d.date}${d.note ? '<br>' + esc(d.note) : ''}</p>${pdLines(d, false, accs)}
      ${chain}${d.reviewed_at ? `<p class="muted">${d.status === 'rejected' ? 'رُفض' : 'اعتُمد'} بتاريخ ${String(d.reviewed_at).slice(0, 10)}${d.review_note ? ': ' + esc(d.review_note) : ''}</p>` : ''}
      </div></div>` + printDoc(d, 'عرض سعر مورد', 'المورد', ['إعداد المشتريات', 'اعتماد'], 'عرض سعر مورد — مش أمر شراء؛ الأسعار والكميات بتتأكد في أمر الشراء.'));
};
VIEWS.acc_porder = async () => {
  const id = docGuard('#/acc_porders', 'طلبية شراء', 'افتح الطلبية من قايمة أوامر الشراء.');
  if (!id) return;
  const d = await api('/api/acc/pdocs/' + id);
  const accs = d.lines.some((l) => String(l.kind || '') === 'asset') ? await api('/api/acc/accounts') : [];
  const poAssets = (d.assets || []).length ? `<h3>الأصول التي أُنشئت من الطلبية</h3><p>${d.assets.map((a) => `<a href="#/acc_asset?id=${a.id}">${esc(a.code)} — ${esc(a.full_name || a.name)}</a> (${n2(a.cost)})`).join('، ')}</p>` : '';
  const open = d.status === 'open' && d.state !== 'received';
  const poAct = d.status === 'draft' && canAct('approve_po') ? `<button class="sm" onclick="pdReview(${d.id},'approve','الطلبية')">اعتماد الطلبية</button><button class="sm danger" onclick="pdReview(${d.id},'reject','الطلبية')">رفض</button>` : '';
  const posted = d.receipts.filter((r) => r.status === 'posted');
  const pchain = `<p style="background:#f1f5f9;padding:8px 12px;border-radius:8px"><b>حالة السلسلة:</b> ${d.ref ? 'الطلبية مسحوبة من العرض <a href="#/acc_pquote?id=' + d.ref.id + '">' + esc(d.ref.number) + '</a> (معتمد)' : 'طلبية مباشرة'} ← ${d.status === 'draft' ? 'الطلبية لا تزال بانتظار الاعتماد (لا يمكن سحب إذن منها قبل الاعتماد)' : d.status === 'rejected' ? 'الطلبية مرفوضة' : d.status === 'cancelled' ? 'الطلبية ملغية' : 'الطلبية معتمدة'}${posted.length ? ' ← الإذن ' + posted.map((r) => '<a href="#/acc_note?id=' + r.id + '">' + esc(r.number) + '</a>').join('، ') + ' مسحوب من الطلبية (' + (PD_STATE[d.state] || d.state) + ')' : (d.status === 'open' ? ' ← لم يُعمل إذن إضافة' : '')}</p>`;
  const rc = d.receipts.map((r) => `<tr class="${r.status === 'void' ? 'muted' : ''}"><td><a href="#/acc_note?id=${r.id}">${esc(r.number)}</a></td><td class="num">${r.date}</td><td>${r.status === 'void' ? 'ملغى' : ''}</td></tr>`).join('');
  const canCancel = d.status === 'open' || d.status === 'draft';
  render('acc_porders', `<div class="no-print docbar"><button class="sm ghost" onclick="location.hash='#/acc_porders'">رجوع</button>
      <button class="sm" onclick="window.print()">طباعة</button>
      ${poAct}${open && canAct('note_from_po') ? `<button class="sm" onclick="location.hash='#/acc_newpreceipt?id=${d.id}'">إذن إضافة من الطلبية</button>` : ''}
      ${d.receipts.some((r) => r.status === 'posted') && canAct('invoice_from_note_po') ? `<button class="sm" onclick="location.hash='#/acc_newpurchase?party_id=${d.party_id}'">فاتورة شراء من الإذونات</button>` : ''}
      ${canCancel ? `<button class="sm danger" onclick="pdCancel(${d.id},'#/acc_porders')">إلغاء الطلبية</button>` : ''}</div>
    <div class="no-print"><div class="card"><h2>طلبية مورد ${esc(docNoOf(d))} <small>(${PD_STATE[d.state] || d.state})</small></h2>
      ${d.status === 'closed' ? '<p class="muted">🔒 الطلبية مقفولة: اتستلمت واتفوترت بالكامل.</p>' : ''}
      <p><b>المورد:</b> ${esc(d.party_name)} &nbsp; <b>التاريخ:</b> ${d.date}${d.note ? '<br>' + esc(d.note) : ''}</p>${pdLines(d, true, accs)}
      ${pchain}
      ${rc ? `<h3>أذونات الإضافة</h3><table class="grid" style="width:auto"><tbody>${rc}</tbody></table>` : ''}${poAssets}</div></div>` + printDoc(d, 'أمر شراء (طلبية مورد)', 'المورد', ['إعداد المشتريات', 'اعتماد', 'استلام المورد'], 'أمر شراء — بيتحوّل لإذن إضافة بضاعة، وبعديه فاتورة الشراء.'));
  jeAttach('po', id); docAttach('po', id);
};
async function pdReview(id, what, noun) {
  noun = noun || 'عرض السعر';
  let note = '';
  if (what === 'reject') { note = await appPrompt('سبب الرفض (لازم):') || ''; if (!note.trim()) return toast('اكتب السبب', true); }
  else if (!await appConfirm('اعتماد ' + noun + '؟')) return;
  try { await api('/api/acc/pdocs/' + id + '/' + what, 'POST', { note }); toast(what === 'approve' ? 'تم الاعتماد' : 'تم الرفض'); router(); } catch (e) { toast(e.message, true); }
}
async function pdToPo(id) {
  if (!await appConfirm('تحويل العرض لطلبية مورد؟')) return;
  try { const r = await api('/api/acc/pdocs/' + id + '/to-po', 'POST', {}); toast('تم ' + r.number); location.hash = '#/acc_porder?id=' + r.id; } catch (e) { toast(e.message, true); }
}
async function pdCancel(id, back) {
  let cascade = false, msg = 'إلغاء المستند؟ هيفضل ظاهر في السجل بحالة «ملغى» ومحدش يقدر يتعامل عليه.';
  try {
    const d = await api('/api/acc/pdocs/' + id);
    const recs = (d.receipts || []).filter((r) => r.status === 'posted');
    if (d.kind === 'po' && recs.length) { cascade = true; msg = 'الطلبية ' + d.number + ' عليها إذن إضافة: ' + recs.map((r) => r.number).join(' ، ') + '.\nالإلغاء هيلغي الإذن (البضاعة تخرج من المخزن وقيدها يتعكس) وبعدين يلغي الطلبية. كله بيفضل في السجل. نكمل؟'; }
    else if (d.kind === 'quote' && d.status === 'converted') msg = 'تم تحويل العرض إلى طلبية. إذا كانت الطلبية لا تزال قائمة سيرفض النظام: ألغِ الطلبية أولًا. هل نكمل؟';
  } catch (e) { /* نكمل بالرسالة العادية */ }
  if (!await appConfirm(msg)) return;
  try { await api('/api/acc/pdocs/' + id + '/cancel', 'POST', { cascade }); toast('تم الإلغاء'); location.hash = back; router(); } catch (e) { toast(e.message, true); }
}
// إذن إضافة من طلبية المورد — صفحة كاملة بعرض الشاشة
VIEWS.acc_newpreceipt = async () => {
  const id = new URLSearchParams(location.hash.split('?')[1] || '').get('id');
  const [d, whs, items] = await Promise.all([api('/api/acc/pdocs/' + id), api('/api/acc/warehouses'), api('/api/acc/items')]);
  const unitOf = (l) => { const it = items.find((x) => x.id === l.item_id); return it ? it.unit : (String(l.kind || '') === 'asset' ? 'أصل ثابت' : (l.unit || '—')); };
  const r3 = (x) => Math.round(x * 1000) / 1000;
  const left = d.lines.filter((l) => l.qty - l.received > 1e-9);
  const assetOnly = left.length > 0 && left.every((l) => String(l.kind || '') === 'asset');
  const rows = left.map((l) => `<tr>
      <td class="c-item">${esc(l.description)}</td>
      <td class="num">${r3(l.qty)}</td>
      <td class="num">${r3(l.received)}</td>
      <td class="num">${r3(l.qty - l.received)}</td>
      <td class="num"><input class="pq" data-id="${l.id}" type="number" step="0.001" min="0" max="${r3(l.qty - l.received)}" value="${r3(l.qty - l.received)}" style="width:100px;max-width:100%"></td>
      <td class="c-unit">${esc(unitOf(l))}</td></tr>`).join('');
  render('acc_porders', `<div class="card">
    <h2>إذن إضافة من طلبية المورد <small>${esc(d.number)}</small></h2>
    <p class="muted">المورد: <b>${esc(d.party_name)}</b> · تاريخ الطلبية: ${d.date} · التكلفة بتتاخد من سعر الطلبية، والقيد بيتسجل مع فاتورة الشراء.${assetOnly ? ' <b>هذا الإذن لأصول ثابتة: لا يحرّك مخزونًا ولا يعمل أي قيد — يُنشأ الأصل ويُسجل القيد عند حفظ فاتورة الشراء.</b>' : ''}</p>
    ${left.length ? `<form id="poForm">
      <div class="doc-head">
        <label class="f">المخزن<select name="warehouse_id" ${assetOnly ? '' : 'required'}>${assetOnly ? '<option value="asset" selected>مخزن أصول ثابتة</option>' : '<option value="">— اختر —</option>'}${whOptions(whs)}</select></label>
        <label class="f">التاريخ<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(todayStr())}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="date" value="${todayStr()}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
        <label class="f grow">ملاحظة<input name="note"></label>
      </div>
      <div class="table-wrap"><table class="grid doc-lines"><thead><tr><th class="c-item">الصنف</th><th class="num">كمية الطلبية</th><th class="num">المستلم قبل</th><th class="num">المتبقي</th><th class="num">الكمية المستلمة</th><th class="c-unit">الوحدة</th></tr></thead><tbody>${rows}</tbody></table></div>
      <div class="actions" style="display:flex;gap:10px;flex-wrap:wrap"><button type="submit">تأكيد الإضافة</button><button type="button" class="ghost" onclick="location.hash='#/acc_porder?id=${d.id}'">رجوع للطلبية</button></div>
    </form>` : '<p class="muted">كل بنود الطلبية اتستلمت بالفعل.</p>'}
  </div>`);
  const f = document.getElementById('poForm');
  if (!f) return;
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    const fd = new FormData(ev.target);
    const lines = [...document.querySelectorAll('.pq')].map((el) => ({ po_line_id: Number(el.dataset.id), qty: Number(el.value) })).filter((l) => l.qty > 0);
    if (!lines.length) return toast('اكتب كمية', true);
    try { const r = await api('/api/acc/receipts', 'POST', { kind: 'receipt_supplier', po_id: Number(id), party_id: d.party_id, warehouse_id: fd.get('warehouse_id') && fd.get('warehouse_id') !== 'asset' ? Number(fd.get('warehouse_id')) : null, date: fd.get('date'), note: fd.get('note'), lines }); toast('تم ' + r.number); location.hash = '#/acc_note?id=' + r.id; } catch (e) { toast(e.message, true); }
  };
};

// قايمة بنوك مرتبة وفيها بحث لأي حقل [data-obank] (الأرصدة الافتتاحية وسند الدفع بشيك)
(function () {
  const draw = async (inp) => {
    const wrap = inp.closest('.bank-pick'); const list = wrap && wrap.querySelector('.bank-list'); if (!list) return;
    const data = await chqBanks();
    const all = [...new Set((data.banks || []).map((b) => String(b).trim()).filter(Boolean))].sort((a, b) => bankSortKey(a).localeCompare(bankSortKey(b), 'ar'));
    const q = inp.value.trim();
    const f = all.filter((b) => !q || bankNorm(b).includes(bankNorm(q)));
    list.innerHTML = f.slice(0, 80).map((b) => `<div data-v="${esc(b)}">${esc(b)}</div>`).join('');
    if (!all.length && !q) list.innerHTML = '<div style="color:#64748b">لا توجد بنوك في الخزائن والبنوك بعد. اكتب اسم البنك وهيتضاف هناك.</div>';
    if (q && !all.includes(q)) list.insertAdjacentHTML('beforeend', `<div data-new="1" style="color:#0d5c63;font-weight:700">+ إضافة «${esc(q)}» كبنك جديد (في الخزائن والبنوك)</div>`);
    list.classList.add('open');
  };
  document.addEventListener('focusin', (e) => { if (e.target.matches && e.target.matches('input[data-obank]')) draw(e.target); });
  document.addEventListener('input', (e) => { if (e.target.matches && e.target.matches('input[data-obank]')) draw(e.target); });
  document.addEventListener('mousedown', async (e) => {
    const t = e.target.closest && e.target.closest('.bank-list [data-v],.bank-list [data-new]'); if (!t) return;
    const wrap = t.closest('.bank-pick'); const inp = wrap && wrap.querySelector('input[data-obank]'); if (!inp) return;
    e.preventDefault();
    if (t.dataset.new) { const n = inp.value.trim(); try { await api('/api/acc/treasury', 'POST', { kind: 'bank', name: n }); __banks = null; } catch (x) {} }
    else inp.value = t.dataset.v;
    inp.dispatchEvent(new Event('input', { bubbles: false })); // يحدّث الحالة (oninput الأصلي)
    wrap.querySelector('.bank-list').classList.remove('open');
  });
  document.addEventListener('focusout', (e) => { if (e.target.matches && e.target.matches('input[data-obank]')) setTimeout(() => { const l = e.target.closest('.bank-pick') && e.target.closest('.bank-pick').querySelector('.bank-list'); if (l) l.classList.remove('open'); }, 200); });
})();


// ===== أمين المخزن: طلبيات مبيعات بانتظار صرف — كميات بس، من غير أسعار =====
VIEWS.acc_store_orders = async () => {
  const list = await api('/api/acc/warehouse-orders');
  const rows = (list || []).map((o) => `<tr>
    <td>${esc(o.number)}</td><td class="num">${esc(o.date)}</td><td>${esc(o.party_name)}</td>
    <td class="num">${o.items}</td>
    <td class="num"><button class="sm" onclick="location.hash='#/acc_store_issue?id=${o.id}'">إذن صرف</button></td></tr>`).join('');
  render('acc_store_orders', `<div class="card">
    <h2>طلبيات بانتظار صرف (${(list || []).length})</h2>
    <p class="muted">طلبيات مبيعات لسه فيها كميات ما اتصرفتش. الاذن بيطلع بالكميات بس — من غير أسعار ولا إجماليات.</p>
    <div class="table-wrap"><table class="grid"><thead><tr><th>الطلبية</th><th>التاريخ</th><th>العميل</th><th>عدد الأصناف</th><th></th></tr></thead>
    <tbody>${rows || '<tr><td colspan="5" class="muted">لا توجد طلبيات بانتظار صرف</td></tr>'}</tbody></table></div></div>`);
};

VIEWS.acc_store_issue = async () => {
  const sp = spOf(), id = Number(sp.get('id')) || 0;
  const [o, whs] = await Promise.all([api('/api/acc/warehouse-orders?id=' + id), api('/api/acc/warehouses')]);
  if (!o || !o.id) { toast('الطلبية غير موجودة', true); location.hash = '#/acc_store_orders'; return; }
  if (!(o.lines || []).length) { toast('الطلبية اتصرفت بالكامل', true); location.hash = '#/acc_store_orders'; return; }
  const whOpts = (whs || []).filter((w) => w.active).map((w) => `<option value="${w.id}">${esc(w.name)}</option>`).join('');
  const rows = o.lines.map((l, i) => `<tr data-line="${l.order_line_id}">
    <td>${esc(l.code)}</td><td>${esc(l.description)}</td><td>${esc(l.unit)}</td>
    <td class="num">${l.qty}</td><td class="num">${l.issued}</td>
    <td class="num"><input type="number" step="0.001" min="0" max="${l.remaining}" value="${l.remaining}" style="max-width:110px" data-qty="${l.order_line_id}"></td></tr>`).join('');
  render('acc_store_issue', `<div class="card">
    <h2>إذن صرف للطلبية ${esc(o.number)}</h2>
    <p class="muted">العميل: ${esc(o.party_name)} · تاريخ الطلبية: ${esc(o.date)} · عدّل الكمية لو الصرف جزئي.</p>
    <form id="siForm" data-own-submit>
      <div class="row">
        <label class="f">المخزن<select name="warehouse_id" required>${whOpts}</select></label>
        <label class="f">التاريخ<input type="date" name="date" value="${todayStr()}"></label>
        <label class="f">المستلم<input name="received_by" placeholder="اسم من استلم"></label>
      </div>
      <div class="table-wrap"><table class="grid"><thead><tr><th>الكود</th><th>الصنف</th><th>الوحدة</th><th>المطلوب</th><th>اتصرف</th><th>الكمية في الإذن</th></tr></thead><tbody>${rows}</tbody></table></div>
      <div class="actions"><button type="submit">حفظ الإذن</button> <a class="chip" href="#/acc_store_orders">رجوع</a></div>
    </form></div>`);
  const form = document.getElementById('siForm');
  form.onsubmit = async (ev) => {
    ev.preventDefault();
    const fd = new FormData(form);
    const lines = [...form.querySelectorAll('[data-qty]')].map((el) => ({ order_line_id: Number(el.dataset.qty), qty: Number(el.value) })).filter((l) => l.qty > 0);
    if (!lines.length) return toast('اكتب كمية لبند واحد على الأقل', true);
    try {
      const r = await api('/api/acc/deliveries', 'POST', { order_id: o.id, warehouse_id: Number(fd.get('warehouse_id')), date: fd.get('date'), received_by: fd.get('received_by'), lines });
      toast('اتعمل إذن الصرف');
      location.hash = '#/acc_note?id=' + (r && r.id ? r.id : '');
    } catch (e) { toast(e.message, true); }
  };
};

// ===== v885: موديول المقاولات — المشروعات وجداول الكميات (صفحة كاملة) =====
const PJ_STATUS = { open: 'جاري', done: 'منتهي', hold: 'موقوف', cancel: 'ملغي' };
const pjDate = (iso) => (iso ? dmyOf(iso) : '');
const pjDateField = (name, iso, label) => `<label class="f">${esc(label)}
  <span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%">
    <input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${iso ? dmyOf(iso) : ''}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:6px 8px;text-align:center">
    <input type="date" name="${name}" value="${esc(iso || '')}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0">
    <button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button>
  </span></label>`;

// v1011: تاريخ مختصر للقوائم (dd/mm/yy) عشان عمود المدة يفضل ضيق
const pjShort = (d) => { const t = pjDate(d); return /^\d{2}\/\d{2}\/\d{4}$/.test(t) ? t.slice(0, 6) + t.slice(8) : t; };
VIEWS.acc_projects = async () => {
  const list = await api('/api/acc/projects').catch(() => []);
  // v1008: جدول المشروعات — أعمدة بعرض ثابت، الأرقام والتواريخ ما تتقصّش ولا تتداخل، وقيمة العقد والميزانية منفصلين
  const rows = (list || []).map((p) => `<tr>
    <td class="pj-code">${esc(p.code || '')}</td>
    <td class="pj-name"><a href="#/acc_project?id=${p.id}"><b>${esc(p.name)}</b></a>
      <div class="muted pj-sub">${[p.party_name || '—', p.cc_name ? 'مركز: ' + p.cc_name : ''].filter(Boolean).map(esc).join(' · ')}</div>
      ${p.note ? `<div class="muted pj-sub">${esc(p.note)}</div>` : ''}</td>
    <td class="num pj-money"><span class="pj-d">${n2(p.contract_value || 0)}</span></td>
    <td class="num pj-money"><span class="pj-d">${n2(p.budget || 0)}</span></td>
    <td class="pj-dur">${p.start_date ? '<span class="pj-d">' + pjShort(p.start_date) + '</span>' : '<span class="pj-d">—</span>'}${p.end_date ? '<span class="pj-sep">→</span><span class="pj-d">' + pjShort(p.end_date) + '</span>' : ''}</td>
    <td class="pj-st">${PJ_STATUS[p.status] || esc(p.status || '')}</td>
    <td class="no-print pj-act"><a class="sm ghost" href="#/acc_project?id=${p.id}" style="text-decoration:none">فتح العقد</a></td>
  </tr>`).join('');
  render('acc_projects', `<div class="card"><div class="report-head"><h2>المشروعات والعقود</h2>
    <div class="row no-print" style="gap:8px"><a class="sm" href="#/acc_project" style="text-decoration:none;display:inline-block;padding:8px 14px">+ مشروع جديد</a></div></div>
    <p class="muted" style="font-size:13px">كل مشروع = عميل + مركز تكلفة + جدول كميات (بنود بكمية وسعر) + شروط العقد (تأمين ودفعة مقدمة).</p>
    <div class="pj-wrap"><table class="tbl pj-tbl"><thead><tr><th class="pj-code">الكود</th><th class="pj-name">المشروع / العميل</th><th class="num pj-money">قيمة العقد</th><th class="num pj-money">الميزانية</th><th class="pj-dur">المدة</th><th class="pj-st">الحالة</th><th class="no-print pj-act"></th></tr></thead>
    <tbody>${rows || '<tr><td colspan="7" class="muted">مفيش مشروعات بعد.</td></tr>'}</tbody></table></div></div>`);
};

VIEWS.acc_project = async () => {
  const sp = new URLSearchParams(location.hash.split('?')[1] || '');
  const id = Number(sp.get('id')) || 0;
  const [p, parties, ccs, worksRaw] = await Promise.all([
    id ? api('/api/acc/projects/' + id).catch(() => null) : Promise.resolve({ items: [] }),
    api('/api/acc/parties?kind=customer').catch(() => []),
    api('/api/acc/cost-centers').catch(() => []),
    api('/api/acc/works').catch(() => []),
  ]);
  let works = Array.isArray(worksRaw) ? worksRaw.slice() : [];
  const d = p || { items: [] };
  const partyOpts = (parties || []).map((x) => `<option value="${x.id}"${Number(x.id) === Number(d.party_id) ? ' selected' : ''}>${esc(x.name)}</option>`).join('');
  const ccOpts = (ccs || []).map((x) => `<option value="${x.id}"${Number(x.id) === Number(d.cost_center_id) ? ' selected' : ''}>${esc(x.code || '')} — ${esc(x.name)}</option>`).join('');
  render('acc_project', `<div class="card"><div class="report-head"><h2>${id ? 'مشروع: ' + esc(d.name || '') : 'مشروع جديد'}</h2>
    <div class="row no-print" style="gap:8px">${id ? `<a class="sm ghost" href="#/acc_contract?id=${id}" style="text-decoration:none;display:inline-block;padding:8px 14px">العقد</a><a class="sm ghost" href="#/acc_site_custody?p=${id}" style="text-decoration:none;display:inline-block;padding:8px 14px">عهد الموقع</a><a class="sm" href="#/acc_project_report?id=${id}" style="text-decoration:none;display:inline-block;padding:8px 14px">تقرير المشروع</a>` : ''}<a class="sm ghost" href="#/acc_projects" style="text-decoration:none;display:inline-block;padding:8px 14px">رجوع للقائمة</a></div></div>
  <form id="pjForm" style="display:block">
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px">
      <label class="f">اسم المشروع<input name="name" required value="${esc(d.name || '')}"></label>
      <label class="f">الكود<input name="code" value="${esc(d.code || '')}" placeholder="يتولد تلقائي"></label>
      <label class="f">العميل<select name="party_id"><option value="">— بدون —</option>${partyOpts}</select></label>
      <label class="f">مركز التكلفة<select name="cost_center_id"><option value="">— بدون —</option>${ccOpts}</select></label>
      <label class="f">الميزانية<input name="budget" type="number" step="0.01" value="${Number(d.budget) || 0}"></label>
      ${pjDateField('start_date', d.start_date, 'تاريخ البداية')}
      ${pjDateField('end_date', d.end_date, 'تاريخ النهاية')}
      <label class="f">الحالة<select name="status">
        <option value="open"${d.status === 'open' || !d.status ? ' selected' : ''}>جاري</option>
        <option value="done"${d.status === 'done' ? ' selected' : ''}>منتهي</option>
        <option value="hold"${d.status === 'hold' ? ' selected' : ''}>موقوف</option>
        <option value="cancel"${d.status === 'cancel' ? ' selected' : ''}>ملغي</option></select></label>
      <label class="f">تأمين ضمان الأعمال %<input name="retention_pct" type="number" step="0.01" value="${Number(d.retention_pct) || 0}"></label>
      <label class="f">خصم وإضافة %<input name="wht_pct" type="number" step="0.01" value="${d.wht_pct != null ? Number(d.wht_pct) : 1}"></label>
      <label class="f">الدفعة المقدمة %<input name="advance_pct" type="number" step="0.01" value="${Number(d.advance_pct) || 0}"></label>
      <label class="f">الدفعة المقدمة (قيمة)<input name="advance_amount" type="number" step="0.01" value="${Number(d.advance_amount) || 0}"></label>
      <label class="f">استرداد الدفعة المقدمة %<input name="advance_recover_pct" type="number" step="0.01" value="${Number(d.advance_recover_pct) || 0}"></label>
      <label class="f" style="grid-column:1/-1">ملاحظة<input name="note" value="${esc(d.note || '')}"></label>
    </div>
    <h3 style="margin:18px 0 8px">جدول الكميات ${id ? `<button type="button" class="sm ghost no-print" style="margin-inline-start:8px" onclick="boqImport(${id})">استيراد من Excel</button>` : ''}</h3>
    <div class="lst-cards" id="boqCards" style="display:none"></div>
    <div class="report-head" style="margin-bottom:6px"><p class="lst-hint" style="margin:0">كل بند: الكود، اسم العمل، الوحدة، الكمية، سعر الوحدة، وتكلفة الوحدة (لحساب الربح المتوقع). الإجمالي بيتحسب لوحده.</p>
      <div class="row no-print"><input id="boqSearch" class="search-in" placeholder="ابحث بالكود أو اسم البند"></div></div>
    <div class="boq-wrap" style="overflow:auto"><table class="tbl boq-ltbl"><thead><tr><th class="bq-code">الكود</th><th class="bq-name">البند</th><th class="bq-unit">الوحدة</th><th class="bq-qty">الكمية</th><th class="bq-price">السعر</th><th class="bq-cost">تكلفة الوحدة</th><th class="bq-total">الإجمالي</th><th class="no-print bq-act"></th></tr></thead><tbody id="boqBody"></tbody></table></div>
    <div class="row no-print" style="gap:8px;margin-top:8px"><button type="button" class="sm ghost" id="boqAddSec">+ قسم جديد</button><button type="button" class="sm ghost" id="boqAdd">+ بند جديد</button><span class="muted" style="font-size:12.5px;align-self:center">الكود بيتولد لوحده: القسم 1 و2، والبنود جواه 1-1 و1-2</span></div>
    <p style="margin:12px 0;font-size:15px">إجمالي جدول الكميات (قيمة العقد): <b id="boqTot">0.00</b> <span id="boqVo" class="muted" style="font-size:12.5px"></span></p>
    <div class="actions"><button type="submit">حفظ المشروع</button><a class="ghost" href="#/acc_projects" style="text-decoration:none;display:inline-block;padding:10px 18px">إلغاء</a></div>
  </form></div>
  ${id ? `<div class="card" style="margin-top:14px"><div class="report-head"><h2>أوامر التغيير</h2>
    <div class="row no-print" style="gap:8px"><button class="sm" id="voNew">+ أمر تغيير</button></div></div>
    <div id="voBox" class="muted">جاري التحميل…</div></div>
  <div class="card" style="margin-top:14px"><div class="report-head"><h2>مقاولو الباطن</h2>
    <div class="row no-print" style="gap:8px"><a class="sm" href="#/acc_subcontract_new?p=${id}" style="text-decoration:none;display:inline-block;padding:8px 14px">+ عقد باطن</a></div></div>
    <div id="subBox" class="muted">جاري التحميل…</div></div>
  <div class="card" style="margin-top:14px"><div class="report-head"><h2>ضمان الأعمال (محتجز)</h2>
    <div class="row no-print" style="gap:8px"><button class="sm" id="retRelBtn">إفراج عن ضمان</button></div></div>
    <div id="retBox" class="muted">جاري التحميل…</div></div>
  <div class="card" style="margin-top:14px"><div class="report-head"><h2>الدفعة المقدمة</h2>
    <div class="row no-print" style="gap:8px"><button class="sm" id="advGet">استلام الدفعة المقدمة</button></div></div>
    <div class="table-wrap" style="overflow:auto"><table class="tbl" style="width:100%;font-size:13px">
      <thead><tr><th>المتفق عليها</th><th class="num">المستلم</th><th class="num">المسترد من المستخلصات (معتمد)</th><th class="num">محجوز في مسودات</th><th class="num">المتبقي للاسترداد</th></tr></thead>
      <tbody><tr><td>${n2(d.advance_amount || 0)}</td><td class="num">${n2(d.advance_received || 0)}</td><td class="num">${n2(d.advance_recovered_sum || 0)}</td><td class="num">${n2(d.advance_draft_reserved || 0)}</td><td class="num"><b>${n2(Math.max(0, (Number(d.advance_amount) || 0) - (Number(d.advance_recovered_sum) || 0)))}</b></td></tr></tbody></table></div>
  </div>
  <div class="card" style="margin-top:14px"><div class="report-head"><h2>المستخلصات</h2><div class="row no-print" style="gap:8px"><a class="sm" href="#/acc_claim?p=${id}" style="text-decoration:none;display:inline-block;padding:8px 14px">+ مستخلص جديد</a></div></div>
    <div id="claimsBox" class="muted">جاري التحميل…</div></div>` : ''}`);
  const f = document.getElementById('pjForm'), body = document.getElementById('boqBody');
  // v993/v994: نسبة الدفعة المقدمة بتحسب القيمة من قيمة العقد، وبتتحدث لو القيمة اتغيرت، وما بتلمسش مبلغ كتبه بإيده
  let advAuto = true;
  const boqNow = () => Number(String((document.getElementById('boqTot') || {}).textContent || '').replace(/[^0-9.]/g, '')) || 0;
  const syncAdv = (force) => {
    if (!f || !f.advance_pct) return;
    const pct = Number(f.advance_pct.value) || 0;
    const t2 = boqNow();
    if (pct > 0 && t2 > 0 && (force || advAuto)) {
      f.advance_amount.value = (Math.round(t2 * pct) / 100).toFixed(2);
      advAuto = true;
    }
  };
  if (f && f.advance_pct) {
    advAuto = !(Number(f.advance_amount.value) > 0) || Math.abs(Number(f.advance_amount.value) - (Math.round(boqNow() * (Number(f.advance_pct.value) || 0)) / 100)) < 0.01;
    if (f.advance_recover_pct) f.advance_recover_pct.dataset.prev = String(Number(f.advance_recover_pct.value) || 0);
    f.advance_pct.oninput = () => {
      syncAdv(true);
      const pct = Number(f.advance_pct.value) || 0;
      if (f.advance_recover_pct) {
        const prev = Number(f.advance_recover_pct.dataset.prev || 0);
        if (!(Number(f.advance_recover_pct.value) > 0) || Number(f.advance_recover_pct.value) === prev) f.advance_recover_pct.value = pct;
        f.advance_recover_pct.dataset.prev = pct;
      }
    };
    if (f.advance_amount) f.advance_amount.oninput = () => { advAuto = false; };
  }
  // v989: عقود مقاولي الباطن على المشروع
  { const sb = document.getElementById('subBox');
    if (sb) {
      const r = await api('/api/acc/projects/' + id + '/subcontracts').catch(() => null);
      if (!r) sb.textContent = 'تعذر التحميل';
      else {
        const rows = (r || []).filter((x) => x.status !== 'void').map((x) => `<tr><td><a href="#/acc_subcontract?id=${x.id}">${esc(x.number || '')}</a></td><td>${pjDate(x.date)}</td><td>${esc(x.party_name || '')}</td>
          <td class="num">${n2(x.sub_amount)}</td><td class="num">${n2(x.owner_amount)}</td>
          <td class="num" style="color:${(x.margin || 0) < 0 ? '#c0392b' : '#0f9d6b'}">${n2(x.margin)}</td>
          <td class="num">${n2(x.claimed_gross)}</td><td class="num">${n2(x.bcharge_total)}</td>
          <td class="no-print"><a class="sm ghost" href="#/acc_subclaims?p=${id}&sub=${x.id}" style="text-decoration:none;display:inline-block;padding:6px 10px">مستخلص</a></td></tr>`).join('');
        sb.innerHTML = `<div class="table-wrap" style="overflow:auto"><table class="tbl" style="width:100%;font-size:12.5px">
          <thead><tr><th>الرقم</th><th>التاريخ</th><th>المقاول</th><th class="num">قيمة الباطن</th><th class="num">قيمة المالك</th><th class="num">الفرق</th><th class="num">مستخلصات</th><th class="num">مسحوبات</th><th class="no-print"></th></tr></thead>
          <tbody>${rows || '<tr><td colspan="9" class="muted">مفيش عقود مقاولي باطن على المشروع ده</td></tr>'}</tbody></table></div>`;
      }
    } }
  // v987: أوامر التغيير — مسودة لحد الاعتماد، وبعدها بس تأثر على جدول الكميات وقيمة العقد
  { const vb = document.getElementById('voBox'), vbtn = document.getElementById('voNew');
    if (vb) {
      const kindAr = { add: 'إضافة بند', qty: 'تعديل كمية', price: 'تعديل سعر', omit: 'حذف بند', time: 'تمديد مدة' };
      const loadVos = async () => {
        const r = await api('/api/acc/projects/' + id + '/vos').catch(() => null);
        if (!r) { vb.textContent = 'تعذر التحميل'; return; }
        const rows = (r.rows || []).map((v) => `<tr><td>${esc(v.number || '')}</td><td>${pjDate(v.date)}</td><td>${esc(kindAr[v.kind] || v.kind)}</td>
          <td>${esc(v.item_code ? (v.item_code + ' — ' + (v.item_name || '')) : (v.name || '—'))}</td>
          <td class="num">${v.kind === 'qty' || v.kind === 'omit' ? n2(v.qty_delta) : v.kind === 'price' ? n2(v.price_new) : v.kind === 'time' ? (v.days_ext + ' يوم') : n2(v.qty_delta)}</td>
          <td>${v.status === 'approved' ? 'معتمد' : v.status === 'void' ? 'ملغي' : 'مسودة'}</td>
          <td class="no-print">${v.status === 'draft' ? `<button class="sm" onclick="voApprove(${v.id},${id})">اعتماد</button> <button class="sm ghost" onclick="voVoid(${v.id},${id})">إلغاء</button>` : ''}</td></tr>`).join('');
        vb.innerHTML = `<div class="table-wrap" style="overflow:auto"><table class="tbl" style="width:100%;font-size:12.5px">
          <thead><tr><th>الرقم</th><th>التاريخ</th><th>النوع</th><th>البند</th><th class="num">التغيير</th><th>الحالة</th><th class="no-print"></th></tr></thead>
          <tbody>${rows || '<tr><td colspan="7" class="muted">مفيش أوامر تغيير</td></tr>'}</tbody></table></div>
          <p class="muted" style="margin:8px 0 0;font-size:12.5px">قيمة العقد الأصلية ${n2(r.contract_original)} · قيمة العقد المعدلة <b>${n2(r.contract_current)}</b>${r.end_date ? ' · نهاية العقد ' + pjDate(r.end_date) : ''}</p>`;
        return r;
      };
      await loadVos();
      window.voReload = loadVos;
      if (vbtn) vbtn.onclick = async () => {
        const items = (d.items || []);
        const iopts = items.map((x) => `<option value="${x.id}">${esc(x.code || '')} — ${esc(x.name || '')}</option>`).join('');
        const bg = modal('أمر تغيير جديد', `<form id="voForm">
          ${pjDateField('date', new Date().toISOString().slice(0, 10), 'التاريخ')}
          <label class="f">النوع<select name="kind"><option value="qty">تعديل كمية</option><option value="add">إضافة بند</option><option value="price">تعديل سعر</option><option value="omit">حذف بند</option><option value="time">تمديد مدة</option></select></label>
          <label class="f vo-item">البند<select name="item_id">${iopts}</select></label>
          <label class="f vo-qty">التغيير في الكمية (بالسالب للنقص)<input name="qty_delta" type="number" step="0.001" value="0"></label>
          <label class="f vo-price">السعر الجديد<input name="price" type="number" step="0.01" value="0"></label>
          <label class="f vo-add" style="display:none">اسم البند الجديد<input name="name"></label>
          <label class="f vo-add" style="display:none">الوحدة<input name="unit"></label>
          <label class="f vo-days" style="display:none">أيام التمديد<input name="days" type="number" step="1" value="0"></label>
          <label class="f" style="grid-column:1/-1">السبب<input name="reason" required placeholder="مثال: VO-01 أعمال إضافية بطلب العميل"></label>
          <div class="actions"><button type="submit">حفظ كمسودة</button><button type="button" class="ghost" onclick="this.closest('.modal-bg').remove()">إلغاء</button></div></form>`);
        const vf = bg.querySelector('#voForm');
        const sync = () => {
          const k = vf.kind.value;
          bg.querySelector('.vo-item').style.display = ['qty', 'price', 'omit'].includes(k) ? '' : 'none';
          bg.querySelector('.vo-qty').style.display = k === 'qty' ? '' : 'none';
          bg.querySelector('.vo-price').style.display = (k === 'price' || k === 'add') ? '' : 'none';
          bg.querySelectorAll('.vo-add').forEach((e) => { e.style.display = k === 'add' ? '' : 'none'; });
          bg.querySelector('.vo-days').style.display = k === 'time' ? '' : 'none';
        };
        vf.kind.onchange = sync; sync();
        vf.onsubmit = async (ev) => {
          ev.preventDefault();
          try {
            await api('/api/acc/projects/' + id + '/vos', 'POST', { date: vf.date.value, kind: vf.kind.value, item_id: vf.item_id.value, qty_delta: vf.qty_delta.value, price: vf.price.value, name: vf.name.value, unit: vf.unit.value, days: vf.days.value, reason: vf.reason.value });
            bg.remove(); toast('اتحفظ كمسودة — يأثر بعد الاعتماد'); loadVos();
          } catch (e) { toast(e.message, true); }
        };
      };
    } }
  // v986: كارت ضمان الأعمال — محتجز/مُفج/المتبقي + زر إفراج
  { const rb = document.getElementById('retBox'), rbtn = document.getElementById('retRelBtn');
    if (rb) {
      const rt = await api('/api/acc/projects/' + id + '/retention').catch(() => null);
      if (rt) {
        const rows = (rt.releases || []).map((x) => `<tr><td><a href="#/acc_ret_release?id=${x.id}">${esc(x.number || '')}</a></td><td>${pjDate(x.date)}</td><td>${({ full: 'كامل', half1: 'استلام ابتدائي', half2: 'استلام نهائي' }[String(x.stage)] || esc(x.stage || ''))}</td><td class="num">${n2(x.amount)}</td></tr>`).join('');
        rb.innerHTML = `<div class="table-wrap" style="overflow:auto"><table class="tbl" style="width:100%;font-size:13px">
          <thead><tr><th>المحتجز فعليًا</th><th class="num">المُفرج عنه</th><th class="num">المتبقي محتجز</th><th class="num">متوقع (غير مفوتر)</th></tr></thead>
          <tbody><tr><td>${n2(rt.accrued)}</td><td class="num">${n2(rt.released)}</td><td class="num"><b>${n2(rt.outstanding)}</b></td><td class="num">${n2(rt.pending)}</td></tr></tbody></table></div>
          ${rows ? `<div class="table-wrap" style="overflow:auto;margin-top:8px"><table class="tbl" style="width:100%;font-size:12.5px"><thead><tr><th>المستند</th><th>التاريخ</th><th>المرحلة</th><th class="num">المبلغ</th></tr></thead><tbody>${rows}</tbody></table></div>` : ''}`;
        if (rbtn) rbtn.onclick = () => retRelease(id, rt.outstanding);
      }
    } }
  // v985: استلام الدفعة المقدمة في الخزينة/البنك (سند قبض + قيد مدين الخزينة ÷ دائن دفعات مقدمة من العملاء)
  { const advBtn = document.getElementById('advGet');
    if (advBtn) advBtn.onclick = async () => {
      const tr = await api('/api/acc/treasury').catch(() => []);
      const opts = (tr || []).map((t) => `<option value="${t.id}">${esc(t.name)}</option>`).join('');
      const left = Math.max(0, (Number(d.advance_amount) || 0) - (Number(d.advance_received) || 0));
      const bg = modal('استلام الدفعة المقدمة', `<form id="advForm">
        ${pjDateField('date', new Date().toISOString().slice(0, 10), 'التاريخ')}
        <label class="f">المبلغ<input name="amount" type="number" step="0.01" value="${left}"></label>
        <label class="f">استلمت في<select name="account_id">${opts}</select></label>
        <div class="actions"><button type="submit">تسجيل الاستلام</button><button type="button" class="ghost" onclick="this.closest('.modal-bg').remove()">إلغاء</button></div></form>`);
      const af = bg.querySelector('#advForm');
      af.onsubmit = async (ev) => {
        ev.preventDefault();
        try { const r = await api('/api/acc/projects/' + id + '/advance', 'POST', { date: af.date.value, amount: af.amount.value, account_id: af.account_id.value }); bg.remove(); toast('تم استلام ' + n2(r.amount) + ' — سند ' + r.voucher_no); router(); }
        catch (e) { toast(e.message, true); }
      };
    }; }
  const voVal = (x) => Math.abs(Number(x) || 0) > 0.004;
  const tot = () => {
    let orig = 0, rev = 0;
    [...body.querySelectorAll('tr[data-kind="item"]')].forEach((r) => {
      const qElB = r.querySelector('.bqQ'); if (!qElB) return; const q = Number(qElB.value) || 0, pr2 = Number(r.querySelector('.bqP').value) || 0, vo = Number(r.dataset.vo) || 0;
      orig += q * pr2; rev += (q + vo) * pr2;
      const c = r.querySelector('.bqT'); if (c) c.textContent = n2((q + vo) * pr2);
    });
    const el = document.getElementById('boqTot');
    el.textContent = n2(rev);
    const voEl = document.getElementById('boqVo');
    if (voEl) voEl.innerHTML = voVal(rev - orig) ? `أصلية ${n2(orig)} + أوامر تغيير ${n2(rev - orig)}` : '';
    try { syncAdv(false); } catch (e) { /* الحقل مش موجود */ }
  };
  // v940: الكود بيتولد لوحده — القسم رقمه 1 و2، والبنود جوه القسم 1-1 و1-2، وقسم جديد يبدأ 2-1
  const renumber = () => {
    let sec = 0, item = 0;
    const rows = [...body.querySelectorAll('tr')];
    // v957: جدول مستورد من Excel (بدون أقسام) بيفضل بكوده زي ما هو، مش بيتعاد ترقيمه
    const hasSec = rows.some((tr) => tr.dataset.kind === 'section');
    rows.forEach((tr) => {
      const cell = tr.querySelector('.bqCode');
      // الصفوف الفاضية ما بتاخدش رقم لحد ما يتكتب اسمها
      if (!rowName(tr).trim()) { cell.textContent = ''; return; }
      if (!hasSec) { item += 1; cell.textContent = tr.dataset.code || String(item); return; }
      if (tr.dataset.kind === 'section') { sec += 1; item = 0; cell.textContent = String(sec); }
      else { item += 1; cell.textContent = (sec || 1) + '-' + item; }
    });
  };
  // v944: اسم البند بيتختار من كتالوج بنود الأعمال، والكود بيتولد لوحده
  const rowName = (tr) => { const sel = tr.querySelector('.bqW'); return sel ? String(sel.value || '') : String((tr.querySelector('.bqN') || {}).value || ''); };
  const worksOpts = (cur) => {
    const names = works.map((w) => w.name);
    const extra = cur && !names.includes(cur) ? `<option value="${esc(cur)}" selected>${esc(cur)}</option>` : '';
    return '<option value="">— اختار البند —</option>' + extra + works.map((w) => `<option value="${esc(w.name)}"${w.name === cur ? ' selected' : ''}>${esc(w.name)}</option>`).join('');
  };
  const workByName = (n) => works.find((w) => w.name === n) || null;
  const refreshWorkSelects = () => { document.querySelectorAll('#boqBody .bqW').forEach((sel) => { const cur = sel.value; sel.innerHTML = worksOpts(cur); sel.value = cur; }); };
  const newWorkDialog = (tr) => {
    const bg = modal('بند عمل جديد', `<form id="wForm">
      <label class="f">اسم البند<input name="name" required placeholder="مثال: أعمال الحفر"></label>
      <label class="f">الوحدة<input name="unit" placeholder="م3 / م2 / عدد"></label>
      <label class="f">سعر الوحدة<input name="price" type="number" step="0.01" value="0"></label>
      <div class="actions"><button type="submit">حفظ البند</button><button type="button" class="ghost" id="wCancel">إلغاء</button></div></form>`);
    bg.querySelector('#wCancel').onclick = () => bg.remove();
    bg.querySelector('#wForm').onsubmit = async (ev) => {
      ev.preventDefault();
      const f2 = ev.target;
      try {
        const w = await api('/api/acc/works', 'POST', { name: f2.name.value, unit: f2.unit.value, price: f2.price.value });
        works = works.concat([{ id: w.id, code: w.code, name: w.name, unit: w.unit, price: w.price }]);
        bg.remove();
        refreshWorkSelects();
        const sel = tr.querySelector('.bqW'); if (sel) { sel.value = w.name; sel.dispatchEvent(new Event('change')); }
        toast('اتضاف للقائمة: ' + w.name);
      } catch (e) { toast(e.message, true); }
    };
  };
  const addRow = (it, kind) => {
    const isSec = kind === 'section';
    const tr = document.createElement('tr');
    tr.dataset.kind = isSec ? 'section' : 'item';
    if (!isSec && it && it.code) tr.dataset.code = String(it.code);
    if (!isSec && it) tr.dataset.vo = String(Number(it.approved_vo_qty) || 0);
    if (isSec) tr.className = 'bq-sec';
    const cur = (it && it.name) || '';
    const w = workByName(cur);
    tr.innerHTML = `<td class="bq-code bqCode"></td>
      <td class="bq-name">${isSec
        ? `<input class="bqN" placeholder="اسم القسم (مثال: أعمال الخرسانة)" value="${esc(cur)}" style="width:100%;min-width:220px">`
        : `<select class="bqW" style="width:100%;min-width:220px">${worksOpts(cur)}</select><button type="button" class="sm ghost bqNewW" style="margin-top:6px">+ عمل جديد</button>`}</td>
      ${isSec ? '<td class="bq-unit"></td><td class="bq-qty"></td><td class="bq-price"></td><td class="bq-cost"></td><td class="bq-total"></td>' : `<td class="bq-unit"><input class="bqU" value="${esc((it && it.unit) || (w && w.unit) || '')}" style="width:100%"></td>
      <td class="bq-qty"><input class="bqQ" type="number" step="0.001" value="${Number(it && it.qty) || 0}" style="width:100%">${Number(it && it.approved_vo_qty) ? `<div class="muted" style="font-size:11px;white-space:nowrap">+${n2(Number(it && it.approved_vo_qty))} أمر تغيير<br><b>${n2((Number(it.qty) || 0) + Number(it.approved_vo_qty))}</b></div>` : ''}</td>
      <td class="bq-price"><input class="bqP" type="number" step="0.01" value="${Number(it && it.price) || (w ? Number(w.price) || 0 : 0)}" style="width:100%"></td>
      <td class="bq-cost"><input class="bqC" type="number" step="0.01" value="${Number(it && it.cost) || 0}" style="width:100%"></td>
      <td class="bq-total bqT">0.00</td>`}
      <td class="no-print bq-act"><button type="button" class="sm bqDel">حذف</button></td>`;
    body.appendChild(tr);
    const upd = () => { const t = tr.querySelector('.bqT'); if (t) { const q = (Number(tr.querySelector('.bqQ').value) || 0) + (Number(tr.dataset.vo) || 0); t.textContent = n2(q * (Number(tr.querySelector('.bqP').value) || 0)); } tot(); };
    if (!isSec) {
      tr.querySelector('.bqQ').oninput = upd; tr.querySelector('.bqP').oninput = upd;
      const sel = tr.querySelector('.bqW');
      sel.onchange = () => {
        const ww = workByName(sel.value);
        if (ww) { tr.querySelector('.bqU').value = ww.unit || ''; tr.querySelector('.bqP').value = Number(ww.price) || 0; }
        renumber(); upd();
      };
      tr.querySelector('.bqNewW').onclick = () => newWorkDialog(tr);
    }
    tr.querySelector('.bqN') && (tr.querySelector('.bqN').oninput = renumber);
    tr.querySelector('.bqDel').onclick = () => { tr.remove(); renumber(); tot(); };
    renumber(); upd();
  };
  if (id) loadClaims(id);
  const allItems = d.items || [];
  const tops = allItems.filter((x) => !x.parent_id);
  if (tops.length) {
    tops.forEach((t) => {
      const kids = allItems.filter((x) => Number(x.parent_id) === Number(t.id));
      if (kids.length) { addRow(t, 'section'); kids.forEach((k) => addRow(k, 'item')); }
      else addRow(t, 'item');
    });
  } else addRow(null, 'item');
  document.getElementById('boqAdd').onclick = () => addRow(null, 'item');
  const secBtn = document.getElementById('boqAddSec');
  if (secBtn) secBtn.onclick = () => {
    // لو فيه صف بند فاضي لوحده، نشيله قبل ما نضيف القسم
    const only = [...body.querySelectorAll('tr')];
    if (only.length === 1 && only[0].dataset.kind === 'item' && !rowName(only[0]).trim()) only[0].remove();
    addRow(null, 'section');
  };
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    // v940: الشجرة — أقسام وبندها، والكود جاي من الترقيم التلقائي
    const items = [];
    let secIdx = -1;
    [...body.querySelectorAll('tr')].forEach((tr) => {
      const nm = rowName(tr).trim();
      if (!nm) return;
      const code = (tr.querySelector('.bqCode').textContent || '').trim();
      if (tr.dataset.kind === 'section') {
        secIdx += 1;
        items.push({ kind: 'section', code, name: nm, unit: '', qty: 0, price: 0 });
      } else {
        items.push({ kind: 'item', sec: secIdx, code, name: nm, unit: tr.querySelector('.bqU').value, qty: Number(tr.querySelector('.bqQ').value) || 0, price: Number(tr.querySelector('.bqP').value) || 0, cost: Number((tr.querySelector('.bqC') || {}).value) || 0 });
      }
    });
    const payload = { name: f.name.value, code: f.code.value, party_id: f.party_id.value, cost_center_id: f.cost_center_id.value,
      budget: f.budget.value, start_date: f.start_date.value, end_date: f.end_date.value, status: f.status.value,
      retention_pct: f.retention_pct.value, wht_pct: f.wht_pct ? f.wht_pct.value : 1, advance_pct: f.advance_pct ? f.advance_pct.value : 0, advance_amount: f.advance_amount.value, advance_recover_pct: f.advance_recover_pct.value,
      note: f.note.value, items };
    try {
      if (id) await api('/api/acc/projects/' + id, 'PUT', payload); else await api('/api/acc/projects', 'POST', payload);
      toast('تم حفظ المشروع'); location.hash = '#/acc_projects'; router();
    } catch (e) { toast(e.message, true); }
  };
};


// ===== v888: مستخلصات المشروع =====
// v950: نوع المستخلص
window.ctName = (t) => ({ final: 'ختامى', variation: 'أعمال إضافية' }[String(t || 'running')] || 'جارى');
window.loadClaims = async (pid) => {
  // v1016: كروت ملخص المقايسة — قيمة، منفذ، متبقي
  { const bc = document.getElementById('boqCards');
    if (bc && pid) {
      const bs = await api('/api/acc/projects/' + pid + '/boq-status').catch(() => []);
      const val = (bs || []).reduce((t, x) => t + (Number(x.qty) || 0) * (Number(x.price) || 0), 0);
      const exe = (bs || []).reduce((t, x) => t + (Number(x.claimed) || 0) * (Number(x.price) || 0), 0);
      bc.style.display = '';
      bc.innerHTML = `<div class="lst-card"><span>قيمة المقايسة</span><b>${n2(val)}</b></div>
        <div class="lst-card"><span>المنفذ (كميات متعاقدة)</span><b>${n2(exe)}</b></div>
        <div class="lst-card"><span>المتبقي</span><b>${n2(val - exe)}</b></div>`;
    } }
  const box = document.getElementById('claimsBox'); if (!box) return;
  const rows = await api('/api/acc/projects/' + pid + '/claims').catch(() => []);
  const st = (s2) => ({ draft: 'مسودة', issued: 'مُصدَر', approved: 'معتمد', rejected: 'مرفوض', posted: 'مرحّل', invoiced: 'مفوتر', void: 'ملغي' }[s2] || s2);
  const docCell = (r) => {
    const bits = [];
    if (r.invoice_no) bits.push('<a href="#/acc_invoice?id=' + r.invoice_id + '">' + esc(r.invoice_no) + '</a>');
    if (r.credit_note_no) bits.push('<span class="muted">إشعار ' + esc(r.credit_note_no) + '</span>');
    return bits.join(' · ') || '<span class="muted">—</span>';
  };
  // v1016: قائمة المستخلصات — كروت ملخص + بحث + بادج حالة + زرار واحد لكل صف
  const liveC = (rows || []).filter((r) => r.status !== 'void');
  const sumC = (k) => liveC.reduce((t, r) => t + (Number(r[k]) || 0), 0);
  const pillOf = (s2) => (s2 === 'void' || s2 === 'rejected') ? '<span class="pill off">' + esc(st(s2)) + '</span>'
    : (s2 === 'approved' || s2 === 'invoiced' || s2 === 'posted') ? '<span class="pill on">' + esc(st(s2)) + '</span>'
      : '<span class="pill warn">' + esc(st(s2)) + '</span>';
  const actOf = (r) => {
    if (!r.invoice_id && r.status === 'draft') return `<button class="sm" onclick="claimAct(${r.id},'issue',${pid})">إصدار</button>`;
    if (!r.invoice_id && r.status === 'issued') return `<button class="sm" onclick="claimAct(${r.id},'approve',${pid})">اعتماد</button>`;
    if (!r.invoice_id && r.status === 'approved') return `<button class="sm" onclick="claimInvoice(${r.id},${pid})">فاتورة مبيعات</button>`;
    if (r.invoice_id && !r.credit_note_no) return `<button class="sm ghost" onclick="claimCreditNote(${r.id},${r.invoice_id},${pid})">إشعار دائن</button>`;
    return `<a class="sm ghost" href="#/acc_claim_view?id=${r.id}" style="text-decoration:none">عرض</a>`;
  };
  box.innerHTML = `<p class="lst-hint">كل مستخلص: قيمته، المحتجز، الدفعة المقدمة المستردة، والصافي. الأزرار بتتحرك مع حالة المستخلص.</p>
  <div class="lst-cards">
    <div class="lst-card"><span>إجمالي الأعمال (قبل الضريبة)</span><b>${n2(sumC('gross_amount'))}</b></div>
    <div class="lst-card"><span>المحتجز</span><b>${n2(sumC('retention_amount'))}</b></div>
    <div class="lst-card"><span>الصافي (شامل الضريبة بعد الخصومات)</span><b>${n2(sumC('net_amount'))}</b></div>
  </div>
  <p class="muted" style="margin:0 0 10px;font-size:12.5px">الصافي = الأعمال + الضريبة − المحتجز − الدفعة المقدمة المستردة − خصم وإضافة − الغرامات.</p>
  <div class="row no-print" style="margin:0 0 10px"><input id="clSearch" class="search-in" placeholder="ابحث برقم المستخلص أو النوع"></div>
  <div class="claims-wrap" style="overflow:auto"><table class="tbl sc-ltbl"><thead><tr><th class="sc-num">الرقم</th><th class="sc-date">التاريخ</th><th class="sc-party">النوع / الفترة</th><th class="num sc-money">الإجمالي</th><th class="num sc-money">محتجز</th><th class="num sc-money">الصافي</th><th class="sc-st">الحالة</th><th class="no-print sc-act"></th></tr></thead>
    <tbody>${(rows || []).map((r) => `<tr data-q="${esc(((r.claim_no || '') + ' ' + ctName(r.claim_type) + ' ' + (r.status || '')).toLowerCase())}">
      <td class="sc-num" data-label="الرقم"><a href="#/acc_claim_view?id=${r.id}">${esc(r.claim_no || '')}</a></td>
      <td class="sc-date" data-label="التاريخ">${pjDate(r.date)}</td>
      <td class="sc-party" data-label="النوع / الفترة">${esc(ctName(r.claim_type))}${r.variation_ref ? ' · ' + esc(r.variation_ref) : ''}<div class="muted lst-sub">${esc((r.period_from || r.date || '') + (r.period_to && r.period_to !== (r.period_from || r.date) ? ' → ' + r.period_to : ''))}${r.invoice_no ? ' · فاتورة ' + esc(r.invoice_no) : ''}</div></td>
      <td class="num sc-money" data-label="إجمالي الأعمال">${n2(r.gross_amount)}</td>
      <td class="num sc-money" data-label="محتجز">${n2(r.retention_amount)}</td>
      <td class="num sc-money" data-label="الصافي"><b>${n2(r.net_amount)}</b></td>
      <td class="sc-st" data-label="الحالة">${pillOf(r.status)}</td>
      <td class="no-print sc-act" data-label="">${actOf(r)}</td></tr>`).join('') || '<tr><td colspan="8" class="muted">مفيش مستخلصات بعد.</td></tr>'}
  </tbody></table></div>`;
  const clS = document.getElementById('clSearch');
  if (clS) clS.oninput = () => { const q = clS.value.trim().toLowerCase(); box.querySelectorAll('tr[data-q]').forEach((tr) => { tr.style.display = (!q || tr.dataset.q.includes(q)) ? '' : 'none'; }); };
};
// v954: إصدار/اعتماد/رفض المستخلص
window.claimAct = async (id, act, pid) => {
  const msg = { issue: 'إصدار المستخلص؟', approve: 'اعتماد المستخلص؟ بعد كده ينفع يتعمل له فاتورة.', reject: 'رفض المستخلص؟' }[act];
  let reason = '';
  if (act === 'reject') { reason = await appPrompt('سبب الرفض؟', ''); if (!reason) return; }
  // v1004: الإصدار مش بيتوقف على تأكيد — الاعتماد بس هو اللي بيسأل
  else if (act === 'approve' && !await appConfirm(msg)) return;
  try { await api('/api/acc/claims/' + id + '/' + act, 'POST', act === 'reject' ? { reason } : {}); toast({ issue: 'تم الإصدار', approve: 'تم الاعتماد', reject: 'تم الرفض' }[act]); loadClaims(pid); } catch (e) { toast(e.message, true); }
};
// v909: ترحيل المستخلص لفاتورة مبيعات (السيرفر بيعمل الفاتورة والضريبة والقيد ورصيد العميل)
// v964.2: قبل الترحيل بنسأل عن ض.ق.م وضريبة الخصم والإضافة — نفس منطق فاتورة المبيعات
window.claimInvoice = async (id, pid) => {
  let c = null;
  try { c = await api('/api/acc/claims/' + id); } catch (e) { return toast(e.message, true); }
  const st = state.settings || {};
  const gross = Number(c.gross_amount) || 0;
  const vatPct = Number(st.acc_vat_std) || 14;
  const retAmt = Number(c.retention_amount) || 0, advAmt = Number(c.advance_recovered) || 0;
  // v996: نسبة الخصم والإضافة بتيجي من المستخلص (اللي خدها من العقد) — مش بنسأل تاني
  const whtRateClaim = Number(c.wht_pct) || 0;
  const whtClaim = Number(c.wht_amount) || (whtRateClaim > 0 ? Math.round(gross * whtRateClaim) / 100 : 0);
  const bg = modal('فاتورة مبيعات — مستخلص ' + esc(c.claim_no || ''), `
    <div class="muted" style="margin-bottom:10px">إجمالي المستخلص قبل الضريبة: <b>${n2(gross)}</b>${retAmt ? ' · تأمين محتجز ' + n2(retAmt) : ''}${advAmt ? ' · مسترد دفعة مقدمة ' + n2(advAmt) : ''}</div>
    <form id="ciForm" style="display:block">
      <label style="display:flex;gap:8px;align-items:center;margin-bottom:8px"><input type="checkbox" name="vat" checked> ضريبة القيمة المضافة (${vatPct}%)</label>
      <div class="muted" style="margin-bottom:8px">ضريبة الخصم والإضافة: <b>${n2(whtClaim)}</b> (${whtRateClaim}% من المستخلص — نسبتها من العقد)${whtRateClaim ? '' : ' · مفيش خصم على المستخلص ده'}</div>
      <div id="ciPrev" style="background:#f4f8f9;border:1px solid #e3ecee;border-radius:8px;padding:8px 10px;margin:10px 0;font-size:13px"></div>
      <div class="actions"><button type="submit">إنشاء الفاتورة</button><button type="button" class="ghost" onclick="this.closest('.modal-bg').remove()">إلغاء</button></div>
    </form>`);
  const f = bg.querySelector('#ciForm'), prev = bg.querySelector('#ciPrev');
  const calc = () => {
    const vatOn = f.vat.checked;
    const vat = vatOn ? gross * vatPct / 100 : 0;
    const total = gross + vat;
    const wht = whtClaim;
    const due = total - wht - retAmt - advAmt;
    prev.innerHTML = `الإجمالي بعد الضريبة: <b>${n2(total)}</b><br>${wht > 0 ? 'خصم وإضافة (' + whtRateClaim + '%): <b>' + n2(wht) + '</b><br>' : ''}${retAmt ? 'تأمين محتجز: <b>' + n2(retAmt) + '</b><br>' : ''}${advAmt ? 'مسترد دفعة مقدمة: <b>' + n2(advAmt) + '</b><br>' : ''}الصافي المستحق على العميل: <b>${n2(due)}</b>`;
  };
  f.addEventListener('input', calc); f.addEventListener('change', calc); calc();
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    try {
      const r = await api('/api/acc/claims/' + id + '/invoice', 'POST', { no_vat: f.vat.checked ? 0 : 1, wht_on: whtRateClaim > 0 ? 1 : 0, wht_rate: whtRateClaim });
      bg.remove(); toast('اتعملت فاتورة ' + (r.invoice_no || '')); loadClaims(pid);
    } catch (e) { toast(e.message, true); }
  };
};
// v909: إشعار دائن يعكس فاتورة المستخلص (عبر مسار الإشعارات الموجود)
window.claimCreditNote = async (id, invId, pid) => {
  const reason = await appPrompt('سبب الإشعار الدائن؟', 'عكس مستخلص');
  if (!reason) return;
  try {
    const inv = await api('/api/acc/invoices/' + invId);
    const lines = (inv.lines || []).filter((l) => Number(l.net) > 0).map((l) => ({ ref_line_id: l.id, net: Number(l.net) }));
    if (!lines.length) return toast('الفاتورة مفيش فيها بنود', true);
    await api('/api/acc/notes', 'POST', { invoice_id: invId, type: 'credit', reason, date: new Date().toISOString().slice(0, 10), lines });
    toast('اتعمل إشعار دائن على الفاتورة'); loadClaims(pid);
  } catch (e) { toast(e.message, true); }
};
window.voidClaim = async (id, pid) => {
  if (!await appConfirm('إلغاء المستخلص؟')) return;
  try { await api('/api/acc/claims/' + id + '/void', 'POST', {}); toast('تم الإلغاء'); loadClaims(pid); } catch (e) { toast(e.message, true); }
};
window.claimModal = async (pid) => {
  const [st, pr] = await Promise.all([api('/api/acc/projects/' + pid + '/boq-status'), api('/api/acc/projects/' + pid)]);
  const bg = modal('مستخلص جديد — ' + (pr.name || ''), `<form id="clForm" style="display:block">
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px;margin-bottom:8px">
      ${pjDateField('date', new Date().toISOString().slice(0,10), 'التاريخ')}
      ${pjDateField('period_from', new Date().toISOString().slice(0,10), 'من فترة')}
      ${pjDateField('period_to', new Date().toISOString().slice(0,10), 'إلى فترة')}
      <label class="f">تأمين %<input name="retention_pct" type="number" step="0.01" value="${Number(pr.retention_pct) || 0}"></label>
      <label class="f">استرداد دفعة مقدمة %<input name="advance_recover_pct" type="number" step="0.01" value="${Number(pr.advance_recover_pct) || 0}"></label>
      <label class="f">خصم وإضافة %<input name="wht_pct" type="number" step="0.01" value="${pr.wht_pct != null ? Number(pr.wht_pct) : 1}"></label>
      <label class="f">نوع المستخلص<select name="claim_type"><option value="running">جارى</option><option value="final">ختامى</option><option value="variation">أعمال إضافية</option></select></label>
      <label class="f">رقم أمر التغيير (للأعمال الإضافية)<input name="variation_ref" placeholder="مثال: VO-01"></label>
      <label class="f">ملاحظة<input name="note"></label>
    </div>
    <div style="overflow:auto"><table class="tbl"><thead><tr><th>البند</th><th>الوحدة</th><th>السعر</th><th>متعاقد</th><th>سابق</th><th>متبقي</th><th>كمية المستخلص</th><th>القيمة</th></tr></thead><tbody id="clBody"></tbody></table></div>
    <p style="margin:10px 0">إجمالي المستخلص: <b id="clTot">0.00</b></p>
    <div class="actions"><button type="submit">حفظ المستخلص</button><button type="button" class="ghost" onclick="this.closest('.modal-bg').remove()">إلغاء</button></div></form>`);
  const body = bg.querySelector('#clBody'), f = bg.querySelector('#clForm');
  const tot = () => { let t = 0; body.querySelectorAll('tr').forEach((tr) => { const qEl = tr.querySelector('.clQ'); if (!qEl) return; const q = Number(qEl.value) || 0, p = Number(tr.dataset.price) || 0; tr.querySelector('.clA').textContent = n2(q * p); t += q * p; }); bg.querySelector('#clTot').textContent = n2(t); };
  (st || []).filter((it) => Number(it.qty) || Number(it.price)).forEach((it) => {
    const tr = document.createElement('tr');
    tr.dataset.item = it.id; tr.dataset.price = it.price;
    tr.innerHTML = `<td>${esc(it.code || '')} ${esc(it.name)}</td><td>${esc(it.unit || '')}</td><td>${n2(it.price)}</td><td>${n2(it.qty)}</td><td>${n2(it.claimed)}</td><td>${n2(it.remaining)}</td>
      <td><input class="clQ" type="number" step="0.001" min="0" max="${it.remaining}" value="0" style="width:110px"></td><td class="clA">0.00</td>`;
    body.appendChild(tr);
    tr.querySelector('.clQ').oninput = tot;
  });
  tot();
  { const bqS = document.getElementById('boqSearch');
    if (bqS) bqS.oninput = () => {
      const q = bqS.value.trim().toLowerCase();
      document.querySelectorAll('#boqBody tr').forEach((tr) => {
        const sel = tr.querySelector('.bqW');
        const selTxt = sel && sel.selectedOptions && sel.selectedOptions[0] ? sel.selectedOptions[0].textContent : '';
        const txt = ((tr.querySelector('.bqCode') || {}).textContent || '') + ' ' + selTxt + ' ' + ((tr.querySelector('.bqN') || {}).value || '') + ' ' + (tr.innerText || '');
        tr.style.display = (!q || txt.toLowerCase().includes(q)) ? '' : 'none';
      });
    }; }
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    const items = [...body.querySelectorAll('tr')].map((tr) => ({ item_id: Number(tr.dataset.item), qty: Number(tr.querySelector('.clQ').value) || 0 })).filter((x) => x.qty > 0);
    if (!items.length) return toast('اكتب كمية في بند واحد على الأقل', true);
    try {
      await api('/api/acc/projects/' + pid + '/claims', 'POST', { date: f.date.value, retention_pct: f.retention_pct.value, wht_pct: f.wht_pct ? f.wht_pct.value : 1, advance_recover_pct: f.advance_recover_pct.value, note: f.note.value, items, claim_type: f.claim_type.value, variation_ref: f.variation_ref.value, period_from: f.period_from.value, period_to: f.period_to.value });
      bg.remove(); toast('تم حفظ المستخلص'); loadClaims(pid);
    } catch (e) { toast(e.message, true); }
  };
};


// ===== v889: المستخلص صفحة كاملة =====
VIEWS.acc_claim = async () => {
  const sp = new URLSearchParams(location.hash.split('?')[1] || '');
  const pid = Number(sp.get('p')) || 0;
  const [st, pr] = await Promise.all([api('/api/acc/projects/' + pid + '/boq-status'), api('/api/acc/projects/' + pid)]);
  render('acc_claim', `<div class="card"><div class="report-head"><h2>مستخلص جديد — ${esc(pr.name || '')}</h2>
    <div class="row no-print" style="gap:8px"><a class="sm ghost" href="#/acc_project?id=${pid}" style="text-decoration:none;display:inline-block;padding:8px 14px">رجوع للمشروع</a></div></div>
  <form id="clForm" style="display:block">
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;margin-bottom:12px">
      ${pjDateField('date', new Date().toISOString().slice(0,10), 'التاريخ')}
      ${pjDateField('period_from', new Date().toISOString().slice(0,10), 'من فترة')}
      ${pjDateField('period_to', new Date().toISOString().slice(0,10), 'إلى فترة')}
      <label class="f">تأمين %<input name="retention_pct" type="number" step="0.01" value="${Number(pr.retention_pct) || 0}"></label>
      <label class="f">استرداد دفعة مقدمة %<input name="advance_recover_pct" type="number" step="0.01" value="${Number(pr.advance_recover_pct) || 0}"></label>
      <label class="f">خصم وإضافة %<input name="wht_pct" type="number" step="0.01" value="${pr.wht_pct != null ? Number(pr.wht_pct) : 1}"></label>
      <label class="f">نوع المستخلص<select name="claim_type"><option value="running">جارى</option><option value="final">ختامى</option><option value="variation">أعمال إضافية</option></select></label>
      <label class="f">رقم أمر التغيير (للأعمال الإضافية)<input name="variation_ref" placeholder="مثال: VO-01"></label>
      <label class="f">ملاحظة<input name="note"></label>
    </div>
    <div class="cl-wrap" style="overflow:auto"><table class="tbl"><thead><tr><th>الكود</th><th style="min-width:220px">البند</th><th>الوحدة</th><th>السعر</th><th>متعاقد</th><th>سابق</th><th>متبقي</th><th>كمية المستخلص</th><th>القيمة</th></tr></thead><tbody id="clBody"></tbody></table></div>
    <p style="margin:12px 0;font-size:15px">إجمالي المستخلص: <b id="clTot">0.00</b></p>
    <div class="actions"><button type="submit">حفظ المستخلص</button><a class="ghost" href="#/acc_project?id=${pid}" style="text-decoration:none;display:inline-block;padding:10px 18px">إلغاء</a></div>
  </form></div>`);
  const body = document.getElementById('clBody'), f = document.getElementById('clForm');
  const tot = () => { let t = 0; body.querySelectorAll('tr').forEach((tr) => { const qEl = tr.querySelector('.clQ'); if (!qEl) return; const q = Number(qEl.value) || 0, pr2 = Number(tr.dataset.price) || 0; tr.querySelector('.clA').textContent = n2(q * pr2); t += q * pr2; }); document.getElementById('clTot').textContent = n2(t); };
  (st || []).filter((it) => Number(it.qty) || Number(it.price)).forEach((it) => {
    const tr = document.createElement('tr');
    tr.dataset.item = it.id; tr.dataset.price = it.price;
    tr.innerHTML = `<td>${esc(it.code || '')}</td><td>${esc(it.name)}</td><td>${esc(it.unit || '')}</td><td>${n2(it.price)}</td><td>${n2(it.qty)}</td><td>${n2(it.claimed)}</td><td>${n2(it.remaining)}</td>
      <td><input class="clQ" type="number" step="0.001" min="0" max="${it.remaining}" value="0" style="width:120px"></td><td class="clA">0.00</td>`;
    body.appendChild(tr);
    tr.querySelector('.clQ').oninput = tot;
  });
  tot();
  { const bqS = document.getElementById('boqSearch');
    if (bqS) bqS.oninput = () => {
      const q = bqS.value.trim().toLowerCase();
      document.querySelectorAll('#boqBody tr').forEach((tr) => {
        const sel = tr.querySelector('.bqW');
        const selTxt = sel && sel.selectedOptions && sel.selectedOptions[0] ? sel.selectedOptions[0].textContent : '';
        const txt = ((tr.querySelector('.bqCode') || {}).textContent || '') + ' ' + selTxt + ' ' + ((tr.querySelector('.bqN') || {}).value || '') + ' ' + (tr.innerText || '');
        tr.style.display = (!q || txt.toLowerCase().includes(q)) ? '' : 'none';
      });
    }; }
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    const items = [...body.querySelectorAll('tr')].map((tr) => ({ item_id: Number(tr.dataset.item), qty: Number(tr.querySelector('.clQ').value) || 0 })).filter((x) => x.qty > 0);
    if (!items.length) return toast('اكتب كمية في بند واحد على الأقل', true);
    try {
      await api('/api/acc/projects/' + pid + '/claims', 'POST', { date: f.date.value, retention_pct: f.retention_pct.value, wht_pct: f.wht_pct ? f.wht_pct.value : 1, advance_recover_pct: f.advance_recover_pct.value, note: f.note.value, items, claim_type: f.claim_type.value, variation_ref: f.variation_ref.value, period_from: f.period_from.value, period_to: f.period_to.value });
      toast('تم حفظ المستخلص'); location.hash = '#/acc_project?id=' + pid; router();
    } catch (e) { toast(e.message, true); }
  };
};

function round2Client(x) { return Math.round((Number(x) || 0) * 100) / 100; }
// ===== v986: مستند إفراج عن ضمان أعمال =====
VIEWS.acc_ret_release = async () => {
  const sp = new URLSearchParams(location.hash.split('?')[1] || '');
  const id = Number(sp.get('id')) || 0;
  const r = id ? await api('/api/acc/ret-releases/' + id).catch(() => null) : null;
  if (!r) return render('acc_ret_release', '<div class="card"><h2>مستند الإفراج غير موجود</h2></div>');
  // v1000: المستند المطبوع بقى بنفس هوية العقد والفاتورة (ترويسة ولوجو وتوقيعات A4)
  render('acc_ret_release', `<div class="no-print docbar" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">
      <button class="sm ghost" onclick="history.back()">رجوع</button>
      <button class="sm" onclick="window.print()">🖨 طباعة / حفظ PDF</button>
      <button class="sm" onclick="retReleaseEdit(${id})">تعديل</button>
      ${r.journal_id ? `<a class="sm ghost" href="#/acc_jview?id=${r.journal_id}" style="text-decoration:none;display:inline-block;padding:8px 14px">القيد ${esc(r.journal_no || '')}</a>` : ''}
    </div>` + '<div class="card print-area">' + sheetRetRelease(r) + ((r.entries || []).length > 1 ? `<div style="margin-top:14px"><h3 style="font-size:14px;margin:0 0 6px">سجل قيود المستند</h3>
      <div class="table-wrap"><table class="grid"><thead><tr><th>القيد</th><th>التاريخ</th><th>المبلغ</th><th>الحالة</th><th>ملاحظة</th></tr></thead><tbody>
      ${(r.entries || []).map((e) => `<tr><td>${esc(e.number || '')}</td><td>${pjDate(e.date)}</td><td class="num">${n2(e.total)}</td>
        <td>${e.reversal_of ? 'قيد عكسي' : (Number(e.reversed) ? 'معكوس' : 'ساري')}</td><td>${esc(e.memo || '')}</td></tr>`).join('')}
      </tbody></table></div></div>` : '') + '</div>');
};

// ===== v984: المستخلص التراكمي — جدول كميات تراكمي + الماء المنسكب (السابق/الحالي/التراكمي) =====
VIEWS.acc_claim_view = async () => {
  const sp = new URLSearchParams(location.hash.split('?')[1] || '');
  const id = Number(sp.get('id')) || 0;
  const c = id ? await api('/api/acc/claims/' + id).catch(() => null) : null;
  if (!c) return render('acc_claim_view', '<div class="card"><h2>المستخلص غير موجود</h2></div>');
  const st = await api('/api/acc/projects/' + c.project_id + '/boq-status').catch(() => []);
  const prj = await api('/api/acc/projects/' + c.project_id).catch(() => ({}));
  const sw = await api('/api/acc/claims/' + id + '/site-warehouse').catch(() => null);
  const boq = {}; (st || []).forEach((x) => { boq[Number(x.id)] = x; });
  const stName = { draft: 'مسودة', issued: 'مُصدَر', approved: 'معتمد', rejected: 'مرفوض', invoiced: 'مفوتر', void: 'ملغي' }[String(c.status)] || String(c.status || '');
  const P = c.prev_totals || {}, U = c.cur_totals || {}, M = c.cum_totals || {};
  const grid = (c.lines || []).map((l) => {
    const b = boq[Number(l.item_id)] || {};
    return `<tr>
      <td>${esc(l.code || '')}</td><td>${esc(l.name || '')}</td><td>${esc(l.unit || '')}</td>
      <td class="num">${n2(b.qty || 0)}</td>
      <td class="num">${n2(l.prev_qty || 0)}</td><td class="num">${n2(l.qty_this || 0)}</td><td class="num"><b>${n2(l.cum_qty || 0)}</b></td>
      <td class="num">${n2(l.price || 0)}</td>
      <td class="num">${n2(l.prev_amount || 0)}</td><td class="num">${n2(l.amount || 0)}</td><td class="num"><b>${n2(l.cum_amount || 0)}</b></td>
      <td class="num">${n2(l.pct || 0)}%</td></tr>`;
  }).join('');
  const base = (k) => round2Client((Number(k.works) || 0) + (Number(k.mos) || 0));
  const rowsWF = [
    ['إجمالي الأعمال المنفذة', 'works'],
    ['التشوينات بعد النسبة', 'mos'],
    ['إجمالي المستخلص (أعمال + تشوينات)', '_base', true],
    ['ضريبة القيمة المضافة', 'vat'],
    ['الإجمالي شامل الضريبة', '_withvat', true],
    ['استرداد الدفعة المقدمة', 'advance', false, true],
    ['ضمان الأعمال (محتجز)', 'retention', false, true],
    ['غرامات / استقطاعات', 'penalties', false, true],
    ['خصم وتحصيل', 'wht', false, true],
    ['صافي المستحق', 'net', true],
  ];
  const val = (k, key) => {
    if (key === '_base') return base(k);
    if (key === '_withvat') return round2Client(base(k) + (Number(k.vat) || 0));
    return Number(k[key]) || 0;
  };
  const wf = rowsWF.map(([label, key, strong, neg]) => {
    const pv = val(P, key), cu = val(U, key), cm = val(M, key);
    const f = (v) => (neg ? '(' + n2(Math.abs(v)) + ')' : n2(v));
    return `<tr class="${strong ? 'strong' : ''}"><td>${label}</td><td class="num">${f(pv)}</td><td class="num">${f(cu)}</td><td class="num"><b>${f(cm)}</b></td></tr>`;
  }).join('');
  render('acc_claim_view', `<div class="card"><div class="report-head"><h2>مستخلص تراكمي — ${esc(c.claim_no || '')}</h2>
    <div class="row no-print" style="gap:8px">
      <button class="sm ghost" onclick="history.back()">رجوع</button>
      <button class="sm" onclick="window.print()">طباعة</button>
    </div></div>
    <div class="muted" style="margin-bottom:10px">${esc(c.project_code || '')} — ${esc(c.project_name || '')} · ${pjDate(c.date)} · الحالة: ${esc(stName)}${c.invoice_no ? ' · فاتورة ' + esc(c.invoice_no) : ''}</div>
    <div class="muted" style="margin-bottom:10px">الدفعة المقدمة: المتفق ${n2((prj && prj.advance_amount) || 0)} · المسترد التراكمي ${n2((M.advance) || 0)} · <b>المتبقي ${n2(Math.max(0, (Number(prj && prj.advance_amount) || 0) - (Number(M.advance) || 0)))}</b></div>
    <div class="table-wrap" style="overflow:auto;-webkit-overflow-scrolling:touch"><table class="tbl clm-grid" style="min-width:940px;white-space:nowrap">
      <thead><tr><th>الكود</th><th style="min-width:180px">البند</th><th>الوحدة</th><th class="num">كمية العقد</th><th class="num">السابق</th><th class="num">الحالي</th><th class="num">التراكمي</th><th class="num">السعر</th><th class="num">قيمة السابق</th><th class="num">قيمة الحالي</th><th class="num">قيمة التراكمي</th><th class="num">الإنجاز %</th></tr></thead>
      <tbody>${grid || '<tr><td colspan="12" class="muted">مفيش بنود</td></tr>'}</tbody></table></div>
  </div>
  <div class="card"><h2 style="font-size:16px;margin:0 0 10px">الأرقام التراكمية (السابق / الحالي / التراكمي)</h2>
    <div class="table-wrap" style="overflow:auto"><table class="tbl wf-tbl" style="width:100%;font-size:12.5px">
      <thead><tr><th>البيان</th><th class="num">السابق</th><th class="num">الحالي</th><th class="num">التراكمي</th></tr></thead>
      <tbody>${wf}</tbody></table></div>
    <p class="muted" style="margin:10px 0 0;font-size:12.5px">التشوينات ${n2(c.mos_pct || 0)}% · ض.ق.م ${n2(c.vat_pct || 0)}% · خصم وتحصيل ${n2(c.wht_pct || 0)}% · ضمان ${n2(c.retention_pct || 0)}% · استرداد مقدمة ${n2(c.advance_recover_pct || 0)}%</p>
  </div>
  <div class="card no-print" style="margin-top:14px"><h2 style="font-size:16px;margin:0 0 10px">مخزن الموقع</h2>
    ${!sw || !sw.warehouse ? '<p class="muted" style="margin:0;font-size:13px">المشروع مفيهوش مخزن موقع مربوط بعد.</p>' : `
    <div class="muted" style="margin-bottom:10px;font-size:13px">${esc(sw.warehouse.name)} · رصيد المخزن الحالي ${n2(sw.stock_value)} · مواد مصروفة للمشروع في فترة المستخلص${sw.from ? ' (من ' + pjDate(sw.from) + ')' : ''}: <b>${n2(sw.totals.value)}</b> · إجمالي المصروف للمشروع ${n2(sw.cumulative.value)}</div>
    <div class="table-wrap" style="overflow:auto"><table class="tbl" style="width:100%;font-size:12.5px"><thead><tr><th>التاريخ</th><th>الصنف</th><th class="num">الكمية</th><th class="num">القيمة</th><th>القيد</th></tr></thead>
    <tbody>${(sw.issues || []).map((m) => `<tr><td>${pjDate(m.date)}</td><td>${esc((m.item_code ? m.item_code + ' — ' : '') + (m.item_name || m.note || ''))}</td><td class="num">${n2(m.qty)}</td><td class="num">${n2(m.value)}</td><td>${m.journal_id ? `<button type="button" class="sm ghost" onclick="location.hash='#/acc_jview?id=${m.journal_id}&from=${encodeURIComponent('acc_claim_view?id=' + id)}'">${esc(m.journal_no || '')}</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">مفيش مواد اتصرفت من مخزن الموقع في الفترة دي.</td></tr>'}</tbody></table></div>`}
  </div>`);
};

// ===== v968: عهد ومصروفات المواقع =====
VIEWS.acc_site_custody = async () => {
  const sp = new URLSearchParams(location.hash.split('?')[1] || '');
  const pid0 = Number(sp.get('p')) || 0;
  const [list, projects, empAcc, tr, expAccs] = await Promise.all([
    api('/api/acc/site-custodies' + (pid0 ? '?project_id=' + pid0 : '')).catch(() => []),
    api('/api/acc/projects').catch(() => []),
    api('/api/acc/emp-accounts').catch(() => null),
    api('/api/acc/treasury').catch(() => []),
    api('/api/acc/expense-accounts').catch(() => []),
  ]);
  const emps = (empAcc && empAcc.employees ? empAcc.employees : (state.employees || [])).filter((e) => e.active !== 0 && e.active !== false);
  const pjOpts = (projects || []).map((p) => `<option value="${p.id}"${Number(p.id) === pid0 ? ' selected' : ''}>${esc(p.code || '')} — ${esc(p.name)}</option>`).join('');
  const trOpts = (tr || []).map((t) => `<option value="${t.id}">${esc(t.name)}</option>`).join('');
  const expOpts = '<option value="">— اختر حساب المصروف —</option>' + (expAccs || []).map((a) => `<option value="${a.id}">${esc(a.code || '')} ${esc(a.name)}</option>`).join('');
  const st = (x) => ({ open: 'مفتوحة', settled: 'مقفولة' }[x] || x);
  const todayIso = new Date().toISOString().slice(0, 10);
  const lateOf = (c) => c.status === 'open' && c.due_date && String(c.due_date) < todayIso;
  const lateBadge = (c) => lateOf(c) ? ` <span class="sc-late" title="تاريخ استحقاق التسوية ${pjDate(c.due_date)}">متأخرة</span>` : '';
  const rows = (list || []).map((c) => `<tr>
    <td>${esc(c.project_name || '')}</td>
    <td>${esc(c.site_name || '—')}</td>
    <td>${esc(c.employee_name || '—')}</td>
    <td class="num">${pjDate(c.date)}</td>
    <td class="num">${n2(c.amount)}</td>
    <td class="num">${n2(c.spent)}</td>
    <td class="num">${n2(c.returned)}</td>
    <td class="num"><b>${n2(c.remaining)}</b></td>
    <td>${st(c.status)}${lateBadge(c)}${c.due_date ? `<div class="muted" style="font-size:11px">استحقاق التسوية ${pjDate(c.due_date)}</div>` : ''}</td>
    <td class="no-print">${c.status === 'open' ? `<button class="sm" onclick="scExpense(${c.id})">مصروف</button> <button class="sm ghost" onclick="location.hash='#/acc_newpurchase?custody=${c.id}'">فاتورة مشتريات</button> <button class="sm ghost" onclick="scSettle(${c.id}, ${Number(c.remaining) || 0})">تسوية</button>` : ''} <button class="sm ghost" onclick="location.hash='#/acc_site_custody_stmt?id=${c.id}'">كشف</button></td>
  </tr>`).join('');
  render('acc_site_custody', `<div class="card"><div class="report-head"><h2>عهد ومصروفات المواقع</h2>
    <div class="row no-print" style="gap:8px"><button type="button" class="sm" id="scNew">+ عهدة جديدة</button><a class="sm ghost" href="#/acc_projects" style="text-decoration:none;display:inline-block;padding:8px 14px">المشروعات</a></div></div>
    <p class="muted" style="margin:0 0 12px;font-size:13.5px">العهدة بتتصرف من الخزينة أو البنك لموظف مسؤول عن موقع، والمصروف بيتخصم منها، ولما تقفل بيرجع المتبقي. المصروف بيدخل تكلفة المشروع.</p>
    <div class="cust-wrap" style="overflow:auto;-webkit-overflow-scrolling:touch"><table class="tbl" style="min-width:900px"><thead><tr><th>المشروع</th><th>الموقع</th><th>المستلم</th><th>التاريخ</th><th>العهدة</th><th>المصروف</th><th>الرجع</th><th>باقى العهدة</th><th>الحالة</th><th class="no-print"></th></tr></thead>
    <tbody>${rows || '<tr><td colspan="10" class="muted">مفيش عهد مواقع بعد — اضغط «+ عهدة جديدة».</td></tr>'}</tbody></table></div>
  </div>`);
  document.getElementById('scNew').onclick = () => {
    if (!(projects || []).length) return toast('اعمل مشروع الأول', true);
    const bg = modal('عهدة موقع جديدة', `<form id="scForm">
      <label class="f">المشروع<select name="project_id">${pjOpts}</select></label>
      <label class="f">الموقع (اختياري)<input name="site_name" placeholder="مثال: موقع المعادي"></label>
      <label class="f">المستلم (الموظف)<select name="employee_id"><option value="">— بدون —</option>${emps.map((e) => `<option value="${e.employee_id}">${esc(e.name)}</option>`).join('')}</select></label>
      ${pjDateField('date', new Date().toISOString().slice(0, 10), 'التاريخ')}
      ${pjDateField('due_date', '', 'تاريخ استحقاق التسوية (اختياري)')}
      <label class="f">مبلغ العهدة<input name="amount" type="number" step="0.01" min="0" required></label>
      <label class="f">اتصرفت من<select name="paid_account_id">${trOpts}</select></label>
      <label class="f">ملاحظة<input name="note"></label>
      <div class="actions"><button type="submit">حفظ العهدة</button><button type="button" class="ghost" onclick="this.closest('.modal-bg').remove()">إلغاء</button></div></form>`);
    const f = bg.querySelector('#scForm');
    f.onsubmit = async (ev) => {
      ev.preventDefault();
      try { await api('/api/acc/site-custodies', 'POST', { project_id: f.project_id.value, site_name: f.site_name.value, employee_id: f.employee_id.value, date: f.date.value, due_date: f.due_date.value, amount: f.amount.value, paid_account_id: f.paid_account_id.value, note: f.note.value }); bg.remove(); toast('اتفتحت العهدة'); router(); } catch (e) { toast(e.message, true); }
    };
  };
  window.scExpense = async (id) => {
    const c = await api('/api/acc/site-custodies/' + id).catch(() => null);
    if (!c) return toast('العهدة غير موجودة', true);
    const items = await api('/api/acc/projects/' + c.project_id + '/boq-status').catch(() => []);
    const bg = modal('مصروف على عهدة — باقى العهدة ' + n2(c.remaining), `<form id="seForm">
      ${pjDateField('date', new Date().toISOString().slice(0, 10), 'التاريخ')}
      <label class="f">المبلغ<input name="amount" type="number" step="0.01" min="0" max="${c.remaining}" required></label>
      <label class="f">حساب المصروف<select name="account_id">${expOpts}</select></label>
      <label class="f">بند المقايسة (اختياري)<select name="project_item_id"><option value="">— بدون —</option>${(items || []).map((i) => `<option value="${i.id}">${esc(i.code || '')} ${esc(i.name)}</option>`).join('')}</select></label>
      <label class="f">البيان<input name="note" placeholder="وقود / إيجار معدات / ..."></label>
      <div class="actions"><button type="submit">تسجيل المصروف</button><button type="button" class="ghost" onclick="this.closest('.modal-bg').remove()">إلغاء</button></div></form>`);
    const f = bg.querySelector('#seForm');
    f.onsubmit = async (ev) => {
      ev.preventDefault();
      try { await api('/api/acc/site-custodies/' + id + '/expense', 'POST', { date: f.date.value, amount: f.amount.value, account_id: f.account_id.value, project_item_id: f.project_item_id.value, note: f.note.value }); bg.remove(); toast('اتسجل المصروف'); router(); } catch (e) { toast(e.message, true); }
    };
  };
  window.scSettle = async (id, remaining) => {
    if (!await appConfirm('تسوية العهدة ورجوع باقى العهدة ' + n2(remaining) + '؟')) return;
    const bg = modal('تسوية عهدة', `<form id="ssForm">
      <p class="muted" style="margin:0 0 8px">باقى العهدة اللي هيرجع: <b>${n2(remaining)}</b></p>
      ${pjDateField('date', new Date().toISOString().slice(0, 10), 'التاريخ')}
      <label class="f">يرجع إلى<select name="paid_account_id">${trOpts}</select></label>
      <label class="f">ملاحظة<input name="note"></label>
      <div class="actions"><button type="submit">إقفال العهدة</button><button type="button" class="ghost" onclick="this.closest('.modal-bg').remove()">إلغاء</button></div></form>`);
    const f = bg.querySelector('#ssForm');
    f.onsubmit = async (ev) => {
      ev.preventDefault();
      try { await api('/api/acc/site-custodies/' + id + '/settle', 'POST', { date: f.date.value, paid_account_id: f.paid_account_id.value, note: f.note.value }); bg.remove(); toast('اتقفلت العهدة'); router(); } catch (e) { toast(e.message, true); }
    };
  };
  window.scView = (id) => { location.hash = '#/acc_site_custody_stmt?id=' + id; };
};

// ===== v970: كشف عهدة موقع — ورقة مطبوعة بترويسة الشركة =====
VIEWS.acc_site_custody_stmt = async () => {
  const sp = new URLSearchParams(location.hash.split('?')[1] || '');
  const id = Number(sp.get('id')) || 0;
  const c = id ? await api('/api/acc/site-custodies/' + id).catch(() => null) : null;
  if (!c) return render('acc_site_custody_stmt', '<div class="card"><h2>العهدة غير موجودة</h2></div>');
  render('acc_site_custody_stmt', `<div class="no-print row" style="gap:8px;margin-bottom:10px">
    <button class="sm" onclick="window.print()">طباعة</button>
    <button class="sm ghost" onclick="history.back()">رجوع</button>
  </div>
  ${(() => {
    const amt = Number(c.amount) || 0;
    const items = [{ date: c.date, type: 'عهدة', note: c.note || 'عهدة موقع', amount: amt, jid: c.journal_id, jno: c.journal_no }]
      .concat((c.lines || []).filter((l) => !Number(l.reversed)).map((l) => ({ date: l.date, type: l.ltype === 'invoice' ? 'فاتورة شراء' : (l.ltype === 'expense' ? 'مصروف' : 'رجوع باقى العهدة'), note: l.note || '', amount: Number(l.amount) || 0, jid: l.journal_id, jno: l.journal_no })));
    return `<div class="sc-mcards">${items.map((x) => `<div class="sc-mc">
      <div class="sc-mc-h"><b>${esc(x.type)}</b><span class="num">${n2(x.amount)}</span></div>
      <div class="muted">${pjDate(x.date)}${x.note ? ' · ' + esc(x.note) : ''}</div>
      ${x.jid ? `<button type="button" class="sc-jbtn" onclick="location.hash='#/acc_jview?id=${x.jid}&from=${encodeURIComponent('acc_site_custody_stmt?id=' + id)}'">القيد ${esc(x.jno || '')}</button>` : ''}
    </div>`).join('')}</div>`;
  })()}
  <div class="card print-area">${window.sheetSiteCustody(c, { from: 'acc_site_custody_stmt?id=' + id })}</div>
  ${(c.lines || []).some((l) => l.ltype === 'invoice' && !Number(l.reversed)) ? `<div class="card no-print" style="margin-top:10px"><h3 style="margin:0 0 8px;font-size:14px">سطور فواتير المشتريات</h3>
    <div style="overflow-x:auto"><table class="tbl" style="min-width:520px"><thead><tr><th>التاريخ</th><th>الفاتورة</th><th>القيد</th><th>المبلغ</th><th></th></tr></thead><tbody>
    ${(c.lines || []).filter((l) => l.ltype === 'invoice' && !Number(l.reversed)).map((l) => `<tr><td>${pjDate(l.date)}</td><td>${esc(l.invoice_no || '')}</td><td>${esc(l.journal_no || '')}</td><td class="num">${n2(l.amount)}</td><td><button class="sm ghost" onclick="location.hash='#/acc_invoice?id=${l.invoice_id}'">فتح الفاتورة</button></td></tr>`).join('')}
    </tbody></table></div></div>` : ''}`);
};

window.scReverseLine = async (lineId) => {
  if (!await appConfirm('عكس سداد الفاتورة؟ هيتعمل قيد عكس وترجع الفاتورة والعهدة زي ما كانوا.')) return;
  try { await api('/api/acc/site-custody-lines/' + lineId + '/reverse', 'POST', {}); toast('اتعكس السداد'); router(); } catch (e) { toast(e.message, true); }
};

// ===== v901: تقرير المشروع (تكلفة مقابل مستخلصات ومفوتر ومحصّل) =====
VIEWS.acc_project_report = async () => {
  const sp = new URLSearchParams(location.hash.split('?')[1] || '');
  const id = Number(sp.get('id')) || 0;
  if (!id) { render('acc_project_report', '<div class="card"><h2>اختر مشروعًا من قائمة المشروعات</h2></div>'); return; }
  const r = await api('/api/acc/projects/' + id + '/report');
  const t = r.totals, pj = r.project;
  const rt = r.retention || { accrued: 0, released: 0, pending: 0, outstanding: 0, releases: [] };
  const sub = r.subclaims || { gross: 0, retention: 0, net: 0, count: 0, rows: [] };
  // v913: توقيع الأرقام بشكل موحّد — السالب بإشارة (−) قبل الرقم، والنسبة دايمًا رقم% مش %-
  // الأرقام بتتعرض في عزل LTR عشان السالب يفضل قبل الرقم مهما كان اتجاه الصفحة
  const ltr = (x) => '<bdi dir="ltr">' + x + '</bdi>';
  const money = (v) => { const x = String(n2(v)); return ltr(x.startsWith('-') ? '−' + x.slice(1) : x); };
  const pctOf = (v) => { const n = Number(v) || 0; return ltr((n < 0 ? '−' : '') + Math.abs(n).toFixed(2) + '%'); };
  const card = (label, val, cls, hint) => `<div class="card" style="padding:14px"><div class="muted" style="font-size:12.5px">${label}</div>
    <div style="font-size:22px;font-weight:700;margin-top:4px" class="${cls || ''}">${money(val)}</div>
    ${hint ? `<div class="muted" style="font-size:11.5px;margin-top:2px">${hint}</div>` : ''}</div>`;
  const itemRows = (r.items || []).map((it) => `<tr>
    <td>${esc(it.code || '')}</td><td>${esc(it.name || '')}</td><td>${esc(it.unit || '')}</td>
    <td class="num">${n2(it.qty)}</td><td class="num">${n2(it.price)}</td><td class="num">${n2(it.value)}</td>
    <td class="num">${n2(it.unit_cost || 0)}</td><td class="num">${n2(it.est_cost || 0)}</td>
    <td class="num" style="color:${(it.est_margin || 0) < 0 ? '#c0392b' : '#0f9d6b'}">${money(it.est_margin || 0)}</td>
    <td class="num">${n2(it.claimed_qty)}</td><td class="num">${n2(it.claimed_value)}</td>
    <td class="num">${n2(it.remaining_qty)}</td><td class="num">${n2(it.cost)}</td>
    <td class="num" style="color:${it.margin < 0 ? '#c0392b' : '#0f9d6b'}">${money(it.margin)}</td></tr>`).join('');
  const costRows = (r.costs || []).map((c) => `<tr><td>${c.date ? pjDate(c.date) : ''}</td>
    <td>${c.doc_type === 'invoice' ? 'فاتورة شراء' : c.doc_type === 'custody' ? 'عهدة موقع' : c.doc_type === 'subclaim' ? 'مستخلص مقاول باطن' : 'سند صرف'}</td><td>${esc(c.doc_no || '')}</td>
    <td>${esc(c.description || '')}</td><td class="num">${n2(c.amount)}</td></tr>`).join('');
  render('acc_project_report', `
  <div class="card"><div class="report-head"><h2>تقرير مشروع: ${esc(pj.name || '')}</h2>
    <div class="row no-print" style="gap:8px">
      <a class="sm ghost" href="#/acc_project?id=${id}" style="text-decoration:none;display:inline-block;padding:8px 14px">فتح المشروع</a>
      <a class="sm ghost" href="#/acc_projects" style="text-decoration:none;display:inline-block;padding:8px 14px">رجوع للقائمة</a>
    </div></div>
    <div class="muted" style="margin-bottom:10px">${esc(pj.party_name || 'بدون عميل')} · التعاقد ${money(t.contract)}</div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px">
      ${card('إجمالي التعاقد', t.contract)}
      ${card('قيمة المستخلصات', t.gross)}
      ${card('التأمين المحتجز (مرحّل)', rt.accrued, '', rt.pending ? 'ومتوقع ' + money(rt.pending) + ' على مستخلصات لسه مش مفوترة' : '')}
      ${card('المسترد من الدفعة المقدمة', t.advance)}
      ${card('صافي المستخلصات', t.net)}
      ${card('المفوتر (بدون ضريبة)', t.billed_net != null ? t.billed_net : t.billed, '', t.billed_vat ? 'ضريبة ' + money(t.billed_vat) : '')}
      ${card('المستحق على العميل', t.billed, '', t.outstanding ? 'غير محصّل ' + money(t.outstanding) : '')}
      ${card('المحصّل', t.collected)}
      ${card('التكلفة المسجلة (فعلي)', t.cost, '', (t.sub_cost ? 'منها مقاولو الباطن ' + money(t.sub_cost) : '') + (t.unassigned_cost ? (t.sub_cost ? ' · ' : '') + money(t.unassigned_cost) + ' مش مربوطة ببند' : ''))}
      ${card('التكلفة التقديرية للمقايسة', t.est_cost || 0, '', 'من تكلفة الوحدة في جدول الكميات')}
      ${card('الربح المحقق', t.profit, t.profit < 0 ? 'danger' : 'ok', (t.margin_pct === null || t.margin_pct === undefined)
        ? (t.margin_reason === 'no_revenue' ? 'الهامش مش محسوب — مفيش إيراد معتمد لسه (المستخلصات مسودة)'
          : t.margin_reason === 'no_cost' ? 'الهامش مش محسوب — مفيش تكلفة مسجلة'
          : 'الهامش مش محسوب — مفيش إيراد معتمد ولا تكلفة مسجلة')
        : 'هامش ' + pctOf(t.margin_pct) + ' · إيراد الأعمال المعتمدة ناقص التكلفة')}
      ${t.draft_gross ? card('مستخلصات مسودة (مش في الأرباح)', t.draft_gross, 'warn', t.draft_count + ' مستخلص لسه مش معتمد') : ''}
      ${card('الربح المتوقع من المقايسة', t.est_profit || 0, (t.est_profit || 0) < 0 ? 'danger' : '', 'قيمة العقد ناقص التكلفة التقديرية')}
      ${card('تأمين تم استرداده', rt.released)}
      ${card('تأمين لسه محتجز (متاح للاسترداد)', rt.outstanding, rt.outstanding > 0 ? '' : 'ok')}
    </div>
    <div class="row no-print" style="gap:8px;margin-top:12px">
      <button class="sm" onclick="retRelease(${id}, ${rt.outstanding})">استرداد تأمين محتجز</button>
      <a class="sm ghost" href="#/acc_subclaims?p=${id}" style="text-decoration:none;display:inline-block;padding:8px 14px">مستخلصات مقاولي الباطن</a>
    </div>
  </div>
  <div class="card"><h2>التأمين المحتجز</h2>
    <div class="table-wrap"><table class="grid"><thead><tr><th>التاريخ</th><th>السند</th><th>المرحلة</th><th>الطريقة</th><th>المبلغ</th><th>ملاحظة</th></tr></thead>
    <tbody>${(rt.releases || []).map((x) => `<tr><td>${pjDate(x.date)}</td><td>${esc(x.number || '')}</td><td>${({ full: 'إفراج كامل', half1: 'استلام ابتدائي', half2: 'استلام نهائي' })[x.stage] || 'إفراد كامل'}</td><td>نقل من الأصل لحساب العميل</td><td class="num">${money(x.amount)}</td><td>${esc(x.note || '')}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">مفيش استرداد تأمين بعد — التأمين بيتحجز مع كل مستخلص وبيتسدد بسند استرداد.</td></tr>'}</tbody></table></div>
  </div>
  <div class="card"><h2>مستخلصات مقاولي الباطن</h2>
    <div class="muted" style="margin-bottom:8px;font-size:13px">إجمالي ${money(sub.gross)} · محتجز ${money(sub.retention)} · مستحق للمقاولين ${money(sub.net)} · ${sub.count} مستخلص</div>
    <div class="table-wrap"><table class="grid"><thead><tr><th>الرقم</th><th>التاريخ</th><th>المقاول</th><th>الإجمالي</th><th>غرامات</th><th>محتجز</th><th>ضريبة</th><th>المستحق</th></tr></thead>
    <tbody>${(sub.rows || []).map((x) => `<tr><td>${esc(x.number || '')}</td><td>${pjDate(x.date)}</td><td>${esc(x.party_name || '')}</td><td class="num">${money(x.gross_amount)}</td><td class="num">${money(x.penalties)}</td><td class="num">${money(x.retention_amount)}</td><td class="num">${money(x.vat_amount)}</td><td class="num"><b>${money(x.net_amount)}</b></td></tr>`).join('') || '<tr><td colspan="8" class="muted">مفيش مستخلصات مقاولي باطن على المشروع ده.</td></tr>'}</tbody></table></div>
  </div>
  <div class="card"><h2>البنود</h2>
    <div class="table-wrap"><table class="grid"><thead><tr><th>الكود</th><th>البند</th><th>الوحدة</th><th>الكمية</th><th>السعر</th><th>القيمة</th><th>تكلفة الوحدة</th><th>تكلفة تقديرية</th><th>هامش متوقع</th><th>منفذ</th><th>قيمة المنفذ</th><th>المتبقي</th><th>تكلفة فعلية</th><th>هامش محقق</th></tr></thead>
    <tbody>${itemRows || '<tr><td colspan="14" class="muted">لا يوجد جدول كميات</td></tr>'}</tbody></table></div>
  </div>
  <div class="card"><h2>التكاليف المربوطة بالمشروع</h2>
    <div class="table-wrap"><table class="grid"><thead><tr><th>التاريخ</th><th>المستند</th><th>الرقم</th><th>البيان</th><th>المبلغ</th></tr></thead>
    <tbody>${costRows || '<tr><td colspan="5" class="muted">لا توجد تكاليف مربوطة بعد — اربط بنود فواتير الشراء أو سندات الصرف من زر «توزيع على مشروع»</td></tr>'}</tbody></table></div>
  </div>`);
};

// ===== v956: مستند العقد (طباعة وتوقيع) + استيراد جدول الكميات من Excel =====
VIEWS.acc_contract = async () => {
  const sp = new URLSearchParams(location.hash.split('?')[1] || '');
  const id = Number(sp.get('id')) || 0;
  if (!id) { render('acc_contract', '<div class="card"><h2>افتح العقد من بطاقة المشروع</h2></div>'); return; }
  const d = await api('/api/acc/printdoc?kind=contract&id=' + id);
  const t = d.totals || {};
  const th = d.terms || {};
  const notes = [
    'قيمة العقد: ' + n2(t.total) + ' جنيه' + (th.retention_pct ? ' · تأمين ضمان أعمال ' + th.retention_pct + '% من قيمة كل مستخلص' : ''),
    th.advance_amount ? 'دفعة مقدمة: ' + n2(th.advance_amount) + ' جنيه تُسترد بنسبة ' + (th.advance_recover_pct || 0) + '% من كل مستخلص' : '',
    d.doc.end_date ? 'مدة التنفيذ: من ' + (d.doc.date || '') + ' إلى ' + d.doc.end_date : '',
  ];
  render('acc_contract', `<div class="no-print docbar">
      <a class="sm ghost" href="#/acc_project?id=${id}" style="text-decoration:none;display:inline-block;padding:8px 14px">رجوع للمشروع</a>
      <button class="sm" onclick="window.print()">🖨 طباعة / حفظ PDF</button>
    </div>` + '<div class="card print-area">' + sheetDoc({
    title: 'عقد مقاولة — ' + (d.doc.name || ''),
    company: d.company,
    docNo: d.doc.number, date: d.doc.date,
    partyLabel: 'العميل', party: d.party || {},
    showCode: true,
    lines: (d.lines || []).map((l) => ({ code: l.code, desc: l.name, unit: l.unit, qty: l.qty, price: l.price, disc: '', vat: '', total: l.amount })),
    totals: [['إجمالي قيمة الأعمال المتعاقد عليها', n2(t.total), true]],
    tafqitTotal: Number(t.total) || 0,
    notes: notes.filter(Boolean),
    sigs: ['إعداد', 'اعتماد الشركة', 'توقيع العميل'],
  }) + '</div>');
};

window.boqImport = (pid) => {
  const bg = modal('استيراد جدول الكميات من Excel', `<div style="display:block">
    <p class="muted" style="margin:0 0 10px;font-size:13px">الأعمدة: كود البند · اسم البند · الوحدة · الكمية · السعر. الملف بيتقرأ ويتعرض قبل الحفظ، ولو فيه أي صف خطأ مش هيتحفظ ولا صف.</p>
    <div class="row" style="gap:8px;flex-wrap:wrap;margin-bottom:10px">
      <a class="sm ghost" href="/api/acc/projects/${pid}/boq-template.xlsx" style="text-decoration:none;display:inline-block;padding:8px 14px">تنزيل القالب</a>
      <input type="file" id="boqFile" accept=".xlsx,.csv" style="max-width:100%">
    </div>
    <div id="boqPrev"></div>
  </div>`);
  const inp = bg.querySelector('#boqFile'), prev = bg.querySelector('#boqPrev');
  inp.onchange = async () => {
    const f = inp.files && inp.files[0]; if (!f) return;
    const buf = await f.arrayBuffer();
    let b64 = ''; const bytes = new Uint8Array(buf);
    for (let i = 0; i < bytes.length; i += 8192) b64 += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
    b64 = btoa(b64);
    window.__boqB64 = b64;
    prev.innerHTML = '<p class="muted">جاري القراءة…</p>';
    try {
      const r = await api('/api/acc/projects/' + pid + '/boq-import', 'POST', { data: b64, filename: f.name, commit: false });
      const sm = r.summary || {};
      prev.innerHTML = `<div class="muted" style="margin-bottom:8px">${sm.total} صف · سليم ${sm.ok} · فيه خطأ ${sm.error} · إجمالي ${n2(sm.value)}</div>
        <div style="overflow:auto"><table class="tbl" style="min-width:560px"><thead><tr><th>#</th><th>الكود</th><th>البند</th><th>الوحدة</th><th>الكمية</th><th>السعر</th><th>القيمة</th><th>الحالة</th></tr></thead><tbody>
        ${(r.rows || []).map((x) => `<tr><td>${x.line}</td><td>${esc(x.code)}</td><td>${esc(x.name)}</td><td>${esc(x.unit)}</td><td>${n2(x.qty)}</td><td>${n2(x.price)}</td><td>${n2(x.amount)}</td><td style="color:${x.status === 'error' ? '#c0392b' : '#0f9d6b'}">${x.status === 'error' ? esc(x.err) : 'تمام'}</td></tr>`).join('')}
        </tbody></table></div>
        <div class="actions" style="margin-top:10px">
          <button class="sm" ${sm.error ? 'disabled' : ''} onclick="boqCommit(${pid}, ${JSON.stringify(f.name)})">حفظ ${sm.ok} بند (استبدال الجدول)</button>
        </div>`;
    } catch (e) { prev.innerHTML = '<p style="color:#c0392b">' + esc(e.message) + '</p>'; }
  };
};
window.boqCommit = async (pid, filename) => {
  const b64 = window.__boqB64 || '';
  if (!b64) return toast('ارفع الملف تاني', true);
  try {
    const r = await api('/api/acc/projects/' + pid + '/boq-import', 'POST', { data: b64, filename, commit: true, replace: true });
    document.querySelectorAll('.modal-bg').forEach((m) => m.remove());
    toast('اتحفظ ' + r.imported + ' بند — قيمة العقد ' + n2(r.boq_total));
    location.hash = '#/acc_project?id=' + pid; router();
  } catch (e) { toast(e.message, true); }
};

// ===== v950: استرداد التأمين المحتجز (سند استرداد مربوط بالمشروع والعميل) =====
window.voApprove = async (id, pid) => {
  if (!await appConfirm('اعتماد أمر التغيير؟ بعد كده بيأثر على جدول الكميات وقيمة العقد.')) return;
  try { await api('/api/acc/vos/' + id + '/approve', 'POST', {}); toast('تم اعتماد أمر التغيير'); if (window.voReload) window.voReload(); router(); } catch (e) { toast(e.message, true); }
};
window.voVoid = async (id, pid) => {
  if (!await appConfirm('إلغاء أمر التغيير؟')) return;
  try { await api('/api/acc/vos/' + id + '/void', 'POST', {}); toast('اتلغى'); if (window.voReload) window.voReload(); } catch (e) { toast(e.message, true); }
};
// v1001: نفس الديالوج للإضافة والتعديل — التعديل بيفتح بالقيم المحفوظة
window.retRelease = (pid, outstanding) => rrModal({ pid, outstanding });
window.retReleaseEdit = async (id) => {
  const r = await api('/api/acc/ret-releases/' + id).catch(() => null);
  if (!r) return toast('المستند مش موجود', true);
  const held = Number(r.held_after === null || r.held_after === undefined ? 0 : r.held_after);
  rrModal({ pid: r.project_id, outstanding: Math.round((held + (Number(r.amount) || 0)) * 100) / 100, r });
};
function rrModal(o) {
  const pid = o.pid, outstanding = o.outstanding, r = o.r || null;
  const editing = !!r;
  const bg = modal(editing ? 'تعديل إفراج عن ضمان — ' + (r.number || '') : 'استرداد تأمين محتجز', `<form id="rrForm" style="display:block">
    <p class="muted" style="margin:0 0 10px">${editing
      ? `المبلغ المحتجز قبل الإفراج: <b>${n2(outstanding)}</b> جنيه. لو غيّرت المبلغ، القيد القديم بيتعكس وبيترحّل قيد جديد على نفس المستند — والاتنين بيفضلوا في سجل المستند.`
      : `المتبقي محتجز على العميل: <b>${n2(outstanding)}</b> جنيه.`} السند بينقل الضمان من الأصل لحساب العميل: <b>مدين حساب العميل ÷ دائن محتجز ضمان أعمال</b> — مفيش خزينة ولا بنك في القيد، والتحصيل بيتسجل بسند قبض لوحده.</p>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px">
      ${pjDateField('date', r ? r.date : new Date().toISOString().slice(0,10), 'التاريخ')}
      <label class="f">المبلغ<input name="amount" type="number" step="0.01" min="0" max="${outstanding}" value="${editing ? Number(r.amount) : outstanding}"></label>
      <label class="f">المرحلة<select name="stage"><option value="half1"${editing && r.stage === 'half1' ? ' selected' : ''}>استلام ابتدائي</option><option value="half2"${editing && r.stage === 'half2' ? ' selected' : ''}>استلام نهائي</option></select></label>
      <label class="f">ملاحظة<input name="note" value="${editing ? esc(r.note || '') : ''}"></label>
    </div>
    <div class="actions"><button type="submit">${editing ? 'حفظ التعديل' : 'حفظ السند'}</button><button type="button" class="ghost" onclick="this.closest('.modal-bg').remove()">إلغاء</button></div></form>`);
  const f = bg.querySelector('#rrForm');
  // v1000: المرحلة بتتظبط لوحدها من المبلغ — أقل من المحتجز = استلام ابتدائي، والمبلغ كله = استلام نهائي (ويقدر يغيّرها)
  const stgSync = () => { f.stage.value = (Number(f.amount.value) || 0) >= (Number(outstanding) || 0) - 0.004 ? 'half2' : 'half1'; };
  f.amount.oninput = stgSync; if (!editing) stgSync();
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    try {
      if (editing) {
        const res = await api('/api/acc/ret-releases/' + r.id, 'PUT', { date: f.date.value, amount: f.amount.value, stage: f.stage.value, note: f.note.value });
        bg.remove();
        toast(res.mode === 'reposted' ? 'اتعدل — عكس ' + (res.old_journal || 'القيد') + ' وترحّل ' + (res.journal || 'قيد جديد') : 'اتعدل المستند — القيد زي ما هو');
        router();
        return;
      }
      const res2 = await api('/api/acc/projects/' + pid + '/retention-release', 'POST', { date: f.date.value, amount: f.amount.value, stage: f.stage.value, method: 'transfer', note: f.note.value });
      bg.remove(); toast('تم الاسترداد' + (res2.journal ? ' — ' + res2.journal : '')); router();
    } catch (e) { toast(e.message, true); }
  };
}

// ===== v950: مستخلصات مقاولي الباطن (تكلفة على المشروع، مش إيراد) =====
VIEWS.acc_subclaims = async () => {
  const sp = new URLSearchParams(location.hash.split('?')[1] || '');
  let pid0 = Number(sp.get('p')) || 0;
  const [rows, projects, subs] = await Promise.all([
    api('/api/acc/subclaims' + (pid0 ? '?project_id=' + pid0 : '')).catch(() => []),
    api('/api/acc/projects').catch(() => []),
    api('/api/acc/parties?kind=supplier').catch(() => []),
  ]);
  // v1030: الافتراضي يبقى المشروع اللي عليه مستخلصات/عقود باطن، مش أول مشروع في القائمة
  if (!pid0) { const f0 = (rows || []).find((r) => String(r.status) !== 'void' && Number(r.project_id)); if (f0) pid0 = Number(f0.project_id); }
  // v1016: الرأس والصفوف بتتولد من نفس التعريف — مستحيل القيم تتزحلق عن عناوينها
  const SC_COLS = [
    { cls: 'sc-num', h: 'الرقم', cell: (r) => esc(r.number || '') },
    { cls: 'sc-date', h: 'التاريخ', cell: (r) => pjDate(r.date) },
    { cls: 'sc-party', h: 'المقاول / المشروع', cell: (r) => `${esc(r.party_name || '')}<div class="muted lst-sub">${esc(r.project_name || '')}</div>` },
    { cls: 'num sc-money', h: 'الإجمالي', cell: (r) => `${n2(r.gross_amount)}${Number(r.penalties) ? `<div class="muted lst-sub">غرامات ${n2(r.penalties)}</div>` : ''}` },
    { cls: 'num sc-money', h: 'محتجز', cell: (r) => n2(r.retention_amount) },
    { cls: 'num sc-money', h: 'الصافي', cell: (r) => `<b>${n2(r.net_amount)}</b>` },
    { cls: 'sc-st', h: 'الحالة', cell: (r) => {
      const stt = String(r.status || '');
      if (stt === 'void') return '<span class="pill off">ملغي</span>';
      if (stt === 'draft') return '<span class="pill warn">مسودة</span>';
      return '<span class="pill on">معتمد</span>';
    } },
    { cls: 'no-print sc-act', h: '', cell: (r) => {
      const stt = String(r.status || '');
      if (stt === 'void') return '<span class="muted">ملغي</span>';
      const prt = `<button class="sm ghost" onclick="printSubClaim(${r.id})">طباعة</button>`;
      if (stt === 'draft') return `<button class="sm" onclick="approveSubClaim(${r.id})">اعتماد</button> ${prt}`;
      if (Number(r.advance_amount) > 0.004) return `<button class="sm" onclick="settleSubAdvance(${r.id})">تسوية الدفعة</button> ${prt}`;
      if (r.settle_journal_id) return `<a class="sm ghost" href="#/acc_jview?id=${r.settle_journal_id}" style="text-decoration:none">عرض القيد</a> ${prt}`;
      if (r.journal_id) return `<a class="sm ghost" href="#/acc_jview?id=${r.journal_id}" style="text-decoration:none">عرض القيد</a> ${prt}`;
      return prt;
    } },
  ];
  const liveRows = (rows || []).filter((r) => ['approved', 'posted'].includes(String(r.status)));
  const sumOf = (k) => liveRows.reduce((t, r) => t + (Number(r[k]) || 0), 0);
  const scHead = SC_COLS.map((c) => `<th class="${c.cls}">${c.h}</th>`).join('');
  const listRows = (rows || []).map((r) => {
    const q = ((r.number || '') + ' ' + (r.party_name || '') + ' ' + (r.project_name || '')).toLowerCase();
    return `<tr data-q="${esc(q)}">` + SC_COLS.map((c) => `<td class="${c.cls}" data-label="${esc(c.h)}">${c.cell(r)}</td>`).join('') + '</tr>';
  }).join('');
  render('acc_subclaims', `<div class="card"><div class="report-head"><h2>مستخلصات مقاولي الباطن</h2>
    <div class="row no-print" style="gap:8px"><a class="sm ghost" href="#/acc_projects" style="text-decoration:none;display:inline-block;padding:8px 14px">المشروعات</a></div></div>
    <p class="muted" style="margin:0 0 12px;font-size:13.5px">مستخلص مقاول الباطن بيتحسب من بنود المقايسة زي مستخلص العميل، وبيسجل تكلفة على المشروع ومستحق للمقاول، والمحتجز منه التزام علينا («محتجزات مقاولي الباطن»).</p>
    <form id="scForm" style="display:block">
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px;margin-bottom:10px">
        <label class="f">المشروع<select name="project_id" id="scProject">${(projects || []).map((p) => `<option value="${p.id}"${Number(p.id) === pid0 ? ' selected' : ''}>${esc(p.name || '')}</option>`).join('')}</select></label>
        <label class="f">مقاول الباطن<select name="party_id">${(subs || []).map((p) => `<option value="${p.id}">${esc(p.name || '')}</option>`).join('')}</select></label>
        <label class="f">عقد الباطن<select name="subcontract_id" id="scSub"><option value="">— بأسعار المقايسة —</option></select></label>
        ${pjDateField('date', new Date().toISOString().slice(0,10), 'التاريخ')}
        <label class="f">استقطاع ضمان %<input name="retention_pct" type="number" step="0.01" value="5"></label>
        <label class="f">استقطاع دفعة مقدمة %<input name="advance_pct" type="number" step="0.01" value="0"></label>
        <label class="f">غرامات<input name="penalties" type="number" step="0.01" value="0"></label>
        <label class="f">ضريبة %<input name="vat_pct" type="number" step="0.01" value="0"></label>
        <label class="f">ملاحظة<input name="note"></label>
      </div>
      <div class="sc-wrap" style="overflow:auto"><table class="tbl line-ltbl"><thead><tr><th class="ln-code">الكود</th><th class="ln-name">البند</th><th class="ln-unit">الوحدة</th><th class="ln-num">السعر</th><th class="ln-num">متعاقد</th><th class="ln-num">سابق</th><th class="ln-num">متبقي</th><th class="ln-qty">كمية المستخلص</th><th class="ln-num ln-val">القيمة</th></tr></thead><tbody id="scBody"></tbody></table></div>
      <p style="margin:10px 0">إجمالي المستخلص: <b id="scTot">0.00</b></p>
      <p class="muted" id="scBasis" style="margin:0 0 10px;font-size:12.5px">أساس المحتجز: قيمة الأعمال <b>قبل الضريبة</b> × نسبة الضمان. الغرامات خصم منفصل ومش بتقلل الأساس، ولو عقد الباطن له «سقف احتجاز %» المحتجز بيتحدد بالسقف.</p>
      <div class="actions"><button type="submit">حفظ المستخلص</button></div>
    </form>
  </div>
  <div class="card"><div class="report-head"><h2>المستخلصات</h2>
    <div class="row no-print"><input id="scSearch" class="search-in" placeholder="ابحث بالرقم أو المقاول أو المشروع"></div></div>
    <p class="lst-hint">كل مستخلص مقاول باطن: قيمته، الغرامات، المحتجز، والصافي المستحق بعد استقطاع الدفعة المقدمة.</p>
    <div class="lst-cards">
      <div class="lst-card"><span>إجمالي المستخلصات</span><b>${n2(sumOf('gross_amount'))}</b></div>
      <div class="lst-card"><span>المحتجز</span><b>${n2(sumOf('retention_amount'))}</b></div>
      <div class="lst-card"><span>الصافي المستحق</span><b>${n2(sumOf('net_amount'))}</b></div>
    </div>
    <div style="overflow:auto"><table class="tbl"><thead><tr>${scHead}</tr></thead>
    <tbody>${listRows || '<tr><td colspan="8" class="muted">مفيش مستخلصات مقاولي باطن بعد.</td></tr>'}</tbody></table></div>
  </div>
  <div class="card" id="subRetCard"><div class="report-head"><h2>محتجز مقاولي الباطن</h2>
    <div class="row no-print" style="gap:8px"><button class="sm" id="subRetBtn">إفراج عن محتجز</button></div></div>
    <p class="lst-hint">المحتجز = نسبة الضمان من قيمة الأعمال قبل الضريبة في المستخلصات المعتمدة. الإفراج بيتعمل بسند وبيعمل قيد (مدين محتجزات مقاولي الباطن ÷ دائن مستحق المقاول).</p>
    <div class="lst-cards">
      <div class="lst-card"><span>المحتجز</span><b id="srHeld">0.00</b></div>
      <div class="lst-card"><span>المُفرج عنه</span><b id="srRel">0.00</b></div>
      <div class="lst-card"><span>المتبقي</span><b id="srRem">0.00</b></div>
    </div>
    <div id="srBox" class="muted">—</div>
  </div>`);
  // v1023: محتجز مقاولي الباطن — عرض وإفراج بسند
  // v1030: كان بيقرأ f قبل تعريفه (ReferenceError) فكان الرسم بيتم والشاشة تفضل فاضية
  const srFormEl = document.getElementById('scForm');
  const srPartySel = srFormEl ? srFormEl.querySelector('[name="party_id"]') : null;
  const loadSubRet = async () => {
    // v1024: لو مفيش اختيار، نبدأ بأول مستخلص في القائمة عشان الكارت يبان بأرقامه
    const firstRow = (rows || []).find((r) => String(r.status) !== 'void') || {};
    let pid = Number((document.getElementById('scProject') || {}).value) || 0;
    // v1027: الكارت بيعرض إجمالي المشروع افتراضيًا، وبيضيّق على مقاول بس لما المستخدم يختاره بنفسه
    let partyId = window.__srPicked ? (Number(srPartySel ? srPartySel.value : 0) || 0) : 0;
    if (!pid) pid = Number(firstRow.project_id) || 0;
    if (!partyId) partyId = Number(firstRow.party_id) || 0;
    if (!pid || !partyId) {
      // v1025: نكمل الاختيار من بيانات المستخلصات نفسها
      const rr = await api('/api/acc/subclaims' + (pid ? '?project_id=' + pid : '')).catch(() => []);
      const f0 = (rr || []).find((x) => String(x.status) !== 'void') || {};
      if (!pid) pid = Number(f0.project_id) || 0;
      if (!partyId) partyId = Number(f0.party_id) || 0;
    }
    const held = document.getElementById('srHeld');
    if (!held) return;
    if (!pid) { held.textContent = '0.00'; document.getElementById('srRel').textContent = '0.00'; document.getElementById('srRem').textContent = '0.00'; document.getElementById('srBox').innerHTML = '<span class="muted">اختار المشروع الأول.</span>'; return; }
    const d = await api('/api/acc/sub-retention?project_id=' + pid + (partyId ? '&party_id=' + partyId : '')).catch(() => null);
    if (!d) return;
    held.textContent = n2(d.held); document.getElementById('srRel').textContent = n2(d.released); document.getElementById('srRem').textContent = n2(d.remaining);
    // v1030: كان const rows جوّه الدالة بيغطي rows بتاع الشاشة (TDZ) فالكارت كان بيرمي خطأ
    const relRows = (d.releases || []).map((r) => `<tr><td>${esc(r.number || '')}</td><td>${pjDate(r.date)}</td><td class="num">${n2(r.amount)}</td><td>${r.journal_id ? `<a href="#/acc_jview?id=${r.journal_id}">${esc(r.note || 'القيد')}</a>` : esc(r.note || '')}</td></tr>`).join('');
    document.getElementById('srBox').innerHTML = relRows ? `<div style="overflow:auto"><table class="tbl"><thead><tr><th class="sc-num">السند</th><th class="sc-date">التاريخ</th><th class="num sc-money">المبلغ</th><th class="sc-party">ملاحظة / القيد</th></tr></thead><tbody>${relRows}</tbody></table></div>` : '<span class="muted">مفيش إفراجات على المقاول ده.</span>';
  };
  const srBtn = document.getElementById('subRetBtn');
  // v1030: زرار الإفراج بيفتح دايمًا ما دام فيه مشروع، وجوّه النافذة تختار المقاول
  if (srBtn) srBtn.onclick = async () => {
    const pid = Number((document.getElementById('scProject') || {}).value) || 0;
    if (!pid) return toast('اختار المشروع الأول', true);
    const prefParty = Number(srPartySel ? srPartySel.value : 0) || 0;
    const cl = (await api('/api/acc/subclaims?project_id=' + pid).catch(() => [])) || [];
    const byParty = new Map();
    (cl || []).filter((x) => String(x.status) !== 'void').forEach((x) => {
      const k = Number(x.party_id) || 0; if (!k) return;
      const cur = byParty.get(k) || { id: k, name: x.party_name || '', held: 0 };
      cur.held += Number(x.retention_amount) || 0; byParty.set(k, cur);
    });
    const parts = [...byParty.values()].filter((x) => x.held > 0.004);
    if (!parts.length) return toast('مفيش محتجز مسجل على مقاولين المشروع ده', true);
    const firstId = parts.some((x) => x.id === prefParty) ? prefParty : parts[0].id;
    const opts = parts.map((x) => `<option value="${x.id}"${x.id === firstId ? ' selected' : ''}>${esc(x.name)} — محتجز ${n2(x.held)}</option>`).join('');
    const bg = modal('إفراج عن محتجز مقاول باطن', `<form id="srForm">
      <label class="f">مقاول الباطن<select name="party_id">${opts}</select></label>
      <p class="muted" style="margin:0 0 10px">المتبقي القابل للإفراج: <b id="srRemNow">—</b></p>
      <label class="f">المبلغ<input name="amount" type="number" step="0.01" min="0" required></label>
      ${pjDateField('date', new Date().toISOString().slice(0, 10), 'التاريخ')}
      <label class="f">طريقة الإفراج<select name="method"><option value="cash">نقدي</option><option value="bank">بنك</option><option value="cheque">شيك</option></select></label>
      <label class="f">ملاحظة<input name="note" placeholder="مثال: إفراج بعد انتهاء فترة الضمان"></label>
      <div class="actions"><button type="submit">حفظ السند</button><button type="button" class="ghost" id="srCancel">إلغاء</button></div></form>`);
    const fm0 = bg.querySelector('#srForm');
    const loadRem = async () => {
      const pId = Number(fm0.party_id.value) || 0;
      const d = await api('/api/acc/sub-retention?project_id=' + pid + (pId ? '&party_id=' + pId : '')).catch(() => null);
      const rem = d ? Number(d.remaining) || 0 : 0;
      const lab = bg.querySelector('#srRemNow');
      if (lab) lab.textContent = n2(rem);
      fm0.amount.max = String(rem);
      fm0.amount.value = rem > 0 ? String(rem) : '';
      return rem;
    };
    fm0.party_id.onchange = loadRem;
    await loadRem();
    bg.querySelector('#srCancel').onclick = () => bg.remove();
    fm0.onsubmit = async (ev) => {
      ev.preventDefault();
      const fm = ev.target;
      try {
        const r = await api('/api/acc/sub-retention-release', 'POST', { project_id: pid, party_id: fm.party_id.value, amount: fm.amount.value, date: fm.date.value, method: fm.method.value, note: fm.note.value });
        bg.remove(); toast('اتعمل السند ' + (r.number || '') + (r.journal ? ' — قيد ' + r.journal : '')); loadSubRet();
      } catch (e) { toast(e.message, true); }
    };
  };
  if (srPartySel) srPartySel.addEventListener('change', () => { window.__srPicked = true; loadSubRet(); });
  const scProjSel = document.getElementById('scProject');
  if (scProjSel) scProjSel.addEventListener('change', () => setTimeout(loadSubRet, 600));
  // v1029: لو مفيش مشروع مختار، نختار الأول تلقائيًا عشان البنود وعقود الباطن تظهر
  { const ps = document.getElementById('scProject');
    if (ps && !ps.value && ps.options.length) {
      ps.value = ps.options[0].value;
      ps.dispatchEvent(new Event('change', { bubbles: true }));
    } }
  // v1028: القائمة بتحمّل بعد الرسم — بنعيد المحاولة لحد ما المشروع يبقى متاح
  let srTries = 0;
  const srKick = async () => {
    srTries += 1;
    const sel = document.getElementById('scProject');
    const hasProj = sel && sel.value;
    if (!hasProj && srTries < 12) { setTimeout(srKick, 700); return; }
    await loadSubRet();
  };
  srKick();
  const scSearch = document.getElementById('scSearch');
  if (scSearch) scSearch.oninput = () => {
    const q = scSearch.value.trim().toLowerCase();
    document.querySelectorAll('table.sc-ltbl tbody tr[data-q]').forEach((tr) => { tr.style.display = (!q || tr.dataset.q.includes(q)) ? '' : 'none'; });
  };
  const body = document.getElementById('scBody');
  const f = srFormEl;
  const subSel = document.getElementById('scSub');
  const subFromUrl = Number(new URLSearchParams(location.hash.split('?')[1] || '').get('sub')) || 0;
  const tot = () => { let t = 0; body.querySelectorAll('tr').forEach((tr) => { const qEl = tr.querySelector('.scQ'); if (!qEl) return; const q = Number(qEl.value) || 0, p = Number(tr.dataset.price) || 0; tr.querySelector('.scA').textContent = n2(q * p); t += q * p; }); const el = document.getElementById('scTot'); if (el) el.textContent = n2(t); };
  const loadSubs = async () => {
    const pid = Number(document.getElementById('scProject').value) || 0;
    const list = pid ? await api('/api/acc/projects/' + pid + '/subcontracts').catch(() => []) : [];
    subSel.innerHTML = '<option value="">— بأسعار المقايسة —</option>';
    (list || []).filter((x) => x.status !== 'void').forEach((x) => {
      const o = document.createElement('option');
      o.value = x.id;
      o.textContent = (x.number || '') + ' — ' + (x.party_name || '') + ' — ' + n2(x.sub_amount);
      subSel.appendChild(o);
    });
    if (subFromUrl && (list || []).some((x) => Number(x.id) === subFromUrl)) subSel.value = String(subFromUrl);
  };
  const loadBoq = async () => {
    const pid = Number(document.getElementById('scProject').value) || 0;
    const sid = Number(subSel.value) || 0;
    body.innerHTML = '';
    const st = await api(sid ? '/api/acc/subcontracts/' + sid + '/boq-status' : '/api/acc/subclaims/boq-status?project_id=' + pid).catch(() => []);
    (st || []).forEach((it) => {
      const tr = document.createElement('tr');
      const left = sid ? Math.min(Number(it.remaining) || 0, Number(it.owner_remaining) || 0) : Number(it.remaining) || 0;
      tr.dataset.item = sid ? it.owner_item_id : it.id;
      tr.dataset.subItem = sid ? it.id : '';
      tr.dataset.price = it.price;
      tr.innerHTML = `<td class="ln-code" data-label="الكود">${esc(it.code || '')}</td><td class="ln-name" data-label="البند">${esc(it.name)}</td><td class="ln-unit" data-label="الوحدة">${esc(it.unit || '')}</td>
        <td class="ln-num" data-label="السعر">${n2(it.price)}${sid && it.owner_price ? `<div class="muted" style="font-size:11px">المالك ${n2(it.owner_price)}</div>` : ''}</td>
        <td class="ln-num" data-label="متعاقد">${n2(it.qty)}</td><td class="ln-num" data-label="سابق">${n2(it.claimed)}</td><td class="ln-num" data-label="متبقي">${n2(left)}</td>
        <td class="ln-qty" data-label="كمية المستخلص"><input class="scQ" type="number" step="0.001" min="0" max="${left}" value="0" style="width:100%"></td><td class="ln-num ln-val scA" data-label="القيمة">0.00</td>`;
      body.appendChild(tr);
      tr.querySelector('.scQ').oninput = tot;
    });
    if (!(st || []).length) body.innerHTML = '<tr><td colspan="9" class="muted">' + (sid ? 'عقد الباطن مفيهوش بنود.' : 'المشروع مفيهوش جدول كميات — اعمل المقايسة الأول.') + '</td></tr>';
    tot();
  };
  document.getElementById('scProject').onchange = async () => { await loadSubs(); await loadBoq(); };
  subSel.onchange = async () => {
    const sid = Number(subSel.value) || 0;
    if (sid) {
      const sc = await api('/api/acc/subcontracts/' + sid).catch(() => null);
      if (sc) {
        if (sc.party_id) f.party_id.value = String(sc.party_id);
        if (sc.retention_pct != null) f.retention_pct.value = sc.retention_pct;
        if (sc.advance_pct != null) f.advance_pct.value = sc.advance_pct;
        if (sc.vat_pct != null) f.vat_pct.value = sc.vat_pct;
      }
    }
    await loadBoq();
  };
  await loadSubs();
  await loadBoq();
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    const items = [...body.querySelectorAll('tr')].filter((tr) => tr.dataset.item).map((tr) => ({ item_id: Number(tr.dataset.item), sub_item_id: Number(tr.dataset.subItem) || 0, qty: Number(tr.querySelector('.scQ').value) || 0 })).filter((x) => x.qty > 0);
    if (!items.length) return toast('اكتب كمية في بند واحد على الأقل', true);
    try {
      // v1010: قراءة آمنة — لو أي خانة مش موجودة ما توقفش الحفظ
    const fv = (n) => { const el = f ? f.querySelector('[name="' + n + '"]') : null; return el && el.value !== undefined ? el.value : ''; };
    const payload = { project_id: fv('project_id'), party_id: fv('party_id'), date: fv('date'), retention_pct: fv('retention_pct'), advance_pct: fv('advance_pct'), penalties: fv('penalties'), vat_pct: fv('vat_pct'), note: fv('note'), items };
    if (Number(fv('subcontract_id'))) payload.subcontract_id = Number(fv('subcontract_id'));
      const saved = await api('/api/acc/subclaims', 'POST', payload);
      // v1003: لو طلب استقطاع دفعة مقدمة أكبر من المسدد للمقاول، الخادم بيحدده بالمتاح
      if (saved && saved.advance_capped) toast('اتحفظ — استقطاع الدفعة المقدمة اتحدد بـ' + n2(saved.advance_amount) + ' بدل ' + n2(saved.advance_requested) + ' (المتاح ' + n2(saved.advance_available) + ')', true);
      else toast('تم حفظ المستخلص وترحيله');
      router();
    } catch (e) { toast(e.message, true); }
  };
};

// ===== v1031: التقارير المجمعة للمقاولات — كل المشروعات وكل مقاولي الباطن في شاشة واحدة =====
VIEWS.acc_contract_summary = async () => {
  const r = await api('/api/acc/contracting-summary');
  const P = r.projects || [], S = r.subs || [], T = r.totals || {};
  const ltr = (x) => '<bdi dir="ltr">' + x + '</bdi>';
  const money = (v) => { let x = String(n2(v)).replace(/[\u200e\u200f]/g, ''); if (x.startsWith('-')) x = '−' + x.slice(1); return ltr(x); };
  const pctOf = (v) => (v === null || v === undefined) ? '<span class="muted">—</span>' : ltr((Number(v) < 0 ? '−' : '') + Math.abs(Number(v)).toFixed(2) + '%');
  const card = (label, val, hint) => `<div class="card" style="padding:14px"><div class="muted" style="font-size:12.5px">${label}</div>
    <div style="font-size:20px;font-weight:700;margin-top:4px">${money(val)}</div>
    ${hint ? `<div class="muted" style="font-size:11.5px;margin-top:2px">${hint}</div>` : ''}</div>`;
  const PC = [
    { h: 'المشروع', cls: 'sc-party', cell: (x) => `<a href="#/acc_project_report?id=${x.id}" style="text-decoration:none">${esc(x.name || '')}</a><div class="muted lst-sub">${esc(x.code || '')}</div>`, foot: () => 'الإجمالي' },
    { h: 'قيمة التعاقد', cls: 'num sc-money', cell: (x) => money(x.contract), foot: (t) => money(t.contract) },
    { h: 'مستخلصات معتمدة', cls: 'num sc-money', cell: (x) => money(x.gross), foot: (t) => money(t.gross) },
    { h: 'مسودات (عرض فقط)', cls: 'num sc-money', cell: (x) => (Number(x.draft_gross) || 0) > 0 ? `<span class="muted">${money(x.draft_gross)}</span>` : '<span class="muted">—</span>', foot: () => '<span class="muted">—</span>' },
    { h: 'الإنجاز %', cls: 'num sc-money', cell: (x) => pctOf(x.progress_pct), foot: (t) => pctOf(t.progress_pct) },
    { h: 'تكلفة الباطن', cls: 'num sc-money', cell: (x) => money(round2Client((Number(x.sub_gross) || 0) - (Number(x.sub_penalties) || 0))), foot: (t) => money(round2Client((Number(t.sub_gross) || 0) - (Number(t.sub_penalties) || 0))) },
    { h: 'التكلفة الفعلية', cls: 'num sc-money', cell: (x) => money(x.cost), foot: (t) => money(t.cost) },
    { h: 'الربح', cls: 'num sc-money', cell: (x) => `<b style="color:${(Number(x.profit) || 0) < 0 ? '#c0392b' : '#0f9d6b'}">${money(x.profit)}</b>`, foot: (t) => `<b style="color:${(Number(t.profit) || 0) < 0 ? '#c0392b' : '#0f9d6b'}">${money(t.profit)}</b>` },
    { h: 'الهامش %', cls: 'num sc-money', cell: (x) => pctOf(x.margin_pct), foot: (t) => pctOf(t.gross > 0 ? ((t.gross - t.cost) / t.gross) * 100 : null) },
  ];
  const pRows = P.map((x) => `<tr>` + PC.map((c) => `<td class="${c.cls}" data-label="${esc(c.h)}">${c.cell(x)}</td>`).join('') + `</tr>`).join('');
  const pFoot = `<tr style="font-weight:700;background:#f1f5f4">` + PC.map((c) => `<td class="${c.cls}" data-label="${esc(c.h)}">${c.foot(T)}</td>`).join('') + `</tr>`;
  const sTot = S.reduce((a, x) => { ['contracts', 'gross', 'penalties', 'retention', 'released', 'retention_remaining', 'vat', 'net', 'projects'].forEach((k) => { a[k] = (a[k] || 0) + (Number(x[k]) || 0); }); return a; }, {});
  const SC = [
    { h: 'مقاول الباطن', cls: 'sc-party', cell: (x) => esc(x.party_name || ''), foot: () => 'الإجمالي' },
    { h: 'المشروعات', cls: 'num sc-money', cell: (x) => String(Number(x.projects) || 0), foot: () => String(Number(sTot.projects) || 0) },
    { h: 'إجمالي العقود', cls: 'num sc-money', cell: (x) => money(x.contracts), foot: () => money(sTot.contracts) },
    { h: 'مستخلصات معتمدة', cls: 'num sc-money', cell: (x) => money(x.gross), foot: () => money(sTot.gross) },
    { h: 'غرامات', cls: 'num sc-money', cell: (x) => money(x.penalties), foot: () => money(sTot.penalties) },
    { h: 'محتجز', cls: 'num sc-money', cell: (x) => money(x.retention), foot: () => money(sTot.retention) },
    { h: 'مُفرج عنه', cls: 'num sc-money', cell: (x) => money(x.released), foot: () => money(sTot.released) },
    { h: 'متبقي المحتجز', cls: 'num sc-money', cell: (x) => `<b>${money(x.retention_remaining)}</b>`, foot: () => money(sTot.retention_remaining) },
    { h: 'ضريبة', cls: 'num sc-money', cell: (x) => money(x.vat), foot: () => money(sTot.vat) },
    { h: 'الصافي المستحق', cls: 'num sc-money', cell: (x) => money(x.net), foot: () => money(sTot.net) },
  ];
  const sRows = S.map((x) => `<tr>` + SC.map((c) => `<td class="${c.cls}" data-label="${esc(c.h)}">${c.cell(x)}</td>`).join('') + `</tr>`).join('');
  const sFoot = S.length ? `<tr style="font-weight:700;background:#f1f5f4">` + SC.map((c) => `<td class="${c.cls}" data-label="${esc(c.h)}">${c.foot()}</td>`).join('') + `</tr>` : '';
  render('acc_contract_summary', `
  <div class="no-print docbar" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">
    <button class="sm ghost" onclick="window.print()">طباعة</button>
    <a class="sm ghost" href="#/acc_projects" style="text-decoration:none;display:inline-block;padding:8px 14px">المشروعات</a>
    <a class="sm ghost" href="#/acc_subcontracts" style="text-decoration:none;display:inline-block;padding:8px 14px">عقود الباطن</a>
  </div>
  <div class="card"><div class="report-head"><h2>التقارير المجمعة للمقاولات</h2></div>
    <p class="muted" style="margin:0 0 12px;font-size:13px">المعتمد بس اللي بيدخل الأرقام: مستخلصات العميل المعتمدة أو المفوترة، ومستخلصات مقاولي الباطن المعتمدة. المسودات مش محسوبة.</p>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px">
      ${card('قيمة التعاقدات', T.contract, 'كل المشروعات')}
      ${card('أعمال معتمدة', T.gross, 'نسبة الإنجاز ' + (T.progress_pct == null ? '—' : Number(T.progress_pct).toFixed(2) + '%'))}
      ${card('محتجز ضمان العميل', T.retention, 'مُفرج عنه ' + n2(T.retention_released || 0) + ' — متبقي ' + n2(T.retention_remaining == null ? T.retention : T.retention_remaining))}
      ${card('صافي المستخلصات', T.net, 'بعد المحتجز والدفعة والغرامات')}
      ${card('تكلفة مقاولي الباطن', round2Client((Number(T.sub_gross) || 0) - (Number(T.sub_penalties) || 0)), 'بعد الغرامات — محتجزهم ' + n2(T.sub_retention))}
      ${card('التكلفة الفعلية', T.cost, 'باطن + مشتريات + مصروفات + عهد')}
      ${card('الربح', T.profit, 'الأعمال المعتمدة − التكلفة الفعلية')}
    </div>
  </div>
  <div class="card"><div class="report-head"><h2>المشروعات</h2></div>
    <div class="sc-lwrap" style="overflow:auto"><table class="tbl sc-ltbl cs-tbl"><thead><tr>${PC.map((c) => `<th class="${c.cls}">${c.h}</th>`).join('')}</tr></thead>
    <tbody>${pRows || `<tr><td colspan="${PC.length}" class="muted">مفيش مشروعات.</td></tr>`}</tbody>
    <tfoot>${pRows ? pFoot : ''}</tfoot></table></div>
  </div>
  <div class="card"><div class="report-head"><h2>مقاولو الباطن</h2></div>
    <div class="sc-lwrap" style="overflow:auto"><table class="tbl sc-ltbl cs-tbl"><thead><tr>${SC.map((c) => `<th class="${c.cls}">${c.h}</th>`).join('')}</tr></thead>
    <tbody>${sRows || `<tr><td colspan="${SC.length}" class="muted">مفيش مستخلصات معتمدة لمقاولي الباطن.</td></tr>`}</tbody>
    <tfoot>${sFoot}</tfoot></table></div>
  </div>`);
};

// ===== v989: عقود مقاولي الباطن — قائمة العقود =====
VIEWS.acc_subcontracts = async () => {
  const sp = new URLSearchParams(location.hash.split('?')[1] || '');
  const pid0 = Number(sp.get('p')) || 0;
  const projects = await api('/api/acc/projects').catch(() => []);
  const list = (projects || []).filter((p) => !pid0 || Number(p.id) === pid0);
  const all = [];
  for (const p of list) {
    const rows = await api('/api/acc/projects/' + p.id + '/subcontracts').catch(() => []);
    (rows || []).forEach((s) => all.push({ ...s, project_name: p.name }));
  }
  const rowsHtml = all.map((s) => `<tr>
    <td><a href="#/acc_subcontract?id=${s.id}">${esc(s.number || '')}</a></td><td>${pjDate(s.date)}</td><td>${esc(s.project_name || '')}</td>
    <td>${esc(s.party_name || '')}</td><td>${({ labor_only: 'مصنعية', supply_install: 'توريد وتركيب' })[s.scope] || 'مصنعية'}</td>
    <td class="num">${n2(s.sub_amount)}</td><td class="num">${n2(s.owner_amount)}</td>
    <td class="num" style="color:${(s.margin || 0) < 0 ? '#c0392b' : '#0f9d6b'}">${n2(s.margin)}</td>
    <td class="num">${n2(s.claimed_gross)}</td><td class="num">${n2(s.bcharge_total)}</td>
    <td>${s.status === 'void' ? 'ملغي' : 'ساري'}</td></tr>`).join('');
  render('acc_subcontracts', `<div class="card"><div class="report-head"><h2>عقود مقاولي الباطن</h2>
    <div class="row no-print" style="gap:8px"><a class="sm" href="#/acc_subcontract_new${pid0 ? '?p=' + pid0 : ''}" style="text-decoration:none;display:inline-block;padding:8px 14px">+ عقد باطن</a>
    <a class="sm ghost" href="#/acc_projects" style="text-decoration:none;display:inline-block;padding:8px 14px">المشروعات</a></div></div>
    <p class="muted" style="margin:0 0 12px;font-size:13.5px">عقد الباطن له مقايسة خاصة بأسعاره، وكل بند فيها مربوط ببند من مقايسة المالك — عشان تشوف الفرق (هامشك) على طول، ومستخلص الباطن بيتحسب بأسعار عقد الباطن.</p>
    <div class="table-wrap"><table class="grid"><thead><tr><th>الرقم</th><th>التاريخ</th><th>المشروع</th><th>المقاول</th><th>النوع</th><th>قيمة الباطن</th><th>قيمة المالك</th><th>الفرق</th><th>مستخلصات</th><th>مسحوبات</th><th>الحالة</th></tr></thead>
    <tbody>${rowsHtml || '<tr><td colspan="11" class="muted">مفيش عقود مقاولي باطن بعد.</td></tr>'}</tbody></table></div></div>`);
};

// ===== v989: عقد باطن جديد — مقايسة الباطن مربوطة ببنود مقايسة المالك =====
VIEWS.acc_subcontract_new = async () => {
  const sp = new URLSearchParams(location.hash.split('?')[1] || '');
  const pid0 = Number(sp.get('p')) || 0;
  const [projects, subs] = await Promise.all([
    api('/api/acc/projects').catch(() => []),
    api('/api/acc/parties?kind=supplier').catch(() => []),
  ]);
  render('acc_subcontract_new', `<div class="card"><div class="report-head"><h2>عقد مقاول باطن جديد</h2>
    <div class="row no-print" style="gap:8px"><a class="sm ghost" href="#/acc_subcontracts" style="text-decoration:none;display:inline-block;padding:8px 14px">عقود الباطن</a></div></div>
    <form id="sbForm" style="display:block">
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px">
        <label class="f">المشروع<select name="project_id" id="sbProject">${(projects || []).map((p) => `<option value="${p.id}"${Number(p.id) === pid0 ? ' selected' : ''}>${esc(p.name || '')}</option>`).join('')}</select></label>
        <label class="f">مقاول الباطن<select name="party_id">${(subs || []).map((p) => `<option value="${p.id}">${esc(p.name || '')}</option>`).join('')}</select></label>
        ${pjDateField('date', new Date().toISOString().slice(0, 10), 'تاريخ العقد')}
        <label class="f">نوع التعاقد<select name="scope"><option value="labor_only">مصنعية</option><option value="supply_install">توريد وتركيب</option></select></label>
        <label class="f">ضمان أعمال %<input name="retention_pct" type="number" step="0.01" value="0"></label>
        <label class="f">سقف الضمان %<input name="retention_max_pct" type="number" step="0.01" value="0"></label>
        <label class="f">دفعة مقدمة %<input name="advance_pct" type="number" step="0.01" value="0"></label>
        <label class="f">ضريبة %<input name="vat_pct" type="number" step="0.01" value="0"></label>
        <label class="f" style="grid-column:1/-1">ملاحظة<input name="note"></label>
      </div>
      <h3 style="margin:18px 0 8px">مقايسة الباطن</h3>
      <div class="table-wrap" style="overflow:auto"><table class="tbl" style="min-width:820px"><thead><tr><th>الكود</th><th style="min-width:200px">البند</th><th>الوحدة</th><th class="num">كمية المالك</th><th class="num">سعر المالك</th><th class="num">كمية الباطن</th><th class="num">سعر الباطن</th><th class="num">قيمة الباطن</th><th class="num">الفرق</th></tr></thead><tbody id="sbBody"><tr><td colspan="9" class="muted">جاري التحميل…</td></tr></tbody></table></div>
      <p style="margin:12px 0;font-size:15px">إجمالي عقد الباطن: <b id="sbTot">0.00</b> <span id="sbOwn" class="muted" style="font-size:12.5px"></span></p>
      <div class="actions"><button type="submit">حفظ العقد</button><a class="ghost" href="#/acc_subcontracts" style="text-decoration:none;display:inline-block;padding:10px 18px">إلغاء</a></div>
    </form></div>`);
  const f = document.getElementById('sbForm'), body = document.getElementById('sbBody');
  const tot = () => {
    let t = 0, o = 0;
    body.querySelectorAll('tr[data-item]').forEach((tr) => {
      const qEl = tr.querySelector('.sbQ'); if (!qEl) return; const q = Number(qEl.value) || 0, p = Number(tr.querySelector('.sbP').value) || 0;
      const op = Number(tr.dataset.op) || 0;
      const amt = q * p, oamt = q * op;
      tr.querySelector('.sbA').textContent = n2(amt);
      const d = tr.querySelector('.sbD');
      d.textContent = n2(oamt - amt);
      d.style.color = (oamt - amt) < 0 ? '#c0392b' : '#0f9d6b';
      tr.style.background = (q > 0 && p >= op) ? '#fff1f0' : '';
      t += amt; o += oamt;
    });
    document.getElementById('sbTot').textContent = n2(t);
    document.getElementById('sbOwn').textContent = t ? '· قيمة المالك لنفس البنود ' + n2(o) + ' · الفرق ' + n2(o - t) : '';
  };
  const loadBoq = async () => {
    const pid = Number(document.getElementById('sbProject').value) || 0;
    body.innerHTML = '';
    const pr = pid ? await api('/api/acc/projects/' + pid).catch(() => null) : null;
    const items = (pr && pr.items) || [];
    items.filter((it) => Number(it.qty) || Number(it.price)).forEach((it) => {
      const qty = (Number(it.qty) || 0) + (Number(it.approved_vo_qty) || 0);
      const tr = document.createElement('tr');
      tr.dataset.item = it.id; tr.dataset.op = Number(it.price) || 0;
      tr.innerHTML = `<td>${esc(it.code || '')}</td><td>${esc(it.name)}</td><td>${esc(it.unit || '')}</td>
        <td class="num">${n2(qty)}</td><td class="num">${n2(it.price)}</td>
        <td><input class="sbQ" type="number" step="0.001" min="0" max="${qty}" value="0" style="width:100px"></td>
        <td><input class="sbP" type="number" step="0.01" min="0" value="0" style="width:100px"></td>
        <td class="num sbA">0.00</td><td class="num sbD">0.00</td>`;
      body.appendChild(tr);
      tr.querySelector('.sbQ').oninput = tot;
      tr.querySelector('.sbP').oninput = tot;
    });
    if (!items.length) body.innerHTML = '<tr><td colspan="9" class="muted">المشروع مفيهوش جدول كميات — اعمل المقايسة الأول.</td></tr>';
    tot();
  };
  document.getElementById('sbProject').onchange = loadBoq;
  await loadBoq();
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    const lines = [...body.querySelectorAll('tr[data-item]')].map((tr) => ({ owner_item_id: Number(tr.dataset.item), qty: Number(tr.querySelector('.sbQ').value) || 0, price: Number(tr.querySelector('.sbP').value) || 0 })).filter((x) => x.qty > 0);
    if (!lines.length) return toast('اكتب كمية الباطن في بند واحد على الأقل', true);
    try {
      const r = await apiAck('/api/acc/projects/' + Number(f.project_id.value) + '/subcontracts', 'POST', { party_id: f.party_id.value, date: f.date.value, scope: f.scope.value, retention_pct: f.retention_pct.value, retention_max_pct: f.retention_max_pct.value, advance_pct: f.advance_pct.value, vat_pct: f.vat_pct.value, note: f.note.value, lines });
      toast('تم حفظ عقد الباطن');
      location.hash = '#/acc_subcontract?id=' + r.id;
    } catch (e) { if (!e.cancelled) toast(e.message, true); }
  };
};

// ===== v989: بطاقة عقد الباطن — البنود + المسحوبات + المستخلصات =====
VIEWS.acc_subcontract = async () => {
  const sp = new URLSearchParams(location.hash.split('?')[1] || '');
  const id = Number(sp.get('id')) || 0;
  if (!id) { render('acc_subcontract', '<div class="card"><h2>اختر عقد باطن من القائمة</h2></div>'); return; }
  const s = await api('/api/acc/subcontracts/' + id);
  const [whs, items] = await Promise.all([api('/api/acc/warehouses').catch(() => []), api('/api/acc/items').catch(() => [])]);
  const lineRows = (s.lines || []).map((l) => {
    const ownQty = (Number(l.owner_qty) || 0) + (Number(l.owner_vo_qty) || 0);
    const sub = (Number(l.qty) || 0) * (Number(l.price) || 0);
    const own = (Number(l.qty) || 0) * (Number(l.owner_price) || 0);
    const diff = own - sub;
    return `<tr><td>${esc(l.code || '')}</td><td>${esc(l.name || '')}</td><td>${esc(l.unit || '')}</td>
      <td class="num">${n2(l.qty)}</td><td class="num">${n2(l.price)}</td><td class="num">${n2(sub)}</td>
      <td class="num">${n2(ownQty)}</td><td class="num">${n2(l.owner_price)}</td><td class="num">${n2(own)}</td>
      <td class="num" style="color:${diff < 0 ? '#c0392b' : '#0f9d6b'}">${n2(diff)}</td></tr>`;
  }).join('');
  const bcRows = (s.bcharges || []).map((b) => `<tr><td>${pjDate(b.date)}</td><td>${b.source === 'warehouse' ? 'صرف من المخزن' : 'على تكلفة المشروع'}</td>
    <td>${esc(b.item_name || b.note || '')}</td><td class="num">${b.qty ? n2(b.qty) : ''}</td><td class="num">${n2(b.amount)}</td>
    <td>${esc(b.ref_no || '')}</td><td>${b.journal_id ? `<button type="button" class="sm ghost" onclick="location.hash='#/acc_jview?id=${b.journal_id}&from=${encodeURIComponent('acc_subcontract?id=' + id)}'">القيد ${esc(b.journal_no || '')}</button>` : ''}</td>
    <td>${b.subclaim_id ? 'متخصمة في مستخلص' : 'لسه'}</td></tr>`).join('');
  const clRows = (s.claims || []).map((c) => `<tr><td>${esc(c.number || '')}</td><td>${pjDate(c.date)}</td>
    <td class="num">${n2(c.gross_amount)}</td><td class="num">${n2(c.penalties)}</td><td class="num">${n2(c.retention_amount)}</td>
    <td class="num">${n2(c.advance_amount)}</td><td class="num">${n2(c.vat_amount)}</td><td class="num"><b>${n2(c.net_amount)}</b></td>
    <td>${c.status === 'void' ? 'ملغي' : 'مرحّل'}</td></tr>`).join('');
  render('acc_subcontract', `<div class="card"><div class="report-head"><h2>عقد باطن ${esc(s.number || '')}</h2>
    <div class="row no-print" style="gap:8px">
      <a class="sm" href="#/acc_subclaims?p=${s.project_id}&sub=${id}" style="text-decoration:none;display:inline-block;padding:8px 14px">+ مستخلص</a>
      <a class="sm ghost" href="#/acc_subcontracts" style="text-decoration:none;display:inline-block;padding:8px 14px">كل العقود</a>
      <a class="sm ghost" href="#/acc_project?id=${s.project_id}" style="text-decoration:none;display:inline-block;padding:8px 14px">المشروع</a>
    </div></div>
    <div class="muted" style="margin-bottom:10px">${esc(s.party_name || '')} · ${({ labor_only: 'مصنعية', supply_install: 'توريد وتركيب' })[s.scope] || 'مصنعية'} · ${pjDate(s.date)} · ${esc(s.project_name || '')}${s.status === 'void' ? ' · ملغي' : ''}</div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px">
      <div class="card" style="padding:14px"><div class="muted" style="font-size:12.5px">قيمة عقد الباطن</div><div style="font-size:20px;font-weight:700">${n2(s.sub_amount)}</div></div>
      <div class="card" style="padding:14px"><div class="muted" style="font-size:12.5px">قيمة المالك لنفس البنود</div><div style="font-size:20px;font-weight:700">${n2(s.owner_amount)}</div></div>
      <div class="card" style="padding:14px"><div class="muted" style="font-size:12.5px">الفرق (هامشك)</div><div style="font-size:20px;font-weight:700;color:${(s.margin || 0) < 0 ? '#c0392b' : '#0f9d6b'}">${n2(s.margin)}</div></div>
      <div class="card" style="padding:14px"><div class="muted" style="font-size:12.5px">إجمالي المستخلصات</div><div style="font-size:20px;font-weight:700">${n2(s.claimed_gross)}</div><div class="muted" style="font-size:11.5px">صافي ${n2(s.claimed_net)} · ${(s.claims || []).length} مستخلص</div></div>
      <div class="card" style="padding:14px"><div class="muted" style="font-size:12.5px">المسحوبات (Back-charge)</div><div style="font-size:20px;font-weight:700">${n2(s.bcharge_total)}</div></div>
    </div>
  </div>
  <div class="card" style="margin-top:14px"><h2>مقايسة الباطن</h2>
    <div class="table-wrap" style="overflow:auto"><table class="tbl" style="min-width:820px"><thead><tr><th>الكود</th><th>البند</th><th>الوحدة</th><th class="num">كمية الباطن</th><th class="num">سعر الباطن</th><th class="num">قيمة الباطن</th><th class="num">كمية المالك</th><th class="num">سعر المالك</th><th class="num">قيمة المالك</th><th class="num">الفرق</th></tr></thead>
    <tbody>${lineRows || '<tr><td colspan="10" class="muted">مفيش بنود</td></tr>'}</tbody></table></div>
  </div>
  <div class="card" style="margin-top:14px"><div class="report-head"><h2>مسحوبات على المقاول (Back-charge)</h2></div>
    <p class="muted" style="margin:0 0 10px;font-size:12.5px">المسحوبات بتتخصم من حساب المقاول بقيد مستقل. الافتراضي إنها بتقلل تكلفة المشروع (البند)؛ ولو المواد اتصرفت له من المخزن مباشرة، بتتخصم من المخزن بتكلفتها.</p>
    <form id="bcForm" style="display:block">
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px">
        ${pjDateField('date', new Date().toISOString().slice(0, 10), 'التاريخ')}
        <label class="f">مصدر المسحوبات<select name="source" id="bcSrc"><option value="project_cost">على تكلفة المشروع</option><option value="warehouse">صرف من المخزن</option></select></label>
        <label class="f bcWh" style="display:none">المخزن<select name="warehouse_id">${(whs || []).map((w) => `<option value="${w.id}">${esc(w.name || '')}</option>`).join('')}</select></label>
        <label class="f bcWh" style="display:none">الصنف<select name="item_id">${(items || []).map((i) => `<option value="${i.id}">${esc(i.code || '')} — ${esc(i.name || '')}</option>`).join('')}</select></label>
        <label class="f bcWh" style="display:none">الكمية<input name="qty" type="number" step="0.001" min="0" value="0"></label>
        <label class="f bcAmt">المبلغ<input name="amount" type="number" step="0.01" min="0" value="0"></label>
        <label class="f">رقم الإذن/المستند<input name="ref_no"></label>
        <label class="f" style="grid-column:1/-1">البيان<input name="note" placeholder="مثال: مواد صرف من مخزن الموقع"></label>
      </div>
      <div class="actions"><button type="submit">تسجيل المسحوبات</button></div>
    </form>
    <div class="table-wrap" style="overflow:auto;margin-top:10px"><table class="tbl" style="width:100%;font-size:12.5px"><thead><tr><th>التاريخ</th><th>المصدر</th><th>الصنف/البيان</th><th class="num">الكمية</th><th class="num">المبلغ</th><th>المستند</th><th>القيد</th><th>الحالة</th></tr></thead>
    <tbody>${bcRows || '<tr><td colspan="8" class="muted">مفيش مسحوبات على المقاول ده.</td></tr>'}</tbody></table></div>
  </div>
  <div class="card" style="margin-top:14px"><h2>مستخلصات الباطن</h2>
    <div class="table-wrap"><table class="grid"><thead><tr><th>الرقم</th><th>التاريخ</th><th>الإجمالي</th><th>غرامات</th><th>محتجز</th><th>دفعة مقدمة</th><th>ضريبة</th><th>المستحق</th><th>الحالة</th></tr></thead>
    <tbody>${clRows || '<tr><td colspan="9" class="muted">مفيش مستخلصات على العقد ده.</td></tr>'}</tbody></table></div>
  </div>`);
  const f = document.getElementById('bcForm');
  const sync = () => {
    const wh = f.source.value === 'warehouse';
    document.querySelectorAll('.bcWh').forEach((e) => { e.style.display = wh ? '' : 'none'; });
    document.querySelectorAll('.bcAmt').forEach((e) => { e.style.display = wh ? 'none' : ''; });
  };
  document.getElementById('bcSrc').onchange = sync;
  sync();
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    try {
      await api('/api/acc/subcontracts/' + id + '/bcharge', 'POST', { date: f.date.value, source: f.source.value, warehouse_id: f.warehouse_id ? f.warehouse_id.value : '', item_id: f.item_id ? f.item_id.value : '', qty: f.qty ? f.qty.value : 0, amount: f.amount.value, ref_no: f.ref_no.value, note: f.note.value });
      toast('اتسجلت المسحوبات'); router();
    } catch (e) { toast(e.message, true); }
  };
};

// v1005: تسوية استقطاع دفعة مقدمة في مستخلص الباطن — قيد واضح على حساب الدفعات المقدمة
window.settleSubAdvance = async (id) => {
  const note = await appPrompt('سبب التسوية (مثال: استقطاع دفعة مقدمة ما اتدفعتش للمقاول):', 'استقطاع دفعة مقدمة ما اتدفعتش للمقاول');
  if (note === null) return;
  try {
    const r = await api('/api/acc/subclaims/' + id + '/settle-advance', 'POST', { note });
    toast('اتسوى الاستقطاع ' + n2(r.amount) + ' — القيد ' + (r.journal || ''));
    router();
  } catch (e) { toast(e.message, true); }
};
window.voidSubClaim = async (id) => {
  if (!await appConfirm('إلغاء المستخلص وعكس قيده؟')) return;
  try { await api('/api/acc/subclaims/' + id + '/void', 'POST', {}); toast('تم الإلغاء'); router(); } catch (e) { toast(e.message, true); }
};

// ===== v901: توزيع بنود مستند على مشروع وبند جدول كميات =====
VIEWS.acc_project_alloc = async () => {
  const sp = new URLSearchParams(location.hash.split('?')[1] || '');
  const docType = sp.get('doc_type') === 'voucher' ? 'voucher' : 'invoice';
  const docId = Number(sp.get('doc_id')) || 0;
  if (!docId) { render('acc_project_alloc', '<div class="card"><h2>مستند غير محدد</h2></div>'); return; }
  const [d, projects] = await Promise.all([
    api('/api/acc/project-alloc?doc_type=' + docType + '&doc_id=' + docId),
    api('/api/acc/projects').catch(() => []),
  ]);
  const pjOpts = (projects || []).map((p) => `<option value="${p.id}">${esc(p.code || '')} — ${esc(p.name)}</option>`).join('');
  const rows = (d.lines || []).map((l, i) => `<tr data-lid="${l.id}">
    <td>${i + 1}</td><td>${esc(l.description || '')}</td><td class="num">${n2(l.net)}</td>
    <td><select class="pa-pj" data-lid="${l.id}"><option value="">— بدون —</option>${pjOpts}</select></td>
    <td><select class="pa-it" data-lid="${l.id}"><option value="">— بند —</option></select></td></tr>`).join('');
  render('acc_project_alloc', `<div class="card"><div class="report-head"><h2>توزيع على مشروع — ${docType === 'invoice' ? 'فاتورة شراء' : 'سند صرف'} ${esc(d.doc_no || '')}</h2>
    <div class="row no-print" style="gap:8px"><a class="sm ghost" href="#/" onclick="history.back();return false" style="text-decoration:none;display:inline-block;padding:8px 14px">رجوع</a></div></div>
    <div class="muted" style="margin-bottom:10px">${esc(d.date || '')} · الإجمالي ${n2(d.total)} — اختر المشروع والبند لكل سطر، والسطور من غير مشروع تفضل تكلفة عامة.</div>
    <div class="table-wrap"><table class="grid"><thead><tr><th>#</th><th>البيان</th><th>المبلغ</th><th>المشروع</th><th>بند جدول الكميات</th></tr></thead><tbody>${rows || '<tr><td colspan="5" class="muted">لا توجد سطور قابلة للتوزيع</td></tr>'}</tbody></table></div>
    <div class="actions" style="margin-top:12px"><button id="paSave">حفظ التوزيع</button></div>
  </div>`);
  const fillItems = async (sel, pid, cur) => {
    sel.innerHTML = '<option value="">— بند —</option>';
    if (!pid) return;
    const items = await api('/api/acc/projects/' + pid + '/boq-status').catch(() => []);
    sel.innerHTML = '<option value="">— بند —</option>' + (items || []).map((it) => `<option value="${it.id}"${Number(it.id) === Number(cur) ? ' selected' : ''}>${esc(it.code || '')} ${esc(it.name)}</option>`).join('');
  };
  const byId = {};
  (d.lines || []).forEach((l) => { byId[l.id] = l; });
  document.querySelectorAll('.pa-pj').forEach((sel) => {
    const lid = Number(sel.dataset.lid), cur = byId[lid] || {};
    if (cur.project_id) sel.value = String(cur.project_id);
    const itSel = document.querySelector('.pa-it[data-lid="' + lid + '"]');
    if (cur.project_id) fillItems(itSel, cur.project_id, cur.project_item_id);
    sel.onchange = () => fillItems(itSel, sel.value, null);
  });
  document.getElementById('paSave').onclick = async () => {
    const lines = [...document.querySelectorAll('.pa-pj')].map((sel) => ({
      id: Number(sel.dataset.lid), project_id: sel.value || null,
      project_item_id: (document.querySelector('.pa-it[data-lid="' + sel.dataset.lid + '"]') || {}).value || null,
    }));
    try { await api('/api/acc/project-alloc', 'POST', { doc_type: docType, doc_id: docId, lines }); toast('تم حفظ التوزيع'); }
    catch (e) { toast(e.message, true); }
  };
};

// ===== v945: شاشة بنود الأعمال (كتالوج المقاولات) — الكود بيتولد لوحده =====
VIEWS.acc_works = async () => {
  const works = await api('/api/acc/works').catch(() => []);
  render('acc_works', `<div class="card"><div class="report-head"><h2>بنود الأعمال</h2>
    <div class="row no-print" style="gap:8px"><button type="button" class="sm" id="wNew">+ بند جديد</button><a class="sm ghost" href="#/acc_projects" style="text-decoration:none;display:inline-block;padding:8px 14px">المشروعات</a></div></div>
    <p class="muted" style="margin:0 0 12px;font-size:13.5px">دي بنود الأعمال اللي بتختار منها في المقايسة. الكود بيتولد لوحده (W-001، W-002…) — مش بتكتبه بإيدك.</p>
    <div class="works-wrap" style="overflow:auto"><table class="tbl"><thead><tr><th>الكود</th><th>اسم البند</th><th>الوحدة</th><th>سعر الوحدة</th><th class="no-print"></th></tr></thead><tbody>
      ${(works || []).map((w) => `<tr><td class="wCode">${esc(w.code || '')}</td><td>${esc(w.name)}</td><td>${esc(w.unit || '')}</td><td>${n2(w.price)}</td><td class="no-print"><button type="button" class="sm ghost" data-edit="${w.id}">تعديل</button></td></tr>`).join('') || '<tr><td colspan="5" class="muted">مفيش بنود بعد — اضغط «+ بند جديد».</td></tr>'}
    </tbody></table></div></div>`);
  const openForm = (w) => {
    const bg = modal(w ? 'تعديل بند عمل' : 'بند عمل جديد', `<form id="wForm">
      ${w ? `<label class="f">الكود<input value="${esc(w.code || '')}" disabled></label>` : '<p class="muted" style="margin:0 0 10px;font-size:13px">الكود هيتولد لوحده بعد الحفظ.</p>'}
      <label class="f">اسم البند<input name="name" required value="${w ? esc(w.name) : ''}" placeholder="مثال: أعمال الحفر"></label>
      <label class="f">الوحدة<input name="unit" value="${w ? esc(w.unit || '') : ''}" placeholder="م3 / م2 / عدد"></label>
      <label class="f">سعر الوحدة<input name="price" type="number" step="0.01" value="${w ? Number(w.price) || 0 : 0}"></label>
      <div class="actions"><button type="submit">${w ? 'حفظ التعديل' : 'حفظ البند'}</button><button type="button" class="ghost" id="wCancel">إلغاء</button></div></form>`);
    bg.querySelector('#wCancel').onclick = () => bg.remove();
    bg.querySelector('#wForm').onsubmit = async (ev) => {
      ev.preventDefault();
      const f = ev.target;
      try {
        if (w) await api('/api/acc/works/' + w.id, 'PUT', { name: f.name.value, unit: f.unit.value, price: f.price.value });
        else await api('/api/acc/works', 'POST', { name: f.name.value, unit: f.unit.value, price: f.price.value });
        bg.remove(); toast(w ? 'اتحفظ التعديل' : 'اتضاف البند'); router();
      } catch (e) { toast(e.message, true); }
    };
  };
  const nb = document.getElementById('wNew'); if (nb) nb.onclick = () => openForm(null);
  document.querySelectorAll('[data-edit]').forEach((b) => { b.onclick = () => openForm((works || []).find((x) => String(x.id) === b.dataset.edit)); });
};

// v1020: اعتماد مستخلص مقاول الباطن (بيعمل القيد) وطباعته
window.approveSubClaim = async (id) => {
  if (!await appConfirm('اعتماد المستخلص؟ هيتعمل القيد ويدخل تكلفة على المشروع.')) return;
  try { const r = await api('/api/acc/subclaims/' + id + '/approve', 'POST', {}); toast('اتعتمد' + (r && r.journal ? ' — قيد ' + r.journal : '')); router(); }
  catch (e) { toast(e.message, true); }
};
window.printSubClaim = async (id) => {
  let d = null;
  try { d = await api('/api/acc/subclaims/' + id); } catch (e) { return toast(e.message, true); }
  const n2 = (x) => Number(x || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const st = state.settings || {};
  const co = st.company_name || '';
  const rows = (d.lines || []).map((l, i) => `<tr><td>${i + 1}</td><td>${esc(l.code || '')}</td><td>${esc(l.name || l.description || '')}</td><td>${esc(l.unit || '')}</td><td class="n">${n2(l.qty)}</td><td class="n">${n2(l.price)}</td><td class="n">${n2(l.amount)}</td></tr>`).join('');
  const html = `<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>مستخلص مقاول باطن ${esc(d.number || '')}</title>
  <style>body{font-family:Tahoma,Arial,sans-serif;padding:18px;color:#0d3b3f}h1{font-size:19px;margin:0 0 4px}h2{font-size:15px;margin:14px 0 6px}
  table{width:100%;border-collapse:collapse;font-size:12.5px}th,td{border:1px solid #cfdedb;padding:6px 8px}th{background:#0d5c63;color:#fff}
  .n{text-align:left;font-variant-numeric:tabular-nums}.meta{display:flex;gap:18px;flex-wrap:wrap;font-size:13px;margin:6px 0 12px}
  .tot{margin-top:10px;font-size:13.5px}.tot div{display:flex;justify-content:space-between;max-width:340px;padding:3px 0}
  .tot .grand{border-top:1px solid #cfdedb;font-weight:700;margin-top:4px;padding-top:6px}</style></head><body>
  <h1>${esc(co)}</h1><div style="font-size:12.5px;color:#5c7b80">مستخلص مقاول باطن</div>
  <div class="meta"><div><b>الرقم:</b> ${esc(d.number || '')}</div><div><b>التاريخ:</b> ${esc(pjDate(d.date))}</div>
  <div><b>المشروع:</b> ${esc(d.project_name || '')}</div><div><b>المقاول:</b> ${esc(d.party_name || '')}</div>
  <div><b>الحالة:</b> ${esc(d.status === 'draft' ? 'مسودة' : d.status === 'void' ? 'ملغي' : 'معتمد')}</div></div>
  <table><thead><tr><th style="width:34px">م</th><th style="width:70px">الكود</th><th>البند</th><th style="width:60px">الوحدة</th><th style="width:80px">الكمية</th><th style="width:90px">السعر</th><th style="width:100px">القيمة</th></tr></thead><tbody>${rows}</tbody></table>
  <div class="tot">
    <div><span>قيمة الأعمال</span><span>${n2(d.gross_amount)}</span></div>
    <div><span>غرامات</span><span>${n2(d.penalties)}</span></div>
    <div><span>محتجز (${n2(d.retention_pct)}%)</span><span>${n2(d.retention_amount)}</span></div>
    <div><span>استقطاع دفعة مقدمة (${n2(d.advance_pct)}%)</span><span>${n2(d.advance_amount)}</span></div>
    <div><span>ضريبة (${n2(d.vat_pct)}%)</span><span>${n2(d.vat_amount)}</span></div>
    <div class="grand"><span>الصافي المستحق</span><span>${n2(d.net_amount)}</span></div>
  </div>
  <p style="margin-top:26px;font-size:12.5px;display:flex;gap:60px"><span>أعدّه ..............</span><span>راجعه ..............</span><span>اعتمده ..............</span></p>
  <script>window.onload=function(){window.print();}<\/script></body></html>`;
  // v1021: الطباعة جوه التطبيق (بدون نافذة منبثقة) — المتصفحات بتمنع النوافذ المنبثقة
  const old = document.getElementById('subPrint');
  if (old) old.remove();
  const box = document.createElement('div');
  box.id = 'subPrint';
  box.style.cssText = 'position:fixed;inset:0;background:#fff;z-index:99999;overflow:auto;padding:16px';
  const body = html.replace(/^[\s\S]*?<body>/, '').replace(/<script[\s\S]*?<\/script>/, '').replace(/<\/body>[\s\S]*$/, '');
  box.innerHTML = `<div style="display:flex;gap:8px;justify-content:flex-start;margin-bottom:10px" class="no-print"><button id="subPrintGo" class="sm">طباعة</button><button id="subPrintX" class="sm ghost">إغلاق</button></div>` + body;
  document.body.appendChild(box);
  const go = document.getElementById('subPrintGo'), xx = document.getElementById('subPrintX');
  if (go) go.onclick = () => window.print();
  if (xx) xx.onclick = () => box.remove();
};

// v1016: بحث جدول الكميات — تفويض حدث عام (يشتغل مهما كان وقت رسم الجدول)
document.addEventListener('input', (e) => {
  const el = e.target;
  if (!el || el.id !== 'boqSearch') return;
  const q = String(el.value || '').trim().toLowerCase();
  document.querySelectorAll('#boqBody tr').forEach((tr) => {
    const sel = tr.querySelector('.bqW');
    const selTxt = sel && sel.selectedOptions && sel.selectedOptions[0] ? sel.selectedOptions[0].textContent : '';
    const txt = ((tr.querySelector('.bqCode') || {}).textContent || '') + ' ' + selTxt + ' ' + ((tr.querySelector('.bqN') || {}).value || '') + ' ' + (tr.innerText || '');
    tr.style.display = (!q || txt.toLowerCase().includes(q)) ? '' : 'none';
  });
});
