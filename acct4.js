// acct4.js — الأرصدة الافتتاحية: شاشة لكل مديول (حفظ بس) + القيد الافتتاحي المركزي
// القاعدة: كل مديول بيسجّل سطوره ويحفظ؛ مفيش توليد قيد من أي شاشة مديول. القيد الواحد بيتولد من «القيد الافتتاحي المركزي» بالزرار.
const OB = { central: null, banks: null, chq: { R: null, P: null }, chqP: { R: [], P: [] }, parties: {}, stock: null, assets: null };
const obNum = (v) => { const n = Number(v); return isFinite(n) ? Math.round(n * 100) / 100 : 0; };
const obInp = (id, v, attrs = '') => `<input id="${id}" type="number" step="0.01" inputmode="decimal" value="${v || ''}" ${attrs} style="width:100%;padding:4px 5px;font-size:12px">`;

// ===================== 1) القيد الافتتاحي المركزي =====================
function obCentralBar(d) {
  const diff = obNum(d.total_debit - d.total_credit), ok = Math.abs(diff) < 0.005, empty = !d.total_debit && !d.total_credit;
  return `<div class="kpis small">
    <div class="kpi"><div class="kn">${n2(d.total_debit)}</div><div class="kl">إجمالي المدين</div></div>
    <div class="kpi"><div class="kn">${n2(d.total_credit)}</div><div class="kl">إجمالي الدائن</div></div>
    <div class="kpi"><div class="kn">${n2(diff)}</div><div class="kl">الفرق</div></div></div>
    <p style="margin:4px 0 0;font-weight:700;color:${empty ? '#6b7280' : ok ? '#0a6b2d' : '#b3261e'}">${empty ? 'لا توجد أرصدة افتتاحية مدخلة' : ok ? '✔ متوازن — الترحيل متاح' : '✗ الفرق ' + n2(Math.abs(diff)) + ' — يُضبط من شاشات المديولات، وما لا مديول له من «أرصدة افتتاحية على كل الحسابات». هذه الشاشة للعرض والترحيل فقط'}</p>`;
}
function obCentralRows() {
  const d = OB.central; if (!d) return;
  const body = document.getElementById('obc-body'); if (!body) return;
  const q = (document.getElementById('obc-q') || {}).value || '';
  const qq = String(q).trim().toLowerCase();
  const all = [...d.modules.map((r) => ({ ...r, manual: false })), ...d.manual.map((r) => ({ ...r, manual: true }))];
  const list = all.filter((r) => !qq || String(r.code).includes(qq) || String(r.name).toLowerCase().includes(qq));
  body.innerHTML = list.length ? list.map((r) => `<tr>
      <td data-l="الكود" class="num">${esc(r.code)}</td><td data-l="الحساب">${esc(r.name)}</td>
      <td data-l="مدين" class="num">${r.debit ? n2(r.debit) : ''}</td>
      <td data-l="دائن" class="num">${r.credit ? n2(r.credit) : ''}</td>
      <td data-l="البيان" class="muted" style="font-size:12px">${esc((r.memos || []).join(' · '))}</td>
      <td data-l="المصدر"><span class="chip" style="background:${r.manual ? '#e6f2f2;color:#0a464b' : '#eef2fb;color:#2f5bb7'}">${esc(r.manual ? 'من شاشة الأرصدة الافتتاحية' : r.module)}</span></td>
    </tr>`).join('') : '<tr><td colspan="6" class="muted">لا توجد سطور. سجّل أرصدة المديولات من شاشاتها، والباقي من «أرصدة افتتاحية على كل الحسابات».</td></tr>';
  const bar = document.getElementById('obc-bar'); if (bar) bar.innerHTML = obCentralBar(d);
  const post = document.getElementById('obc-post');
  if (post) { const ok = d.balanced && (d.total_debit || d.total_credit); post.disabled = !ok; post.style.opacity = ok ? '' : '.45'; post.style.cursor = ok ? '' : 'not-allowed'; }
}
window.obCentralSet = (aid, side, v) => {
  const d = OB.central; if (!d) return;
  let r = d.manual.find((x) => x.account_id === aid);
  if (!r) { r = { account_id: aid, code: '', name: '', module: 'سطور يدوية', debit: 0, credit: 0, memos: [] }; d.manual.push(r); }
  const n = Math.max(0, obNum(v));
  if (side === 'D') { r.debit = n; if (n) { r.credit = 0; const el = document.getElementById('obc-c-' + aid); if (el) el.value = ''; } }
  else { r.credit = n; if (n) { r.debit = 0; const el = document.getElementById('obc-d-' + aid); if (el) el.value = ''; } }
  d.total_debit = obNum(d.modules.reduce((t, x) => t + x.debit, 0) + d.manual.reduce((t, x) => t + x.debit, 0));
  d.total_credit = obNum(d.modules.reduce((t, x) => t + x.credit, 0) + d.manual.reduce((t, x) => t + x.credit, 0));
  d.difference = obNum(d.total_debit - d.total_credit); d.balanced = Math.abs(d.difference) < 0.005;
  const bar = document.getElementById('obc-bar'); if (bar) bar.innerHTML = obCentralBar(d);
  const post = document.getElementById('obc-post'); if (post) { const ok = d.balanced && (d.total_debit || d.total_credit); post.disabled = !ok; post.style.opacity = ok ? '' : '.45'; }
};
window.obCentralDel = (aid) => { const d = OB.central; if (!d) return; d.manual = d.manual.filter((x) => x.account_id !== aid); obCentralRows(); };
function obManualRows() {
  const d = OB.central; if (!d) return [];
  return d.manual.filter((r) => r.debit || r.credit).map((r) => ({ account_id: r.account_id, side: r.credit ? 'C' : 'D', amount: r.credit || r.debit, memo: (r.memos || [])[0] || '' }));
}
window.obCentralSave = async () => {
  try { toast('بيتحفظ...'); const d = await api('/api/acc/ob/central/save', 'POST', { manual: obManualRows() }); OB.central = d; VIEWS.acc_ob_central(); toast('اتحفظ'); } catch (e) { toast(e.message || 'خطأ', true); }
};
window.obCentralPost = async () => {
  const d = OB.central; if (!d) return;
  if (!d.balanced) return toast('الفرق لازم يكون صفر قبل الترحيل', true);
  if (!await appConfirm('ترحيل القيد الافتتاحي؟ سيُحدَّث القيد المجمع في مكانه (لا قيد جديد)، وبعد الترحيل يحتاج أي تعديل في موديول إلى ترحيل آخر.')) return;
  const dateEl = document.getElementById('obc-date'), date = (dateEl && dateEl.value) || '';
  try { const r = await api('/api/acc/ob/central/post', 'POST', { date, manual: obManualRows() }); OB.central = r.central; VIEWS.acc_ob_central(); toast('اترحّل ✓ ' + (r.journal || '')); } catch (e) { toast(e.message || 'خطأ', true); }
};
function obCentralRecalc() {
  const d = OB.central; if (!d) return;
  d.total_debit = obNum(d.modules.reduce((t, x) => t + x.debit, 0) + d.manual.reduce((t, x) => t + x.debit, 0));
  d.total_credit = obNum(d.modules.reduce((t, x) => t + x.credit, 0) + d.manual.reduce((t, x) => t + x.credit, 0));
  d.difference = obNum(d.total_debit - d.total_credit); d.balanced = Math.abs(d.difference) < 0.005;
}
window.obCentralAddLine = async (preset) => {
  const d = OB.central; const accs = (d && d.accounts) || [];
  const p = preset || {};
  const cur = p.account_id ? (d.manual || []).find((x) => x.account_id === Number(p.account_id)) : null;
  const selId = Number(p.account_id) || (cur ? cur.account_id : (accs[0] && accs[0].id));
  const side = p.side || (cur ? (cur.credit ? 'C' : 'D') : 'C');
  const amt = p.amount != null ? p.amount : (cur ? (cur.credit || cur.debit || 0) : 0);
  const bg = modal(p.title || 'سطر يدوي في القيد الافتتاحي', `<form id="obcForm">
    <label class="f">الحساب<select name="account_id" required>${accs.map((a) => `<option value="${a.id}"${a.id === selId ? ' selected' : ''}>${esc(a.code)} — ${esc(a.full_name || a.name)}</option>`).join('')}</select></label>
    <label class="f">النوع<select name="side"><option value="C"${side === 'C' ? ' selected' : ''}>دائن</option><option value="D"${side === 'D' ? ' selected' : ''}>مدين</option></select></label>
    <label class="f">المبلغ<input name="amount" type="number" step="0.01" min="0.01" required value="${amt || ''}"></label>
    <label class="f">البيان<input name="memo" value="${esc(p.memo || (cur && (cur.memos || [])[0]) || '')}"></label>
    ${p.hint ? `<p class="muted" style="font-size:12.5px;margin:2px 0 0">${p.hint}</p>` : ''}
    <div class="actions"><button type="submit">إضافة</button><button type="button" class="ghost" onclick="this.closest('.modal-bg').remove()">إلغاء</button></div></form>`);
  bg.querySelector('#obcForm').onsubmit = (ev) => {
    ev.preventDefault(); const fd = new FormData(ev.target);
    const aid = Number(fd.get('account_id')), amt2 = obNum(fd.get('amount')), sd = fd.get('side');
    const a = accs.find((x) => x.id === aid); if (!a) return;
    const row = { account_id: aid, code: a.code, name: a.name, module: 'سطور يدوية', debit: sd === 'D' ? amt2 : 0, credit: sd === 'C' ? amt2 : 0, memos: [String(fd.get('memo') || '')] };
    const i = (d.manual || []).findIndex((x) => x.account_id === aid);
    if (i >= 0) d.manual[i] = row; else d.manual.push(row);
    obCentralRecalc();
    bg.remove(); obCentralRows();
  };
};
window.obCentralAddCapital = () => {
  const d = OB.central; if (!d) return;
  const accs = d.accounts || [];
  const cap = accs.find((a) => a.system_key === 'capital') || accs.find((a) => String(a.code).startsWith('31')) || accs[0];
  if (!cap) return toast('لا يوجد حساب رأس مال في شجرة الحسابات', true);
  const diff = obNum(d.total_debit - d.total_credit);
  const cur = (d.manual || []).find((x) => x.account_id === cap.id);
  window.obCentralAddLine({
    account_id: cap.id,
    side: cur ? (cur.credit ? 'C' : 'D') : (diff > 0 ? 'C' : 'D'),
    amount: cur ? (cur.credit || cur.debit || 0) : 0,
    memo: 'رأس المال — الفرق',
    title: 'سطر رأس المال (الفرق)',
    hint: Math.abs(diff) < 0.005 ? 'القيد متوازن بالفعل. اكتب مبلغ رأس المال لو عايز تسجله.' : 'الفرق الحالي ' + n2(Math.abs(diff)) + ' جنيه، والجانب الناقص هو ' + (diff > 0 ? 'الدائن (حقوق ملكية)' : 'المدين') + '. اكتب مبلغ رأس المال بنفسك — لا يوجد رقم بيتحسب تلقائي.',
  });
};
VIEWS.acc_ob_central = async () => {
  const d = await api('/api/acc/ob/central'); OB.central = d;
  const diff = obNum(d.total_debit - d.total_credit);
  const obYear = d.journal ? String(d.journal.date).slice(0, 4) : String(new Date().getFullYear());
  const obDateVal = (d.opening_date && /^\d{4}-\d{2}-\d{2}$/.test(d.opening_date)) ? d.opening_date : (d.journal ? String(d.journal.date) : obYear + '-01-01');
  const obDateWarn = d.journal && d.opening_date && String(d.journal.date) !== String(d.opening_date)
    ? `<p style="margin:4px 0 0;color:#b3261e;font-weight:700">القيد مرحّل بتاريخ ${esc(d.journal.date)} وبداية دفاترك ${esc(d.opening_date)} — صحّح التاريخ في الخانة قبل الترحيل.</p>` : '';
  const jinfo = d.journal ? `القيد الحالي ${esc(d.journal.number)} بتاريخ ${esc(d.journal.date)}${d.stale ? ' — <b style="color:#b3261e">فيه تعديلات في الموديولات غير مرحّلة، اضغط «ترحيل القيد»</b>' : ' — مرحّل ومطابق'}` : 'لا يوجد قيد افتتاحي مرحّل';
  render('acc_ob_central', `<div class="card">
    <h2>القيد الافتتاحي المركزي</h2>
    <p class="muted">قيد واحد بيتولد من مصادر الأرصدة نفسها، والشاشة دي بتعرضه وترحّله بس — لا توجد كتابة سطور هنا. كل رقم مصدره مكان واحد: أرصدة المديولات من شاشاتها، والحسابات اللي ملهاش مديول (مصروفات مقدمة، مستحقة، دفعات مقدمة، جاري الشركاء، غير الملموسة، رأس المال) من شاشة «أرصدة افتتاحية على كل الحسابات».</p>
    <div class="row no-print" style="gap:8px;flex-wrap:wrap;align-items:flex-end">
      <label class="f">السنة المالية<input id="obc-year" value="${obYear}" style="max-width:100px"></label>
      <label class="f">تاريخ القيد (قابل للتعديل)<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(d.journal ? esc(d.journal.date) : obYear + '-01-01')}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" id="obc-date" value="${esc(obDateVal)}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
      <label class="f">بحث بالكود أو الاسم<input id="obc-q" placeholder="بحث" oninput="obCentralRows()"></label>
    </div>
    ${obDateWarn}
    <div class="row no-print" style="gap:8px;flex-wrap:wrap;margin:8px 0 10px">
      <button id="obc-post" onclick="obCentralPost()">ترحيل القيد</button>
      <button class="secondary" onclick="window.print()">طباعة</button>
    </div>
    <div id="obc-bar" style="position:sticky;top:0;background:#fff;padding:6px 0;z-index:2">${obCentralBar(d)}</div>
    <div class="table-wrap" style="max-height:62vh;overflow:auto"><table class="grid obt"><thead><tr><th style="width:80px">كود الحساب</th><th>اسم الحساب</th><th class="num" style="width:130px">مدين</th><th class="num" style="width:130px">دائن</th><th>البيان</th><th style="width:170px">المصدر (المديول)</th></tr></thead><tbody id="obc-body"></tbody></table></div>
    <p class="muted" style="margin-top:8px">${jinfo}</p>
    <p class="muted" style="font-size:12.5px">سطور المديولات بتتعدل من شاشاتها (أوراق القبض، أوراق الدفع، العملاء، الموردين، المخزون، الأصول الثابتة، البنوك والخزائن). الترحيل بيقرأ المصادر من جديد؛ ولو القيد مرحّل، الترحيل التاني بيحدّث نفس القيد بنفس رقمه — مش بيولّد قيد تاني.</p>
  </div>`);
  obCentralRows();
};

