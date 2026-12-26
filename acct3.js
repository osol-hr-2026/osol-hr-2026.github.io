// acct3.js - شجرة الحسابات، قيود اليومية، دفتر الأستاذ، ميزان المراجعة، قائمة الدخل
const TYPE_AR = { asset: 'أصول', liability: 'خصوم', equity: 'حقوق ملكية', revenue: 'إيرادات', expense: 'مصروفات' };
const GL_DEBIT_NORMAL = ['asset', 'expense'];
const SRC_LINK = { invoice: ['acc_invoice', 'فاتورة'], delivery: ['acc_note', 'إذن مخزن'], retention_release: ['acc_ret_release', 'إفراج ضمان'], site_custody: ['acc_site_custody_stmt', 'كشف عهدة'] };
const SRC_AR = { invoice: 'فاتورة', purchase: 'فاتورة شراء', payment: 'سداد', delivery: 'إذن مخزن', adjust: 'تسوية مخزون', party: 'رصيد افتتاحي', opening: 'أرصدة افتتاحية', manual: 'قيد يدوي', bank_adjust: 'تسوية بنكية', ochqdep: 'إيداع شيك', ochqcol: 'تحصيل شيك', ochqpay: 'سداد شيك', ochqend: 'تظهير شيك', chequedep: 'إيداع شيك', chequecol: 'تحصيل شيك', chequepay: 'سداد شيك', chequeend: 'تظهير شيك', writeoff: 'تالف/عجز', voucher: 'سند', voucher2: 'سند قبض/صرف', xvoucher: 'سند قبض/صرف', cogs: 'تكلفة بضاعة', return: 'مردود', emp_payment: 'مدفوعات موظفين', custsettle: 'تسوية عميل', advance: 'سلفة', draft: 'مسودة' };
// اسم نوع المستند الأصلي كما هو (فاتورة شراء/مبيعات، مردود، إشعار...)
const INV_KIND_AR = { sale: 'فاتورة مبيعات', purchase: 'فاتورة شراء', return: 'مردود مبيعات', preturn: 'مردود مشتريات', scn: 'إشعار دائن مبيعات', sdn: 'إشعار مدين مبيعات', pcn: 'إشعار دائن مشتريات', pdn: 'إشعار مدين مشتريات' };
const DL_KIND_AR = { issue_customer: 'إذن صرف عميل', receipt_customer: 'إذن إضافة عميل', receipt_supplier: 'إذن إضافة مورد', issue_supplier: 'إذن صرف مورد', issue_internal: 'إذن صرف داخلي' };
function srcLabel(j) {
  if (j.manual) return 'يدوي';
  if (j.source_type === 'invoice' && j.src_kind) return INV_KIND_AR[j.src_kind] || 'فاتورة';
  if (j.source_type === 'delivery' && j.src_kind) return DL_KIND_AR[j.src_kind] || 'إذن مخزن';
  return SRC_AR[j.source_type] || 'تلقائي';
}
const spOf = () => new URLSearchParams(location.hash.split('?')[1] || '');

// ---- شجرة الحسابات: جدول واحد، كل حساب جنبه تصنيفه في القوائم وبنده والرصيد ----
// التجميع على تصنيف القوائم (أصول غير متداولة/متداولة، حقوق ملكية، التزامات، إيرادات، تكلفة، بيع، إدارية، تمويلية، ضريبة)
// والإضافة والتعديل من نفس الشجرة.
const CH_ST = { q: '', cls: '', hideZero: false, shut: {}, data: null, T: null };
const CH_GROUPS = {
  ca: ['#e7f7f0', '#0b7a55'], nca: ['#eef6f7', '#0a464b'], eq: ['#eef6f7', '#0a464b'],
  cl: ['#fdeef3', '#a3184a'], ncl: ['#fdecec', '#a51f1f'], rev: ['#e7f6f9', '#0b6a7d'],
  cogs: ['#fff1e4', '#a34a0a'], selling: ['#fdf8e3', '#8a6a06'], admin: ['#eef4f4', '#33555a'],
  other: ['#eef4f4', '#33555a'], fin: ['#eaf0ff', '#2b3f8f'], tax: ['#fdecf5', '#8d1a5a'],
};
const chNorm = (x) => String(x || '').replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 1632).toLowerCase();
const chR2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

function chTree(d) {
  const accs = d.accounts || [], plan = d.plan || [];
  const planCodes = new Set(plan.map((p) => String(p.code)));
  const nodes = new Map(), byId = new Map();
  accs.forEach((a) => byId.set(a.id, String(a.code)));
  accs.forEach((a) => nodes.set(String(a.code), {
    code: String(a.code), name: a.name, type: a.type, is_group: !!a.is_group, id: a.id,
    fs_class: a.fs_class, cf_class: a.cf_class, active: a.active, system_key: a.system_key,
    currency: a.currency || null, bank_acc_no: a.bank_acc_no || null, bank_type: a.bank_type || null,
    debit: Number(a.debit) || 0, credit: Number(a.credit) || 0, used: !!a.used,
    suggested: false, inPlan: planCodes.has(String(a.code)), children: [], pid: a.parent_id, planParent: null,
  }));
  plan.forEach((p) => {
    const c = String(p.code);
    if (nodes.has(c)) return;
    nodes.set(c, {
      code: c, name: p.name, type: p.type, is_group: !!p.is_group, id: null, fs_class: p.fs_class, cf_class: p.cf_class,
      active: 1, system_key: p.system_key, debit: 0, credit: 0, used: false,
      suggested: true, inPlan: true, children: [], pid: null, planParent: p.parent ? String(p.parent) : null,
    });
  });
  const roots = [];
  nodes.forEach((n) => {
    const pcode = n.suggested ? n.planParent : (n.pid ? byId.get(n.pid) : null);
    const par = pcode ? nodes.get(pcode) : null;
    if (par && par !== n) par.children.push(n); else roots.push(n);
  });
  // البنوك: عقدتين عرض تحت مجموعة البنوك حسب العملة (محلية/أجنبية) — عرض بس، مش حسابات دفتر ومش بتتحفظ في القاعدة
  const bankGroup = [...nodes.values()].find((n) => n.is_group && (String(n.code) === '1102' || n.system_key === 'bank_group'));
  if (bankGroup && bankGroup.children.length) {
    const curOf = (k) => String(k.currency || 'EGP').toUpperCase();
    const local = bankGroup.children.filter((k) => curOf(k) === 'EGP');
    const foreign = bankGroup.children.filter((k) => curOf(k) !== 'EGP');
    const mk = (key, name, list) => ({
      code: key, name, type: bankGroup.type, is_group: true, id: null,
      fs_class: bankGroup.fs_class, cf_class: bankGroup.cf_class, active: 1, system_key: null,
      debit: 0, credit: 0, used: false, suggested: false, inPlan: false, children: list,
      pid: null, planParent: null, virtual: true, currency: null,
    });
    const curLabel = (k) => { const cu = String(k.currency || 'EGP').toUpperCase(); return cu === 'EGP' ? 'ج.م' : cu; };
    const tag = (k) => {
      const nm = String(k.name || '').trim();
      const cu = curLabel(k);
      const acc = String(k.bank_acc_no || '').trim();
      const hasCur = new RegExp('[(]\\s*' + cu.replace('.', '\\.') + '\\s*[)]$', 'i').test(nm) || /[(]\s*(ج\.م|EGP)\s*[)]$/i.test(nm);
      const NB = '\u00A0';
      const bty = String(k.bank_type || '').trim();
      let base = nm;
      if (bty && base.indexOf(bty) < 0) base = base + NB + '·' + NB + bty;
      if (acc && base.indexOf(acc) < 0) base = base + NB + '·' + NB + acc;
      const withCur = hasCur ? base : base + NB + '(' + cu + ')';
      return withCur.replace(/ \(/g, NB + '(');
    };
    for (const k of local) k.dispName = tag(k);
    for (const k of foreign) k.dispName = tag(k);
    const kids = [];
    if (local.length) kids.push(mk('__a_bank_local', 'بنوك - عملة محلية', local));
    if (foreign.length) {
      const byCur = new Map();
      for (const k of foreign) { const cu = curLabel(k); if (!byCur.has(cu)) byCur.set(cu, []); byCur.get(cu).push(k); }
      const fkids = [...byCur.keys()].sort().map((cu) => mk('__b_bank_' + cu, 'بنوك - ' + cu, byCur.get(cu)));
      kids.push(mk('__b_bank_foreign', 'بنوك - عملات أجنبية', fkids));
    }
    if (kids.length) bankGroup.children = kids;
  }
  const isDn = (n) => GL_DEBIT_NORMAL.includes(n.type);
  const roll = (n) => {
    let dr = n.debit || 0, cr = n.credit || 0;
    n.children.forEach((k) => { const r = roll(k); dr += r.d; cr += r.c; });
    n._d = chR2(dr); n._c = chR2(cr); n.bal = chR2(isDn(n) ? dr - cr : cr - dr);
    return { d: dr, c: cr };
  };
  const sortKids = (n) => {
    n.children.sort((a, b) => (a.inPlan === b.inPlan ? 0 : a.inPlan ? -1 : 1) || String(a.code).localeCompare(String(b.code)));
    n.children.forEach(sortKids);
  };
  roots.forEach(roll); roots.forEach(sortKids);
  roots.sort((a, b) => String(a.code).localeCompare(String(b.code)));
  // بند القوائم: الحساب اللي ملهوش بند بيورث بند الأب (نفس منطق القوائم المالية)
  const fsOf = (n) => {
    let x = n, g = 0;
    while (x && g++ < 12) {
      if (x.fs_class) return x.fs_class;
      const pc = x.suggested ? x.planParent : (x.pid ? byId.get(x.pid) : null);
      x = pc ? nodes.get(pc) : null;
    }
    return null;
  };
  nodes.forEach((n) => { n.fs = fsOf(n); n.grp = (d.fs_groups || {})[n.fs] || ''; });
  return { roots, nodes };
}

function chKeep(T) {
  const q = CH_ST.q, cls = CH_ST.cls;
  const keep = new Set();
  const walk = (n) => {
    let any = (!q || chNorm(n.name).includes(q) || String(n.code).startsWith(q)) && (!cls || n.grp === cls);
    n.children.forEach((k) => { if (walk(k)) any = true; });
    if (any) keep.add(n.code);
    return any;
  };
  T.roots.forEach(walk);
  return keep;
}

function chRowsHtml(d, T, keep) {
  const gLab = d.fs_group_labels || {}, fLab = d.fs_labels || {};
  const out = [];
  const paint = (n, lvl) => {
    if (!keep.has(n.code)) return;
    const kids = n.children.filter((k) => keep.has(k.code) && (!CH_ST.hideZero || k.children.length || k.bal));
    const isGrp = kids.length > 0;
    const shut = !!CH_ST.shut[n.code];
    const pal = CH_GROUPS[n.grp] || ['#eef4f4', '#33555a'];
    const chip = n.grp ? `<span class="ch-chip" style="background:${pal[0]};color:${pal[1]}">${esc(gLab[n.grp] || '')}</span>` : '';
    // بند القوائم: بند الحساب لو محدد، وإلا اسم القائمة نفسها لصفوف الأقسام
    const stmt = ['asset', 'liability', 'equity'].includes(n.type) ? 'الميزانية' : 'قائمة الدخل';
    const band = (n.fs && n.fs !== 'root' && fLab[n.fs]) ? fLab[n.fs] : stmt;
    const act = n.virtual
      ? ''
      : (n.suggested
        ? `<button class="ch-ico add" title="إضافة الحساب المقترح للشجرة" onclick="chAccept('${n.code}')">إضافة</button>`
        : `<button class="ch-ico" title="تعديل الحساب" onclick="chEdit('${n.code}')">✎</button>${isGrp ? `<button class="ch-ico" title="إضافة حساب تحت ${esc(n.name)}" onclick="chAddUnder('${n.code}')">+</button>` : ''}`);
    out.push(`<tr class="${isGrp ? 'grp ' : ''}l${Math.min(lvl, 2)}${n.suggested ? ' sug' : ''}">
      <td class="ch-code" dir="ltr">${n.virtual ? '' : esc(n.code)}</td>
      <td><div class="ch-name" style="padding-right:${lvl * 18}px">
        <span class="ch-chev"${isGrp ? ` onclick="chShut('${n.code}')"` : ''}>${isGrp ? (shut ? '◂' : '▾') : ''}</span>
        ${n.virtual ? `<b class="ch-vgrp">${esc(n.name)}</b>` : (n.suggested ? `<span class="muted">${esc(n.name)}</span>` : `<a href="#/acc_account?id=${n.id}" class="${n.active ? '' : 'ch-off'}">${esc(n.dispName || n.name)}</a>`)}
        ${n.suggested ? '<span class="ch-chip new">مقترح</span>' : ''}
        <span class="ch-rowact no-print">${act}</span></div></td>
      <td>${chip}</td>
      <td class="ch-band">${esc(band)}</td>
      <td class="num" dir="ltr">${n.bal ? n2(n.bal) : '<span class="ch-z">0.00</span>'}</td></tr>`);
    if (isGrp && !shut) kids.forEach((k) => paint(k, lvl + 1));
  };
  T.roots.forEach((n) => paint(n, 0));
  return out.join('') || '<tr><td colspan="5" class="muted">لا يوجد حسابات مطابقة</td></tr>';
}

function chPaint() {
  const d = CH_ST.data, T = CH_ST.T;
  if (!d || !T) return;
  const keep = chKeep(T);
  const body = document.getElementById('chBody');
  if (body) body.innerHTML = chRowsHtml(d, T, keep);
  const cnt = document.getElementById('chCount');
  if (cnt) {
    let live = 0, sug = 0;
    T.nodes.forEach((n) => { if (n.suggested) sug++; else live++; });
    const shown = body ? [...body.querySelectorAll('tr')].filter((tr) => !tr.querySelector('.ch-vgrp') && !tr.classList.contains('sug')).length : 0;
    cnt.textContent = `${shown} حساب معروض من ${live} في الشجرة${sug ? ` + ${sug} مقترح` : ''}`;
  }
}
window.chShut = (code) => { CH_ST.shut[code] = !CH_ST.shut[code]; chPaint(); };
window.chEdit = (code) => {
  const n = CH_ST.T && CH_ST.T.nodes.get(String(code));
  if (!n) return;
  if (n.suggested) return chAccept(code);
  editAccount(n.id);
};

// الكود التالي تحت حساب أب: أب 1501 وفروعه 1501001 → 1501002 (وبنفس عدد أرقام اللاحقة المستخدمة)
window.accNextCode = (parentCode) => {
  const p = String(parentCode || '').trim();
  if (!p) return '';
  const accs = window._accs || [];
  const kids = accs.filter((a) => String(a.code).length > p.length && String(a.code).startsWith(p));
  let max = 0, width = 3;
  for (const k of kids) {
    const suf = String(k.code).slice(p.length);
    if (/^\d+$/.test(suf)) { max = Math.max(max, Number(suf)); width = Math.max(width, suf.length); }
  }
  return p + String(max + 1).padStart(width, '0');
};
// قائمة الحسابات الأب: كل الحسابات اللي ينفع تبقى أب (المجموعات + الفرعية اللي ملهاش حركة ولا فروع)
// وباستثناء الحساب نفسه وكل فروعه عشان مايتعملش لفّ في الشجرة
window.accParentOpts = (accs, a, presetParent) => {
  const list = accs || [];
  const selfId = a && a.id ? Number(a.id) : 0;
  const bad = new Set();
  if (selfId) {
    bad.add(selfId);
    for (let pass = 0; pass < 20; pass++) {
      let grew = false;
      for (const x of list) { if (!bad.has(Number(x.id)) && x.parent_id && bad.has(Number(x.parent_id))) { bad.add(Number(x.id)); grew = true; } }
      if (!grew) break;
    }
  }
  const hasKids = new Set(list.map((x) => String(x.parent_id || '')).filter(Boolean));
  const cur = Number((a ? a.parent_id : presetParent) || 0);
  const opt = (x) => `<option value="${x.id}" ${cur === Number(x.id) ? 'selected' : ''}>${esc(x.code)} - ${esc(x.name)}</option>`;
  const groups = list.filter((x) => x.is_group && !bad.has(Number(x.id)));
  const leaves = list.filter((x) => !x.is_group && !x.used && !hasKids.has(String(x.id)) && !bad.has(Number(x.id)));
  return '<optgroup label="حسابات مجموعة">' + groups.map(opt).join('') + '</optgroup>'
    + '<optgroup label="حسابات فرعية (بتتحول مجموعة لو لا يوجد عليها حركة)">' + leaves.map(opt).join('') + '</optgroup>';
};
window.accDupOf = (code, exceptId) => {
  const c = String(code || '').trim();
  if (!c) return null;
  return (window._accs || []).find((a) => String(a.code) === c && Number(a.id) !== Number(exceptId || 0)) || null;
};
window.chAddUnder = (code) => {
  const n = code && CH_ST.T ? CH_ST.T.nodes.get(String(code)) : null;
  if (n && n.suggested) return toast('أضف الحساب الأب الأول', true);
  editAccount(0, n && n.id ? n.id : null);
};
window.chAccept = async (code) => {
  const d = CH_ST.data, T = CH_ST.T, n = T && T.nodes.get(String(code));
  if (!d || !n) return;
  const p = n.planParent ? T.nodes.get(n.planParent) : null;
  if (p && p.suggested) return toast('أضف الحساب الأب الأول', true);
  if (!await appConfirm(`إضافة الحساب المقترح ${n.code} - ${n.name} للشجرة؟`)) return;
  try {
    await api('/api/acc/accounts', 'POST', {
      code: n.code, name: n.name, type: n.type, parent_id: p && p.id ? p.id : null,
      is_group: n.is_group ? 1 : 0, fs_class: n.fs_class || '', cf_class: n.cf_class || '',
    });
    toast('اتضاف ✓');
    VIEWS.acc_chart();
  } catch (e) { toast(e.message || 'خطأ', true); }
};
window.chExport = () => {
  const d = CH_ST.data, T = CH_ST.T;
  if (!d || !T) return;
  const gLab = d.fs_group_labels || {}, fLab = d.fs_labels || {};
  const lines = [['الكود', 'اسم الحساب', 'التصنيف في القوائم', 'البند في القوائم', 'الرصيد الحالي'].join(',')];
  const walk = (n) => {
    const band = (n.fs && n.fs !== 'root' && fLab[n.fs]) ? fLab[n.fs] : (['asset', 'liability', 'equity'].includes(n.type) ? 'الميزانية' : 'قائمة الدخل');
    lines.push([n.code, '"' + String(n.name).replace(/"/g, '""') + '"', gLab[n.grp] || '', band, n.bal || 0].join(','));
    n.children.forEach(walk);
  };
  T.roots.forEach(walk);
  const blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = 'شجرة الحسابات.csv';
  document.body.appendChild(a); a.click(); a.remove();
};

VIEWS.acc_chart = async () => {
  const d = await api('/api/acc/chart');
  CH_ST.data = d;
  window._accs = d.accounts;
  CH_ST.T = chTree(d);
  const gLab = d.fs_group_labels || {};
  const accCodes = new Set(d.accounts.map((a) => String(a.code)));
  const sug = (d.plan || []).filter((p) => !accCodes.has(String(p.code))).length;
  const legend = Object.keys(CH_GROUPS).filter((k) => gLab[k])
    .map((k) => `<span class="ch-chip" style="background:${CH_GROUPS[k][0]};color:${CH_GROUPS[k][1]}">${esc(gLab[k])}</span>`).join('');
  render('acc_chart', `<div class="card chart-card">
    <div class="report-head"><h2>شجرة الحسابات</h2>
      <span class="muted">كل حساب جنبه تصنيفه في القوائم وبنده، والرصيد من دفتر اليومية</span></div>
    <div class="row no-print ch-tools">
      <label class="f">بحث<input type="search" id="chQ" placeholder="ابحث بالكود أو الاسم" value="${esc(CH_ST.q)}"></label>
      <label class="f">التصنيف<select id="chCls"><option value="">كل التصنيفات</option>${Object.keys(CH_GROUPS).filter((k) => gLab[k]).map((k) => `<option value="${k}" ${CH_ST.cls === k ? 'selected' : ''}>${esc(gLab[k])}</option>`).join('')}</select></label>
      <label class="f" style="flex-direction:row;gap:6px"><input type="checkbox" id="chZero" ${CH_ST.hideZero ? 'checked' : ''}> إخفاء الحسابات الصفرية</label>
      <span style="flex:1"></span>
      <button class="secondary no-print" onclick="chExport()">تصدير</button>
      <button class="ghost sm no-print" onclick="window.print()">طباعة</button>
      <button class="no-print" onclick="chAddUnder('')">+ حساب جديد</button>
    </div>
    <div class="ch-legend no-print">${legend}</div>
    <div class="table-wrap" style="max-height:68vh;overflow:auto">
      <table class="chart-tbl">
        <thead><tr><th style="width:104px">الكود</th><th>اسم الحساب</th><th style="width:210px">التصنيف في القوائم</th><th style="width:210px">البند في القوائم</th><th class="num" style="width:150px">الرصيد الحالي</th></tr></thead>
        <tbody id="chBody"></tbody>
      </table>
    </div>
    <div class="ch-foot"><span class="muted" id="chCount"></span><span class="ch-hint">الأكواد زي ما هي — التصنيف هو اللي بيمشي القوائم، مش أول الكود</span></div>
  </div>`);
  chPaint();
  const q = document.getElementById('chQ');
  q.oninput = (e) => { CH_ST.q = chNorm(e.target.value).trim(); chPaint(); };
  document.getElementById('chCls').onchange = (e) => { CH_ST.cls = e.target.value; chPaint(); };
  document.getElementById('chZero').onchange = (e) => { CH_ST.hideZero = e.target.checked; chPaint(); };
};
window.editAccount = async (id, presetParent) => {
  if (!CH_ST.data) { try { CH_ST.data = await api('/api/acc/chart'); window._accs = CH_ST.data.accounts; } catch (e) { } }
  const accs = window._accs || [], a = id ? accs.find((x) => x.id === id) : (presetParent ? { parent_id: presetParent } : null);
  const fLab = (CH_ST.data && CH_ST.data.fs_labels) || {}, cLab = (CH_ST.data && CH_ST.data.cf_labels) || {};
  const fsSel = `<label class="f">بند القوائم (الذي يظهر فيه في الميزانية/قائمة الدخل)<select name="fs_class"><option value="">— يورث بند الحساب الأب —</option>${Object.entries(fLab).map(([k, v]) => `<option value="${k}" ${a && a.fs_class === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></label>
    <label class="f">فئة التدفق النقدي<select name="cf_class"><option value="">— بدون —</option>${Object.entries(cLab).map(([k, v]) => `<option value="${k}" ${a && a.cf_class === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></label>`;
  const parentOpts = accParentOpts(accs, a, presetParent);
  const parentOf = (pid) => (accs.find((x) => Number(x.id) === Number(pid)) || null);
  const curParent = parentOf(a ? a.parent_id : presetParent);
  const bg = modal(a ? 'تعديل حساب' : 'حساب جديد', `<form id="accF">
    <label class="f">يتبع (الحساب الأب)<select name="parent_id"><option value="">— بدون (مستوى أول) —</option>${parentOpts}</select></label>
    <label class="f">الكود (أرقام)<input name="code" value="${a ? esc(a.code) : (curParent ? esc(accNextCode(curParent.code)) : '')}" required inputmode="numeric" ${a && a.system_key ? 'readonly' : ''} data-auto="${a ? '0' : '1'}">
      <span class="muted" id="accCodeHint" style="font-size:11px">${a ? '' : 'مقترح تلقائيًا من الحساب الأب — تقدر تكتب كودك.'}</span></label>
    <label class="f">اسم الحساب<input name="name" value="${a ? esc(a.name) : ''}" required></label>
    <label class="f">النوع<select name="type">${Object.entries(TYPE_AR).map(([k, v]) => `<option value="${k}" ${(curParent ? curParent.type : (a ? a.type : 'asset')) === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
      <span class="muted" style="font-size:11px">بيتوارث من الحساب الأب — غيّره بس لو لازم.</span></label>
    ${fsSel}
    ${a && a.used ? '' : `<label class="f"><span><input type="checkbox" name="is_group" ${a && a.is_group ? 'checked' : ''}> مجموعة (تجمع حسابات تحتها)</span></label>`}
    ${a ? `<label class="f"><span><input type="checkbox" name="active" ${a.active ? 'checked' : ''} ${a.system_key ? 'disabled' : ''}> نشط</span></label>` : ''}
    ${a && a.system_key ? '<p class="muted">حساب نظام: يستخدمه البرنامج في القيود التلقائية، ويمكنك تغيير اسمه فقط.</p>' : ''}
    <div class="actions"><button type="submit">حفظ</button>${a && !a.system_key ? '<button type="button" class="danger" id="accDel">حذف</button>' : ''}<button type="button" class="ghost" onclick="this.closest(\'.modal-bg\').remove()">إلغاء</button></div></form>`);
  const form = bg.querySelector('#accF');
  const codeEl = form.querySelector('input[name=code]');
  const hintEl = form.querySelector('#accCodeHint');
  const checkDup = () => {
    const dup = accDupOf(codeEl.value, a && a.id);
    if (dup) { hintEl.textContent = 'الكود مستخدم بالفعل في: ' + dup.code + ' — ' + dup.name; hintEl.style.color = '#b3261e'; }
    else { hintEl.textContent = a ? '' : 'تقدر تكتب كودك أو تسيب المقترح.'; hintEl.style.color = ''; }
    return dup;
  };
  codeEl.oninput = () => { codeEl.dataset.auto = '0'; checkDup(); };
  codeEl.onblur = checkDup;
  form.querySelector('select[name=parent_id]').onchange = (ev) => {
    const pid = ev.target.value;
    const par = parentOf(pid);
    if (par) {
      if (codeEl.dataset.auto !== '0' || !codeEl.value) { codeEl.value = accNextCode(par.code); codeEl.dataset.auto = '1'; }
      const ts = form.querySelector('select[name=type]');
      if (ts && !ts.dataset.manual) ts.value = par.type || ts.value;
    }
    checkDup();
  };
  form.querySelector('select[name=type]').onchange = (ev) => { ev.target.dataset.manual = '1'; };
  bg.querySelector('#accF').onsubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const dup = accDupOf(f.get('code'), a && a.id);
    if (dup) { toast('الكود ' + dup.code + ' مستخدم بالفعل في «' + dup.name + '»', true); return; }
    const b = { code: f.get('code'), name: f.get('name'), parent_id: f.get('parent_id') || null, type: f.get('type'), fs_class: f.get('fs_class') || '', cf_class: f.get('cf_class') || '' };
    if (!a || !a.used) b.is_group = f.get('is_group') === 'on';
    if (a) b.active = a.system_key ? true : f.get('active') === 'on';
    try { await api(a ? '/api/acc/accounts/' + a.id : '/api/acc/accounts', a ? 'PUT' : 'POST', b); bg.remove(); toast('تم الحفظ'); VIEWS.acc_chart(); } catch (er) { toast(er.message, true); }
  };
  const d = bg.querySelector('#accDel');
  if (d) d.onclick = async () => { if (!await appConfirm('حذف الحساب؟')) return; try { await api('/api/acc/accounts/' + a.id, 'DELETE'); bg.remove(); toast('اتحذف'); VIEWS.acc_chart(); } catch (er) { toast(er.message, true); } };
};

// توسيع سطر كشف الحساب لعرض القيد كامل في مكانه
window.glExpand = async (btn, jid) => {
  const tr = btn.closest('tr'), next = tr.nextElementSibling;
  if (next && next.classList.contains('je-sub')) { next.remove(); btn.textContent = '▸'; return; }
  btn.textContent = '…';
  try {
    const j = await api('/api/acc/journal/' + jid);
    const lines = (j.lines || []).map((x) => `<tr><td colspan="2">${esc(x.code)} ${esc(x.account_name)}${x.party_name ? ' (' + esc(x.party_name) + ')' : ''}${x.memo ? ' — ' + esc(x.memo) : ''}</td><td class="num">${x.debit ? n2(x.debit) : ''}</td><td class="num">${x.credit ? n2(x.credit) : ''}</td></tr>`).join('');
    tr.insertAdjacentHTML('afterend', `<tr class="je-sub no-print-sub"><td colspan="9" style="background:var(--bg,#f7f7f7)"><b>${esc(j.number)}</b> — ${j.date} — ${esc(j.memo || '')}<table class="grid" style="margin-top:6px"><tbody>${lines}</tbody></table></td></tr>`);
    btn.textContent = '▾';
  } catch (e) { btn.textContent = '▸'; toast(e.message, true); }
};
// طي/فتح حسابات المجموعات في ميزان المراجعة
window.tbToggle = (id, el) => {
  const hide = el.textContent === '▾';
  el.textContent = hide ? '▸' : '▾';
  const walk = (pid, off) => document.querySelectorAll(`tr[data-p="${pid}"]`).forEach((r) => { r.style.display = off ? 'none' : ''; if (r.dataset.g) { walk(r.dataset.id, off || r.querySelector('.tb-car').textContent === '▸'); } });
  walk(id, hide);
};
const GL_TYPES = [['stmt', 'كشف حساب'], ['mov', 'كشف حركات'], ['ledger', 'كشف أستاذ'], ['sum', 'كشف أستاذ بالمجاميع'], ['tb', 'ميزان مراجعة']];
const GL_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
VIEWS.acc_ledger = async () => {
  const sp = spOf();
  const type = GL_TYPES.some((t) => t[0] === sp.get('type')) ? sp.get('type') : 'stmt';
  if (sp.get('id')) {
    location.hash = '#/acc_ledger?type=' + type + '&root=' + sp.get('id') + (sp.get('from') ? '&from=' + sp.get('from') : '') + (sp.get('to') ? '&to=' + sp.get('to') : '');
    return;
  }
  const from = sp.get('from') || '', to = sp.get('to') || '';
  const txOnly = sp.get('tx') !== '0';
  const root = sp.get('root') || '';
  const qs = (from ? '&from=' + from : '') + (to ? '&to=' + to : '');
  // قايمة واحدة فيها كل حسابات الشجرة: الآباء والحسابات الفرعية، بأي مستوى
  const all = await api('/api/acc/accounts');
  let baseCur = null;
  try { baseCur = ((await api('/api/acc/currencies')) || []).find((c) => c.is_base) || null; } catch (e) { baseCur = null; }
  // v573: قايمة الاختيار = الحسابات اللي عليها حركة فعلية بس، بمسارها الكامل، من غير عناوين مجموعات
  const byIdAll = Object.fromEntries(all.map((a) => [String(a.id), a]));
  const pathOf = (a) => { const out = []; let x = a, guard = 0; while (x && x.parent_id && byIdAll[String(x.parent_id)] && guard++ < 12) { x = byIdAll[String(x.parent_id)]; out.unshift(x.name); } return out; };
  let pickList = all.filter((a) => !a.is_group && a.used);
  if (!pickList.length) pickList = all.filter((a) => !a.is_group);
  const opt = (a) => { const pth = pathOf(a); return `<option value="${a.id}" ${String(a.id) === String(root) ? 'selected' : ''}>${esc(a.code)} - ${esc(a.full_name || a.name)}${pth.length ? ' — ' + esc(pth.join(' › ')) : ''}</option>`; };
  const picker = `<label class="f gl-pick" style="min-width:210px">الحساب<select name="root" data-nogroup="1"><option value="">— اكتب اسم الحساب أو الكود —</option>${pickList.map(opt).join('')}</select></label>`;
  const dmyIn = (nm, val) => `<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(val)}" onchange="dtSync(this)" style="flex:1 1 auto;min-width:60px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="${nm}" value="${val}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="flex:0 0 auto;width:34px;min-width:34px;padding:0;line-height:1">📅</button></span>`;
  const chosen = root ? all.find((a) => String(a.id) === String(root)) : null;
  const isLeaf = !!(chosen && !chosen.is_group);
  const multi = type === 'tb' || !!(chosen && chosen.is_group);
  // v575: نوع التقرير بيتحدد من نفس الشاشة، والشاشة مبتتفرعش لوحدها
  const typeSel = `<label class="f" style="flex:0 0 auto;min-width:150px">نوع التقرير<select name="rtype" onchange="this.form.requestSubmit()">${GL_TYPES.map((t) => `<option value="${t[0]}" ${t[0] === type ? 'selected' : ''}>${t[1]}</option>`).join('')}</select></label>`;
  const onsub = "event.preventDefault();const t=this.rtype.value,r=this.root.value;if(t!=='tb'&&!r){toast('اختار الحساب الأول',true);return;}location.hash='#/acc_ledger?type='+t+(r?'&root='+r:'')+(this.from.value?'&from='+this.from.value:'')+(this.to.value?'&to='+this.to.value:'')+((this.txacc&&!this.txacc.checked)?'&tx=0':'')";
  const txBox = multi ? `<label class="f" style="flex:0 0 auto;flex-direction:row;gap:6px;align-items:center;min-width:0;white-space:nowrap;width:auto"><input type="checkbox" style="width:auto" name="txacc" ${txOnly ? 'checked' : ''}> إظهار الحسابات التي عليها حركة فقط</label>` : '';
  const form = (extra) => `<form class="row no-print fbar" onsubmit="${onsub}">${typeSel}${picker}<label class="f">من${dmyIn('from', from)}</label><label class="f">إلى${dmyIn('to', to)}</label>${txBox}<button>عرض</button><button type="button" class="ghost" onclick="window.print()">طباعة</button>${extra || ''}</form>`;
  const curChip = baseCur ? `<span class="cur-chip">${esc(baseCur.name)}</span>` : '';
  const period = (from || to) ? `${from ? 'من ' + from : 'من بداية الدفاتر'} ${to ? 'إلى ' + to : 'حتى اليوم'}` : 'كل الفترة — ما حددتش من/إلى';
  const netOf = (r) => Math.round((Number(r.tot_debit || 0) - Number(r.tot_credit || 0)) * 100) / 100;
  const balCell = (n) => `<td class="num">${n2(Math.abs(n))}${n ? ' <small class="muted">' + (n > 0 ? 'مدين' : 'دائن') + '</small>' : ''}</td>`;
  const emptyCard = (msg) => render('acc_ledger', `<div class="card"><h2>دفتر الأستاذ العام ${curChip}</h2>${form('')}<p class="muted">${msg}</p></div>`);
  if (!chosen && type !== 'tb') return emptyCard('اختار الحساب من القايمة فوق، وبعدها «عرض».');
  // ===== حساب فرعي: كشف حساب / كشف حركات / كشف أستاذ / كشف أستاذ بالمجاميع =====
  if (isLeaf) {
    const d = await api('/api/acc/ledger/' + chosen.id + '?from=' + from + '&to=' + to);
    const lines = d.lines || [];
    const withContra = type === 'stmt';
    const withBal = type !== 'mov';
    const head = `<tr><th>التاريخ</th><th>القيد</th><th>البيان</th>${withContra ? '<th>الحساب المقابل</th>' : ''}<th>مدين</th><th>دائن</th>${withBal ? '<th>الرصيد</th>' : ''}</tr>`;
    const cols = 3 + (withContra ? 1 : 0) + 2 + (withBal ? 1 : 0);
    let body = '';
    if (withBal) body += `<tr><td colspan="${cols - 1}">${d.opening_ref ? 'رصيد أول مدة — القيد الافتتاحي ' + esc(d.opening_ref.number) + ' بتاريخ ' + esc(d.opening_ref.date) : 'رصيد أول المدة'}</td><td class="num">${n2(d.opening)}</td></tr>`;
    if (type === 'sum') {
      let curM = '', md = 0, mc = 0, lastBal = 0, any = false;
      const flush = () => { if (!curM) return; const [y, m] = curM.split('-'); body += `<tr class="grp"><td colspan="3">مجموع ${GL_MONTHS[Number(m) - 1] || m} ${y}</td><td class="num">${n2(md)}</td><td class="num">${n2(mc)}</td><td class="num">${n2(lastBal)}</td></tr>`; md = 0; mc = 0; };
      lines.forEach((r) => { const mm = String(r.date || '').slice(0, 7); if (mm !== curM) { flush(); curM = mm; } any = true; md = Math.round((md + Number(r.debit || 0)) * 100) / 100; mc = Math.round((mc + Number(r.credit || 0)) * 100) / 100; lastBal = Number(r.balance || 0); body += `<tr><td class="num">${esc(r.date)}</td><td><a href="#/acc_jview?id=${r.journal_id}">${esc(r.number)}</a></td><td>${esc(r.memo || r.line_memo || '')}</td><td class="num">${r.debit ? n2(r.debit) : ''}</td><td class="num">${r.credit ? n2(r.credit) : ''}</td><td class="num">${n2(r.balance)}</td></tr>`; });
      if (any) flush();
    } else {
      body += lines.map((r) => `<tr><td class="num">${esc(r.date)}</td><td><a href="#/acc_jview?id=${r.journal_id}">${esc(r.number)}</a></td><td>${esc(r.memo || r.line_memo || '')}</td>${withContra ? `<td class="contra-cell" title="${esc(r.contra_full || '')}">${esc(r.contra || '—')}</td>` : ''}<td class="num">${r.debit ? n2(r.debit) : ''}</td><td class="num">${r.credit ? n2(r.credit) : ''}</td>${withBal ? `<td class="num">${n2(r.balance)}</td>` : ''}</tr>`).join('');
    }
    if (!lines.length) body += `<tr><td colspan="${cols}">لا توجد حركة في الفترة</td></tr>`;
    const foot = `<tr><td colspan="${cols - (withBal ? 3 : 2)}">الإجمالي</td><td class="num">${n2(d.tot_debit)}</td><td class="num">${n2(d.tot_credit)}</td>${withBal ? `<td class="num">${n2(d.closing)}</td>` : ''}</tr>`;
    const tname = (GL_TYPES.find((t) => t[0] === type) || ['', 'كشف حساب'])[1];
    const xbtn = `<button type="button" class="ghost" onclick="dlLedgerXlsx(${chosen.id},'${from}','${to}')">تحميل Excel</button>`;
    render('acc_ledger', `<div class="card"><h2>دفتر الأستاذ العام ${curChip}</h2>${form(xbtn)}
      <p class="muted no-print"><b>${esc(tname)}</b> — الحساب: <b>${esc(chosen.code)} ${esc(chosen.full_name || chosen.name)}</b>. الفترة: ${esc(period)}.</p>
      <div class="table-wrap"><table class="grid"><thead>${head}</thead><tbody>${body}</tbody><tfoot>${foot}</tfoot></table></div>
      <p class="no-print" style="margin-top:8px"><a href="#/acc_account?id=${chosen.id}&tab=ledger${qs}">فتح كشف الحساب الكامل (بالموظف والطرف)</a></p></div>`);
    return;
  }
  // ===== حسابات متعددة: ميزان مراجعة، أو حساب أب (شجرته بمجاميعها) =====
  const t = await api('/api/acc/trial-balance?groups=1&' + (txOnly ? 'tx=1' : 'zeros=1') + qs);
  let rowsSrc = t.rows || [];
  let baseDepth = 1;
  if (chosen) {
    const kids = {};
    (t.rows || []).forEach((r) => { (kids[r.parent_id || 0] = kids[r.parent_id || 0] || []).push(r); });
    const keep = [];
    const walk = (id) => { for (const c of kids[id] || []) { keep.push(c); walk(c.id); } };
    walk(chosen.id);
    rowsSrc = [t.rows.find((r) => String(r.id) === String(chosen.id))].filter(Boolean).concat(keep);
    baseDepth = (rowsSrc[0] || {}).depth || 1;
  }
  const isTb = type === 'tb';
  const xbtn = `<button type="button" class="ghost" onclick="dlLedgerXlsx(null,'${from}','${to}',1,'${chosen ? chosen.id : ''}',${txOnly ? 1 : 0})">تحميل Excel</button>`;
  const linkOf = (r) => `<a href="#/acc_ledger?type=${isTb ? 'tb' : 'ledger'}&root=${r.id}${qs}">${esc(r.code)} ${esc(r.name)}</a>`;
  const rows = rowsSrc.map((r) => {
    const pad = `padding-right:${8 + Math.max(0, ((r.depth || 1) - baseDepth)) * 14}px`;
    if (isTb) {
      const on = Math.round((Number(r.open_debit || 0) - Number(r.open_credit || 0)) * 100) / 100;
      const cn = Math.round((Number(r.close_debit || 0) - Number(r.close_credit || 0)) * 100) / 100;
      const cells = `<td class="num">${r.tot_debit ? n2(r.tot_debit) : '-'}</td><td class="num">${r.tot_credit ? n2(r.tot_credit) : '-'}</td>`;
      if (r.is_group) return `<tr class="grp" data-id="${r.id}" data-p="${r.parent_id || 0}" data-g="1"><td style="${pad}"><span class="tb-car" title="طي / فتح" onclick="tbToggle(${r.id},this)">▾</span> ${linkOf(r)}</td>${balCell(on)}${cells}${balCell(cn)}</tr>`;
      return `<tr data-k="${esc((r.code + ' ' + r.name).toLowerCase())}" data-p="${r.parent_id || 0}"><td style="${pad}">${linkOf(r)}</td>${balCell(on)}${cells}${balCell(cn)}</tr>`;
    }
    const n = netOf(r);
    const cells = `<td class="num">${r.tot_debit ? n2(r.tot_debit) : '-'}</td><td class="num">${r.tot_credit ? n2(r.tot_credit) : '-'}</td>${balCell(n)}`;
    if (r.is_group) return `<tr class="grp" data-id="${r.id}" data-p="${r.parent_id || 0}" data-g="1"><td style="${pad}"><span class="tb-car" title="طي / فتح" onclick="tbToggle(${r.id},this)">▾</span> ${linkOf(r)}</td>${cells}</tr>`;
    return `<tr data-k="${esc((r.code + ' ' + r.name).toLowerCase())}" data-p="${r.parent_id || 0}"><td style="${pad}">${linkOf(r)}</td>${cells}</tr>`;
  }).join('');
  let td = 0, tc = 0, to_ = 0, tcl = 0;
  rowsSrc.filter((r) => !r.is_group).forEach((r) => { td = Math.round((td + Number(r.tot_debit || 0)) * 100) / 100; tc = Math.round((tc + Number(r.tot_credit || 0)) * 100) / 100; to_ = Math.round((to_ + Number(r.open_debit || 0) - Number(r.open_credit || 0)) * 100) / 100; tcl = Math.round((tcl + Number(r.close_debit || 0) - Number(r.close_credit || 0)) * 100) / 100; });
  const netT = Math.round((td - tc) * 100) / 100;
  const head = isTb ? '<tr><th>الحساب</th><th>رصيد افتتاحي</th><th>مدين</th><th>دائن</th><th>الرصيد الختامي</th></tr>' : '<tr><th>الحساب</th><th>إجمالي مدين</th><th>إجمالي دائن</th><th>الرصيد</th></tr>';
  const foot = isTb
    ? `<tr><td>الإجمالي (الحسابات الفرعية)</td>${balCell(to_)}<td class="num">${n2(td)}</td><td class="num">${n2(tc)}</td>${balCell(tcl)}</tr>`
    : `<tr><td>الإجمالي (الحسابات الفرعية)</td><td class="num">${n2(td)}</td><td class="num">${n2(tc)}</td>${balCell(netT)}</tr>`;
  const tname = (GL_TYPES.find((x) => x[0] === type) || ['', ''])[1];
  const scope = chosen ? 'الحساب: <b>' + esc(chosen.code) + ' ' + esc(chosen.name) + '</b> — لوحده مع فروعه' : 'كل حسابات الشجرة';
  render('acc_ledger', `<div class="card"><h2>دفتر الأستاذ العام ${curChip}</h2>${form(xbtn)}
    <p class="muted no-print"><b>${esc(tname)}</b> — ${scope} (${rowsSrc.length} حساب). الفترة: ${esc(period)}.${chosen && chosen.is_group ? ' الحساب الذي اخترته حساب أب، فيُعرض بمجاميع فروعه — اختر حسابًا فرعيًا لترى حركته سطرًا بسطر.' : ''}</p>
    <div class="table-wrap"><table class="grid" id="gl-table"><thead>${head}</thead><tbody>${rows || `<tr><td colspan="5">لا توجد حركة في الفترة</td></tr>`}</tbody>
    <tfoot>${foot}</tfoot></table></div></div>`);
};
window.dlLedgerXlsx = async (id, from, to, lv, root, allAcc) => {
  try {
    const q = (id ? 'id=' + id : '') + (from ? '&from=' + from : '') + (to ? '&to=' + to : '') + (id ? '' : '&groups=' + (lv ? '1' : '0') + (allAcc ? '&zeros=1' : '&tx=1') + (root ? '&root=' + root : ''));
    const r = await fetch('/api/acc/ledger.xlsx?' + q, { credentials: 'same-origin' });
    if (!r.ok) throw new Error('تعذّر تحميل الملف');
    const blob = await r.blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = (id ? 'كشف-حساب' : 'دفتر-الأستاذ') + (from || to ? '-' + (from || '') + '_' + (to || '') : '') + '.xlsx';
    document.body.appendChild(a); a.click(); a.remove();
  } catch (e) { toast(e.message, true); }
};
window.glFilter = (q) => {
  const v = String(q || '').trim().toLowerCase();
  document.querySelectorAll('#gl-table tbody tr.grp').forEach((r) => { r.style.display = v ? 'none' : ''; });
  document.querySelectorAll('#gl-table tbody tr[data-k]').forEach((r) => { r.style.display = (!v || r.dataset.k.indexOf(v) >= 0) ? '' : 'none'; });
};

// حساب رصيده الافتتاحي جاي من مديوله (مش من مسودة يدوية)
const accObModule = (a) => {
  if (!a) return '';
  if (a.party_id) return 'كارت الطرف (شاشة العملاء/الموردين)';
  const m = { ar: 'كارت العملاء', ap: 'كارت الموردين', inventory: 'شاشة المخزون', cheque: 'شاشة أوراق القبض', notes_pay: 'شاشة أوراق الدفع', fixed: 'شاشة الأصول الثابتة', accum_dep: 'شاشة الأصول الثابتة' };
  return m[String(a.system_key || '')] || '';
};
// ---- صفحة الحساب: كشف الحساب / الرصيد الافتتاحي / بيانات الحساب ----
VIEWS.acc_account = async () => {
  const sp = spOf(), id = sp.get('id'), tab = sp.get('tab') || 'ledger';
  const from = sp.get('from') || '', to = sp.get('to') || '';
  if (!id) {
    const accs = (await api('/api/acc/accounts')).filter((a) => !a.is_group);
    const opt = (a) => `<option value="${a.id}">${esc(a.code)} - ${esc(a.full_name || a.name)}</option>`;
    const grp = (type, lbl) => { const list = accs.filter((a) => a.type === type); return list.length ? `<optgroup label="${lbl}">${list.map(opt).join('')}</optgroup>` : ''; };
    const f0 = sp.get('from') || '', t0 = sp.get('to') || '';
    render('acc_account', `<div class="card"><h2>كشف الحساب</h2>
      <form class="row no-print fbar" onsubmit="event.preventDefault();const v=this.acc.value;if(!v){toast('اختار الحساب الأول',true);return;}location.hash='#/acc_account?id='+v+'&tab=ledger'+(this.from.value?'&from='+this.from.value:'')+(this.to.value?'&to='+this.to.value:'')">
        <label class="f" style="flex:1 1 280px;min-width:200px">الحساب<select name="acc"><option value="">— اكتب اسم الحساب أو الكود —</option>${grp('asset', 'أصول')}${grp('liability', 'التزامات')}${grp('equity', 'حقوق ملكية')}${grp('revenue', 'إيرادات')}${grp('expense', 'مصروفات')}</select></label>
        <label class="f">من<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(f0)}" onchange="dtSync(this)" style="flex:1 1 auto;min-width:60px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="from" value="${f0}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="flex:0 0 auto;width:34px;min-width:34px;padding:0;line-height:1">📅</button></span></label>
        <label class="f">إلى<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(t0)}" onchange="dtSync(this)" style="flex:1 1 auto;min-width:60px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="to" value="${t0}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="flex:0 0 auto;width:34px;min-width:34px;padding:0;line-height:1">📅</button></span></label>
        <button>عرض</button>
      </form>
      <p class="muted">الشاشة بتفتح فاضية. اكتب كود الحساب أو اسمه في خانة البحث وهيطلعلك هو من الشجرة، حدد الفترة لو عايز، واضغط «عرض». أو اضغط على أي حساب من <a href="#/acc_chart">شجرة الحسابات</a>.</p></div>`);
    return;
  }
  const l = await api(`/api/acc/ledger/${id}?from=${from}&to=${to}`);
  const a = l.account;
  const dn = GL_DEBIT_NORMAL.includes(a.type);
  const tabBtn = (key, label) => `<a href="#/acc_account?id=${id}&tab=${key}" class="tab ${tab === key ? 'on' : ''}">${label}</a>`;
  let body = '';
  if (tab === 'opening') {
    const d = await api('/api/acc/opening');
    const act = d.records.find((r) => r.status === 'active');
    const mine = (d.drafts || []).find((x) => String(x.account_id) === String(id));
    const others = (d.drafts || []).filter((x) => String(x.account_id) !== String(id));
    if (act) {
      body = `<p>الأرصدة الافتتاحية متسجلة بتاريخ ${act.date}. التعديل بيتم بإلغاء القيد الافتتاحي وإعادة إدخاله من شاشة <a href="#/acc_opening">الأرصدة الافتتاحية</a>.</p>`;
    } else if (a.is_group) {
      body = `<p class="muted">يُسجل الرصيد الافتتاحي على الحسابات الفرعية تحت هذه المجموعة، لا على المجموعة نفسها. افتح أي حساب فرعي من <a href="#/acc_chart">الشجرة</a> وسجّل رصيده.</p>`;
    } else if (accObModule(a)) {
      body = `<p style="color:#b3261e;font-weight:700">رصيد الحساب ده الافتتاحي جاي من ${esc(accObModule(a))}، ومينفعش يتكتب كسطر يدوي هنا — كده بيتحسب مرتين.</p>
      <p class="muted">سجّله من شاشته: ${a.system_key === 'cheque' || a.system_key === 'notes_pay' ? '<a href="#/acc_open_cheques">أوراق القبض والدفع</a>' : a.system_key === 'inventory' ? '<a href="#/acc_opening">الأرصدة الافتتاحية — المخزون</a>' : a.system_key === 'fixed' || a.system_key === 'accum_dep' ? '<a href="#/acc_ob_assets">الأصول الثابتة الافتتاحية</a>' : (a.party_id || a.system_key === 'ar' || a.system_key === 'ap') ? '<a href="#/acc_opening">الأرصدة الافتتاحية — العملاء والموردين</a>' : '<a href="#/acc_opening">الأرصدة الافتتاحية</a>'}.</p>`;
    } else {
      body = `<p class="muted">المبلغ اللي هتسجّله هنا بيدخل في قيد الأرصدة الافتتاحية لما يترحل من شاشة <a href="#/acc_opening">الأرصدة الافتتاحية</a>، ومش بيظهر في الدفتر قبل كده. الرصيد الحالي في الدفتر: <b>${n2(l.closing)}</b>.</p>
      <form class="row" onsubmit="event.preventDefault();saveAccOpen(${a.id},this)">
        <label class="f">المبلغ<input name="amount" type="number" step="0.01" min="0.01" inputmode="decimal" value="${mine ? mine.amount : ''}" required></label>
        <label class="f">الجانب<select name="side"><option value="D" ${(mine ? mine.side : (dn ? 'D' : 'C')) === 'D' ? 'selected' : ''}>مدين</option><option value="C" ${(mine ? mine.side : (dn ? 'D' : 'C')) === 'C' ? 'selected' : ''}>دائن</option></select></label>
        <label class="f">بيان (اختياري)<input name="memo" value="${mine ? esc(mine.memo || '') : ''}"></label>
        <button>${mine ? 'تحديث المسودة' : 'حفظ كمسودة'}</button>
        ${mine ? `<button type="button" class="ghost" onclick="delAccOpen(${a.id})">حذف المسودة</button>` : ''}
      </form>
      ${a.system_key === 'partners' ? '<p class="muted">حساب جاري الشركاء: يستخدم القيد الافتتاحي هذا المبلغ كرصيد جاري شركاء (التزام).</p>' : ''}${a.system_key === 'capital' ? '<p class="muted">حساب رأس المال: تُحتسب قيمته تلقائيًا في القيد الافتتاحي (أصول − التزامات)، لا من مسودة هنا.</p>' : ''}
      ${!dn ? '<p class="muted">هذا الحساب طبيعته دائن في الغالب، راجع الجانب قبل الحفظ.</p>' : ''}`;
    }
    if (others.length) body += `<h3>مسودات حسابات تانية</h3><div class="table-wrap"><table class="grid"><thead><tr><th>الحساب</th><th>مدين</th><th>دائن</th></tr></thead><tbody>${others.map((x) => `<tr><td><a href="#/acc_account?id=${x.account_id}&tab=opening">${esc(x.code)} ${esc(x.name)}</a></td><td class="num">${x.side === 'D' ? n2(x.amount) : ''}</td><td class="num">${x.side === 'C' ? n2(x.amount) : ''}</td></tr>`).join('')}</tbody></table></div>`;
  } else if (tab === 'details') {
    const accs = await api('/api/acc/accounts');
    const parentOpts = accParentOpts(accs, a, null);
    const sys = !!a.system_key;
    body = `<form onsubmit="event.preventDefault();saveAccDetails(${a.id},this)">
      <label class="f">اسم الحساب<input name="name" value="${esc(a.name)}" required></label>
      <label class="f">الكود<input name="code" value="${esc(a.code)}" ${sys ? 'readonly' : ''} required></label>
      <label class="f">يتبع (الحساب الأب)<select name="parent_id"><option value="">بدون (رئيسي)</option>${parentOpts}</select></label>
      <span class="muted" style="font-size:11px">لو اخترت حساب فرعي ملوش حركة ولا فروع هيتحول مجموعة أوتوماتيك عند الحفظ.</span>
      <label class="f" style="flex-direction:row;gap:8px"><input type="checkbox" name="active" ${a.active ? 'checked' : ''} ${sys ? 'disabled' : ''}> حساب نشط</label>${sys && a.active ? '<input type="hidden" name="active" value="1">' : ''}
      <div class="actions"><button>حفظ</button></div>
      ${sys ? '<p class="muted">حساب نظام: مينفعش تغيّر كوده أو توقفه، الاسم والمجموعة فقط.</p>' : ''}
      <p class="muted">النوع: ${esc(TYPE_AR[a.type] || a.type)} · ${a.is_group ? 'مجموعة' : 'حساب فرعي'} · الرصيد الحالي: ${n2(l.closing)}</p></form>`;
  } else {
    const rows = l.lines.map((r) => `<tr id="lr-${r.journal_id}"><td>${r.date}</td><td><span class="tb-car" title="عرض القيد كامل" onclick="glExpand(this,${r.journal_id})">▸</span> <a href="#/acc_jview?id=${r.journal_id}">${esc(r.number)}</a></td><td class="staff-cell">${esc(r.staff || '—')}</td><td class="party-cell">${esc(r.party || '—')}</td><td>${esc(r.memo || '')}</td><td class="contra-cell" title="${esc(r.contra_full || '')}">${esc(r.contra || '—')}</td><td class="num">${r.debit ? n2(r.debit) : ''}</td><td class="num">${r.credit ? n2(r.credit) : ''}</td><td class="num">${n2(r.balance)}</td></tr>`).join('');
    body = `<form class="row no-print" onsubmit="event.preventDefault();location.hash='#/acc_account?id=${id}&tab=ledger&from='+this.from.value+'&to='+this.to.value"><label class="f">من<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(from)}" onchange="dtSync(this)" style="flex:1 1 auto;min-width:60px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="from" value="${from}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="flex:0 0 auto;width:34px;min-width:34px;padding:0;line-height:1">📅</button></span></label><label class="f">إلى<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(to)}" onchange="dtSync(this)" style="flex:1 1 auto;min-width:60px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="to" value="${to}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="flex:0 0 auto;width:34px;min-width:34px;padding:0;line-height:1">📅</button></span></label><button>عرض</button><button type="button" class="ghost" onclick="dlLedgerXlsx(${id},'${from}','${to}')">تحميل Excel</button></form>
    <div class="row no-print" style="gap:14px;align-items:center;margin-bottom:8px"><label class="f" style="flex-direction:row;gap:8px;margin:0"><input type="checkbox" onchange="document.querySelectorAll('.staff-cell').forEach((c)=>c.style.display=this.checked?'none':'')"> إخفاء عمود الموظف</label><label class="f" style="flex-direction:row;gap:8px;margin:0"><input type="checkbox" onchange="document.querySelectorAll('.party-cell').forEach((c)=>c.style.display=this.checked?'none':'')"> إخفاء عمود الطرف</label></div>
    <div class="table-wrap"><table class="grid"><thead><tr><th>التاريخ</th><th>القيد</th><th class="staff-cell">الموظف</th><th class="party-cell">الطرف</th><th>البيان</th><th>الحساب المقابل</th><th>مدين</th><th>دائن</th><th>الرصيد</th></tr></thead><tbody>
    <tr><td colspan="8">${l.opening_ref ? 'رصيد أول مدة — القيد الافتتاحي ' + esc(l.opening_ref.number) + ' بتاريخ ' + esc(l.opening_ref.date) : 'رصيد أول المدة'}</td><td class="num">${n2(l.opening)}</td></tr>${rows}</tbody><tfoot><tr><td colspan="6" class="staff-skip">الإجمالي</td><td class="num">${n2(l.tot_debit)}</td><td class="num">${n2(l.tot_credit)}</td><td class="num">${n2(l.closing)}</td></tr></tfoot></table></div>`;
  }
  render('acc_account', `<div class="card"><div class="report-head"><h2>${esc(a.code)} ${esc(a.name)}</h2><a href="#/acc_chart"><button class="ghost sm">رجوع للشجرة</button></a></div>
    <div class="tabs no-print">${tabBtn('ledger', 'كشف الحساب')}${tabBtn('opening', 'الرصيد الافتتاحي')}${tabBtn('details', 'بيانات الحساب')}</div>
    ${body}</div>`);
};
window.saveAccOpen = async (id, form) => {
  const f = new FormData(form);
  try { await api('/api/acc/opening/drafts', 'POST', { account_id: id, amount: Number(f.get('amount')), side: f.get('side'), memo: f.get('memo') }); toast('اتحفظت المسودة'); VIEWS.acc_account(); } catch (e) { toast(e.message, true); }
};
window.delAccOpen = async (id) => {
  if (!await appConfirm('حذف مسودة الرصيد الافتتاحي للحساب ده؟')) return;
  try { await api('/api/acc/opening/drafts/' + id, 'DELETE'); toast('اتحذفت'); VIEWS.acc_account(); } catch (e) { toast(e.message, true); }
};
window.saveAccDetails = async (id, form) => {
  const f = new FormData(form);
  const b = { name: f.get('name'), code: f.get('code'), parent_id: f.get('parent_id') || null, active: !!f.get('active') };
  try { await api('/api/acc/accounts/' + id, 'PUT', b); toast('اتحفظ'); VIEWS.acc_account(); } catch (e) { toast(e.message, true); }
};

VIEWS.acc_journal = async () => {
  const js = await api('/api/acc/journal?manual=1');
  const draw = (term) => {
    const t = String(term || '').trim().toLowerCase();
    const list = js.filter((j) => !t || String(j.number).toLowerCase().includes(t) || String(j.memo || '').toLowerCase().includes(t));
    document.getElementById('jrows').innerHTML = list.map((j) => `<tr class="${j.reversed || j.reversal_of ? 'off' : ''}" style="cursor:pointer" onclick="location.hash='#/acc_jview?id=${j.id}'"><td><a href="#/acc_jview?id=${j.id}">${esc(j.number)}</a></td><td>${esc(j.memo || '')}${j.reversed ? ' <span class="tag off">معكوس</span>' : j.reversal_of ? ' <span class="tag off">عكسي</span>' : ''}</td><td class="num">${j.date}</td><td>${esc(j.branch_name || '—')}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">لا توجد قيود يدوية</td></tr>';
  };
  render('acc_journal', `<div class="card"><div class="report-head"><h2>قيود اليومية (اليدوية)</h2><button onclick="newJournal()">+ قيد يدوي</button></div>
    <label class="f no-print"><input id="jsearch" type="search" placeholder="ابحث برقم القيد أو اسمه"></label>
    <div class="table-wrap"><table class="grid"><thead><tr><th>رقم القيد</th><th>اسم القيد</th><th>التاريخ</th><th>الفرع</th></tr></thead><tbody id="jrows"></tbody></table></div>
    <p class="muted">القيود اليدوية (التسويات) بس. قيود المستندات والأرصدة الافتتاحية بتظهر كلها في <a href="#/acc_ledger">دفتر الأستاذ</a>، وقيود الفواتير والأذون من المستند نفسه.</p></div>`);
  draw('');
  document.getElementById('jsearch').oninput = (e) => draw(e.target.value);

  try {
    const drafts = await api('/api/acc/drafts');
    if (drafts.length) document.querySelector('#jrows').closest('.card').insertAdjacentHTML('afterbegin', '<div class="card" style="border:2px solid #f59e0b;margin-bottom:12px"><h3>مسودات بانتظار الترحيل (غير محسوبة في الأرصدة)</h3>' + drafts.map((d) => {
      const td = d.lines.reduce((t, l) => t + (l.debit || 0), 0);
      return `<div style="margin:8px 0"><b>${esc(d.memo || 'مسودة')}</b> · ${d.date} · الإجمالي ${n2(td)}<div class="table-wrap"><table class="grid" style="font-size:13px"><thead><tr><th>الحساب</th><th>مدين</th><th>دائن</th></tr></thead><tbody>${d.lines.map((l) => `<tr><td>${esc(l.code)} ${esc(l.account_name)}</td><td class="num">${l.debit ? n2(l.debit) : ''}</td><td class="num">${l.credit ? n2(l.credit) : ''}</td></tr>`).join('')}</tbody></table></div><button class="sm" onclick="postDraft(${d.id},'${esc(d.memo || '').replace(/'/g, '')}',${td})">ترحيل المسودة</button> <button class="sm ghost" onclick="delDraft(${d.id})">حذف</button></div>`;
    }).join('') + '</div>');
  } catch { }

};
window.postDraft = async (id, memo, total) => {
  if (!await appConfirm(`ترحيل المسودة «${memo}» بإجمالي ${n2(total)}؟ هيتسجل قيد يومية رسمي وتتحدث الأرصدة.`)) return;
  try { await api('/api/acc/drafts/' + id + '/post', 'POST', {}); toast('اترحّلت'); VIEWS.acc_journal(); } catch (e) { toast(e.message, true); }
};
window.delDraft = async (id) => {
  if (!await appConfirm('حذف المسودة؟ (غير مسجلة في الدفتر أصلًا)')) return;
  try { await api('/api/acc/drafts/' + id, 'DELETE'); toast('اتحذفت'); VIEWS.acc_journal(); } catch (e) { toast(e.message, true); }
};
// دفتر اليومية: كل القيود المرحّلة (مستندات + يدوية) مع المستند الأصلي والعملة — للقراءة بس
VIEWS.acc_jvregister = async () => {
  const sp = spOf(), from = sp.get('from') || '', to = sp.get('to') || '';
  const js = await api('/api/acc/journal' + (from || to ? '?from=' + from + '&to=' + to : ''));
  const draw = (term) => {
    const t = String(term || '').trim().toLowerCase();
    const list = js.filter((j) => !t || [j.number, j.memo, j.src_number, srcLabel(j)].some((v) => String(v || '').toLowerCase().includes(t)));
    const rows = list.map((j) => {
      const st = j.reversed ? '<span class="tag off">معكوس</span>' : j.reversal_of ? '<span class="tag off">قيد عكسي</span>' : '<span class="tag">مرحّل</span>';
      const sl = SRC_LINK[j.source_type];
      const doc = j.src_number ? (sl ? `<a href="#/${sl[0]}?id=${j.source_id}">${esc(j.src_number)}</a>` : esc(j.src_number)) : '—';
      const cur = j.cur || 'EGP';
      const fx = j.cur && Number(j.fx_total) ? n2(j.fx_total) : '';
      return `<tr class="${j.reversed || j.reversal_of ? 'off' : ''}" style="cursor:pointer" onclick="location.hash='#/acc_jview?id=${j.id}'"><td><a href="#/acc_jview?id=${j.id}">${esc(j.number)}</a></td><td class="num">${j.date}</td><td>${esc(srcLabel(j))}</td><td>${doc}</td><td>${esc(cur)}</td><td class="num">${fx}</td><td class="num">${n2(j.total)}</td><td>${st}</td></tr>`;
    }).join('');
    document.getElementById('jrrows').innerHTML = rows || '<tr><td colspan="8" class="muted">لا توجد قيود في هذه الفترة</td></tr>';
    const sum = list.reduce((a, j) => a + Number(j.total || 0), 0);
    document.getElementById('jrsum').textContent = n2(sum);
    document.getElementById('jrcount').textContent = list.length;
  };
  render('acc_jvregister', `<div class="card print-area"><div class="report-head"><h2>دفتر اليومية</h2></div>${rpForm('acc_jvregister', sp)}${rpBar()}
    <label class="f no-print"><input id="jrsearch" type="search" placeholder="ابحث برقم القيد أو المستند أو البيان"></label>
    <div class="table-wrap"><table class="grid"><thead><tr><th>رقم القيد</th><th>التاريخ</th><th>نوع المستند</th><th>المستند</th><th>العملة</th><th>المبلغ بالعملة</th><th>المبلغ (ج.م)</th><th>الحالة</th></tr></thead>
    <tbody id="jrrows"></tbody>
    <tfoot><tr><td colspan="6"><b>الإجمالي (<span id="jrcount"></span> قيد)</b></td><td class="num"><b id="jrsum"></b></td><td></td></tr></tfoot></table></div>
    <p class="muted">كل القيود المرحّلة: قيود الفواتير والأذون والتحصيل والسدادات مع القيود اليدوية، وكل قيد جانب رقمه المستند اللي عمله. دوس على رقم القيد تشوف بنوده.</p></div>`);
  draw('');
  document.getElementById('jrsearch').oninput = (e) => draw(e.target.value);
};
VIEWS.acc_jview = async () => {
  if (!spOf().get('id')) return needDoc('acc_jview', 'عرض القيد', 'اختار القيد من دفتر اليومية أو من كشف الحساب الأول.', '#/acc_journal', 'دفتر اليومية');
  const j = await api('/api/acc/journal/' + spOf().get('id'));
  const rows = j.lines.map((l) => `<tr><td>${esc(l.code)} ${esc(l.account_name)}${l.party_name && !String(l.account_name || '').includes(l.party_name) ? ' · ' + esc(l.party_name) : ''}${l.memo ? '<div class="muted" style="font-size:.85em">' + esc(l.memo) + '</div>' : ''}</td><td class="num">${l.debit ? n2(l.debit) : ''}</td><td class="num">${l.credit ? n2(l.credit) : ''}</td></tr>`).join('');
  if (!state.settings.company_name) { try { state.settings = await api('/api/settings'); } catch {} }
  const sl = SRC_LINK[j.source_type];
  const tD = j.lines.reduce((t, l) => t + (l.debit || 0), 0), tC = j.lines.reduce((t, l) => t + (l.credit || 0), 0);
  // v975: الرجوع بيرجع للمصدر اللى اتفتح منه القيد (كشف العهدة/الفاتورة/دفتر اليومية)
  const fromRaw = (spOf().get('from') || '').replace(/['"<>]/g, '');
  const backHash = fromRaw ? '#/' + fromRaw : '#/acc_journal';
  render('acc_jview', `<div class="no-print docbar"><button class="ghost sm" onclick="location.hash='${backHash}'">رجوع</button><button class="sm" onclick="window.print()">طباعة القيد</button><button class="sm ghost" onclick="printForm('journal',${j.id})">🖨 فورم الطباعة</button>${sl && j.source_id ? `<button class="sm ghost" onclick="location.hash='#/${sl[0]}?id=${j.source_id}'">فتح ${sl[1]} المصدر</button>` : ''}</div>
    <div class="card print-area">${sheetJournal(j, { typeLabel: srcLabel(j), ref: j.src_number || '', cc: j.cc_name || '' })}</div>
    <div id="jlinked" class="no-print"></div>
    ${j.manual && !j.reversed && !j.reversal_of ? `<div class="actions no-print"><button class="ghost" id="jrev">عكس القيد</button></div><p class="muted no-print" style="margin:6px 0 0;font-size:12.5px">القيود المرحّلة ما بتتعدلش ولا بتتحذف — التصحيح بقيد عكسي.</p>` : ''}<div id="jaudit" class="no-print"></div>`);
  // فاتورة مسحوبة من إذن صرف: قيد التكلفة اتسجّل وقت الصرف. هنا ورقة طباعة واحدة بتجمّعه مع قيد الفاتورة (عرض فقط، مفيش قيد جديد اتسجّل)
  if (j.source_type === 'invoice' && j.source_id && !j.reversal_of) {
    try {
      const ic = await api('/api/acc/invoice-cost?id=' + j.source_id);
      if (ic.lines.length) {
        const invJ = (await api(`/api/acc/doc-journals?type=invoice&id=${j.source_id}`)).filter((x) => x.source_type === 'delivery' && !x.reversal_of);
        const eD = ic.total, eC = ic.total;
        const xr = `<tr><td>5101 تكلفة البضاعة المباعة</td><td class="num">${n2(ic.total)}</td><td class="num"></td></tr><tr><td>1301 مخزون البضاعة</td><td class="num"></td><td class="num">${n2(ic.total)}</td></tr>`;
        const tb = document.querySelector('.print-area .sheet-table tbody'), tf = document.querySelector('.print-area .sheet-table tfoot tr');
        tb.insertAdjacentHTML('beforeend', xr);
        tf.innerHTML = `<td class="c">الإجمالي</td><td class="n">${n2(tD + eD)}</td><td class="n">${n2(tC + eC)}</td><td class="d"></td>`;
        const ttl = document.querySelector('.print-area .sheet-title h1'); if (ttl) ttl.textContent = 'ورقة قيد مجمّعة — فاتورة ' + j.number;
        const det = ic.lines.map((x) => `${esc(x.description)}: ${x.qty} × ${n2(x.unit_cost)} = ${n2(x.cost)} (إذن ${esc(x.delivery)}${x.delivery_journal ? '، قيد ' + esc(x.delivery_journal) : ''})`).join(' · ');
        document.getElementById('jlinked').innerHTML = `<p class="muted" style="margin-top:10px">ورقة مجمّعة للعرض والطباعة فقط، ليست قيدًا مسجلًا جديدًا: تجمع قيد الفاتورة ${esc(j.number)} مع تكلفة البضاعة المباعة والمخزون بكمية الفاتورة بس، وبتكلفة الصرف التي سُجلت وقتها في قيود الصرف. لم يُسجَّل شيء مرتين. التفاصيل: ${det}</p>`;
      }
    } catch (e) { /* اختياري */ }
  }
  const be = document.getElementById('jedit'); if (be) be.onclick = () => newJournal(j.id);
  const bd = document.getElementById('jdel');
  if (bd) bd.onclick = async () => { if (!await appConfirm('حذف القيد ' + j.number + ' نهائيًا؟ هيتشال من الدفاتر والأرصدة، وهيفضل مسجّل في سجل التدقيق بقيمته القديمة.')) return; try { await api('/api/acc/journal/' + j.id, 'DELETE'); toast('اتحذف'); location.hash = '#/acc_journal'; } catch (e) { toast(e.message, true); } };
  try {
    const au = await api('/api/acc/journal-audit?id=' + j.id);
    if (au.length) {
      const lab = (a) => a === 'delete' ? 'حذف' : a === 'rebuild' ? 'إعادة بناء' : a === 'rebuild-clear' ? 'إعادة بناء (مسح)' : 'تعديل';
      const tot = (o) => o && o.lines ? o.lines.reduce((t, l) => t + (l.debit || 0), 0) : 0;
      let amap = {};
      try { for (const x of await api('/api/acc/accounts')) amap[x.id] = x.code + ' ' + x.name; } catch { }
      const nm = (l) => l.account || amap[l.account_id] || ('#' + (l.account_id || ''));
      const det = (a) => {
        const f = (o) => o && o.lines ? o.lines.map((l) => esc(nm(l)) + ' ' + (l.debit ? 'م ' + n2(l.debit) : 'د ' + n2(l.credit))).join(' | ') : '—';
        if (a.action === 'delete' || a.action === 'rebuild-clear') return 'قبل: ' + f(a.old);
        return 'قبل: ' + f(a.old) + '<br>بعد: ' + f(a.new);
      };
      document.getElementById('jaudit').innerHTML = '<h3 style="margin-top:16px">سجل التعديل</h3><div class="table-wrap"><table class="grid"><thead><tr><th>العملية</th><th>الوقت</th><th>بواسطة</th><th>المبلغ</th></tr></thead><tbody>' + au.map((a) => `<tr><td>${lab(a.action)}</td><td><span dir="ltr">${(() => { const d = new Date(a.at); const p2 = (x) => String(x).padStart(2, '0'); return p2(d.getDate()) + '-' + p2(d.getMonth() + 1) + '-' + d.getFullYear() + ' · ' + p2(d.getHours()) + ':' + p2(d.getMinutes()); })()}</span></td><td>${esc(a.by_user || '—')}</td><td class="num">${n2(a.action === 'delete' || a.action === 'rebuild-clear' ? tot(a.old) : (tot(a.new) || tot(a.old)))}</td></tr><tr><td colspan="4" class="muted" style="font-size:.85em;padding-top:0">${det(a)}</td></tr>`).join('') + '</tbody></table></div>';
    }
  } catch { }
  const b = document.getElementById('jrev');
  if (b) b.onclick = async () => { if (!await appConfirm('عكس القيد؟')) return; try { await api(`/api/acc/journal/${j.id}/reverse`, 'POST', {}); toast('اتعكس'); location.hash = '#/acc_journal'; } catch (e) { toast(e.message, true); } };
};
window.newJournal = async (editId) => {
  // v1046: أي فشل في تحميل بيانات القيد كان بيخلي الزرار مايفتحش حاجة بدون أي رسالة
  let ej = null, all = [], custs = [], supps = [];
  try {
    showLoading();
    ej = editId ? await api('/api/acc/journal/' + editId) : null;
    all = (await api('/api/acc/accounts')).filter((a) => a.active && !a.party_id);
  } catch (e) { hideLoading(); return toast(e.message || 'تعذّر تحميل بيانات القيد', true); } finally { hideLoading(); }
  const byId = Object.fromEntries(all.map((a) => [a.id, a]));
  const leaves = (gid) => all.filter((a) => !a.is_group).filter((a) => { let p = byId[a.parent_id]; while (p) { if (p.id === gid) return true; p = byId[p.parent_id]; } return false; });
  const opts = '<option value="">اختر حساب</option>' + all.filter((a) => !a.is_group || leaves(a.id).length).map((a) => `<option value="${a.id}">${a.is_group ? '📁 ' : ''}${esc(a.code)} - ${esc(a.full_name || a.name)}</option>`).join('');
  try { [custs, supps] = await Promise.all([api('/api/acc/parties?kind=customer'), api('/api/acc/parties?kind=supplier')]); } catch (e) { custs = []; supps = []; }
  let tbRows = []; try { tbRows = (await api('/api/acc/trial-balance')).rows || []; } catch { }
  const isEmp = (a) => { let p = a; while (p) { if (p.system_key === 'emp_group') return true; p = byId[p.parent_id]; } return false; };
  const nz = (x) => String(x || '').replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 1632).toLowerCase().replace(/\s+/g, ' ').trim();
  const popt = (l, t) => `<option value="">${t}</option>` + l.filter((p) => p.active !== 0).slice().sort((a, b) => String(a.name).localeCompare(String(b.name), 'ar')).map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join('');
  const arAcc = all.find((a) => a.system_key === 'ar'), apAcc = all.find((a) => a.system_key === 'ap');
  let jccList = [];
  const rowH = (l) => `<div class="jl"><select class="kind"><option value="acc">حساب</option><option value="cus">عميل</option><option value="sup">مورد</option><option value="emp">موظف</option><option value="cash">خزينة/بنك</option></select><button type="button" class="pickb ghost sm" style="display:none">اختر…</button><select class="acc">${opts}</select><input class="ssr" type="search" placeholder="ابحث في الحسابات…" style="display:none"><select class="sub" style="display:none"></select><input class="psr" type="search" placeholder="ابحث بالاسم…" style="display:none"><select class="pty" style="display:none"></select><div class="pbal" style="display:none"></div><label class="cc-wrap"><span class="cc-lab">مركز التكلفة</span><select class="cc" title="مركز التكلفة"><option value="">— بدون —</option>${jccList.map((c) => `<option value="${c.id}"${l && Number(l.cost_center_id) === Number(c.id) ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label><input class="d" type="number" step="0.01" min="0" placeholder="مدين"><input class="c" type="number" step="0.01" min="0" placeholder="دائن"><input class="m" placeholder="البيان (اختياري)" style="flex:1 1 100%"></div>`;
  const accList = (kind) => { const keys = kind === 'emp' ? ['emp_group'] : ['cash', 'bank', 'wallet']; const out = []; all.filter((a) => keys.includes(a.system_key)).forEach((a) => { if (a.is_group) out.push(...leaves(a.id)); else out.push(a); }); return out.map((a) => { const t = tbRows.find((x) => x.code === a.code); return { id: a.id, code: a.code, name: a.name, balance: t ? Number(t.debit || 0) - Number(t.credit || 0) : 0, active: 1 }; }); };
  const openPicker = (r, kind) => {
    if (kind === 'emp' || kind === 'cash') {
      const L = accList(kind), pb = modal(kind === 'emp' ? 'اختر الموظف' : 'اختر الخزينة / البنك', `<input type="search" id="pkq" placeholder="ابحث…" style="width:100%"><div class="table-wrap" style="max-height:55vh;overflow:auto"><table class="grid"><thead><tr><th>الكود</th><th>الاسم</th><th>الرصيد</th></tr></thead><tbody id="pkb"></tbody></table></div>`);
      const dr = () => { const ws = nz(pb.querySelector('#pkq').value).split(' ').filter(Boolean); pb.querySelector('#pkb').innerHTML = L.filter((p) => { const z = nz(p.code + ' ' + p.name); return ws.every((w) => z.includes(w)); }).map((p) => `<tr style="cursor:pointer" data-id="${p.id}"><td>${esc(p.code)}</td><td>${esc(p.name)}</td><td class="num">${n2(p.balance)}</td></tr>`).join('') || '<tr><td colspan="3" class="muted">لا توجد نتائج</td></tr>'; };
      dr(); pb.querySelector('#pkq').oninput = dr;
      pb.querySelector('#pkb').onclick = (e) => { const tr = e.target.closest('tr[data-id]'); if (!tr) return; const a = r.querySelector('.acc'); a.value = tr.dataset.id; a.dispatchEvent(new Event('change', { bubbles: true })); const x = L.find((q) => String(q.id) === tr.dataset.id); r.querySelector('.pickb').textContent = (kind === 'emp' ? 'موظف: ' : 'خزينة/بنك: ') + (x ? x.name : ''); pb.remove(); };
      return;
    }
    const list = (kind === 'cus' ? custs : supps).filter((p) => p.active !== 0).slice().sort((a, b) => String(a.name).localeCompare(String(b.name), 'ar'));
    const pb = modal(kind === 'cus' ? 'اختر العميل' : 'اختر المورد', `<input type="search" id="pkq" placeholder="ابحث بالاسم أو الكود…" style="width:100%"><div class="table-wrap" style="max-height:55vh;overflow:auto"><table class="grid"><thead><tr><th>الكود</th><th>الاسم</th><th>الرصيد</th></tr></thead><tbody id="pkb"></tbody></table></div>`);
    const draw = () => { const ws = nz(pb.querySelector('#pkq').value).split(' ').filter(Boolean); const hit = list.filter((p) => { const z = nz((p.code || '') + ' ' + p.name); return ws.every((w) => z.includes(w)); }); pb.querySelector('#pkb').innerHTML = hit.map((p) => `<tr style="cursor:pointer" data-id="${p.id}"><td>${esc(p.code || '')}</td><td>${esc(p.name)}</td><td class="num">${n2(p.balance || 0)}</td></tr>`).join('') || '<tr><td colspan="3" class="muted">لا توجد نتائج</td></tr>'; };
    draw(); pb.querySelector('#pkq').oninput = draw; setTimeout(() => pb.querySelector('#pkq').focus(), 50);
    pb.querySelector('#pkb').onclick = (e) => { const tr = e.target.closest('tr[data-id]'); if (!tr) return; const sel = r.querySelector('.pty'); sel.value = tr.dataset.id; sel.dispatchEvent(new Event('change', { bubbles: true })); const nm = list.find((x) => String(x.id) === tr.dataset.id); r.querySelector('.pickb').textContent = (kind === 'cus' ? 'عميل: ' : 'مورد: ') + (nm ? nm.name : ''); pb.remove(); };
  };
  const finalId = (r) => { const a = byId[r.querySelector('.acc').value]; if (!a) return 0; if (a.is_group) return Number(r.querySelector('.sub').value) || 0; return a.id; };
  const jbrs = await api('/api/acc/branches').catch(() => []);
  const jbrSel = `<label class="f">الفرع<select name="branch_id">${(jbrs || []).filter((b) => Number(b.active)).map((b) => `<option value="${b.id}"${(ej && Number(ej.branch_id) === Number(b.id)) || (!ej && Number(b.main)) ? ' selected' : ''}>${esc(b.name)}</option>`).join('')}</select></label>`;
  const jccs = await api('/api/acc/cost-centers').catch(() => []);
  jccList = (jccs || []).filter((c) => Number(c.active));
  const jccSel = `<label class="f">مركز التكلفة<select name="cost_center_id"><option value="">— بدون —</option>${(jccs || []).filter((c) => Number(c.active)).map((c) => `<option value="${c.id}"${ej && Number(ej.cost_center_id) === Number(c.id) ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>`;
  const bg = modal(ej ? 'تعديل قيد ' + ej.number : 'قيد يومية يدوي', `<form id="jF"><label class="f">التاريخ<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(ej ? ej.date : todayStr())}" onchange="dtSync(this)" style="flex:1 1 auto;min-width:60px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="date" value="${ej ? ej.date : todayStr()}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="flex:0 0 auto;width:34px;min-width:34px;padding:0;line-height:1">📅</button></span></label>${jbrSel}${jccSel}<label class="f">البيان<input name="memo" required value="${ej ? esc(ej.memo || '') : ''}"></label>
    <div id="jls">${ej ? ej.lines.map(rowH).join('') : rowH() + rowH()}</div><button type="button" class="ghost sm" id="addJl">+ بند</button><p id="jt" class="muted"></p>
    <div class="actions"><button type="submit">${ej ? 'حفظ التعديل' : 'حفظ القيد'}</button>${ej ? '' : '<button type="submit" id="jsp" class="ghost">حفظ وطباعة</button>'}<button type="button" class="ghost" onclick="this.closest('.modal-bg').remove()">إلغاء</button></div></form>`, { full: true });
  const tot = () => { let d = 0, c = 0; bg.querySelectorAll('.jl').forEach((r) => { d += Number(r.querySelector('.d').value) || 0; c += Number(r.querySelector('.c').value) || 0; }); bg.querySelector('#jt').textContent = `مدين ${n2(d)} · دائن ${n2(c)} ${Math.abs(d - c) < 0.005 ? '✓ متوازن' : '✗ الفرق ' + n2(d - c)}`; };
  const srFilter = (e) => {
    const c = e.target.classList, r = e.target.closest('.jl');
    if (r && (c.contains('psr') || c.contains('ssr'))) {
      const sel = r.querySelector(c.contains('psr') ? '.pty' : '.sub'), q = nz(e.target.value), words = q.split(' ').filter(Boolean), hit = (t) => { const z = nz(t); return words.every((w) => z.includes(w)); };
      if (!sel._all) sel._all = [...sel.options].map((o) => ({ v: o.value, t: o.textContent }));
      const keep = sel.value;
      sel.innerHTML = sel._all.filter((o) => !o.v || o.v === keep || hit(o.t)).map((o) => `<option value="${o.v}"${o.v === keep ? ' selected' : ''}>${esc(o.t)}</option>`).join('');
      { const m = sel._all.filter((o) => o.v && hit(o.t)).length; if (q) sel.options[0].textContent = m ? sel._all[0].t + ' (' + m + ' نتيجة)' : 'لا توجد نتائج'; }
      return;
    }
  };
  ['input', 'keyup', 'compositionend', 'search', 'paste'].forEach((ev) => bg.addEventListener(ev, (e) => setTimeout(() => srFilter(e), ev === 'paste' ? 50 : 0)));
  bg.addEventListener('input', (e) => { if (!e.target.classList.contains('psr') && !e.target.classList.contains('ssr')) tot(); }); tot();
  bg.addEventListener('change', (e) => {
    const cl = e.target.classList, r = e.target.closest('.jl');
    if (r && cl.contains('pty')) {
      const pb = r.querySelector('.pbal'), f0 = byId[finalId(r)], isAr = f0 && f0.system_key === 'ar', pt = (isAr ? custs : supps).find((x) => String(x.id) === e.target.value);
      if (!pt) { pb.style.display = 'none'; pb.textContent = ''; return; }
      const bal = Number(pt.balance || 0), debitSide = isAr ? bal >= 0 : bal < 0;
      pb.textContent = 'الرصيد الحالي: ' + (Math.abs(bal) < 0.005 ? 'صفر' : (debitSide ? 'مدين ' : 'دائن ') + n2(Math.abs(bal)));
      pb.style.display = ''; return;
    }
    if (!r || !(cl.contains('acc') || cl.contains('sub'))) return;
    const sub = r.querySelector('.sub'), p = r.querySelector('.pty');
    if (cl.contains('acc')) {
      const a = byId[e.target.value];
      if (a && a.is_group) { sub.innerHTML = '<option value="">اختر الحساب الفرعي</option>' + leaves(a.id).map((x) => `<option value="${x.id}">${esc(x.code)} - ${esc(x.full_name || x.name)}</option>`).join(''); sub._all = null; sub.style.display = ''; const ss = r.querySelector('.ssr'); ss.value = ''; ss.style.display = leaves(a.id).length > 6 ? '' : 'none'; }
      else { sub.innerHTML = ''; sub.style.display = 'none'; r.querySelector('.ssr').style.display = 'none'; }
    }
    const f = byId[finalId(r)], k = f && f.system_key;
    const ps = r.querySelector('.psr'); ps.value = ''; p._all = null;
    if (k === 'ar') { p.innerHTML = popt(custs, 'اختر العميل'); p.style.display = ''; ps.style.display = ''; } else if (k === 'ap') { p.innerHTML = popt(supps, 'اختر المورد'); p.style.display = ''; ps.style.display = ''; } else { p.innerHTML = ''; p.style.display = 'none'; ps.style.display = 'none'; }
    const pb2 = r.querySelector('.pbal'); pb2.style.display = 'none'; pb2.textContent = '';
    if (f && !f.is_group && isEmp(f)) { const t = tbRows.find((x) => x.code === f.code), bal = t ? Number(t.debit || 0) - Number(t.credit || 0) : 0; pb2.textContent = 'الرصيد الحالي: ' + (Math.abs(bal) < 0.005 ? 'صفر' : (bal > 0 ? 'مدين ' : 'دائن ') + n2(Math.abs(bal))); pb2.style.display = ''; }
  });
  const setKind = (r, k, pick) => {
    const acc = r.querySelector('.acc'), pb = r.querySelector('.pickb');
    r.querySelector('.kind').value = k;
    if (k === 'acc') { acc.style.display = ''; pb.style.display = 'none'; return; }
    if (k === 'emp' || k === 'cash') { acc.style.display = 'none'; pb.style.display = ''; pb.textContent = k === 'emp' ? 'اختر الموظف…' : 'اختر الخزينة/البنك…'; ['.psr', '.pty', '.ssr', '.sub'].forEach((c) => { r.querySelector(c).style.display = 'none'; }); if (pick) openPicker(r, k); return; }
    const A = k === 'cus' ? arAcc : apAcc; if (!A) return toast('حساب العملاء/الموردين غير موجود', true);
    if (pick || acc.value !== String(A.id)) { acc.value = String(A.id); acc.dispatchEvent(new Event('change', { bubbles: true })); }
    acc.style.display = 'none'; pb.style.display = ''; pb.textContent = k === 'cus' ? 'اختر العميل…' : 'اختر المورد…';
    ['.psr', '.pty'].forEach((c) => { r.querySelector(c).style.display = 'none'; });
    if (pick) openPicker(r, k);
  };
  bg.addEventListener('change', (e) => { if (e.target.classList.contains('kind')) { const r = e.target.closest('.jl'); r.querySelector('.pty').value = ''; setKind(r, e.target.value, true); } });
  bg.addEventListener('click', (e) => { if (e.target.classList.contains('pickb')) { const r = e.target.closest('.jl'); setKind(r, r.querySelector('.kind').value, true); } });
  bg.querySelector('#addJl').onclick = () => bg.querySelector('#jls').insertAdjacentHTML('beforeend', rowH());
  bg.querySelector('#jF').onsubmit = async (e) => {
    e.preventDefault();
    const rows = [...bg.querySelectorAll('.jl')];
    for (const r of rows) { if ((Number(r.querySelector('.d').value) || Number(r.querySelector('.c').value)) && !finalId(r)) return toast('اختر الحساب الفرعي في كل بند', true); }
    const lines = rows.map((r) => ({ account_id: finalId(r), party_id: Number(r.querySelector('.pty').value) || undefined, debit: Number(r.querySelector('.d').value) || 0, credit: Number(r.querySelector('.c').value) || 0, memo: r.querySelector('.m').value.trim(), cost_center_id: r.querySelector('.cc') ? (r.querySelector('.cc').value || null) : null })).filter((l) => l.account_id && (l.debit || l.credit));
    try {
      if (ej) { await api('/api/acc/journal/' + ej.id, 'PUT', { date: e.target.date.value, memo: e.target.memo.value, branch_id: e.target.branch_id ? e.target.branch_id.value : null, cost_center_id: e.target.cost_center_id ? (e.target.cost_center_id.value || null) : null, lines }); bg.remove(); toast('اتعدّل'); VIEWS.acc_jview(); }
      else { const rr = await api('/api/acc/journal', 'POST', { date: e.target.date.value, memo: e.target.memo.value, branch_id: e.target.branch_id ? e.target.branch_id.value : null, cost_center_id: e.target.cost_center_id ? (e.target.cost_center_id.value || null) : null, lines }); const pr = e.submitter && e.submitter.id === 'jsp'; bg.remove(); toast('اتسجّل'); if (pr && rr && rr.id) { location.hash = '#/acc_jview?id=' + rr.id; setTimeout(() => window.print(), 900); } else VIEWS.acc_journal(); }
    } catch (er) { toast(er.message, true); }
  };
  // تعبئة بنود القيد عند التعديل
  if (ej) {
    const rowsEl = [...bg.querySelectorAll('.jl')];
    ej.lines.forEach((l, i) => {
      const r = rowsEl[i], sel = r.querySelector('.acc');
      if (!byId[l.account_id]) { sel.insertAdjacentHTML('beforeend', `<option value="${l.account_id}">${esc(l.code)} - ${esc(l.account_name)}</option>`); }
      sel.value = String(l.account_id); sel.dispatchEvent(new Event('change', { bubbles: true }));
      if (l.party_id) { const p = r.querySelector('.pty'); if (p.options.length) { p.value = String(l.party_id); p.dispatchEvent(new Event('change', { bubbles: true })); } }
      if (l.debit) r.querySelector('.d').value = l.debit; if (l.credit) r.querySelector('.c').value = l.credit;
      if (l.memo) r.querySelector('.m').value = l.memo;
      if (l.party_id && !byId[l.account_id]) { const k = custs.some((x) => x.id === l.party_id) ? 'cus' : 'sup'; r.querySelector('.kind').value = k; sel.style.display = 'none'; const pb0 = r.querySelector('.pickb'); pb0.style.display = ''; pb0.textContent = (k === 'cus' ? 'عميل: ' : 'مورد: ') + (l.party_name || ''); }
      const fa = byId[l.account_id]; if (fa && !fa.party_id && accList('emp').concat(accList('cash')).some((x) => x.id === fa.id)) { const k = accList('emp').some((x) => x.id === fa.id) ? 'emp' : 'cash'; setKind(r, k, false); r.querySelector('.pickb').textContent = (k === 'emp' ? 'موظف: ' : 'خزينة/بنك: ') + fa.name; } else if (fa && (fa.system_key === 'ar' || fa.system_key === 'ap')) { const k = fa.system_key === 'ar' ? 'cus' : 'sup'; setKind(r, k, false); r.querySelector('.pickb').textContent = (k === 'cus' ? 'عميل: ' : 'مورد: ') + (l.party_name || ''); }
    });
    tot();
  }
};

const tbQuery = () => {
  const sp = spOf();
  let s = 'from=' + encodeURIComponent(sp.get('from') || '') + '&to=' + encodeURIComponent(sp.get('to') || '');
  if (sp.get('zeros') === '1') s += '&zeros=1';
  if (sp.get('tx') === '1') s += '&tx=1';
  if (sp.get('level')) s += '&level=' + encodeURIComponent(sp.get('level'));
  if (sp.get('type')) s += '&type=' + encodeURIComponent(sp.get('type'));
  if (sp.get('branch_id')) s += '&branch_id=' + encodeURIComponent(sp.get('branch_id'));
  if (sp.get('groups') === '1') s += '&groups=1';
  return s;
};
window.downloadTrialXlsx = async () => {
  try {
    const r = await fetch('/api/acc/trial-balance.xlsx?' + tbQuery(), { credentials: 'same-origin' });
    if (!r.ok) throw new Error('تعذّر تحميل الميزان');
    const blob = await r.blob();
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'ميزان-المراجعة' + (sp.get('from') || sp.get('to') ? '-' + (sp.get('from') || '') + '_' + (sp.get('to') || '') : '') + '.xlsx'; document.body.appendChild(a); a.click(); a.remove();
  } catch (e) { toast(e.message, true); }
};
VIEWS.acc_trial = async () => {
  const sp = spOf(), from = sp.get('from') || '', to = sp.get('to') || '';
  const zeros = sp.get('zeros') === '1', txOnly = sp.get('tx') === '1', level = sp.get('level') || '', ftype = sp.get('type') || '', branch = sp.get('branch_id') || '', groups = sp.get('groups') === '1';
  const t = await api('/api/acc/trial-balance?' + tbQuery());
  if (!state.settings.company_name) { try { state.settings = await api('/api/settings'); } catch {} }
  const n = (v) => v ? n2(v) : '-';
  const rows = t.rows.map((r) => `<tr class="${r.is_group ? 'grp' : ''}" data-id="${r.id}" data-p="${r.parent_id || 0}"${r.is_group ? ` data-g="1"` : ''}><td style="padding-right:${8 + ((r.depth || 1) - 1) * 14}px">${r.is_group ? `<span class="tb-car" onclick="tbToggle(${r.id},this)">▾</span> ` : ''}<a href="#/acc_account?id=${r.id}">${esc(r.code)} ${esc(groups ? r.name : (r.full_name || r.name))}</a></td><td class="num">${n(r.open_debit)}</td><td class="num">${n(r.open_credit)}</td><td class="num">${n(r.tot_debit)}</td><td class="num">${n(r.tot_credit)}</td><td class="num">${n(r.close_debit)}</td><td class="num">${n(r.close_credit)}</td></tr>`).join('');
  const chk = t.checks.map((c) => `<tr><td>${c.ok ? '<span class="chk-ok">✓</span>' : '<span class="chk-bad">✗</span>'} ${esc(c.name)}</td><td class="num">${n2(c.a)}</td><td class="num">${n2(c.b)}</td></tr>`).join('');
  const T = t.totals;
  // v1039: الخمس مجموعات ظاهرة دايمًا + سطر «فرق الميزان» — حقوق الملكية كانت بتختفي لو حركتها صفر
  const BT = t.by_type || {};
  const gsum = (k, f) => (BT[k] && BT[k][f]) || 0;
  // الرصيد في اتجاهه الطبيعي: الأصول والمصروفات مدين، الخصوم وحقوق الملكية والإيرادات دائن
  const CREDIT_NORMAL = ['liability', 'equity', 'revenue'];
  const gnet = (key) => CREDIT_NORMAL.includes(key) ? Math.round((gsum(key, 'close_credit') - gsum(key, 'close_debit')) * 100) / 100 : Math.round((gsum(key, 'close_debit') - gsum(key, 'close_credit')) * 100) / 100;
  const gcard = (label, key) => `<div class="card" style="padding:12px"><div class="muted" style="font-size:12.5px">${label}</div>
    <div style="font-size:19px;font-weight:700;margin-top:3px"><bdi dir="ltr">${n2(gnet(key))}</bdi></div>
    <div class="muted" style="font-size:11.5px">مدين <bdi dir="ltr">${n2(gsum(key, 'close_debit'))}</bdi> · دائن <bdi dir="ltr">${n2(gsum(key, 'close_credit'))}</bdi></div></div>`;
  const diffC = Math.round((Number(T.diff_close) || 0) * 100) / 100;
  const diffP = Math.round((Number(T.diff_period) || 0) * 100) / 100;
  const diffO = Math.round((Number(T.diff_open) || 0) * 100) / 100;
  const okAll = Math.abs(diffC) < 0.005 && Math.abs(diffP) < 0.005 && Math.abs(diffO) < 0.005;
  const groupsStrip = `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin:0 0 10px">
      ${gcard('الأصول', 'asset')}${gcard('الخصوم', 'liability')}${gcard('حقوق الملكية', 'equity')}${gcard('الإيرادات', 'revenue')}${gcard('المصروفات', 'expense')}
    </div>
    <div class="card" style="padding:12px;margin:0 0 10px;border:1px solid ${okAll ? '#bfe6d2' : '#f3c2c2'};background:${okAll ? '#f2fbf6' : '#fff5f5'}">
      <b>فرق الميزان:</b> <bdi dir="ltr">${n2(diffC)}</bdi>
      <span class="muted" style="font-size:12.5px"> (افتتاحي <bdi dir="ltr">${n2(diffO)}</bdi> · حركة الفترة <bdi dir="ltr">${n2(diffP)}</bdi>) — ${okAll ? 'الميزان متوازن' : 'فيه فرق لازم يتراجع'}</span>
    </div>`;
  const period = (from || to ? `الفترة: ${from ? 'من ' + from : 'من بداية الدفاتر'} ${to ? 'إلى ' + to : 'حتى اليوم'}` : 'الفترة: من بداية الدفاتر حتى اليوم') + (t.branch_name ? ` — الفرع: ${t.branch_name}` : ' — كل الفروع');
  const TB_TYPES = [['asset', 'أصول'], ['liability', 'خصوم'], ['equity', 'حقوق ملكية'], ['revenue', 'إيرادات'], ['expense', 'مصروفات']];
  render('acc_trial', `<div class="card print-area rep tb-print">${repHead('ميزان المراجعة العام', esc(period))}<div class="no-print">
    ${(typeof repLegacyUI === 'function' && repLegacyUI()) ? `<form class="row no-print fbar" onsubmit="event.preventDefault();let h='#/acc_trial?from='+this.from.value+'&to='+this.to.value;if(!this.hidezeros.checked)h+='&zeros=1';if(this.tx.checked)h+='&tx=1';if(this.level.value)h+='&level='+this.level.value;if(this.type.value)h+='&type='+this.type.value;if(this.branch.value)h+='&branch_id='+this.branch.value;if(this.groups.checked)h+='&groups=1';location.hash=h"><label class="f">من<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(from)}" onchange="dtSync(this)" style="flex:1 1 auto;min-width:60px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="from" value="${from}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="flex:0 0 auto;width:34px;min-width:34px;padding:0;line-height:1">📅</button></span></label><label class="f">إلى<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(to)}" onchange="dtSync(this)" style="flex:1 1 auto;min-width:60px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="to" value="${to}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="flex:0 0 auto;width:34px;min-width:34px;padding:0;line-height:1">📅</button></span></label><button>عرض</button> <button type="button" class="ghost" onclick="window.print()">طباعة / حفظ PDF</button> <button type="button" class="ghost" onclick="downloadTrialXlsx()">تحميل Excel</button>
    <div class="row tb-filters" style="gap:8px 14px;flex-wrap:wrap;align-items:flex-end;width:100%;margin-top:6px"><label style="display:flex;gap:6px;align-items:center;justify-content:flex-start"><input type="checkbox" style="width:auto" name="hidezeros" ${zeros ? '' : 'checked'}> إخفاء الأرصدة الصفرية</label><label style="display:flex;gap:6px;align-items:center;justify-content:flex-start"><input type="checkbox" style="width:auto" name="tx" ${txOnly ? 'checked' : ''}> الحسابات اللي عليها حركة فقط</label><label style="display:flex;gap:6px;align-items:center;justify-content:flex-start"><input type="checkbox" style="width:auto" name="groups" ${groups ? 'checked' : ''}> إظهار الحسابات الرئيسية</label><label class="f" style="max-width:130px">المستوى<select name="level"><option value="">الكل</option>${[1, 2, 3, 4, 5].map((l) => `<option value="${l}" ${String(l) === level ? 'selected' : ''}>${l}</option>`).join('')}</select></label><label class="f" style="max-width:150px">نوع الحساب<select name="type"><option value="">الكل</option>${TB_TYPES.map(([v, l]) => `<option value="${v}" ${v === ftype ? 'selected' : ''}>${l}</option>`).join('')}</select></label><label class="f" style="max-width:190px">الفرع<select name="branch"><option value="">كل الفروع</option>${(t.branches || []).map((b) => `<option value="${b.id}" ${String(b.id) === branch ? 'selected' : ''}>${esc(b.code)} ${esc(b.name)}</option>`).join('')}</select></label></div></form>` : rbBar({
      onsubmit: "event.preventDefault();let h='#/acc_trial?from='+this.from.value+'&to='+this.to.value;if(!this.hidezeros.checked)h+='&zeros=1';if(this.tx.checked)h+='&tx=1';if(this.level.value)h+='&level='+this.level.value;if(this.type.value)h+='&type='+this.type.value;if(this.branch.value)h+='&branch_id='+this.branch.value;if(this.groups.checked)h+='&groups=1';location.hash=h",
      main: rbDate('from', 'من', from) + rbDate('to', 'إلى', to),
      opts: `<label><input type="checkbox" name="hidezeros" ${zeros ? '' : 'checked'}> إخفاء الأرصدة الصفرية</label><label><input type="checkbox" name="tx" ${txOnly ? 'checked' : ''}> الحسابات اللي عليها حركة فقط</label><label><input type="checkbox" name="groups" ${groups ? 'checked' : ''}> إظهار الحسابات الرئيسية</label><label>المستوى<select name="level"><option value="">الكل</option>${[1, 2, 3, 4, 5].map((l) => `<option value="${l}" ${String(l) === level ? 'selected' : ''}>${l}</option>`).join('')}</select></label><label>نوع الحساب<select name="type"><option value="">الكل</option>${TB_TYPES.map(([v, l]) => `<option value="${v}" ${v === ftype ? 'selected' : ''}>${l}</option>`).join('')}</select></label><label>الفرع<select name="branch"><option value="">كل الفروع</option>${(t.branches || []).map((b) => `<option value="${b.id}" ${String(b.id) === branch ? 'selected' : ''}>${esc(b.code)} ${esc(b.name)}</option>`).join('')}</select></label>`,
      xlsx: `<button type="button" onclick="downloadTrialXlsx()">Excel</button>`
    })}
    <details class="chk-block"${t.checks.filter((c)=>!c.ok).length ? ' open' : ''}><summary><span class="cb-t">فحوصات الاتزان</span><span class="cb-n">${t.checks.filter((c)=>!c.ok).length ? 'في '+t.checks.filter((c)=>!c.ok).length+' فحص محتاج مراجعة: '+esc(t.checks.filter((c)=>!c.ok).map((c)=>c.name).join('، ')) : 'كل الفحوصات سليمة'}</span></summary><div class="table-wrap"><table class="grid"><thead><tr><th>الفحص</th><th>الدفتر (ختامي)</th><th>المقابل (ختامي)</th></tr></thead><tbody>${chk}</tbody></table>
    ${(t.party_detail && t.party_detail.length) ? `<p class="muted" style="margin:10px 0 4px;font-size:12.5px">تفصيل الفرق بالطرف — أرصدة الدفتر مقابل الأرصدة المحسوبة من المستندات:</p>
    <div class="table-wrap"><table class="grid"><thead><tr><th>النوع</th><th>الطرف</th><th class="num">الدفتر</th><th class="num">المحسوب</th><th class="num">الفرق</th></tr></thead><tbody>
    ${t.party_detail.filter((x) => Math.abs(x.diff) > 0.01).map((x) => `<tr><td>${x.kind === 'customer' ? 'عميل' : 'مورد'}</td><td>${esc(x.name)}</td><td class="num">${n2(x.ledger)}</td><td class="num">${n2(x.computed)}</td><td class="num neg">${n2(x.diff)}</td></tr>`).join('')}
    </tbody></table></div>` : ''}</div></details>${branch ? '<p class="muted">فحوصات المخزون والعملاء والموردين بتتقارن بالشركة كلها، فمش بتتعرض على ميزان فرع واحد.</p>' : ''}</div>
    <div>
    ${groupsStrip}
    <div class="table-wrap"><table class="grid tb-table"><thead>
    <tr><th rowspan="2">الحساب</th><th colspan="2">الأرصدة الافتتاحية</th><th colspan="2">ميزان المراجعة بالمجاميع</th><th colspan="2">الأرصدة الختامية</th></tr>
    <tr><th>مدين</th><th>دائن</th><th>مدين</th><th>دائن</th><th>مدين</th><th>دائن</th></tr>
    </thead><tbody>${rows || '<tr><td colspan="7">لا توجد حركة</td></tr>'}</tbody><tfoot>
    <tr><td>الإجماليات</td><td class="num">${n2(T.open_debit)}</td><td class="num">${n2(T.open_credit)}</td><td class="num">${n2(T.tot_debit)}</td><td class="num">${n2(T.tot_credit)}</td><td class="num">${n2(T.close_debit)}</td><td class="num">${n2(T.close_credit)}</td></tr>
    <tr><td>الفروقات</td><td class="num" colspan="2">${n2(T.diff_open)}</td><td class="num" colspan="2">${n2(T.diff_period)}</td><td class="num" colspan="2">${n2(T.diff_close)}</td></tr>
    <tr><td>حالة الاتزان</td><td class="num ${T.ok_open ? 'pos' : 'neg'}" colspan="2">${T.ok_open ? '✓ متوازن' : '✗ غير متوازن'}</td><td class="num ${T.ok_period ? 'pos' : 'neg'}" colspan="2">${T.ok_period ? '✓ متوازن' : '✗ غير متوازن'}</td><td class="num ${T.ok_close ? 'pos' : 'neg'}" colspan="2">${T.ok_close ? '✓ متوازن' : '✗ غير متوازن'}</td></tr>
    </tfoot></table></div></div>
    <p class="muted no-print">الحسابات الفرعية بس هي اللي بتظهر، عشان مجموع الصفوف يساوي الإجماليات ومايتضاعفش. علّم «إظهار الحسابات الرئيسية» لو عايز الشجرة كاملة (الإجماليات ما بتتغيرش). الأرصدة الافتتاحية = الرصيد قبل تاريخ «من». اضغط على أي حساب لفتح صفحته (كشف، رصيد افتتاحي، بيانات). القوائم المالية في قسم «القوائم المالية».</p></div>`);
};

// ---- ذمم الموظفين وترحيل الرواتب ----
// ===== v1041: سجل تدقيق القيود — كل تعديل أو حذف اتعمل قبل ما نمنعهم =====
VIEWS.acc_journal_audit = async () => {
  const rows = await api('/api/acc/journal-audit').catch(() => []);
  const sum = (o) => o && o.lines ? Math.round(o.lines.reduce((t, l) => t + Number(l.debit || 0), 0) * 100) / 100 : null;
  const actLabel = { edit: 'تعديل', delete: 'حذف', reverse: 'عكس' };
  const trs = (rows || []).map((r) => {
    const before = r.old, after = r.new;
    const bd = sum(before), ad = sum(after);
    const lines = (x) => x && x.lines ? x.lines.map((l) => `${esc(l.account || '')}: ${l.debit ? 'مدين ' + n2(l.debit) : 'دائن ' + n2(l.credit)}`).join('<br>') : '<span class="muted">—</span>';
    return `<tr><td>${esc(String(r.at || '').slice(0, 16).replace('T', ' '))}</td>
      <td>${esc(r.number || '')}</td>
      <td>${actLabel[r.action] || esc(r.action || '')}</td>
      <td>${esc(r.by_user || '')}</td>
      <td class="num">${bd == null ? '—' : n2(bd)}${ad == null ? '' : ' ← ' + n2(ad)}</td>
      <td style="font-size:12px">${lines(before)}</td></tr>`;
  }).join('');
  render('acc_journal_audit', `<div class="card"><div class="report-head"><h2>سجل تدقيق القيود</h2>
    <div class="row no-print" style="gap:8px"><button class="sm ghost" onclick="window.print()">طباعة</button><a class="sm ghost" href="#/acc_journal" style="text-decoration:none;display:inline-block;padding:8px 14px">قيود اليومية</a></div></div>
    <p class="muted" style="margin:0 0 12px;font-size:13px">كل تعديل أو حذف اتعمل على قيد، بقيمته قبل وبعد ومين عمله. من هنا ورايح القيود المرحّلة ما بتتعدلش ولا بتتحذف — التصحيح بقيد عكسي.</p>
    <div class="sc-lwrap" style="overflow:auto"><table class="tbl sc-ltbl cs-tbl"><thead><tr><th>الوقت</th><th>القيد</th><th>العملية</th><th>المستخدم</th><th class="num sc-money">الإجمالي (قبل ← بعد)</th><th>تفاصيل القيد قبل التغيير</th></tr></thead>
    <tbody>${trs || '<tr><td colspan="6" class="muted">مفيش تعديلات أو حذف مسجّلة.</td></tr>'}</tbody></table></div></div>`);
};

VIEWS.acc_emps = async () => {
  const d = await api('/api/acc/emp-accounts');
  const cm = thisMonth();
  const mrows = d.months.map((m) => `<tr><td>${m.month}</td><td class="num">${n2(m.net_total)}</td><td class="num">${n2(m.paid_total)} <small class="muted">(${m.vouchers} سند)</small></td><td class="num ${m.remaining > 0.005 ? 'neg' : ''}">${n2(m.remaining)}</td><td><button class="sm ghost" onclick="payrollMonthView('${m.month}')">تفاصيل</button>${m.posted ? ' <small class="muted">(فيه ' + m.posted + ' قيد رواتب قديم)</small>' : ''}</td></tr>`).join('');
  const rows = d.employees.map((e) => `<tr class="${e.active ? '' : 'off'}"><td>${esc(e.name)}</td><td class="num">${e.balance > 0 ? n2(e.balance) : '-'}</td><td class="num">${e.balance < 0 ? n2(-e.balance) : '-'}</td><td class="num">${e.advances_open ? n2(e.advances_open) : '-'}</td>
    <td>${e.account_id ? `<a href="#/acc_ledger?id=${e.account_id}">كشف</a> ` : ''}${e.pay_block ? `<button class="ghost sm" disabled title="${esc(e.pay_block)}" style="opacity:.5;cursor:not-allowed">صرف</button> <small class="muted">بعد ترحيل الاستحقاق</small>` : `<button class="ghost sm" onclick="payEmp(${e.employee_id},'${esc(e.name).replace(/'/g, '')}',${Math.max(0, e.balance)})">صرف</button>`}</td></tr>`).join('');
  render('acc_emps', `<div class="card"><h2>ذمم الموظفين والرواتب</h2>
    <p class="muted">كل موظف له حساب فرعي في الشجرة تحت «ذمم الموظفين». الرصيد الدائن = مستحق للموظف. المدين = عليه (سلف). السلفة بتتسجّل أول ما تتضاف في الموارد البشرية. مصروف الرواتب (6101) بيتسجّل من قيد استحقاق الشهر، والسداد بيتسجّل بقيد سداد أو بسند صرف راتب. صفحة الرواتب بتحسب الصافي وبتقارنه باللي اتصرف فعلًا من الدفتر، ومبتقيّدش حاجة بنفسها. حسابات الموظفين هنا للسلف والعهد والخصومات.</p>
    
    <h3>رواتب الشهور مقابل سندات الصرف</h3>
    <div class="table-wrap"><table class="grid"><thead><tr><th>الشهر</th><th>صافي الرواتب المحسوب</th><th>اتصرف بسندات رواتب</th><th>المتبقي</th><th></th></tr></thead><tbody>${mrows || '<tr><td colspan="5">لا توجد رواتب محسوبة بعد (احسبها من صفحة الرواتب)</td></tr>'}</tbody></table></div>
    <h3>أرصدة الموظفين</h3>
    <div class="table-wrap"><table class="grid"><thead><tr><th>الموظف</th><th>مستحق له</th><th>عليه</th><th>سلف مفتوحة</th><th></th></tr></thead><tbody>${rows}</tbody></table></div></div>`);
};
window.payrollMonthView = async (m) => {
  const d = await api('/api/acc/payroll-preview?month=' + m);
  let jr = { journals: [] };
  try { jr = await api('/api/payroll/' + m + '/journals'); } catch (e) { /* لا توجد قيود للشهر */ }
  const accJ = (jr.journals || []).find((x) => x.source_type === 'payroll_accrual');
  const payJ = (jr.journals || []).find((x) => x.source_type === 'payroll_pay');
  const rows = d.employees.map((e) => `<tr><td>${esc(e.name)}</td><td class="num">${n2(e.net)}</td><td class="num">${n2(e.paid)}</td><td class="num ${e.remaining > 0.005 ? 'neg' : ''}">${n2(e.remaining)}</td><td><button class="sm ghost" onclick="openPayslip(${e.employee_id},'${m}')">قسيمة راتب</button></td></tr>`).join('');
  const vr = d.vouchers.map((v) => `<tr><td><a href="${v.link || '#/acc_voucher?no=' + encodeURIComponent(v.voucher_no)}" onclick="this.closest('.modal-bg').remove()">${esc(v.voucher_no)}</a>${v.kind === 'journal' ? ' <small class="muted">(قيد)</small>' : ''}</td><td class="num">${v.date}</td><td>${esc(v.employee_name || '')}</td><td class="num">${n2(v.amount)}</td></tr>`).join('');
  modal('رواتب ' + m, `<p class="muted">الصافي من مسير الشهر، والمسدَّد بيتجمّع من قيد سداد رواتب الشهر ومن سندات صرف الراتب لنفس الشهر. الصفحة دي معاينة ومبتقيّدش حاجة.</p>
    <div class="table-wrap"><table class="grid"><thead><tr><th>الموظف</th><th>الصافي المحسوب</th><th>اتصرف</th><th>المتبقي</th><th></th></tr></thead><tbody>${rows || '<tr><td colspan="5">لا توجد رواتب محسوبة لهذا الشهر</td></tr>'}</tbody><tfoot><tr><td>الإجمالي</td><td class="num">${n2(d.net_total)}</td><td class="num">${n2(d.paid_total)}</td><td class="num">${n2(d.remaining)}</td><td></td></tr></tfoot></table></div>
    ${vr ? `<h3>سندات الرواتب</h3><div class="table-wrap"><table class="grid"><thead><tr><th>السند</th><th>التاريخ</th><th>الموظف</th><th>المبلغ</th></tr></thead><tbody>${vr}</tbody></table></div>` : ''}
    <h3>قيود الشهر في الدفتر</h3>
    <p class="muted" style="margin:0 0 8px">${accJ ? 'قيد الاستحقاق: <b>' + esc(accJ.number) + '</b> بتاريخ ' + accJ.date : 'قيد الاستحقاق لم اترحّلش'}${payJ ? ' — قيد السداد: <b>' + esc(payJ.number) + '</b> بتاريخ ' + payJ.date : ''}</p>
    <div class="actions">
      ${accJ ? `<button type="button" onclick="document.querySelectorAll('.modal-bg').forEach(function(x){x.remove()});location.hash='#/acc_payjv?month=${m}&kind=accrual'">طباعة قيد الاستحقاق</button>` : ''}
      ${payJ ? `<button type="button" class="ghost" onclick="document.querySelectorAll('.modal-bg').forEach(function(x){x.remove()});location.hash='#/acc_payjv?month=${m}&kind=pay'">طباعة قيد السداد</button>` : ''}
      <button class="ghost" onclick="this.closest('.modal-bg').remove()">إغلاق</button>
    </div>`);
};
window.payEmp = async (id, name, owed) => {
  // v590: زرار «صرف» بيسجل طلب صرف بس (زي مسير الرواتب) — مفيش قيد ومفيش سند لحد ما الخزينة تنفذه
  const bg = modal('طلب صرف لموظف: ' + name, `<form id="pe"><label class="f">المبلغ<input name="amount" type="number" step="0.01" min="0.01" value="${owed || ''}" required></label>
    <p class="muted" style="font-size:12px;margin:0 0 8px">الطلب بيتسجل بس — الخزينة بتنفذه من «سندات القبض والصرف» → «طلبات صرف موظفين بانتظار»، وهناك تختار الخزنة أو البنك، وساعتها بيتولد سند الصرف وقيده.</p>
    <label class="f">التاريخ<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(todayStr())}" onchange="dtSync(this)" style="flex:1 1 auto;min-width:60px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="date" value="${todayStr()}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="flex:0 0 auto;width:34px;min-width:34px;padding:0;line-height:1">📅</button></span></label><label class="f">ملاحظة<input name="note"></label>
    <div class="actions"><button type="submit">تسجيل طلب الصرف</button><button type="button" class="ghost" onclick="this.closest('.modal-bg').remove()">إلغاء</button></div></form>`);
  bg.querySelector('#pe').onsubmit = async (e) => {
    e.preventDefault(); const f = new FormData(e.target);
    try { const r = await api('/api/acc/emp-payments', 'POST', { employee_id: id, amount: f.get('amount'), date: f.get('date'), note: f.get('note') });
      bg.remove(); toast(r.message || 'اتسجل طلب الصرف'); VIEWS.acc_emps(); } catch (er) { toast(er.message, true); }
  };
};


// ---- القوائم المالية (IAS 1) ----
const FS_NOTE = 'محسوبة من دفتر اليومية. بدون إقفال فترات، ونسب الضريبة لا تزال تحتاج مراجعة محاسب.';
const fsDefaults = () => { const sp = spOf(); const y = new Date().getFullYear(); return { from: sp.has('from') ? sp.get('from') : y + '-01-01', to: sp.has('to') ? sp.get('to') : todayStr() }; };
const fsN = (v) => (v < 0 ? '(' + n2(-v) + ')' : n2(v));
const fsRow = (label, v, cls = '') => `<tr class="${cls}"><td>${esc(label)}</td><td class="num">${v === '' || v == null ? '' : fsN(v)}</td></tr>`;
const fsList = (rows) => rows.map((r) => fsRow(r.name, r.amount)).join('');
const fsTabs = (cur) => `<div class="no-print" style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px">${[['acc_fs_income', 'الدخل'], ['acc_fs_position', 'المركز المالي'], ['acc_fs_cash', 'التدفقات'], ['acc_fs_equity', 'حقوق الملكية']].filter(([k]) => typeof screenAllowed !== 'function' || screenAllowed(k)).map(([k, t]) => `<button class="sm ${k === cur ? '' : 'ghost'}" onclick="location.hash='#/${k}'">${t}</button>`).join('')}</div>`;
const fsFormOld = (key, d, asOf, extraSel = '') => `<form class="row no-print" style="display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end" onsubmit="event.preventDefault();location.hash='#/${key}?from='+(this.from?this.from.value:'')+'&to='+this.to.value+(this.branch?'&branch_id='+this.branch.value:'')">${asOf ? '' : `<label class="f">من<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(d.from)}" onchange="dtSync(this)" style="flex:1 1 auto;min-width:60px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="from" value="${d.from}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="flex:0 0 auto;width:34px;min-width:34px;padding:0;line-height:1">📅</button></span></label>`}<label class="f">${asOf ? 'في تاريخ' : 'إلى'}<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(d.to)}" onchange="dtSync(this)" style="flex:1 1 auto;min-width:60px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="to" value="${d.to}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="flex:0 0 auto;width:34px;min-width:34px;padding:0;line-height:1">📅</button></span></label>${extraSel}<button>عرض</button> <button type="button" class="ghost" onclick="window.print()">طباعة</button></form>`;
const fsForm = (key, d, asOf, extraSel = '') => {
  if (typeof repLegacyUI === 'function' && repLegacyUI()) return fsFormOld(key, d, asOf, extraSel);
  const from = d.from || '', to = d.to || '';
  const extraHtml2 = String(extraSel || '').replace(/class="f"/g, 'class="rb-f"');
  state.__repFilterText = rbSelLabels(extraHtml2);
  return rbBar({
    onsubmit: `event.preventDefault();location.hash='#/${key}?from='+(this.from?this.from.value:'')+'&to='+this.to.value+(this.branch?'&branch_id='+this.branch.value:'')`,
    main: (asOf ? '' : rbDate('from', 'من', from)) + rbDate('to', asOf ? 'في تاريخ' : 'إلى', to) + extraHtml2
  });
};
// رأس موحّد لكل التقارير: اسم الشركة + عنوان التقرير + الفترة + وقت الطباعة
// سطر بيانات الشركة في ترويسة التقارير — الخانات الفاضية لا تظهر
const repCoInfo = () => {
  const s = state.settings || {};
  const phones = [s.company_phone, s.company_phone2].filter(Boolean).join(' / ');
  return [s.company_address, s.company_cr ? 'س.ت: ' + s.company_cr : '', s.company_tax_reg ? 'ر.ض: ' + s.company_tax_reg : '',
    s.company_tax_card ? 'ب.ض: ' + s.company_tax_card : '', phones ? 'ت: ' + phones : '', s.company_email, s.company_website].filter(Boolean).join(' — ');
};
const repHead = (title, sub) => `<div class="rep-head"><div class="rh-co">${(state.settings && state.settings.company_logo) ? `<img class="rh-logo" src="${esc(state.settings.company_logo)}" alt="">` : ''}${esc((state.settings && state.settings.company_name) || '')}</div>${repCoInfo() ? `<p class="rh-co-info">${esc(repCoInfo())}</p>` : ''}<div class="rh-title">${title}</div><p class="rh-sub">${sub}</p><div class="rh-meta"><span>${esc((state.settings && state.settings.currency) || 'جنيه مصري')}</span><span>طُبع في ${new Date().toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' })}</span></div></div>`;
const fsShow = (key, title, sub, body, d, asOf, warnings, formExtra = '') => {
  // سطور المصالحة (✓/✗) مش جزء من القائمة اللي بتتقرأ: بتتشال من الجسم وبتتحط جوه «إيه اللي مش داخل»
  const checks = (String(body).match(/<p[^>]*>(?:✓|✗)[\s\S]*?<\/p>/g) || []).map((x) => x.replace(/<[^>]+>/g, '').trim());
  const body2 = String(body).replace(/<p[^>]*>(?:✓|✗)[\s\S]*?<\/p>/g, '').replace(/<table class="grid"><tbody>/g, '<table class="grid rep-2col"><thead><tr><th>البيان</th><th class="num">المبلغ</th></tr></thead><tbody>');
  return render(key, `${fsTabs(key)}<div class="card print-area rep"><div class="no-print">${fsForm(key, d, asOf, formExtra)}</div>${repHead(esc(title), esc(sub))}${body2}<p class="rep-note">${esc(FS_NOTE)}</p><details class="no-print"><summary>ما الذي لا يدخل في هذه القوائم؟</summary><ul class="muted">${warnings.map((x) => `<li>${esc(x)}</li>`).join('')}${checks.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></details></div>`);
};
const fsPeriod = (d) => `عن الفترة من ${d.from || 'البداية'} إلى ${d.to || 'اليوم'} (جنيه مصري)`;
VIEWS.acc_fs_income = async () => {
  if (!state.settings || !state.settings.company_name) state.settings = await api('/api/settings');
  const d = fsDefaults(), sp = spOf(), br = sp.get('branch_id') || '', cc = sp.get('cc') || '';
  const qs = `from=${d.from}&to=${d.to}` + (br ? '&branch_id=' + encodeURIComponent(br) : '') + (cc ? '&cc=' + encodeURIComponent(cc) : '');
  const f = await api('/api/acc/fs?' + qs + '&st=income'), i = f.income;
  const brs = f.branches || [], brName = br ? String(((brs.find((b) => String(b.id) === String(br)) || {}).name) || '') : '';
  const ccs = f.cost_centers || [];
  const ccName = cc === 'none' ? 'بدون مركز تكلفة' : (cc ? String(((ccs.find((c) => String(c.id) === String(cc)) || {}).name) || '') : '');
  const brSel = `<label class="f">الفرع<select name="branch"><option value="">كل الفروع</option>${brs.map((b) => `<option value="${b.id}" ${String(b.id) === String(br) ? 'selected' : ''}>${esc(b.code)} ${esc(b.name)}</option>`).join('')}</select></label>`
    + `<label class="f">مركز التكلفة<select name="cc"><option value="">كل المراكز</option><option value="none" ${cc === 'none' ? 'selected' : ''}>بدون مركز تكلفة</option>${ccs.map((c) => `<option value="${c.id}" ${String(c.id) === String(cc) ? 'selected' : ''}>${esc(c.code)} ${esc(c.name)}</option>`).join('')}</select></label>`;
  let byBr = '';
  if (!br) {
    try {
      const x = await api('/api/acc/reports/income-by-branch?' + qs);
      const rows = (x.rows || []).filter((r) => r.revenue || r.cogs || r.expenses || r.net || r.other || r.fin || r.tax);
      if (rows.length) byBr = `<h3>قائمة الدخل بالفروع</h3><div class="table-wrap" style="max-height:none"><table class="grid"><thead><tr><th>الفرع</th><th class="num">الإيرادات</th><th class="num">تكلفة الإيرادات</th><th class="num">مجمل الربح</th><th class="num">المصروفات</th><th class="num">صافي الربح</th></tr></thead><tbody>${rows.map((r) => `<tr><td><a href="#/acc_fs_income?from=${d.from}&to=${d.to}&branch_id=${r.branch_id}">${esc(r.code)} ${esc(r.name)}</a></td><td class="num">${n2(r.revenue)}</td><td class="num">${n2(r.cogs)}</td><td class="num">${n2(r.gross)}</td><td class="num">${n2(r.expenses + r.fin + r.tax)}</td><td class="num ${r.net < 0 ? 'neg' : ''}">${n2(r.net)}</td></tr>`).join('')}</tbody><tfoot><tr><td>الإجمالي</td><td class="num">${n2(x.totals.revenue)}</td><td class="num">${n2(x.totals.cogs)}</td><td class="num">${n2(x.totals.gross)}</td><td class="num">${n2(x.totals.expenses + x.totals.fin + x.totals.tax)}</td><td class="num ${x.totals.net < 0 ? 'neg' : ''}">${n2(x.totals.net)}</td></tr></tfoot></table></div><p class="muted" style="font-size:12px">المصروفات في هذا الجدول يجمع التشغيلية والتمويلية والضريبية. اضغط على اسم الفرع لعرض قائمة الدخل الخاصة به وحدها. القيد الذي بلا فرع يُحتسب على الفرع الرئيسي.</p>`;
    } catch (e) { byBr = ''; }
  }
  // v796: مقارنات مراكز التكلفة تحت القائمة في نفس الشاشة — أعمدة متقابلة + إظهار/إخفاء (والطباعة تطلع اللي ظاهر بس)
  let byCc = '';
  if (!cc) {
    try {
      const y = await api('/api/acc/reports/income-by-cc?' + `from=${d.from}&to=${d.to}`);
      const rows = (y.rows || []).filter((r) => r.revenue || r.cogs || r.expenses || r.net || r.other || r.fin || r.tax);
      if (rows.length) {
        const lbl = (r) => r.no_center ? 'بدون مركز' : (esc(r.code || '') + ' ' + esc(r.name || '')).trim();
        const sum = (k) => rows.reduce((t, r) => t + Number(r[k] || 0), 0);
        const line = (label, k, cls = '') => `<tr class="${cls}"><td>${label}</td>${rows.map((r) => `<td class="num">${n2(Number(r[k] || 0))}</td>`).join('')}<td class="num"><b>${n2(sum(k))}</b></td></tr>`;
        byCc = `<details class="cc-block">
          <summary class="no-print"><span>مقارنة مراكز التكلفة</span><small>إظهار / إخفاء</small></summary>
          <div class="table-wrap" style="max-height:none"><table class="grid cc-cmp"><thead><tr><th>البند</th>${rows.map((r) => `<th class="num">${lbl(r)}</th>`).join('')}<th class="num">الإجمالي</th></tr></thead><tbody>
            ${line('الإيرادات', 'revenue', 'grp')}
            ${line('تكلفة الإيرادات', 'cogs')}
            ${line('مجمل الربح', 'gross', 'grp')}
            ${line('المصروفات التشغيلية', 'expenses')}
            ${line('إيرادات أخرى', 'other')}
            ${line('مصاريف تمويلية', 'fin')}
            ${line('ضريبة الدخل', 'tax')}
            ${line('صافي الربح', 'net', 'grp')}
          </tbody></table></div></details>`;
      }
    } catch (e) { byCc = ''; }
  }
  fsShow('acc_fs_income', 'قائمة الدخل' + (brName ? ' — ' + brName : '') + (ccName ? ' — ' + ccName : ''), fsPeriod(d) + (brName ? ` — فرع ${brName}` : '') + (ccName ? ` — مركز تكلفة ${ccName}` : ''), `<div class="table-wrap" style="max-height:none"><table class="grid"><tbody>
    ${fsRow('الإيرادات', '', 'grp')}${fsList(i.sales)}${fsList(i.services || [])}${fsList((i.returns || []).map((r) => ({ ...r, name: 'ناقص: ' + r.name })))}${fsRow('إجمالي الإيرادات', i.revenue, 'grp')}
    ${fsRow('تكلفة الإيرادات', '', 'grp')}${fsList(i.cogs)}${fsRow('إجمالي تكلفة الإيرادات', i.cogs_total, 'grp')}
    ${fsRow('مجمل الربح', i.gross, 'grp')}
    ${fsRow('المصروفات التشغيلية', '', 'grp')}${fsList(i.expenses)}${fsRow('إجمالي المصروفات التشغيلية', i.expenses_total, 'grp')}
    ${fsRow('الربح (الخسارة) التشغيلي', round2c(i.gross - i.expenses_total), 'grp')}
    ${i.other_income.length ? fsRow('إيرادات أخرى', '', 'grp') + fsList(i.other_income) : ''}
    ${i.fin_total ? fsRow('مصاريف تمويلية', '', 'grp') + fsList(i.fin_cost || []) + fsRow('إجمالي المصاريف التمويلية', i.fin_total, 'grp') : ''}
    ${i.tax_total ? fsRow('ضريبة الدخل', '', 'grp') + fsList(i.tax_income || []) + fsRow('إجمالي ضريبة الدخل', i.tax_total, 'grp') : ''}
    ${fsRow('صافي ربح (خسارة) الفترة', i.profit, 'grp')}</tbody></table></div>
    <p>${Math.abs(round2c(i.revenue - i.cogs_total) - round2c(i.gross)) < 0.005 ? '✓ مطابق' : '✗ غير مطابق'} الإيرادات ${n2(i.revenue)} − تكلفة الإيرادات ${n2(i.cogs_total)} = مجمل الربح ${n2(i.gross)}</p>
    ${(i.unclassified && i.unclassified.length) ? `<div class="card" style="border-color:#fed7aa;background:#fff7ed;margin:10px 0"><b>تنبيه: ${i.unclassified.length} حساب محتاج تصنيف</b><p class="muted" style="margin:4px 0 0;font-size:12.5px">الحسابات دي إيراد/مصروف ومالهاش بند في القوائم، فكانت هتقع بره قائمة الدخل. اتحسبت مؤقتًا في «أخرى» — ظبّط تصنيفها من شجرة الحسابات:</p><ul style="margin:6px 0 0;font-size:12.5px">${i.unclassified.map((x) => `<li>${esc(x.code)} — ${esc(x.name)}: ${n2(x.amount)}</li>`).join('')}</ul></div>` : ''}
    <p>${Math.abs(round2c(i.gross - i.expenses_total - (i.fin_total || 0) - (i.tax_total || 0) + (i.other_income || []).reduce((t, x) => t + x.amount, 0)) - round2c(i.profit)) < 0.005 ? '✓ مطابق' : '✗ غير مطابق'} مجمل الربح ${n2(i.gross)} − المصروفات ${n2(i.expenses_total)} − التمويل ${n2(i.fin_total || 0)} − الضريبة ${n2(i.tax_total || 0)} = صافي ربح الفترة ${n2(i.profit)}</p>${byBr}${byCc}`, d, false, f.warnings, brSel);
};
VIEWS.acc_fs_position = async () => {
  if (!state.settings || !state.settings.company_name) state.settings = await api('/api/settings');
  // v758: المركز المالي بيفتح على كل القيود المسجلة (بدون تاريخ نهاية) عشان يطابق ميزان المراجعة ودفتر الأستاذ
  const d = fsDefaults(), sp0 = spOf();
  if (!sp0.has('to')) d.to = '';
  const f = await api(`/api/acc/fs?${d.to ? 'to=' + d.to + '&' : ''}st=position`), p = f.position;
  fsShow('acc_fs_position', 'قائمة المركز المالي', `في ${d.to || 'آخر قيد مسجل'} (جنيه مصري)`, `<div class="table-wrap" style="max-height:none"><table class="grid"><tbody>
    ${fsRow('الأصول غير المتداولة', '', 'grp')}
    ${((p.fixed_assets || {}).cost_lines || []).length ? (((p.fixed_assets || {}).cost_lines || []).length > 1 ? fsRow('الأصول الثابتة — التكلفة', '', 'grp') + fsList(p.fixed_assets.cost_lines) + fsRow('إجمالي تكلفة الأصول الثابتة', p.fixed_assets.cost) : fsList(p.fixed_assets.cost_lines)) : fsRow('الأصول الثابتة — التكلفة', 0)}
    ${fsRow('مجمع الإهلاك', -((p.fixed_assets || {}).accum || 0))}
    ${fsRow('صافي الأصول الثابتة', (p.fixed_assets || {}).net || 0, 'grp')}
    ${fsList(p.other_non_current_assets || [])}
    ${fsRow('إجمالي الأصول غير المتداولة', p.total_non_current_assets || 0, 'grp')}
    ${fsRow('الأصول المتداولة', '', 'grp')}${fsList(p.current_assets || [])}${fsRow('إجمالي الأصول المتداولة', p.total_current_assets || 0, 'grp')}${fsRow('إجمالي الأصول', p.total_assets, 'grp')}
    ${fsRow('حقوق الملكية', '', 'grp')}${fsList(p.equity.filter((x) => Math.abs(x.amount) > 0.004))}
    ${fsRow('الأرباح', '', 'grp')}${fsRow('صافي ربح (خسارة) الفترة الحالية (غير مقفل)', p.unclosed_profit)}
    ${fsRow('إجمالي حقوق الملكية والأرباح', p.total_equity, 'grp')}
    ${fsRow('الخصوم المتداولة', '', 'grp')}${fsList(p.current_liabilities || [])}${fsRow('إجمالي الخصوم المتداولة', p.total_current_liabilities || 0, 'grp')}
    ${(p.non_current_liabilities || []).length ? fsRow('الخصوم غير المتداولة', '', 'grp') + fsList(p.non_current_liabilities) + fsRow('إجمالي الخصوم غير المتداولة', p.total_non_current_liabilities || 0, 'grp') : ''}
    ${fsRow('إجمالي الخصوم', p.total_liabilities, 'grp')}
    ${fsRow('إجمالي الخصوم وحقوق الملكية', round2c(p.total_liabilities + p.total_equity), 'grp')}</tbody></table></div>
    <p class="muted" style="font-size:12px">مجمع الإهلاك بيتجمع من حسابات مجمع الإهلاك اللي مجموعات الأصول بتستخدمها، وبيتخصم من التكلفة. صافي الأصول الثابتة هو اللي داخل في إجمالي الأصول غير المتداولة.</p>
    <p>${p.balanced ? '✓ مطابق: الأصول = الخصوم + حقوق الملكية' : '✗ غير مطابق: القائمة غير متزنة، راجع القيود'}</p>`, d, true, f.warnings);
};
const round2c = (x) => Math.round(x * 100) / 100;
VIEWS.acc_fs_cash = async () => {
  if (!state.settings || !state.settings.company_name) state.settings = await api('/api/settings');
  const d = fsDefaults(), f = await api(`/api/acc/fs?from=${d.from}&to=${d.to}&st=cash`), c = f.cashflow;
  const note = (t) => `<tr><td colspan="2" class="muted" style="font-size:12px;line-height:1.7">${t}</td></tr>`;
  const rows = (arr) => arr.length ? arr.map((x) => fsRow(x.name, x.cash)).join('') : fsRow('لا توجد حركة', '');
  fsShow('acc_fs_cash', 'قائمة التدفقات النقدية (الطريقة غير المباشرة)', fsPeriod(d), `<div class="table-wrap" style="max-height:none"><table class="grid"><tbody>
    ${fsRow('أ) الأنشطة التشغيلية', '', 'grp')}
    ${fsRow('صافي الربح قبل الضريبة', c.pretax)}
    ${fsRow('التسويات غير النقدية', '', 'grp')}${rows(c.noncash || [])}${fsRow('إجمالي التسويات غير النقدية', c.noncash_total || 0)}
    ${fsRow('التغير في رأس المال العامل', '', 'grp')}${rows(c.working_capital || [])}${fsRow('إجمالي التغير في رأس المال العامل', c.wc_total || 0)}
    ${fsRow('صافي النقد المتولد من الأنشطة التشغيلية', c.operating, 'grp')}
    ${fsRow('ب) الأنشطة الاستثمارية', '', 'grp')}${rows(c.investing || [])}${fsRow('صافي النقد من الأنشطة الاستثمارية', c.investing_total || 0, 'grp')}
    ${fsRow('ج) الأنشطة التمويلية', '', 'grp')}${rows(c.financing || [])}${fsRow('صافي النقد من الأنشطة التمويلية', c.financing_total || 0, 'grp')}
    ${fsRow('صافي التغير في النقدية (أ + ب + ج)', c.net_change, 'grp')}
    ${fsRow('النقدية أول الفترة', c.opening_cash)}${fsRow('النقدية آخر الفترة', c.closing_cash, 'grp')}
    ${note('الإشارة: الرقم بين قوسين يعني كاش خرج. زيادة أي أصل (مخزون أو عملاء) بتاخد كاش فبتظهر بالسالب، وزيادة الالتزامات (موردين) بتجيب كاش فبتظهر بالموجب.')}
    ${note('الفوائد والعمولات البنكية (' + n2(c.interest_paid || 0) + ') محسوبة مصروفًا داخل صافي الربح، أي ظاهرة في الأنشطة التشغيلية. هذا مسموح في معيار IAS 7، والبديل المسموح أن تُوضع في الأنشطة التمويلية.')}
    ${note('الأصول الثابتة (آلات وسيارات وكمبيوترات... إلخ) تُسجل بتكلفتها التاريخية، والإهلاك ليس نقدًا مدفوعًا فلا يُحتسب في التدفقات. لا توجد مشتريات أصول في هذه الفترة، والأصول الافتتاحية ظاهرة في المركز المالي.')}
    ${c.policy && c.policy.note ? note(c.policy.note) : ''}
    </tbody></table></div>
    <p>${Math.abs(round2c(c.operating + c.investing_total + c.financing_total) - round2c(c.net_change)) < 0.005 ? '✓ مطابق' : '✗ غير مطابق'}: تشغيلية ${n2(c.operating)} + استثمارية ${n2(c.investing_total)} + تمويلية ${n2(c.financing_total)} = صافي التغير ${n2(c.net_change)}</p>
    <p>${Math.abs(round2c(c.opening_cash + c.net_change) - round2c(c.closing_cash)) < 0.005 ? '✓ مطابق' : '✗ غير مطابق'}: النقدية أول الفترة ${n2(c.opening_cash)} + صافي التغير ${n2(c.net_change)} = النقدية آخر الفترة ${n2(c.closing_cash)}</p>
    <p>${c.reconciled ? '✓ مطابق' : '✗ غير مطابق'}: النقدية آخر الفترة ${n2(c.closing_cash)} = أرصدة الخزائن والبنوك في الدفاتر</p>`, d, false, f.warnings);
};
VIEWS.acc_fs_equity = async () => {
  if (!state.settings || !state.settings.company_name) state.settings = await api('/api/settings');
  const d = fsDefaults(), f = await api(`/api/acc/fs?from=${d.from}&to=${d.to}&st=equity`), e = f.equity;
  const r = (x) => `<tr><td>${esc(x.name)}</td><td class="num">${fsN(x.opening)}</td><td class="num">${fsN(x.profit)}</td><td class="num">${fsN(x.movement)}</td><td class="num">${fsN(x.closing)}</td></tr>`;
  fsShow('acc_fs_equity', 'قائمة التغيير في حقوق الملكية', fsPeriod(d), `<div class="table-wrap" style="max-height:none"><table class="grid"><thead><tr><th>البند</th><th>أول</th><th>ربح</th><th>حركات</th><th>آخر</th></tr></thead><tbody>${e.rows.map(r).join('')}</tbody><tfoot><tr><td>الإجمالي</td><td class="num">${fsN(e.totals.opening)}</td><td class="num">${fsN(e.totals.profit)}</td><td class="num">${fsN(e.totals.movement)}</td><td class="num">${fsN(e.totals.closing)}</td></tr></tfoot></table></div>
    <p>${Math.abs(round2c(e.totals.opening + e.totals.profit + e.totals.movement) - round2c(e.totals.closing)) < 0.005 ? '✓ مطابق' : '✗ غير مطابق'} حقوق الملكية أول الفترة ${n2(e.totals.opening)} + ربح الفترة ${n2(e.totals.profit)} + حركات ${n2(e.totals.movement)} = آخر الفترة ${n2(e.totals.closing)}</p>
    <p>${Math.abs(round2c(e.totals.closing) - round2c(f.position.total_equity)) < 0.005 ? '✓ مطابق' : '✗ غير مطابق'} آخر الفترة ${n2(e.totals.closing)} = حقوق الملكية في المركز المالي ${n2(f.position.total_equity)}</p>`, d, false, f.warnings);
};

// القيود المرتبطة بمستند (تظهر أسفل المستند)
window.jeAttach = async (type, id, emptyText) => {
  try {
    const js = await api(`/api/acc/doc-journals?type=${type}&id=${id}`);
    const card = [...document.querySelectorAll('.card')].pop();
    if (!card) return;
    card.insertAdjacentHTML('beforeend', `<div class="no-print" style="margin-top:12px"><h3>القيود المرتبطة</h3>${js.length ? `<table class="grid" style="width:auto"><tbody>${js.map((j) => `<tr class="${j.reversed || j.reversal_of ? 'off' : ''}"><td><a href="#/acc_jview?id=${j.id}">${esc(j.number)}</a></td><td class="num">${dmyD(j.date)}</td><td>${esc(j.memo || '')}</td><td class="num">${n2(j.total)}</td><td>${j.reversed ? 'معكوس' : j.reversal_of ? 'عكسي' : ''}</td></tr>`).join('')}</tbody></table>` : `<p class="muted">${emptyText || 'لا يوجد قيد لهذا المستند (الطلبية وأمر الشراء ملهمش قيد؛ القيد بيتسجل عند الإذن أو الفاتورة).'}</p>`}</div>`);
  } catch (e) { /* القيود اختيارية للعرض */ }
};

// ---- مرفقات المستندات: رفع صورة/PDF وعرضها وحذفها (بيانات المرفق، لا تمس أرقام المستند) ----
window.docAttach = async (type, id) => {
  try {
    const card = [...document.querySelectorAll('.card')].pop();
    if (!card) return;
    const boxId = 'att-box-' + type;
    const render = (rows) => {
      const list = rows.length ? rows.map((r) => `<tr><td><a href="/api/acc/attachments/${r.id}" target="_blank">${esc(r.filename)}</a></td><td class="num">${(r.byte_size / 1024).toFixed(0)} KB</td><td class="num">${esc((r.created_at || '').slice(0, 10))}</td><td><button class="btn" style="padding:2px 8px;font-size:12px" data-del-att="${r.id}">حذف</button></td></tr>`).join('') : '<tr><td colspan="4" class="muted">لا يوجد مرفقات</td></tr>';
      return `<div class="no-print" style="margin-top:12px" id="${boxId}"><h3>المرفقات</h3><table class="grid" style="width:auto"><tbody>${list}</tbody></table><div style="display:flex;gap:8px;align-items:center;margin-top:8px;flex-wrap:wrap"><input type="file" id="att-file-${type}" accept="image/*,application/pdf" style="max-width:60%"><button class="btn" id="att-up-${type}">رفع</button></div><p class="muted" style="font-size:12px;margin:4px 0 0">صورة أو PDF، حد أقصى 5 ميجا للملف (10 مرفقات للمستند)</p></div>`;
    };
    const refresh = async () => {
      const rows = await api(`/api/acc/attachments?kind=${type}&id=${id}`);
      const old = document.getElementById(boxId);
      if (old) old.remove();
      card.insertAdjacentHTML('beforeend', render(rows));
      document.getElementById(`att-up-${type}`).onclick = async () => {
        const f = document.getElementById(`att-file-${type}`).files[0];
        if (!f) return toast('اختار ملف', true);
        if (f.size > 5 * 1024 * 1024) return toast('الملف أكبر من 5 ميجا', true);
        const b64 = await new Promise((res2, rej) => { const fr = new FileReader(); fr.onload = () => res2(String(fr.result).split(',')[1]); fr.onerror = rej; fr.readAsDataURL(f); });
        try {
          await api('/api/acc/attachments', 'POST', { doc_kind: type, doc_id: id, filename: f.name || 'مرفق', mime_type: (f.type || 'image/jpeg').toLowerCase(), data_b64: b64 });
          toast('اترفع'); refresh();
        } catch (e) { toast(e.message, true); }
      };
      document.querySelectorAll('[data-del-att]').forEach((b) => { b.onclick = async () => { try { await api('/api/acc/attachments/' + b.dataset.delAtt, 'DELETE'); toast('اتحذف'); refresh(); } catch (e) { toast(e.message, true); } }; });
    };
    await refresh();
  } catch (e) { /* المرفقات اختيارية للعرض */ }
};

// ---- بحث عن كارت صنف بالاسم أو الكود (نفس منتقي البحث بتاع القيود والفواتير) ----
VIEWS.acc_itemfind = async () => {
  const items = (await api('/api/acc/items')).filter((i) => i.track_stock && i.active);
  const cats = [...new Set(items.map((i) => String(i.category || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ar'));
  const rows = items.map((i) => `<tr data-cat="${esc(String(i.category || '').trim())}"><td>${esc(i.code)}</td><td><a href="#/acc_itemcard?id=${i.id}">${esc(i.name)}</a></td><td>${esc(i.brand || '—')}</td><td>${esc(i.category || '—')}</td><td>${esc(i.unit)}</td><td class="num">${i.stock != null ? i.stock : ''}</td><td class="num"><button class="sm ghost" onclick="location.hash='#/acc_itemcard?id=${i.id}'">كارت</button></td></tr>`).join('');
  render('acc_itemfind', `
    <div class="card">
      <h2>كارت صنف</h2>
      <p class="muted">اكتب اسم الصنف أو كوده واختاره من القايمة، أو دوّر في الجدول تحت بالاسم أو الكود أو التصنيف.</p>
      <select id="icFindSel"></select>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin:10px 0 6px"><input type="search" id="icFindQ" placeholder="بحث بالكود أو الاسم أو الماركة" oninput="filterItemFind()" style="flex:1;min-width:150px"><select id="icFindCat" onchange="filterItemFind()" style="max-width:180px"><option value="">كل التصنيفات</option>${cats.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join('')}</select></div>
      <div class="table-wrap"><table class="grid" id="icFindTbl"><thead><tr><th>الكود</th><th>الصنف</th><th>الماركة</th><th>التصنيف</th><th>الوحدة</th><th>الرصيد</th><th></th></tr></thead><tbody>${rows || '<tr><td colspan="7" class="muted">لا توجد أصناف مخزنية.</td></tr>'}</tbody></table></div>
    </div>`);
  const sel = document.getElementById('icFindSel');
  sel.innerHTML = '<option value="">اختر الصنف</option>' + items.map((i) => `<option value="${i.id}">${esc(i.code)} - ${esc(i.name)}</option>`).join('');
  attachItemPicker(sel, items);
  sel.addEventListener('change', () => { if (sel.value) location.hash = '#/acc_itemcard?id=' + sel.value; });
  const inp = sel.parentNode.querySelector('.ip-input');
  if (inp) setTimeout(() => inp.focus(), 80);
};
window.filterItemFind = () => {
  const q = String((document.getElementById('icFindQ') || {}).value || '').trim().toLowerCase();
  const cat = (document.getElementById('icFindCat') || {}).value || '';
  document.querySelectorAll('#icFindTbl tbody tr').forEach((tr) => {
    const okCat = !cat || (tr.dataset.cat || '') === cat;
    tr.style.display = okCat && (!q || tr.textContent.toLowerCase().includes(q)) ? '' : 'none';
  });
};

// ---- كارت الصنف + نواقص الأصناف ----
const DOC_HASH = { invoice: '#/acc_invoice?id=', delivery: '#/acc_delivery?id=', writeoff: '#/acc_wo?id=' };
VIEWS.acc_itemcard = async () => {
  const id = new URLSearchParams(location.hash.split('?')[1] || '').get('id');
  if (!id) return needDoc('acc_itemcard', 'كارت الصنف', 'اختار الصنف من قايمة الأصناف الأول، وبعدين افتح كارته.', '#/acc_itemfind', 'الأصناف');
  const c = await api('/api/acc/items/' + id + '/card');
  const it = c.item;
  // أمين المخزن: كارت الصنف بكميات بس — أعمدة السعر والتكلفة مش بتتعرض أصلًا
  const canSeeCost = ['admin', 'accountant'].includes(state.me.role);
  const rows = c.lines.map((l) => `<tr><td class="num">${l.seq}</td><td class="num">${l.date}</td><td>${esc(l.label)}${l.inv_kind ? '<br><small class="muted">' + esc({ sale: 'فاتورة مبيعات', purchase: 'فاتورة مشتريات', return: 'مردود مبيعات', preturn: 'مردود مشتريات' }[l.inv_kind] || '') + '</small>' : ''}</td><td>${l.party ? esc(l.party) : '—'}${l.doc ? `<br><small><a href="${DOC_HASH[l.doc.type] || '#'}${l.doc.id}">${esc(l.doc.number)}</a></small>` : ''}</td><td class="num" style="color:#15803d">${l.qty > 0 ? l.qty : ''}</td><td class="num" style="color:#b91c1c">${l.qty < 0 ? -l.qty : ''}</td><td class="num"><b>${l.running}</b></td>${canSeeCost ? `<td class="num">${l.move_price ? n2(l.move_price) : ''}</td><td class="num">${l.avg_cost ? n2(l.avg_cost) : ''}</td>` : ''}<td>${esc(l.warehouse)}</td></tr>`).join('');
  render('acc_itemcard', `
    <div class="card">
      <h2>كارت الصنف: ${esc(it.code)} - ${esc(it.name)} <span style="float:left"><button class="sm ghost no-print" onclick="location.hash='#/acc_itemfind'">صنف تاني</button> <button class="sm ghost no-print" onclick="window.print()">طباعة</button></span></h2>
      <p class="muted">الوحدة: ${esc(it.unit)} · الماركة: ${esc(it.brand || '—')} · التصنيف: ${esc(it.category || 'بدون تصنيف')}${canSeeCost ? ` · سعر التجزئة: ${n2(it.price)} · سعر الجملة: ${Number(it.wholesale_price) > 0 ? n2(it.wholesale_price) : 'نفس سعر التجزئة'} · التكلفة الحالية: ${n2(it.cost)}` : ''} · حد الطلب: ${(it.min_stock || 0) > 0 ? it.min_stock : '—'}</p>
      <div class="table-wrap"><table class="grid"><thead><tr><th>م</th><th>التاريخ</th><th>النوع</th><th>الجهة</th><th>وارد</th><th>صادر</th><th>الرصيد</th>${canSeeCost ? '<th>سعر الحركة</th><th>متوسط التكلفة</th>' : ''}<th>المخزن</th></tr></thead>
      <tbody>${rows || `<tr><td colspan="${canSeeCost ? 10 : 8}" class="muted">لا توجد حركات لهذا الصنف</td></tr>`}</tbody>
      <tfoot><tr><td colspan="4"><b>الإجماليات</b></td><td class="num"><b>${c.total_in}</b></td><td class="num"><b>${c.total_out}</b></td><td class="num"><b>${c.balance}</b></td>${canSeeCost ? '<td></td><td></td>' : ''}<td></td></tr></tfoot></table></div>
    </div>`);
};
VIEWS.acc_stock_low = async () => {
  const rows = (await api('/api/acc/stock/low')).map((r) => `<tr><td>${esc(r.code)}</td><td><a href="#/acc_itemcard?id=${r.id}">${esc(r.name)}</a></td><td>${esc(r.unit)}</td><td class="num">${Math.round(r.qty * 1000) / 1000}</td><td class="num">${r.min_stock}</td><td class="num" style="color:#b91c1c;font-weight:700">${Math.round((r.min_stock - r.qty) * 1000) / 1000}</td></tr>`).join('');
  render('acc_stock_low', `
    <div class="card">
      <h2>نواقص الأصناف <button class="sm ghost no-print" style="float:left" onclick="window.print()">طباعة</button></h2>
      <p class="muted">الأصناف اللي رصيدها أقل من حد الطلب المسجل عليها (حد الطلب بيتحدد من شاشة الأصناف، زر «تعديل»).</p>
      <div class="table-wrap"><table class="grid"><thead><tr><th>الكود</th><th>الصنف</th><th>الوحدة</th><th>الرصيد الحالي</th><th>حد الطلب</th><th>العجز</th></tr></thead>
      <tbody>${rows || '<tr><td colspan="6" class="muted">لا يوجد نواقص: كل الأصناف التي لها حد طلب رصيدها كافٍ.</td></tr>'}</tbody></table></div>
    </div>`);
};

// ---- الأرصدة الافتتاحية: جدول واحد بكل الحسابات، الفرق لازم صفر قبل الترحيل ----
// العملاء والموردون والمخزون بيتسحبوا من شاشاتهم (مش بيتعدلوا هنا). مفيش إغلاق تلقائي على رأس المال.
const OPEN_ST = { rows: [], q: '', type: '', hideZero: false, date: '', data: null };
const openFsLabel = (c) => (OPEN_ST.data && OPEN_ST.data.fs_labels && OPEN_ST.data.fs_labels[c]) || '';
const openSum = () => {
  let td = 0, tc = 0;
  for (const r of OPEN_ST.rows) { td += Number(r.debit) || 0; tc += Number(r.credit) || 0; }
  td = Math.round(td * 100) / 100; tc = Math.round(tc * 100) / 100;
  return { td, tc, diff: Math.round((td - tc) * 100) / 100 };
};
function openBarHtml(td, tc, diff) {
  const ok = diff === 0, empty = !td && !tc;
  return `<div class="kpis small"><div class="kpi"><div class="kn">${n2(td)}</div><div class="kl">إجمالي المدين</div></div><div class="kpi"><div class="kn">${n2(tc)}</div><div class="kl">إجمالي الدائن</div></div><div class="kpi"><div class="kn">${n2(diff)}</div><div class="kl">الفرق</div></div></div>
    <p style="margin:4px 0 0;font-weight:700;color:${ok && !empty ? '#0a6b2d' : '#b3261e'}">${empty ? 'لا توجد أرصدة مدخلة' : ok ? '✔ متوازن — الترحيل متاح' : '✗ الفرق لازم يكون صفر قبل الترحيل'}</p>`;
}
function openTotals() {
  const s = openSum();
  const bar = document.getElementById('open-bar');
  if (bar) bar.innerHTML = openBarHtml(s.td, s.tc, s.diff);
  const btn = document.getElementById('open-post');
  if (btn) {
    const off = s.diff !== 0 || (!s.td && !s.tc);
    btn.disabled = off; btn.title = s.diff !== 0 ? 'الفرق لازم يكون صفر' : '';
    btn.style.opacity = off ? '.45' : ''; btn.style.cursor = off ? 'not-allowed' : '';
  }
}
function openRowHtml(r) {
  const fs = esc(openFsLabel(r.fs_class));
  if (r.module_backed) {
    const lbl = r.module_label || 'شاشتها';
    const dup = r.dup && Number(r.dup.amount) > 0
      ? `<div style="color:#b3261e;font-size:11px;margin-top:4px;line-height:1.5">سطر يدوي مكرر ${n2(r.dup.amount)} — بيتحسب مرتين</div><div style="margin-top:2px"><button type="button" class="ghost sm" title="امسح السطر اليدوي المكرر — الرصيد هيفضل جاي من مديوله" onclick="openDelDup(${r.account_id})">امسح</button></div>`
      : '';
    return `<tr class="off"><td>${esc(r.code)}</td><td>${esc(r.name)} <span class="muted" title="الرصيد يُسجل من شاشته، لا هنا">(${esc(lbl)})</span>${dup}</td><td class="muted">${fs}</td><td class="num">${r.debit ? n2(r.debit) : ''}</td><td class="num">${r.credit ? n2(r.credit) : ''}</td></tr>`;
  }
  if (r.source) {
    const lbl = r.source_label || (r.source === 'party' ? 'من كارت الطرف' : 'من شاشتها');
    return `<tr class="off"><td>${esc(r.code)}</td><td>${esc(r.name)} <span class="muted">(${esc(lbl)} — لا تُعدل هنا)</span></td><td class="muted">${fs}</td><td class="num">${r.debit ? n2(r.debit) : ''}</td><td class="num">${r.credit ? n2(r.credit) : ''}</td></tr>`;
  }
  return `<tr><td>${esc(r.code)}</td><td>${esc(r.name)}</td><td class="muted">${fs}</td>
    <td><input id="open-d-${r.account_id}" type="number" step="0.01" inputmode="decimal" style="max-width:130px" value="${r.debit || ''}" oninput="openSet(${r.account_id},'debit',this.value)"></td>
    <td><input id="open-c-${r.account_id}" type="number" step="0.01" inputmode="decimal" style="max-width:130px" value="${r.credit || ''}" oninput="openSet(${r.account_id},'credit',this.value)"></td></tr>`;
}
function openRows() {
  const body = document.getElementById('open-body'); if (!body) return;
  const q = (OPEN_ST.q || '').trim().toLowerCase();
  const list = OPEN_ST.rows.filter((r) => (!OPEN_ST.type || r.type === OPEN_ST.type)
    && (!OPEN_ST.hideZero || Number(r.debit) || Number(r.credit))
    && (!q || String(r.code).includes(q) || String(r.name).toLowerCase().includes(q)));
  body.innerHTML = list.length ? list.map(openRowHtml).join('') : '<tr><td colspan="5" class="muted">لا يوجد حسابات مطابقة</td></tr>';
}
window.openSet = (id, side, v) => {
  const r = OPEN_ST.rows.find((x) => x.account_id === id); if (!r) return;
  const n = Math.max(0, Math.round((Number(v) || 0) * 100) / 100);
  if (side === 'debit') { r.debit = n; if (n) { r.credit = 0; const el = document.getElementById('open-c-' + id); if (el) el.value = ''; } }
  else { r.credit = n; if (n) { r.debit = 0; const el = document.getElementById('open-d-' + id); if (el) el.value = ''; } }
  openTotals();
};
const openBodyRows = () => OPEN_ST.rows.filter((r) => !r.source && !r.module_backed && (Number(r.debit) || Number(r.credit)))
  .map((r) => ({ account_id: r.account_id, side: Number(r.credit) ? 'C' : 'D', amount: Number(r.credit) || Number(r.debit) }));
window.openDelDup = async (aid) => {
  if (!await appConfirm('مسح السطر اليدوي المكرر على هذا الحساب؟ سيبقى رصيده آتيًا من مديوله كما كان.')) return;
  try {
    await api('/api/acc/opening/drafts/' + aid, 'DELETE');
    const d = await api('/api/acc/opening/sheet');
    OPEN_ST.data = d; OPEN_ST.rows = d.rows; openRows(); openTotals();
    toast('اتمسح — الرصيد رجع من مديوله');
  } catch (e) { toast(e.message || 'خطأ', true); }
};
window.openSave = async () => {
  try {
    toast('بيتحفظ...');
    const d = await api('/api/acc/opening/sheet/save', 'POST', { rows: openBodyRows() });
    OPEN_ST.data = d; OPEN_ST.rows = d.rows; openRows(); openTotals();
    toast('اتحفظ كمسودة');
  } catch (e) { toast(e.message || 'خطأ', true); }
};
window.openPostNow = async () => {
  const s = openSum();
  if (s.diff !== 0) return toast('الفرق لازم يكون صفر قبل الترحيل', true);
  if (!await appConfirm('ترحيل الأرصدة الافتتاحية؟ سيُحدَّث القيد الافتتاحي المجمع في مكانه (لا قيد جديد).')) return;
  try {
    const r = await api('/api/acc/opening/sheet/post', 'POST', { date: OPEN_ST.date, rows: openBodyRows() });
    toast('اترحّل ✓ ' + (r.journal || ''));
    VIEWS.acc_opening();
  } catch (e) { toast(e.message || 'خطأ', true); }
};
VIEWS.acc_opening = async () => {
  const d = await api('/api/acc/opening/sheet');
  OPEN_ST.data = d; OPEN_ST.rows = d.rows; OPEN_ST.date = (d.journal && d.journal.date) || '';
  render('acc_opening', `<div class="card"><h2>الأرصدة الافتتاحية</h2>
    <p class="muted">جدول واحد بكل الحسابات الورقية. العملاء والموردون بيتسحبوا من كارت الطرف ومش بيتعدلوا هنا. الترحيل مقفول لحد ما الفرق = صفر، ولا يوجد إغلاق تلقائي على رأس المال.</p>
    <div class="row no-print" style="gap:8px;flex-wrap:wrap;align-items:flex-end">
      <label class="f">تاريخ بداية الدفاتر${obDateBox('open-date', OPEN_ST.date || '', "OPEN_ST.date = (obParseDmy(this.value) || OPEN_ST.date)")}</label>
      <label class="f">بحث<input type="search" id="open-q" placeholder="كود أو اسم" oninput="OPEN_ST.q=this.value;openRows()"></label>
      <label class="f">النوع<select id="open-type" onchange="OPEN_ST.type=this.value;openRows()">
        <option value="">الكل</option><option value="asset" ${OPEN_ST.type === 'asset' ? 'selected' : ''}>أصول</option><option value="liability" ${OPEN_ST.type === 'liability' ? 'selected' : ''}>خصوم</option><option value="equity" ${OPEN_ST.type === 'equity' ? 'selected' : ''}>حقوق ملكية</option><option value="revenue" ${OPEN_ST.type === 'revenue' ? 'selected' : ''}>إيرادات</option><option value="expense" ${OPEN_ST.type === 'expense' ? 'selected' : ''}>مصروفات</option></select></label>
      <label class="f" style="flex-direction:row;gap:6px"><input type="checkbox" ${OPEN_ST.hideZero ? 'checked' : ''} onchange="OPEN_ST.hideZero=this.checked;openRows()"> إخفاء الأصفار</label>
    </div>
    <div id="open-bar" style="position:sticky;top:0;background:#fff;padding:8px 0;z-index:2">${openBarHtml(d.total_debit, d.total_credit, d.difference)}</div>
    <div class="table-wrap" style="max-height:60vh;overflow:auto"><table class="grid"><thead><tr><th>الكود</th><th>الحساب</th><th>بند القوائم</th><th>مدين</th><th>دائن</th></tr></thead><tbody id="open-body"></tbody></table></div>
    <div class="no-print" style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap;align-items:center">
      <button id="open-post" onclick="openPostNow()" ${d.balanced && (d.total_debit || d.total_credit) ? '' : 'disabled style="opacity:.45;cursor:not-allowed"'}>ترحيل الأرصدة</button>
      <button class="secondary" onclick="openSave()">حفظ كمسودة</button>
      <button class="secondary" onclick="VIEWS.acc_opening()">تحديث</button>
      <span class="muted">${d.journal ? `القيد الحالي ${esc(d.journal.number)} بتاريخ ${esc(d.journal.date)}` : 'لا يوجد قيد افتتاحي مرحّل'}</span>
    </div>
  </div>`);
  openRows(); openTotals();
};

// ===== تقارير المبيعات: مبيعات / مردودات / إشعارات (عميل + صنف + من/إلى + عرض + طباعة + Excel) =====
// ===== أرصدة العملاء والموردين: مدين/دائن/صافي + أعمار الديون =====
const BALREP = { acc_rep_cbalances: ['customer', 'أرصدة العملاء'], acc_rep_sbalances: ['supplier', 'أرصدة الموردين'] };
Object.keys(BALREP).forEach((view) => {
  VIEWS[view] = async () => {
    const [kind, title] = BALREP[view];
    const isSup = kind === 'supplier';
    const d = await api('/api/acc/balances?kind=' + kind);
    const rows = d.rows.map((r) => `<tr><td>${esc(r.code)}</td><td><a href="#/${isSup ? 'acc_sstatement' : 'acc_cstatement'}?party=${r.id}">${esc(r.name)}</a>${r.active ? '' : ' <small class="muted">(موقوف)</small>'}</td>
      <td class="num">${n2(r.debit)}</td><td class="num">${n2(r.credit)}</td><td class="num ${r.net > 0 ? 'pos' : 'neg'}">${n2(r.net)}</td>
      <td class="num">${n2(r.d0_30)}</td><td class="num">${n2(r.d31_60)}</td><td class="num">${n2(r.d61_90)}</td><td class="num">${n2(r.d90p)}</td></tr>`).join('');
    const t = d.totals;
    render(view, `<div class="card print-area"><h2>${title}</h2>
      <div class="kpis small">
        <div class="kpi accent"><div class="kn">${n2(t.outstanding)}</div><div class="kl">${isSup ? 'مستحق للموردين' : 'مستحق على العملاء'}</div></div>
        <div class="kpi"><div class="kn">${n2(t.debit)}</div><div class="kl">إجمالي المدين</div></div>
        <div class="kpi"><div class="kn">${n2(t.credit)}</div><div class="kl">إجمالي الدائن</div></div>
        <div class="kpi"><div class="kn">${n2(t.net)}</div><div class="kl">صافي الأرصدة (${t.count} ${isSup ? 'مورد' : 'عميل'})</div></div>
      </div>
      <div class="no-print" style="margin:6px 0 12px;display:flex;gap:8px;flex-wrap:wrap"><button class="sm ghost" onclick="window.print()">طباعة</button><button class="sm ghost" onclick="location.hash='#/${isSup ? 'acc_suppliers' : 'acc_customers'}'">◀ ${isSup ? 'رجوع للموردين' : 'رجوع للعملاء'}</button></div>
      <div class="table-wrap"><table class="grid"><thead><tr><th>الكود</th><th>${isSup ? 'المورد' : 'العميل'}</th><th>مدين</th><th>دائن</th><th>الصافي</th><th>٠-٣٠ يوم</th><th>٣١-٦٠ يوم</th><th>٦١-٩٠ يوم</th><th>+٩٠ يوم</th></tr></thead>
      <tbody>${rows || '<tr><td colspan="8" class="muted">لا توجد أرصدة مفتوحة.</td></tr>'}
      ${d.rows.length ? `<tr class="grp"><td colspan="2">الإجمالي</td><td class="num">${n2(t.debit)}</td><td class="num">${n2(t.credit)}</td><td class="num">${n2(t.net)}</td><td class="num">${n2(t.d0_30)}</td><td class="num">${n2(t.d31_60)}</td><td class="num">${n2(t.d61_90)}</td><td class="num">${n2(t.d90p)}</td></tr>` : ''}</tbody></table></div>
      <p class="muted" style="margin-top:8px">${isSup ? 'الدائن = المستحق للمورد علينا (فواتير الشراء + الرصيد الافتتاحي)، والمدين = ما دفعناه أو ارتُد (السداد + مردودات المشتريات + الإشعارات).' : 'المدين = المستحق على العميل (فواتير المبيعات + الرصيد الافتتاحي)، والدائن = ما حصّلناه أو ارتُد (التحصيلات + المردودات + الإشعارات).'} رقم «${isSup ? 'مستحق للموردين' : 'مستحق على العملاء'}» = مجموع الأرصدة الموجبة بس، وده نفس رقم «نظرة عامة». أعمار الديون على المتبقي بعد التحصيلات: الفواتير من تاريخ كل فاتورة، والرصيد الافتتاحي من تاريخ قيده.</p></div>`);
  };
});

// ===== تقرير أعمار الديون المستقل: تاريخ «كما في»، تفصيل الفواتير، تصدير Excel =====
VIEWS.acc_rep_aging = async () => {
  const sp = spOf();
  const kind = sp.get('kind') === 'supplier' ? 'supplier' : 'customer';
  const isSup = kind === 'supplier';
  const asOf = sp.get('as_of') || todayStr();
  const d = await api('/api/acc/aging-report?kind=' + kind + '&as_of=' + asOf);
  const open = sp.get('open') || '';
  const rows = d.rows.map((r) => {
    const isOpen = String(open) === String(r.id);
    const sub = isOpen ? r.invoices.map((iv) => `<tr class="muted sub"><td class="txt"></td><td class="txt" colspan="2" style="padding-right:18px">${iv.id ? `<a href="#/acc_invoice?id=${iv.id}">${esc(iv.number)}</a>` : esc(iv.number)} · ${esc(iv.aged_date)}${iv.due_date ? ' (استحقاق)' : ''}</td><td class="num">${n2(iv.total)}</td><td class="num">${n2(iv.paid)}</td><td class="num">${n2(iv.returned)}</td><td class="num">${iv.days}</td><td class="num"><b>${n2(iv.open)}</b></td><td colspan="3"></td></tr>`).join('') : '';
    return `<tr><td class="txt">${esc(r.code)}</td><td class="txt"><a href="#/${isSup ? 'acc_sstatement' : 'acc_cstatement'}?party=${r.id}">${esc(r.name)}</a></td><td class="num">${r.term_days || '—'}</td>
      <td class="num">${n2(r.d0_30)}</td><td class="num">${n2(r.d31_60)}</td><td class="num">${n2(r.d61_90)}</td><td class="num">${n2(r.d90p)}</td><td class="num"><b>${n2(r.total)}</b></td>
      <td class="num">${Number(r.unallocated || 0) > 0.004 ? n2(r.unallocated) : '—'}</td><td class="num"><b>${n2(r.net)}</b></td>
      <td class="num no-print"><button class="sm ghost" onclick="location.hash='#/acc_rep_aging?kind=${kind}&as_of=${asOf}&open=${r.id}'">${isOpen ? 'إخفاء' : 'تفاصيل'}</button></td></tr>${sub}`;
  }).join('');
  const t = d.totals;
  state.__repFilterText = isSup ? 'موردين' : 'عملاء';
  render('acc_rep_aging', `<div class="card print-area rep">${repHead('أعمار الديون — ' + (isSup ? 'الموردين' : 'العملاء'), 'كما في ' + esc(asOf))}
    ${(typeof repLegacyUI === 'function' && repLegacyUI()) ? `<form class="row no-print" style="gap:8px;flex-wrap:wrap;align-items:flex-end;margin-bottom:10px" onsubmit="event.preventDefault();location.hash='#/acc_rep_aging?kind='+this.kind.value+'&as_of='+this.as_of.value">
      <label class="f">النوع<select name="kind"><option value="customer"${isSup ? '' : ' selected'}>عملاء</option><option value="supplier"${isSup ? ' selected' : ''}>موردين</option></select></label>
      <label class="f">كما في<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(esc(asOf))}" onchange="dtSync(this)" style="flex:1 1 auto;min-width:60px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="as_of" value="${esc(asOf)}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="flex:0 0 auto;width:34px;min-width:34px;padding:0;line-height:1">📅</button></span></label>
      <button class="sm" type="submit">عرض</button>
      <button class="sm ghost" type="button" onclick="window.print()">طباعة</button>
      <a class="sm ghost" style="padding:6px 10px;border:1px solid #cbd5e1;border-radius:8px" href="/api/acc/aging-report.xlsx?kind=${kind}&as_of=${asOf}">Excel</a>
    </form>` : rbBar({
      onsubmit: "event.preventDefault();location.hash='#/acc_rep_aging?kind='+this.kind.value+'&as_of='+this.as_of.value",
      main: `<label class="rb-f"><span>النوع</span><select name="kind"><option value="customer"${isSup ? '' : ' selected'}>عملاء</option><option value="supplier"${isSup ? ' selected' : ''}>موردين</option></select></label>` + rbDate('as_of', 'كما في', asOf),
      xlsx: `<a class="rb-btn" href="/api/acc/aging-report.xlsx?kind=${kind}&as_of=${asOf}">Excel</a>`
    })}
    <div class="kpis small kpis-six">
      <div class="kpi accent"><div class="kn">${n2(t.total)}</div><div class="kl">إجمالي المفتوح</div></div>
      <div class="kpi"><div class="kn">${n2(t.d0_30)}</div><div class="kl">٠-٣٠ يوم</div></div>
      <div class="kpi"><div class="kn">${n2(t.d31_60)}</div><div class="kl">٣١-٦٠ يوم</div></div>
      <div class="kpi"><div class="kn">${n2(t.d61_90)}</div><div class="kl">٦١-٩٠ يوم</div></div>
      <div class="kpi"><div class="kn">${n2(t.d90p)}</div><div class="kl">+٩٠ يوم</div></div>
      <div class="kpi"><div class="kn">${n2(t.unallocated)}</div><div class="kl">دفعات على الحساب</div></div>
    </div>
    <div class="table-wrap"><table class="grid aging-tbl">
      <colgroup><col class="c-code"><col class="c-name"><col class="c-term"><col class="c-b"><col class="c-b"><col class="c-b"><col class="c-b"><col class="c-tot"><col class="c-adv"><col class="c-tot"><col class="c-act"></colgroup>
      <thead><tr><th class="txt">الكود</th><th class="txt">${isSup ? 'المورد' : 'العميل'}</th><th class="num">أيام الأجل</th><th class="num">٠-٣٠</th><th class="num">٣١-٦٠</th><th class="num">٦١-٩٠</th><th class="num">+٩٠</th><th class="num">الإجمالي</th><th class="num">دفعات على الحساب</th><th class="num">الصافي</th><th class="txt no-print"></th></tr></thead>
    <tbody>${rows || '<tr><td colspan="11" class="muted">لا توجد أرصدة مفتوحة في هذا التاريخ.</td></tr>'}
    ${d.rows.length ? `<tr class="grp"><td class="txt" colspan="3">الإجمالي</td><td class="num">${n2(t.d0_30)}</td><td class="num">${n2(t.d31_60)}</td><td class="num">${n2(t.d61_90)}</td><td class="num">${n2(t.d90p)}</td><td class="num">${n2(t.total)}</td><td class="num">${n2(t.unallocated)}</td><td class="num">${n2((Number(t.total) || 0) - (Number(t.unallocated) || 0))}</td><td></td></tr>` : ''}</tbody></table></div>
    <p class="muted" style="margin-top:8px">التعمير على تاريخ الاستحقاق لو موجود، وإلا تاريخ الفاتورة + أيام الأجل المسجلة على بطاقة الطرف. المفتوح = متبقي الفاتورة بعد المدفوع والتخصيص والمرتجعات والإشعارات. الدفعات غير المخصصة بتظهر لوحدها ومش داخلة في الخانات.</p></div>`);
};

const DOCREP = { acc_rep_sinv: ['sales', 'تقرير المبيعات'], acc_rep_returns: ['returns', 'تقرير مردودات المبيعات'], acc_rep_notes: ['notes', 'تقرير إشعارات الخصم والإضافة'], acc_rep_purchases: ['purchases', 'تقرير المشتريات'], acc_rep_preturns: ['preturns', 'تقرير مردودات المشتريات'], acc_rep_pnotes: ['pnotes', 'تقرير إشعارات المشتريات (خصم/إضافة)'] };
Object.keys(DOCREP).forEach((view) => {
  VIEWS[view] = async () => {
    const [type, title] = DOCREP[view], sp = spOf(), isP = type.startsWith('p'), pLabel = isP ? 'المورد' : 'العميل';
    const qs = () => { const o = { type }; for (const k of ['from', 'to', 'party_id', 'item_id']) if (sp.get(k)) o[k] = sp.get(k); return new URLSearchParams(o).toString(); };
    const [cs, its] = await Promise.all([api('/api/acc/parties?kind=' + (isP ? 'supplier' : 'customer')), api('/api/acc/items')]);
    const r = await api('/api/acc/reports/sales-docs?' + qs());
    const itemList = Array.isArray(its) ? its : its.items || [];
    const sel = (name, list, cur, all) => `<select name="${name}"><option value="">${all}</option>${list.map((x) => `<option value="${x.id}" ${String(x.id) === cur ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>`;
    const rows = r.rows.map((x) => `<tr><td>${dmyD(x.date)}</td><td><a href="#/acc_invoice?id=${x.inv_id}">${esc(x.number)}</a></td><td>${esc(x.party)}</td><td>${esc(x.item)}</td><td class="num">${x.qty || ''}</td><td class="num">${n2(x.price)}</td><td class="num">${n2(x.net)}</td><td class="num">${n2(x.vat)}</td></tr>`).join('');
    render(view, `<div class="card"><h2>${title}</h2>
      <form class="row no-print" onsubmit="event.preventDefault();const f=new FormData(this),o={};for(const [k,v] of f.entries()){if(v!=='')o[k]=v};location.hash='#/${view}?'+new URLSearchParams(o).toString()">
        <label class="f">${pLabel}${sel('party_id', cs, sp.get('party_id') || '', isP ? 'كل الموردين' : 'كل العملاء')}</label>
        <label class="f">الصنف${sel('item_id', itemList, sp.get('item_id') || '', 'كل الأصناف')}</label>
        <label class="f">من<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(sp.get('from') || '')}" onchange="dtSync(this)" style="flex:1 1 auto;min-width:60px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="from" value="${sp.get('from') || ''}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="flex:0 0 auto;width:34px;min-width:34px;padding:0;line-height:1">📅</button></span></label>
        <label class="f">إلى<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(sp.get('to') || '')}" onchange="dtSync(this)" style="flex:1 1 auto;min-width:60px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="to" value="${sp.get('to') || ''}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="flex:0 0 auto;width:34px;min-width:34px;padding:0;line-height:1">📅</button></span></label>
        <button>عرض</button></form>
      <div class="no-print" style="margin:6px 0 12px;display:flex;gap:8px;flex-wrap:wrap"><button class="sm ghost" onclick="window.print()">طباعة</button><button class="sm ghost" id="docXl">⬇ Excel</button><button class="sm ghost" onclick="location.hash='#/${isP ? 'acc_purchases' : 'acc_sales'}'">◀ ${isP ? 'رجوع للمشتريات' : 'رجوع للمبيعات'}</button></div>
      <div class="kpis small"><div class="kpi"><div class="kn">${r.count}</div><div class="kl">عدد المستندات</div></div><div class="kpi"><div class="kn">${n2(r.total_net)}</div><div class="kl">القيمة قبل الضريبة</div></div><div class="kpi"><div class="kn">${n2(r.total_vat)}</div><div class="kl">الضريبة</div></div><div class="kpi accent"><div class="kn">${n2(r.total)}</div><div class="kl">الإجمالي</div></div></div>
      <div class="table-wrap"><table class="grid"><thead><tr><th>التاريخ</th><th>الرقم</th><th>${pLabel}</th><th>الصنف / البيان</th><th>الكمية</th><th>السعر</th><th>القيمة</th><th>الضريبة</th></tr></thead><tbody>${rows || '<tr><td colspan="8" class="muted">لا توجد نتائج</td></tr>'}</tbody></table></div>
      ${type === 'notes' ? '<p class="muted">إشعار الدائن يقلل مديونية العميل، وإشعار المدين يزيدها.</p>' : type === 'pnotes' ? '<p class="muted">إشعار الدائن يقلل مستحقات المورد، وإشعار المدين يزيدها.</p>' : ''}</div>`);
    document.getElementById('docXl').onclick = async () => {
      try { const x = await fetch('/api/acc/reports/sales-docs.xlsx?' + qs(), { credentials: 'same-origin' }); if (!x.ok) throw new Error('تعذّر تحميل الملف'); const b = await x.blob(); const l = document.createElement('a'); l.href = URL.createObjectURL(b); l.download = title + '.xlsx'; document.body.appendChild(l); l.click(); l.remove(); } catch (e) { toast(e.message, true); }
    };
  };
});

// ===== تقرير الربحية: إجمالي / أصناف / عملاء / مناديب / فروع على فترة بالتقويم =====
const PROFIT_LEVELS = [['all', 'الإجمالي'], ['customer', 'لعميل'], ['item', 'لصنف'], ['rep', 'لمندوب'], ['branch', 'لفرع']];
// v815: الأعمدة المهمة الأول (كود/اسم/كمية/صافي/تكلفة/ربح/هامش) والباقي مخفي افتراضيًا من «إظهار الأعمدة»
const PROFIT_COLS = [['qty', 'الكمية'], ['net', 'الصافي'], ['uc', 'التكلفة'], ['cost', 'اجمالي التكلفة'], ['profit', 'الربحية'], ['margin', 'هامش الربح %'], ['disc_pct', 'نسبة الخصم'], ['cash', 'خصم نقدي'], ['disc', 'اجمالي الخصم'], ['vat', 'ض. قيمة مضافة'], ['wht', 'ض. خصم واضافة']];
const PROFIT_OFF = new Set(['disc_pct', 'cash', 'disc', 'vat', 'wht']);
const pdMargin = (profit, net) => { if (!net) return '—'; const v = profit / net * 100; const t = n2(v).replace('%',''); return (String(t).startsWith('-') ? t : t) + '%'; };
const pdUc = (x) => (x.qty ? n2(Math.round((x.cost / x.qty) * 100) / 100) : '—');
function pdGroups(lines) {
  const m = new Map();
  for (const l of lines || []) {
    const k = l.kind + '|' + l.number + '|' + l.date;
    const g = m.get(k) || { kind: l.kind, number: l.number, date: l.date, party: l.party, rep: l.rep, branch: l.branch, lines: [] };
    g.lines.push(l);
    m.set(k, g);
  }
  return [...m.values()];
}
function pdInvHtml(g) {
  const S = g.lines.reduce((a, l) => ({ qty: a.qty + l.qty, gross: a.gross + l.gross, disc: a.disc + l.disc, vat: a.vat + l.vat, wht: a.wht + l.wht, net: a.net + l.net, cost: a.cost + l.cost, profit: a.profit + l.profit }), { qty: 0, gross: 0, disc: 0, vat: 0, wht: 0, net: 0, cost: 0, profit: 0 });
  const r2 = (v) => Math.round(v * 100) / 100;
  const body = g.lines.map((l, i) => `<tr><td class="num">${i + 1}</td><td>${esc(l.item)}</td><td class="num">${l.qty}</td><td>${esc(l.unit || '')}</td><td class="num">${n2(l.price)}</td><td class="num">${n2(l.gross)}</td><td class="num">${l.disc_pct}%</td><td class="num">—</td><td class="num">${n2(l.disc)}</td><td class="num">${n2(l.vat)}</td><td class="num">${n2(l.wht)}${l.wht_rate ? ` (${l.wht_rate}%)` : ''}</td><td class="num">${n2(l.net)}</td><td class="num">${l.unit_cost ? n2(l.unit_cost) : '—'}</td><td class="num">${n2(l.cost)}</td><td class="num">${n2(l.profit)}</td><td class="num">${pdMargin(l.profit, l.net)}</td></tr>`).join('');
  const ret = g.kind === 'return';
  // v872: كل لابل في سبان لوحده عشان الترجمة الإنجليزية تمسك اللابل وتسيب القيمة
  const meta = `<span class="pd-badge${ret ? ' pd-badge-return' : ''}">${ret ? 'مردودات مبيعات' : 'فاتورة مبيعات'}</span> <b><span>مسلسل</span> ${esc(g.number)}</b> <span><span>التاريخ</span> ${esc(g.date)}</span> <span><span>العميل</span> ${esc(g.party || '—')}</span> <span><span>المندوب</span> ${esc(g.rep || '—')}</span> <span><span>الفرع</span> ${esc(g.branch || '—')}</span>`;
  return `<div class="pd-inv"><div class="pd-inv-h no-print">${meta}</div>
    <div class="table-wrap pd-detail-wrap"><table class="grid pd-det"><thead><tr class="pd-print-head"><th colspan="16"><div class="pd-inv-h">${meta}</div></th></tr><tr><th>م</th><th>اسم الصنف</th><th>الكمية</th><th>الوحدة</th><th>السعر</th><th>الاجمالي</th><th>نسبة الخصم</th><th>خصم نقدي</th><th>اجمالي الخصم</th><th>ض. قيمة مضافة</th><th>ض. خصم واضافة</th><th>الصافي</th><th>التكلفة</th><th>اجمالي التكلفة</th><th>الربحية</th><th>هامش الربح %</th></tr></thead><tbody>${body}</tbody>
    <tfoot><tr class="strong"><td colspan="2">اجمالى الفاتورة</td><td class="num">${r2(S.qty)}</td><td></td><td></td><td class="num">${n2(r2(S.gross))}</td><td></td><td class="num">—</td><td class="num">${n2(r2(S.disc))}</td><td class="num">${n2(r2(S.vat))}</td><td class="num">${n2(r2(S.wht))}</td><td class="num">${n2(r2(S.net))}</td><td></td><td class="num">${n2(r2(S.cost))}</td><td class="num">${n2(r2(S.profit))}</td><td class="num">${pdMargin(r2(S.profit), r2(S.net))}</td></tr></tfoot></table></div></div>`;
}
const PD_LISTS = { customer: [], item: [], rep: [] };
const pdNz = (x) => String(x || '').replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 1632).toLowerCase().replace(/\s+/g, ' ').trim();
window.pdPick = (kind) => {
  const L = PD_LISTS[kind] || [];
  const ttl = ({ customer: 'اختر العميل', item: 'اختر الصنف', rep: 'اختر المندوب' })[kind] || 'اختر';
  const m = modal(ttl, `<input type="search" id="pdq" placeholder="ابحث بالاسم أو الكود…" style="width:100%"><div class="table-wrap" style="max-height:55vh;overflow:auto"><table class="grid"><thead><tr><th>الكود</th><th>الاسم</th></tr></thead><tbody id="pdb"></tbody></table></div>`);
  const draw = () => {
    const ws = pdNz(m.querySelector('#pdq').value).split(' ').filter(Boolean);
    const hit = L.filter((x) => { const z = pdNz((x.code || '') + ' ' + x.name); return ws.every((w) => z.includes(w)); });
    m.querySelector('#pdb').innerHTML = hit.slice(0, 400).map((x) => `<tr style="cursor:pointer" data-id="${x.id}"><td>${esc(x.code || '')}</td><td>${esc(x.name)}</td></tr>`).join('') || '<tr><td colspan="2" class="muted">لا توجد نتائج</td></tr>';
  };
  draw();
  m.querySelector('#pdq').oninput = draw;
  setTimeout(() => m.querySelector('#pdq').focus(), 60);
  m.querySelector('#pdb').onclick = (e) => {
    const tr = e.target.closest('tr[data-id]');
    if (!tr) return;
    m.remove();
    pdSet(kind, tr.dataset.id);
  };
};
// تغيير أي فلتر بيشيل النتيجة القديمة من الشاشة (لازم «عرض» تاني) — عشان مفيش أرقام قديمة تحت فلاتر جديدة
function pdSet(kind, id) {
  const f = document.querySelector('.card form.row');
  const sp = new URLSearchParams(location.hash.split('?')[1] || '');
  const o = { by: sp.get('by') || 'all' };
  if (f) for (const [k, v] of new FormData(f).entries()) { if (String(v) !== '') o[k] = v; }
  if (kind) { if (id) o[kind + '_id'] = id; else delete o[kind + '_id']; }
  location.hash = '#/acc_rep_profit?' + new URLSearchParams(o).toString();
}
window.pdSet = pdSet;
window.pdClear = (kind) => pdSet(kind, '');
window.pdDirty = () => {
  const sp = new URLSearchParams(location.hash.split('?')[1] || '');
  if (sp.get('run') !== '1') return;
  pdSet('', '');
};
VIEWS.acc_rep_profit = async () => {
  const sp = spOf();
  const by = PROFIT_LEVELS.some(([k]) => k === sp.get('by')) ? sp.get('by') : 'all';
  const from = sp.get('from') || '', to = sp.get('to') || '';
  const brId = sp.get('branch_id') || '', cusId = sp.get('customer_id') || '', itmId = sp.get('item_id') || '', repId = sp.get('rep_id') || '';
  const ran = sp.get('run') === '1' || !sp.has('run'); // من غير ?run=1 التقرير بيشتغل على طول بدل ما يطلع فاضي
  const qs = new URLSearchParams({ by, ...(from ? { from } : {}), ...(to ? { to } : {}), ...(brId ? { branch_id: brId } : {}), ...(cusId ? { customer_id: cusId } : {}), ...(itmId ? { item_id: itmId } : {}), ...(repId ? { rep_id: repId } : {}) }).toString();
  const [r, custs, items, reps] = await Promise.all([
    api('/api/acc/profit?' + qs),
    api('/api/acc/parties?kind=customer').catch(() => []),
    api('/api/acc/items').catch(() => []),
    api('/api/acc/salesreps').catch(() => [])
  ]);
  PD_LISTS.customer = (custs || []).filter((x) => x.active !== 0);
  PD_LISTS.item = (items || []).filter((x) => x.active !== 0);
  PD_LISTS.rep = (reps || []).filter((x) => x.active !== 0);
  const nmOf = (L, id) => ((L || []).find((x) => String(x.id) === String(id)) || {}).name || '';
  const T = r.totals;
  const rows = (r.rows || []).map((x, i) => {
    const cells = PROFIT_COLS.map(([k]) => {
      const off = PROFIT_OFF.has(k) ? ' pd-off' : '';
      if (k === 'qty') return `<td class="num${off}">${x.qty}</td>`;
      if (k === 'disc_pct') return `<td class="num${off}">${x.disc_pct}%</td>`;
      if (k === 'wht') return `<td class="num${off}">${n2(x.wht)}</td>`;
      if (k === 'cash') return `<td class="num${off}">—</td>`;
      if (k === 'disc') return `<td class="num${off}">${n2(x.disc)}</td>`;
      if (k === 'vat') return `<td class="num${off}">${n2(x.vat)}</td>`;
      if (k === 'net') return `<td class="num${off}">${n2(x.net)}</td>`;
      if (k === 'uc') return `<td class="num${off}">${pdUc(x)}</td>`;
      if (k === 'cost') return `<td class="num${off}">${n2(x.cost)}</td>`;
      if (k === 'margin') return `<td class="num${off}">${pdMargin(x.profit, x.net)}</td>`;
      return `<td class="num${off}"><b>${n2(x.profit)}</b></td>`;
    }).join('');
    const det = pdGroups(x.lines).map(pdInvHtml).join('') || '<p class="muted" style="padding:8px">لا توجد بنود.</p>';
    return `<tr class="pd-row" style="cursor:pointer" onclick="pdToggle(${i})"><td>${esc(x.code || '')}</td><td><span class="pd-car" id="pdc${i}">◂</span> ${esc(x.name)}</td>${cells}</tr>
      <tr id="pd${i}" style="display:none" class="pd-kids"><td colspan="${PROFIT_COLS.length + 2}" style="padding:0">${det}</td></tr>`;
  }).join('');
  const lvlBtn = PROFIT_LEVELS.map(([k, lb]) => `<button class="sm ${by === k ? '' : 'ghost'}" onclick="profitGo('${k}')">${lb}</button>`).join('');
  const vis = PROFIT_COLS.map(([k, lb], i) => `<label style="display:inline-flex;gap:4px;align-items:center;margin:2px 8px 2px 0;font-size:13px"><input type="checkbox" ${PROFIT_OFF.has(k) ? '' : 'checked'} onchange="pdCol(${i + 2},this.checked)"> ${lb}</label>`).join('');
  const pickF = (kind, label, cur, curName) => `<label class="f">${label}<span style="display:inline-flex;gap:4px;align-items:center">
      <input type="hidden" name="${kind}_id" id="pdIn_${kind}" value="${esc(cur)}">
      <button type="button" id="pdBt_${kind}" class="${cur ? '' : 'ghost'} sm" style="min-width:104px" onclick="pdPick('${kind}')">${cur ? esc(curName || 'مختار') : 'الكل'}</button>
      <button type="button" class="ghost sm" title="مسح الاختيار" onclick="pdClear('${kind}')">✕</button>
    </span></label>`;
  const form = `<form class="row no-print" onchange="pdDirty()" onsubmit="event.preventDefault();const f=new FormData(this),o={by:'${by}',run:'1'};for(const [k,v] of f.entries()){if(String(v)!=='')o[k]=v};location.hash='#/acc_rep_profit?'+new URLSearchParams(o).toString()">
      <label class="f">الفرع<select name="branch_id"><option value="">كل الفروع</option>${(r.branches || []).map((b) => `<option value="${b.id}" ${String(b.id) === String(brId) ? 'selected' : ''}>${esc(b.code)} - ${esc(b.name)}</option>`).join('')}</select></label>
      <label class="f">من تاريخ<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(esc(r.from))}" onchange="dtSync(this)" style="flex:1 1 auto;min-width:60px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="from" value="${esc(r.from)}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="flex:0 0 auto;width:34px;min-width:34px;padding:0;line-height:1">📅</button></span></label>
      <label class="f">الى تاريخ<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(esc(r.to))}" onchange="dtSync(this)" style="flex:1 1 auto;min-width:60px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="to" value="${esc(r.to)}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="flex:0 0 auto;width:34px;min-width:34px;padding:0;line-height:1">📅</button></span></label>
      ${pickF('customer', 'العميل', cusId, nmOf(custs, cusId))}
      ${pickF('item', 'الصنف', itmId, nmOf(items, itmId))}
      ${pickF('rep', 'المندوب', repId, nmOf(reps, repId))}
      <button>عرض</button></form>`;
  const bar = `<div class="no-print" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:8px">
      <details style="display:inline-block"><summary class="btn-like">Column visibility</summary><div style="padding:8px;border:1px solid var(--line);border-radius:8px;margin-top:6px;max-width:520px">${vis}</div></details>
      <button class="sm" onclick="window.print()">Print</button>
      <button class="sm" onclick="location.href='/api/acc/profit.xlsx?${qs}'">Excel</button>
      <button class="sm" onclick="pdCopy(this)">Copy</button>
    </div>`;
  const fchips = [['الفرع', brId ? ((r.branches || []).find((b) => String(b.id) === String(brId)) || {}).name : ''], ['العميل', cusId ? nmOf(custs, cusId) : ''], ['الصنف', itmId ? nmOf(items, itmId) : ''], ['المندوب', repId ? nmOf(reps, repId) : '']]
    .filter(([, v]) => v).map(([k, v]) => ` · <b>${k}:</b> ${esc(v)}`).join('');
  const results = `<p><b>الفترة:</b> ${dmyD(r.from)} — ${dmyD(r.to)}${fchips || ' · كل الفروع'}</p>
    ${bar}
    <div class="table-wrap pd-summary-wrap"><table class="grid" id="pdTbl"><thead><tr><th>الكود</th><th>الاسم</th>${PROFIT_COLS.map(([k, lb]) => `<th class="${PROFIT_OFF.has(k) ? 'pd-off' : ''}">${lb}</th>`).join('')}</tr></thead><tbody>${rows || `<tr><td colspan="${PROFIT_COLS.length + 2}" class="muted">لا توجد مبيعات في هذه الفترة.</td></tr>`}</tbody></table></div>
    <div class="pd-totals"><div><span>صافي المبيعات</span><b>${n2(T.net)}</b></div><div><span>ض. خصم واضافة</span><b>${n2(T.wht || 0)}</b></div><div><span>ض الفيمة المضافة</span><b>${n2(T.vat || 0)}</b></div><div><span>الخصم النقدي</span><b>—</b></div><div><span>اجمالي التكلفة</span><b>${n2(T.cost)}</b></div><div><span>اجمالي الربحية</span><b>${n2(T.profit)}</b></div><div><span>اجمالي هامش الربح %</span><b>${pdMargin(T.profit, T.net)}</b></div></div>
    ${T.wht_unallocated ? `<p class="muted">ض. خصم واضافة مسجلة على المستند فقط، غير موزعة على البنود: ${n2(T.wht_unallocated)}</p>` : ''}
    ${T.no_cost_lines ? `<p class="neg">⚠ ${T.no_cost_lines} بند قيمته ${n2(T.no_cost_net)} من غير تكلفة مسجلة: الربحية محسوبة عليهم بتكلفة صفر، فراجع تكلفة هذه الأصناف.</p>` : ''}`;
  const empty = `<div style="text-align:center;padding:34px 10px;color:var(--muted);border:1px dashed var(--line);border-radius:10px">لا توجد نتيجة بعد — الفلاتر كلها اختيارية، اضبط ما تريده واضغط «عرض».</div>`;
  render('acc_rep_profit', `<div class="card pd-report"><h2>تقرير ربحية المبيعات</h2>
    ${form}
    <p class="no-print" style="display:flex;gap:8px;flex-wrap:wrap;margin:6px 0 10px">${lvlBtn}</p>
    ${ran ? results : empty}
  </div>`);
};
window.pdCol = (i, on) => {
  const tb = document.getElementById('pdTbl');
  if (!tb) return;
  tb.querySelectorAll(':scope > thead > tr, :scope > tbody > .pd-row').forEach((tr) => { const c = tr.children[i]; if (c) { c.style.display = on ? '' : 'none'; c.classList.toggle('pd-off', !on); } });
};
window.pdCopy = async (btn) => {
  const tb = document.getElementById('pdTbl');
  if (!tb) return;
  const txt = [...tb.querySelectorAll('tr')].filter((tr) => !tr.classList.contains('pd-print-head') && (tr.id === '' || !/^pd\d+$/.test(tr.id))).map((tr) => [...tr.children].map((c) => c.innerText.trim()).join('\t')).join('\n');
  try { await navigator.clipboard.writeText(txt); toast('اتنسخ'); } catch (e) { toast('مقدرتش أنسخ', true); }
};
window.pdToggle = (i) => {
  const el = document.getElementById('pd' + i), car = document.getElementById('pdc' + i);
  if (!el) return;
  const open = el.style.display === 'none';
  el.style.display = open ? '' : 'none';
  if (car) car.textContent = open ? '▾' : '◂';
};
window.profitGo = (by) => {
  const sp = new URLSearchParams(location.hash.split('?')[1] || '');
  sp.set('by', by);
  sp.delete('run'); // تغيير التبويب ميشغّلش التقرير لوحده — لازم «عرض»
  location.hash = '#/acc_rep_profit?' + sp.toString();
};

// ===== قيد الفاتورة (مبيعات أو مشتريات): عرض وطباعة، بدون أي تسجيل =====
// ===== قيد موحّد واحد لكل مستندات الفوترة والرواتب (نفس الشكل: رأس + مجموعات + إجمالي + تذييل + توقيعات) =====
const ENTRY_COST = ['5101', '1301'];
function entryAggLs(ls) {
  const m = new Map();
  for (const l of ls) { const k = l.code; const o = m.get(k) || { code: l.code, account_name: l.account_name, debit: 0, credit: 0 }; o.debit += Number(l.debit || 0); o.credit += Number(l.credit || 0); m.set(k, o); }
  return [...m.values()].map((o) => { const net = o.debit - o.credit; return o.code === '2102' ? { ...o, debit: net > 0 ? net : 0, credit: net < 0 ? -net : 0 } : o; }).filter((o) => Math.abs(o.debit) > 0.004 || Math.abs(o.credit) > 0.004).sort((x, y) => (y.debit > 0) - (x.debit > 0) || String(x.code).localeCompare(String(y.code)));
}
function entryTblHtml(ls) {
  const d = ls.reduce((t, l) => t + Number(l.debit || 0), 0), c = ls.reduce((t, l) => t + Number(l.credit || 0), 0);
  return `<div class="table-wrap"><table class="grid"><thead><tr><th>الحساب</th><th>مدين</th><th>دائن</th></tr></thead><tbody>${ls.map((l) => `<tr><td${l.credit && !l.debit ? ' style="padding-right:28px"' : ''}>${esc(l.code)} ${esc(l.account_name)}${l.party_name && !String(l.account_name || '').includes(l.party_name) ? ' · ' + esc(l.party_name) : ''}</td><td class="num">${l.debit ? n2(l.debit) : ''}</td><td class="num">${l.credit ? n2(l.credit) : ''}</td></tr>`).join('')}</tbody><tfoot><tr><td>الإجمالي</td><td class="num">${n2(d)}</td><td class="num">${n2(c)}</td></tr></tfoot></table></div>`;
}
// قالب الطباعة الموحّد (نفس الرأس والتذييل والتوقيعات لكل المستندات والتقارير)
function docCardHtml(o) {
  const bs = (o.blocks || []).map((b) => `<h3>${b.title}${b.date ? ` <small class="muted">· ${b.date}</small>` : ''}</h3>${b.html}`).join('');
  return `<div class="card print-area"><h2 style="text-align:center">${o.title}</h2>
    <p style="text-align:center"><b>${esc(state.settings.company_name || '')}</b></p>
    <p>${o.info || ''}</p>
    ${bs || '<p class="muted">' + (o.empty || 'لا يوجد') + '</p>'}
    ${(o.notes || []).map((t) => `<p class="muted">${esc(t)}</p>`).join('')}<p class="muted">للعرض والطباعة فقط، لا يُسجَّل شيء من هنا.</p>
    <div style="display:flex;justify-content:space-between;margin-top:40px"><div>أعدّه: ______________</div><div>راجعه: ______________</div><div>اعتمده: ______________</div></div></div>`;
}
function entryCardHtml(o) {
  return docCardHtml({ title: o.title, info: o.info, blocks: (o.groups || []).map((g) => ({ title: g.title, date: g.date, html: entryTblHtml(g.ls) })), notes: o.notes, empty: o.empty || 'لا يوجد قيد' });
}
// قيد مستند فوترة (فاتورة/مردود/إشعار — مبيعات ومشتريات)
async function entryModel(inv) {
  const list = await api(`/api/acc/doc-journals?type=invoice&id=${inv.id}`);
  const liveJ = list.filter((x) => !x.reversed && !x.reversal_of);
  const use = liveJ.length ? liveJ : list;
  const js = await Promise.all(use.map((x) => api('/api/acc/journal/' + x.id)));
  const groups = [], notes = [];
  const isRet = inv.kind === 'return' || inv.kind === 'preturn';
  const isPurSide = inv.kind === 'purchase' || inv.kind === 'preturn' || inv.kind === 'pcn' || inv.kind === 'pdn';
  const TITLES = { sale: 'قيد فاتورة', purchase: 'قيد فاتورة مشتريات', return: 'قيد مردود مبيعات', preturn: 'قيد مردود مشتريات', scn: 'قيد إشعار دائن', sdn: 'قيد إشعار مدين', pcn: 'قيد إشعار دائن مشتريات', pdn: 'قيد إشعار مدين مشتريات' };
  const titleText = TITLES[inv.kind] || 'قيد';
  const backPage = isPurSide ? (inv.kind === 'preturn' ? 'acc_preturns' : 'acc_purchases') : (inv.kind === 'return' ? 'acc_returns' : 'acc_sales');
  const backLabel = isRet ? 'رجوع للمردود' : 'رجوع للفاتورة';
  if (isRet) {
    const j0 = js[js.length - 1];
    if (!j0) return { js, groups, notes, titleText, backPage, backLabel, isPurSide, empty: 'لا يوجد قيد لهذا المردود' };
    const all = js.flatMap((j) => j.lines);
    const rest = entryAggLs(all.filter((l) => !ENTRY_COST.includes(l.code)));
    const cost = entryAggLs(all.filter((l) => ENTRY_COST.includes(l.code)));
    if (rest.length) groups.push({ title: 'قيد المردود', j: j0, ls: rest });
    if (cost.length) groups.push({ title: 'قيد تكلفة البضاعة', j: j0, ls: cost });
  } else if (inv.kind === 'purchase') {
    const all = js.flatMap((j) => j.lines);
    const had2102 = all.some((l) => l.code === '2102');
    const ls = entryAggLs(all);
    if (ls.length) groups.push({ title: 'قيد فاتورة المشتريات', j: js[js.length - 1], ls });
    if (had2102) notes.push('ملخص للعرض: قيد الاستلام وقيد الفاتورة مجمّعين في قيد واحد حسب الحساب، وحساب 2102 (استلام لم يُفوتر) يُصفّر نفسه فلا يظهر. القيود الأصلية في الدفاتر كما هي (' + js.map((j) => j.number).join('، ') + ').');
  } else {
    const costLs = [], restLs = [], srcNums = [];
    for (const j of js) {
      if (j.source_type === 'delivery') { costLs.push(...j.lines); srcNums.push(j.number); }
      else if (j.source_type === 'invoice' && !j.reversal_of) { for (const l of j.lines) (ENTRY_COST.includes(l.code) ? costLs : restLs).push(l); }
      else { groups.push({ title: j.reversal_of ? 'قيد عكسي' : 'قيد ' + j.source_type, j, ls: j.lines }); }
    }
    let cost = entryAggLs(costLs);
    if (srcNums.length) { try { const ic = await api('/api/acc/invoice-cost?id=' + inv.id); if (ic.lines.length) { const t = Number(ic.total); cost = [{ code: '5101', account_name: 'تكلفة البضاعة المباعة', debit: t, credit: 0 }, { code: '1301', account_name: 'مخزون البضاعة', debit: 0, credit: t }]; } } catch (e) { /* نكمل بالتجميع */ } }
    if (restLs.length) groups.unshift({ title: 'قيد الفاتورة', j: js[0], ls: restLs });
    if (cost.length) { groups.splice(restLs.length ? 1 : 0, 0, { title: 'قيد تكلفة البضاعة', j: js[0], ls: cost }); if (srcNums.length) notes.push('قيد التكلفة مقتطع للعرض فقط (مجموع قيود الصرف ' + srcNums.join('، ') + ' بكمية الفاتورة). لم يُسجَّل شيء مرتين.'); }
  }
  return { js, groups, notes, titleText, backPage, backLabel, isPurSide, empty: 'لا يوجد قيد لهذه الفاتورة' };
}
VIEWS.acc_ientry = async () => {
  const id = spOf().get('id');
  if (!id) return needDoc('acc_ientry', 'قيد الفاتورة', 'اختار الفاتورة من قايمة المبيعات أو المشتريات الأول، وبعدين افتح قيدها.', '#/acc_sales', 'فواتير المبيعات');
  const inv = await api('/api/acc/invoices/' + id);
  const dmy = dmyD;
  if (!state.settings.company_name) { try { state.settings = await api('/api/settings'); } catch { } }
  const m = await entryModel(inv);
  render(m.backPage, `<div class="no-print docbar"><button class="ghost sm" onclick="location.hash='#/acc_invoice?id=${id}'">${m.backLabel}</button><button class="sm" onclick="window.print()">طباعة القيد</button></div>` + entryCardHtml({
    title: m.titleText + ' رقم ' + esc(inv.number),
    info: `<b>التاريخ:</b> ${dmy(inv.date)} &nbsp; <b>${m.isPurSide ? 'المورد' : 'العميل'}:</b> ${esc(inv.party_name)} &nbsp; <b>الإجمالي:</b> ${n2(inv.total)}${inv.status === 'void' ? ' &nbsp; <b>(الفاتورة ملغاة)</b>' : ''}`,
    groups: m.groups.map((g) => ({ title: g.title, date: dmy(g.j.date), ls: g.ls })),
    notes: m.notes,
    empty: m.empty
  }));
};
// قيد الرواتب: استحقاق أو سداد — بنفس شكل قيد المستند
VIEWS.acc_payjv = async () => {
  const sp = spOf();
  const month = sp.get('month') || '';
  const kind = sp.get('kind') === 'pay' ? 'pay' : 'accrual';
  if (!state.settings.company_name) { try { state.settings = await api('/api/settings'); } catch { } }
  const r = await api('/api/payroll/' + encodeURIComponent(month) + '/journals');
  const want = kind === 'pay' ? 'payroll_pay' : 'payroll_accrual';
  const list = (r.journals || []).filter((j) => j.source_type === want);
  const all = list.flatMap((j) => j.lines || []);
  const ls = entryAggLs(all);
  const dates = [...new Set(list.map((j) => dmyD(j.date)))].join(' · ');
  const total = all.reduce((t, l) => t + Number(l.debit || 0), 0);
  const title = (kind === 'pay' ? 'قيد سداد رواتب ' : 'قيد استحقاق رواتب ') + month;
  const notes = kind === 'pay'
    ? ['السداد: مدين ذمة كل موظف بصافي مستحقه / دائن الخزنة أو البنك الذي دُفع منه.']
    : ['الاستحقاق: مصروف الرواتب والتأمينات (حصة الشركة) / ذمم الموظفين بصافي مستحقهم + التأمينات والضرائب المستحقة.'];
  render('payroll', `<div class="no-print docbar"><button class="ghost sm" onclick="location.hash='#/payroll?month=${month}'">رجوع للرواتب</button><button class="sm" onclick="window.print()">طباعة القيد</button></div>` + entryCardHtml({
    title,
    info: `<b>التاريخ:</b> ${dates || '—'} &nbsp; <b>المستند:</b> ${list.map((j) => esc(j.number)).join('، ') || '—'} &nbsp; <b>الإجمالي:</b> ${n2(total)}`,
    groups: ls.length ? [{ title: kind === 'pay' ? 'قيد السداد' : 'قيد الاستحقاق', date: dates, ls }] : [],
    notes,
    empty: 'لا يوجد قيد لهذا الشهر'
  }));
};

// ===== تقارير المخزن والبنوك (v214) =====
const rpQty = (v) => (Math.round((Number(v) || 0) * 1000) / 1000).toLocaleString('en-US');
const rpForm = (view, sp, extra) => {
  const from = sp.get('from') || '', to = sp.get('to') || '';
  if (typeof repLegacyUI === 'function' && repLegacyUI()) return rpFormOld(view, sp, extra);
  const extraHtml = String(extra || '').replace(/class="f"/g, 'class="rb-f"');
  state.__repFilterText = rbSelLabels(extraHtml);
  return rbBar({
    onsubmit: `event.preventDefault();const f=new FormData(this),o={};for(const [k,v] of f.entries()){if(v!=='')o[k]=v};location.hash='#/${view}'+(Object.keys(o).length?'?'+new URLSearchParams(o).toString():'')`,
    main: rbDate('from', 'من', from) + rbDate('to', 'إلى', to) + extraHtml
  });
};
// ===== v795: شريط فلاتر موحّد للتقارير (صف واحد) — بيتشال بالكامل من الطباعة =====
const rbSelLabels = (html) => [...String(html || '').matchAll(/<option[^>]*\bselected\b[^>]*>([^<]*)<\/option>/g)].map((m) => m[1].trim()).filter(Boolean).join(' · ');
const rbDate = (name, label, val) => `<label class="rb-f"><span>${label}</span><span class="dtb" style="display:inline-flex;gap:4px;align-items:center"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(val || '')}" onchange="dtSync(this)"><input type="date" name="${name}" value="${val || ''}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="flex:0 0 auto;width:30px;min-width:30px;height:30px;padding:0;line-height:1">📅</button></span></label>`;
const rbBar = (o) => `<form class="rep-bar no-print" onsubmit="${o.onsubmit}">
  ${o.main || ''}
  ${o.opts ? `<details class="rb-opt"><summary>خيارات</summary><div class="rb-pop">${o.opts}</div></details>` : ''}
  <div class="rb-act"><button type="submit" class="rb-primary">عرض</button>${o.print === false ? '' : '<button type="button" onclick="window.print()">طباعة / PDF</button>'}${o.xlsx || ''}</div>
</form>`;
const rpFormOld = (view, sp, extra) => `<form class="row no-print" onsubmit="event.preventDefault();const f=new FormData(this),o={};for(const [k,v] of f.entries()){if(v!=='')o[k]=v};location.hash='#/${view}'+(Object.keys(o).length?'?'+new URLSearchParams(o).toString():'')">
  ${extra || ''}<label class="f">من<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(sp.get('from') || '')}" onchange="dtSync(this)" style="flex:1 1 auto;min-width:60px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="from" value="${sp.get('from') || ''}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="flex:0 0 auto;width:34px;min-width:34px;padding:0;line-height:1">📅</button></span></label><label class="f">إلى<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(sp.get('to') || '')}" onchange="dtSync(this)" style="flex:1 1 auto;min-width:60px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="to" value="${sp.get('to') || ''}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="flex:0 0 auto;width:34px;min-width:34px;padding:0;line-height:1">📅</button></span></label><button>عرض</button></form>`;
const rpBar = () => ((typeof repLegacyUI === 'function' && repLegacyUI()) ? `<div class="no-print" style="margin:6px 0 12px;display:flex;gap:8px;flex-wrap:wrap"><button class="sm ghost" onclick="window.print()">طباعة</button></div>` : '');
const rpCheck = (ok, text) => `<p style="margin-top:8px;font-weight:600;color:${ok ? '#15803d' : '#b91c1c'}">${ok ? '✓' : '✗'} ${text}</p>`;

// 0) فروق العملة المحققة — سطر لكل مستند أجنبي اتسدد
VIEWS.acc_rep_fx_real = async () => {
  const sp = spOf(); const qs = sp.toString();
  const d = await api('/api/acc/rep-fx?' + qs + '&kind=real');
  let parties = [];
  try { const a = await api('/api/acc/parties?kind=customer'); const b = await api('/api/acc/parties?kind=supplier'); parties = [].concat(a || [], b || []); } catch (e) { parties = []; }
  const curSel = `<label class="f">العملة<select name="cur"><option value="">كل العملات</option>${[...new Set(d.rows.map((r) => r.currency))].map((c) => `<option value="${c}"${sp.get('cur') === c ? ' selected' : ''}>${c}</option>`).join('')}</select></label>`;
  const pSel = `<label class="f">العميل / المورد<select name="party_id"><option value="">الكل</option>${parties.map((p) => `<option value="${p.id}"${String(sp.get('party_id')) === String(p.id) ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>`;
  const rows = d.rows.map((r) => `<tr><td class="num">${dmyD(r.date)}</td><td>${esc(r.doc)}</td><td>${esc(r.ref || '—')}</td><td>${esc(r.party || '—')}</td><td>${esc(r.currency)}</td><td class="num">${r.rate_doc ? fxN(r.rate_doc, 4) : '—'}</td><td class="num">${r.rate_settle ? fxN(r.rate_settle, 4) : '—'}</td><td class="num">${fxN(r.fx_amount)}</td><td class="num">${n2(r.diff)}</td><td class="num" style="color:#15803d">${r.gain ? n2(r.gain) : ''}</td><td class="num" style="color:#b91c1c">${r.loss ? n2(r.loss) : ''}</td><td>${esc(r.jv || '—')}</td></tr>`).join('');
  const totRows = d.by_cur.map((c) => `<tr class="grp"><td colspan="9">إجمالي ${esc(c.currency)} — ${c.count} حركة</td><td class="num">${n2(c.net)}</td><td class="num">${n2(c.gain)}</td><td class="num">${n2(c.loss)}</td><td></td></tr>`).join('');
  render('acc_rep_fx_real', `<div class="card print-area"><h2>فروق العملة المحققة</h2>${rpForm('acc_rep_fx_real', sp, curSel + pSel)}${rpBar()}
    <a class="sm ghost no-print" style="padding:6px 10px;border:1px solid #cbd5e1;border-radius:8px" href="/api/acc/rep-fx.xlsx?${qs}&kind=real">Excel</a>
    <div class="kpis small"><div class="kpi"><div class="kn">${n2(d.grand.gain)}</div><div class="kl">إجمالي الأرباح (ج.م)</div></div><div class="kpi"><div class="kn">${n2(d.grand.loss)}</div><div class="kl">إجمالي الخسائر (ج.م)</div></div><div class="kpi"><div class="kn">${n2(d.grand.net)}</div><div class="kl">الصافي (ج.م)</div></div></div>
    <div class="table-wrap"><table class="grid"><thead><tr><th>التاريخ</th><th>الفاتورة</th><th>السند</th><th>الطرف</th><th>العملة</th><th>سعر الفاتورة</th><th>سعر التسوية</th><th>المبلغ بالعملة</th><th>الفرق (ج.م)</th><th>ربح</th><th>خسارة</th><th>القيد</th></tr></thead><tbody>
      ${rows || '<tr><td colspan="12" class="muted">لا يوجد فروق محققة في هذه الفترة</td></tr>'}${totRows}
      <tr class="grp"><td colspan="9"><b>الإجمالي العام</b></td><td class="num"><b>${n2(d.grand.net)}</b></td><td class="num"><b>${n2(d.grand.gain)}</b></td><td class="num"><b>${n2(d.grand.loss)}</b></td><td></td></tr>
    </tbody></table></div></div>`);
};

// 0ب) فروق العملة غير المحققة — صورة التقييم آخر الفترة
VIEWS.acc_rep_fx_unreal = async () => {
  const sp = spOf(); const qs = sp.toString();
  const d = await api('/api/acc/rep-fx?' + qs + '&kind=unreal');
  let parties = [];
  try { const a = await api('/api/acc/parties?kind=customer'); const b = await api('/api/acc/parties?kind=supplier'); parties = [].concat(a || [], b || []); } catch (e) { parties = []; }
  const curSel = `<label class="f">العملة<select name="cur"><option value="">كل العملات</option>${[...new Set(d.rows.map((r) => r.currency))].map((c) => `<option value="${c}"${sp.get('cur') === c ? ' selected' : ''}>${c}</option>`).join('')}</select></label>`;
  const pSel = `<label class="f">العميل / المورد<select name="party_id"><option value="">الكل</option>${parties.map((p) => `<option value="${p.id}"${String(sp.get('party_id')) === String(p.id) ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>`;
  const rows = d.rows.map((r) => `<tr><td class="num">${dmyD(r.date)}</td><td>${esc(r.account || r.doc)}</td><td>${esc(r.kind_doc || '')}</td><td>${esc(r.currency)}</td><td class="num">${fxN(r.fx_amount)}</td><td class="num">${r.rate_settle ? fxN(r.rate_settle, 4) : '—'}</td><td class="num">${r.rate_doc ? fxN(r.rate_doc, 4) : '—'}</td><td class="num">${n2(r.diff)}</td><td class="num" style="color:#15803d">${r.gain ? n2(r.gain) : ''}</td><td class="num" style="color:#b91c1c">${r.loss ? n2(r.loss) : ''}</td><td>${esc(r.jv || '—')}</td><td class="num">${r.reversal_date ? dmyD(r.reversal_date) : '—'}</td></tr>`).join('');
  const totRows = d.by_cur.map((c) => `<tr class="grp"><td colspan="7">إجمالي ${esc(c.currency)} — ${c.count} حساب</td><td class="num">${n2(c.net)}</td><td class="num">${n2(c.gain)}</td><td class="num">${n2(c.loss)}</td><td></td><td></td></tr>`).join('');
  const runs = (d.revals || []).map((v) => `<tr><td class="num">${dmyD(v.date)}</td><td>${esc(v.journal_no || '')}</td><td class="num">${n2(v.total)}</td><td>${esc(v.reversal_no || '')}</td><td class="num">${dmyD(v.reversal_date)}</td></tr>`).join('');
  render('acc_rep_fx_unreal', `<div class="card print-area"><h2>فروق العملة غير المحققة</h2>${rpForm('acc_rep_fx_unreal', sp, curSel + pSel)}${rpBar()}
    <a class="sm ghost no-print" style="padding:6px 10px;border:1px solid #cbd5e1;border-radius:8px" href="/api/acc/rep-fx.xlsx?${qs}&kind=unreal">Excel</a>
    <div class="kpis small"><div class="kpi"><div class="kn">${n2(d.grand.gain)}</div><div class="kl">إجمالي الأرباح (ج.م)</div></div><div class="kpi"><div class="kn">${n2(d.grand.loss)}</div><div class="kl">إجمالي الخسائر (ج.م)</div></div><div class="kpi"><div class="kn">${n2(d.grand.net)}</div><div class="kl">الصافي (ج.م)</div></div></div>
    <div class="table-wrap"><table class="grid"><thead><tr><th>تاريخ التقييم</th><th>الحساب</th><th>النوع</th><th>العملة</th><th>الرصيد بالعملة</th><th>سعر التقييم</th><th>السعر السابق</th><th>الفرق (ج.م)</th><th>ربح</th><th>خسارة</th><th>القيد</th><th>القيد العكسي</th></tr></thead><tbody>
      ${rows || '<tr><td colspan="12" class="muted">لا يوجد تقييم عملات مرحّل في هذه الفترة</td></tr>'}${totRows}
      <tr class="grp"><td colspan="7"><b>الإجمالي العام</b></td><td class="num"><b>${n2(d.grand.net)}</b></td><td class="num"><b>${n2(d.grand.gain)}</b></td><td class="num"><b>${n2(d.grand.loss)}</b></td><td></td><td></td></tr>
    </tbody></table></div>
    ${runs ? `<h3 style="margin-top:14px">عمليات التقييم المرحّلة</h3><div class="table-wrap"><table class="grid"><thead><tr><th>تاريخ التقييم</th><th>القيد</th><th>الفرق (ج.م)</th><th>القيد العكسي</th><th>تاريخ العكس</th></tr></thead><tbody>${runs}</tbody></table></div>` : ''}
  </div>`);
};

// 1) حركة المخزون
VIEWS.acc_rep_stockmove = async () => {
  const sp = spOf(), from = sp.get('from') || '', to = sp.get('to') || '';
  const d = await api('/api/acc/reports/stock-move?from=' + from + '&to=' + to);
  const rows = d.items.map((r) => `<tr><td>${esc(r.code)}</td><td><a href="#/acc_rep_itemcard?id=${r.id}&from=${from}&to=${to}">${esc(r.name)}</a></td><td class="num">${rpQty(r.op_qty)}</td><td class="num">${n2(r.op_val)}</td><td class="num">${rpQty(r.in_qty)}</td><td class="num">${n2(r.in_val)}</td><td class="num">${rpQty(r.out_qty)}</td><td class="num">${n2(r.out_val)}</td><td class="num"><b>${rpQty(r.close_qty)}</b></td><td class="num"><b>${n2(r.close_val)}</b></td></tr>`).join('');
  const t = d.total;
  render('acc_rep_stockmove', `<div class="card print-area"><h2>حركة المخزون</h2>${rpForm('acc_rep_stockmove', sp)}${rpBar()}
    <div class="kpis small"><div class="kpi"><div class="kn">${n2(t.op_val)}</div><div class="kl">قيمة أول المدة</div></div><div class="kpi"><div class="kn">${n2(t.in_val)}</div><div class="kl">قيمة الوارد</div></div><div class="kpi"><div class="kn">${n2(t.out_val)}</div><div class="kl">قيمة الصادر</div></div><div class="kpi accent"><div class="kn">${n2(t.close_val)}</div><div class="kl">قيمة آخر المدة</div></div></div>
    <div class="table-wrap"><table class="grid"><thead><tr><th>الكود</th><th>الصنف</th><th>أول المدة كمية</th><th>أول المدة قيمة</th><th>وارد كمية</th><th>وارد قيمة</th><th>صادر كمية</th><th>صادر قيمة</th><th>آخر المدة كمية</th><th>آخر المدة قيمة</th></tr></thead>
      <tbody>${rows || '<tr><td colspan="10" class="muted">لا توجد حركة مخزون في الفترة.</td></tr>'}<tr class="grp"><td colspan="2">الإجمالي</td><td class="num">${rpQty(t.op_qty)}</td><td class="num">${n2(t.op_val)}</td><td class="num">${rpQty(t.in_qty)}</td><td class="num">${n2(t.in_val)}</td><td class="num">${rpQty(t.out_qty)}</td><td class="num">${n2(t.out_val)}</td><td class="num">${rpQty(t.close_qty)}</td><td class="num">${n2(t.close_val)}</td></tr></tbody></table></div>
    ${rpCheck(d.check.ok, d.check.ok ? 'قيمة المخزون في الدفتر = قيمة حركات المخزون: ' + n2(d.check.stock_value) : 'في فرق ' + n2(d.check.diff) + ' بين المخزون في الدفتر (' + n2(d.check.gl_inventory) + ') وحركات المخزون (' + n2(d.check.stock_value) + ')')}
    <p class="muted">رصيد أول المدة = كل الحركات قبل «من»، وآخر المدة = أول المدة + وارد − صادر. القيمة بالتكلفة (المتوسط المرجح).</p></div>`);
};

// 2) أذون المخزن
VIEWS.acc_rep_stocknotes = async () => {
  const sp = spOf(), from = sp.get('from') || '', to = sp.get('to') || '';
  const d = await api('/api/acc/reports/stock-notes?from=' + from + '&to=' + to);
  const rows = d.rows.map((r) => `<tr class="${r.status === 'posted' ? '' : 'muted'}"><td class="num">${r.date}</td><td><a href="#/acc_note?id=${r.id}">${esc(r.number)}</a></td><td>${esc(r.kind_label)}${r.status === 'posted' ? '' : ' <small>(' + (r.status === 'void' ? 'ملغي' : 'مستني') + ')</small>'}</td><td>${esc(r.party || '—')}</td><td>${esc(r.warehouse || '—')}</td><td class="num">${r.lines}</td><td class="num">${rpQty(r.qty)}</td><td class="num">${n2(Math.abs(r.value))}</td></tr>`).join('');
  render('acc_rep_stocknotes', `<div class="card print-area"><h2>أذون المخزن</h2>${rpForm('acc_rep_stocknotes', sp)}${rpBar()}
    <div class="kpis small"><div class="kpi"><div class="kn">${d.totals.count}</div><div class="kl">عدد الأذون</div></div><div class="kpi"><div class="kn">${rpQty(d.totals.qty)}</div><div class="kl">إجمالي الكميات</div></div><div class="kpi accent"><div class="kn">${n2(d.totals.value)}</div><div class="kl">قيمة الحركة</div></div></div>
    <div class="table-wrap"><table class="grid"><thead><tr><th>التاريخ</th><th>الرقم</th><th>النوع</th><th>الجهة</th><th>المخزن</th><th>عدد الأصناف</th><th>الكمية</th><th>القيمة</th></tr></thead><tbody>${rows || '<tr><td colspan="8" class="muted">لا توجد أذون في الفترة.</td></tr>'}</tbody></table></div>
    <p class="muted">الأذون المعتمدة بس بتدخل في الإجمالي. اضغط رقم الإذن تشوف تفاصيله.</p></div>`);
};

// 3) تسويات المخزون (تالف وعجز)
VIEWS.acc_rep_stockadj = async () => {
  const sp = spOf(), from = sp.get('from') || '', to = sp.get('to') || '';
  const d = await api('/api/acc/reports/stock-adjust?from=' + from + '&to=' + to);
  const rows = d.rows.map((r) => `<tr class="${r.status === 'posted' ? '' : 'muted'}"><td class="num">${r.date}</td><td><a href="#/acc_wo?id=${r.id}">${esc(r.number)}</a></td><td>${esc(r.reason_label)}</td><td>${esc(r.warehouse || '—')}</td><td class="num">${rpQty(Math.abs(r.qty))}</td><td class="num">${n2(r.value)}</td><td>${r.journal ? esc(r.journal) : '—'}</td><td>${esc(r.status_label)}</td></tr>`).join('');
  const adj = d.adjustments.map((a) => `<tr class="${a.cancelled_at ? 'off' : ''}"><td class="num">${a.date}</td><td>${esc(a.code)} - ${esc(a.full_name || a.name)}</td><td class="num">${rpQty(a.qty)}</td><td class="num">${n2(a.value)}</td><td>${esc(a.note || '—')}</td><td class="no-print">${a.cancelled_at ? '<span class="tag off">ملغية</span>' : a.journal_id ? `<button class="sm ghost" onclick="cancelStockAdjust(${a.id})">إلغاء</button>` : '<span class="muted" style="font-size:.85em">بدون قيد</span>'}</td></tr>`).join('');
  render('acc_rep_stockadj', `<div class="card print-area"><h2>تسويات المخزون (تالف وعجز)</h2>${rpForm('acc_rep_stockadj', sp)}${rpBar()}
    <div class="kpis small"><div class="kpi"><div class="kn">${d.totals.count}</div><div class="kl">عدد التسويات</div></div><div class="kpi"><div class="kn">${rpQty(d.totals.qty)}</div><div class="kl">إجمالي الكميات</div></div><div class="kpi accent"><div class="kn">${n2(d.totals.value)}</div><div class="kl">قيمة التالف والعجز</div></div></div>
    <div class="table-wrap"><table class="grid"><thead><tr><th>التاريخ</th><th>الرقم</th><th>السبب</th><th>المخزن</th><th>الكمية</th><th>القيمة</th><th>القيد</th><th>الحالة</th></tr></thead><tbody>${rows || '<tr><td colspan="8" class="muted">لا توجد تسويات في الفترة.</td></tr>'}</tbody></table></div>
    <p class="muted">كل تسوية معتمدة ليها قيد محاسبي على حساب الفقد الطبيعي أو غير الطبيعي. التسويات اللي لسه بانتظار الاعتماد مش بتدخل في الإجمالي.</p>
    <h3 style="margin:14px 0 6px">تسويات رصيد المخزون (زيادة / نقص)</h3>
    <div class="table-wrap"><table class="grid"><thead><tr><th>التاريخ</th><th>الصنف</th><th>الكمية</th><th>القيمة</th><th>البيان</th><th class="no-print">إجراء</th></tr></thead><tbody>${adj || '<tr><td colspan="6" class="muted">لا توجد تسويات رصيد في الفترة.</td></tr>'}</tbody></table></div>
    <p class="muted">الرصيد الافتتاحي بيتسجل في القيد الافتتاحي المركزي، والتسوية اليدوية من شاشة الأصناف مش بتعمل قيد لوحدها — عشان كده الأرقام دي مش بتدخل في إجمالي التالف والعجز فوق.</p></div>`);
};

window.cancelStockAdjust = async (id) => {
  if (!await appConfirm('إلغاء التسوية؟ ستُعمل حركة مخزون عكسية ويُعكس قيدها، ويعود الرصيد والقيمة كما كانا.')) return;
  try { await api('/api/acc/stock/moves/' + id + '/cancel', 'POST', {}); toast('اتلغت التسوية وقيدها'); VIEWS.acc_rep_stockadj(); } catch (e) { toast(e.message, true); }
};
// 4) حركة صنف (كارت الصنف بفلتر فترة)
VIEWS.acc_rep_itemcard = async () => {
  const sp = spOf(), id = sp.get('id') || '', from = sp.get('from') || '', to = sp.get('to') || '', brId = sp.get('branch_id') || '';
  let brs = [];
  try { brs = await api('/api/acc/branches'); } catch (e) { brs = []; }
  const items = (await api('/api/acc/items')).filter((i) => i.track_stock && i.active);
  const sel = `<select name="id" onchange="const f=this.form;f.requestSubmit?f.requestSubmit():f.onsubmit&&f.onsubmit(new Event('submit'))"><option value="">اختر الصنف</option>${items.map((i) => `<option value="${i.id}" ${String(i.id) === String(id) ? 'selected' : ''}>${esc(i.code)} - ${esc(i.name)}</option>`).join('')}</select>`;
  const picker = `<label class="f">الصنف${sel}</label><label class="f">الفرع<select name="branch_id"><option value="">كل الفروع</option>${(brs || []).map((b) => `<option value="${b.id}"${String(b.id) === String(brId) ? ' selected' : ''}>${esc(b.name)}</option>`).join('')}</select></label>`;
  if (!id) { render('acc_rep_itemcard', `<div class="card"><h2>حركة صنف</h2><p class="muted">اختر الصنف والفترة ليظهر كارت الصنف بالحركة والرصيد.</p>${rpForm('acc_rep_itemcard', sp, picker)}</div>`); return; }
  const c = await api('/api/acc/items/' + id + '/card?from=' + from + '&to=' + to + '&branch_id=' + brId);
  const it = c.item;
  const rows = c.lines.map((l) => `<tr><td class="num">${l.seq}</td><td class="num">${l.date}</td><td>${esc(l.label)}${l.inv_kind ? '<br><small class="muted">' + esc({ sale: 'فاتورة مبيعات', purchase: 'فاتورة مشتريات', return: 'مردود مبيعات', preturn: 'مردود مشتريات' }[l.inv_kind] || '') + '</small>' : ''}</td><td>${l.party ? esc(l.party) : '—'}${l.doc ? `<br><small><a href="${DOC_HASH[l.doc.type] || '#'}${l.doc.id}">${esc(l.doc.number)}</a></small>` : ''}</td><td class="num" style="color:#15803d">${l.qty > 0 ? rpQty(l.qty) : ''}</td><td class="num" style="color:#b91c1c">${l.qty < 0 ? rpQty(-l.qty) : ''}</td><td class="num"><b>${rpQty(l.running)}</b></td><td class="num">${l.move_price ? n2(l.move_price) : ''}</td><td class="num">${l.avg_cost ? n2(l.avg_cost) : ''}</td><td class="num">${l.running_value != null ? n2(l.running_value) : ''}</td><td>${esc(l.warehouse)}</td></tr>`).join('');
  render('acc_rep_itemcard', `<div class="card print-area"><h2>حركة صنف: ${esc(it.code)} - ${esc(it.name)}</h2>${rpForm('acc_rep_itemcard', sp, picker)}<div class="no-print" style="margin:6px 0 12px;display:flex;gap:8px;flex-wrap:wrap"><button class="sm ghost" onclick="window.print()">طباعة</button><button class="sm ghost" onclick="window.open('/api/acc/items/${it.id}/card.xlsx?from=${from}&to=${to}&branch_id=${brId}','_blank')">⬇ Excel</button></div>
    <div class="kpis small"><div class="kpi"><div class="kn">${rpQty(c.opening.qty)}</div><div class="kl">رصيد أول المدة</div></div><div class="kpi"><div class="kn">${rpQty(c.total_in)}</div><div class="kl">وارد</div></div><div class="kpi"><div class="kn">${rpQty(c.total_out)}</div><div class="kl">صادر</div></div><div class="kpi accent"><div class="kn">${rpQty(c.balance)}</div><div class="kl">الرصيد آخر المدة</div></div></div>
    <div class="table-wrap"><table class="grid"><thead><tr><th>م</th><th>التاريخ</th><th>النوع</th><th>الجهة</th><th>وارد</th><th>صادر</th><th>الرصيد</th>${canSeeCost ? '<th>سعر الحركة</th><th>متوسط التكلفة</th>' : ''}<th>قيمة الرصيد</th><th>المخزن</th></tr></thead>
    <tbody><tr class="grp"><td></td><td></td><td colspan="3">رصيد أول المدة</td><td></td><td class="num"><b>${rpQty(c.opening.qty)}</b></td><td class="num">${c.opening.qty > 0 ? n2(c.opening.value / c.opening.qty) : ''}</td><td class="num">${n2(c.opening.value)}</td><td colspan="2"></td></tr>${rows || '<tr><td colspan="9" class="muted">لا توجد حركات في الفترة.</td></tr>'}</tbody>
    <tfoot><tr><td colspan="4"><b>الإجماليات</b></td><td class="num"><b>${rpQty(c.total_in)}</b></td><td class="num"><b>${rpQty(c.total_out)}</b></td><td class="num"><b>${rpQty(c.balance)}</b></td><td></td><td class="num"><b>${n2(c.avg_cost)}</b></td><td class="num"><b>${n2(c.balance_value)}</b></td><td></td></tr></tfoot></table></div></div>`);
};

// 5) حركة الخزائن والبنوك
VIEWS.acc_rep_bankmove = async () => {
  const sp = spOf(), from = sp.get('from') || '', to = sp.get('to') || '';
  const d = await api('/api/acc/reports/bank-move?from=' + from + '&to=' + to);
  const rows = d.rows.map((r) => `<tr><td>${esc(r.name)}</td><td>${r.kind === 'bank' ? 'بنك' : r.kind === 'wallet' ? 'محفظة' : 'خزنة'}</td><td class="num">${n2(r.op)}</td><td class="num">${n2(r.in)}</td><td class="num">${n2(r.out)}</td><td class="num"><b>${n2(r.close)}</b></td></tr>`).join('');
  const t = d.totals;
  render('acc_rep_bankmove', `<div class="card print-area"><h2>حركة الخزائن والبنوك</h2>${rpForm('acc_rep_bankmove', sp)}${rpBar()}
    <div class="kpis small"><div class="kpi"><div class="kn">${n2(t.op)}</div><div class="kl">أول المدة</div></div><div class="kpi"><div class="kn">${n2(t.in)}</div><div class="kl">داخل</div></div><div class="kpi"><div class="kn">${n2(t.out)}</div><div class="kl">خارج</div></div><div class="kpi accent"><div class="kn">${n2(t.close)}</div><div class="kl">آخر المدة</div></div></div>
    <div class="table-wrap"><table class="grid"><thead><tr><th>الخزنة / البنك</th><th>النوع</th><th>أول المدة</th><th>داخل</th><th>خارج</th><th>آخر المدة</th></tr></thead><tbody>${rows || '<tr><td colspan="6" class="muted">لا توجد خزائن أو بنوك.</td></tr>'}<tr class="grp"><td colspan="2">الإجمالي</td><td class="num">${n2(t.op)}</td><td class="num">${n2(t.in)}</td><td class="num">${n2(t.out)}</td><td class="num">${n2(t.close)}</td></tr></tbody></table></div>
    <p class="muted">الأرقام من القيود على حساب كل خزنة وبنك، فبتطابق الدفاتر. للتفاصيل مستند بمستند افتح «كشف حساب بنك أو خزنة».</p></div>`);
};

// 6) كشف حساب بنك أو خزنة (واحد بس في المرة)
VIEWS.acc_rep_bankstmt = async () => {
  const sp = spOf(), id = sp.get('id') || '', from = sp.get('from') || '', to = sp.get('to') || '';
  const list = await api('/api/acc/treasury');
  const picker = `<label class="f">الخزنة أو البنك<select name="id"><option value="">اختر</option>${list.map((t) => `<option value="${t.id}" ${String(t.id) === String(id) ? 'selected' : ''}>${t.kind === 'bank' ? 'بنك' : t.kind === 'wallet' ? 'محفظة' : 'خزنة'} — ${esc(t.name)} (${esc(t.code)})</option>`).join('')}</select></label>`;
  if (!id) { render('acc_rep_bankstmt', `<div class="card"><h2>كشف حساب بنك أو خزنة</h2><p class="muted">اختار الخزنة أو البنك، والفترة لو عايز. الكشف بيطلع لوحده لكل حساب.</p>${rpForm('acc_rep_bankstmt', sp, picker)}</div>`); return; }
  const s = await api('/api/acc/treasury/' + id + '/statement' + (from || to ? '?from=' + from + '&to=' + to : ''));
  const acc = list.find((x) => String(x.id) === String(id));
  const rows = s.rows.map((r) => `<tr><td class="num">${r.date}</td><td>${esc(r.number)}</td><td>${esc(r.memo || '')}</td><td class="num">${r.debit ? n2(r.debit) : ''}</td><td class="num">${r.credit ? n2(r.credit) : ''}</td><td class="num"><b>${n2(r.balance)}</b></td></tr>`).join('');
  const tie = acc && !to ? Math.abs(s.closing - acc.balance) < 0.05 : true;
  render('acc_rep_bankstmt', `<div class="card print-area"><h2>كشف حساب: ${esc(s.account.name)} (${esc(s.account.code || '')})</h2>${rpForm('acc_rep_bankstmt', sp, picker)}${rpBar()}
    <div class="kpis small"><div class="kpi"><div class="kn">${n2(s.opening)}</div><div class="kl">رصيد أول الفترة</div></div><div class="kpi"><div class="kn">${n2(s.total_debit)}</div><div class="kl">مدين</div></div><div class="kpi"><div class="kn">${n2(s.total_credit)}</div><div class="kl">دائن</div></div><div class="kpi accent"><div class="kn">${n2(s.closing)}</div><div class="kl">رصيد آخر الفترة</div></div></div>
    <div class="table-wrap"><table class="grid"><thead><tr><th>التاريخ</th><th>القيد</th><th>البيان</th><th>مدين</th><th>دائن</th><th>الرصيد</th></tr></thead><tbody>
      <tr><td></td><td></td><td><b>رصيد أول الفترة</b></td><td></td><td></td><td class="num"><b>${n2(s.opening)}</b></td></tr>${rows}
      <tr class="grp"><td></td><td></td><td>الإجمالي / رصيد آخر الفترة</td><td class="num">${n2(s.total_debit)}</td><td class="num">${n2(s.total_credit)}</td><td class="num">${n2(s.closing)}</td></tr></tbody></table></div>
    ${acc && !to ? rpCheck(tie, tie ? 'رصيد الكشف = رصيد الحساب في الشجرة: ' + n2(acc.balance) : 'رصيد الكشف (' + n2(s.closing) + ') غير مطابق لرصيد الحساب (' + n2(acc.balance) + ')') : ''}</div>`);
};

// 7) أرصدة الخزائن والبنوك
VIEWS.acc_rep_bankbal = async () => {
  const d = await api('/api/acc/reports/bank-move');
  const rows = d.rows.map((r) => `<tr><td>${esc(r.name)}</td><td>${r.kind === 'bank' ? 'بنك' : r.kind === 'wallet' ? 'محفظة' : 'خزنة'}</td><td class="num">${esc(r.code)}</td><td class="num"><b>${n2(r.current)}</b></td></tr>`).join('');
  const t = d.totals;
  render('acc_rep_bankbal', `<div class="card print-area"><h2>أرصدة الخزائن والبنوك</h2>${rpBar()}
    <div class="kpis small"><div class="kpi"><div class="kn">${n2(t.cash)}</div><div class="kl">إجمالي الخزائن</div></div><div class="kpi"><div class="kn">${n2(t.bank)}</div><div class="kl">إجمالي البنوك</div></div>${Number(t.wallet || 0) ? `<div class="kpi"><div class="kn">${n2(t.wallet)}</div><div class="kl">إجمالي المحافظ</div></div>` : ''}<div class="kpi accent"><div class="kn">${n2(t.current)}</div><div class="kl">الإجمالي</div></div></div>
    <div class="table-wrap"><table class="grid"><thead><tr><th>الخزنة / البنك</th><th>النوع</th><th>الكود</th><th>الرصيد</th></tr></thead><tbody>${rows || '<tr><td colspan="4" class="muted">لا توجد خزائن أو بنوك.</td></tr>'}<tr class="grp"><td colspan="3">الإجمالي</td><td class="num">${n2(t.current)}</td></tr></tbody></table></div>
    ${rpCheck(d.check.ok, d.check.ok ? 'إجمالي الأرصدة = رصيد الخزائن والبنوك والمحافظ في الشجرة: ' + n2(d.check.gl_all != null ? d.check.gl_all : (d.check.gl_cash + d.check.gl_bank)) : 'في فرق ' + n2(d.check.diff) + ' بين الأرصدة والشجرة')}</div>`);
};

// 8) موقف شيك أوراق الدفع
VIEWS.acc_rep_chqpay = async () => {
  const sp = spOf(), from = sp.get('from') || '', to = sp.get('to') || '';
  const d = await api('/api/acc/reports/notes-payable?from=' + from + '&to=' + to);
  const ST = { paid: 'اتسدد', pending: 'في المحفظة', void: 'ملغي', bounced: 'مرتجع' };
  const rows = d.rows.map((r) => `<tr><td>${esc(r.party_name || '—')}</td><td class="num">${esc(r.cheque_no || '—')}</td><td>${esc(r.bank || '—')}</td><td class="num">${r.due || '—'}</td><td class="num">${n2(r.amount)}</td><td>${esc(ST[r.status] || r.status)}</td><td>${esc(r.account || '—')}</td><td class="num">${r.done_date || '—'}</td></tr>`).join('');
  render('acc_rep_chqpay', `<div class="card print-area"><h2>موقف شيك أوراق الدفع</h2>${rpForm('acc_rep_chqpay', sp)}${rpBar()}
    <div class="kpis small"><div class="kpi accent"><div class="kn">${n2(d.totals.all)}</div><div class="kl">إجمالي الأوراق (${d.counts.all})</div></div><div class="kpi"><div class="kn">${n2(d.totals.paid)}</div><div class="kl">اتسددت (${d.counts.paid})</div></div><div class="kpi"><div class="kn">${n2(d.totals.portfolio)}</div><div class="kl">في المحفظة (${d.counts.portfolio})</div></div></div>
    <div class="table-wrap"><table class="grid"><thead><tr><th>المورد</th><th>رقم الشيك</th><th>البنك</th><th>الاستحقاق</th><th>المبلغ</th><th>الحالة</th><th>اتسدد من</th><th>تاريخ السداد</th></tr></thead><tbody>${rows || '<tr><td colspan="8" class="muted">لا توجد أوراق دفع في الفترة.</td></tr>'}</tbody></table></div>
    <p class="muted">أوراق الدفع الصادرة لموردين: اللي في المحفظة لم اتصرفش، واللي اتسدد ظهر في كشف البنك اللي اتصرف منه.</p></div>`);
};

const tsAr = (v) => { if (!v) return ''; const t = new Date(v); return isNaN(t) ? String(v).slice(0, 16).replace('T', ' ') : t.toLocaleString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }); };
// ===== الإيرادات المقدمة (2402): جدول الاستحقاق وفك المستحق =====
VIEWS.acc_deferred = async () => {
  if (!state.settings || !state.settings.company_name) state.settings = await api('/api/settings');
  const sp = spOf();
  const partyId = sp.get('party_id') || '';
  const period = sp.get('period') || '';
  const q = new URLSearchParams();
  if (partyId) q.set('party_id', partyId);
  if (period) q.set('period', period);
  const [d, parties, log] = await Promise.all([
    api('/api/acc/deferred' + (q.toString() ? '?' + q.toString() : '')),
    api('/api/acc/parties?kind=customer'),
    api('/api/acc/deferred/log'),
  ]);
  const rows = d.rows.map((r) => `<tr>
      <td>${r.source === 'advance' ? `<a href="#/acc_voucher?no=${encodeURIComponent(r.number)}">${esc(r.number)}</a> <small class="muted">دفعة مقدمة</small>` : `<a href="#/acc_invoice?id=${r.id}">${esc(r.number)}</a>`}</td>
      <td>${esc(r.date || '')}</td>
      <td>${esc(r.party_name || '')}</td>
      <td class="num">${n2(r.total)}</td>
      <td class="num">${n2(r.invoiced)}</td>
      <td class="num">${n2(r.scheduled)}</td>
      <td class="num" style="${Number(r.schedulable) > 0.004 ? 'font-weight:700' : 'color:#94a3b8'}">${n2(r.schedulable)}</td>
      <td>${esc(r.next_period || '—')}</td>
      <td>${r.source === 'advance' ? `<span class="${Number(r.adv_remaining) > 0.004 ? 'pos' : 'muted'}">${esc(r.adv_status_label || (Number(r.adv_remaining) > 0.004 ? 'مفتوحة' : 'مسواة كاملة'))}</span>${r.order_no ? `<div class="muted" style="font-size:.8em">أمر بيع ${esc(r.order_no)}</div>` : ''}` : ((Number(r.remaining) > 0.004 || Number(r.schedulable) > 0.004) ? '<span class="pos">جاري</span>' : '<span class="muted">مكتمل</span>')}</td>
    </tr>`).join('');
  const partyOpts = (parties || []).filter((p) => Number(p.active) !== 0).map((p) => `<option value="${p.id}" ${String(p.id) === String(partyId) ? 'selected' : ''}>${esc(p.name)}</option>`).join('');
  const logRows = (log.rows || []).map((x) => `<tr class="${Number(x.reversed) ? 'off' : ''}">
      <td>${esc(tsAr(x.created_at))}</td>
      <td>${esc(x.action === 'release' ? 'قيد تأجيل' : x.action === 'reverse' ? 'تراجع' : x.action === 'void' ? 'إلغاء فاتورة' : x.action)}</td>
      <td>${esc(x.inv_number || x.vch_no || '')}</td>
      <td>${esc(x.period || '')}</td>
      <td class="num">${n2(x.amount)}</td>
      <td>${esc(x.jv_number || '—')}</td>
      <td>${esc(x.user_name || '')}</td>
      <td class="no-print">${x.action === 'release' && !Number(x.reversed) ? `<button class="sm ghost" onclick="reverseDefer(${x.id})">تراجع</button>` : Number(x.reversed) ? '<span class="muted">اتتراجع</span>' : ''}</td>
    </tr>`).join('');
  render('acc_deferred', `<div class="card print-area rep">${repHead('الإيرادات المقدمة', 'إيرادات مفوترة أو مستلمة مقدمًا، وتُحمَّل على الشهور حسب جدول الاستحقاق')}
    <p class="muted">البنود اللي بتتحمّل على الشهور بيتسجل صافي البند بعد الخصم وقبل الضريبة على حساب الإيرادات المقدمة (2402) بدل الإيراد، وكل شهر بيتحمّل بقسطه من جدول الاستحقاق. يتم إنشاء قيد التأجيل تلقائيًا عند استحقاق كل شهر، وإنشاء القيد بإيدك بيعرض القيد قبل ما يترحّل.</p>
    <form class="row no-print" style="gap:8px;align-items:flex-end;flex-wrap:wrap;margin-bottom:8px" onsubmit="event.preventDefault();location.hash='#/acc_deferred?party_id='+this.party_id.value+'&period='+this.period.value">
      <label class="f" style="max-width:200px">العميل<select name="party_id"><option value="">كل العملاء</option>${partyOpts}</select></label>
      <label class="f" style="max-width:180px">الشهر (فاضي = الكل)<input type="month" name="period" dir="ltr" value="${esc(period)}" style="padding:7px 8px"></label>
      <button>عرض</button>
    </form>
    <div class="no-print" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px">
      <a class="sm ghost" style="padding:7px 12px;border:1px solid #cbd5e1;border-radius:8px" href="/api/acc/deferred.xlsx?party_id=${encodeURIComponent(partyId)}&period=${encodeURIComponent(period)}">Excel</a>
      <button type="button" class="ghost" style="padding:7px 12px" onclick="window.print()">طباعة</button>
      <label style="display:flex;gap:6px;align-items:center;margin:0">إنشاء قيد لحد شهر <input type="month" id="dfPeriod" dir="ltr" value="${esc(d.current_period || '')}" style="padding:6px 8px"></label>
      <button type="button" onclick="releaseDefer()">إنشاء قيد التأجيل</button>
    </div>
    <div class="table-wrap"><table class="grid"><thead><tr><th>الفاتورة</th><th>التاريخ</th><th>العميل</th><th class="num">الإجمالي</th><th class="num">المفوتر</th><th class="num">المجدول</th><th class="num">المتاح للجدولة</th><th>الاستحقاق القادم</th><th>الحالة</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="9" class="muted">لا يوجد إيراد مقدم مسجل لحد الآن</td></tr>'}</tbody>
    <tfoot><tr><td>الإجمالي</td><td></td><td></td><td class="num">${n2(d.totals.total)}</td><td class="num">${n2(d.totals.invoiced)}</td><td class="num">${n2(d.totals.scheduled)}</td><td class="num">${n2(d.totals.schedulable)}</td><td colspan="2"></td></tr></tfoot></table></div>
    <h3 style="margin-top:18px">سجل قيود التأجيل والتراجع</h3>
    <div class="table-wrap"><table class="grid"><thead><tr><th>التاريخ والوقت</th><th>العملية</th><th>الفاتورة</th><th>الشهر</th><th class="num">المبلغ</th><th>القيد</th><th>اللي عملها</th><th class="no-print"></th></tr></thead>
    <tbody>${logRows || '<tr><td colspan="8" class="muted">لا توجد قيود تأجيل لحد الآن</td></tr>'}</tbody></table></div></div>`);
};
// معاينة القيد قبل الترحيل: مدين/دائن/المبلغ/تاريخ القيد، وبعدها تأكيد
window.releaseDefer = async () => {
  const el = document.getElementById('dfPeriod');
  const period = el ? el.value : '';
  if (!period) return toast('اختر الشهر الذي سيُقفل حتى نهايته', true);
  let pv;
  try { pv = await api('/api/acc/deferred/preview?period=' + encodeURIComponent(period)); } catch (e) { return toast(e.message || 'خطأ', true); }
  if (!pv.rows || !pv.rows.length) return toast('لا يوجد مستحق مفتوح لحد ' + (pv.until || period));
  const trs = pv.rows.map((r) => `<tr class="${r.closed ? 'off' : ''}">
      <td>${esc(r.invoice)}${r.source === 'advance' ? ' <small class="muted">دفعة مقدمة</small>' : ''}</td><td>${esc(r.period)}</td><td>${esc(r.date)}</td>
      <td>${esc(r.debit.code)} ${esc(r.debit.name)}</td>
      <td>${r.credits.map((c) => esc(c.code) + ' ' + esc(c.name) + ' — ' + n2(c.amount)).join('<br>')}</td>
      <td class="num">${n2(r.amount)}</td>
      <td>${r.closed ? '<span class="neg">' + esc(r.closed_note) + '</span>' : 'هيترحّل'}</td></tr>`).join('');
  const ok = pv.rows.length - pv.closed_count;
  modal('تأكيد إنشاء قيد التأجيل لحد ' + esc(period), `<p class="muted">ده القيد اللي هيترحّل بالظبط. تاريخ القيد آخر يوم في شهر استحقاقه.</p>
    <div class="table-wrap"><table class="grid"><thead><tr><th>الفاتورة</th><th>شهر الاستحقاق</th><th>تاريخ القيد</th><th>مدين</th><th>دائن</th><th class="num">المبلغ</th><th>الحالة</th></tr></thead><tbody>${trs}</tbody>
    <tfoot><tr><td colspan="5">الإجمالي</td><td class="num">${n2(pv.postable === undefined ? pv.total : pv.postable)}</td><td></td></tr></tfoot></table></div>
    ${pv.closed_count ? `<p class="neg">${pv.closed_count} شهر لن يُرحَّل — السبب في عمود «الحالة» (فترة مقفولة أو عليه فاتورة).</p>` : ''}
    <div class="actions"><button type="button" onclick="deferConfirm('${esc(period)}')">تأكيد الترحيل (${ok})</button><button type="button" class="ghost" onclick="this.closest('.modal-bg').remove()">إلغاء</button></div>`, { wide: true });
};
window.deferConfirm = async (period) => {
  document.querySelectorAll('.modal-bg').forEach((m) => m.remove());
  try {
    const r = await api('/api/acc/deferred/release', 'POST', { period });
    const sk = (r && r.skipped) || [];
    const skTxt = sk.length ? ' — اتخطى: ' + sk.map((x) => (x.invoice ? x.invoice + ': ' : '') + x.reason).join(' · ') : '';
    if (!r.journals || !r.journals.length) toast(('لا يوجد مستحق اترحّل لحد ' + (r.until || period)) + skTxt, true);
    else toast('اترحّل ' + r.journals.length + ' قيد بإجمالي ' + n2(r.amount));
    if (r.skipped && r.skipped.length) toast(r.skipped.length + ' شهر ما اترحّلش: ' + r.skipped[0].reason, true);
    VIEWS.acc_deferred();
  } catch (e) { toast(e.message || 'خطأ', true); }
};
window.reverseDefer = async (id) => {
  if (!await appConfirm('تراجع عن قيد التأجيل؟ القيد هيتشال من الدفتر والصفوف ترجع مفتوحة، والسجل بيفضل.')) return;
  try {
    const r = await api('/api/acc/deferred/reverse', 'POST', { log_id: id });
    toast('اتشال القيد ' + (r.journal || '') + ' ورجع المستحق مفتوح');
    VIEWS.acc_deferred();
  } catch (e) { toast(e.message || 'خطأ', true); }
};

// ===== قوالب التأجيل: تقسيم الدفعة المقدمة على فترات (على طريقة قيود) =====
VIEWS.acc_defer_plans = async () => {
  if (!state.settings || !state.settings.company_name) state.settings = await api('/api/settings');
  const [advs, parties, accs, log] = await Promise.all([
    api('/api/acc/defer-advances').catch(() => []),
    api('/api/acc/parties?kind=customer').catch(() => []),
    api('/api/acc/accounts').catch(() => []),
    api('/api/acc/deferred/log').catch(() => ({ rows: [] })),
  ]);
  const revAccs = (accs || []).filter((a) => !a.is_group && a.type === 'revenue' && Number(a.active) !== 0);
  const rows = advs.map((a) => `<tr>
      <td><a href="#/acc_voucher?no=${encodeURIComponent(a.voucher_no)}">${esc(a.voucher_no)}</a></td>
      <td>${esc(a.date || '')}</td>
      <td>${esc(a.party_name || '')}</td>
      <td class="num">${n2(a.amount)}</td>
      <td class="num">${n2(a.invoiced)}</td>
      <td class="num">${n2(a.scheduled_total)}</td>
      <td class="num" style="${Number(a.schedulable) > 0.004 ? 'font-weight:700' : 'color:#94a3b8'}">${n2(a.schedulable)}</td>
      <td>${esc(a.next_period || '—')}</td>
    </tr>`).join('');
  const partyOpts = (parties || []).filter((p) => Number(p.active) !== 0).map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join('');
  const logRows = (log.rows || []).map((x) => `<tr class="${Number(x.reversed) ? 'off' : ''}">
      <td>${esc(tsAr(x.created_at))}</td>
      <td>${esc(x.action === 'release' ? 'قيد تأجيل' : x.action === 'reverse' ? 'تراجع' : x.action === 'schedule' ? 'قالب تأجيل' : x.action === 'void' ? 'إلغاء مستند' : x.action)}</td>
      <td>${esc(x.inv_number || x.vch_no || '')}</td>
      <td>${esc(x.period || '')}</td>
      <td class="num">${n2(x.amount)}</td>
      <td>${esc(x.jv_number || '—')}</td>
      <td>${esc(x.user_name || '')}</td>
    </tr>`).join('');
  render('acc_defer_plans', `<div class="card print-area rep">${repHead('قوالب التأجيل', 'تقسيم الدفعة المقدمة على فترات وتحميل إيرادها شهر بشهر')}
    <p class="muted">سند القبض بيقبض الفلوس ويسجل الالتزام على 2402 «إيرادات مقدمة» وبس. هنا تحدد نوع التأجيل وحساب التأجيل وعدد الفترات وطريقة الحساب وأساس تاريخ البدء، وبعد كده «إنشاء قيد التأجيل» بيرحّل استحقاق الشهر.</p>
    <form id="dpForm" class="row no-print" style="gap:8px;flex-wrap:wrap;align-items:flex-end;margin-bottom:10px" onsubmit="event.preventDefault();dpPreview()">
      <label class="f" style="max-width:190px">نوع التأجيل<select name="kind"><option value="advance">دفعة مقدمة</option></select></label>
      <label class="f" style="max-width:200px">العميل<select name="party_id" onchange="dpFilter()"><option value="">— اختار العميل —</option>${partyOpts}</select></label>
      <label class="f" style="max-width:250px">سند القبض (رقم السند)<select name="voucher_id" onchange="dpStats();dpSched()" disabled><option value="">—</option></select></label>
      <label class="f" style="max-width:230px">حساب التأجيل<select name="rev_account_id">${revAccs.map((a) => `<option value="${a.id}">${esc(a.code)} ${esc(a.name)}</option>`).join('')}</select></label>
      <label class="f" style="max-width:130px;min-width:120px">عدد الشهور<input name="periods" type="number" min="1" max="120" step="1" value="" style="min-width:110px"></label>
      <label class="f" style="max-width:140px">طريقة الحساب<select name="method" disabled><option>خط مستقيم</option></select></label>
      <label class="f" style="max-width:170px">تاريخ البداية<input name="start_date" type="date" dir="ltr" value="${new Date().toISOString().slice(0, 10)}" style="padding:6px 8px"></label>
      <label class="f" style="max-width:170px">أساس تاريخ البدء<select name="date_basis"><option value="end">نهاية الشهر</option><option value="start">بداية الشهر</option></select></label>
      <button type="submit">معاينة التقسيم</button>
    </form>
    <div id="dpStatsBox" class="no-print" style="margin:0 0 8px"></div>
    <div id="dpPreviewBox" class="no-print"></div>
    <div id="dpSchedBox" class="no-print"></div>
    <h3 style="margin-top:18px">تخصيص دفعة مقدمة على فاتورة قائمة</h3>
    <p class="muted" style="margin:0 0 8px">بتختار الدفعة والفاتورة والمبلغ (أقصى حاجة = الأقل من المتاح في الدفعة والمتبقي على الفاتورة)، وتشوف القيد قبل الترحيل: 2402 «إيرادات مقدمة» مدين / حساب العميل دائن — من غير إيراد، وجدول استحقاق الدفعة بيقل بالمبلغ.</p>
    <form id="alForm" class="row no-print" style="gap:8px;flex-wrap:wrap;align-items:flex-end;margin-bottom:10px" onsubmit="event.preventDefault();alPreview()">
      <label class="f" style="max-width:260px">سند القبض<select name="voucher_id" onchange="alLoadInv()">${advs.filter((a) => Number(a.available) > 0.004).map((a) => `<option value="${a.id}" data-party="${a.party_id || ''}" data-avail="${a.available}">${esc(a.voucher_no)} · ${esc(a.party_name || '')} · متاح ${n2(a.available)}</option>`).join('') || '<option value="">لا توجد دفعات متاحة</option>'}</select></label>
      <label class="f" style="max-width:320px">الفاتورة<select name="invoice_id"><option value="">—</option></select></label>
      <label class="f" style="max-width:150px">المبلغ<input name="amount" type="number" step="0.01" min="0" placeholder="الأقصى"></label>
      <label class="f" style="max-width:170px">تاريخ القيد<input name="date" type="date" dir="ltr" value="${new Date().toISOString().slice(0, 10)}"></label>
      <button type="submit">معاينة القيد</button>
    </form>
    <div id="alPreviewBox" class="no-print"></div>
    <div class="no-print" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:10px 0">
      <label style="display:flex;gap:6px;align-items:center;margin:0">إنشاء قيد لحد شهر <input type="month" id="dfPeriod" dir="ltr" value="${esc(new Date().toISOString().slice(0, 7))}" style="padding:6px 8px"></label>
      <button type="button" onclick="releaseDefer()">إنشاء قيد التأجيل</button>
      <button type="button" class="ghost" style="padding:7px 12px" onclick="window.print()">طباعة</button>
    </div>
    <div class="table-wrap"><table class="grid"><thead><tr><th>سند القبض</th><th>التاريخ</th><th>العميل</th><th class="num">الإجمالي</th><th class="num">المفوتر</th><th class="num">المجدول</th><th class="num">المتاح للجدولة</th><th>الاستحقاق القادم</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="8" class="muted">لا توجد دفعات مقدمة مسجلة لحد الآن</td></tr>'}</tbody></table></div>
    <h3 style="margin-top:18px">سجل قيود التأجيل</h3>
    <div class="table-wrap"><table class="grid"><thead><tr><th>التاريخ والوقت</th><th>العملية</th><th>المستند</th><th>الفترة</th><th class="num">المبلغ</th><th>القيد</th><th>اللي عملها</th></tr></thead>
    <tbody>${logRows || '<tr><td colspan="7" class="muted">لا توجد قيود تأجيل لحد الآن</td></tr>'}</tbody></table></div></div>`);
  window.dpForm = document.getElementById('dpForm');
  window.dpAdvs = advs;
  window.dpStats = () => {
    const f = document.getElementById('dpForm'), box = document.getElementById('dpStatsBox');
    if (!f || !box) return;
    const a = (window.dpAdvs || []).find((x) => String(x.id) === String(f.voucher_id.value));
    const btn = f.querySelector('button[type=submit]');
    if (!a) { box.innerHTML = ''; if (btn) btn.disabled = false; return; }
    const okSched = Number(a.schedulable) > 0.004;
    box.innerHTML = `<div class="card" style="margin:0;padding:10px 12px"><div style="display:flex;gap:18px;flex-wrap:wrap;font-size:14px">
        <span>الإجمالي: <b>${n2(a.amount)}</b></span>
        <span>المفوتر: <b>${n2(a.invoiced)}</b></span>
        <span>المجدول: <b>${n2(a.scheduled_total)}</b></span>
        <span>المتاح للجدولة: <b style="color:${okSched ? '#0f766e' : '#b91c1c'}">${n2(a.schedulable)}</b></span>
      </div>${okSched ? '' : `<p class="muted" style="margin:8px 0 0">لا يوجد مبلغ متاح للجدولة: الإجمالي ${n2(a.amount)} = المفوتر ${n2(a.invoiced)} + المجدول ${n2(a.scheduled_total)}.${Number(a.invoiced) > 0.004 ? ' الجزء المفوتر إيراده اتسجل بالفاتورة، ولو عايز تحمّله على شهور أيضًا اعمل الأول قيد تسوية: <b>مدين 4101 إيرادات المبيعات / دائن 2402 إيرادات مقدمة</b> بنفس المبلغ — وبعدها اعمل قالب التأجيل.' : ''}</p>`}</div>`;
    if (btn) btn.disabled = !okSched;
  };
  if (typeof dpFilter === 'function') dpFilter();
  // الرجوع لنفس الاختيار بعد إعادة رسم الشاشة (بعد ترحيل شهر مثلًا)
  if (window.dpSel && window.dpSel.party) {
    const f0 = document.getElementById('dpForm');
    if (f0) {
      f0.party_id.value = window.dpSel.party;
      if (typeof dpFilter === 'function') dpFilter();
      if (window.dpSel.voucher) f0.voucher_id.value = window.dpSel.voucher;
    }
  }
  if (typeof dpStats === 'function') dpStats();
  if (typeof dpSched === 'function') dpSched();
  if (typeof alLoadInv === 'function') alLoadInv();
};
window.alLoadInv = async () => {
  const f = document.getElementById('alForm'); if (!f) return;
  const o = f.voucher_id.selectedOptions[0];
  const pid = o ? (o.dataset.party || '') : '';
  const sel = f.invoice_id; if (!sel) return;
  sel.innerHTML = '<option value="">—</option>';
  const box = document.getElementById('alPreviewBox'); if (box) box.innerHTML = '';
  if (!pid) return;
  try {
    const invs = ((await api('/api/acc/invoices?party_id=' + pid)) || []).filter((i) => (i.kind || 'sale') === 'sale' && i.status === 'posted' && Number(i.remaining) > 0.004);
    sel.innerHTML = invs.length
      ? invs.map((i) => `<option value="${i.id}" data-rem="${i.remaining}">${esc(i.number)} · ${esc(i.date)} · متبقي ${n2(i.remaining)}</option>`).join('')
      : '<option value="">لا توجد فواتير عليها متبقي لهذا العميل</option>';
  } catch (e) { toast(e.message || 'خطأ', true); }
};
window.alPreview = async () => {
  const f = document.getElementById('alForm'); const box = document.getElementById('alPreviewBox'); if (!f || !box) return;
  if (!f.party_id.value) return toast('اختار العميل الأول', true);
  if (!f.voucher_id.value) return toast('اختار سند القبض', true);
  if (!f.invoice_id.value) return toast('اختار الفاتورة', true);
  const body = { voucher_id: Number(f.voucher_id.value), invoice_id: Number(f.invoice_id.value), amount: f.amount.value === '' ? null : Number(f.amount.value), date: f.date.value, preview: true };
  try {
    const pv = await api('/api/acc/defer-allocate', 'POST', body);
    box.innerHTML = `<div class="card" style="margin:6px 0"><h3 style="margin:0 0 6px">معاينة القيد — تخصيص ${n2(pv.amount)} من ${esc(pv.voucher_no)} على ${esc(pv.invoice)}</h3>
      <p class="muted" style="margin:0 0 6px">المتاح في الدفعة ${n2(pv.available)} · المتبقي على الفاتورة ${n2(pv.invoice_left)} · أقصى مبلغ ${n2(pv.cap)}. القيد من غير إيراد: بيقلل رصيد العميل وبيقلل الالتزام على 2402.</p>
      <div class="table-wrap"><table class="grid"><thead><tr><th>الحساب</th><th class="num">مدين</th><th class="num">دائن</th></tr></thead><tbody>
        ${pv.entry.lines.map((l) => `<tr><td>${esc(l.code)} ${esc(l.name)}</td><td class="num">${Number(l.debit) ? n2(l.debit) : ''}</td><td class="num">${Number(l.credit) ? n2(l.credit) : ''}</td></tr>`).join('')}
        <tr style="font-weight:700"><td>الإجمالي</td><td class="num">${n2(pv.amount)}</td><td class="num">${n2(pv.amount)}</td></tr>
      </tbody></table></div>
      <div class="actions"><button type="button" onclick="alPost()">ترحيل القيد</button></div></div>`;
  } catch (e) { box.innerHTML = ''; toast(e.message || 'خطأ', true); }
};
window.alPost = async () => {
  const f = document.getElementById('alForm'); if (!f) return;
  const body = { voucher_id: Number(f.voucher_id.value), invoice_id: Number(f.invoice_id.value), amount: f.amount.value === '' ? null : Number(f.amount.value), date: f.date.value };
  try {
    const r = await api('/api/acc/defer-allocate', 'POST', body);
    toast('اترحّل القيد ' + (r.journal ? r.journal.number : '') + ' بتخصيص ' + n2(r.amount));
    VIEWS.acc_defer_plans();
  } catch (e) { toast(e.message || 'خطأ', true); }
};
// جدول الاستهلاك المحفوظ للدفعة المختارة: صف لكل شهر بحالته والقيد اللي رحّله، وزرار ترحيل لكل شهر مفتوح
window.dpSched = async () => {
  const f = document.getElementById('dpForm'); const box = document.getElementById('dpSchedBox');
  if (!f || !box) return;
  const vid = Number(f.voucher_id.value) || 0;
  if (!vid) { box.innerHTML = ''; return; }
  let d;
  try { d = await api('/api/acc/defer-schedule?voucher_id=' + vid); } catch (e) { box.innerHTML = ''; return; }
  if (!d || !d.rows || !d.rows.length) { box.innerHTML = '<div class="card" style="margin:6px 0;padding:10px 12px"><p class="muted" style="margin:0">لا يوجد جدول استهلاك محفوظ لهذه الدفعة — حدد عدد الشهور وتاريخ البداية واضغط «معاينة التقسيم» ثم «حفظ القالب».</p></div>'; return; }
  const dacc = d.rows[0];
  const trs = d.rows.map((r) => `<tr class="${r.status === 'done' ? 'off' : ''}">
      <td>${esc(r.period)}</td><td>${esc(r.entry_date || '')}</td><td class="num">${n2(r.amount)}</td>
      <td>${r.status === 'done' ? '<span class="pos">مُرحّل</span>' : '<span class="muted">مفتوح</span>'}</td>
      <td>${esc(r.jv_number || '—')}</td>
      <td class="no-print">${r.status === 'done' ? '' : `<button type="button" class="sm" onclick="dpReleaseMonth(${vid},'${esc(r.period)}')">ترحيل الشهر</button>`}</td>
    </tr>`).join('');
  box.innerHTML = `<div class="card" style="margin:6px 0;padding:10px 12px">
    <h3 style="margin:0 0 6px">جدول الاستهلاك — ${esc((f.voucher_id.selectedOptions[0] ? f.voucher_id.selectedOptions[0].textContent : '').split('—')[0].trim())}</h3>
    <p class="muted" style="margin:0 0 6px">${d.rows.length} شهر · الإجمالي ${n2(d.total)} · المُرحّل ${n2(d.released)} · المتبقي ${n2(d.open)} · مدين كل قيد على ${esc(dacc.defer_code || '')} ${esc(dacc.defer_name || '')} / دائن ${esc(dacc.rev_code || '')} ${esc(dacc.rev_name || '')}.</p>
    <div class="table-wrap"><table class="grid"><thead><tr><th>شهر الاستحقاق</th><th>تاريخ القيد</th><th class="num">المبلغ</th><th>الحالة</th><th>القيد</th><th class="no-print"></th></tr></thead><tbody>${trs}</tbody>
    <tfoot><tr><td>الإجمالي</td><td></td><td class="num">${n2(d.total)}</td><td></td><td></td><td class="no-print"></td></tr></tfoot></table></div></div>`;
};
window.dpReleaseMonth = async (vid, period) => {
  const f = document.getElementById('dpForm');
  if (f) window.dpSel = { party: f.party_id.value, voucher: f.voucher_id.value };
  try {
    const r = await api('/api/acc/deferred/release-one', 'POST', { voucher_id: vid, period });
    toast('اترحّل قيد ' + ((r.journal && r.journal.number) || '') + ' لشهر ' + period + ' بمبلغ ' + n2(r.amount));
    VIEWS.acc_defer_plans();
  } catch (e) { toast(e.message || 'خطأ', true); }
};
window.dpFilter = () => {
  const f = document.getElementById('dpForm'); if (!f) return;
  const pid = String(f.party_id.value || '');
  const sel = f.voucher_id;
  const box = document.getElementById('dpPreviewBox'); if (box) box.innerHTML = '';
  if (!pid) { sel.innerHTML = '<option value="">اختار العميل الأول</option>'; sel.disabled = true; return; }
  const list = (window.dpAdvs || []).filter((a) => String(a.party_id || '') === pid);
  sel.disabled = !list.length;
  sel.innerHTML = list.length
    ? list.map((a) => '<option value="' + a.id + '" data-avail="' + a.schedulable + '">' + esc(a.voucher_no) + ' — متاح للجدولة ' + n2(a.schedulable) + (Number(a.invoiced) > 0.004 ? ' · مفوتر ' + n2(a.invoiced) : '') + '</option>').join('')
    : '<option value="">لا توجد سندات قبض فيها دفعة مقدمة لهذا العميل</option>';
  if (typeof window.dpStats === 'function') window.dpStats();
};
window.dpPreview = async () => {
  const f = document.getElementById('dpForm'); const box = document.getElementById('dpPreviewBox');
  if (!f) return;
  if (!f.voucher_id.value) return toast('اختار سند القبض', true);
  const adv = (window.dpAdvs || []).find((x) => String(x.id) === String(f.voucher_id.value));
  if (adv && !(Number(adv.schedulable) > 0.004)) {
    if (box) box.innerHTML = `<div class="card" style="margin:6px 0;border-right:3px solid #b91c1c"><h3 style="margin:0 0 6px">لا يوجد مبلغ متاح للجدولة</h3>
      <p style="margin:0 0 6px">الإجمالي <b>${n2(adv.amount)}</b> · المفوتر <b>${n2(adv.invoiced)}</b> · المجدول <b>${n2(adv.scheduled_total)}</b> · المتاح للجدولة <b>0.00</b></p>
      <p class="muted" style="margin:0">لا يوجد مبلغ متاح للجدولة (الإجمالي = المفوتر + المجدول).${Number(adv.invoiced) > 0.004 ? ' الجزء المفوتر إيراده اتسجل بالفاتورة، ولو عايز تحمّله على شهور أيضًا اعمل الأول قيد تسوية: <b>مدين 4101 إيرادات المبيعات / دائن 2402 إيرادات مقدمة</b> بنفس المبلغ — وبعدها اعمل قالب التأجيل.' : ''}</p></div>`;
    return;
  }
  const body = { voucher_id: Number(f.voucher_id.value), periods: Number(f.periods.value) || 0, start_date: f.start_date.value, date_basis: f.date_basis.value, rev_account_id: Number(f.rev_account_id.value) || 0, preview: true };
  try {
    const pv = await api('/api/acc/defer-schedule', 'POST', body);
    const covNote = pv.covered > 0.004 ? '<p class="muted" style="margin:0 0 6px"><b>تنبيه:</b> منها ' + n2(pv.covered) + ' مغطّى بفواتير صادرة للعميل وإيراده مسجل بالفاتورة — القالب على ' + n2(pv.amount) + ' فقط.</p>' : '';
    const trs = pv.rows.map((r) => `<tr><td>${esc(r.period)}</td><td>${esc(r.date)}</td><td class="num">${n2(r.amount)}</td></tr>`).join('');
    box.innerHTML = `<div class="card" style="margin:6px 0"><h3 style="margin:0 0 6px">معاينة التقسيم — ${esc(pv.voucher_no)} · ${n2(pv.amount)} على ${pv.periods} فترة · ${esc(pv.rev_account.code)} ${esc(pv.rev_account.name)} · ${pv.date_basis === 'start' ? 'بداية الفترة' : 'نهاية الفترة'}</h3>${covNote}
      <div class="table-wrap"><table class="grid"><thead><tr><th>الفترة</th><th>تاريخ القيد</th><th class="num">المبلغ</th></tr></thead><tbody>${trs}</tbody></table></div>
      <div class="actions"><button type="button" onclick="dpSave()">حفظ القالب</button></div></div>`;
  } catch (e) { box.innerHTML = ''; toast(e.message || 'خطأ', true); }
};
window.dpSave = async () => {
  const f = document.getElementById('dpForm'); if (!f) return;
  const body = { voucher_id: Number(f.voucher_id.value), periods: Number(f.periods.value) || 0, start_date: f.start_date.value, date_basis: f.date_basis.value, rev_account_id: Number(f.rev_account_id.value) || 0 };
  try {
    const r = await api('/api/acc/defer-schedule', 'POST', body);
    toast('اتعمل قالب تأجيل ' + r.periods + ' شهر بإجمالي ' + n2(r.amount));
    window.dpSel = { party: f.party_id.value, voucher: f.voucher_id.value };
    VIEWS.acc_defer_plans();
  } catch (e) { toast(e.message || 'خطأ', true); }
};

// ===== مقارنة فترتين: قائمة الدخل والمصروفات جنب بعض =====
VIEWS.acc_compare = async () => {
  const sp = spOf(), y = new Date().getFullYear();
  const f1 = sp.get('from') || (y + '-01-01'), t1 = sp.get('to') || todayStr();
  const f2 = sp.get('from2') || ((y - 1) + '-01-01'), t2 = sp.get('to2') || ((y - 1) + '-12-31');
  const d = await api(`/api/acc/reports/compare?from=${f1}&to=${t1}&from2=${f2}&to2=${t2}`);
  const cell = (v) => (v === '' || v == null ? '' : n2(v));
  const pct = (v) => (v == null ? '—' : (v > 0 ? '+' : '') + n2(v) + '%');
  const row = (label, k, cls2 = '') => { const x = d.totals[k] || { p1: 0, p2: 0, diff: 0, pct: null }; return `<tr class="${cls2}"><td>${esc(label)}</td><td class="num">${cell(x.p1)}</td><td class="num">${cell(x.p2)}</td><td class="num ${x.diff > 0 ? 'pos' : x.diff < 0 ? 'neg' : ''}">${cell(x.diff)}</td><td class="num">${pct(x.pct)}</td></tr>`; };
  const detail = d.rows.map((r) => `<tr><td>${esc(r.code)} ${esc(r.name)}</td><td>${r.type === 'revenue' ? 'إيراد' : 'مصروف'}</td><td class="num">${cell(r.p1)}</td><td class="num">${cell(r.p2)}</td><td class="num ${r.diff > 0 ? 'pos' : r.diff < 0 ? 'neg' : ''}">${cell(r.diff)}</td><td class="num">${pct(r.pct)}</td></tr>`).join('');
  render('acc_compare', `<div class="card"><h2>مقارنة فترتين</h2>
    <form class="row no-print" style="gap:8px;flex-wrap:wrap;align-items:flex-end" onsubmit="event.preventDefault();location.hash='#/acc_compare?from='+this.from.value+'&to='+this.to.value+'&from2='+this.from2.value+'&to2='+this.to2.value">
      <label class="f">الفترة الأولى من<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(f1)}" onchange="dtSync(this)" style="flex:1 1 auto;min-width:60px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="from" value="${f1}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="flex:0 0 auto;width:34px;min-width:34px;padding:0;line-height:1">📅</button></span></label><label class="f">إلى<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(t1)}" onchange="dtSync(this)" style="flex:1 1 auto;min-width:60px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="to" value="${t1}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="flex:0 0 auto;width:34px;min-width:34px;padding:0;line-height:1">📅</button></span></label>
      <label class="f">الفترة الثانية من<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(f2)}" onchange="dtSync(this)" style="flex:1 1 auto;min-width:60px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="from2" value="${f2}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="flex:0 0 auto;width:34px;min-width:34px;padding:0;line-height:1">📅</button></span></label><label class="f">إلى<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(t2)}" onchange="dtSync(this)" style="flex:1 1 auto;min-width:60px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="to2" value="${t2}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="flex:0 0 auto;width:34px;min-width:34px;padding:0;line-height:1">📅</button></span></label>
      <button>عرض</button> <button type="button" class="ghost" onclick="window.print()">طباعة</button></form>
    <p class="muted">المقارنة على بنود الإيرادات والمصروفات من الدفتر (بدون قيد الإقفال). الفرق = الفترة الأولى − الثانية، والنسبة على أساس الفترة الثانية.</p>
    <div class="table-wrap"><table class="grid"><thead><tr><th>البند</th><th class="num">${esc(f1)} ← ${esc(t1)}</th><th class="num">${esc(f2)} ← ${esc(t2)}</th><th class="num">الفرق</th><th class="num">%</th></tr></thead><tbody>
      ${row('الإيرادات', 'revenue', 'grp')}${row('تكلفة الإيرادات', 'cogs')}${row('مجمل الربح', 'gross', 'grp')}${row('إيرادات أخرى', 'other')}${row('المصروفات', 'expenses')}${row('مصاريف تمويلية', 'fin')}${row('ضريبة الدخل', 'tax')}${row('صافي الربح', 'net', 'grp')}
    </tbody></table></div>
    <h3>تفصيل البنود (مرتبة بأكبر فرق)</h3>
    <div class="table-wrap"><table class="grid"><thead><tr><th>الحساب</th><th>النوع</th><th class="num">الفترة الأولى</th><th class="num">الفترة الثانية</th><th class="num">الفرق</th><th class="num">%</th></tr></thead><tbody>${detail || '<tr><td colspan="6" class="muted">لا توجد حركة في الفترتين</td></tr>'}</tbody></table></div></div>`);
};

// ===== الإيراد المستحق (1205): خدمة اتعملت ولم اتصدرتش فاتورة =====
VIEWS.acc_accrued = async () => {
  if (!state.settings || !state.settings.company_name) state.settings = await api('/api/settings');
  const [d, parties, accs] = await Promise.all([api('/api/acc/accrued'), api('/api/acc/parties?kind=customer'), api('/api/acc/accounts')]);
  const revAccs = (accs || []).filter((a) => !a.is_group && a.type === 'revenue' && Number(a.active) !== 0);
  const stTxt = (r) => r.status === 'linked' ? '<span class="pos">مربوط بفاتورة</span>' : r.status === 'open' ? '<span class="pos">مفتوح</span>' : '<span class="muted">معكوس</span>';
  const rows = d.rows.map((r) => `<tr class="${r.status === 'open' ? '' : 'off'}"><td>${esc(r.date)}</td><td>${esc(r.party_name || '')}</td><td>${esc(r.acc_code || '')} ${esc(r.acc_name || '')}</td><td class="num">${n2(r.amount)}</td><td>${esc(r.note || '')}</td><td>${r.journal_no ? esc(r.journal_no) : '—'}</td><td>${r.invoice_no ? esc(r.invoice_no) + (r.release_journal_no ? '<div class="muted" style="font-size:11px">قيد الربط ' + esc(r.release_journal_no) + '</div>' : '') : '—'}</td><td>${stTxt(r)}</td><td class="no-print">${r.status === 'open' ? `<button class="sm" onclick="linkAccrued(${r.id},${r.party_id})">ربط بفاتورة</button> <button class="sm ghost" onclick="reverseAccrued(${r.id})">عكس</button>` : ''}</td></tr>`).join('');
  render('acc_accrued', `<div class="card print-area rep">${repHead('الإيرادات المستحقة (غير مفوترة)', 'مبالغ اتستحقت ولم اتصدرتش فاتورة')}
    <p class="muted">خدمة اتعملت ولم اتصدرتش فاتورة: بيتسجل القيد مدين «إيرادات مستحقة (غير مفوترة)» 1205 / دائن حساب الإيراد، فالإيراد يدخل في فترة الخدمة. لما تصدر الفاتورة استخدم <b>«ربط بفاتورة»</b> (v1080): بيعمل قيد مدين العميل / دائن 1205 — المديونية تتحول لفاتورة والاستحقاق يقفل، ومن غير ما الإيراد يتسجل مرتين.</p>
    <form class="row no-print" style="gap:8px;flex-wrap:wrap;align-items:flex-end" onsubmit="event.preventDefault();accruedSave(this)">
      <label class="f">العميل<select name="party_id" required><option value="">اختر</option>${(parties || []).filter((p) => Number(p.active) !== 0).map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select></label>
      <label class="f">التاريخ<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(todayStr())}" onchange="dtSync(this)" style="flex:1 1 auto;min-width:60px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="date" value="${todayStr()}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="flex:0 0 auto;width:34px;min-width:34px;padding:0;line-height:1">📅</button></span></label>
      <label class="f">المبلغ<input type="number" name="amount" step="0.01" min="0.01" required></label>
      <label class="f">حساب الإيراد<select name="rev_account_id"><option value="">— إيراد المبيعات الافتراضي —</option>${revAccs.map((a) => `<option value="${a.id}">${esc(a.code)} - ${esc(a.full_name || a.name)}</option>`).join('')}</select></label>
      <label class="f">البيان<input name="note" placeholder="مثال: صيانة ديسمبر"></label>
      <button>تسجيل الاستحقاق</button>
    </form>
    <div class="table-wrap"><table class="grid"><thead><tr><th>التاريخ</th><th>العميل</th><th>حساب الإيراد</th><th class="num">المبلغ</th><th>البيان</th><th>القيد</th><th>الفاتورة</th><th>الحالة</th><th class="no-print"></th></tr></thead>
    <tbody>${rows || '<tr><td colspan="9" class="muted">لا توجد إيرادات مستحقة مسجلة</td></tr>'}</tbody>
    <tfoot><tr><td colspan="3">إجمالي المفتوح (${d.totals.count})</td><td class="num">${n2(d.totals.open)}</td><td colspan="5"></td></tr></tfoot></table></div></div>`);
};
window.accruedSave = async (f) => {
  try {
    const r = await api('/api/acc/accrued', 'POST', { party_id: Number(f.party_id.value), date: f.date.value, amount: Number(f.amount.value), rev_account_id: Number(f.rev_account_id.value) || null, note: f.note.value });
    toast('اتسجل الاستحقاق — قيد ' + (r.journal ? r.journal.number : ''));
    VIEWS.acc_accrued();
  } catch (e) { toast(e.message || 'خطأ', true); }
};
window.linkAccrued = async (id, partyId) => {
  let list = [];
  try { list = await api('/api/acc/invoices?kind=sale&party_id=' + partyId); } catch (e) { toast(e.message || 'خطأ', true); return; }
  const arr = (Array.isArray(list) ? list : (list.rows || [])).filter((i) => i.status === 'posted' && ((i.kind || 'sale') === 'sale'));
  if (!arr.length) { toast('مفيش فواتير مبيعات مرحّلة للعميل ده — أصدر الفاتورة الأول', true); return; }
  const opts = arr.map((i) => `<option value="${i.id}">${esc(i.number)} — ${esc(i.date)} — ${n2(i.total)}</option>`).join('');
  const bg = document.createElement('div');
  bg.className = 'modal-bg';
  bg.innerHTML = `<div class="modal"><h3>ربط الإيراد المستحق بفاتورة</h3>
    <p class="muted">الربط بيعمل قيد: مدين العميل / دائن 1205 «إيرادات مستحقة» — الإيراد ما يتسجلش مرتين.</p>
    <label class="f">الفاتورة<select id="accLinkInv">${opts}</select></label>
    <div class="actions"><button class="ghost" onclick="this.closest('.modal-bg').remove()">إلغاء</button><button onclick="doLinkAccrued(${id},this)">ربط</button></div></div>`;
  document.body.appendChild(bg);
};
window.doLinkAccrued = async (id, btn) => {
  const sel = document.getElementById('accLinkInv');
  try {
    const r = await api('/api/acc/accrued/' + id + '/link', 'POST', { invoice_id: Number(sel.value) });
    toast('اتربط بفاتورة ' + (r.invoice || '') + ' — قيد ' + (r.journal || ''));
    btn.closest('.modal-bg').remove(); VIEWS.acc_accrued();
  } catch (e) { toast(e.message || 'خطأ', true); }
};
window.reverseAccrued = async (id) => {
  if (!await appConfirm('عكس قيد الإيراد المستحق؟')) return;
  try { await api('/api/acc/accrued/' + id + '/reverse', 'POST', {}); toast('اتعكس'); VIEWS.acc_accrued(); } catch (e) { toast(e.message || 'خطأ', true); }
};

// v1080: شاشة المصروفات المستحقة (2401)
VIEWS.acc_accrued_exp = async () => {
  const [d, accs, trs] = await Promise.all([api('/api/acc/exp-accrued'), api('/api/acc/accounts'), api('/api/acc/treasury')]);
  const expAccs = (accs || []).filter((a) => !a.is_group && a.type === 'expense' && Number(a.active) !== 0);
  state.accTreasuries = trs || [];
  const stTxt = (r) => r.status === 'settled' ? '<span class="muted">مسدد</span>' : r.status === 'open' ? '<span class="pos">مفتوح</span>' : '<span class="muted">معكوس</span>';
  const rows = (d.rows || []).map((r) => `<tr class="${r.status === 'open' ? '' : 'off'}"><td>${esc(r.date)}</td><td>${esc(r.acc_code || '')} ${esc(r.acc_name || '')}</td><td class="num">${n2(r.amount)}</td><td>${esc(r.note || '')}</td><td>${r.journal_no ? esc(r.journal_no) : '—'}</td><td>${r.settle_no ? esc(r.settle_no) : '—'}</td><td>${stTxt(r)}</td><td class="no-print">${r.status === 'open' ? `<button class="sm" onclick="expAccruedSettle(${r.id})">سداد</button> <button class="sm ghost" onclick="expAccruedReverse(${r.id})">عكس</button>` : ''}</td></tr>`).join('');
  render('acc_accrued_exp', `<div class="card print-area rep">${repHead('المصروفات المستحقة (غير مدفوعة)', 'مصروف اتعمل ولسه ما اتدفعش')}
    <p class="muted">المصروف بيتسجل في فترة حدوثه: مدين حساب المصروف / دائن <b>2401 «مصروفات مستحقة»</b>. لما تدفعه استخدم «سداد»: مدين 2401 / دائن الخزينة أو البنك — فالمصروف ما يتسجلش مرتين ولا يطلع في فترة غلط.</p>
    <form class="row no-print" style="gap:8px;flex-wrap:wrap;align-items:flex-end" onsubmit="event.preventDefault();expAccruedSave(this)">
      <label class="f">حساب المصروف<select name="expense_account_id" required><option value="">اختر</option>${expAccs.map((a) => `<option value="${a.id}">${esc(a.code)} - ${esc(a.full_name || a.name)}</option>`).join('')}</select></label>
      <label class="f">التاريخ<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(todayStr())}" onchange="dtSync(this)" style="flex:1 1 auto;min-width:60px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="date" value="${todayStr()}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="flex:0 0 auto;width:34px;min-width:34px;padding:0;line-height:1">📅</button></span></label>
      <label class="f">المبلغ<input type="number" name="amount" step="0.01" min="0.01" required></label>
      <label class="f">البيان<input name="note" placeholder="مثال: كهرباء ديسمبر"></label>
      <button>تسجيل المصروف المستحق</button>
    </form>
    <div class="table-wrap"><table class="grid"><thead><tr><th>التاريخ</th><th>حساب المصروف</th><th class="num">المبلغ</th><th>البيان</th><th>قيد الاستحقاق</th><th>قيد السداد</th><th>الحالة</th><th class="no-print"></th></tr></thead>
    <tbody>${rows || '<tr><td colspan="8" class="muted">لا توجد مصروفات مستحقة مسجلة</td></tr>'}</tbody>
    <tfoot><tr><td colspan="2">إجمالي المستحق المفتوح (${d.totals.count})</td><td class="num">${n2(d.totals.open)}</td><td colspan="5"></td></tr></tfoot></table></div></div>`);
};
window.expAccruedSave = async (f) => {
  try {
    const r = await api('/api/acc/exp-accrued', 'POST', { expense_account_id: Number(f.expense_account_id.value), date: f.date.value, amount: Number(f.amount.value), note: f.note.value });
    toast('اتسجل المصروف المستحق — قيد ' + (r.journal || ''));
    VIEWS.acc_accrued_exp();
  } catch (e) { toast(e.message || 'خطأ', true); }
};
window.expAccruedSettle = (id) => {
  const trs = (state.accTreasuries || []);
  if (!trs.length) { toast('مفيش خزائن أو بنوك — اعملها من شاشة الخزينة الأول', true); return; }
  const opts = trs.map((t) => `<option value="${t.id}">${esc(t.name)}</option>`).join('');
  const bg = document.createElement('div');
  bg.className = 'modal-bg';
  bg.innerHTML = `<div class="modal"><h3>سداد مصروف مستحق</h3>
    <p class="muted">القيد: مدين 2401 «مصروفات مستحقة» / دائن الخزينة أو البنك.</p>
    <label class="f">الدفع من<select id="expSetTr">${opts}</select></label>
    <label class="f">التاريخ<input type="date" id="expSetDate" value="${todayStr()}"></label>
    <div class="actions"><button class="ghost" onclick="this.closest('.modal-bg').remove()">إلغاء</button><button onclick="expAccruedDoSettle(${id},this)">تسجيل السداد</button></div></div>`;
  document.body.appendChild(bg);
};
window.expAccruedDoSettle = async (id, btn) => {
  try {
    const r = await api('/api/acc/exp-accrued/' + id + '/settle', 'POST', { treasury_id: Number(document.getElementById('expSetTr').value), date: document.getElementById('expSetDate').value });
    toast('اتسدد — قيد ' + (r.journal || ''));
    btn.closest('.modal-bg').remove(); VIEWS.acc_accrued_exp();
  } catch (e) { toast(e.message || 'خطأ', true); }
};
window.expAccruedReverse = async (id) => {
  if (!await appConfirm('عكس قيد المصروف المستحق؟')) return;
  try { await api('/api/acc/exp-accrued/' + id + '/reverse', 'POST', {}); toast('اتعكس'); VIEWS.acc_accrued_exp(); } catch (e) { toast(e.message || 'خطأ', true); }
};

// ===== مكافأة نهاية الخدمة — قانون العمل 14/2025 =====
VIEWS.acc_eos = async () => {
  let st = { fraction_mode: 'prorata', pre2025_included: 0, law_start: '2025-09-01', cases: [] };
  try { st = await api('/api/acc/eos/settings'); } catch (e) { toast(e.message || 'تعذّرت قراءة الإعدادات', true); }
  let emps = [];
  try { emps = await api('/api/employees'); } catch (e) { emps = []; }
  const cases = st.cases || [];
  render('acc_eos', `<div class="card"><h2>تقدير مكافأة نهاية الخدمة (مبدئي)</h2>
    <p class="neg" style="margin:0 0 10px"><b>تقدير مبدئي — مش استحقاق قانوني نهائي.</b> المراجعة القانونية بعد شغالة على نطاق مادة 241 بند 3، ومعاملة الخدمة اللي قبل 1/9/2025، وكسر السنة. الشاشة دي للحساب والتقدير بس: لا يوجد صرف ولا تسوية ولا قيد من هنا.</p>
    <p class="muted">الحساب على نصوص قانون العمل 14/2025 (ساري من 1/9/2025): مادة 154، ومادة 241 بند 3، ومادة 172. الأجر المعتمد أساسي + متغير (مادة 1 بند 4). لا يوجد أجر أو مدة افتراضية في النظام: اللي بتكتبه هو اللي بيتحسب، وكل رقم بيظهر بأساسه.</p>
    <h3>إعدادات الشركة</h3>
    <form id="eosSet" class="row no-print" style="gap:10px;flex-wrap:wrap;align-items:flex-end">
      <label class="f" style="max-width:290px">كسر السنة<select name="fraction_mode"><option value="prorata" ${st.fraction_mode === 'prorata' ? 'selected' : ''}>نسبي بالشهور والأيام (الأدق — افتراضي)</option><option value="full_years" ${st.fraction_mode === 'full_years' ? 'selected' : ''}>سنوات كاملة بس (أقل دقة)</option></select></label>
      <label class="f" style="max-width:300px">خدمة ما قبل ${esc(st.law_start || '2025-09-01')}<select name="pre2025_included"><option value="1" ${st.pre2025_included ? 'selected' : ''}>داخلة بالنسب الجديدة (افتراضي)</option><option value="0" ${!st.pre2025_included ? 'selected' : ''}>مش داخلة في الحساب</option></select></label>
      <button type="submit" style="flex:0 0 auto;padding:10px 20px">حفظ الإعدادات</button></form>
    <p class="muted" style="margin:6px 0 0">الأساس: العبرة بتاريخ انتهاء الخدمة، والقانون الساري وقتها بيحكم التسوية كلها — فخدمة ما قبل 1/9/2025 بتتحسب بنسب القانون الجديد لما تنتهي الخدمة في 1/9/2025 أو بعده (نقض 151/36 لسنة 1970 و20800/95 لسنة 2026، ورأي المستشار القانوني لوزارة العمل). ولو نهاية الخدمة نفسها قبل 1/9/2025 فالقانون 12/2003 هو اللي يحكم.</p>
    <h3>الحساب</h3>
    <form id="eosCalc" class="row no-print" style="gap:10px;flex-wrap:wrap;align-items:flex-end">
      <label class="f" style="max-width:240px">الموظف (اختياري)<select name="employee"><option value="">— اكتب البيانات بنفسك —</option>${emps.map((e) => `<option value="${e.id}" data-hire="${esc(e.hire_date || '')}" data-sal="${e.base_salary || 0}">${esc(e.code)} ${esc(e.name)}</option>`).join('')}</select></label>
      <label class="f">تاريخ التعيين<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="" onchange="dtSync(this)" style="flex:1 1 auto;min-width:60px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="hire_date" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="flex:0 0 auto;width:34px;min-width:34px;padding:0;line-height:1">📅</button></span></label>
      <label class="f">نهاية الخدمة<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(todayStr())}" onchange="dtSync(this)" style="flex:1 1 auto;min-width:60px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="end_date" value="${todayStr()}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="flex:0 0 auto;width:34px;min-width:34px;padding:0;line-height:1">📅</button></span></label>
      <label class="f">الأجر الأساسي<input type="number" step="0.01" min="0" name="wage_basic"></label>
      <label class="f">الأجر المتغير<input type="number" step="0.01" min="0" name="wage_variable"></label>
      <label class="f">تاريخ الميلاد (لمادة 172)<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="" onchange="dtSync(this)" style="flex:1 1 auto;min-width:60px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="birth_date" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="flex:0 0 auto;width:34px;min-width:34px;padding:0;line-height:1">📅</button></span></label>
      <label style="display:flex;gap:6px;align-items:center;flex:1 1 420px"><input type="checkbox" style="width:auto" name="no_insurance"> الشركة تقدر تثبت إن لا توجد تغطية تأمينية عن المدة دي — عبء الإثبات على صاحب العمل (لمادة 172)</label>
      <label class="f" style="flex:1 1 420px">حالة مادة 241 (لو اخترتها)<select name="situation241"><option value="">— مش مطلوبة لباقي المواد —</option><option value="a">صاحب العمل كان يحق له الإنهاء لأسباب اقتصادية وعدّل شروط العقد مؤقتًا</option><option value="b">العامل أنهى العقد بعد التعديل ده بدون إخطار</option><option value="other">حالة تانية (استقالة أو إنهاء عادي)</option></select></label>
      <label class="f" style="flex:1 1 360px">سبب الإنهاء (المادة)<select name="case">${cases.map((c) => `<option value="${c.key}">${esc(c.label)}</option>`).join('')}</select></label>
      <button type="submit" style="flex:0 0 auto;min-width:120px;padding:10px 20px">احسب</button></form>
    <div id="eosOut"></div></div>`);
  const setForm = document.getElementById('eosSet');
  setForm.onsubmit = async (e) => {
    e.preventDefault();
    try { await api('/api/acc/eos/settings', 'POST', { fraction_mode: setForm.fraction_mode.value, pre2025_included: Number(setForm.pre2025_included.value) }); toast('اتحفظت الإعدادات'); VIEWS.acc_eos(); } catch (er) { toast(er.message || 'تعذّر الحفظ', true); }
  };
  const calcForm = document.getElementById('eosCalc');
  calcForm.employee.onchange = () => {
    const o = calcForm.employee.selectedOptions[0]; if (!o || !o.value) return;
    if (o.dataset.hire) calcForm.hire_date.value = o.dataset.hire;
    if (Number(o.dataset.sal)) calcForm.wage_basic.value = Number(o.dataset.sal);
    toast('اتملى تاريخ التعيين والأجر الأساسي من ملف الموظف — عدّلهم لو مختلفين');
  };
  calcForm.onsubmit = async (e) => {
    e.preventDefault();
    try {
      const r = await api('/api/acc/eos/calc', 'POST', { hire_date: calcForm.hire_date.value, end_date: calcForm.end_date.value, wage_basic: calcForm.wage_basic.value, wage_variable: calcForm.wage_variable.value, case: calcForm.case.value, situation241: calcForm.situation241.value, birth_date: calcForm.birth_date.value, no_insurance: calcForm.no_insurance.checked ? 1 : 0 });
      if (r.applicable === false) {
        document.getElementById('eosOut').innerHTML = `<p class="neg" style="margin-top:12px"><b>لا يوجد حساب:</b> ${esc(r.reason || '')}</p>`;
        return;
      }
      const S = r.service, W = r.wage;
      const segs = r.segments.map((g) => `<tr><td>${esc(g.label)}</td><td class="num">${g.months}</td><td class="num">${n2(g.years)}</td><td class="num">${n2(g.monthsPerYear)} شهر/سنة</td><td class="num">${n2(g.amount)}</td></tr>`).join('');
      document.getElementById('eosOut').innerHTML = `<div class="table-wrap" style="margin-top:12px"><table class="grid"><thead><tr><th>البند</th><th>الأساس</th></tr></thead><tbody>
        <tr><td>المادة المطبقة</td><td>${esc(r.case_label)}</td></tr>
        <tr><td>مدة الخدمة الكاملة</td><td>${esc(S.hire_date)} ← ${esc(S.end_date)} = ${S.total_months} شهر (${n2(S.total_years)} سنة)</td></tr>
        <tr><td>المدة المحسوبة</td><td>${esc(S.counted_from)} ← ${esc(S.end_date)} = ${S.counted_months} شهر (${n2(S.counted_years)} سنة)${S.dropped_months ? ' — و' + S.dropped_months + ' شهر لم تُحتسب (سنوات كاملة فقط)' : ''}</td></tr>
        <tr><td>مستبعد (قبل ${esc(r.law_start)})</td><td>${S.excluded_months ? S.excluded_months + ' شهر — ' + (r.settings.pre2025_included ? 'داخل بالإعداد' : 'غير محتسب حسب إعداد الشركة') : 'لا توجد'}</td></tr>
        ${r.article172 ? `<tr><td>مادة 172 — الأساس</td><td>تاريخ الميلاد ${esc(r.article172.birth_date)} — العمر عند نهاية الخدمة ${r.article172.age_at_end} سنة، وبلوغ 18 في ${esc(r.article172.minor_end)} و60 في ${esc(r.article172.sixty_at)}، ومؤكد إن لا يوجد حقوق تأمينية عن المدة دي</td></tr>
        ${r.article172.windows.map((w) => `<tr><td>مدة داخلة (${esc(w.label)})</td><td>${esc(w.from)} ← ${esc(w.to)} = ${w.months} شهر</td></tr>`).join('') || '<tr><td>مدة داخلة</td><td class="neg">لا توجد مدة مؤهلة</td></tr>'}
        <tr><td>إجمالي المدة المؤهلة</td><td>${r.article172.eligible_months} شهر</td></tr>` : ''}
        <tr><td>الأجر</td><td>أساسي ${n2(W.basic)} + متغير ${n2(W.variable)} = <b>${n2(W.total)}</b></td></tr>
      </tbody></table></div>
      <div class="table-wrap"><table class="grid"><thead><tr><th>الشريحة</th><th class="num">الشهور</th><th class="num">السنوات</th><th class="num">النسبة</th><th class="num">المبلغ</th></tr></thead>
      <tbody>${segs || '<tr><td colspan="5" class="muted">لا توجد مدة محسوبة — راجع التواريخ والإعدادات</td></tr>'}</tbody>
      <tfoot><tr><td colspan="4">إجمالي التقدير (مبدئي — مش استحقاق نهائي)</td><td class="num"><b>${n2(r.total)}</b></td></tr></tfoot></table></div>
      <ul class="muted" style="margin:10px 0 0 0">${r.notes.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
    } catch (er) { document.getElementById('eosOut').innerHTML = ''; toast(er.message || 'تعذّر الحساب', true); }
  };
};

// ===== الموازنة التقديرية: المستخدم بيدخل مبالغ شهريًا لكل حساب =====
const BUD_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
VIEWS.acc_budget = async () => {
  const sp = spOf(), year = sp.get('year') || String(new Date().getFullYear());
  const d = await api('/api/acc/budget?year=' + encodeURIComponent(year));
  const rowFor = (r) => `<tr data-id="${r.account_id}"><td style="white-space:nowrap">${esc(r.code)} ${esc(r.name)}</td>${r.months.map((v, i) => `<td style="padding:2px"><input class="budin" type="number" step="0.01" min="0" data-m="${i + 1}" value="${v ? v : ''}" style="width:76px;text-align:center;font-size:12px;padding:4px"></td>`).join('')}<td class="num budtot">${n2(r.months.reduce((t, x) => t + Number(x || 0), 0))}</td></tr>`;
  const rev = d.rows.filter((r) => r.type === 'revenue').map(rowFor).join('') || '<tr><td colspan="14" class="muted">لا يوجد حسابات إيراد</td></tr>';
  const exp = d.rows.filter((r) => r.type === 'expense').map(rowFor).join('') || '<tr><td colspan="14" class="muted">لا يوجد حسابات مصروفات</td></tr>';
  render('acc_budget', `<div class="card"><h2>الموازنة التقديرية</h2>
    <p class="muted">اكتب مبلغ الموازنة لكل شهر لكل حساب إيراد أو مصروف. الخانة الفاضية = صفر. المبالغ كلها بيدك، لا يوجد نسب أو أرقام جاهزة. بعد الحفظ تقدر تقارن الموازنة بالفعلي من تقرير «الموازنة مقابل الفعلي».</p>
    <form class="row no-print" style="gap:8px;align-items:flex-end;flex-wrap:wrap" onsubmit="event.preventDefault();location.hash='#/acc_budget?year='+this.year.value">
      <label class="f">السنة<input type="number" name="year" min="2000" max="2100" value="${esc(year)}"></label><button>عرض</button>
      <button type="button" class="ghost" onclick="window.print()">طباعة</button></form>
    <form id="budForm" onsubmit="saveBudget(event,${esc(year)})">
    <div class="table-wrap" style="overflow-x:auto;max-width:100%"><table class="grid" id="budTable" style="width:auto"><thead><tr><th style="white-space:nowrap">الحساب</th>${BUD_MONTHS.map((m) => `<th class="num" style="white-space:nowrap;font-size:12px">${m}</th>`).join('')}<th class="num" style="white-space:nowrap">الإجمالي</th></tr></thead>
      <tbody><tr class="grp"><td colspan="14">الإيرادات</td></tr>${rev}<tr class="grp"><td colspan="14">المصروفات</td></tr>${exp}</tbody>
      <tfoot><tr><td>إجمالي الموازنة</td>${d.months_total.map((v) => `<td class="num">${v ? n2(v) : '-'}</td>`).join('')}<td class="num">${n2(d.total)}</td></tr></tfoot></table></div>
    <div class="actions no-print" style="margin-top:10px"><button type="submit">حفظ الموازنة</button> <span class="muted">${d.budget_id ? 'الموازنة محفوظة لسنة ' + esc(String(d.year)) : 'لا توجد موازنة محفوظة بعد للسنة ' + esc(String(d.year))}</span></div></form></div>`);
  const upd = (inp) => { const tr = inp.closest('tr'); let t = 0; tr.querySelectorAll('input.budin').forEach((x) => { t += Number(x.value || 0); }); const c = tr.querySelector('.budtot'); if (c) c.textContent = n2(t); };
  document.querySelectorAll('input.budin').forEach((inp) => { inp.oninput = () => upd(inp); });
};
window.saveBudget = async (e, year) => {
  e.preventDefault();
  const lines = [];
  document.querySelectorAll('#budTable tbody tr[data-id]').forEach((tr) => {
    const id = Number(tr.dataset.id);
    tr.querySelectorAll('input.budin').forEach((inp) => { const v = Number(inp.value); if (v) lines.push({ account_id: id, month: Number(inp.dataset.m), amount: v }); });
  });
  try { const r = await api('/api/acc/budget', 'POST', { year: Number(year), lines }); toast('اتحفظت الموازنة — ' + r.lines + ' خانة'); VIEWS.acc_budget(); } catch (er) { toast(er.message || 'تعذّر حفظ الموازنة', true); }
};

// ===== توزيع الموازنة على الفروع: توزيع اختياري تحت موازنة الشركة =====
VIEWS.acc_budget_split = async () => {
  const sp = spOf(), year = sp.get('year') || String(new Date().getFullYear()), branch = sp.get('branch_id') || '';
  const d = await api('/api/acc/budget?year=' + encodeURIComponent(year) + (branch ? '&branch_id=' + encodeURIComponent(branch) : ''));
  const cell = (r) => {
    const comp = r.months.reduce((t, x) => t + Number(x || 0), 0);
    const mine = r.alloc_months.reduce((t, x) => t + Number(x || 0), 0);
    const oth = r.others_months.reduce((t, x) => t + Number(x || 0), 0);
    const rest = Math.round((comp - mine - oth) * 100) / 100;
    return `<tr data-id="${r.account_id}" data-comp="${comp}" data-others="${oth}"><td style="white-space:nowrap">${esc(r.code)} ${esc(r.name)}</td>${r.alloc_months.map((v, i) => `<td style="padding:2px"><input class="balloc" type="number" step="0.01" min="0" data-m="${i + 1}" value="${v ? v : ''}" style="width:76px;text-align:center;font-size:12px;padding:4px"></td>`).join('')}<td class="num">${comp ? n2(comp) : '-'}</td><td class="num bal">${n2(mine + oth)}</td><td class="num brest">${comp || mine + oth ? n2(rest) : '-'}</td></tr>`;
  };
  const show = d.rows.filter((r) => r.months.some((x) => Number(x || 0)) || r.alloc_months.some((x) => Number(x || 0)));
  const rev = show.filter((r) => r.type === 'revenue').map(cell).join('');
  const exp = show.filter((r) => r.type === 'expense').map(cell).join('');
  const body = !branch
    ? '<tr><td colspan="16" class="muted">اختر الفرع أولًا لتوزّع عليه من موازنة الشركة.</td></tr>'
    : (!show.length ? '<tr><td colspan="16" class="muted">لا توجد موازنة شركة محفوظة لهذه السنة — أنشئها من «الموازنة التقديرية» أولًا.</td></tr>'
      : `<tr class="grp"><td colspan="16">الإيرادات</td></tr>${rev}<tr class="grp"><td colspan="16">المصروفات</td></tr>${exp}`);
  render('acc_budget_split', `<div class="card"><h2>توزيع الموازنة على الفروع</h2>
    <p class="muted">الموازنة بتتكتب على مستوى الشركة من «الموازنة التقديرية»، وهنا توزّعها على الفروع. توزيع الفروع ما يزيدش أبدًا عن موازنة الشركة، والباقي غير الموزع بيظهر قدامك. مجموع موازنة الفروع = موازنة الشركة لما توزّعها كلها.</p>
    <form class="row no-print" style="gap:8px;align-items:flex-end;flex-wrap:wrap" onsubmit="event.preventDefault();location.hash='#/acc_budget_split?year='+this.year.value+(this.branch.value?'&branch_id='+this.branch.value:'')">
      <label class="f">السنة<input type="number" name="year" min="2000" max="2100" value="${esc(year)}"></label>
      <label class="f">الفرع<select name="branch"><option value="">اختر الفرع</option>${(d.branches || []).map((b) => `<option value="${b.id}" ${String(b.id) === branch ? 'selected' : ''}>${esc(b.code)} ${esc(b.name)}</option>`).join('')}</select></label>
      <button>عرض</button> <button type="button" class="ghost" onclick="window.print()">طباعة</button></form>
    <form id="ballocForm" onsubmit="saveBudgetBranch(event,${esc(year)},${branch || 'null'})">
    <div class="table-wrap" style="overflow-x:auto;max-width:100%"><table class="grid" id="ballocTable" style="width:auto"><thead><tr><th style="white-space:nowrap">الحساب</th>${BUD_MONTHS.map((m) => `<th class="num" style="white-space:nowrap;font-size:12px">${m}</th>`).join('')}<th class="num" style="white-space:nowrap">موازنة الشركة</th><th class="num" style="white-space:nowrap">الموزع على الفروع</th><th class="num" style="white-space:nowrap">غير موزع</th></tr></thead><tbody>${body}</tbody></table></div>
    ${branch ? '<div class="actions no-print" style="margin-top:10px"><button type="submit">حفظ توزيع الفرع</button></div>' : ''}</form></div>`);
  const upd = (inp) => {
    const tr = inp.closest('tr');
    const comp = Number(tr.dataset.comp) || 0, oth = Number(tr.dataset.others) || 0;
    let mine = 0; tr.querySelectorAll('input.balloc').forEach((x) => { mine += Number(x.value || 0); });
    const bal = tr.querySelector('.bal'), rest = tr.querySelector('.brest');
    if (bal) bal.textContent = n2(mine + oth);
    if (rest) { rest.textContent = n2(comp - mine - oth); rest.className = 'num brest' + (comp - mine - oth < -0.005 ? ' neg' : ''); }
  };
  document.querySelectorAll('#ballocTable input.balloc').forEach((inp) => { inp.oninput = () => upd(inp); });
};
window.saveBudgetBranch = async (e, year, branchId) => {
  e.preventDefault();
  if (!branchId) { toast('اختار الفرع الأول', true); return; }
  const lines = [];
  document.querySelectorAll('#ballocTable tbody tr[data-id]').forEach((tr) => {
    const id = Number(tr.dataset.id);
    tr.querySelectorAll('input.balloc').forEach((inp) => { const v = Number(inp.value); if (v) lines.push({ account_id: id, month: Number(inp.dataset.m), amount: v }); });
  });
  try { const r = await api('/api/acc/budget/branch', 'POST', { year: Number(year), branch_id: Number(branchId), lines }); toast('اتحفظ توزيع الفرع — ' + r.lines + ' خانة'); VIEWS.acc_budget_split(); } catch (er) { toast(er.message || 'تعذّر حفظ التوزيع', true); }
};

// ===== الموازنة مقابل الفعلي =====
VIEWS.acc_rep_budget = async () => {
  const sp = spOf(), year = sp.get('year') || String(new Date().getFullYear()), branch = sp.get('branch_id') || '';
  const d = await api('/api/acc/reports/budget-vs-actual?year=' + encodeURIComponent(year) + (branch ? '&branch_id=' + encodeURIComponent(branch) : ''));
  const pc = (v) => (v == null ? '—' : (v > 0 ? '+' : '') + n2(v) + '%');
  const cl = (v, type) => { if (!v) return ''; const good = type === 'revenue' ? v > 0 : v < 0; return good ? 'pos' : 'neg'; };
  const row = (r) => `<tr><td>${esc(r.code)} ${esc(r.name)}</td><td>${r.type === 'revenue' ? 'إيراد' : 'مصروف'}</td><td class="num">${r.budget ? n2(r.budget) : '-'}</td><td class="num">${n2(r.actual)}</td><td class="num ${cl(r.variance, r.type)}">${n2(r.variance)}</td><td class="num">${pc(r.pct)}</td></tr>`;
  const T = d.totals;
  const totRow = (label, x, type, cls2 = 'grp') => `<tr class="${cls2}"><td colspan="2">${esc(label)}</td><td class="num">${x.budget ? n2(x.budget) : '-'}</td><td class="num">${n2(x.actual)}</td><td class="num ${type ? cl(x.variance, type) : ''}">${n2(x.variance)}</td><td class="num">${pc(x.budget ? ((x.variance / Math.abs(x.budget)) * 100) : null)}</td></tr>`;
  const mrows = d.months.map((m) => `<tr><td>${BUD_MONTHS[m.month - 1]}</td><td class="num">${m.revenue.budget ? n2(m.revenue.budget) : '-'}</td><td class="num">${n2(m.revenue.actual)}</td><td class="num">${m.expense.budget ? n2(m.expense.budget) : '-'}</td><td class="num">${n2(m.expense.actual)}</td><td class="num">${n2(m.net.budget)}</td><td class="num">${n2(m.net.actual)}</td></tr>`).join('');
  const D = d.dist || {};
  const drow = (label, k) => { const x = D[k] || { company: 0, branches: 0, unallocated: 0, ok: true }; return `<tr><td>${esc(label)}</td><td class="num">${n2(x.company)}</td><td class="num">${n2(x.branches)}</td><td class="num ${x.unallocated ? 'neg' : ''}">${n2(x.unallocated)}</td><td class="num ${x.ok ? 'pos' : 'neg'}">${x.ok ? '✓ متطابق' : '✗ فيه غير موزع'}</td></tr>`; };
  const note = !d.has_budget ? '<p class="neg">لا توجد موازنة محفوظة لهذه السنة — يُعرض الفعلي وحده. أنشئ الموازنة من «الموازنة التقديرية».</p>'
    : (branch && !d.has_alloc ? '<p class="neg">لم تُوزَّع موازنة على هذا الفرع — يُعرض الفعلي وحده. وزّع عليه من «توزيع الموازنة على الفروع».</p>' : '');
  render('acc_rep_budget', `<div class="card"><h2>الموازنة مقابل الفعلي — ${esc(String(d.year))}${d.branch_name ? ' — ' + esc(d.branch_name) : ' — كل الفروع'}</h2>
    <form class="row no-print" style="gap:8px;flex-wrap:wrap;align-items:flex-end" onsubmit="event.preventDefault();location.hash='#/acc_rep_budget?year='+this.year.value+(this.branch.value?'&branch_id='+this.branch.value:'')">
      <label class="f">السنة<input type="number" name="year" min="2000" max="2100" value="${esc(year)}"></label>
      <label class="f">الفرع<select name="branch"><option value="">كل الفروع</option>${(d.branches || []).map((b) => `<option value="${b.id}" ${String(b.id) === branch ? 'selected' : ''}>${esc(b.code)} ${esc(b.name)}</option>`).join('')}</select></label>
      <button>عرض</button> <button type="button" class="ghost" onclick="window.print()">طباعة</button></form>
    ${note}
    <p class="muted">الفعلي من قيود الدفتر في السنة (بدون الافتتاحي والإقفال). ${branch ? 'الموازنة المعروضة هي توزيع الفرع من موازنة الشركة.' : 'الموازنة المعروضة هي موازنة الشركة.'} الفرق = الفعلي − الموازنة: في الإيراد الموجب كويس، وفي المصروف السالب كويس.</p>
    <div class="table-wrap"><table class="grid"><thead><tr><th>الحساب</th><th>النوع</th><th class="num">الموازنة</th><th class="num">الفعلي</th><th class="num">الفرق</th><th class="num">%</th></tr></thead><tbody>
      ${d.rows.map(row).join('') || '<tr><td colspan="6" class="muted">لا توجد موازنة ولا حركة في هذه السنة</td></tr>'}
    </tbody><tfoot>${totRow('إجمالي الإيرادات', T.revenue, 'revenue')}${totRow('إجمالي المصروفات', T.expense, 'expense')}${totRow('صافي (إيراد − مصروف)', T.net, '')}</tfoot></table></div>
    <h3>فحص توزيع الموازنة على الفروع</h3>
    <div class="table-wrap"><table class="grid"><thead><tr><th>النوع</th><th class="num">موازنة الشركة</th><th class="num">مجموع موازنة الفروع</th><th class="num">غير موزع</th><th>الحالة</th></tr></thead><tbody>${drow('الإيرادات', 'revenue')}${drow('المصروفات', 'expense')}</tbody></table></div>
    <h3>الشهر بشهر</h3>
    <div class="table-wrap"><table class="grid"><thead><tr><th>الشهر</th><th class="num">موازنة إيراد</th><th class="num">فعلي إيراد</th><th class="num">موازنة مصروف</th><th class="num">فعلي مصروف</th><th class="num">موازنة صافي</th><th class="num">فعلي صافي</th></tr></thead><tbody>${mrows}</tbody></table></div></div>`);
};

// ===== المخزون الراكد =====
VIEWS.acc_stock_aging = async () => {
  const sp = spOf(), days = sp.get('days') || '90', wh = sp.get('warehouse_id') || '';
  const d = await api('/api/acc/reports/stock-aging?days=' + encodeURIComponent(days) + (wh ? '&warehouse_id=' + encodeURIComponent(wh) : ''));
  const rows = d.rows.map((r) => `<tr><td>${esc(r.code)} ${esc(r.name)}</td><td>${esc(r.warehouse)}</td><td class="num">${n2(r.qty)} ${esc(r.unit)}</td><td class="num">${n2(r.unit_cost)}</td><td class="num">${n2(r.value)}</td><td>${esc(r.last_move || '—')}</td><td class="num">${r.idle_days == null ? 'متحركش' : r.idle_days}</td></tr>`).join('');
  render('acc_stock_aging', `<div class="card"><h2>المخزون الراكد</h2>
    <form class="row no-print" style="gap:8px;flex-wrap:wrap;align-items:flex-end" onsubmit="event.preventDefault();location.hash='#/acc_stock_aging?days='+this.days.value+(this.warehouse_id.value?'&warehouse_id='+this.warehouse_id.value:'')">
      <label class="f">من غير حركة أكتر من (يوم)<input type="number" name="days" min="0" max="3650" value="${esc(days)}"></label>
      <label class="f">المخزن<select name="warehouse_id"><option value="">كل المخازن</option>${(d.warehouses || []).map((w) => `<option value="${w.id}" ${String(w.id) === String(wh) ? 'selected' : ''}>${esc(w.name)}</option>`).join('')}</select></label>
      <button>عرض</button> <button type="button" class="ghost" onclick="window.print()">طباعة</button></form>
    <p class="muted">أصناف عليها رصيد فعلي ولم اتحركتش (مش داخلة ولا خارجة) من ${esc(days)} يوم أو أكتر. القيمة بتتحسب بمتوسط تكلفة الدخول للصنف. الصنف اللي متحركش نهائيًا بيظهر «متحركش».</p>
    <div class="table-wrap"><table class="grid"><thead><tr><th>الصنف</th><th>المخزن</th><th class="num">الرصيد</th><th class="num">تكلفة الوحدة</th><th class="num">القيمة</th><th>آخر حركة</th><th class="num">أيام راكد</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="7" class="muted">لا توجد مخزون راكد بهذه المدة</td></tr>'}</tbody>
    <tfoot><tr><td colspan="2">الإجمالي (${d.totals.count} صنف)</td><td class="num">${n2(d.totals.qty)}</td><td></td><td class="num">${n2(d.totals.value)}</td><td colspan="2"></td></tr></tfoot></table></div></div>`);
};

// ===== تقرير مخصص: مصدر + أعمدة + فترة + فلاتر + تجميع (كله من الحقول الحقيقية) =====
const CREP_SRC = [['sales', 'فواتير المبيعات'], ['purchases', 'فواتير الشراء'], ['journal', 'قيود اليومية'], ['items', 'الأصناف'], ['parties', 'العملاء والموردون'], ['treasury', 'الخزائن والبنوك والمحافظ']];
const CREP_COLS = {};
VIEWS.acc_customrep = async () => {
  const sp = spOf();
  const src = CREP_SRC.some(([k]) => k === sp.get('source')) ? sp.get('source') : 'sales';
  const meta = await api('/api/acc/custom-report?source=' + src);
  const from = sp.get('from') || '', to = sp.get('to') || '', group = sp.get('group') || '';
  const f = { branch: sp.get('branch') || '', party: sp.get('party') || '', item: sp.get('item') || '', status: sp.get('status') || '', cc: sp.get('cc') || '', kind: sp.get('kind') || '' };
  const colsQ = (sp.get('cols') || '').split(',').filter((k) => meta.available.some((c) => c.key === k));
  const cols = colsQ.length ? colsQ : (CREP_COLS[src] || meta.defaults || []);
  const run = sp.get('run') === '1';
  const needs = meta.filters;
  const [branches, parties, items, ccs] = await Promise.all([
    needs.includes('branch') ? api('/api/acc/branches').catch(() => []) : [],
    needs.includes('party') || needs.includes('kind') ? api('/api/acc/parties').catch(() => []) : [],
    needs.includes('item') ? api('/api/acc/items').catch(() => []) : [],
    needs.includes('cost_center') ? api('/api/acc/cost-centers').catch(() => []) : [],
  ]);
  const IN = 'padding:4px 6px;font-size:12.5px;height:30px';
  const sel = (name, label, opts, val, allLabel) => `<label class="f" style="min-width:120px;flex:0 1 150px">${label}<select name="${name}" style="${IN}"><option value="">${allLabel || 'الكل'}</option>${opts.map((o) => `<option value="${o[0]}" ${String(o[0]) === String(val) ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select></label>`;
  const dateF = (name, label, val) => `<label class="f" style="min-width:104px;flex:0 1 120px">${label}<span class="dtb" style="display:inline-flex;gap:3px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(val)}" onchange="dtSync(this)" style="flex:1;min-width:70px;padding:4px 4px;font-size:12px;height:30px;text-align:center"><input type="date" name="${name}" value="${val}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 5px;line-height:1;height:30px">📅</button></span></label>`;
  const filtersHtml = [
    needs.includes('branch') ? sel('branch', 'الفرع', branches.map((b) => [b.id, b.name]), f.branch) : '',
    needs.includes('party') ? sel('party', src === 'purchases' ? 'المورد' : 'الطرف', parties.map((p) => [p.id, (p.code ? p.code + ' ' : '') + p.name]), f.party) : '',
    needs.includes('kind') ? sel('kind', 'النوع', [['customer', 'عميل'], ['supplier', 'مورد']], f.kind) : '',
    needs.includes('item') ? sel('item', 'الصنف', items.map((i) => [i.id, i.code + ' ' + i.name]), f.item) : '',
    needs.includes('cost_center') ? sel('cost_center', 'مركز التكلفة', ccs.map((c) => [c.id, c.name]), f.cc) : '',
    needs.includes('status') ? sel('status', 'حالة المستند', src === 'items' || src === 'parties' ? [['1', 'نشط'], ['0', 'موقوف']] : [['posted', 'مرحّلة'], ['draft', 'مسودة'], ['void', 'ملغاة']], f.status) : '',
  ].join('');
  const groupOpts = ['<option value="">بدون تجميع</option>'].concat(meta.groups.map((g) => `<option value="${g.key}" ${g.key === group ? 'selected' : ''}>حسب ${esc(g.label)}</option>`)).join('');
  const colsHtml = meta.available.map((c) => `<label style="display:inline-flex;gap:4px;align-items:center;font-size:12px;white-space:nowrap"><input type="checkbox" name="c" value="${c.key}" ${cols.includes(c.key) ? 'checked' : ''} style="width:14px;height:14px;margin:0"> ${esc(c.label)}</label>`).join('');
  const form = `<div class="card no-print" style="padding:10px 12px"><h2 style="margin:0 0 6px;font-size:16px">تقرير مخصص</h2>
    <form id="crepForm" class="row no-print fbar" style="gap:6px;margin:0">
      <label class="f" style="min-width:130px;flex:0 1 170px">المصدر<select name="source" style="${IN}" onchange="location.hash='#/acc_customrep?source='+this.value">${CREP_SRC.map(([k, l]) => `<option value="${k}" ${k === src ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      ${dateF('from', 'من', from)}${dateF('to', 'إلى', to)}
      <label class="f" style="min-width:110px;flex:0 1 130px">التجميع<select name="group" style="${IN}">${groupOpts}</select></label>
      ${filtersHtml}
      <div style="flex:1 1 auto;display:flex;gap:6px;align-items:flex-end">
        <button type="submit" style="padding:5px 14px;height:30px">عرض</button>
        <button type="button" class="ghost" onclick="crepExport()" style="padding:5px 10px;height:30px;font-size:12.5px">تصدير Excel</button>
        ${run ? '<button type="button" class="ghost" onclick="window.print()" style="padding:5px 10px;height:30px;font-size:12.5px">طباعة</button>' : ''}
      </div>
      <div style="flex:1 1 100%;display:flex;flex-wrap:wrap;gap:2px 12px;align-items:center;margin-top:2px"><span class="muted" style="font-size:12px">الأعمدة:</span>${colsHtml}</div>
    </form></div>`;
  let result = '';
  if (run) {
    const qs = crepQuery();
    const r = await api('/api/acc/custom-report?' + qs);
    window._crepLast = qs;
    const head = r.columns.map((c) => `<th>${esc(c.label)}</th>`).join('');
    const body = r.rows.map((row) => `<tr>${row.map((v, i) => `<td class="${r.columns[i].type === 'num' ? 'num' : ''}">${r.columns[i].type === 'num' ? n2(v) : esc(String(v == null ? '' : v))}</td>`).join('')}</tr>`).join('');
    const trow = r.columns.map((c, i) => `<td class="${c.type === 'num' ? 'num' : ''}"><b>${i === 0 ? 'الإجمالي' : (c.type === 'num' ? n2(r.totals[c.key] || 0) : '')}</b></td>`).join('');
    result = `<div class="card print-area"><h2>${esc(r.label)}${r.group ? ' — حسب ' + esc(r.columns[0].label) : ''}</h2>
      <p class="muted no-print">${r.count} صف${r.from ? ' · من ' + r.from : ''}${r.to ? ' إلى ' + r.to : ''}</p>
      <div class="table-wrap" style="max-height:none"><table class="grid"><thead><tr>${head}</tr></thead><tbody>${body || `<tr><td colspan="${r.columns.length}" class="muted">لا توجد بيانات بهذه الفلاتر</td></tr>`}${r.rows.length && r.columns.length > 1 ? `<tr class="grp">${trow}</tr>` : ''}</tbody></table></div></div>`;
  }
  render('acc_customrep', form + result);
  const el = document.getElementById('crepForm');
  if (el) el.onsubmit = (ev) => {
    ev.preventDefault();
    const fd = new FormData(ev.target);
    const chosen = [...ev.target.querySelectorAll('input[name=c]:checked')].map((x) => x.value);
    CREP_COLS[src] = chosen;
    const p = new URLSearchParams();
    p.set('source', fd.get('source'));
    ['from', 'to', 'group', 'branch', 'party', 'kind', 'item', 'cost_center', 'status'].forEach((k) => { const v = fd.get(k); if (v) p.set(k === 'cost_center' ? 'cc' : k, v); });
    p.set('cols', chosen.join(','));
    p.set('run', '1');
    location.hash = '#/acc_customrep?' + p.toString();
  };
};
function crepQuery() {
  const sp = spOf();
  const p = new URLSearchParams();
  ['source', 'from', 'to', 'group', 'branch', 'party', 'kind', 'item', 'cc', 'status', 'cols'].forEach((k) => { const v = sp.get(k); if (v) p.set(k, v); });
  return p.toString();
}
window.crepExport = async () => {
  const qs = (window._crepLast || crepQuery());
  if (!qs) return toast('اعرض التقرير الأول', true);
  try {
    const r = await fetch('/api/acc/custom-report.xlsx?' + qs, { credentials: 'same-origin' });
    if (!r.ok) throw new Error('مقدرتش أطلع الملف');
    const blob = await r.blob();
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'تقرير-مخصص.xlsx'; document.body.appendChild(a); a.click(); a.remove();
  } catch (e) { toast(e.message, true); }
};

// ===== قائمة التدفقات النقدية =====
VIEWS.acc_rep_cashflow = async () => {
  const sp = spOf(), from = sp.get('from') || '', to = sp.get('to') || '', br = sp.get('branch_id') || '';
  let brs = [];
  try { brs = await api('/api/acc/branches'); } catch (e) { brs = []; }
  const q = 'from=' + from + '&to=' + to + '&branch_id=' + br;
  const d = await api('/api/acc/reports/cashflow?' + q);
  const secHtml = d.sections.map((s) => {
    const rows = s.rows.map((r) => `<tr><td>${esc(r.name)}</td><td class="num">${esc(r.code)}</td><td class="num">${r.inflow ? n2(r.inflow) : ''}</td><td class="num">${r.outflow ? n2(r.outflow) : ''}</td><td class="num"><b>${n2(r.inflow - r.outflow)}</b></td></tr>`).join('') || '<tr><td colspan="5" class="muted">لا توجد حركات في هذه الفئة.</td></tr>';
    return `<h3 style="margin:14px 0 6px">${esc(s.label)}</h3>
      <div class="table-wrap"><table class="grid"><thead><tr><th>الحساب المقابل</th><th>الكود</th><th>مقبوضات</th><th>مدفوعات</th><th>الصافي</th></tr></thead>
      <tbody>${rows}</tbody><tfoot><tr><td colspan="2"><b>إجمالي ${esc(s.label)}</b></td><td class="num"><b>${n2(s.inflow)}</b></td><td class="num"><b>${n2(s.outflow)}</b></td><td class="num"><b>${n2(s.net)}</b></td></tr></tfoot></table></div>`;
  }).join('');
  const diff = Number(d.check.diff) || 0;
  const diffBox = Math.abs(diff) > 0.005
    ? `<p style="margin-top:10px;font-weight:700;color:#b91c1c">⚠ فرق بين رصيد الختامي وأرصدة الخزينة والبنوك في الميزانية: ${n2(diff)} — الفرق ظاهر ومش متخفي.</p>`
    : `<p style="margin-top:10px;font-weight:600;color:#15803d">✓ الرصيد الختامي مطابق لأرصدة الخزينة والبنوك في الميزانية (${n2(d.check.gl_closing)}).</p>`;
  const accRows = (d.cash_accounts || []).map((a) => `<tr><td>${esc(a.name)}</td><td class="num">${esc(a.code)}</td><td class="num">${n2(a.balance)}</td></tr>`).join('');
  render('acc_rep_cashflow', `<div class="card print-area"><h2>قائمة التدفقات النقدية</h2>
    ${rpForm('acc_rep_cashflow', sp, `<label class="f">الفرع<select name="branch_id"><option value="">كل الفروع</option>${(brs || []).map((b) => `<option value="${b.id}"${String(b.id) === String(br) ? ' selected' : ''}>${esc(b.name)}</option>`).join('')}</select></label>`)}
    <div class="no-print" style="margin:6px 0 12px;display:flex;gap:8px;flex-wrap:wrap"><button class="sm ghost" onclick="window.print()">طباعة</button><button class="sm ghost" onclick="window.open('/api/acc/reports/cashflow.xlsx?${q}','_blank')">⬇ Excel</button></div>
    <div class="kpis small">
      <div class="kpi"><div class="kn">${n2(d.opening)}</div><div class="kl">الرصيد الافتتاحي</div></div>
      <div class="kpi"><div class="kn">${n2(d.inflow)}</div><div class="kl">إجمالي المقبوضات</div></div>
      <div class="kpi"><div class="kn">${n2(d.outflow)}</div><div class="kl">إجمالي المدفوعات</div></div>
      <div class="kpi"><div class="kn">${n2(d.net)}</div><div class="kl">صافي التدفق</div></div>
      <div class="kpi accent"><div class="kn">${n2(d.closing)}</div><div class="kl">الرصيد الختامي</div></div>
    </div>
    ${d.transfer && (d.transfer.inflow || d.transfer.outflow) ? `<p class="muted">تحويلات داخلية بين الخزائن والبنوك (ليست تدفقًا خارجيًا): داخل ${n2(d.transfer.inflow)} — خارج ${n2(d.transfer.outflow)}.</p>` : ''}
    ${secHtml}
    <h3 style="margin:16px 0 6px">أرصدة الخزينة والبنوك في آخر الفترة</h3>
    <div class="table-wrap"><table class="grid"><thead><tr><th>الحساب</th><th>الكود</th><th>الرصيد</th></tr></thead><tbody>${accRows || '<tr><td colspan="3" class="muted">لا يوجد حسابات نقدية.</td></tr>'}</tbody></table></div>
    ${diffBox}
    <p class="muted" style="margin-top:8px">المصدر: حركات الخزينة والبنوك الفعلية من القيود المرحّلة (مش من قائمة الدخل). تصنيف كل حساب (تشغيلي/استثماري/تمويلي) بيتظبط من دليل الحسابات ← «فئة التدفق النقدي».</p>
  </div>`);
};

// ---- ابدأ من هنا: دليل تهيئة الشركة خطوة بخطوة (صفحة مستقلة، علامات الإنجاز محفوظة لكل شركة) ----
const GS_STEPS = [
  { key: 'opening', t: 'الأرصدة الافتتاحية', d: 'ابدأ هنا: سجّل الخزائن والبنوك والعملاء والموردين والمخزون والأصول الثابتة في شاشات «الأرصدة الافتتاحية». بعد الانتهاء، افتح «القيد الافتتاحي المركزي» ورحّل القيد مرة واحدة — هذا ما يحوّل الأرصدة إلى قيود حقيقية في الدفاتر.', go: [['أرصدة افتتاحية', '#/acc_opening'], ['القيد المركزي', '#/acc_ob_central']] },
  { key: 'items', t: 'الأصناف والمخازن', d: 'أضف المخزن الأول (مثل «المخزن الرئيسي»)، وبعده الأصناف: صنف منتج يُخزَّن وله رصيد، وصنف خدمة لا يُخزَّن. إن كان لديك مخزون أول المدة فاكتبه في الأرصدة الافتتاحية لا كفاتورة شراء.', go: [['الأصناف والمخازن', '#/acc_items']] },
  { key: 'customers', t: 'العملاء', d: 'أضف عملاءك: الاسم والكود والتليفون وحد الائتمان. العميل الذي عليه رصيد قديم اكتب رصيده في «أرصدة افتتاحية — العملاء» بدلًا من إنشاء فاتورة له.', go: [['العملاء', '#/acc_customers']] },
  { key: 'suppliers', t: 'الموردون', d: 'نفس الخطوة للموردين: الاسم والكود والتليفون. المورد الذي له رصيد قديم اكتبه في «أرصدة افتتاحية — الموردين».', go: [['الموردون', '#/acc_suppliers']] },
  { key: 'treasury', t: 'الخزينة والبنوك', d: 'أضف الخزائن والحسابات البنكية التي تتعامل بها، واكتب رصيد كل واحد في الأرصدة الافتتاحية.', go: [['الخزينة والبنوك', '#/acc_treasury']] },
  { key: 'sales', t: 'المبيعات', d: 'جرّب دورة كاملة: عرض سعر ← طلب عميل ← إذن صرف من المخزن ← فاتورة مبيعات ← تحصيل بسند قبض. هذه الدورة تتكرر بعد ذلك في عملك اليومي.', go: [['فواتير المبيعات', '#/acc_sales']] },
  { key: 'purchases', t: 'المشتريات', d: 'نفس الدورة في الشراء: عرض سعر مورد ← أمر شراء ← إذن استلام ← فاتورة شراء ← سداد بسند صرف.', go: [['فواتير الشراء', '#/acc_purchases']] },
  { key: 'assets', t: 'الأصول الثابتة والإهلاك', d: 'أضف الأصل بتكلفته وتاريخ الشراء، واربطه بمجموعة أصول وقاعدة إهلاك. بعد ذلك شغّل الإهلاك الشهري من «تشغيل الإهلاك».', go: [['الأصول الثابتة', '#/acc_assets'], ['تشغيل الإهلاك', '#/acc_asset_dep']] },
  { key: 'payroll', t: 'الرواتب', d: 'ظبّط الموظفين والحضور، وبعدها شغّل مسير الرواتب واعتمده، واصرف الرواتب بسند صرف من الخزينة أو البنك.', go: [['ذمم الموظفين والرواتب', '#/acc_emps']] },
  { key: 'reports', t: 'التقارير والقوائم', d: 'اتأكد إن ميزان المراجعة متوازن (الفحوصات خضراء)، وبعدها شوف قائمة الدخل والمركز المالي والتدفقات النقدية.', go: [['ميزان المراجعة', '#/acc_trial'], ['قائمة الدخل', '#/acc_fs_income'], ['المركز المالي', '#/acc_fs_position']] },
];
VIEWS.acc_getstarted = async () => {
  let g = { steps: [], hints: {} };
  try { g = await api('/api/acc/getstarted'); } catch (e) { }
  const done = {}; (g.steps || []).forEach((s) => { done[s.step] = !!s.done; });
  const h = g.hints || {};
  const hintOf = (k) => (k === 'items' ? (h.items ? h.items + ' صنف' : '') : k === 'customers' ? (h.customers ? h.customers + ' عميل' : '') : k === 'suppliers' ? (h.suppliers ? h.suppliers + ' مورد' : '') : k === 'sales' ? (h.sales ? h.sales + ' فاتورة' : '') : k === 'purchases' ? (h.purchases ? h.purchases + ' فاتورة' : '') : k === 'assets' ? (h.assets ? h.assets + ' أصل' : '') : '');
  const doneN = GS_STEPS.filter((s) => done[s.key]).length;
  const pct = Math.round((doneN / GS_STEPS.length) * 100);
  const co = (state.settings && state.settings.company_name) || '';
  const row = (s, i) => `<div class="card" style="margin-bottom:10px;border-right:4px solid ${done[s.key] ? '#12805c' : '#c9d2dd'}">
    <div style="display:flex;gap:10px;align-items:flex-start">
      <div style="flex:0 0 auto;font-weight:700;color:#0e6b57;font-size:15px">${i + 1}</div>
      <div style="flex:1 1 auto">
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
          <b style="font-size:15px">${esc(s.t)}</b>
          <label class="no-print" style="display:inline-flex;gap:5px;align-items:center;font-size:12px;cursor:pointer;color:${done[s.key] ? '#12805c' : '#64748b'}">
            <input type="checkbox" data-gs="${s.key}" ${done[s.key] ? 'checked' : ''}> خلّصتها
          </label>
          ${hintOf(s.key) ? `<span class="tag">${esc(hintOf(s.key))}</span>` : ''}
        </div>
        <div style="margin:6px 0 8px;line-height:1.7;color:#334155">${esc(s.d)}</div>
        <div class="no-print" style="display:flex;gap:6px;flex-wrap:wrap">${s.go.map(([lbl, href]) => `<button class="sm" onclick="location.hash='${href}'">${esc(lbl)}</button>`).join('')}</div>
      </div>
    </div>
  </div>`;
  const assetsNote = `<div class="card" style="margin:6px 0 14px;background:#f6fbf9;border:1px solid #cfe8df">
    <b>أصل ثابت في الأرصدة الافتتاحية — إزاي تكتبه صح</b>
    <div style="margin-top:6px;line-height:1.8;color:#334155">
      1) من «أرصدة افتتاحية ← الأصول الثابتة» اكتب الأصل بسعر شرائه القديم (التكلفة) وليس قيمته بعد الإهلاك.<br>
      2) في نفس السطر اكتب «مجمع الإهلاك» اللي اتسجل عليه لحد تاريخ بداية الدفاتر.<br>
      3) مثال: ماكينة اتشرت بـ 100,000 واتعمل لها إهلاك 30,000 → التكلفة 100,000 ومجمع الإهلاك 30,000، والقيمة الدفترية 70,000 هي اللي بتظهر في المركز المالي.<br>
      4) بعد الترحيل من «القيد الافتتاحي المركزي»، الإهلاك الشهري بيكمل من الشهر اللي بعد تاريخ بداية الدفاتر — مش بتكتبه مرتين.
    </div>
    <div class="no-print" style="margin-top:8px"><button class="sm" onclick="location.hash='#/acc_ob_assets'">أرصدة افتتاحية — الأصول الثابتة</button></div>
  </div>`;
  render('acc_getstarted', `<div class="card print-area">
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
      <div><h2 style="margin:0">ابدأ من هنا</h2><div class="muted" style="margin-top:4px">${esc(co)} — دليل ترتيب التهيئة خطوة بخطوة</div></div>
      <div class="no-print" style="display:flex;gap:6px;align-items:center"><span class="tag">${doneN} من ${GS_STEPS.length} (${pct}%)</span><button class="ghost" onclick="window.print()">طباعة / PDF</button></div>
    </div>
    <div class="muted" style="margin:10px 0 12px">امشي بالترتيب ده من أول مرة. علّم ✓ على كل خطوة تخلصها — العلامة بتتحفظ لشركتك، وتقدر ترجع للصفحة في أي وقت من القائمة.</div>
    ${GS_STEPS.map((s, i) => (s.key === 'opening' ? row(s, i) + assetsNote : row(s, i))).join('')}
    <div class="muted" style="margin-top:8px">آخر خطوة مهمة: بعد أي حركة جديدة ارجع لـ «ميزان المراجعة» واتأكد إن فحوصات الاتزان كلها ✓.</div>
  </div>`);
  document.querySelectorAll('[data-gs]').forEach((el) => {
    el.onchange = async () => {
      try { await api('/api/acc/getstarted', 'POST', { step: el.dataset.gs, done: el.checked }); toast(el.checked ? 'تمام — اتعلّمت ✓' : 'اتشالت العلامة'); VIEWS.acc_getstarted(); }
      catch (e) { toast(e.message, true); el.checked = !el.checked; }
    };
  });
};
