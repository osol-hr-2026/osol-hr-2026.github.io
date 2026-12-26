// ===== الجرد الفعلي + إطفاء المصروفات المدفوعة مقدمًا =====
// شاشات: acc_counts (قائمة) · acc_newcount (مستند عدّ) · acc_prepaids (جدول الإطفاء)

const CNT_STATUS = { pending: 'مستني اعتماد', posted: 'مطبّق', rejected: 'مرفوض', void: 'ملغي' };

VIEWS.acc_counts = async () => {
  const list = await api('/api/acc/counts');
  const rows = list.map((c) => `<tr class="${c.status === 'rejected' || c.status === 'void' ? 'muted' : ''}">
    <td>${esc(c.number)}</td><td class="num">${esc(c.date)}</td><td>${esc(c.mode_label || '')}</td>
    <td>${esc(c.warehouse_name || '—')}</td><td class="num">${c.lines}</td>
    <td class="num">${n2(c.diff_value)}</td><td>${esc(c.status_label || c.status)}</td>
    <td><button class="sm ghost" onclick="cntView(${c.id})">عرض</button></td></tr>`).join('');
  render('acc_counts', `<div class="card"><h2>الجرد الفعلي <span style="float:left"><button class="sm" onclick="location.hash='#/acc_newcount'">+ مستند جرد</button></span></h2>
    <p class="muted">مستند عدّ بيقارن الكمية المعدودة بكمية الدفاتر لكل صنف، وبيعرض الفرق وقيمته. الفرق بيتطبّق إما كتسوية مخزون عادية (قيد 5201) أو على سطور الأرصدة الافتتاحية قبل ترحيل القيد الافتتاحي.</p>
    <div class="table-wrap"><table class="grid"><thead><tr><th>الرقم</th><th>التاريخ</th><th>النطاق</th><th>المخزن</th><th>بنود</th><th>قيمة الفرق</th><th>الحالة</th><th></th></tr></thead>
    <tbody>${rows || '<tr><td colspan="8" class="muted">لا توجد مستندات جرد لحد الآن.</td></tr>'}</tbody></table></div></div>`);
};

window.cntView = async (id) => {
  const d = await api('/api/acc/counts/' + id);
  const rows = (d.lines || []).map((l) => `<tr><td>${esc(l.code || '')} — ${esc(l.name || l.description)}</td>
    <td class="num">${l.book_qty}</td><td class="num">${l.counted_qty}</td>
    <td class="num">${l.diff_qty > 0 ? '+' : ''}${l.diff_qty}</td><td class="num">${n2(l.unit_cost)}</td>
    <td class="num">${n2(l.diff_value)}</td></tr>`).join('');
  const approve = d.status === 'pending'
    ? `<div class="row" style="display:flex;gap:8px;margin-bottom:8px"><button class="sm" onclick="cntDecide(${d.id},'approve')">اعتماد وتطبيق</button><button class="sm danger" onclick="cntDecide(${d.id},'reject')">رفض</button></div>` : '';
  render('acc_counts', `<div class="card"><h2>${esc(d.number)} — ${esc(d.status_label || d.status)}</h2>
    <p class="muted">${esc(d.date)} · ${esc(d.mode_label || '')}${d.warehouse_name ? ' · ' + esc(d.warehouse_name) : ''}${d.note ? ' · ' + esc(d.note) : ''}</p>
    ${approve}
    <div class="table-wrap"><table class="grid"><thead><tr><th>الصنف</th><th>كمية الدفاتر</th><th>المعدود</th><th>الفرق</th><th>تكلفة الوحدة</th><th>قيمة الفرق</th></tr></thead><tbody>${rows || '<tr><td colspan="6" class="muted">لا توجد بنود.</td></tr>'}</tbody></table></div>
    <p><b>إجمالي قيمة الفرق: ${n2(d.diff_value)}</b></p>
    <div class="actions"><button class="ghost" onclick="location.hash='#/acc_counts'">رجوع</button></div></div>`);
};