// ===================== «مين دخّل السطر وإمتى» =====================
// بنعرض اللي اتسجل وقت إنشاء السطر بالظبط (اسم المستخدم + التاريخ/الوقت بتوقيت القاهرة).
// السطور القديمة اللي اتسجلت قبل ما الخانات دي توجد: «غير معروف» — مفيش تخمين ومفيش تعبئة رجعية.
function obWhoParts(by, at) {
  const nm = String(by || '').trim();
  let day = '', clock = '';
  const t = String(at || '').trim();
  if (t) {
    const d = new Date(t);
    if (!isNaN(d.getTime())) {
      const f = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
      const o = {}; for (const x of f.formatToParts(d)) o[x.type] = x.value;
      day = `${o.day}/${o.month}/${o.year}`; clock = `${o.hour}:${o.minute}`;
    }
  }
  return { nm: nm || 'غير معروف', known: !!nm, day, clock };
}
window.obWho = (by, at) => {
  const w = obWhoParts(by, at);
  return `<div style="line-height:1.4"><div style="font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"${w.known ? '' : ' class="muted"'}>${esc(w.nm)}</div>${w.day ? `<div class="muted" dir="ltr" style="font-size:10px;white-space:nowrap;unicode-bidi:isolate;text-align:right">${esc(w.day)} ${esc(w.clock)}</div>` : ''}</div>`;
};
// نفس السطر بشكل مختصر تحت اسم الأصل في قائمة الأصول
window.obWhoLine = (by, at) => { const w = obWhoParts(by, at); return `<div class="muted" style="font-size:10px;line-height:1.4;white-space:nowrap">دخّله: ${esc(w.nm)}${w.day ? ' · <span dir="ltr" style="unicode-bidi:isolate">' + esc(w.day + ' ' + w.clock) + '</span>' : ''}</div>`; };
const OB_WHO_TH = '<th style="white-space:normal;line-height:1.25">مين دخّله / إمتى</th>';
const OB_WHO_COL = '<col style="width:104px">';