window.cntDecide = async (id, act) => {
  const word = act === 'approve' ? 'اعتماد الفرق وتطبيقه؟' : 'رفض المستند؟';
  if (!await appConfirm(word)) return;
  try { await api('/api/acc/counts/' + id + '/' + act, 'POST', {}); toast(act === 'approve' ? 'اتعتمد واتطبّق' : 'اترفض'); cntView(id); } catch (e) { toast(e.message, true); }
};

let CNT_MODE = 'opening';
window.cntSetMode = (m) => { CNT_MODE = m === 'movement' ? 'movement' : 'opening'; VIEWS.acc_newcount(); };

VIEWS.acc_newcount = async () => {
  // v1047: الجرد بيتعمل على مخزن واحد — الكمية الدفترية بتتحسب للمخزن المختار بس
  const spc = new URLSearchParams(location.hash.split('?')[1] || '');
  const whSel = Number(spc.get('w')) || 0;
  const [sheet, whs] = await Promise.all([api('/api/acc/counts/sheet?mode=' + CNT_MODE + (whSel ? '&warehouse_id=' + whSel : '')), api('/api/acc/warehouses')]);
  const rows = (sheet.rows || []).map((r) => `<tr data-item="${r.item_id}"><td>${esc(r.code)} — ${esc(r.name)}</td><td class="num cnt-book">${r.book_qty}</td>
    <td><input class="cnt-qty" type="number" step="0.001" style="width:110px" placeholder="${r.book_qty}"></td>
    <td class="num">${n2(r.unit_cost)}</td><td class="num cnt-diff"></td></tr>`).join('');
  render('acc_counts', `<div class="card"><h2>مستند جرد جديد</h2>
    <div class="row" style="display:flex;gap:8px;margin-bottom:10px;flex-wrap:wrap">
      <button class="${CNT_MODE === 'opening' ? '' : 'secondary'} sm" onclick="cntSetMode('opening')">على الأرصدة الافتتاحية</button>
      <button class="${CNT_MODE === 'movement' ? '' : 'secondary'} sm" onclick="cntSetMode('movement')">تسوية مخزون عادية</button>
    </div>
    <p class="muted">${CNT_MODE === 'opening'
      ? 'الفرق بيتطبّق على سطور الأرصدة الافتتاحية نفسها، والقيد الافتتاحي بيتبني من جديد (لو كان مرحّل). الأرصدة الافتتاحية ' + (sheet.opening_posted ? 'مرحّلة حاليًا.' : 'لم تُرحَّل بعد — هذا هو الوضع الصحيح للعدّ.')
      : 'الفرق بيتطبّق كتسوية مخزون عادية بقيد على 5201 تسويات وفروق المخزون، من غير ما يلمس الأرصدة الافتتاحية.'}</p>
    <form id="cntForm">
      <div class="row" style="display:flex;gap:10px;flex-wrap:wrap">
        <label class="f">المخزن<select name="warehouse_id" onchange="location.hash='#/acc_newcount?w='+this.value" ${CNT_MODE === 'opening' ? '' : 'required'}>${CNT_MODE === 'opening' ? '<option value="">— غير مهم —</option>' : ''}${whOptions(whs, whSel)}</select></label>
        <label class="f">تاريخ العدّ<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(todayStr())}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="date" value="${todayStr()}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
        <label class="f">ملاحظة<input name="note" placeholder="مثال: جرد أول المدة مع المحاسب"></label>
      </div>
      <div class="table-wrap"><table class="grid" id="cntLines"><thead><tr><th>الصنف</th><th>كمية الدفاتر</th><th>الكمية المعدودة</th><th>تكلفة الوحدة</th><th>قيمة الفرق</th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="muted">سيب الخانة فاضية للصنف اللي اتعدّ وطلع مطابق — الأصناف اللي فيها فرق بس هي اللي بتدخل المستند.</p>
      <div class="actions" style="display:flex;gap:10px"><button type="submit">حفظ وتطبيق</button><button type="button" class="ghost" onclick="location.hash='#/acc_counts'">رجوع</button></div>
    </form></div>`);
  const calc = () => {
    document.querySelectorAll('#cntLines tbody tr').forEach((tr) => {
      const book = Number(tr.querySelector('.cnt-book').textContent) || 0;
      const q = tr.querySelector('.cnt-qty').value;
      const cell = tr.querySelector('.cnt-diff');
      if (q === '') { cell.textContent = ''; return; }
      const d = Math.round((Number(q) - book) * 1000) / 1000;
      cell.textContent = d ? (d > 0 ? '+' : '') + d : '—';
    });
  };
  document.querySelectorAll('.cnt-qty').forEach((i) => { i.oninput = calc; });
  document.getElementById('cntForm').onsubmit = async (ev) => {
    ev.preventDefault();
    const fd = new FormData(ev.target);
    const lines = [];
    document.querySelectorAll('#cntLines tbody tr').forEach((tr) => {
      const q = tr.querySelector('.cnt-qty').value;
      if (q === '') return;
      lines.push({ item_id: Number(tr.dataset.item), counted_qty: Number(q) });
    });
    if (!lines.length) return toast('لا توجد كميات معدودة', true);
    try {
      const r = await api('/api/acc/counts', 'POST', { date: fd.get('date'), warehouse_id: fd.get('warehouse_id') ? Number(fd.get('warehouse_id')) : null, mode: CNT_MODE, note: fd.get('note'), lines });
      toast(r.status === 'pending' ? 'اتحفظ ومستني اعتماد المدير' : 'اتحفظ واتطبّق');
      location.hash = '#/acc_counts';
    } catch (e) { toast(e.message, true); }
  };
};