// ===================== 2) البنوك والخزائن =====================
function obBanksTotals() {
  const d = OB.banks; if (!d) return;
  let td = 0, tc = 0;
  for (const r of d.rows) { const eg = obNum((r.fx_amount || 0) * (Number(r.rate) > 0 ? Number(r.rate) : 1)); r.amount = eg; if (r.side === 'C') tc = obNum(tc + eg); else td = obNum(td + eg); }
  d.total_debit = td; d.total_credit = tc; d.net = obNum(td - tc);
  const bar = document.getElementById('obb-bar');
  if (bar) bar.innerHTML = `<div class="kpis small"><div class="kpi"><div class="kn">${n2(td)}</div><div class="kl">إجمالي المدين</div></div><div class="kpi"><div class="kn">${n2(tc)}</div><div class="kl">إجمالي الدائن</div></div><div class="kpi accent"><div class="kn">${n2(obNum(td - tc))}</div><div class="kl">الصافي</div></div></div>`;
}
window.obBankSet = (aid, field, v) => { const d = OB.banks; const r = d.rows.find((x) => x.account_id === aid); if (!r) return; if (field === 'fx' || field === 'rate' || field === 'amount') { r.fx_amount = obNum(field === 'amount' ? v : r.fx_amount); if (field === 'fx' || field === 'amount') r.fx_amount = obNum(v); if (field === 'rate') r.rate = Number(v) || 1; const eg = obNum(r.fx_amount * (Number(r.rate) > 0 ? Number(r.rate) : 1)); const el = document.getElementById('obb-eg-' + aid); if (el) el.textContent = n2(eg); } else r[field] = v; obBanksTotals(); };
window.obBankSave = async () => {
  try { toast('بيتحفظ...'); const d = await api('/api/acc/ob/banks/save', 'POST', { rows: OB.banks.rows }); OB.banks = d; VIEWS.acc_ob_banks(); toast('اتحفظ'); } catch (e) { toast(e.message || 'خطأ', true); }
};
const _obBankSet0 = window.obBankSet;
window.obBankSet = (aid, field, v) => {
  _obBankSet0(aid, field, v);
  if (field === 'date') { const r = OB.banks.rows.find((x) => x.account_id === aid); const x = r && r.acct_cur && obRateOn(r.acct_cur, v); if (x) { r.rate = x; const el = document.getElementById('obb-rate-' + aid); if (el) el.value = x; _obBankSet0(aid, 'rate', x); } }
};
const obRateOn = (cur, date) => { const rs = ((OB.fxr && OB.fxr.rates) || []).filter((r) => r.from_cur === cur && r.start_date <= (date || '9999')).sort((a, b) => (a.start_date < b.start_date ? 1 : -1)); return rs[0] ? Number(rs[0].rate) : null; };
VIEWS.acc_ob_banks = async () => {
  const [d, tr, fxr] = await Promise.all([api('/api/acc/ob/banks'), api('/api/acc/treasury'), api('/api/acc/fxrates')]); OB.banks = d; OB.fxr = fxr;
  { const tc = {}; tr.forEach((t) => { tc[t.id] = t.currency; }); const td = fxr.today || todayStr();
    for (const r of d.rows) { const c = tc[r.account_id]; if (c && c !== 'EGP') { r.acct_cur = c; r.currency = c; if (!(Number(r.rate) > 1)) { const x = obRateOn(c, r.date || td); if (x) r.rate = x; } } } }
  const KIND = { bank: 'بنك', cash: 'خزينة', wallet: 'محفظة' };
  const rows = d.rows.map((r) => `<tr>
    <td data-l="الحساب"><b>${esc(r.name)}</b><div class="muted" style="font-size:11px;line-height:1.5">${KIND[r.kind] || ''}${r.acc_no ? ' · ' + esc(r.acc_no) : ''}${r.branch ? ' · ' + esc(r.branch) : ''}</div></td>
    <td data-l="كود الحساب" class="mono">${esc(r.code)}</td>
    <td data-l="القيمة">${obInp('obb-fx-' + r.account_id, r.fx_amount || r.amount, `oninput="obBankSet(${r.account_id},'fx',this.value)"`)}</td>
    <td data-l="مدين/دائن"><select onchange="obBankSet(${r.account_id},'side',this.value)" style="padding:4px 2px;font-size:12px;width:100%"><option value="D" ${r.side !== 'C' ? 'selected' : ''}>مدين</option><option value="C" ${r.side === 'C' ? 'selected' : ''}>دائن</option></select></td>
    <td data-l="التاريخ"><span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(esc(r.date || ''))}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" onchange="obBankSet(${r.account_id},'date',this.value)" value="${esc(r.date || '')}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></td>
    <td data-l="العملة"><select ${r.acct_cur ? 'disabled' : ''} onchange="obBankSet(${r.account_id},'currency',this.value)" style="padding:4px 2px;font-size:12px;width:100%"><option ${r.currency === 'EGP' ? 'selected' : ''}>EGP</option><option ${r.currency === 'USD' ? 'selected' : ''}>USD</option><option ${r.currency === 'EUR' ? 'selected' : ''}>EUR</option><option ${r.currency === 'SAR' ? 'selected' : ''}>SAR</option></select></td>
    <td data-l="سعر الصرف">${obInp('obb-rate-' + r.account_id, r.rate, `oninput="obBankSet(${r.account_id},'rate',this.value)" style="width:100%"`)}</td>
    <td data-l="المقابل بالجنيه" class="num" id="obb-eg-${r.account_id}">${n2(r.amount)}</td>
    <td data-l="البيان"><input value="${esc(r.memo || '')}" onchange="obBankSet(${r.account_id},'memo',this.value)" placeholder="البيان"></td>
    <td data-l="مين دخّله / إمتى">${obWho(r.created_by, r.created_at)}</td></tr>`).join('');
  render('acc_ob_banks', `<div class="card">
    <h2>أرصدة افتتاحية — البنوك والخزائن</h2>
    
    <div class="row no-print" style="gap:8px;margin-bottom:10px"><button onclick="obBankSave()">حفظ الأرصدة</button><button class="secondary" onclick="VIEWS.acc_ob_banks()">تحديث</button><button class="secondary" onclick="window.print()">طباعة</button></div>
    <div id="obb-bar" style="position:sticky;top:0;background:#fff;padding:6px 0;z-index:2"></div>
    <div class="table-wrap" style="overflow-x:auto"><table class="grid obt" style="table-layout:fixed;width:100%;font-size:12px"><colgroup><col style="width:140px"><col style="width:70px"><col style="width:130px"><col style="width:74px"><col style="width:140px"><col style="width:76px"><col style="width:124px"><col style="width:130px"><col>${OB_WHO_COL}</colgroup><thead><tr><th>البنك / الخزينة</th><th>كود الحساب</th><th class="num">القيمة</th><th>مدين/دائن</th><th>التاريخ</th><th>العملة</th><th class="num">سعر الصرف</th><th class="num">المقابل بالجنيه</th><th>البيان</th>${OB_WHO_TH}</tr></thead><tbody>${rows || '<tr><td colspan="10" class="muted">لا يوجد حسابات بنوك أو خزائن في الشجرة.</td></tr>'}</tbody></table></div>
  </div>`);
  obBanksTotals();
};