VIEWS.acc_prepaids = async () => {
  const [list, chart, trs] = await Promise.all([api('/api/acc/prepaids'), api('/api/acc/chart'), api('/api/acc/treasury').catch(() => [])]);
  window._ppTr = trs || [];
  const leaves = (chart.accounts || []).filter((a) => !a.is_group && a.active !== 0);
  const opt = (sel) => '<option value="">— اختر —</option>' + leaves.map((a) => `<option value="${a.id}"${Number(sel) === Number(a.id) ? ' selected' : ''}>${esc(a.code)} — ${esc(a.full_name || a.name)}</option>`).join('');
  const rows = list.map((p) => `<tr><td>${esc(p.name)}</td><td>${esc(p.acc_code || '')} — ${esc(p.acc_name || '')}</td><td>${esc(p.exp_code || '')} — ${esc(p.exp_name || '')}</td>
    <td class="num">${n2(p.total)}</td><td class="num">${p.months}</td><td class="num">${n2(p.monthly)}</td><td class="num">${esc(p.start_date)}</td>
    <td class="num">${n2(p.posted)}</td><td class="num"><b>${n2(p.remaining)}</b></td><td class="num">${p.posted_count}</td>
    <td>${p.active ? 'ساري' : 'موقوف'}</td></tr>`).join('');
  render('acc_prepaids', `<div class="card"><h2>إطفاء المصروفات المدفوعة مقدمًا</h2>
    <p class="muted">كل بند: المبلغ الإجمالي، عدد الشهور، تاريخ البداية، والقيمة الشهرية. الترحيل بيتم شهر بشهر بعد ما الشهر يخلص، وبيتسجل: مدين حساب المصروف / دائن حساب المصروف المقدم.</p>
    <div class="table-wrap"><table class="grid"><thead><tr><th>البند</th><th>حساب المصروف المقدم</th><th>حساب المصروف</th><th>الإجمالي</th><th>شهور</th><th>الشهري</th><th>البداية</th><th>المُطفأ</th><th>الباقي</th><th>شهور مُرحلة</th><th>الحالة</th></tr></thead>
      <tbody>${rows || '<tr><td colspan="11" class="muted">لا توجد بنود إطفاء لحد الآن.</td></tr>'}</tbody></table></div></div>
    <div class="card"><h2>إضافة بند إطفاء</h2><form id="ppForm">
      <div class="row" style="display:flex;gap:10px;flex-wrap:wrap">
        <label class="f">اسم المصروف<input name="name" required placeholder="مثال: تأمين سنوي"></label>
        <label class="f">حساب المصروف المقدم<select name="account_id" required>${opt()}</select></label>
        <label class="f">حساب المصروف (الشهري)<select name="expense_account_id" required>${opt()}</select></label>
      </div>
      <div class="row" style="display:flex;gap:10px;flex-wrap:wrap">
        <label class="f">الإجمالي<input name="total" type="number" step="0.01" min="0" required></label>
        <label class="f">عدد الشهور<input name="months" type="number" min="1" max="600" required></label>
        <label class="f">تاريخ البداية<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="يوم/شهر/سنة" value="${dmyOf(todayStr())}" onchange="dtSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="date" name="start_date" value="${todayStr()}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
        <label class="f">ملاحظة<input name="note"></label>
        <label class="f">دفعت من<select name="pay_account_id"><option value="">— لسه ما اتدفعش —</option>${(window._ppTr || []).map((t) => `<option value="${t.id}">${t.kind === 'bank' ? 'بنك' : t.kind === 'wallet' ? 'محفظة' : 'خزنة'} — ${esc(t.name)}</option>`).join('')}</select><small class="muted">بينشئ قيد الإثبات: مدين المقدم / دائن الخزنة أو البنك</small></label>
      </div>
      <div class="actions"><button type="submit">حفظ البند</button></div></form></div>
    <div class="card"><h2>ترحيل إطفاء شهر</h2><form id="ppRun">
      <div class="row" style="display:flex;gap:10px;align-items:end;flex-wrap:wrap">
        <label class="f">الشهر<span class="dtb" style="display:inline-flex;gap:4px;align-items:center;width:100%"><input type="text" class="dtb-t" dir="ltr" placeholder="شهر/سنة" value="${moyOf(todayStr().slice(0, 7))}" onchange="dtmSync(this)" style="flex:1;min-width:96px;padding:4px 5px;font-size:12px;text-align:center"><input type="month" name="period" value="${todayStr().slice(0, 7)}" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0"><button type="button" class="secondary sm" onclick="dtmOpen(this)" title="تقويم" style="padding:2px 6px;line-height:1">📅</button></span></label>
        <button type="submit">ترحيل الشهر</button>
      </div>
      <p class="muted">بيترحّل لكل بند ساري ليه شهر مستحق في الشهر ده، مرة واحدة بس، وبعد ما الشهر يخلص.</p></form></div>`);
  document.getElementById('ppForm').onsubmit = async (ev) => {
    ev.preventDefault(); const fd = new FormData(ev.target);
    try { const r = await api('/api/acc/prepaids', 'POST', { name: fd.get('name'), account_id: Number(fd.get('account_id')), expense_account_id: Number(fd.get('expense_account_id')), total: Number(fd.get('total')), months: Number(fd.get('months')), start_date: fd.get('start_date'), note: fd.get('note'), pay_account_id: fd.get('pay_account_id') ? Number(fd.get('pay_account_id')) : null }); toast(r.journal ? 'اتحفظ وقيد الإثبات ' + r.journal : 'اتحفظ — من غير قيد إثبات (لسه ما اتدفعش)'); VIEWS.acc_prepaids(); } catch (e) { toast(e.message, true); }
  };
  document.getElementById('ppRun').onsubmit = async (ev) => {
    ev.preventDefault(); const fd = new FormData(ev.target);
    try { const r = await api('/api/acc/prepaid/run', 'POST', { period: fd.get('period') }); toast('اترحّل ' + r.count + ' بند بإجمالي ' + n2(r.total)); VIEWS.acc_prepaids(); } catch (e) { toast(e.message, true); }
  };
};