// ===================== 3) أوراق القبض وأوراق الدفع =====================
function obChqTotals(side) {
  const d = OB.chq[side]; if (!d) return;
  let ta = 0, tp = 0;
  for (const r of d.rows) { r.amount = obNum(r.amount); r.paid = Math.min(obNum(r.paid), r.amount); r.remaining = obNum(r.amount - r.paid); ta = obNum(ta + r.amount); tp = obNum(tp + r.paid); }
  const bar = document.getElementById('obchq-bar');
  if (bar) bar.innerHTML = `<div class="kpis small"><div class="kpi"><div class="kn">${n2(ta)}</div><div class="kl">إجمالي القيمة</div></div><div class="kpi"><div class="kn">${n2(tp)}</div><div class="kl">المدفوع</div></div><div class="kpi accent"><div class="kn">${n2(obNum(ta - tp))}</div><div class="kl">المتبقي (الذي يدخل القيد)</div></div></div>`;
}
window.obChqSet = (side, i, field, v) => { const d = OB.chq[side]; const r = d.rows[i]; if (!r) return; r[field] = field === 'party_id' ? Number(v) : v; if (field === 'amount' || field === 'paid') { const el = document.getElementById('obchq-rem-' + side + '-' + i); if (el) el.textContent = n2(obNum(obNum(r.amount) - Math.min(obNum(r.paid), obNum(r.amount)))); } obChqTotals(side); };
// إضافة/حذف سطر بتعيد الرسم من نفس الحالة المحلية — ممنوع نعمل fetch هنا وإلا السطر الجديد يتمسح
window.obChqAdd = (side) => { const d = OB.chq[side]; if (!d) return; d.rows.push({ party_id: null, cheque_no: '', bank: '', due: '', amount: 0, paid: 0, note: '' }); obChqRender(side); };
window.obChqDel = (side, i) => { const d = OB.chq[side]; if (!d) return; d.rows.splice(i, 1); obChqRender(side); };
window.obChqSave = async (side) => {
  try { toast('بيتحفظ...'); const d = await api('/api/acc/ob/cheques/save', 'POST', { side, rows: OB.chq[side].rows }); OB.chq[side] = d; VIEWS[side === 'R' ? 'acc_ob_cheques' : 'acc_ob_chequepay'](); toast('اتحفظ'); } catch (e) { toast(e.message || 'خطأ', true); }
};
async function obChqView(side, key) {
  const [d, parties] = await Promise.all([api('/api/acc/ob/cheques?side=' + side), api('/api/acc/parties?kind=' + (side === 'R' ? 'customer' : 'supplier'))]);
  OB.chq[side] = d;
  OB.chqP[side] = Array.isArray(parties) ? parties : parties.items || [];
  obChqRender(side);
}
function obChqRender(side) {
  const d = OB.chq[side]; if (!d) return;
  const key = side === 'R' ? 'acc_ob_cheques' : 'acc_ob_chequepay';
  const plist = OB.chqP[side] || [];
  const isR = side === 'R';
  const rows = d.rows.map((r, i) => `<tr>
    <td data-l="النوع"><span class="chip" style="background:${isR ? '#eaf7f1;color:#0f9d6b' : '#fbeae8;color:#c0392b'}" title="${isR ? 'مستلم من عميل' : 'صادر لمورد'}">${isR ? 'مستلم' : 'صادر'}</span></td>
    <td data-l="الجهة"><select onchange="obChqSet('${side}',${i},'party_id',this.value)" style="width:100%"><option value="">— اختر ${isR ? 'العميل' : 'المورد'} —</option>${plist.map((p) => `<option value="${p.id}" ${Number(p.id) === Number(r.party_id) ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></td>
    <td data-l="رقم الشيك"><input value="${esc(r.cheque_no || '')}" onchange="obChqSet('${side}',${i},'cheque_no',this.value)" style="width:100%"></td>
    <td data-l="الاستحقاق"><span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(esc(r.due || ''))}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" onchange="obChqSet('${side}',${i},'due',this.value)" value="${esc(r.due || '')}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></td>
    <td data-l="القيمة">${obInp('obchq-a-' + side + i, r.amount, `oninput="obChqSet('${side}',${i},'amount',this.value)"`)}</td>
    <td data-l="المدفوع">${obInp('obchq-p-' + side + i, r.paid, `oninput="obChqSet('${side}',${i},'paid',this.value)"`)}</td>
    <td data-l="المتبقي" class="num" id="obchq-rem-${side}-${i}">${n2(r.remaining)}</td>
    <td data-l="البنك"><input value="${esc(r.bank || '')}" onchange="obChqSet('${side}',${i},'bank',this.value)" style="width:100%"></td>
    <td data-l="البيان"><input value="${esc(r.note || '')}" onchange="obChqSet('${side}',${i},'note',this.value)"></td>
    <td data-l="مين دخّله / إمتى">${obWho(r.created_by, r.created_at)}</td>
    <td class="ob-act"><span class="row-del" style="color:#b3261e;cursor:pointer" onclick="obChqDel('${side}',${i})">حذف</span></td></tr>`).join('');
  render(key, `<div class="card">
    <h2>أرصدة افتتاحية — ${isR ? 'أوراق القبض' : 'أوراق الدفع'}</h2>
    <p class="muted">${isR ? 'الشيكات المستلمة التي كانت عند الشركة في تاريخ بداية الدفاتر. القيمة والمدفوع منفصلان، والذي يدخل القيد الافتتاحي هو <b>المتبقي</b> (القيمة − المدفوع)؛ أما الجزء المحصّل أصلًا فيُسجل في شاشة البنوك والخزائن.' : 'الشيكات الصادرة للموردين. القيمة والمدفوع منفصلان، والذي يدخل القيد هو المتبقي.'} الحفظ بس — القيد بيتولد من «القيد الافتتاحي المركزي».</p>
    <div class="row no-print" style="gap:8px;margin-bottom:10px"><button class="secondary" onclick="obChqAdd('${side}')">+ إضافة سطر</button><button onclick="obChqSave('${side}')">حفظ الأرصدة</button><button class="secondary" onclick="VIEWS.${key}()">تحديث</button><button class="secondary" onclick="window.print()">طباعة</button></div>
    ${d.locked ? '<p style="color:#b3261e;font-weight:700">فيه شيك اتسجل عليه إيداع/تحصيل/سداد — التعديل مقفول لحد ما ترجّعه من شاشة أوراق القبض.</p>' : ''}
    <div id="obchq-bar" style="position:sticky;top:0;background:#fff;padding:6px 0;z-index:2"></div>
    <div class="table-wrap" style="overflow-x:auto"><table class="grid obt" style="table-layout:fixed;width:100%;font-size:12px"><colgroup><col style="width:60px"><col style="width:156px"><col style="width:84px"><col style="width:142px"><col style="width:96px"><col style="width:96px"><col style="width:96px"><col style="width:98px"><col>${OB_WHO_COL}<col style="width:44px"></colgroup><thead><tr><th>النوع</th><th>${isR ? 'الجهة (عميل مسجّل)' : 'الجهة (مورد مسجّل)'}</th><th>رقم الشيك</th><th>تاريخ الاستحقاق</th><th class="num">القيمة</th><th class="num">المدفوع</th><th class="num">المتبقي</th><th>البنك</th><th>البيان</th>${OB_WHO_TH}<th>حذف</th></tr></thead><tbody>${rows || '<tr><td colspan="11" class="muted">لا توجد سطور. اضغط «+ إضافة سطر».</td></tr>'}</tbody></table></div>
  </div>`);
  obChqTotals(side);
}
VIEWS.acc_ob_cheques = async () => obChqView('R', 'acc_ob_cheques');
VIEWS.acc_ob_chequepay = async () => obChqView('P', 'acc_ob_chequepay');

// ===================== 4) العملاء والموردين =====================
const obPEgp = (r) => { const cur = String(r.currency || 'EGP').toUpperCase(); const amt = obNum(Math.abs(obNum(r.amount))); if (cur === 'EGP') return obNum(amt); const rt = Number(r.rate) > 0 ? Number(r.rate) : 0; return obNum(amt * rt); };
const obPRateOn = (cur, date) => { const rs = ((OB.fxr && OB.fxr.rates) || []).filter((x) => String(x.from_cur).toUpperCase() === String(cur).toUpperCase() && x.start_date <= (date || '9999')).sort((a, b) => (a.start_date < b.start_date ? 1 : -1)); return rs[0] ? Number(rs[0].rate) : null; };
function obPartyTotals(kind) {
  const d = OB.parties[kind]; if (!d) return;
  let td = 0, tc = 0;
  for (const r of d.rows) { r.amount = obNum(Math.abs(obNum(r.amount))); const eg = obPEgp(r); if (r.side === 'C') tc = obNum(tc + eg); else td = obNum(td + eg); }
  d.total_debit = td; d.total_credit = tc; d.net = obNum(td - tc);
  const lbl = d.net > 0 ? ' (مدين)' : d.net < 0 ? ' (دائن)' : '';
  const bar = document.getElementById('obp-bar');
  if (bar) bar.innerHTML = `<div class="kpis small">
    <div class="kpi"><div class="kn">${n2(td)}</div><div class="kl">إجمالي المدين (بالجنيه)</div></div>
    <div class="kpi"><div class="kn">${n2(tc)}</div><div class="kl">إجمالي الدائن (بالجنيه)</div></div>
    <div class="kpi accent"><div class="kn">${n2(Math.abs(d.net))}</div><div class="kl">الصافي${lbl}</div></div></div>`;
}
window.obPartySet = (kind, pid, field, v) => {
  const d = OB.parties[kind]; if (!d) return;
  const r = d.rows.find((x) => x.party_id === pid); if (!r) return;
  if (field === 'side') r.side = v === 'C' ? 'C' : 'D';
  else if (field === 'currency') {
    r.currency = String(v || 'EGP').toUpperCase();
    if (r.currency === 'EGP') r.rate = 1;
    else if (!(Number(r.rate) > 1)) { const x = obPRateOn(r.currency, todayStr()); if (x) r.rate = x; }
    const ri = document.getElementById('obp-rate-' + kind + pid); if (ri) ri.value = r.currency === 'EGP' ? 1 : (r.rate || '');
  } else if (field === 'rate') r.rate = Number(v) || 0;
  else { r.amount = obNum(Math.abs(obNum(v))); const el = document.getElementById('obp-' + kind + pid); if (el && v !== '') el.value = r.amount; }
  const eg = document.getElementById('obp-eg-' + kind + pid); if (eg) eg.textContent = n2(obPEgp(r));
  obPartyTotals(kind);
};
window.obPartySave = async (kind) => { try { toast('بيتحفظ...'); const d = await api('/api/acc/ob/parties/save', 'POST', { kind, rows: OB.parties[kind].rows }); OB.parties[kind] = d; VIEWS[kind === 'customer' ? 'acc_ob_customers' : 'acc_ob_suppliers'](); toast('اتحفظ'); } catch (e) { toast(e.message || 'خطأ', true); } };
async function obPartyView(kind, key) {
  const [d, fxr] = await Promise.all([api('/api/acc/ob/parties?kind=' + kind), api('/api/acc/fxrates').catch(() => ({ rates: [] }))]);
  OB.parties[kind] = d; OB.fxr = fxr;
  const curs = ['EGP'].concat(((fxr && fxr.rates) || []).map((x) => String(x.from_cur).toUpperCase()).filter((x, i, a) => a.indexOf(x) === i && x !== 'EGP'));
  const isC = kind === 'customer';
  const rows = d.rows.map((r) => {
    const cur = String(r.currency || 'EGP').toUpperCase();
    return `<tr>
    <td data-l="الكود" class="mono">${esc(r.code)}</td>
    <td data-l="الاسم">${esc(r.name)}</td>
    <td data-l="مدين/دائن"><select onchange="obPartySet('${kind}',${r.party_id},'side',this.value)" style="padding:4px 2px;font-size:12px;width:100%"><option value="D" ${r.side !== 'C' ? 'selected' : ''}>مدين</option><option value="C" ${r.side === 'C' ? 'selected' : ''}>دائن</option></select></td>
    <td data-l="العملة"><select onchange="obPartySet('${kind}',${r.party_id},'currency',this.value)" style="padding:4px 2px;font-size:12px;width:100%">${curs.map((c) => `<option ${c === cur ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></td>
    <td data-l="الرصيد">${obInp('obp-' + kind + r.party_id, r.amount, `min="0" oninput="obPartySet('${kind}',${r.party_id},'amount',this.value)"`)}</td>
    <td data-l="سعر الصرف">${obInp('obp-rate-' + kind + r.party_id, cur === 'EGP' ? 1 : r.rate, `oninput="obPartySet('${kind}',${r.party_id},'rate',this.value)" style="width:100%"`)}</td>
    <td data-l="المقابل بالجنيه" class="num" id="obp-eg-${kind}-${r.party_id}">${n2(obPEgp(r))}</td>
    <td data-l="مين دخّله / إمتى">${obWho(r.created_by, r.created_at)}</td></tr>`;
  }).join('');
  render(key, `<div class="card">
    <h2>أرصدة افتتاحية — ${isC ? 'العملاء' : 'الموردين'}</h2>
    <p class="delnote">${isC ? 'رصيد كل عميل في تاريخ بداية الدفاتر. الافتراضي <b>مدين</b> (عليه لنا)، ولو رصيده لصالحه اختار <b>دائن</b>.' : 'رصيد كل مورد في تاريخ بداية الدفاتر. الافتراضي <b>دائن</b> (له علينا)، ولو رصيده لصالحنا اختار <b>مدين</b>.'} السطر بياخد عملة كارت ${isC ? 'العميل' : 'المورد'} تلقائيًا، وتقدر تغيّر عملة السطر لوحده من غير ما تتغير عملة الكارت؛ ولو أجنبية اكتب المبلغ بعملته، والسعر بيتجاب من أسعار البنك المركزي وبيتقفل على القيد وقت الترحيل. الأرقام دي هي نفسها اللي في كارت الطرف.</p>
    <div class="row no-print" style="gap:8px;margin-bottom:10px"><button onclick="obPartySave('${kind}')">حفظ الأرصدة</button><button class="secondary" onclick="VIEWS.${key}()">تحديث</button><button class="secondary" onclick="window.print()">طباعة</button></div>
    <div id="obp-bar" style="position:sticky;top:0;background:#fff;padding:6px 0;z-index:2"></div>
    <div class="table-wrap"><table class="grid obt" style="table-layout:fixed;width:100%;font-size:12.5px"><colgroup><col style="width:80px"><col><col style="width:92px"><col style="width:88px"><col style="width:120px"><col style="width:104px"><col style="width:120px">${OB_WHO_COL}</colgroup><thead><tr><th>الكود</th><th>الاسم</th><th>مدين/دائن</th><th>العملة</th><th class="num">الرصيد</th><th class="num">سعر الصرف</th><th class="num">المقابل بالجنيه</th>${OB_WHO_TH}</tr></thead><tbody>${rows || '<tr><td colspan="8" class="muted">لا توجد ' + (isC ? 'عملاء' : 'موردين') + ' مسجلين.</td></tr>'}</tbody></table></div>
  </div>`);
  obPartyTotals(kind);
}
VIEWS.acc_ob_customers = async () => obPartyView('customer', 'acc_ob_customers');
VIEWS.acc_ob_suppliers = async () => obPartyView('supplier', 'acc_ob_suppliers');

// ===================== 5) المخزون =====================
function obStockStats() {
  const d = OB.stock; if (!d) return { total: 0, withQty: 0, noCost: 0, noCostUnits: 0, all: 0 };
  let total = 0, withQty = 0, noCost = 0, noCostUnits = 0;
  for (const r of d.rows) {
    const q = obNum(r.qty), uc = obNum(r.unit_cost);
    total += q * uc;
    if (q > 0) { withQty++; if (!(uc > 0)) { noCost++; noCostUnits += q; } }
  }
  return { total: obNum(total), withQty, noCost, noCostUnits, all: d.rows.length };
}
function obStockTotals() {
  const s = obStockStats();
  const bar = document.getElementById('obs-bar');
  if (bar) bar.innerHTML = `<div class="kpis small"><div class="kpi accent"><div class="kn">${n2(s.total)}</div><div class="kl">قيمة المخزون الافتتاحي بالتكلفة</div></div><div class="kpi"><div class="kn">${s.withQty}</div><div class="kl">أصناف ليها رصيد</div></div><div class="kpi"><div class="kn">${s.noCost}</div><div class="kl">أصناف من غير تكلفة (${n2(s.noCostUnits)} وحدة)</div></div></div>`;
}
window.obStockSet = (iid, field, v) => {
  const d = OB.stock; const r = d.rows.find((x) => x.item_id === iid); if (!r) return;
  r[field] = field === 'warehouse_id' ? Number(v) : v;
  // قيمة الصف لازم تتحدث مع الكمية/التكلفة على طول، مش بعد الحفظ بس
  const vc = document.getElementById('obs-v-' + iid);
  if (vc) vc.textContent = n2(obNum(obNum(r.qty) * obNum(r.unit_cost)));
  const tr = vc ? vc.closest('tr') : null;
  if (tr) tr.classList.toggle('neg', obNum(r.qty) > 0 && !(obNum(r.unit_cost) > 0));
  obStockTotals();
};
window.obStockSave = async () => { try { toast('بيتحفظ...'); const d = await api('/api/acc/ob/stock/save', 'POST', { rows: OB.stock.rows }); OB.stock = d; VIEWS.acc_ob_stock(); toast('اتحفظ'); } catch (e) { toast(e.message || 'خطأ', true); } };
window.obStockFilter = 'qty'; window.obStockQ = '';
window.obStockTab = (f) => { window.obStockFilter = f; obStockRender(); };
window.obStockSearch = (v) => { window.obStockQ = String(v || '').trim(); obStockBody(); };
function obStockRows() {
  const d = OB.stock; if (!d) return [];
  const f = window.obStockFilter || 'qty', q = String(window.obStockQ || '').toLowerCase();
  return d.rows.filter((r) => {
    const qty = obNum(r.qty), uc = obNum(r.unit_cost);
    if (f === 'qty' && !(qty > 0)) return false;
    if (f === 'nocost' && !(qty > 0 && !(uc > 0))) return false;
    if (!q) return true;
    return String(r.name || '').toLowerCase().includes(q) || String(r.code || '').toLowerCase().includes(q);
  });
}
function obStockBody() {
  const d = OB.stock; if (!d) return;
  const list = obStockRows();
  const rows = list.map((r) => {
    const zero = obNum(r.qty) > 0 && !(obNum(r.unit_cost) > 0);
    return `<tr${zero ? ' class="neg"' : ''}><td data-l="الكود" class="mono">${esc(r.code)}</td><td data-l="الصنف">${esc(r.name)}</td>
    <td data-l="الكمية">${obInp('obs-q-' + r.item_id, r.qty, `oninput="obStockSet(${r.item_id},'qty',this.value)"`)}</td>
    <td data-l="تكلفة الوحدة">${obInp('obs-c-' + r.item_id, r.unit_cost, `oninput="obStockSet(${r.item_id},'unit_cost',this.value)"`)}</td>
    <td data-l="القيمة" class="num" id="obs-v-${r.item_id}">${n2(obNum(obNum(r.qty) * obNum(r.unit_cost)))}</td>
    <td data-l="المخزن"><select onchange="obStockSet(${r.item_id},'warehouse_id',this.value)">${(d.warehouses || []).map((w) => `<option value="${w.id}" ${Number(w.id) === Number(r.warehouse_id) ? 'selected' : ''}>${esc(w.name)}</option>`).join('')}</select></td>
    <td data-l="مين دخّله / إمتى">${obWho(r.created_by, r.created_at)}</td></tr>`;
  }).join('');
  const body = document.getElementById('obs-body');
  if (body) body.innerHTML = rows || '<tr><td colspan="7" class="muted">لا توجد أصناف في هذا الفلتر — اضغط «الكل» لترى كل الأصناف وتكتب الكميات.</td></tr>';
  const cnt = document.getElementById('obs-count');
  if (cnt) cnt.textContent = 'معروض ' + list.length;
  obStockTotals();
}
function obStockRender() {
  const st = obStockStats();
  const tab = (k, label, n) => `<button type="button" class="${(window.obStockFilter || 'qty') === k ? '' : 'secondary'} sm" onclick="obStockTab('${k}')">${label} (${n})</button>`;
  const tb = document.getElementById('obs-tabs');
  if (tb) tb.innerHTML = `<div class="row" style="gap:6px;flex-wrap:wrap;align-items:center">${tab('qty', 'الذي له رصيد', st.withQty)}${tab('nocost', 'من غير تكلفة', st.noCost)}${tab('all', 'الكل', st.all)}
    <input type="search" value="${esc(window.obStockQ || '')}" placeholder="دور بالاسم أو الكود" oninput="obStockSearch(this.value)" style="max-width:210px;padding:5px 7px;font-size:12px">
    <span class="muted" id="obs-count">معروض ${obStockRows().length}</span></div>`;
  obStockBody();
}
window.obStockExport = () => { window.open('/api/acc/ob/stock.xlsx', '_blank'); };
window.obStockPick = () => { const el = document.getElementById('obs-file'); if (el) el.click(); };
window.obStockImport = (ev) => {
  const f = ev.target.files && ev.target.files[0]; if (!f) return;
  const msg = document.getElementById('obs-msg');
  if (f.size > 600000) { toast('الملف كبير (أكتر من 600 كيلو). قسّمه.', true); ev.target.value = ''; return; }
  const rd = new FileReader();
  rd.onload = async () => {
    const b64 = String(rd.result).split(',')[1] || '';
    if (msg) msg.innerHTML = '⏳ بيقرأ الملف...';
    try {
      const r = await api('/api/acc/ob/stock/import', 'POST', { data: b64, filename: f.name });
      const byId = new Map(OB.stock.rows.map((x) => [Number(x.item_id), x]));
      let applied = 0;
      for (const x of r.rows || []) { if (x.status !== 'change' || !x.item_id) continue; const t = byId.get(Number(x.item_id)); if (t) { t.unit_cost = x.cost_new; applied++; } }
      const sm = r.summary || {};
      const bad = (r.rows || []).filter((x) => x.status === 'notfound' || x.status === 'error');
      if (msg) msg.innerHTML = `<span class="${applied ? 'pos' : ''}">اتقرأ ${sm.total || 0} صف · اتغيرت تكلفة <b>${applied}</b> صنف · فرق قيمة المخزون <b>${n2(sm.diff || 0)}</b> ج.م</span>
        ${bad.length ? '<br><span class="neg">' + bad.length + ' صف غير مطابق: ' + esc(bad.slice(0, 8).map((x) => (x.code || 'بدون كود') + ' — ' + x.msg).join(' · ')) + (bad.length > 8 ? ' …' : '') + '</span>' : ''}
        <br><span class="muted">الأرقام دي في الشاشة بس. راجعها وبعدها دوس «حفظ الأرصدة».</span>`;
      obStockRender();
      toast(applied ? ('اتغيرت تكلفة ' + applied + ' صنف — راجع ودوس حفظ الأرصدة') : 'لا توجد تغييرات في الملف');
    } catch (e) { if (msg) msg.innerHTML = '<span class="neg">' + esc(e.message || 'خطأ في الملف') + '</span>'; toast(e.message || 'خطأ في الملف', true); }
    ev.target.value = '';
  };
  rd.readAsDataURL(f);
};
VIEWS.acc_ob_stock = async () => {
  const d = await api('/api/acc/ob/stock'); OB.stock = d;
  render('acc_ob_stock', `<div class="card">
    <h2>أرصدة افتتاحية — المخزون</h2>
    <p class="muted">كمية وتكلفة كل صنف في تاريخ بداية الدفاتر. اللي بيتحفظ هو حركة «رصيد افتتاحي» على الصنف (مصدر واحد للمخزون)، والقيمة بتدخل القيد الافتتاحي سطر واحد على حساب المخزون.</p>
    <div class="row no-print" style="gap:8px;margin-bottom:8px;flex-wrap:wrap"><button onclick="obStockSave()">حفظ الأرصدة</button><button class="secondary" onclick="VIEWS.acc_ob_stock()">تحديث</button><button class="secondary" onclick="obStockExport()">تحميل شيت Excel</button><button class="secondary" onclick="obStockPick()">استيراد تكلفة من ملف</button><button class="secondary" onclick="window.print()">طباعة</button>
      <input type="file" id="obs-file" accept=".xlsx,.csv,.txt,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" style="display:none" onchange="obStockImport(event)"></div>
    <div id="obs-bar" style="position:sticky;top:0;background:#fff;padding:6px 0;z-index:2"></div>
    <div id="obs-tabs" class="no-print" style="margin:6px 0 8px"></div>
    <div id="obs-msg" class="muted" style="margin-bottom:8px"></div>
    <div class="table-wrap" style="overflow-x:auto"><table class="grid obt" style="table-layout:fixed;width:100%;font-size:12px"><colgroup><col style="width:84px"><col><col style="width:110px"><col style="width:120px"><col style="width:126px"><col style="width:140px">${OB_WHO_COL}</colgroup><thead><tr><th>الكود</th><th>الصنف</th><th class="num">الكمية</th><th class="num">تكلفة الوحدة</th><th class="num">القيمة</th><th>المخزن</th>${OB_WHO_TH}</tr></thead><tbody id="obs-body"></tbody></table></div>
  </div>`);
  obStockRender();
};

// ===================== 6) الأصول الثابتة =====================
const OB_ASSET_NUM = ['account_id', 'dep_acc', 'accum_acc', 'remaining_months', 'group_id', 'amount', 'open_accum', 'life_months'];
// العمر الكلي (بيتكتب مرة) هو اللي بيتقسم عليه الإهلاك. لو مش مكتوب بنستخدم «المتبقي» زي الأول.
function obAssetLife(r) { const l = obNum(r.life_months); return l > 0 ? l : obNum(r.remaining_months); }
// مجمع الإهلاك لحد الافتتاحي: عدد الشهور من شهر بدء الاستخدام لحد الشهر اللي فيه اليوم اللي قبل تاريخ الافتتاحي
// (شهر بدء الاستخدام محسوب) × الإهلاك الشهري (التكلفة ÷ العمر)، وبحد أقصى التكلفة نفسها.
// عدد شهور الإهلاك = الشهور الكاملة بس. الشهر بيتحسب لما الشهر يبقى داخل المدة من أوله لآخره:
// بداية الاستخدام أول يوم في الشهر، والافتتاحي آخر يوم في الشهر. الشهر الناقص مبيتحسبش لحد ما يخلص.
function obAssetMonths(r, openDate) {
  const use = String(r.date || ''), open = String(openDate || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(use) || !/^\d{4}-\d{2}-\d{2}$/.test(open)) return null;
  const u = new Date(use + 'T00:00:00'), o = new Date(open + 'T00:00:00');
  if (isNaN(u.getTime()) || isNaN(o.getTime()) || o < u) return null;
  let n = 0;
  let cur = new Date(u.getFullYear(), u.getMonth(), 1);
  const stop = new Date(o.getFullYear(), o.getMonth(), 1);
  while (cur <= stop) {
    const first = new Date(cur.getFullYear(), cur.getMonth(), 1);
    const last = new Date(cur.getFullYear(), cur.getMonth() + 1, 0); // آخر يوم في الشهر
    if (u <= first && o >= last) n++;
    cur = new Date(cur.getFullYear(), cur.getMonth() + 1, 1);
  }
  return n;
}
// الإهلاك الشهري = التكلفة ÷ العمر، مقرّب لخانتين. ده الرقم الوحيد اللي بيتضرب في الشهور.
function obAssetMonthly(r) {
  const cost = obNum(r.amount), life = obAssetLife(r);
  if (!(cost > 0) || !(life > 0)) return 0;
  return Math.round((cost / life) * 100) / 100;
}
// العمر المتبقي = العمر الكلي − الشهور اللي عدت من بداية الاستخدام لحد تاريخ الافتتاحي
function obAssetRemCalc(r) {
  const life = obAssetLife(r);
  const months = obAssetMonths(r, (OB.assets && OB.assets.opening_date) || '');
  if (!(life > 0) || months === null) return null;
  return Math.max(0, life - months);
}
// تفصيل الحساب عشان الرقم يبقى مفسّر على الشاشة: الشهر × عدد الشهور = المجمع
function obAssetCalc(r) {
  const monthly = obAssetMonthly(r);
  const months = obAssetMonths(r, (OB.assets && OB.assets.opening_date) || '');
  if (!(monthly > 0) || months === null) return null;
  const accum = Math.round(Math.min(obNum(r.amount), monthly * months) * 100) / 100;
  return { monthly, months, accum };
}
function obAssetAutoAccum(r) {
  const c = obAssetCalc(r);
  return c ? c.accum : null;
}
window.obAssetDate = (v) => {
  const d = OB.assets; if (!d) return;
  d.opening_date = String(v || '');
  api('/api/acc/ob/assets/opening-date', 'POST', { date: d.opening_date }).catch(() => {});
  for (const r of d.rows) { if (Number(r.accum_manual)) continue; const a = obAssetAutoAccum(r); if (a != null) r.open_accum = a; }
  obAssetRender();
};
window.obAssetDateTxt = (v) => {
  const iso = obParseDmy(v);
  if (iso === null) { toast('التاريخ لازم يكون يوم/شهر/سنة — مثال 01/11/2025', true); const el = document.getElementById('oba-date-txt'); if (el) el.value = obDmy((OB.assets && OB.assets.opening_date) || ''); return; }
  obAssetDate(iso);
};
window.obAssetDateRow = (i, v) => {
  const d = OB.assets; const r = d && d.rows[i]; if (!r) return;
  const iso = obParseDmy(v);
  if (iso === null) { toast('التاريخ لازم يكون يوم/شهر/سنة — مثال 01/11/2025', true); const el = document.getElementById('oba-d' + i + '-txt'); if (el) el.value = obDmy(r.date); return; }
  obAssetSet(i, 'date', iso);
};
function obAssetAutoFill(i, r) {
  if (Number(r.accum_manual)) return;
  const a = obAssetAutoAccum(r);
  if (a == null) return;
  r.open_accum = a;
  const el = document.getElementById('oba-c-' + i);
  if (el) el.value = a;
}
window.obAssetSet = (i, field, v) => {
  const d = OB.assets; const r = d && d.rows[i]; if (!r) return;
  r[field] = OB_ASSET_NUM.includes(field) ? (v === '' || v == null ? null : Number(v)) : v;
  // لو عدّل المجمع بإيده: بيتقفل ومش بيتحسب تاني لوحده
  if (field === 'open_accum') { r.accum_manual = 1; obAssetTotals(); return; }
  if (field === 'group_id') {
    const g = (d.groups || []).find((x) => Number(x.id) === Number(v));
    if (g) {
      r.group_name = g.name;
      if (g.asset_acc) r.account_id = Number(g.asset_acc);
      if (g.dep_acc) r.dep_acc = Number(g.dep_acc);
      if (g.accum_acc) r.accum_acc = Number(g.accum_acc);
      if (Number(g.life_months) > 0) { r.life_months = Number(g.life_months); if (!Number(r.rem_manual)) { const rem = obAssetRemCalc(r); if (rem != null) r.remaining_months = rem; } }
      obAssetAutoFill(i, r);
      obAssetRender();
      return;
    }
  }
  if (['amount', 'date', 'life_months'].includes(field)) { obAssetAutoFill(i, r); obAssetCalcRefresh(i, r); }
  obAssetTotals();
};
// التاريخ في الشاشة دي بيتكتب ويتقرا يوم/شهر/سنة (زي ما بيكتبه) — مش شهر/يوم/سنة.
// بنحول بينه وبين صيغة قاعدة البيانات سنة-شهر-يوم، وفي زرار تقويم لو حب يختار.
function obDmy(iso) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || '')); return m ? m[3] + '/' + m[2] + '/' + m[1] : ''; }
function obParseDmy(v) {
  const s = String(v || '').trim();
  if (!s) return '';
  let m = /^(\d{1,2})[\/\-.]{1}(\d{1,2})[\/\-.]{1}(\d{4})$/.exec(s);
  if (m) {
    const d = Number(m[1]), mo = Number(m[2]), y = Number(m[3]);
    if (d >= 1 && d <= 31 && mo >= 1 && mo <= 12 && y >= 1900 && y <= 2200) return y + '-' + String(mo).padStart(2, '0') + '-' + String(d).padStart(2, '0');
    return null;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  return null;
}
function obDateBox(id, iso, onchangeJs) {
  return `<div style="display:flex;gap:4px;align-items:center"><input id="${id}-txt" type="text" inputmode="numeric" dir="ltr" placeholder="يوم/شهر/سنة" value="${obDmy(iso)}" onchange="${onchangeJs}" style="width:100%;padding:4px 5px;font-size:12px;text-align:center">
    <input id="${id}-pick" type="date" value="${esc(iso || '')}" onchange="obDatePick('${id}', this.value)" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0">
    <button type="button" class="secondary sm" onclick="obDateOpen('${id}')" title="تقويم" style="padding:4px 7px;line-height:1">📅</button></div>`;
}
window.obDateOpen = (id) => { const el = document.getElementById(id + '-pick'); if (!el) return; if (el.showPicker) { try { el.showPicker(); return; } catch (e) {} } el.click(); };
window.obDatePick = (id, iso) => { const t = document.getElementById(id + '-txt'); if (t) { t.value = obDmy(iso); t.dispatchEvent(new Event('change', { bubbles: true })); } };

// ===== صندوق تاريخ موحّد: خانة نص يوم/شهر/سنة + مدخل تاريخ مخفي بيحمل نفس الـ name (الفورم بيقرا ISO) + زرار تقويم =====
function dmyOf(iso) { return obDmy(iso); }
window.dtOpen = (btn) => {
  const wrap = btn.closest('.dtb'); if (!wrap) return;
  const hid = wrap.querySelector('input[type="date"]'); if (!hid) return;
  if (!hid.__mirror) {
    hid.__mirror = true;
    hid.addEventListener('change', () => { const t = wrap.querySelector('.dtb-t'); if (t) t.value = obDmy(hid.value); });
  }
  if (hid.showPicker) { try { hid.showPicker(); return; } catch (e) { /* ignore */ } }
  hid.click();
};
window.dtSync = (el) => {
  const wrap = el.closest('.dtb'); if (!wrap) return;
  const hid = wrap.querySelector('input[type="date"]'); if (!hid) return;
  const iso = obParseDmy(el.value);
  if (iso === null) { el.value = obDmy(hid.value); return; }
  hid.value = iso;
  hid.dispatchEvent(new Event('change', { bubbles: true }));
};
// نفس الفكرة لخانة «الشهر»: شهر/سنة ظاهر، ومدخل month مخفي بيحمل ISO
function moyOf(iso) { const m = /^(\d{4})-(\d{2})$/.exec(String(iso || '')); return m ? m[2] + '/' + m[1] : ''; }
function moParse(v) {
  const s = String(v || '').trim();
  if (!s) return '';
  const m = /^(\d{1,2})[\/\-.](\d{4})$/.exec(s);
  if (m) { const mo = Number(m[1]), y = Number(m[2]); if (mo >= 1 && mo <= 12 && y >= 1900 && y <= 2200) return y + '-' + String(mo).padStart(2, '0'); return null; }
  if (/^\d{4}-\d{2}$/.test(s)) return s;
  return null;
}
window.dtmOpen = (btn) => {
  const wrap = btn.closest('.dtb'); if (!wrap) return;
  const hid = wrap.querySelector('input[type="month"]'); if (!hid) return;
  if (!hid.__mirror) { hid.__mirror = true; hid.addEventListener('change', () => { const t = wrap.querySelector('.dtb-t'); if (t) t.value = moyOf(hid.value); }); }
  if (hid.showPicker) { try { hid.showPicker(); return; } catch (e) { /* ignore */ } }
  hid.click();
};
window.dtmSync = (el) => {
  const wrap = el.closest('.dtb'); if (!wrap) return;
  const hid = wrap.querySelector('input[type="month"]'); if (!hid) return;
  const iso = moParse(el.value);
  if (iso === null) { el.value = moyOf(hid.value); return; }
  hid.value = iso;
  hid.dispatchEvent(new Event('change', { bubbles: true }));
};

// خانة المجمع: أوتوماتيك (الشهر × عدد الشهور) ومكتوب تحتها الحساب.
// التعديل اليدوي بمفتاح ظاهر، ولو اتعدّل بإيده بيتعلّم «يدوي» ومش بيتحسب فوقه تاني.
function obAssetAccumCell(i, r) {
  if (Number(r.accum_manual)) {
    return `${obInp('oba-c-' + i, r.open_accum, `oninput="obAssetSet(${i},'open_accum',this.value)"`)}
      <div style="display:flex;gap:6px;align-items:center;justify-content:space-between;margin-top:2px">
        <span style="font-size:10px;color:#b3261e;font-weight:700">يدوي</span>
        <a href="javascript:void(0)" onclick="obAssetAutoBack(${i})" style="font-size:10px;white-space:nowrap">رجوع للحساب</a>
      </div>`;
  }
  const c = obAssetCalc(r);
  const val = c ? c.accum : obNum(r.open_accum);
  const why = c ? (n2(c.monthly) + ' × ' + c.months + ' شهر')
    : ((obNum(r.amount) > 0 && obNum(r.remaining_months) > 0) ? 'حدّد تاريخ الافتتاحي' : 'كمّل التكلفة والعمر والتاريخ');
  return `<div style="display:flex;gap:6px;align-items:center;justify-content:space-between"><b style="font-size:12.5px;white-space:nowrap">${n2(val)}</b><a href="javascript:void(0)" onclick="obAssetManual(${i})" style="font-size:10px;white-space:nowrap">تعديل يدوي</a></div>
    <div class="muted" style="font-size:10px;white-space:nowrap">${esc(why)}</div>`;
}
function obAssetRemCell(i, r) {
  if (Number(r.rem_manual)) {
    return `${obInp('oba-r-' + i, r.remaining_months, `oninput="obAssetSet(${i},'remaining_months',this.value)"`)}
      <div style="display:flex;gap:6px;align-items:center;justify-content:space-between;margin-top:2px">
        <span style="font-size:10px;color:#b3261e;font-weight:700">يدوي</span>
        <a href="javascript:void(0)" onclick="obAssetRemBack(${i})" style="font-size:10px;white-space:nowrap">رجوع للحساب</a>
      </div>`;
  }
  const rem = obAssetRemCalc(r);
  const life = obAssetLife(r);
  const months = obAssetMonths(r, (OB.assets && OB.assets.opening_date) || '');
  const why = rem == null ? (life > 0 ? 'حدّد تاريخ الافتتاحي' : 'كمّل العمر الكلي والتاريخ')
    : (life + ' − ' + months + ' شهر');
  return `<div style="display:flex;gap:6px;align-items:center;justify-content:space-between"><b style="font-size:12.5px;white-space:nowrap">${rem == null ? '—' : n2(rem).replace('.00', '')}</b><a href="javascript:void(0)" onclick="obAssetRemManual(${i})" style="font-size:10px;white-space:nowrap">تعديل يدوي</a></div>
    <div class="muted" style="font-size:10px;white-space:nowrap">${esc(why)}</div>`;
}
window.obAssetRemManual = (i) => {
  const r = OB.assets && OB.assets.rows[i]; if (!r) return;
  const rem = obAssetRemCalc(r);
  r.remaining_months = rem == null ? obNum(r.remaining_months) : rem;
  r.rem_manual = 1;
  obAssetRender();
};
window.obAssetRemBack = (i) => {
  const r = OB.assets && OB.assets.rows[i]; if (!r) return;
  r.rem_manual = 0;
  const rem = obAssetRemCalc(r);
  if (rem != null) r.remaining_months = rem;
  obAssetRender();
};
window.obAssetManual = (i) => {
  const r = OB.assets && OB.assets.rows[i]; if (!r) return;
  const a = obAssetAutoAccum(r);
  r.open_accum = a != null ? a : obNum(r.open_accum);
  r.accum_manual = 1;
  obAssetRender();
};
window.obAssetAutoBack = (i) => {
  const r = OB.assets && OB.assets.rows[i]; if (!r) return;
  r.accum_manual = 0;
  const a = obAssetAutoAccum(r);
  if (a != null) r.open_accum = a;
  obAssetRender();
};
function obAssetCalcRefresh(i, r) {
  const td = document.getElementById('oba-acc-td-' + i);
  if (td) td.innerHTML = obAssetAccumCell(i, r);
  const rt = document.getElementById('oba-rem-td-' + i);
  if (rt) rt.innerHTML = obAssetRemCell(i, r);
  if (!Number(r.rem_manual)) { const rem = obAssetRemCalc(r); if (rem != null) r.remaining_months = rem; }
}
function obAccOpts(list, sel) { return '<option value="">— بدون —</option>' + (list || []).map((a) => `<option value="${a.id}" ${Number(sel) === Number(a.id) ? 'selected' : ''}>${esc(a.code)} — ${esc(a.full_name || a.name)}</option>`).join(''); }
function obGroupOpts(list, sel) { return '<option value="">— بدون —</option>' + (list || []).map((g) => `<option value="${g.id}" ${Number(sel) === Number(g.id) ? 'selected' : ''}>${esc(g.name)}${Number(g.active) ? '' : ' (موقوف)'}</option>`).join(''); }
let OB_CARD_MSG = '';
window.obMakeCards = async () => {
  try {
    toast('بيكوّن البطاقات...');
    let d;
    try { d = await api('/api/acc/ob/assets/make-cards', 'POST', {}); }
    catch (e) {
      // لو الطلب نفسه ما وصلش للسيرفر (شبكة/تحديث نسخة) بنقولها صريحة بدل «خطأ»
      const net = e && (e.name === 'TypeError' || /fetch|network|Failed/i.test(String(e.message || '')));
      toast(net ? 'الطلب ما وصلش للسيرفر — اعمل تحديث للصفحة (⟳) وجرب تاني' : ('السيرفر رفض العملية: ' + (e.message || 'خطأ')), true);
      return;
    }
    OB.assets = d;
    OB_CARD_MSG = (d.created || d.skipped)
      ? ('اتكوّن ' + d.created + ' بطاقة أصل' + (d.skipped ? ' — واتخطى ' + d.skipped + ' سطر' : '') + (d.skipped_rows && d.skipped_rows.length ? ': ' + d.skipped_rows.map((x) => x.name + ' (' + x.reason + ')').join(' · ') : ''))
      : 'لا توجد سطور محفوظة في الشاشة — اضغط «حفظ الأرصدة» الأول وبعدها «تكوين بطاقات أصول».';
    VIEWS.acc_ob_assets();
    toast(d.created ? 'اتكوّن ' + d.created + ' بطاقة أصل' : 'لا توجد بطاقات جديدة — كل سطر عنده بطاقة');
  } catch (e) { toast(e.message || 'خطأ', true); }
};
window.obAssetAdd = () => { if (!OB.assets) return; OB.assets.rows.push({ name: '', account_id: null, amount: 0, date: '', note: '', group_id: null, dep_acc: null, accum_acc: null, life_months: null, remaining_months: null, open_accum: 0, rem_manual: 0 }); obAssetRender(); };
window.obAssetDel = (i) => { if (!OB.assets) return; OB.assets.rows.splice(i, 1); obAssetRender(); };
window.obAssetSave = async () => { try { toast('بيتحفظ...'); const d = await api('/api/acc/ob/assets/save', 'POST', { rows: OB.assets.rows }); OB.assets = d; VIEWS.acc_ob_assets(); toast('اتحفظ'); } catch (e) { toast(e.message || 'خطأ', true); } };
function obAssetTotals() {
  const d = OB.assets; if (!d) return;
  const t = Math.round(d.rows.reduce((s, r) => s + obNum(r.amount), 0) * 100) / 100;
  const c = Math.round(d.rows.reduce((s, r) => s + obNum(r.open_accum), 0) * 100) / 100;
  // الإهلاك الشهري للكارت = مجموع الإهلاك الشهري للسطور (تكلفة ÷ عمر لكل سطر) — نفس رقم السطر بالحرف
  const mo = Math.round(d.rows.reduce((s, r) => s + obAssetMonthly(r), 0) * 100) / 100;
  const bar = document.getElementById('oba-bar');
  if (bar) bar.innerHTML = `<div class="kpis small"><div class="kpi accent"><div class="kn">${n2(t)}</div><div class="kl">إجمالي التكلفة</div></div><div class="kpi"><div class="kn">${n2(c)}</div><div class="kl">مجمع الإهلاك لحد الافتتاح</div></div><div class="kpi"><div class="kn">${n2(t - c)}</div><div class="kl">صافي القيمة الدفترية</div></div><div class="kpi"><div class="kn">${n2(mo)}</div><div class="kl">الإهلاك الشهري</div></div></div>`;
}
VIEWS.acc_ob_assets = async () => {
  OB.assets = await api('/api/acc/ob/assets');
  // القيمة المحفوظة اللي مش مطابقة للحساب الأوتوماتيك بتعتبر تعديل يدوي ومابتتحسبش تاني
  for (const r of OB.assets.rows) { if (!Number(r.accum_manual) && obNum(r.open_accum) > 0) { const a = obAssetAutoAccum(r); if (a == null || Math.abs(a - obNum(r.open_accum)) > 0.005) r.accum_manual = 1; } }
  await acnLoad(); obAssetRender();
};
function obAssetRender() {
  const d = OB.assets; if (!d) return;
  const rows = d.rows.map((r, i) => `<tr>
    <td data-l="المجموعة"><select onchange="obAssetSet(${i},'group_id',this.value)">${obGroupOpts(d.groups, r.group_id)}</select></td>
    <td data-l="اسم الأصل">${acnBox('ob-' + i, r.name, 'اسم الأصل')}${obWhoLine(r.created_by, r.created_at)}</td>
    <td data-l="تاريخ الشراء / بدء الاستخدام">${obDateBox('oba-d' + i, r.date || '', `obAssetDateRow(${i}, this.value)`)}</td>
    <td data-l="التكلفة">${obInp('oba-a-' + i, r.amount, `oninput="obAssetSet(${i},'amount',this.value)"`)}</td>
    <td data-l="مجمع الإهلاك لحد الافتتاح" id="oba-acc-td-${i}">${obAssetAccumCell(i, r)}</td>
    <td data-l="العمر الكلي (شهور)">${obInp('oba-l-' + i, obAssetLife(r), `oninput="obAssetSet(${i},'life_months',this.value)"`)}</td>
    <td data-l="العمر المتبقي (شهور)" id="oba-rem-td-${i}">${obAssetRemCell(i, r)}</td>
    <td data-l="الحسابات (من المجموعة)"><div style="display:grid;gap:3px"><select title="حساب الأصل" onchange="obAssetSet(${i},'account_id',this.value)">${obAccOpts(d.accounts, r.account_id)}</select><select title="مصروف الإهلاك" onchange="obAssetSet(${i},'dep_acc',this.value)">${obAccOpts(d.dep_accounts, r.dep_acc)}</select><select title="حساب مجمع الإهلاك" onchange="obAssetSet(${i},'accum_acc',this.value)">${obAccOpts(d.accounts, r.accum_acc)}</select></div></td>
    <td data-l="ملاحظة"><input value="${esc(r.note || '')}" onchange="obAssetSet(${i},'note',this.value)"></td>
    <td class="ob-act"><span class="row-del" style="color:#b3261e;cursor:pointer" onclick="obAssetDel(${i})">حذف</span></td></tr>`).join('');
  render('acc_ob_assets', `<div class="card">
    <h2>أرصدة افتتاحية — الأصول الثابتة</h2>
    <p class="muted">اختار «المجموعة» الأول: هي بتملّي حساب الأصل ومصروف الإهلاك ومجمع الإهلاك والعمر المتبقي من مجموعة الأصول، وتقدر تعدّل أي حساب بإيدك بعدها. «مجمع الإهلاك لحد الافتتاح» بيتحسب أوتوماتيك من التكلفة وتاريخ بدء الاستخدام والعمر: شهور الاستخدام (من شهر البدء لحد الشهر اللي قبل تاريخ الافتتاحي) × الإهلاك الشهري، وبحد أقصى التكلفة — وتقدر تعدّله بإيدك، ولو عدّلته بيقفل ومش بيتحسب تاني لوحده. القيد بيتولد من «القيد الافتتاحي المركزي»: مدين حساب الأصل بالتكلفة، ودائن مجمع الإهلاك بالمجمع الافتتاحي.</p>
    <div class="row no-print" style="gap:8px;margin-bottom:10px;align-items:end"><label class="f" style="max-width:250px;margin:0">تاريخ الافتتاحي (بيتحسب عليه مجمع الإهلاك)<span style="display:block;margin-top:3px">${obDateBox('oba-date', d.opening_date || '', "obAssetDateTxt(this.value)")}</span></label><button class="secondary" onclick="obAssetAdd()">+ إضافة أصل</button><button onclick="obAssetSave()">حفظ الأرصدة</button><button class="secondary" onclick="obMakeCards()" title="بعد الحفظ: بيعمل بطاقة أصل لكل سطر محفوظ، من غير أي قيد شراء">تكوين بطاقات أصول من السطور دي</button><button class="secondary" onclick="location.hash='#/acc_dep_rules'">قواعد الإهلاك</button><button class="secondary" onclick="VIEWS.acc_ob_assets()">تحديث</button><button class="secondary" onclick="window.print()">طباعة</button></div>
    ${(d.cards_todo ? `<p class="muted" style="margin:-4px 0 10px">هيتكوّن ${d.cards_todo} بطاقة أصل من السطور المحفوظة — ضغطة واحدة، ومن غير أي قيد شراء${d.cards_done ? ` (${d.cards_done} سطر عنده بطاقة بالفعل)` : ''}.</p>` : (d.rows && d.rows.length ? `<p class="muted" style="margin:-4px 0 10px">${d.cards_done ? `كل السطور المحفوظة عندها بطاقة أصل (${d.cards_done}).` : 'لا توجد سطور جاهزة للتكوين — كمّل التاريخ والحسابات واحفظ الأول.'}</p>` : ''))}
    ${OB_CARD_MSG ? `<p class="muted" style="margin:-4px 0 10px">${esc(OB_CARD_MSG)}</p>` : ''}
    ${d.opening_date ? '' : '<p class="neg" style="margin:-4px 0 10px">التاريخ الافتتاحي غير محدد — حدده أولًا، لأنه عليه يُحتسب عدد شهور الإهلاك. وحتى تحدده لا يُحتسب المجمع تلقائيًا.</p>'}
    <div id="oba-bar" style="position:sticky;top:0;background:#fff;padding:6px 0;z-index:2"></div>
    <div class="table-wrap" style="overflow-x:auto"><table class="grid obt" style="table-layout:fixed;width:100%;font-size:12px"><colgroup><col style="width:132px"><col style="width:160px"><col style="width:152px"><col style="width:84px"><col style="width:146px"><col style="width:74px"><col style="width:126px"><col style="width:196px"><col><col style="width:36px"></colgroup><thead><tr><th style="white-space:normal">المجموعة</th><th style="white-space:normal">اسم الأصل</th><th style="white-space:normal;line-height:1.25">تاريخ الشراء / بدء الاستخدام</th><th class="num">التكلفة</th><th class="num" style="white-space:normal;line-height:1.25">مجمع الإهلاك لحد الافتتاح</th><th class="num" style="white-space:normal;line-height:1.25">العمر الكلي (شهور)</th><th class="num" style="white-space:normal;line-height:1.25">العمر المتبقي (شهور)</th><th style="white-space:normal;line-height:1.25">الحسابات (من المجموعة)</th><th>ملاحظة</th><th>حذف</th></tr></thead><tbody>${rows || '<tr><td colspan="10" class="muted">لا توجد أصول. اضغط «+ إضافة أصل».</td></tr>'}</tbody></table></div>
  </div>`);
  obAssetTotals();
};
