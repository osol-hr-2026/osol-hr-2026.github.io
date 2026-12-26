// core.js - أدوات عامة: الاتصال بالخادم، التنسيق، التنقل بين الصفحات
'use strict';

const APP_NAME = 'سند';
const PRODUCT_NAME = 'سند فاينانس'; // اسم المنتج في واجهة البرنامج (المستندات المطبوعة بتفضل APP_NAME)
const CREDIT = '';
const FOOTER_CREDIT = '';
let APP_VERSION = 'v1125'; // رقم كاش الواجهة (للفحص الذاتي)
let VER_STAMP = { chip: APP_VERSION, hash: '', stamp: 'نسخة ' + APP_VERSION };
const verChipHtml = () => VER_STAMP.chip; // ختم البناء المنشور فعليًا (كوميت + وقت النشر)
const state = { me: null, settings: {}, employees: [], schedules: [] };
// v578: تخطيط الشاشة (كلاسيك بقايمة على اليمين / أودو بشريط فوق) بيتحفظ مع المستخدم
// الشاشة اللي بتتفتح من القايمة الجانبية تفضل كلاسيك، واللي بتتفتح من شاشات النظام/شريط أودو تفضل أودو
state.layout = 'classic';
const uiKey = () => 'sanad_ui_' + (((state.me && state.me.username) || 'guest'));
// v588: الواجهة ثابتة كلاسيك — بنمسح أي اختيار قديم محفوظ في المتصفح
try { state.layout = 'classic'; localStorage.removeItem(uiKey()); localStorage.removeItem('sanad_ui'); } catch (e) { state.layout = 'classic'; }
// v588: الواجهة الجديدة (الشريط العلوي زي أودو) اتشالت. القايمة على اليمين هي الواجهة الوحيدة.
// أي اختيار قديم محفوظ في المتصفح بيتشال، والنظام ثابت على الكلاسيك.
window.setLayout = (m, silent) => {
  state.layout = 'classic';
  try { localStorage.removeItem(uiKey()); localStorage.removeItem('sanad_ui'); } catch (e) {}
};
window.uiToggle = () => '';

// اتصال بالخادم
// كل عملية حفظ بتزوّد الرقم ده، فطلبات القراءة بعدها بتروح للسيرفر بنسخة جديدة
// (كشف الحساب وأرصدة الفواتير بتتحدّث من غير ما المستخدم يعمل تحديث للصفحة).
let DATA_VER = 0;
// v1114: كاش ذاكرة للطلبات القراءة — نفس الرابط (ومعاه رقم إصدار البيانات) بيرجع من الكاش
// أي حفظ/ترحيل بيزوّد DATA_VER فالرابط بيتغير والكاش بيتلغى لوحده
const _apiCache = new Map();
async function api(path, method = 'GET', body) {
  const isGet = String(method || 'GET').toUpperCase() === 'GET';
  const url = isGet ? path + (path.includes('?') ? '&' : '?') + '_v=' + DATA_VER : path;
  if (isGet && _apiCache.has(url)) return _apiCache.get(url);
  const r = await fetch(url, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    const er = new Error(data.error || 'خطأ في الاتصال');
    if (data.needs_ack) er.ack = data.needs_ack;
    // v645: تجربة خلصت → شاشة الاشتراك بدل رسالة جافة
    if (data.trial_ended && location.hash.indexOf('#/subscribe') < 0) { try { location.hash = '#/subscribe'; } catch (e) {} }
    // v833: الحساب مقفول لحد تأكيد الإيميل
    if (data.verify_email && location.hash.indexOf('#/verify') < 0) { try { location.hash = '#/verify'; router(); } catch (e) {} }
    // v1119: منع الخزنة/البنك السالب — المدير أو مالك المنصة بس بيشوف خيار «تجاوز بموافقة» وخانة سبب إلزامية،
    // والسبب بيروح في القيد نفسه. الموظف العادي بيشوف الرفض وبس.
    const role = ((typeof state !== 'undefined' && state.me) || {}).role || '';
    if (!isGet && /ما ينفعش يبقى بالسالب/.test(String(er.message || '')) && ['admin', 'platform'].includes(role) && !(body && body.__negTried)) {
      const reason = await appPrompt('الصرف ده هيخلّي الخزنة/البنك بالسالب. لو الصرف لازم، اكتب سبب التجاوز (إلزامي) — هيتكتب في بيان القيد:', '', { label: 'سبب التجاوز', requiredMsg: 'السبب إلزامي' });
      if (reason && String(reason).trim()) return api(path, method, Object.assign({}, body || {}, { allow_negative: true, negative_reason: String(reason).trim(), __negTried: true }));
    }
    throw er;
  }
  if (!isGet) { DATA_VER++; _apiCache.clear(); }
  else { if (_apiCache.size > 150) _apiCache.clear(); _apiCache.set(url, data); }
  return data;
}

// رسائل التحقق بالعربي بدل رسالة المتصفح الإنجليزية
const AR_VALID = (el) => (el.validity && el.validity.valueMissing ? 'هذا الحقل مطلوب' : el.validity && el.validity.typeMismatch ? 'القيمة ليست بصيغتها الصحيحة' : 'راجع القيمة التي كتبتها');
document.addEventListener('invalid', (ev) => {
  const el = ev.target;
  if (!el || typeof el.setCustomValidity !== 'function') return;
  el.setCustomValidity(AR_VALID(el));
}, true);
const clearValidity = (ev) => { const el = ev.target; if (el && typeof el.setCustomValidity === 'function') el.setCustomValidity(''); };
// قفل زر الحفظ بعد أول دوسة: منع الإرسال المكرر (دوسة مزدوجة) في كل الفورمات
document.addEventListener('submit', (ev) => {
  const f = ev.target;
  if (!f || f.tagName !== 'FORM' || f.hasAttribute('data-own-submit')) return;
  if (f.dataset.sending === '1') { ev.preventDefault(); ev.stopPropagation(); return; }
  const btn = f.querySelector('button[type=submit],button:not([type])');
  f.dataset.sending = '1';
  if (btn) { btn.dataset.lbl = btn.textContent; btn.disabled = true; btn.textContent = 'بيتحفظ...'; }
  setTimeout(() => {
    if (!document.body.contains(f)) return;
    f.dataset.sending = '0';
    if (btn) { btn.disabled = false; btn.textContent = btn.dataset.lbl || btn.textContent; }
  }, 2000);
}, true);
// شاشة مستند لازم مستند محدد: لو اتفتحت من غير رقم، تقول للمستخدم يختار من القايمة بدل خطأ خادم
function needDoc(view, title, msg, backHash, backLabel) {
  render(view, '<div class="card"><h2>' + title + '</h2><div class="muted" style="margin:0 0 12px;font-size:15px">' + msg + '</div><button class="sm" onclick="location.hash=\'' + backHash + '\'">' + backLabel + '</button></div>');
}
// فك قفل زر الإرسال لو الإرسال اتمنع (مفيش حفظ حصل) — يرجع النص الأصلي فورًا
function unstickBtn(f) {
  if (!f || !f.dataset) return;
  f.dataset.sending = '0';
  const b = f.querySelector('button[type=submit],button:not([type])');
  if (b) { b.disabled = false; b.textContent = b.dataset.lbl || b.textContent; }
}
document.addEventListener('input', clearValidity, true);
document.addEventListener('change', clearValidity, true);

// تنسيق الأرقام والعملة
const cur = () => state.settings.currency || 'ج.م';
const fmt = (n) => (Number(n) || 0).toLocaleString('en-EG', { maximumFractionDigits: 2 }) + ' ' + cur();
const fmtMin = (m) => { m = Math.round(m || 0); return Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0'); };
// تاريخ النهاردة بتوقيت الشركة (أفريقيا/القاهرة) مش بتوقيت السيرفر UTC — بعد نص الليل القاهرة مازال «امبارح» في UTC
const CAIRO_TZ = 'Africa/Cairo';
// v737: مفاتيح أفعال المستندات (اعتماد/إذن/فاتورة) — null يعني كل حاجة مفتوحة (أدمن)
const canAct = (k) => { const f = state.me && state.me.fields; return !Array.isArray(f) || f.includes(k); };
const cairoDate = (d) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: CAIRO_TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(d || new Date()).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
};
const thisMonth = () => cairoDate().slice(0, 7);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ===== تفقيط المبالغ بالحروف العربية =====
const TAF_ONES = ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة'];
const TAF_TEENS = ['عشرة', 'أحد عشر', 'اثنا عشر', 'ثلاثة عشر', 'أربعة عشر', 'خمسة عشر', 'ستة عشر', 'سبعة عشر', 'ثمانية عشر', 'تسعة عشر'];
const TAF_TENS = ['', '', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
const TAF_HUNDREDS = ['', 'مئة', 'مئتان', 'ثلاثمئة', 'أربعمئة', 'خمسمئة', 'ستمئة', 'سبعمئة', 'ثمانمئة', 'تسعمئة'];
const TAF_SCALES = [
  { one: 'ألف', two: 'ألفان', twoC: 'ألفا', few: 'آلاف', acc: 'ألفاً' },
  { one: 'مليون', two: 'مليونان', twoC: 'مليونا', few: 'ملايين', acc: 'مليوناً' },
  { one: 'مليار', two: 'ملياران', twoC: 'مليارا', few: 'مليارات', acc: 'ملياراً' }
];
function tafGroupWords(n) {
  const out = [];
  const h = Math.floor(n / 100), r = n % 100;
  if (h) out.push(TAF_HUNDREDS[h]);
  if (r) {
    if (r < 10) out.push(TAF_ONES[r]);
    else if (r < 20) out.push(TAF_TEENS[r - 10]);
    else { const t = Math.floor(r / 10), u = r % 10; out.push(u ? TAF_ONES[u] + ' و' + TAF_TENS[t] : TAF_TENS[t]); }
  }
  return out.join(' و');
}
function tafIntWords(n) {
  n = Math.floor(Math.abs(Number(n) || 0));
  if (n === 0) return 'صفر';
  const groups = [];
  let x = n;
  while (x > 0) { groups.push(x % 1000); x = Math.floor(x / 1000); }
  const parts = [];
  for (let i = groups.length - 1; i >= 0; i--) {
    const g = groups[i];
    if (!g) continue;
    if (i === 0) { parts.push(tafGroupWords(g)); continue; }
    const sc = TAF_SCALES[i - 1] || TAF_SCALES[TAF_SCALES.length - 1];
    const lastTwo = g % 100;
    const lowerNonZero = groups.slice(0, i).some((v) => v);
    if (g === 1) parts.push(sc.one);
    else if (g === 2) parts.push(lowerNonZero ? sc.two : (sc.twoC || sc.two));
    else if (g <= 10) parts.push(tafGroupWords(g) + ' ' + sc.few);
    else if (lastTwo >= 11 && lastTwo <= 99) parts.push(tafGroupWords(g) + ' ' + sc.acc);
    else parts.push(tafGroupWords(g) + ' ' + sc.one);
  }
  return parts.join(' و');
}
// تفقيط إنجليزي لما الواجهة إنجليزي
const EN_ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const EN_TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
function enBelow1000(n) {
  const out = [];
  const h = Math.floor(n / 100), r = n % 100;
  if (h) out.push(EN_ONES[h] + ' hundred');
  if (r) out.push(r < 20 ? EN_ONES[r] : (r % 10 ? EN_TENS[Math.floor(r / 10)] + '-' + EN_ONES[r % 10] : EN_TENS[Math.floor(r / 10)]));
  return out.join(' ');
}
function enIntWords(n) {
  n = Math.floor(Math.abs(Number(n) || 0));
  if (n === 0) return 'zero';
  const scales = [[1e9, 'billion'], [1e6, 'million'], [1e3, 'thousand']];
  const out = [];
  for (const [v, name] of scales) { const q = Math.floor(n / v); n %= v; if (q) out.push(enBelow1000(q) + ' ' + name); }
  if (n) out.push(enBelow1000(n));
  return out.join(' ');
}
const uiIsEN = () => !!(window.I18N && window.I18N.lang === 'en');
function tafqit(total) {
  const v = Math.round((Number(total) || 0) * 100);
  const pounds = Math.floor(v / 100), piasters = v % 100;
  if (uiIsEN()) {
    let e = enIntWords(pounds) + ' Egyptian Pounds';
    if (piasters) e += ' and ' + enIntWords(piasters) + ' Piastres';
    return e;
  }
  let s = tafIntWords(pounds) + ' جنيه مصري';
  if (piasters) s += ' و' + tafIntWords(piasters) + ' قرشاً';
  return s;
}
const TAF_CUR = { USD: ['دولار أمريكي', 'سنتاً', 'US Dollars', 'Cents'], EUR: ['يورو', 'سنتاً', 'Euros', 'Cents'], SAR: ['ريال سعودي', 'هللة', 'Saudi Riyals', 'Halalas'], AED: ['درهم إماراتي', 'فلساً', 'UAE Dirhams', 'Fils'], GBP: ['جنيه إسترليني', 'بنساً', 'Pounds Sterling', 'Pence'] };
function tafqitFx(total, cur) {
  const v = Math.round((Number(total) || 0) * 100), whole = Math.floor(v / 100), minor = v % 100;
  const n = TAF_CUR[String(cur).toUpperCase()] || [String(cur).toUpperCase(), '', String(cur).toUpperCase(), ''];
  if (uiIsEN()) { let e = enIntWords(whole) + ' ' + n[2]; if (minor) e += ' and ' + enIntWords(minor) + (n[3] ? ' ' + n[3] : ''); return e; }
  let s = tafIntWords(whole) + ' ' + n[0];
  if (minor) s += ' و' + tafIntWords(minor) + (n[1] ? ' ' + n[1] : '');
  return s;
}
function tafqitLine(total) {
  if (uiIsEN()) return '<div class="tafqit-line">Only <b>' + esc(tafqit(total)) + '</b></div>';
  return '<div class="tafqit-line">فقط <b>' + esc(tafqit(total)) + '</b> لا غير</div>';
}
function setTafqitLive(el, total) {
  if (!el || !el.parentElement) return;
  let box = el.parentElement.querySelector('.tafqit-line');
  if (!box) { el.insertAdjacentHTML('afterend', '<div class="tafqit-line"></div>'); box = el.parentElement.querySelector('.tafqit-line'); }
  if (box) box.innerHTML = tafqitLine(total).replace('<div class="tafqit-line">', '').replace('</div>', '');
}


// تنبيه سريع
function toast(msg, isErr) {
  let t = document.getElementById('toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; document.body.appendChild(t); }
  t.textContent = msg;
  t.className = 'show' + (isErr ? ' err' : '');
  setTimeout(() => (t.className = ''), 2600);
  // v1037: أي رسالة خطأ بترجّع زرار الحفظ لحالته فورًا — كان بيفضل «بيتحفظ...» مقفول بعد أي خطأ
  if (isErr) { try { document.querySelectorAll('form[data-sending="1"]').forEach((f) => unstickBtn(f)); } catch (e) { /* لا شيء */ } }
}

// صلاحية المستخدم الحالي (الأدمن فوق الكل)
// إخفاء أزرار الأكشن حسب صلاحيات المستخدم (السيرفر بيمنعها كمان)
function applyPermUI() {
  if (!state.me) return;
  // مالك المنصة مش مستخدم شركة: صلاحيات الشركة (زي إلغاء/حذف مستند) مش بتنطبق عليه،
  // وكانت بتخفي زرار حذف الشركة نفسه في شاشة الشركات.
  if (state.me.role === 'platform') return;
  if (!can('cancel_doc')) {
    document.querySelectorAll('button[onclick]').forEach((b) => {
      const h = b.getAttribute('onclick') || '';
      if (/(void|del|delete|cancel)[A-Za-z]*\s*\(/.test(h)) b.style.display = 'none';
    });
  }
  const isNewDoc = /^#\/acc_new/.test(location.hash || '');
  const lockForms = (msg) => {
    document.querySelectorAll('#app form').forEach((f) => {
      f.querySelectorAll('input,select,textarea,button').forEach((el) => {
        if (el.dataset.permLocked) return;
        el.dataset.permLocked = '1';
        el.disabled = true;
        if (el.tagName === 'BUTTON') el.style.opacity = '.45';
      });
      f.classList.add('perm-locked');
    });
    document.querySelectorAll('#app button[type="submit"]').forEach((b) => { b.style.display = 'none'; });
    const card = document.querySelector('#app .card');
    if (msg && card && !card.querySelector('.perm-note')) {
      const p = document.createElement('p');
      p.className = 'perm-note neg';
      p.textContent = msg;
      card.insertBefore(p, card.firstChild);
    }
  };
  if (!can('edit_doc') && isNewDoc) { lockForms('غير مسموح لك بإضافة أو تعديل مستندات. الشاشة للعرض فقط. اطلب الصلاحية من الأدمن.'); relock(); }
  if (!can('edit_settings') && /settings/.test(location.hash || '')) { lockForms('غير مسموح لك بتعديل الإعدادات. الشاشة للعرض فقط.'); relock(); }
}
// الفورم بيتبني على مراحل (بنود، أصناف، بيانات بتيجي من السيرفر)، فبنعيد القفل كل شوية
function relock() {
  clearInterval(window.__permLockTimer);
  let n = 0;
  window.__permLockTimer = setInterval(() => {
    n++;
    const still = document.querySelector('#app form.perm-locked') || document.querySelector('#app .perm-note');
    if (!still || n > 40) { clearInterval(window.__permLockTimer); return; }
    document.querySelectorAll('#app form input, #app form select, #app form textarea, #app form button').forEach((el) => {
      if (!el.disabled) { el.disabled = true; el.dataset.permLocked = '1'; if (el.tagName === 'BUTTON') el.style.opacity = '.45'; }
    });
    document.querySelectorAll('#app button[type="submit"]').forEach((b) => { b.style.display = 'none'; });
  }, 250);
}

// تنبيه أحمر لو النسخ الاحتياطي واقف أو فشل (للأدمن بس)
let __bkLast = 0;
async function backupHealth() {
  if (!state.me || state.me.role !== 'admin') return;
  if (Date.now() - __bkLast < 5 * 60 * 1000) return;
  __bkLast = Date.now();
  let h;
  try { h = await api('/api/backups/health'); } catch (e) { return; }
  const app = document.getElementById('app');
  if (!app) return;
  let bar = document.getElementById('bk-health');
  if (h.ok) { if (bar) bar.remove(); return; }
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'bk-health';
    bar.className = 'neg';
    bar.style.cssText = 'background:#fee2e2;border:1px solid #fca5a5;color:#991b1b;padding:8px 12px;border-radius:8px;margin:0 0 10px;font-weight:600';
    app.insertBefore(bar, app.firstChild);
  }
  bar.textContent = h.last_ok_at
    ? 'تنبيه: آخر نسخة احتياطية ناجحة كانت من ' + Math.round(h.age_hours) + ' ساعة. افتح شاشة النسخ الاحتياطي.'
    : 'تنبيه: لا توجد نسخة احتياطية ناجحة بعد. افتح شاشة النسخ الاحتياطي.';
}

function can(perm) {
  if (!state.me) return false;
  if (state.me.role === 'admin') return true;
  return !!(state.perms && state.perms[perm]);
}
// نافذة منبثقة بسيطة
function modal(title, innerHtml, opts) {
  const bg = document.createElement('div');
  bg.className = 'modal-bg';
  // v976: opts.full = نافذة بعرض الشاشة (وعلى الموبايل العرض كله)
  bg.innerHTML = `<div class="modal${opts && opts.full ? ' full' : opts && opts.xwide ? ' xwide' : opts && opts.wide ? ' wide' : ''}" style="max-height:86vh;overflow:auto"><h3>${title}</h3>${innerHtml}</div>`;
  bg.addEventListener('click', (e) => { if (e.target === bg) bg.remove(); });
  document.body.appendChild(bg);
  return bg;
}

// v1010: أي خطأ غير متوقع يظهر برسالة عربية مقروءة فيها الملف والسطر بدل نص إنجليزي جاف
window.addEventListener('error', (e) => {
  try {
    const where = e && e.filename ? String(e.filename).split('/').pop() + ':' + (e.lineno || 0) : '';
    let msg = (e && e.message) || 'خطأ غير متوقع';
    if (/^Script error\.?$/.test(msg)) msg = 'تعذر قراءة تفاصيل الخطأ — اعمل ⟳ تحديث للصفحة';
    if (typeof toast === 'function') toast('حصل خطأ غير متوقع: ' + msg + (where ? ' — ' + where : ''), true);
    else console.error('APP ERROR', msg, where);
  } catch (_) { /* لا شيء */ }
});
window.addEventListener('unhandledrejection', (e) => {
  try {
    const r = e && e.reason;
    const msg = (r && (r.message || r.error)) || String(r || 'خطأ غير متوقع');
    if (typeof toast === 'function') toast('حصل خطأ غير متوقع: ' + msg, true);
  } catch (_) { /* لا شيء */ }
});
// قراءة آمنة لقيمة عنصر — لو العنصر مش موجود ترجع فاضي بدل ما ترمي
window.qv = (el) => (el && el.value !== undefined && el.value !== null ? el.value : '');

// v1006: نوافذ داخل التطبيق بدل prompt/confirm/alert بتاعة المتصفح
// (بتتلغي أو مش بتظهر على أجهزة كتير، وبتوقف العمليات المالية)
function appDialog(html, opts) {
  const o = opts || {};
  return new Promise((resolve) => {
    const bg = modal(esc(o.title || 'تأكيد'), '<div style="display:block">'
      + '<p style="margin:0 0 12px;font-size:14px;line-height:1.8">' + (o.message ? esc(o.message).replace(/\n/g, '<br>') : '') + '</p>'
      + (html || '')
      + '<div class="actions" style="display:flex;gap:8px;margin-top:14px">'
      + '<button type="button" id="adOk">' + esc(o.okText || 'تأكيد') + '</button>'
      + '<button type="button" class="ghost" id="adCancel">' + esc(o.cancelText || 'إلغاء') + '</button></div></div>', o);
    const close = (v) => { try { bg.remove(); } catch (e) {} resolve(v); };
    const ok = bg.querySelector('#adOk'), cancel = bg.querySelector('#adCancel');
    const inp = bg.querySelector('#adInput');
    if (ok) ok.onclick = () => {
      if (o.required && inp && !String(inp.value || '').trim()) { toast(o.requiredMsg || 'اكتب السبب الأول', true); try { inp.focus(); } catch (e) {} return; }
      close(o.withValue ? String(inp ? inp.value : '').trim() : true);
    };
    if (cancel) cancel.onclick = () => close(null);
    if (inp) setTimeout(() => { try { inp.focus(); } catch (e) {} }, 50);
  });
}
window.appConfirm = (message, opts) => appDialog('', Object.assign({ message: String(message || '') }, opts || {}));
window.appPrompt = (message, def, opts) => appDialog('<label class="f">' + esc((opts && opts.label) || 'السبب') + '<input id="adInput"' + (opts && opts.type === 'password' ? ' type="password" autocomplete="new-password" spellcheck="false"' : '') + ' value="' + esc(def == null ? '' : def) + '"></label>',
  Object.assign({ message: String(message || ''), withValue: true, required: true, okText: 'تأكيد' }, opts || {}));
window.appAlert = (message, opts) => appDialog('', Object.assign({ message: String(message || ''), okText: 'تمام', cancelText: 'إغلاق' }, opts || {}));

// تحميل البيانات الأساسية
async function loadBasics() {
  [state.settings, state.employees, state.schedules] = await Promise.all([
    api('/api/settings'), api('/api/employees'), api('/api/schedules'),
  ]);
}
const empName = (id) => (state.employees.find((e) => e.id === id) || {}).name || '';
const empOpts = (sel) => state.employees.filter((e) => e.active)
  .map((e) => `<option value="${e.id}" ${e.id === sel ? 'selected' : ''}>${esc(e.name)}</option>`).join('');
const schOpts = (sel) => '<option value="">بدون وردية</option>' + state.schedules
  .map((s) => `<option value="${s.id}" ${s.id === sel ? 'selected' : ''}>${esc(s.name)}</option>`).join('');

const DAY_NAMES = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const DAY_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const dNames = () => ((window.I18N && I18N.lang === 'en') ? DAY_EN : DAY_NAMES);
function workdaysText(csv) {
  if (!csv) return '';
  return csv.split(',').map((d) => dNames()[Number(d)]).join('، ');
}

// قائمة الصفحات حسب الصلاحية
const PAGES = [
  ['acc_dash', 'الرئيسية', ['admin', 'accountant']],
  ['acc_getstarted', 'ابدأ من هنا', ['admin', 'accountant']],
  ['acc_activity', 'نشاط الشركة', ['admin']],
  ['subscribe', 'الاشتراك', ['admin', 'accountant', 'hr', 'employee', 'storekeeper']],
  ['od_apps', 'شاشات النظام', ['admin', 'accountant', 'hr', 'storekeeper', 'employee', 'platform']],
  ['dashboard', 'ملخص الحضور', ['admin', 'hr']],
  ['employees', 'الموظفون', ['admin', 'hr']],
  ['schedules', 'المواعيد', ['admin', 'hr']],
  ['attendance', 'الحضور والانصراف', ['admin', 'hr', 'accountant']],
  ['attsheet', 'كشف الحضور', ['admin', 'hr', 'accountant']],
  ['attbooks', 'دفتر الحضور', ['admin', 'hr']],
  ['attreqs', 'طلبات الحضور', ['admin', 'hr']],
  ['attalerts', 'تنبيهات الحضور', ['admin', 'hr']],
  ['advances', 'السلف', ['admin', 'hr']],
  ['leaves', 'الإجازات', ['admin', 'hr']],
  ['leavereq', 'طلب إجازة', ['employee']],
  ['holidays', 'العطلات الرسمية', ['admin', 'hr']],
  ['forms', 'النماذج', ['admin', 'hr']],
  ['items', 'مستحقات ومستقطعات', ['admin', 'hr']],
  ['payroll', 'الرواتب', ['admin', 'hr', 'accountant']],
  ['checkin', 'بصمة دخول وخروج', ['employee', 'admin', 'hr']],
  ['statement', 'كشف موظف', ['admin', 'hr', 'employee']],
  ['acc_brands', 'الماركات', ['admin', 'accountant']],
  ['acc_groups', 'المجموعات', ['admin', 'accountant']],
  ['acc_items', 'الأصناف والمخازن', ['admin', 'accountant']],
  ['acc_itemfind', 'كارت صنف', ['admin', 'accountant']],
  ['acc_itemcard', 'كارت الصنف', ['admin', 'accountant', 'storekeeper'], 1],
  ['acc_stock_low', 'نواقص الأصناف', ['admin', 'accountant']],
  ['acc_customers', 'العملاء', ['admin', 'accountant']],
  ['acc_cfollow', 'متابعة عميل', ['admin', 'accountant']],
  ['acc_followups', 'متابعات', ['admin', 'accountant']],
  ['acc_currencies', 'العملات وأسعار الصرف', ['admin', 'accountant']],
  ['acc_fxsettle', 'تسوية بعملة أجنبية', ['admin', 'accountant']],
  ['acc_fxreval', 'تقييم العملات آخر الفترة', ['admin', 'accountant']],
  ['acc_reps', 'مندوبي المبيعات', ['admin', 'accountant']],
  ['acc_branches', 'الفروع', ['admin', 'accountant']],
  ['acc_costcenters', 'مراكز التكلفة', ['admin', 'accountant']],
  ['acc_cc_report', 'تقرير مراكز التكلفة', ['admin', 'accountant']],
  ['acc_rep_profit', 'تقرير الربحية', ['admin', 'accountant']],
  ['acc_customrep', 'تقرير مخصص', ['admin', 'accountant']],
  ['acc_suppliers', 'الموردون', ['admin', 'accountant']],
  ['acc_sales', 'فواتير المبيعات', ['admin', 'accountant']],
  ['acc_returns', 'مردودات المبيعات', ['admin', 'accountant']],
  ['acc_newreturns', '', ['admin', 'accountant'], 1],
  ['acc_ientry', 'قيد الفاتورة', ['admin', 'accountant']],
  ['acc_rep_sinv', 'تقرير المبيعات', ['admin', 'accountant']],
  ['acc_rep_purchases', 'تقرير المشتريات', ['admin', 'accountant']],
  ['acc_rep_preturns', 'تقرير مردودات المشتريات', ['admin', 'accountant']],
  ['acc_rep_pnotes', 'تقرير إشعارات المشتريات', ['admin', 'accountant']],
  ['acc_rep_cbalances', 'أرصدة العملاء', ['admin', 'accountant']],
  ['acc_rep_aging', 'أعمار الديون', ['admin', 'accountant']],
  ['acc_rep_sbalances', 'أرصدة الموردين', ['admin', 'accountant']],
  ['acc_rep_returns', 'مردودات المبيعات', ['admin', 'accountant']],
  ['acc_rep_notes', 'إشعارات المبيعات (خصم/إضافة)', ['admin', 'accountant']],
  ['acc_rep_stockmove', 'حركة المخزون', ['admin', 'accountant']],
  ['acc_rep_stocknotes', 'أذون المخزن', ['admin', 'accountant', 'storekeeper']],
  ['acc_rep_stockadj', 'تسويات المخزون (تالف وعجز)', ['admin', 'accountant']],
  ['acc_rep_itemcard', 'حركة صنف', ['admin', 'accountant']],
  ['acc_rep_fx_real', 'فروق العملة المحققة', ['admin', 'accountant']],
  ['acc_rep_fx_unreal', 'فروق العملة غير المحققة', ['admin', 'accountant']],
  ['acc_rep_bankmove', 'حركة الخزائن والبنوك', ['admin', 'accountant']],
  ['acc_rep_bankstmt', 'كشف حساب بنك أو خزنة', ['admin', 'accountant']],
  ['acc_rep_bankbal', 'أرصدة الخزائن والبنوك', ['admin', 'accountant']],
  ['acc_rep_chqpay', 'موقف شيك أوراق دفع', ['admin', 'accountant']],
  ['acc_newinvoice', '', ['admin', 'accountant'], 1],
  ['acc_invoice', '', ['admin', 'accountant'], 1],
  ['acc_cstatement', 'كشف حساب عميل', ['admin', 'accountant']],
  ['acc_cstatementd', 'كشف حساب عميل تفصيلي', ['admin', 'accountant']],
  ['acc_sstatement', 'كشف حساب مورد', ['admin', 'accountant']],
  ['acc_sstatementd', 'كشف حساب مورد تفصيلي', ['admin', 'accountant']],
  ['acc_statement', '', ['admin', 'accountant'], 1],
  ['acc_vouchers', 'سندات القبض والصرف', ['admin', 'accountant']],
  ['acc_voucher', '', ['admin', 'accountant'], 1],
  ['acc_vjview', '', ['admin', 'accountant'], 1],
  ['acc_chq_recv', 'أوراق القبض', ['admin', 'accountant']],
  ['acc_chq_pay', 'أوراق الدفع', ['admin', 'accountant']],
  ['acc_chq_report', 'موقف شيك أوراق قبض', ['admin', 'accountant']],
  ['acc_treasury', 'الخزائن والبنوك', ['admin', 'accountant']],
  ['acc_tstatement', '', ['admin', 'accountant'], 1],
  ['acc_cquotes', 'عروض أسعار العملاء', ['admin', 'accountant']],
  ['acc_newcquote', '', ['admin', 'accountant'], 1],
  ['acc_cquote', '', ['admin', 'accountant'], 1],
  ['acc_editcquote', '', ['admin', 'accountant'], 1],
  ['acc_orders', 'طلبيات العملاء', ['admin', 'accountant']],
  ['acc_neworder', '', ['admin', 'accountant'], 1],
  ['acc_editorder', '', ['admin', 'accountant'], 1],
  ['acc_order', '', ['admin', 'accountant'], 1],
  ['acc_orderinvoice', '', ['admin', 'accountant'], 1],
  ['acc_store_orders', 'طلبيات بانتظار صرف', ['admin', 'accountant', 'storekeeper']],
  ['acc_store_receipts', 'أوامر شراء بانتظار استلام', ['admin', 'accountant', 'storekeeper']],
  ['acc_store_receive', '', ['admin', 'accountant', 'storekeeper'], 1],
  ['acc_notes_invoice', 'أذون بانتظار فاتورة', ['admin', 'accountant']],
  ['acc_notes', 'أذونات المخزن', ['admin', 'accountant', 'storekeeper']],
  ['acc_newreceipt', '', ['admin', 'accountant', 'storekeeper'], 1],
  ['acc_newpship', '', ['admin', 'accountant', 'storekeeper'], 1],
  ['acc_newissue', '', ['admin', 'accountant'], 1],
  ['acc_writeoffs', 'تالف وعجز', ['admin', 'accountant']],
  ['acc_counts', 'الجرد الفعلي', ['admin', 'accountant']],
  ['acc_newcount', '', ['admin', 'accountant'], 1],
  ['acc_prepaids', 'إطفاء مصروفات مدفوعة مقدمًا', ['admin', 'accountant']],
  ['acc_transfers', 'تحويل بين المخازن', ['admin', 'accountant']],
  ['acc_newwo', '', ['admin', 'accountant'], 1],
  ['acc_newdelivery', '', ['admin', 'accountant'], 1],
  ['acc_newpreceipt', '', ['admin', 'accountant'], 1],
  ['acc_wo', '', ['admin', 'accountant'], 1],
  ['acc_store_issue', '', ['admin', 'accountant', 'storekeeper'], 1],
  ['acc_note', '', ['admin', 'accountant', 'storekeeper'], 1],
  ['acc_pquotes', 'عروض أسعار الموردين', ['admin', 'accountant']],
  ['acc_newpquote', 'عرض سعر بضاعة للبيع', ['admin', 'accountant']],
  ['acc_newpquote_assets', 'عرض سعر أصول ثابتة', ['admin', 'accountant']],
  ['acc_pquote', '', ['admin', 'accountant'], 1],
  ['acc_porders', 'أوامر الشراء', ['admin', 'accountant']],
  ['acc_newporder', '', ['admin', 'accountant'], 1],
  ['acc_porder', '', ['admin', 'accountant'], 1],
  ['acc_purchases', 'فواتير الشراء', ['admin', 'accountant']],
  ['acc_preturns', 'مردودات المشتريات', ['admin', 'accountant']],
  ['acc_newpreturns', '', ['admin', 'accountant'], 1],
  ['acc_bankrecon', 'التسوية البنكية', ['admin', 'accountant']],
  ['acc_newpurchase', '', ['admin', 'accountant'], 1],
  ['acc_valuation', 'تقييم المخزون', ['admin', 'accountant']],
  ['acc_assetsuppliers', 'موردين أصول ثابتة', ['admin', 'accountant']],
  ['acc_chart', 'شجرة الحسابات', ['admin', 'accountant']],
  ['acc_ledger', 'دفتر الأستاذ', ['admin', 'accountant']],
  ['acc_account', '', ['admin', 'accountant'], 1],
  ['acc_journal', 'قيود اليومية اليدوية', ['admin', 'accountant']],
  ['acc_jvregister', 'دفتر اليومية', ['admin', 'accountant']],
  ['acc_jview', '', ['admin', 'accountant'], 1],
  ['acc_payjv', '', ['admin', 'hr', 'accountant'], 1],
  ['acc_emps', 'ذمم الموظفين والرواتب', ['admin', 'accountant']],
  ['workperms', 'أذونات الموظفين', ['admin', 'hr', 'accountant']],
  ['acc_eos', 'تقدير مكافأة نهاية الخدمة (مبدئي)', ['admin', 'accountant', 'hr']],
  ['acc_fs_income', 'قائمة الدخل', ['admin', 'accountant']],
  ['acc_fs_position', 'المركز المالي', ['admin', 'accountant']],
  ['acc_fs_cash', 'التدفقات النقدية', ['admin', 'accountant']],
  ['acc_fs_equity', 'التغيير في حقوق الملكية', ['admin', 'accountant']],
  ['acc_trial', 'ميزان المراجعة', ['admin', 'accountant']],
  ['acc_exports', 'فواتير التصدير', ['admin', 'accountant']],
  ['acc_packinglist', 'قائمة تعبئة', ['admin', 'accountant']],
  ['acc_coo', 'شهادة منشأ', ['admin', 'accountant']],
  ['acc_deferred', 'الإيرادات المقدمة', ['admin', 'accountant']],
  ['acc_defer_plans', 'قوالب التأجيل', ['admin', 'accountant']],
  ['acc_compare', 'مقارنة فترتين', ['admin', 'accountant']],
  ['acc_accrued', 'الإيرادات المستحقة', ['admin', 'accountant']],
  ['acc_accrued_exp', 'المصروفات المستحقة', ['admin', 'accountant']],
  ['acc_stock_aging', 'المخزون الراكد', ['admin', 'accountant', 'storekeeper']],
  ['acc_budget', 'الموازنة التقديرية', ['admin', 'accountant']],
  ['acc_budget_split', 'توزيع الموازنة على الفروع', ['admin', 'accountant']],
  ['acc_rep_budget', 'الموازنة مقابل الفعلي', ['admin', 'accountant']],
  ['acc_vat', 'تقرير ضريبة القيمة المضافة', ['admin', 'accountant']],
  ['acc_wht', 'تقرير الخصم والإضافة (نموذج 41)', ['admin', 'accountant']],
  ['acc_recur', 'الفواتير المتكررة', ['admin', 'accountant']],
  ['acc_newrecur', 'فاتورة متكررة جديدة', ['admin', 'accountant']],
  ['acc_opening', 'أرصدة افتتاحية على كل الحسابات', ['admin', 'accountant']],
  ['acc_ob_central', 'القيد الافتتاحي المركزي', ['admin', 'accountant']],
  ['acc_ob_banks', 'البنوك والخزائن', ['admin', 'accountant']],
  ['acc_ob_cheques', 'أوراق القبض', ['admin', 'accountant']],
  ['acc_ob_chequepay', 'أوراق الدفع', ['admin', 'accountant']],
  ['acc_ob_customers', 'العملاء', ['admin', 'accountant']],
  ['acc_ob_suppliers', 'الموردين', ['admin', 'accountant']],
  ['acc_ob_stock', 'المخزون', ['admin', 'accountant']],
  ['acc_assets', 'الأصول الثابتة', ['admin', 'accountant']],
  ['acc_projects', 'المشروعات والعقود', ['admin', 'accountant']],
  ['acc_works', 'بنود الأعمال', ['admin', 'accountant']],
  ['acc_site_custody', 'عهد ومصروفات المواقع', ['admin', 'accountant']],
  ['acc_site_custody_stmt', 'كشف عهدة موقع', ['admin', 'accountant'], 1],
  ['acc_subclaims', 'مستخلصات مقاولي الباطن', ['admin', 'accountant']],
  ['acc_subcontracts', 'عقود مقاولي الباطن', ['admin', 'accountant']],
  ['acc_subcontract', 'عقد باطن', ['admin', 'accountant'], 1],
  ['acc_subcontract_new', 'عقد باطن جديد', ['admin', 'accountant'], 1],
  ['acc_contract', 'مستند العقد', ['admin', 'accountant'], 1],
  ['acc_project', 'مشروع', ['admin', 'accountant'], 1],
  ['acc_claim', 'مستخلص', ['admin', 'accountant'], 1],
  ['acc_claim_view', 'مستخلص تراكمي', ['admin', 'accountant'], 1],
  ['acc_ret_release', 'إفراج ضمان', ['admin', 'accountant'], 1],
  ['acc_project_report', 'تقرير مشروع', ['admin', 'accountant'], 1],
  ['acc_contract_summary', 'التقارير المجمعة للمقاولات', ['admin', 'accountant']],
  ['acc_journal_audit', 'سجل تدقيق القيود', ['admin', 'accountant']],
  ['acc_project_alloc', 'توزيع تكاليف', ['admin', 'accountant'], 1],
  ['acc_asset_store', 'مخزن أصول ثابتة', ['admin', 'accountant']],
  ['acc_asset_names', 'أسماء الأصول', ['admin', 'accountant']],
  ['acc_asset_cc', 'الأصول والإهلاك حسب مركز التكلفة', ['admin', 'accountant']],
  ['acc_asset', 'بطاقة الأصل', ['admin', 'accountant']],
  ['acc_asset_groups', 'مجموعات الأصول', ['admin', 'accountant']],
  ['acc_dep_rules', 'قواعد الإهلاك', ['admin', 'accountant']],
  ['acc_asset_dep', 'تشغيل الإهلاك', ['admin', 'accountant']],
  ['acc_fareg', 'سجل أصول ثابتة', ['admin', 'accountant']],
  ['acc_periods', 'الفترات المالية والإقفال', ['admin', 'accountant']],
  ['acc_ob_assets', 'الأصول الثابتة', ['admin', 'accountant']],
  ['settings', 'الإعدادات', ['admin']],
  ['payroll_set', 'إعدادات الرواتب', ['admin']],
  ['users', 'المستخدمون', ['admin']],
  ['backups', 'النسخ الاحتياطي', ['admin']],
  ['clear', 'مسح الحركة', ['admin']],
  ['export', 'تصدير بياناتي', ['admin', 'accountant', 'hr', 'storekeeper', 'employee']],
  ['platform', 'الشركات', ['platform']],
  ['platform_old', 'الشركات (التصميم القديم)', ['platform']],
  ['account', 'كلمة المرور', ['platform']],
];

// القائمة الجانبية المجمّعة: [عنوان، أيقونة، [[عنوان فرعي (اختياري), [صفحات]]]]
const NAV = [
  ['', '🏠', [['', ['acc_dash']]]],
  // صفحة التهيئة: ظاهرة دايمًا في القائمة، ومش بتقاطع أي شاشة تانية
  ['ابدأ من هنا', '🚀', [['', ['acc_getstarted']]]],
  // الترتيب بترتيب ما المحاسب بيفتح النظام: أرصدة افتتاحية ← أصناف ومخازن ← عملاء ← موردين ← خزينة وبنوك، وبعدين دورة العمل
  ['الأرصدة الافتتاحية', '📥', [['', ['acc_opening', 'acc_ob_banks', 'acc_ob_cheques', 'acc_ob_chequepay', 'acc_ob_customers', 'acc_ob_suppliers', 'acc_ob_stock', 'acc_ob_assets']]]],
  ['القيد المركزي وترحيل القيود', '🧮', [['', ['acc_ob_central', 'acc_jvregister', 'acc_journal_audit']]]],
  ['الأصناف والمخازن', '🏪', [['', ['acc_items', 'acc_transfers', 'acc_brands', 'acc_groups', 'acc_itemfind', 'acc_counts', 'acc_writeoffs', 'acc_valuation', 'acc_stock_low', 'acc_store_orders', 'acc_store_receipts', 'acc_notes', 'acc_notes_invoice']]]],
  ['العملاء', '👤', [['', ['acc_customers', 'acc_followups', 'acc_reps', 'acc_cquotes', 'acc_orders']]]],
  ['الموردين', '🚚', [['', ['acc_suppliers', 'acc_assetsuppliers', 'acc_newpquote', 'acc_newpquote_assets', 'acc_pquotes', 'acc_porders']]]],
  ['المبيعات', '🧾', [['', ['acc_sales', 'acc_exports', 'acc_recur', 'acc_returns']]]],
  ['المقاولات', '🏗', [['', ['acc_projects', 'acc_works', 'acc_site_custody']], ['مقاولو الباطن', ['acc_subcontracts', 'acc_subclaims']], ['التقارير', ['acc_contract_summary']]]],
  ['المشتريات', '📦', [['', ['acc_purchases', 'acc_preturns']]]],
  ['الخزينة والبنوك', '🏦', [['', ['acc_vouchers', 'acc_treasury']]]],
  ['التسويات', '⚖️', [['', ['acc_bankrecon', 'acc_journal']]]],
  ['المحاسبة', '💰', [['', ['acc_chart', 'acc_ledger', 'acc_currencies', 'acc_fxsettle', 'acc_fxreval', 'acc_prepaids']], ['مراكز التكلفة', ['acc_costcenters', 'acc_cc_report']], ['الإيرادات المقدمة والمستحقة والتأجيل', ['acc_deferred', 'acc_accrued', 'acc_accrued_exp', 'acc_defer_plans']], ['الفترات المالية والإقفال', ['acc_periods']]]],
  ['أوراق القبض', '📄', [['', ['acc_chq_recv']], ['التقارير', ['acc_chq_report']]]],
  ['أوراق الدفع', '📃', [['', ['acc_chq_pay']], ['التقارير', ['acc_rep_chqpay']]]],
  ['الأصول الثابتة', '🏗', [['', ['acc_assets', 'acc_fareg', 'acc_asset_store', 'acc_asset_groups', 'acc_asset_names', 'acc_asset_dep', 'acc_asset_cc', 'acc_dep_rules']]]],
  ['القوائم المالية', '📊', [['', ['acc_fs_income', 'acc_fs_position', 'acc_fs_cash', 'acc_fs_equity']]]],
  ['التقارير', '📑', [['', ['acc_customrep', 'acc_rep_profit', 'acc_rep_aging', 'acc_cstatement', 'acc_cstatementd', 'acc_rep_cbalances', 'acc_sstatement', 'acc_sstatementd', 'acc_rep_sbalances', 'acc_rep_sinv', 'acc_rep_returns', 'acc_rep_notes', 'acc_rep_purchases', 'acc_rep_preturns', 'acc_rep_pnotes', 'acc_rep_stockmove', 'acc_rep_stocknotes', 'acc_rep_stockadj', 'acc_stock_aging', 'acc_rep_itemcard', 'acc_rep_fx_real', 'acc_rep_fx_unreal', 'acc_rep_bankmove', 'acc_rep_bankstmt', 'acc_rep_bankbal', 'acc_trial', 'acc_vat', 'acc_wht']]]],
  ['الموارد البشرية', '👥', [['', ['attendance', 'attbooks', 'attalerts', 'attreqs', 'employees', 'attsheet', 'leaves', 'dashboard', 'schedules', 'holidays', 'forms']], ['السلف والرواتب', ['advances', 'items', 'payroll', 'payroll_set', 'workperms']], ['كشوف وذمم الموظفين', ['statement', 'acc_emps']]]],
  ['حسابي', '🪪', [['', ['checkin', 'leavereq']]]],
  ['الإدارة', '⚙️', [['', ['settings', 'users', 'backups', 'export', 'clear', 'acc_branches']]]],
  ['', '🏢', [['', ['platform', 'account']]]],
];
const NAV_PARENT = { acc_store_issue: 'acc_store_orders', acc_store_receive: 'acc_store_receipts', acc_asset_store: 'acc_assets', acc_asset_names: 'acc_assets', acc_asset_cc: 'acc_assets', acc_newdelivery: 'acc_orders', acc_newpreceipt: 'acc_porders', acc_newwo: 'acc_writeoffs', acc_wo: 'acc_writeoffs', acc_ientry: 'acc_sales', acc_payjv: 'payroll', acc_newinvoice: 'acc_sales', acc_newreturns: 'acc_returns', acc_invoice: 'acc_sales', acc_neworder: 'acc_orders', acc_editorder: 'acc_orders', acc_order: 'acc_orders', acc_newcquote: 'acc_cquotes', acc_editcquote: 'acc_cquotes', acc_cquote: 'acc_cquotes', acc_orderinvoice: 'acc_orders', acc_newreceipt: 'acc_notes', acc_newpship: 'acc_notes', acc_note: 'acc_notes', acc_newpurchase: 'acc_purchases', acc_preturns: 'acc_purchases', acc_newpreturns: 'acc_preturns', acc_newpquote: 'acc_pquotes', acc_newpquote_assets: 'acc_pquotes', acc_pquote: 'acc_pquotes', acc_newporder: 'acc_porders', acc_porder: 'acc_porders', acc_account: 'acc_chart', acc_jview: 'acc_journal', acc_vjview: 'acc_vouchers', acc_itemcard: 'acc_items', acc_brands: 'acc_items', acc_groups: 'acc_items', acc_reps: 'acc_customers', acc_branches: 'settings', acc_transfers: 'acc_items', acc_asset: 'acc_assets', acc_fareg: 'acc_assets', acc_project: 'acc_projects', acc_subcontract: 'acc_subcontracts', acc_subcontract_new: 'acc_subcontracts' };
// Company sections apply before role and page permissions, including unlisted child pages.
const COMPANY_PAGE_SECTIONS = new Map();
const COMPANY_NAV_SECTIONS = new Map();
for (const [id, , anchor] of COMPANY_SECTIONS) {
  const i = NAV.findIndex(([, , subs]) => subs.some(([, keys]) => keys.includes(anchor)));
  if (i < 0) continue;
  COMPANY_NAV_SECTIONS.set(i, id);
  for (const [, keys] of NAV[i][2]) for (const key of keys) COMPANY_PAGE_SECTIONS.set(key, id);
}
for (const [id, keys] of Object.entries({
  employees: 'checkin leavereq payroll_set workperms acc_eos acc_payjv', customers: 'acc_cfollow',
  reports: 'acc_statement acc_compare acc_rep_budget', accounting: 'acc_budget acc_budget_split',
  sales: 'acc_packinglist acc_coo acc_newrecur', inventory: 'acc_newissue acc_newcount',
  suppliers: 'acc_assetsuppliers acc_newpquote acc_newporder', purchases: 'acc_newpreturns', treasury: 'acc_tstatement acc_voucher',
})) for (const key of keys.split(' ')) COMPANY_PAGE_SECTIONS.set(key, id);
// Pages a role may open: its own sections plus the few reads it needs (an item picker, a printed note).
for (const [key, section] of COMPANY_PAGE_SECTIONS) {
  if (!['customers', 'sales'].includes(section)) continue;
  const page = PAGES.find(([k]) => k === key);
  if (page && !page[2].includes('sales')) page[2].push('sales');
}
for (const key of 'acc_items acc_itemfind acc_stock_low acc_store_orders acc_store_issue acc_store_receipts acc_store_receive acc_notes acc_newreceipt acc_newpship acc_note acc_rep_stocknotes acc_transfers'.split(' ')) {
  const page = PAGES.find(([k]) => k === key);
  if (page && !page[2].includes('storekeeper')) page[2].push('storekeeper');
}
function companySectionEnabled(id) { return !id || !Array.isArray(state.me?.enabled_sections) || state.me.enabled_sections.includes(id); }
// v722: كل قايمة مالية وكل تقرير بند صلاحية لوحده. الشاشة اللي مش في القايمة مش بتظهر في القائمة نهائيًا،
// والسيرفر بيرفضها كمان لو اتفتحت بالرابط.
function screenAllowed(key) {
  const s = state.me && state.me.access_screens;
  if (!Array.isArray(s)) return true;
  const p = PAGES.find(([k]) => k === key);
  if (!p || p[3]) return true; // الشاشات المخفية (تفاصيل مستند) بتتبع شاشة أبوها
  return s.includes(key);
}
function companyPageEnabled(key) {
  if (key === 'acc_jview') return companySectionEnabled('settlements') || companySectionEnabled('posting');
  // v884: شاشات المقاولات بتظهر بس للشركة اللي مفعّلة إعداد المقاولات
  if (key === 'acc_projects' || key === 'acc_project' || key === 'acc_works' || key === 'acc_site_custody' || key === 'acc_site_custody_stmt' || key === 'acc_claim' || key === 'acc_claim_view' || key === 'acc_ret_release' || key === 'acc_project_report' || key === 'acc_project_alloc' || key === 'acc_subcontracts' || key === 'acc_subcontract' || key === 'acc_subcontract_new' || key === 'acc_contract_summary') return String((state.settings && state.settings.acc_contracting_mode) || '0') === '1';
  return companySectionEnabled(COMPANY_PAGE_SECTIONS.get(key) || COMPANY_PAGE_SECTIONS.get(NAV_PARENT[key])); }
function companyPageUnavailable(key) { render(key, '<div class="card"><h2>غير متاح لهذه الشركة</h2></div>'); }
// v934: الباقات — الشاشة بتفضل ظاهرة في القائمة ومقفولة، ولما تتفتح تطلع رسالة قصيرة + زرار طلب ترقية
const PLAN_PAGE_NEED = { acc_costcenters: 'pro', acc_cc_report: 'pro', acc_currencies: 'branches', acc_fxsettle: 'branches', acc_fxreval: 'branches' };
// v1038: ترتيب الباقات — الشاشات الخمسة دي كانت بتتقفل على طول مهما كانت باقة الشركة
const PLAN_RANK = { basic: 1, pro: 2, branches: 3 };
const planRank = (c) => PLAN_RANK[String(c || 'basic')] || 1;
const PLAN_PRICE_CODE = { basic: 'start', pro: 'growth', branches: 'pro' };
function planLabelOf(code) { return (state.me && state.me.plan_labels && state.me.plan_labels[code]) || code || ''; }
function planNeedOf(key) {
  const me = state.me || {};
  if (!me.company_id || me.is_platform) return null;
  if (PLAN_PAGE_NEED[key]) return planRank(me.plan) >= planRank(PLAN_PAGE_NEED[key]) ? null : PLAN_PAGE_NEED[key];
  const secs = me.plan_sections;
  if (!Array.isArray(secs)) return null;
  const sec = COMPANY_PAGE_SECTIONS.get(key) || COMPANY_PAGE_SECTIONS.get(NAV_PARENT[key]);
  if (!sec || secs.includes(sec)) return null;
  if (sec === 'employees' || sec === 'assets') return 'pro';
  if (sec === 'reports') return 'branches';
  return 'pro';
}
function planLockHtml(key) {
  const need = planNeedOf(key);
  return '<div class="card" style="max-width:520px;margin:40px auto;text-align:center">'
    + '<div style="font-size:34px;line-height:1">🔒</div>'
    + '<h2 style="margin:10px 0 6px">متاح في باقة ' + esc(planLabelOf(need)) + '</h2>'
    + '<p class="muted" style="margin:0 0 16px">الشاشة دي مش ضمن باقتك الحالية.</p>'
    + '<button class="primary" onclick="requestPlanUpgrade(\'' + need + '\')">اطلب الترقية</button></div>';
}
window.requestPlanUpgrade = async function (plan) {
  const code = PLAN_PRICE_CODE[plan] || 'growth';
  try {
    const r = await api('/api/subscription/request', 'POST', { plan_code: code, note: 'طلب ترقية لباقة ' + planLabelOf(plan) + ' من شاشة مقفولة' });
    toast(r && r.plan ? 'طلب الترقية وصل لباقة ' + r.plan.name + ' — هنكلمك' : 'طلب الترقية وصل');
  } catch (e) { toast(e.message || 'تعذر إرسال الطلب', true); }
};

// ---- شجرة التقارير: مجموعات قابلة للفتح والقفل، وأيقونة لكل تقرير ----
const RP_ICONS = {
  list: '<path d="M8 6h12M8 12h12M8 18h12"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>',
  users: '<circle cx="9" cy="8" r="3"/><path d="M3 20a6 6 0 0 1 12 0M17 7h4M17 11h4M17 15h4"/>',
  truck: '<path d="M3 7h11v9H3zM14 10h4l3 3v3h-7z"/><circle cx="7" cy="18" r="1.6"/><circle cx="17" cy="18" r="1.6"/>',
  cart: '<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M3 4h2l2.5 11h11L21 8H6"/>',
  bag: '<path d="M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2"/>',
  ret: '<path d="M9 7 4 12l5 5M4 12h9a6 6 0 0 1 6 6"/>',
  note: '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4M9 12h7M9 16h5"/>',
  box: '<path d="M12 3 3 8v8l9 5 9-5V8z"/><path d="M3 8l9 5 9-5M12 13v8"/>',
  alert: '<path d="M12 4 3 20h18z"/><path d="M12 10v4M12 17h.01"/>',
  tag: '<path d="M3 12 12 3h9v9l-9 9z"/><circle cx="16.5" cy="7.5" r="1.2"/>',
  scale: '<path d="M12 4v16M6 20h12M12 7 5 11h14z"/>',
  trend: '<path d="M4 17l5-6 4 3 6-8"/><path d="M15 6h4v4"/>',
  building: '<path d="M4 21V6l7-3v18M11 21h9V10l-9-4"/><path d="M7 9h1M7 13h1M7 17h1M15 12h2M15 16h2"/>',
  coins: '<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/>',
  pie: '<circle cx="12" cy="12" r="8"/><path d="M12 4v8h8"/>',
  book: '<path d="M4 5a2 2 0 0 1 2-2h13v18H6a2 2 0 0 1-2-2z"/><path d="M8 3v18"/>',
  percent: '<path d="M6 18 18 6"/><circle cx="7.5" cy="7.5" r="2.2"/><circle cx="16.5" cy="16.5" r="2.2"/>',
  receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 11h18M9 15l2 2 4-4"/>',
  idcard: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8" cy="11" r="2"/><path d="M5 16a3 3 0 0 1 6 0M14 10h4M14 14h3"/>',
  wallet: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M16 14h2"/>',
  home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>',
  ledger: '<path d="M5 3h11l3 3v15H5z"/><path d="M9 8h6M9 12h6M9 16h4"/>',
  send: '<path d="M4 12l16-8-6 16-3-6z"/>',
  check: '<path d="M4 12l5 5L20 6"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>',
};
const RP_GROUPS = [
  ['تقارير العملاء', 'users', ['acc_cstatement', 'acc_cstatementd', 'acc_rep_cbalances', 'acc_rep_aging']],
  ['تقارير الموردين', 'truck', ['acc_sstatement', 'acc_sstatementd', 'acc_rep_sbalances']],
  ['تقارير المبيعات', 'cart', ['acc_rep_profit', 'acc_rep_sinv', 'acc_rep_returns', 'acc_rep_notes']],
  ['تقارير المشتريات', 'bag', ['acc_rep_purchases', 'acc_rep_preturns', 'acc_rep_pnotes']],
  ['تقارير المخازن والأصناف', 'box', ['acc_rep_stockmove', 'acc_rep_stocknotes', 'acc_rep_stockadj', 'acc_stock_aging', 'acc_rep_itemcard']],
  ['التقارير المالية', 'scale', ['acc_trial', 'acc_customrep', 'acc_deferred', 'acc_defer_plans', 'acc_accrued', 'acc_compare', 'acc_rep_budget', 'acc_budget_split', 'acc_vat', 'acc_wht']],
  ['تقارير البنوك', 'building', ['acc_rep_bankstmt', 'acc_rep_bankbal', 'acc_rep_bankmove']],
];
const RP_PAGE_ICON = {
  acc_cstatement: 'users', acc_cstatementd: 'list', acc_rep_cbalances: 'wallet', acc_rep_aging: 'clock', acc_rep_profit: 'trend', acc_customrep: 'list',
  acc_budget: 'scale', acc_rep_budget: 'scale', acc_budget_split: 'scale',
  acc_eos: 'coins',
  acc_sstatement: 'truck', acc_sstatementd: 'list', acc_rep_sbalances: 'coins',
  acc_rep_sinv: 'cart', acc_rep_returns: 'ret', acc_rep_notes: 'note',
  acc_rep_purchases: 'bag', acc_rep_preturns: 'ret', acc_rep_pnotes: 'note',
  acc_valuation: 'box', acc_stock_low: 'alert', acc_itemcard: 'tag',
  acc_rep_stockmove: 'box', acc_rep_stocknotes: 'note', acc_rep_stockadj: 'alert', acc_rep_itemcard: 'tag',
  acc_rep_bankmove: 'trend', acc_rep_bankstmt: 'book', acc_rep_bankbal: 'building', acc_rep_chqpay: 'receipt',
  acc_trial: 'scale', acc_fs_income: 'trend', acc_fs_position: 'building', acc_fs_cash: 'coins',
  acc_fs_equity: 'pie', acc_ledger: 'book', acc_vat: 'percent', acc_wht: 'percent', acc_recur: 'calendar', acc_newrecur: 'calendar', acc_chq_report: 'receipt',
  attsheet: 'cal', attbooks: 'cal', attreqs: 'cal', attalerts: 'alert', statement: 'idcard', acc_emps: 'wallet',
};
const rpIcon = (n) => `<svg class="ri" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${RP_ICONS[n] || RP_ICONS.list}</svg>`;
state.rOpen = state.rOpen || (() => { try { return JSON.parse(localStorage.getItem('rpOpen') || '{}'); } catch (e) { return {}; } })();
function toggleRp(i) {
  const g = document.getElementById('rpg' + i);
  const wasOpen = !!(g && g.classList.contains('open'));
  state.rOpen[i] = !wasOpen;
  try { localStorage.setItem('rpOpen', JSON.stringify(state.rOpen)); } catch (e) {}
  if (g) g.classList.toggle('open', !wasOpen);
}
state.navOpen = state.navOpen || {};
function toggleNav(i) { state.navOpen[i] = !state.navOpen[i]; const g = document.getElementById('ng' + i); if (g) g.classList.toggle('open', !!state.navOpen[i]); }
// v581: على الديسكتوب القايمة بتفضل مفتوحة بعد اختيار أي شاشة (بتتقفل بس بـ✕ أو زرار القايمة)
// وعلى الموبايل بتتقفل بعد الاختيار زي الأول
const isSmallScreen = () => { try { return window.matchMedia('(max-width: 1024px)').matches; } catch (e) { return window.innerWidth <= 1024; } };
// v583: ظهور القايمة بيتحكم بالكود مباشرة (مش بالـCSS) عشان يبقى مضمون على أي عرض
function syncNav() {
  const n = document.querySelector('nav.side');
  if (!n) return;
  n.style.display = ''; // v783: القايمة ظاهرة دايمًا على الديسكتوب — مفيش إخفاء
}
function openMenu(on) {
  document.body.classList.remove('nav-hidden');
  if (isSmallScreen()) document.body.classList.toggle('menu-open', on);
  else document.body.classList.remove('menu-open');
  syncNav();
}
// v783: القايمة ظاهرة دايمًا على الديسكتوب، والزرار بقى للموبايل بس (فتح/قفل)
window.toggleMenu = () => {
  if (isSmallScreen()) openMenu(!document.body.classList.contains('menu-open'));
};
window.closeMenuIfSmall = () => { if (isSmallScreen()) { document.body.classList.remove('menu-open'); syncNav(); } };
// ===== أقسام التنقّل الظاهرة حسب الدور (مصدر واحد للشريط والدرج) =====
function navGroups() {
  const ok = (k) => { const p = PAGES.find(([x]) => x === k); return p && !p[3] && companyPageEnabled(k) && screenAllowed(k) && (p[2].includes(state.me.role) || (state.me.is_platform && p[2].includes('platform'))) && (k !== 'checkin' || (state.me.employee_id && state.geoOn)); };
  return NAV.map(([t, icon, subs], index) => ({ index, t: t || 'الرئيسية', icon, subs, flat: subs.reduce((a, [, ks]) => a.concat(ks.filter(ok)), []) })).filter((g) => g.flat.length);
}
// قسم مفتوح لوحده (شاشة فاضية) ولاعرض أول صفحة جواه: #/sec/<رقم القسم>
function secIdxOf(key) { const m = /^sec\/(\d+)$/.exec(key || ''); return m ? +m[1] : -1; }
function secTitleOf(key) { const i = secIdxOf(key); if (i < 0) return null; const g = navGroups().find((g) => g.index === i); return g ? g.t : null; }
function secIdxByTitle(t) { return navGroups().find((g) => g.t === t)?.index ?? -1; }
function secEmptyHtml(t) {
  return `<div class="sec-empty"><div class="se-ic">${navIcon(t)}</div><h2>${esc(t)}</h2><p>اختر الشاشة التي تريدها من القائمة</p></div>`;
}
// v577: عنوان القسم في الدرج بيفتح/يقفل فروعه في مكانه بس — من غير أي تنقّل
// (كان بينقل على شاشة القسم الفاضية/المربعات قبل ما يختار شاشته، فالشاشة المختارة ما كانتش بتفتح)
function navSec(navIdx) {
  const box = document.getElementById('ng' + navIdx);
  const open = !(box && box.classList.contains('open'));
  state.navOpen[navIdx] = open;
  if (box) box.classList.toggle('open', open);
}
function navHtml(pageKey, odIcons) {
  const icSpan = (emoji, t) => odIcons ? `<span class="ic ic-svg">${navIcon(t)}</span>` : `<span class="ic">${emoji}</span>`;
  const ok = (k) => { const p = PAGES.find(([x]) => x === k); return p && !p[3] && companyPageEnabled(k) && screenAllowed(k) && (p[2].includes(state.me.role) || (state.me.is_platform && p[2].includes('platform'))) && (k !== 'checkin' || (state.me.employee_id && state.geoOn)); };
  const label = (k) => { const t = PAGES.find(([x]) => x === k)[1]; return planNeedOf(k) ? t + ' 🔒' : t; };
  const cur = NAV_PARENT[pageKey] || pageKey;
  const secT = secTitleOf(pageKey);
  const rpTree = (pk) => RP_GROUPS.map(([title, icon, keys], gi) => {
    const flat = keys.reduce((a, k) => a.concat(Array.isArray(k) ? k[2] : [k]), []);
    const vis = flat.filter(ok);
    if (!vis.length) return '';
    const hasCur = vis.includes(pk);
    const stored = state.rOpen[gi];
    const open = stored === undefined ? hasCur : (stored || hasCur);
    const lnk = (k) => `<a href="#/${k}" class="rp-l ${k === pk ? 'active' : ''}" onclick="setLayout('classic',true);closeMenuIfSmall()">${rpIcon(RP_PAGE_ICON[k] || 'list')}<span>${label(k)}</span></a>`;
    const body = keys.map((k) => {
      if (!Array.isArray(k)) return ok(k) ? lnk(k) : '';
      const sub = k[2].filter(ok);
      if (!sub.length) return '';
      return `<div class="rp-sg"><div class="rp-sh">${rpIcon(k[1] || 'list')}<span>${k[0]}</span></div>${sub.map(lnk).join('')}</div>`;
    }).join('');
    return `<div class="rp-g ${open ? 'open' : ''}" id="rpg${gi}"><button type="button" class="rp-h" onclick="toggleRp(${gi})">${rpIcon(icon)}<span class="t">${title}</span><span class="chev">‹</span></button><div class="rp-b">`
      + body + '</div></div>';
  }).join('');
  const link = (k) => `<a href="#/${k}" class="${k === cur ? 'active' : ''}" onclick="setLayout('classic',true);closeMenuIfSmall()">${label(k)}${k === 'leaves' ? ' <span class="nbadge" id="nbl" style="display:none"></span>' : k === 'acc_returns' ? ' <span class="nbadge" id="nbr" style="display:none"></span>' : ''}</a>`;
  let out = '';
  if (state.navPage !== pageKey) { state.navOpen = {}; NAV.forEach(([t, , subs], i) => { if (t && (subs.some(([, ks]) => ks.includes(cur)) || t === secT)) state.navOpen[i] = true; }); }
  NAV.forEach(([title, icon, subs], i) => {
    const visible = subs.map(([st, keys]) => [st, keys.filter(ok)]).filter(([, keys]) => keys.length);
    if (!visible.length) return;
    const all = visible.flatMap(([, keys]) => keys);
    if (!title) { all.forEach((k) => { out += `<a href="#/${k}" class="top-link ${k === cur ? 'active' : ''}" onclick="setLayout('classic',true);closeMenuIfSmall()">${icSpan(icon, label(k))}${label(k)}</a>`; }); return; }
    const hasCur = all.includes(cur) || title === secT || (title === 'التقارير' && all.includes(pageKey));
    const open = !!state.navOpen[i];
    out += `<div class="ng ${open ? 'open' : ''} ${hasCur ? 'has-cur' : ''}" id="ng${i}"><button type="button" class="ng-h" onclick="navSec(${i})">${icSpan(icon, title)}<span class="t">${title}</span><span class="chev">‹</span></button><div class="ng-b">`;
    if (title === 'التقارير') out += rpTree(pageKey); else visible.forEach(([st, keys]) => {
      // مجموعة عنوانها نفس اسم صفحة (زي «الموردون»): العنوان نفسه لينك، والبنود التابعة ليه بتبقى متزحزحة تحته
      const parent = st ? PAGES.find(([k, lbl]) => lbl === st && ok(k)) : null;
      if (parent && keys.includes(parent[0])) {
        out += link(parent[0]) + '<div class="ng-sg">' + keys.filter((k) => k !== parent[0]).map(link).join('') + '</div>';
        return;
      }
      if (st) out += `<div class="ng-s">${st}</div>`;
      out += keys.map(link).join('');
    });
    out += '</div></div>';
  });
  // v905: موديولات النشاط اللي لسه مش مبنية بتظهر باسمها ومكتوب عليها «قريباً في سند»
  try {
    const act = (typeof COMPANY_ACTIVITIES !== 'undefined' ? COMPANY_ACTIVITIES : []).find((a) => a.id === ((state.me && state.me.activity) || ''));
    if (act && act.upcoming && act.upcoming.length) {
      out += '<div class="ng-soon"><div class="soon-h">قريباً في سند</div><div class="soon-b">'
        + act.upcoming.map((n) => '<span class="ng-lock">' + esc(n) + '<b>قريباً في سند</b></span>').join('') + '</div></div>';
    }
  } catch (e) { /* النشاط اختياري */ }
  state.navPage = pageKey;
  return out;
}

// هيكل الصفحة: ترويسة + قائمة جانبية + محتوى
// ===== أيقونات أقسام الشريط العلوي: أيقونة موحّدة لكل قسم بدل الإيموجي =====
const NAV_ICON = { 'الرئيسية': 'home', 'الموارد البشرية': 'users', 'المبيعات': 'cart', 'المشتريات': 'bag', 'المخازن': 'box', 'المنتجات والتكاليف': 'tag', 'المحاسبة': 'book', 'الأصول الثابتة': 'building', 'القوائم المالية': 'pie', 'الأرصدة الافتتاحية': 'ledger', 'أوراق القبض': 'receipt', 'أوراق الدفع': 'send', 'الخزينة والبنوك': 'wallet', 'التسويات': 'check', 'القيد المركزي وترحيل القيود': 'ledger', 'المشتريات': 'bag', 'الأصناف والمخازن': 'box', 'العملاء': 'users', 'الموردين': 'truck', 'التقارير': 'scale', 'حسابي': 'idcard', 'الإدارة': 'gear' };
const navIcon = (t) => `<svg class="ni" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${RP_ICONS[NAV_ICON[t] || 'list']}</svg>`;
// ===== تنقّل على طريقة أودو: شريط تطبيقات فوق + شريط قوائم فرعي =====
function odooNav(pageKey) {
  const ok = (k) => { const p = PAGES.find(([x]) => x === k); return p && !p[3] && companyPageEnabled(k) && screenAllowed(k) && (p[2].includes(state.me.role) || (state.me.is_platform && p[2].includes('platform'))) && (k !== 'checkin' || (state.me.employee_id && state.geoOn)); };
  const label = (k) => { const p = PAGES.find(([x]) => x === k); return p ? p[1] : k; };
  const cur = NAV_PARENT[pageKey] || pageKey;
  const groups = navGroups();
  // كل قسم جديد بياخد صفحاته حتى لو موجودة كمان جوه قسم تاني (القوائم المالية / الأرصدة الافتتاحية)
  const NAV_OWNER = {}; groups.forEach((g) => { if (['القوائم المالية', 'الأرصدة الافتتاحية', 'أوراق القبض', 'أوراق الدفع', 'الخزينة والبنوك', 'التسويات', 'الأصناف والمخازن', 'العملاء', 'الموردين', 'المشتريات', 'القيد المركزي وترحيل القيود'].includes(g.t)) g.flat.forEach((k) => { NAV_OWNER[k] = g.t; }); });
  const secI = secIdxOf(pageKey);
  const active = pageKey === 'od_apps' ? null : (secI >= 0 ? (groups.find((g) => g.index === secI) || groups[0]) : (groups.find((g) => g.t === NAV_OWNER[cur]) || groups.find((g) => g.flat.includes(cur)) || groups[0]));
  // البلاطة بتختار القسم بس وتفتح شاشة فاضية، والشاشة بتفتح لما يدوس عليها من القائمة
  const tabs = groups.map((g) => `<a class="od-tab${g === active ? ' on' : ''}" href="#/sec/${g.index}" onclick="setLayout('odoo',true)">${navIcon(g.t)}<span class="lb">${esc(g.t)}</span></a>`).join('');
  let menu = '';
  if (active) {
    const items = [];
    for (const [st, ks] of active.subs) {
      const vis = ks.filter(ok);
      if (!vis.length) continue;
      // مفيش عنوان مجموعة لو هو نفسه اسم الصفحة الوحيدة جواها (كان بيتكرر مرتين)
      if (st && !vis.some((k) => label(k) === st)) items.push(`<span class="od-sep">${esc(st)}</span>`);
      for (const k of vis) items.push(`<a class="od-mi${k === cur ? ' on' : ''}" href="#/${k}" onclick="setLayout('odoo',true)">${esc(label(k))}</a>`);
    }
    menu = items.join('');
  }
  const crumb = pageKey === 'od_apps' ? { app: 'شاشات النظام', page: '' } : (secI >= 0 ? { app: 'الأقسام', page: active ? active.t : '' } : { app: active ? active.t : '', page: (PAGES.find(([x]) => x === pageKey) || [, ''])[1] || '' });
  return { tabs, menu, app: crumb.app, page: crumb.page };
}


// ===== تمرير أفقي لأشرطة التنقّل: عجلة الماوس + سحب بالإصبع/الماوس + أسهم =====
function odStrips() {
  // ارتفاع الهيدر الحقيقي (سطرين على الديسكتوب) عشان شريط القوائم يلزق تحته بالظبط
  try { const hd = document.querySelector('header.od-top'); if (hd) document.documentElement.style.setProperty('--od-hdr-h', hd.offsetHeight + 'px'); } catch (e) {}
  // على الموبايل الشريط بيتزحلق: خلّي بلاطة القسم المفتوح ظاهرة في النص
  try { const onTab = document.querySelector('.od-tabs .od-tab.on'); if (onTab) { const box = onTab.parentElement; const a = onTab.getBoundingClientRect(), b = box.getBoundingClientRect();
    if (a.left < b.left || a.right > b.right) onTab.scrollIntoView({ inline: 'center', block: 'nearest' }); } } catch (e) {}
  document.querySelectorAll('.od-strip').forEach((wrap) => {
    const el = wrap.querySelector('.od-tabs, .od-menubar');
    if (!el) return;
    if (el._odInit) { try { el._odUpd(); } catch (e) {} return; }
    el._odInit = true;
    const rtl = getComputedStyle(el).direction === 'rtl';
    const upd = () => {
      const max = el.scrollWidth - el.clientWidth;
      const p = Math.abs(el.scrollLeft);
      wrap.classList.toggle('has-more', max > 4);
      wrap.classList.toggle('at-start', p < 4);
      wrap.classList.toggle('at-end', p >= max - 4);
    };
    el._odUpd = upd;
    el.addEventListener('scroll', upd, { passive: true });
    el.addEventListener('wheel', (e) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      el.scrollLeft += (rtl ? -1 : 1) * e.deltaY;
      e.preventDefault();
    }, { passive: false });
    let down = false, sx = 0, sy = 0, sl = 0, moved = 0;
    el.addEventListener('pointerdown', (e) => { down = true; sx = e.clientX; sy = e.clientY; sl = el.scrollLeft; moved = 0; });
    el.addEventListener('pointermove', (e) => {
      if (!down) return;
      moved = Math.max(moved, Math.abs(e.clientX - sx) + Math.abs(e.clientY - sy));
      el.scrollLeft = sl + (rtl ? -(e.clientX - sx) : (e.clientX - sx));
    });
    // حارس اللمس: السحب بالإصبع ميتحسبش ضغطة على القسم اللي تحت الإصبع وقت الرفع
    el.addEventListener('click', (e) => {
      if (moved > 8) { e.preventDefault(); e.stopPropagation(); moved = 0; }
    }, true);
    el.addEventListener('pointerup', () => { down = false; });
    el.addEventListener('pointerleave', () => { down = false; });
    el.addEventListener('pointercancel', () => { down = false; });
    wrap.querySelectorAll('.od-arrow').forEach((b) => b.addEventListener('click', () => {
      const dir = b.classList.contains('fwd') ? 1 : -1;
      el.scrollBy({ left: (rtl ? -1 : 1) * dir * Math.max(160, el.clientWidth * 0.6), behavior: 'smooth' });
    }));
    upd();
  });
}
try { window.addEventListener('resize', () => { try { odStrips(); } catch (e) {} }); } catch (e) {}

window.switchCompany = async (id) => {
  try {
    const r = await api('/api/switch-company', 'POST', { company_id: Number(id) });
    // v882: اسم الشركة في القائمة يتحدّث فورًا مع التبديل (وقبل الـreload)
    const sel = document.querySelector('select.co-switch');
    if (sel) sel.value = String(id);
    toast('اتحوّلت لشركة ' + ((r && r.company && r.company.name) || ''));
    setTimeout(() => location.reload(), 600);
  } catch (e) {
    const sel = document.querySelector('select.co-switch');
    if (sel && state.me && state.me.company_id) sel.value = String(state.me.company_id);
    toast((e && e.message) || 'تعذّر تبديل الشركة', true);
  }
};
// ===== v774: ألوان الشركة + اختيار شخصي لكل مستخدم =====
const CO_COLOR_NAMES = { teal: 'الفيروزي', gold: 'الذهبي', navy: 'الأزرق الداكن' };
function coColorKey() { return 'sanad_co_color_' + (((state.me && state.me.username) || 'guest')) + '_' + (((state.me && state.me.company_id) || 0)); }
function myColorPref() { try { const v = localStorage.getItem(coColorKey()); return ['teal', 'gold', 'navy'].includes(v) ? v : ''; } catch (e) { return ''; } }
function effectiveColor() { return myColorPref() || ((state.me && state.me.company_color) || 'teal'); }
function applyCoColor() {
  const c = effectiveColor();
  if (c && c !== 'teal') document.documentElement.setAttribute('data-co-color', c);
  else document.documentElement.removeAttribute('data-co-color');
}
function setMyColor(c) {
  try { if (c) localStorage.setItem(coColorKey(), c); else localStorage.removeItem(coColorKey()); } catch (e) { /* متصفح مقفول */ }
  applyCoColor(); closeColorMenu();
  toast(c ? ('تم تغيير اللون إلى ' + (CO_COLOR_NAMES[c] || c)) : 'تم الرجوع إلى لون الشركة');
}
let coColorDocHandler = null;
function closeColorMenu() {
  const m = document.getElementById('coColorMenu'); if (m) m.remove();
  if (coColorDocHandler) { document.removeEventListener('click', coColorDocHandler); coColorDocHandler = null; }
}
function openColorMenu(btn) {
  closeColorMenu();
  const cur = effectiveColor(), mine = myColorPref();
  const box = document.createElement('div');
  box.id = 'coColorMenu';
  box.className = 'co-color-menu';
  box.innerHTML = `<div class="ccm-title">لون الواجهة</div>
    ${['teal', 'gold', 'navy'].map((c) => `<button type="button" class="ccm-row ${cur === c ? 'on' : ''}" onclick="setMyColor('${c}')"><span class="ccm-sw sw-${c}"></span>${CO_COLOR_NAMES[c]}${(state.me && state.me.company_color === c) ? ' <small>(لون الشركة)</small>' : ''}</button>`).join('')}
    <button type="button" class="ccm-row ${mine ? '' : 'on'}" onclick="setMyColor('')"><span class="ccm-sw sw-def"></span>لون الشركة الافتراضي</button>`;
  document.body.appendChild(box);
  const r = btn.getBoundingClientRect();
  box.style.top = (r.bottom + 6) + 'px';
  box.style.left = Math.max(8, r.left - 120) + 'px';
  // مستمع واحد بيتشال مع القائمة — من غير ما يفضل معلّق ويقفل القائمة الجديدة على طول
  coColorDocHandler = function (ev) {
    const b = document.getElementById('coColorMenu');
    if (!b) { closeColorMenu(); return; }
    if (!b.contains(ev.target) && !(btn && btn.contains(ev.target))) closeColorMenu();
  };
  setTimeout(() => { if (coColorDocHandler) document.addEventListener('click', coColorDocHandler); }, 0);
}
window.openColorMenu = openColorMenu; window.setMyColor = setMyColor; window.applyCoColor = applyCoColor;

function shellClassic(pageKey, contentHtml) {
  return `
    <header class="top">
      <button type="button" class="menu-btn" aria-label="القائمة" onclick="toggleMenu()">☰</button>
      <a class="brand" href="#/${homeKey()}"><img src="/logo.svg" alt="" width="34" height="34"><span class="brand-txt"><h1>${PRODUCT_NAME}</h1><small class="brand-en">Sanad Finance</small></span></a>

      ${(state.me.companies && state.me.companies.length > 1) ? `<select class="company co-switch" title="تبديل الشركة" onchange="switchCompany(this.value)">${state.me.companies.map((c) => `<option value="${c.id}" ${String(c.id) === String(state.me.company_id) ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>` : `<span class="company">${state.settings && state.settings.company_logo ? `<img class="co-logo" src="${esc(state.settings.company_logo)}" alt="">` : ''}${esc(state.settings.company_name || '')}</span>`}
      ${state.me.owner_mode ? `<span class="owner-badge" style="display:inline-flex;align-items:center;gap:6px;background:#fef3c7;color:#92400e;border:1px solid #f59e0b;border-radius:8px;padding:4px 8px;font-size:12px;font-weight:700">داخل كشركة ${esc(state.me.owner_mode.company_name || '')} <button type="button" class="sm" onclick="leaveCompany()">رجوع لحساب المالك</button></span>` : ''}
      <span class="spacer"></span>
      ${state.me.role !== 'platform' ? '<button type="button" class="ghost sm" onclick="openSystemApps()" title="شاشات النظام" aria-label="شاشات النظام">▦</button>' : ''}
      ${trialChipHtml()}<span class="ver-chip" id="verChip" title="نسخة التطبيق">${verChipHtml()}</span>
      <button type="button" class="ghost sm color-btn" onclick="openColorMenu(this)" title="لون الواجهة" aria-label="لون الواجهة"><span class="color-dot"></span></button>
      <button type="button" class="ghost sm lang-btn" onclick="toggleLang()" title="تغيير لغة الواجهة"><span data-no-i18n>${(window.I18N && I18N.lang === 'en') ? 'عربي' : 'EN'}</span></button>
      <button type="button" class="ghost sm refresh-btn" onclick="forceFreshApp()" title="تحديث التطبيق ومسح الكاش">⟳ <span class="rb-txt">تحديث</span></button>
      <a class="bell" id="topBell" href="#/leaves" style="display:none" title="طلبات إجازة بانتظار الموافقة">🔔<span class="nbadge" id="topNbl"></span></a>
      <a class="bell" id="retBell" href="#/acc_returns" style="display:none" title="مردودات بانتظار قيد الاستحقاق">🔔<span class="nbadge" id="topNbr"></span></a>
      <span class="who">${esc(state.me.username)} (${{ admin: 'مدير', hr: 'موارد بشرية', employee: 'موظف', accountant: 'محاسب', sales: 'مبيعات', storekeeper: 'أمين مخزن', platform: 'مالك المنصة' }[state.me.role]})</span>
      <button class="ghost sm" onclick="logout()">خروج</button>
    </header>
    <div class="menu-overlay" onclick="setLayout('classic',true);closeMenuIfSmall()"></div>
    <div class="layout">
      <nav class="side"><div class="side-head"><b>القائمة</b>${uiToggle()}</div><div class="side-scroll">${navHtml(pageKey, true)}</div></nav>
      <main>${contentHtml}<footer class="credit">${PRODUCT_NAME}<br><small id="verStamp">${VER_STAMP.stamp}</small></footer></main>
    </div>`;
}

function shell(pageKey, contentHtml) {
  // v578: التخطيط الكلاسيكي (قايمة على اليمين) هو الأساس — وأودو بس لشاشات النظام وصفحات الأقسام
  if (state.layout !== 'odoo') return shellClassic(pageKey, contentHtml);
  const od = odooNav(pageKey);
  return `
    <header class="top od-top">
      <button type="button" class="menu-btn" aria-label="القائمة" onclick="toggleMenu()">☰</button>
      <a class="brand" href="#/${homeKey()}"><img src="/logo.svg" alt="" width="34" height="34"><span class="brand-txt"><h1>${PRODUCT_NAME}</h1><small class="brand-en">Sanad Finance</small></span></a>
      ${uiToggle()}<a class="od-grid-btn" href="#/od_apps" onclick="event.preventDefault();openSystemApps()" title="شاشات النظام" aria-label="شاشات النظام"><svg viewBox="0 0 16 16"><rect x="1" y="1" width="4" height="4" rx="1"/><rect x="6" y="1" width="4" height="4" rx="1"/><rect x="11" y="1" width="4" height="4" rx="1"/><rect x="1" y="6" width="4" height="4" rx="1"/><rect x="6" y="6" width="4" height="4" rx="1"/><rect x="11" y="6" width="4" height="4" rx="1"/><rect x="1" y="11" width="4" height="4" rx="1"/><rect x="6" y="11" width="4" height="4" rx="1"/><rect x="11" y="11" width="4" height="4" rx="1"/></svg></a>
      <div class="od-strip tabs"><button type="button" class="od-arrow back" aria-label="السابق">›</button><nav class="od-tabs">${od.tabs}</nav><button type="button" class="od-arrow fwd" aria-label="أقسام تانية">‹</button></div>
      <span class="spacer"></span>
      ${trialChipHtml()}<span class="ver-chip" id="verChip" title="نسخة التطبيق">${verChipHtml()}</span>
      <button type="button" class="ghost sm color-btn" onclick="openColorMenu(this)" title="لون الواجهة" aria-label="لون الواجهة"><span class="color-dot"></span></button>
      <button type="button" class="ghost sm lang-btn" onclick="toggleLang()" title="تغيير لغة الواجهة"><span data-no-i18n>${(window.I18N && I18N.lang === 'en') ? 'عربي' : 'EN'}</span></button>
      <button type="button" class="ghost sm refresh-btn" onclick="forceFreshApp()" title="تحديث التطبيق ومسح الكاش">⟳ <span class="rb-txt">تحديث</span></button>
      <a class="bell" id="topBell" href="#/leaves" style="display:none" title="طلبات إجازة بانتظار الموافقة">🔔<span class="nbadge" id="topNbl"></span></a>
      <a class="bell" id="retBell" href="#/acc_returns" style="display:none" title="مردودات بانتظار قيد الاستحقاق">🔔<span class="nbadge" id="topNbr"></span></a>
      <span class="who">${esc(state.me.username)} (${{ admin: 'مدير', hr: 'موارد بشرية', employee: 'موظف', accountant: 'محاسب', sales: 'مبيعات', storekeeper: 'أمين مخزن', platform: 'مالك المنصة' }[state.me.role]})</span>
      <button class="ghost sm" onclick="logout()">خروج</button>
    </header>
    ${od.menu ? `<div class="od-strip menu"><button type="button" class="od-arrow back" aria-label="السابق">›</button><div class="od-menubar">${od.menu}</div><button type="button" class="od-arrow fwd" aria-label="عناصر تانية">‹</button></div>` : ''}
    <div class="menu-overlay" onclick="setLayout('classic',true);closeMenuIfSmall()"></div>
    <div class="layout od-layout">
      <nav class="side"><div class="side-head"><b>القائمة</b>${uiToggle()}</div><div class="side-scroll">${navHtml(pageKey, true)}</div></nav>
      <main>${od.page ? `<div class="od-crumb">${esc(od.app)} <span>›</span> <b>${esc(od.page)}</b></div>` : ''}${contentHtml}<footer class="credit">${PRODUCT_NAME}<br><small id="verStamp">${VER_STAMP.stamp}</small></footer></main>
    </div>`;
}

// ختم النسخة بيقرا البناء المنشور فعليًا (كوميت + وقت النشر) من build.json، بدل رقم ثابت
// عشان أيمن يشوف بنفسه إن النسخة الجديدة نزلت بعد أي نشر
function buildStampText(b) {
  const c = String((b && b.commit) || '').trim();
  let d = '';
  const en = !!(window.I18N && I18N.lang === 'en');
  const t = b && b.built_at ? new Date(b.built_at) : null;
  if (t && !isNaN(t.getTime())) {
    try { d = t.toLocaleString(en ? 'en-GB-u-nu-latn' : 'ar-EG-u-nu-latn', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: en, timeZone: 'Africa/Cairo' }); } catch (e) { d = t.toISOString().slice(0, 16).replace('T', ' '); }
  }
  if (en) d = d.replace(/\s*م$/, ' PM').replace(/\s*ص$/, ' AM');
  return { chip: APP_VERSION, hash: c, stamp: en ? ('Version ' + APP_VERSION + (c ? ' · ' + c : '') + (d ? ' · Deployed ' + d : '')) : ('نسخة ' + APP_VERSION + (c ? ' · ' + c : '') + (d ? ' · اتنشرت ' + d : '')) };
}
function applyVersionStamp() {
  const el = document.getElementById('verStamp'); if (el) el.textContent = VER_STAMP.stamp;
  const ch = document.getElementById('verChip'); if (ch) ch.innerHTML = verChipHtml();
}
async function syncVersionStamp() {
  try {
    const r = await fetch('/build.json?_=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) return;
    const b = await r.json();
    VER_STAMP = buildStampText(b);
    applyVersionStamp();
  } catch (e) {}
}
try { syncVersionStamp(); } catch (e) {}

// التجربة خلصت: سطر صغير في الهيدر بس — مفيش بانر ولا بلوك ملاحظات
function trialChipHtml() {
  const t = state.me && state.me.trial;
  if (!t || !t.ended) return '';
  return '<span class="trial-chip" title="التجربة خلصت">التجربة خلصت</span>';
}

// v780: صفحات التقارير العريضة تتطبع A4 عرضي، وباقي الشاشات تفضل طولي زي ما هي
// v785: كل تقرير فيه جدول عريض بيطبع A4 عرضي (كان فيه تقارير بتطبع طولي والأعمدة بتتزحم وتتقطع)
const PRINT_LANDSCAPE = ['acc_rep_aging', 'acc_rep_cbalances', 'acc_rep_sbalances', 'acc_cstatement', 'acc_sstatement', 'acc_cstatementd', 'acc_sstatementd', 'acc_trial', 'acc_rep_stockmove', 'acc_rep_itemcard', 'acc_rep_stockaging', 'acc_stock_aging', 'acc_rep_budget', 'acc_compare',
  'acc_rep_fx_real', 'acc_rep_fx_unreal', 'acc_rep_stockadj', 'acc_rep_returns', 'acc_rep_notes', 'acc_rep_purchases', 'acc_rep_preturns', 'acc_rep_pnotes', 'acc_rep_stocknotes', 'acc_rep_sinv', 'acc_rep_bankmove', 'acc_rep_bankstmt', 'acc_rep_bankbal', 'acc_chq_report', 'acc_ledger', 'acc_jvregister', 'acc_rep_profit', 'acc_rep_cashflow', 'acc_counts', 'acc_valuation', 'acc_fareg', 'acc_statement', 'acc_tstatement', 'acc_customrep', 'acc_vat', 'acc_wht'];
function applyPrintOrientation(pageKey) {
  let st = document.getElementById('printPageStyle');
  const want = PRINT_LANDSCAPE.indexOf(pageKey) >= 0;
  if (!want) { if (st) st.remove(); return; }
  if (!st) { st = document.createElement('style'); st.id = 'printPageStyle'; document.head.appendChild(st); }
  st.textContent = '@page{size:A4 landscape;margin:8mm}';
}
// v784: أي تقرير من غير ترويسة شركة/تاريخ بياخدها تلقائيًا (اسم الشركة + العنوان + التاريخ + العملة + وقت الطباعة)
const REPORT_KEYS = new Set(['acc_customrep','acc_rep_profit','acc_rep_aging','acc_cstatement','acc_cstatementd','acc_rep_cbalances','acc_sstatement','acc_sstatementd','acc_rep_sbalances','acc_rep_sinv','acc_rep_returns','acc_rep_notes','acc_rep_purchases','acc_rep_preturns','acc_rep_pnotes','acc_rep_stockmove','acc_rep_stocknotes','acc_rep_stockadj','acc_stock_aging','acc_rep_itemcard','acc_rep_fx_real','acc_rep_fx_unreal','acc_rep_bankmove','acc_rep_bankstmt','acc_rep_bankbal','acc_trial','acc_vat','acc_wht','acc_fs_position','acc_fs_income','acc_fs_cash','acc_fs_equity','acc_deferred','acc_prepaid','acc_accrued','acc_ledger','acc_jvregister','acc_chq_report','acc_tstatement','acc_statement','acc_counts','acc_valuation','acc_fareg','acc_budget','acc_compare','acc_rep_cashflow','acc_rep_budget']);
function ensureReportHead(pageKey) {
  if (!REPORT_KEYS.has(pageKey)) return;
  if (typeof repHead !== 'function') return;
  const host = document.querySelector('.print-area') || document.querySelector('.card');
  if (!host || host.querySelector('.rep-head')) return;
  const p = (typeof PAGES !== 'undefined' ? PAGES : []).find((x) => x[0] === pageKey);
  const title = p ? p[1] : '';
  const d = new Date().toLocaleDateString('en-GB');
  try { host.insertAdjacentHTML('afterbegin', repHead(title, 'كما في ' + d)); } catch (e) { /* مش مؤثر */ }
  // لو التقرير فيه عنوان داخلي مكرر بنفس عنوان الترويسة، نخفيه من الطباعة عشان ما يتكررش
  try {
    const rh = host.querySelector('.rep-head .rh-co');
    const co = ((rh ? rh.textContent : '') || (state.settings && state.settings.company_name) || '').trim();
    const dupe = (x) => {
      const t = x.textContent.trim();
      if (!t) return false;
      if (co && t === co) return true;                 // اسم الشركة مكتوب في الترويسة أصلًا
      return !!title && title.trim().startsWith(t.slice(0, 8)) && t.length >= 4; // عنوان التقرير مكرر
    };
    [...host.querySelectorAll('h1,h2,h3,h4,b,strong')].filter(dupe).forEach((x) => x.classList.add('no-print'));
  } catch (e) { /* مش مؤثر */ }
}
// ===== v795: شكل التقارير الجديد (شريط فلاتر واحد + سطر فلاتر + أرقام سالبة بين قوسين) =====
// الرجوع للشكل القديم بأمر واحد من غير نشر: زوّد ?rlegacy=1 على الرابط (أو جوه الهاش)
const repLegacyUI = () => {
  try {
    const h = String(location.hash || ''), q = String(location.search || '');
    return /[?&]rlegacy=1(?:&|$)/.test(h) || /[?&]rlegacy=1(?:&|$)/.test(q);
  } catch (e) { return false; }
};
function repPolish() {
  if (repLegacyUI()) return;
  // سطر رمادي واحد بالفترة والفلاتر تحت عنوان التقرير
  const txt = state.__repFilterText;
  if (txt) {
    const head = document.querySelector('.rep-head');
    if (head && !head.querySelector('.rep-filters')) {
      const a = head.querySelector('.rh-sub') || head.querySelector('.rh-title');
      if (a) a.insertAdjacentHTML('afterend', `<p class="rep-filters">${txt}</p>`);
    } else if (!head) {
      const card = document.querySelector('.card') || document.querySelector('.print-area');
      const h2 = card ? [...card.querySelectorAll('h1,h2')].find((x) => !x.closest('.print-area')) : null;
      if (h2 && !card.querySelector('.rep-filters')) h2.insertAdjacentHTML('afterend', `<p class="rep-filters">${txt}</p>`);
    }
    state.__repFilterText = '';
  }
  // الأرقام السالبة: (1,234.00) بالأحمر بدل -1,234.00
  document.querySelectorAll('.print-area td.num, .card td.num').forEach((td) => {
    if (td.children.length) return;
    const t = (td.textContent || '').trim();
    if (/^-\d[\d,]*(\.\d+)?$/.test(t)) { td.textContent = '(' + t.slice(1) + ')'; td.classList.add('neg'); }
  });
}
// v847: سلسلة الإجماليات في كل المستندات — قبل الضريبة / الضريبة / بعد الضريبة / خصم وإضافة (−) / المستحق
function docTotalsHtml(o) {
  const n2 = (x) => { const s = Number(x || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); return s.startsWith('-') ? '\u200E' + s : s; };
  const gross = Math.round(((Number(o.sub) || 0) + (Number(o.vat) || 0)) * 100) / 100;
  const rows = [
    ['الإجمالي قبل الضريبة', n2(o.sub), ''],
    ['الضريبة', n2(o.vat), ''],
    ['الإجمالي بعد الضريبة', n2(gross), 'strong'],
  ];
  if (Number(o.trn)) rows.push(['مصاريف نقل', n2(o.trn), '']);
  if (Number(o.wht)) rows.push(['خصم وإضافة (−)', n2(o.wht), 'minus']);
  rows.push(['المستحق', n2(o.grand), 'net']);
  return '<table class="grid doc-totals"><tbody>' + rows.map(([k, v, cls]) => '<tr' + (cls ? ' class="' + cls + '"' : '') + '><td>' + k + '</td><td class="num">' + v + '</td></tr>').join('') + '</tbody></table>' + (o.note ? '<p class="muted doc-totals-note">' + o.note + '</p>' : '');
}
// v846: قبل الحفظ — البند الفاضي بيتشال لوحده، والبند اللي ليه صنف وكميته صفر بيتعلم ورسالة واضحة
function docLinesPrep(tableSel) {
  const t = document.querySelector(tableSel || 'table.doc-lines');
  if (!t) return { ok: true, count: 0 };
  const trs = [...t.querySelectorAll('tbody tr')].filter((tr) => !tr.classList.contains('li-assetrow'));
  let bad = null, n = 0;
  trs.forEach((tr) => {
    const itemEl = tr.querySelector('.li-item, .is-item, .wo-item, .rc-item');
    const itemId = itemEl ? String(itemEl.value || '') : '';
    const qtyEl = tr.querySelector('.li-qty, .is-qty, .wo-qty, .rc-qty');
    const qty = qtyEl ? Number(String(qtyEl.value).trim() || 0) : 0;
    const priceEl = tr.querySelector('.li-price, .rp');
    const price = priceEl ? Number(String(priceEl.value).trim() || 0) : 0;
    const descEl = tr.querySelector('.li-desc, .li-detail');
    const desc = descEl ? String(descEl.value || '').trim() : '';
    tr.classList.remove('line-bad');
    if (!itemId && !qty && !price && !desc) { tr.dataset.docEmpty = '1'; return; }
    delete tr.dataset.docEmpty;
    n++;
    if (itemId && !(qty > 0) && !bad) bad = { n, tr };
  });
  if (bad) {
    bad.tr.classList.add('line-bad');
    try { bad.tr.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) {}
    const q = bad.tr.querySelector('.li-qty, .is-qty, .wo-qty, .rc-qty');
    if (q) { try { q.focus(); } catch (e) {} }
    return { ok: false, msg: 'البند رقم ' + bad.n + ': اكتب الكمية' };
  }
  return { ok: true, count: n };
}
// v842: على الموبايل جدول بنود المستندات بيتحول لكروت — الدالة دي بتكتب اسم العمود على كل خلية
function docLinesLabel(root) {
  const tables = [];
  if (root && root.matches && root.matches('table.doc-lines')) tables.push(root);
  if (root && root.querySelectorAll) tables.push(...root.querySelectorAll('table.doc-lines'));
  if (!root) tables.push(...document.querySelectorAll('table.doc-lines'));
  tables.forEach((t) => {
    const ths = [...t.querySelectorAll('thead th')].map((th) => th.textContent.trim());
    if (!ths.length) return;
    t.querySelectorAll('tbody tr').forEach((tr) => {
      const cells = [...tr.children].filter((c) => c.tagName === 'TD');
      const spans = cells.reduce((a, c) => a + (Number(c.colSpan) || 1), 0);
      if (spans !== ths.length) { cells.forEach((c) => c.removeAttribute('data-label')); return; }
      let i = 0;
      cells.forEach((c) => {
        const span = Number(c.colSpan) || 1;
        const lbl = ths.slice(i, i + span).filter(Boolean).join(' / ');
        if (lbl) c.setAttribute('data-label', lbl); else c.removeAttribute('data-label');
        i += span;
      });
    });
  });
}
function render(pageKey, contentHtml) {
  if (__skelTimer) { clearTimeout(__skelTimer); __skelTimer = null; } // v1048: وصل رسم حقيقي — السبينر مش محتاج
  document.body.classList.remove('menu-open');
  try { applyPrintOrientation(pageKey); } catch (e) { /* مش مؤثر */ }
  document.body.classList.toggle('od-home', pageKey === 'acc_dash' && state.layout !== 'odoo');
  try { document.body.classList.toggle('rep-legacy', repLegacyUI()); } catch (e) { /* مش مؤثر */ }
  document.getElementById('app').innerHTML = shell(pageKey, contentHtml);
  try { syncNav(); } catch (e) {}
  try { ensureReportHead(pageKey); } catch (e) { /* مش مؤثر */ }
  try { repPolish(); } catch (e) { /* مش مؤثر */ }
  try { odStrips(); } catch (e) {}
  tidyUi();
  try { accPickAll(); } catch (e) {}
  refreshBadges();
  try { applyPermUI(); } catch (e) {}
  try { backupHealth(); } catch (e) {}
}

// كل جدول بيتزحلق جوه صندوقه بدل ما يتقطع على الموبايل، ولو فيه أعمدة مخفية بيظهر سطر "اسحب"
function fitTables(root) {
  const sc = root || document;
  sc.querySelectorAll('table.grid').forEach((t) => {
    if (t.closest('.table-wrap') || (t.parentElement && t.parentElement.classList.contains('table-wrap'))) return;
    const w = document.createElement('div');
    w.className = 'table-wrap tblwrap';
    t.parentNode.insertBefore(w, t);
    w.appendChild(t);
  });
  sc.querySelectorAll('.table-wrap').forEach((w) => {
    const wide = w.scrollWidth > w.clientWidth + 4;
    const near = [w.previousElementSibling, w.nextElementSibling].find((el) => el && el.classList && el.classList.contains('scroll-hint'));
    if (wide) {
      w.classList.add('is-wide');
      if (w.parentElement && !w.parentElement.classList.contains('tblframe')) {
        const f = document.createElement('div');
        f.className = 'tblframe';
        w.parentNode.insertBefore(f, w);
        f.appendChild(w);
      }
      if (!near) {
        const p = document.createElement('p');
        p.className = 'muted scroll-hint no-print auto-hint';
        p.textContent = '↔ اسحب الجدول يمين/شمال لرؤية باقي الأعمدة';
        w.parentNode.insertBefore(p, w.nextSibling);
      }
    } else {
      w.classList.remove('is-wide');
      if (near && near.classList.contains('auto-hint')) near.remove();
    }
  });
  // مسحة واحدة بس للتلميح في كل شاشة، مهما كان عدد الجداول العريضة
  const dupHints = [...sc.querySelectorAll('.scroll-hint.auto-hint')];
  dupHints.slice(1).forEach((h) => h.remove());
}
// أي شاشة فلاتر (من/إلى/عرض) بتاخد نمط واحد بدل مسافات كل شاشة
function fitFilters(root) {
  (root || document).querySelectorAll('.row.no-print').forEach((r) => {
    if (r.classList.contains('fbar') || r.classList.contains('docbar')) return;
    if (!r.querySelector('input[type="date"], input[type="month"], select')) return;
    r.classList.add('fbar');
  });
}
function tidyUi(root) {
  try { fitTables(root); } catch (e) { /* ignore */ }
  try { fitFilters(root); } catch (e) { /* ignore */ }
  try { stackTables(root); } catch (e) { /* ignore */ }
}
// على الموبايل كل صف جدول بيتحول لكارتة صغيرة (عنوان الحقل يمين والقيمة شمال)، فمفيش عمود بيتقطع
function stackTables(root) {
  const on = window.matchMedia('(max-width: 700px)').matches;
  (root || document).querySelectorAll('table.grid').forEach((t) => {
    if (!on) { t.classList.remove('stack'); return; }
    if (t.closest('.modal, .tb-print, .pd-report') || t.querySelector('tbody input, tbody select, tbody textarea')) { t.classList.remove('stack'); return; }
    const ths = [...t.querySelectorAll('thead th')].map((th) => th.textContent.trim());
    // v849: جداول الإجماليات من غير رأس (زي سلسلة الإجماليات) مبتتكسرش كروت
    if (!ths.length) { t.classList.remove('stack'); return; }
    t.classList.add('stack');
    t.querySelectorAll('tbody tr').forEach((tr) => {
      const cells = [...tr.children];
      const sum = cells.some((td) => Number(td.colSpan) > 1);
      tr.classList.toggle('stack-sum', sum);
      let ci = 0;
      cells.forEach((td) => {
        const cs = Math.max(1, Number(td.colSpan) || 1);
        if (cs > 1) td.removeAttribute('data-l'); else td.setAttribute('data-l', ths[ci] || '');
        ci += cs;
      });
    });
  });
}
try {
  let tidyQueued = false;
  const mo = new MutationObserver(() => {
    if (tidyQueued) return;
    tidyQueued = true;
    requestAnimationFrame(() => { tidyQueued = false; tidyUi(document); });
  });
  mo.observe(document.body, { childList: true, subtree: true });
  window.addEventListener('resize', () => tidyUi(document));
} catch (e) { /* ignore */ }
// عدّاد طلبات الإجازة المعلّقة: في القايمة وعلى الجرس (للمدير والموارد البشرية بس)
async function refreshBadges() {
  // عدّاد المردودات البانتظار لقيد الاستحقاق (للمحاسب والمدير)
  const rn = document.getElementById('nbr'), rbell = document.getElementById('retBell');
  if ((rn || rbell) && ['admin', 'accountant'].includes(state.me.role)) {
    try {
      const pd = await api('/api/acc/returns/pending');
      const n = (pd.notes || []).filter((x) => !x.return_id).length + (pd.returns || []).filter((x) => x.status === 'draft').length;
      if (rn) { rn.textContent = n > 9 ? '9+' : n; rn.style.display = n ? '' : 'none'; }
      if (rbell) { rbell.style.display = n ? '' : 'none'; const b = document.getElementById('topNbr'); if (b) b.textContent = n > 9 ? '9+' : n; }
    } catch { }
  }
  const el = document.getElementById('nbl'), bell = document.getElementById('topBell');
  if (!el && !bell) return;
  if (!['admin', 'hr'].includes(state.me.role)) return;
  try {
    const n = (await api('/api/leaves')).filter((l) => l.status === 'pending').length;
    if (el) { el.textContent = n > 9 ? '9+' : n; el.style.display = n ? '' : 'none'; }
    if (bell) { bell.style.display = n ? '' : 'none'; const b = document.getElementById('topNbl'); if (b) b.textContent = n > 9 ? '9+' : n; }
  } catch { }
}

async function logout() {
  try { sessionStorage.removeItem('lastRoute'); } catch (e) { /* ignore */ }
  await api('/api/logout', 'POST');
  location.hash = '';
  location.reload();
}

// شاشة الدخول
function renderLogin() {
  document.getElementById('app').innerHTML = `
    <div class="login-wrap"><div class="login-card">
      <img class="login-logo" src="/logo.svg" alt="" width="72" height="72">
      <h1>${PRODUCT_NAME}</h1>
      <p class="brand-en-login">Sanad Finance</p>
      <p class="login-tagline">دقة . التزام . نظام.</p>
      <p>سجل دخولك للمتابعة</p>
      <form id="loginForm">
        <label class="f">اسم المستخدم<input name="username" required autocomplete="username"></label>
        <label class="f">كلمة المرور<input name="password" type="password" required autocomplete="current-password"></label>
        <button type="submit">دخول</button>
      </form>
      <p class="muted" style="margin-top:12px">عميل جديد؟ <a href="#/signup" style="color:inherit;font-weight:700;text-decoration:underline"><b>تسجيل شركة جديدة</b></a></p>
      <p class="login-trial">التجربة شهرين مجانًا من يوم التسجيل، من غير كارت.</p>
      <p style="margin:12px 0 0;font-size:13px"><a href="/download.html" style="color:#0d5c63;font-weight:700;text-decoration:underline">حمّل التطبيق للأندرويد (APK)</a></p>
      
    </div></div>`;
  document.getElementById('loginForm').onsubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    try {
      const session = await api('/api/login', 'POST', { username: f.get('username'), password: f.get('password') });
      history.replaceState(null, '', '#/' + homeKey(session.role));
      location.reload();
    } catch (err) { toast(err.message, true); }
  };
}

// صفحة تسجيل شركة جديدة (عامة، من غير دخول) — الشركة بتتفتح على طول وتاخد تجربة ٦٠ يوم
function renderSignup() {
  document.getElementById('app').innerHTML = `
    <div class="login-wrap"><div class="login-card" style="max-width:540px">
      <img class="login-logo" src="/logo.svg" alt="" width="64" height="64">
      <h1>تسجيل شركة جديدة</h1>
      <p class="login-tagline">املأ البيانات وهنراجع طلبك ونفتحلك الحساب — تجربة مجانية من غير كارت.</p>
      <form id="signupForm">
        <p class="signup-step">١) نشاط الشركة — البرنامج هيفتح أقسام النشاط ده بس</p>
        <div class="act-pick">
          ${(typeof COMPANY_ACTIVITIES !== 'undefined' ? COMPANY_ACTIVITIES : []).map((a) => `<label class="act-opt"><input type="radio" name="activity" value="${a.id}" required><span><b>${esc(a.name)}</b><small>${esc(a.short)}</small></span></label>`).join('')}
        </div>
        <p class="signup-step">٢) بيانات الشركة</p>
        <label class="f">اسم الشركة<input name="company_name" required maxlength="80"></label>
        <label class="f">اسم المسؤول<input name="contact_name" required maxlength="60"></label>
        <label class="f">البريد الإلكتروني<input name="email" type="email" required maxlength="80" dir="ltr" autocomplete="email"></label>
        <label class="f">رقم الهاتف<input name="phone" required maxlength="20" dir="ltr" autocomplete="tel"></label>
        <label class="f">كلمة المرور (لأول مستخدم للشركة)<input name="password" type="password" required minlength="8" maxlength="72" autocomplete="new-password"></label>
        <button type="submit">ابدأ التجربة</button>
      </form>
      <p class="muted" style="margin-top:10px">هتستخدم البريد الإلكتروني ده وكلمة المرور اللي اخترتها للدخول.</p>
      <p class="login-by"><a href="#/">رجوع لتسجيل الدخول</a></p>
    </div></div>`;
  document.getElementById('signupForm').onsubmit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    try {
      await api('/api/signup', 'POST', f);
      document.getElementById('app').innerHTML = `<div class="login-wrap"><div class="login-card">
        <h1>شركتك اتفتحت</h1>
        <p>جارٍ فتح البرنامج...</p></div></div>`;
      location.hash = '#/';
      location.reload();
    } catch (err) { toast(err.message, true); }
  };
}

// التنقل
// الصفحة الافتراضية حسب الدور: المدير والمحاسب على النظرة المالية، الموارد البشرية على ملخص الحضور
function homeKey(r = (state.me && state.me.role) || 'admin') {
  const usual = r === 'hr' ? 'dashboard' : r === 'employee' ? 'checkin' : r === 'storekeeper' ? 'acc_notes' : r === 'sales' ? 'acc_sales' : r === 'platform' ? 'platform' : 'acc_dash';
  if (companyPageEnabled(usual)) return usual;
  const first = NAV.flatMap(([, , subs]) => subs.flatMap(([, keys]) => keys)).find((k) => k !== 'acc_getstarted' && companyPageEnabled(k) && screenAllowed(k) && PAGES.find(([key]) => key === k)?.[2].includes(r));
  return first || 'company_home';
}
// فتح شاشات النظام من الزر فقط. الحالة مؤقتة ولا تنتقل عند التحديث.
let appsRequested = false;
function openSystemApps() {
  if (location.hash === '#/od_apps') return;
  appsRequested = true;
  location.hash = '#/od_apps';
}
// v1046: مؤشر تحميل — الشاشات اللي بتاخد وقت كانت تبان كأنها معلّقة (صفحة فاضية 5–15 ثانية)
let __loadTimer = null;
// v1048: أي تنقل لازم يبان في الحال — لو الشاشة اتأخرت أكتر من 250ms بنعرض سبينر بدل ما الشاشة القديمة تفضل معروضة مع عنوان جديد
let __skelTimer = null, __skelShown = false;
function showNavSkeleton(key) {
  if (__skelTimer) { clearTimeout(__skelTimer); __skelTimer = null; }
  __skelTimer = setTimeout(() => {
    __skelTimer = null; __skelShown = true;
    try {
      if (!document.getElementById('appload-spin')) {
        const st = document.createElement('style'); st.id = 'appload-spin';
        st.textContent = '@keyframes apploadspin{to{transform:rotate(360deg)}}';
        document.head.appendChild(st);
      }
      render(key, '<div class="card" style="text-align:center;padding:30px 12px"><div style="width:26px;height:26px;margin:0 auto 10px;border:3px solid #cfeeea;border-top-color:#0d5c63;border-radius:50%;animation:apploadspin .8s linear infinite"></div><p class="muted" style="margin:0">بيتم فتح الشاشة…</p></div>');
    } catch (e) { /* مش مؤثر */ }
  }, 250);
}
function showLoading() {
  if (document.getElementById('app-loading')) return;
  const d = document.createElement('div');
  d.id = 'app-loading';
  d.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:9998;height:3px;background:linear-gradient(90deg,#0d5c63 0%,#7fc8c0 50%,#0d5c63 100%);background-size:200% 100%;animation:appload 1.1s linear infinite';
  document.body.appendChild(d);
  const b = document.createElement('div');
  b.id = 'app-loading-msg';
  b.style.cssText = 'position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:9998;background:#0d5c63;color:#fff;padding:6px 14px;border-radius:20px;font-size:12.5px;font-weight:600;box-shadow:0 2px 10px rgba(0,0,0,.15)';
  b.textContent = 'بيتم التحميل…';
  document.body.appendChild(b);
  if (!document.getElementById('appload-style')) {
    const st = document.createElement('style'); st.id = 'appload-style';
    st.textContent = '@keyframes appload{from{background-position:0 0}to{background-position:200% 0}}';
    document.head.appendChild(st);
  }
}
function hideLoading() {
  if (__loadTimer) { clearTimeout(__loadTimer); __loadTimer = null; }
  const a = document.getElementById('app-loading'); if (a) a.remove();
  const b = document.getElementById('app-loading-msg'); if (b) b.remove();
}

async function router() {
  document.querySelectorAll('.modal-bg').forEach((m) => m.remove()); // إغلاق أي نافذة مفتوحة عند التنقل
  const startHash = location.hash; // v1044: حماية دورة التنقل — الشاشة الأخيرة هي اللي تظهر
  __skelShown = false; // v1048
  const rawKey = location.hash.replace('#/', '').split('?')[0];
  const allowApps = rawKey === 'od_apps' && appsRequested;
  appsRequested = false;
  document.body.classList.remove('site-mode');
  try {
    if (!state.me) {
      state.me = await api('/api/me');
      try { applyCoColor(); } catch (e) { /* لون الشركة اختياري */ }
      state.perms = state.me.perms || {};
    } else if (state.me.company_id) {
      try { state.me.enabled_sections = (await api('/api/me/sections')).enabled_sections; } catch (_) { /* keep the last known sections */ }
    }
    if (!state.settings.company_name) { try { state.settings = await api('/api/settings'); } catch (e) {} }
    state.layout = 'classic';
    const key = rawKey || homeKey();
    // v833: إيميل مش مؤكد → شاشة الكود بس
    if (state.me && state.me.code_required !== false && state.me.company_id && Number(state.me.email_verified) === 0 && key !== 'verify') { location.hash = '#/verify'; return router(); }
    if (key === 'verify') { await VIEWS.verify(); return; }
    if (!rawKey) { try { history.replaceState(null, '', '#/' + key); } catch (e) {} }
    if (rawKey === 'signup' || rawKey === 'login' || (rawKey === 'od_apps' && !allowApps)) {
      history.replaceState(null, '', '#/' + homeKey());
      return router();
    }
    if (state.me.role === 'platform' && key !== 'platform' && key !== 'platform_old' && key !== 'platform_preview' && key !== 'account') { location.hash = '#/platform'; return; }
    // v905: أول دخول لشركة لسه مختارتش نشاطها → شاشة النشاط الأول (المدير بس)
    if (state.me.company_id && !state.me.is_platform && state.me.role === 'admin' && !state.me.activity && key !== 'acc_activity') { history.replaceState(null, '', '#/acc_activity'); return router(); }
    const secI = secIdxOf(key);
    if (secI >= 0) {
      if (!companySectionEnabled(COMPANY_NAV_SECTIONS.get(secI))) return companyPageUnavailable(key);
      const g = navGroups().find((g) => g.index === secI);
      if (!g) { location.hash = '#/' + homeKey(); return; }
      // v587: بلاطة القسم في الواجهة الجديدة بتفتح أول شاشة جوه القسم على طول،
      // بدل صفحة فاضية «اختر الشاشة التي تريدها من القائمة» (وزرار «الرئيسية» بقى يفتح الداشبورد)
      const first = g.flat[0];
      if (first) { location.hash = '#/' + first; return; }
      document.body.classList.remove('menu-open');
      render(key, secEmptyHtml(g.t));
      return;
    }
    if (key === 'company_home') return render(key, '<div class="card"><h2>لا يوجد أقسام متاحة لهذا الحساب</h2></div>');
    if (planNeedOf(key)) return render(key, planLockHtml(key));
    if (!companyPageEnabled(key)) return companyPageUnavailable(key);
    if (!screenAllowed(key)) return companyPageUnavailable(key);
    const page = PAGES.find(([k]) => k === key) || PAGES.find(([k]) => k === homeKey());
    if (!page) return companyPageUnavailable(key);
    if (!page[2].includes(state.me.role)) { const dest = homeKey(); if (dest !== key) { location.hash = '#/' + dest; return; } return companyPageUnavailable(key); }
    if (state.me.employee_id && state.geoOn === undefined) { try { state.geoOn = (await api('/api/checkin/status')).allowed; } catch { state.geoOn = false; } }
    __skelShown = false;
    showNavSkeleton(key);
    __loadTimer = setTimeout(showLoading, 350);
    try { await VIEWS[page[0]](); } finally { hideLoading(); if (__skelTimer) { clearTimeout(__skelTimer); __skelTimer = null; } }
    // v1044: لو المستخدم فتح شاشة تانية والشاشة دي كانت لسه بتحمّل، رسمها المتأخر بيغطي على الجديدة —
    // بنعيد الرسم للشاشة اللي الـhash واقف عليها دلوقتي عشان اللي بيظهر يطابق العنوان دايمًا
    if (location.hash !== startHash) return router();
    // كل انتقال بين الشاشات بيتأكد إن النسخة اللي شغالة هي المنشورة فعلاً (لو المتصفح ماسك نسخة قديمة من الكاش)
    try { checkAppVersion(); } catch (e) { /* offline */ }
  } catch (e) {
    if (e.message === 'غير متاح لهذه الشركة') return companyPageUnavailable(rawKey);
    if (String(e.message).includes('سجل الدخول')) {
      state.me = null;
      // الزائر الغير مسجل: الموقع التعريفي على الجذر، قسم التسجيل على #/signup، وشاشة الدخول على #/login
      if (rawKey === 'signup') { renderSite({ focus: 'signup' }); return; }
      if (rawKey === 'login') { renderLogin(); return; }
      renderSite(); return;
    }
    else toast(e.message, true);
    if (__skelShown) { __skelShown = false; try { render(rawKey || homeKey(), '<div class="card"><h2>تعذّر فتح الشاشة</h2><p class="muted">حصل خطأ وإحنا بنفتح الشاشة دي. جرّب تحدّث الصفحة، ولو اتكرر ابعت الرسالة للمسؤول.</p></div>'); } catch (e2) { /* مش مؤثر */ } }
  }
}

const VIEWS = {}; // تُملأ من ملفات الصفحات

window.addEventListener('hashchange', router);
// v1035: بنفتكر الشاشة اللي المستخدم عليها — التطبيق لما بيعمل reload أو بيرجع من الخلفية على الرئيسية
// (تحديث نسخة، service worker جديد، فتح الـPWA من جديد) كان بيرجّعه للداشبورد ويضيّع الشاشة اللي فتحها
function rememberRoute() {
  try {
    const h = String(location.hash || '');
    if (/^#\/[a-z0-9_]+/i.test(h)) sessionStorage.setItem('lastRoute', h);
  } catch (e) { /* private mode */ }
}
function restoreRoute() {
  try {
    if (location.hash && location.hash !== '#/' && location.hash !== '#') return;
    const last = sessionStorage.getItem('lastRoute');
    if (!last || !/^#\/[a-z0-9_]+/i.test(last)) return;
    if (/^#\/(login|signup|verify|acc_dash|platform)/i.test(last)) return;
    history.replaceState(null, '', last);
  } catch (e) { /* private mode */ }
}
window.addEventListener('hashchange', rememberRoute);
// v842: مراقبة خفيفة — أي صف بنود بيتضاف بعد الرسم بياخد عنوانه فورًا
try {
  let t = null;
  new MutationObserver(() => { clearTimeout(t); t = setTimeout(() => { try { docLinesLabel(); } catch (e) {} }, 60); })
    .observe(document.body, { childList: true, subtree: true });
} catch (e) { /* المتصفحات القديمة */ }
// فحص النسخة: لو السيرفر عليه نسخة أحدث من اللي ظاهرة قدامك، التطبيق بيحدّث نفسه (بيمسح الكاش ويعيد التحميل)، ولو ما نفعش بيظهر شريط "نسخة جديدة - تحديث"
async function forceFreshApp() {
  try { rememberRoute(); } catch (e) { /* ignore */ }
  try { const rs = await navigator.serviceWorker.getRegistrations(); for (const r of rs) await r.unregister(); } catch (e) { /* ignore */ }
  try { for (const k of await caches.keys()) await caches.delete(k); } catch (e) { /* ignore */ }
  location.reload();
}
// v685: رقم النسخة بيتقارن رقميًا مع نسخة السيرفر نفسها (build.json)، والشريط بيظهر بس لو السيرفر أحدث فعلًا
const verNum = (v) => Number(String(v || '').replace(/[^0-9]/g, '')) || 0;
async function serverVersion() {
  // build.json هو مصدر الحقيقة: بيتكتب وقت النشر وفي نفس الملف رقم نسخة الواجهة
  try {
    const j = await (await fetch('/build.json?t=' + Date.now(), { cache: 'no-store' })).json();
    if (j && /^v\d+$/.test(String(j.version || ''))) return String(j.version);
  } catch (e) { /* offline أو نسخة قديمة من غير الرقم */ }
  try {
    const t = await (await fetch('/core.js?t=' + Date.now(), { cache: 'no-store' })).text();
    const m = t.match(/APP_VERSION = '(v\d+)'/);
    if (m) return m[1];
  } catch (e) { /* offline */ }
  try {
    const t = await (await fetch('/sw.js?t=' + Date.now(), { cache: 'no-store' })).text();
    const m = t.match(/CACHE = 'hr-osol-(v\d+)'/);
    if (m) return m[1];
  } catch (e) { /* offline */ }
  return '';
}
async function checkAppVersion() {
  try {
    const sv = await serverVersion();
    // مفيش نسخة معروفة، أو النسخة اللي شغالة قدامك هي نفسها/أحدث: مفيش شريط
    if (!sv || verNum(sv) <= verNum(APP_VERSION)) { const b = document.getElementById('updBar'); if (b) b.remove(); return; }
    const key = 'upd_' + sv;
    if (!sessionStorage.getItem(key)) { sessionStorage.setItem(key, '1'); return forceFreshApp(); }
    if (!document.getElementById('updBar')) {
      const d = document.createElement('div');
      d.id = 'updBar';
      d.style.cssText = 'position:fixed;bottom:0;left:0;right:0;z-index:99999;background:#0d5c63;color:#fff;padding:12px;text-align:center;font-weight:700';
      d.innerHTML = 'نسخة جديدة (' + sv + ') - <button style="margin-inline-start:8px;padding:6px 14px;border-radius:8px;border:0;font-weight:700" onclick="forceFreshApp()">تحديث</button>';
      document.body.appendChild(d);
    }
  } catch (e) { /* offline */ }
}
window.addEventListener('load', async () => {
  if ('serviceWorker' in navigator) {
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).then((reg) => {
      reg.update().catch(() => {});
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { reg.update().catch(() => {}); checkAppVersion(); } });
      setInterval(() => reg.update().catch(() => {}), 5 * 60 * 1000);
    }).catch(() => {});
    // نسخة جديدة اشتغلت: حدّث الصفحة مرة واحدة عشان تظهر التعديلات الجديدة
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController && !reloaded) { reloaded = true; location.reload(); } });
  }
  checkAppVersion();
  setInterval(checkAppVersion, 3 * 60 * 1000);
  restoreRoute();
  rememberRoute();
  router();
});

// يعيد الطلب بعد تأكيد المستخدم لو السيرفر طلب تأكيد (سعر صفر / تكلفة صفر)
async function apiAck(path, method, body) {
  const ack = [];
  for (let i = 0; i < 5; i++) {
    try { return await api(path, method, { ...body, ack }); }
    catch (e) { if (!e.ack || ack.includes(e.ack)) throw e; if (!await appConfirm(e.message)) { const c = new Error('اتلغى الحفظ'); c.cancelled = true; throw c; } ack.push(e.ack); }
  }
}

// ───────── منتقي حسابات قابل للبحث (v261): بي filtr بالاسم أو الكود، والكود ظاهر زي ما هو ─────────
const accNorm = (s) => String(s || '')
  .replace(/[\u064B-\u0652\u0670\u0640\u06D6-\u06ED]/g, '')
  .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
  .toLowerCase().replace(/\s+/g, ' ').trim();
const accStem = (w) => (w.length > 2 && w.slice(0, 2) === 'ال') ? w.slice(2) : w;
const accPrep = (s) => accNorm(s).split(' ').filter(Boolean).map(accStem).join(' ');
const accWords = (s) => accPrep(s).split(' ').filter(Boolean);
// مطابقة أخف (بتشتغل بس لو مفيش نتيجة بالمطابقة العادية): جمع + حروف العلة الضعيفة
const accLoose = (s) => accPrep(s).split(' ').filter(Boolean).map((x) => {
  let y = x;
  if (y.length > 4 && (y.slice(-2) === 'ين' || y.slice(-2) === 'ون')) y = y.slice(0, -2);
  return y.replace(/[يى]/g, '').replace(/ه$/, '').replace(/و/g, '');
}).filter(Boolean).join(' ');
const ACC_GROUP_LBL = { 1: 'أصول', 2: 'التزامات', 3: 'حقوق ملكية', 4: 'إيرادات', 5: 'مصروفات', 6: 'مصروفات', 7: 'مصروفات', 8: 'مصروفات', 9: 'أخرى' };
const accParse = (txt) => {
  const t = String(txt || '').trim();
  const m = /^(\d{2,})\s*[-–—:]?\s*(.*)$/.exec(t);
  return m ? { code: m[1], name: m[2] || '' } : { code: '', name: t };
};
// ترتيب: اسم بيبدأ بالكلمة المكتوبة الأول، بعدين الاسم فيه الكلمة، بعدين الكود
const accPickScore = (name, code, q) => {
  const nw = accWords(name), nprep = accPrep(name), q0 = q[0];
  if (code && q.length === 1 && accNorm(code) === q0) return 6;
  if (nw.length && nw[0].startsWith(q0)) return 5;
  if (nw.some((w) => w.startsWith(q0))) return 4;
  if (nprep.includes(q0)) return 3;
  if (code && accNorm(code).startsWith(q0)) return 2;
  return 1;
};
function accPickFilter(list, query) {
  const q = accWords(query);
  if (!q.length) return list.slice();
  const strict = list.filter((it) => {
    const hay = accPrep(it.name) + ' ' + accNorm(it.code);
    return q.every((w) => hay.includes(w));
  });
  let out = strict;
  if (!out.length) {
    const lq = accLoose(query).split(' ').filter(Boolean);
    if (lq.length) {
      out = list.filter((it) => {
        const hay = accLoose(it.name) + ' ' + accNorm(it.code);
        return lq.every((w) => hay.includes(w));
      });
    }
  }
  return out.sort((a, b) => (accPickScore(b.name, b.code, q) - accPickScore(a.name, a.code, q)) || String(a.code).localeCompare(String(b.code)));
}

function accPickIsAccount(sel) {
  if (!sel || sel.dataset.accpick === '1' || sel.multiple) return false;
  if (sel.closest('.accpick')) return false;
  const opts = [...sel.options].filter((o) => o.value !== '');
  if (!opts.length) return false;
  const hits = opts.filter((o) => /^\s*\d{2,}\s*[-–—:]/.test(o.textContent)).length;
  return hits >= Math.ceil(opts.length * 0.6);
}

function accPickBuild(sel) {
  sel.dataset.accpick = '1';
  const wrap = document.createElement('span');
  wrap.className = 'accpick';
  wrap.style.cssText = 'position:relative;display:block;width:100%';
  sel.parentNode.insertBefore(wrap, sel);
  wrap.appendChild(sel);
  sel.style.display = 'none';
  if (sel.required) { sel.required = false; sel.dataset.wasrequired = '1'; }
  const inp = document.createElement('input');
  inp.type = 'text';
  inp.className = 'accpick-in';
  inp.autocomplete = 'off';
  inp.placeholder = 'اكتب اسم الحساب أو الكود…';
  inp.style.cssText = 'width:100%;padding-inline-start:22px';
  if (sel.dataset.wasrequired === '1') inp.required = true;
  if (sel.disabled) { inp.disabled = true; inp.placeholder = '—'; }
  const pop = document.createElement('div');
  pop.className = 'accpick-pop';
  pop.style.cssText = 'display:none;position:absolute;z-index:9999;top:100%;right:0;left:0;background:#fff;border:1px solid #cfd8dc;border-radius:8px;max-height:300px;overflow:auto;box-shadow:0 8px 22px rgba(0,0,0,.14);margin-top:2px';
  wrap.appendChild(inp);
  const car = document.createElement('span');
  car.className = 'accpick-car';
  car.textContent = '▾';
  car.style.cssText = 'position:absolute;inset-inline-start:9px;top:50%;transform:translateY(-50%);pointer-events:none;font-size:11px;color:#607d8b;line-height:1';
  wrap.appendChild(car);
  wrap.appendChild(pop);
  const st = { items: [], active: -1 };
  const selText = () => { const o = sel.options[sel.selectedIndex]; return o && o.value ? o.textContent.trim() : ''; };
  const setText = () => { inp.value = selText(); };
  setText();
  try {
    const d = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
    Object.defineProperty(sel, 'value', {
      configurable: true,
      get() { return d.get.call(sel); },
      set(v) { d.set.call(sel, v); setText(); },
    });
  } catch (_) { /* مش ممكن في المتصفح ده */ }
  const close = () => { pop.style.display = 'none'; st.active = -1; setText(); };
  const all = () => [...sel.options].filter((o) => o.value !== '').map((o) => {
    const p = accParse(o.textContent);
    return { v: o.value, code: p.code, name: p.name || o.textContent.trim(), text: o.textContent.trim(), grp: (o.parentElement && o.parentElement.tagName === 'OPTGROUP') ? o.parentElement.label : '' };
  });
  const renderList = () => {
    const q = inp.value.trim();
    const list = all();
    const items = q ? accPickFilter(list, q) : list;
    const groups = [];
    if (!q && sel.dataset.nogroup !== '1') {
      const by = {};
      items.forEach((it) => { const key = it.grp || (ACC_GROUP_LBL[(it.code || '9')[0]] || 'حسابات'); (by[key] = by[key] || []).push(it); });
      Object.keys(by).forEach((k) => groups.push({ label: k, arr: by[k] }));
    } else {
      groups.push({ label: '', arr: items });
    }
    st.items = [];
    let html = '';
    groups.forEach((g) => {
      if (g.label) html += '<div class="accpick-gh" style="padding:4px 8px;font-size:11px;color:#607d8b;background:#f5f8fa;position:sticky;top:0">' + g.label + '</div>';
      g.arr.forEach((it) => {
        const i = st.items.length;
        st.items.push(it.v);
        html += '<div class="accpick-it" data-i="' + i + '" style="padding:6px 8px;cursor:pointer;font-size:12px">' + it.text.replace(/</g, '&lt;') + '</div>';
      });
    });
    if (!st.items.length) html = '<div style="padding:8px;font-size:12px;color:#78909c">لا يوجد حساب بهذا الاسم أو الكود</div>';
    pop.innerHTML = html;
    st.active = -1;
    pop.style.display = 'block';
  };
  const highlight = () => {
    [...pop.querySelectorAll('.accpick-it')].forEach((el) => { el.style.background = Number(el.dataset.i) === st.active ? '#e6f4ef' : ''; });
    const cur = pop.querySelector('.accpick-it[data-i="' + st.active + '"]');
    if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: 'nearest' });
  };
  const pick = (v) => { sel.value = v; sel.dispatchEvent(new Event('change', { bubbles: true })); close(); };
  const clearIfPicked = () => { if (inp.value && inp.value === selText()) inp.value = ''; };
  inp.addEventListener('focus', () => { if (inp.disabled) return; clearIfPicked(); renderList(); });
  inp.addEventListener('input', () => { if (!inp.disabled) renderList(); });
  inp.addEventListener('click', () => { if (inp.disabled) return; if (pop.style.display !== 'block') { clearIfPicked(); renderList(); } });
  inp.addEventListener('keydown', (e) => {
    if (inp.disabled) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); if (pop.style.display !== 'block') { renderList(); return; } st.active = Math.min(st.items.length - 1, st.active + 1); highlight(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); st.active = Math.max(0, st.active - 1); highlight(); }
    else if (e.key === 'Enter') { e.preventDefault(); if (st.active >= 0 && st.items[st.active]) pick(st.items[st.active]); else if (st.items.length === 1) pick(st.items[0]); else close(); }
    else if (e.key === 'Escape') { e.preventDefault(); close(); inp.blur(); }
  });
  pop.addEventListener('mousedown', (e) => {
    const it = e.target.closest ? e.target.closest('.accpick-it') : null;
    if (it) { e.preventDefault(); pick(st.items[Number(it.dataset.i)]); }
  });
  inp.addEventListener('blur', () => setTimeout(() => { if (!pop.contains(document.activeElement)) close(); }, 160));
  sel.addEventListener('change', setText);
  // لو كتب الكود بإيده وضغط زر العرض من غير ما يختار من القايمة: نطبّق أقرب حساب مطابق
  wrap._accSync = () => {
    const q = inp.value.trim();
    if (!q || q === selText()) return;
    const items = accPickFilter(all(), q);
    if (items.length) { sel.value = items[0].v; sel.dispatchEvent(new Event('change', { bubbles: true })); }
  };
}

function accPickAll(root) {
  const sc = root || document;
  if (!sc.querySelectorAll) return;
  sc.querySelectorAll('select:not([data-accpick])').forEach((sel) => { try { if (accPickIsAccount(sel)) accPickBuild(sel); } catch (e) { /* تجاهل */ } });
}
window.accPickAll = accPickAll;
// v567: حارس شاشات السجلات — لو مفيش id في الرابط نعرض حالة واضحة بدل ما نطلب من السيرفر سجل فاضي
window.docGuard = (listHash, label, hint) => {
  const raw = new URLSearchParams(location.hash.split('?')[1] || '').get('id');
  if (raw && !/^(null|undefined|NaN)$/i.test(raw)) return raw;
  render('', `<div class="card"><h2>${label}</h2><p class="muted">${hint || 'لا يوجد سجل مفتوح الآن.'}</p><p><a href="${listHash}">افتح القايمة واختار السجل</a></p></div>`);
  return null;
};
// قبل أي submit: نزامن خانة الحساب مع اللي اتكتب فيها (capture عشان يسبق onsubmit بتاع الفورم)
try {
  if (!window.__accPickSyncBound) {
    window.__accPickSyncBound = 1;
    document.addEventListener('submit', (e) => {
      const f = e.target;
      if (!f || !f.querySelectorAll) return;
      f.querySelectorAll('.accpick').forEach((w) => { try { if (w._accSync) w._accSync(); } catch (_) {} });
    }, true);
  }
} catch (_) { /* تجاهل */ }
// للاختبار من بره: نفس منطق الفلترة والترتيب بالحرف
window.accPickSearch = (texts, query) => accPickFilter((texts || []).map((t) => { const p = accParse(t); return { text: t, code: p.code, name: p.name }; }), query).map((x) => x.text);
try {
  let accPickT = null;
  const accPickObs = new MutationObserver(() => { clearTimeout(accPickT); accPickT = setTimeout(() => { try { accPickAll(); } catch (e) {} }, 60); });
  const accPickStart = () => accPickObs.observe(document.body, { childList: true, subtree: true });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', accPickStart);
  else accPickStart();
} catch (_) { /* المتصفح مش بيدعم */ }


// ===== شاشة التطبيقات على طريقة أودو: شبكة مربعات، كل مربع بيفتح القسم =====
VIEWS.od_apps = async () => {
  const ok = (k) => { const p = PAGES.find(([x]) => x === k); return p && !p[3] && companyPageEnabled(k) && (p[2].includes(state.me.role) || (state.me.is_platform && p[2].includes('platform'))) && (k !== 'checkin' || (state.me.employee_id && state.geoOn)); };
  const groups = NAV.map(([t, icon, subs]) => {
    const flat = subs.reduce((a, [, ks]) => a.concat(ks.filter(ok)), []);
    return { t: t || 'النظرة العامة', icon: icon || '🏠', flat, subs };
  }).filter((g) => g.flat.length);
  const cards = groups.map((g) => {
    const subs = [];
    for (const [st, ks] of g.subs) { const v = ks.filter(ok); if (st && v.length) subs.push(st); }
    const note = subs.length ? subs.slice(0, 3).join(' · ') : (g.flat.length + ' شاشة');
    return `<a class="od-app" href="#/${g.flat[0]}" onclick="setLayout('odoo',true)"><div class="od-app-ic">${g.icon}</div><div class="od-app-t">${esc(g.t)}</div><div class="od-app-s">${esc(note)}</div></a>`;
  }).join('');
  render('od_apps', `<div class="od-apps-head"><h2>شاشات النظام</h2><p>اختر القسم الذي تريد فتحه</p></div><div class="od-apps">${cards}</div>`);
};

// ===== شاشات التطبيق: من غير نصوص شرح وتعليقات =====
// أي فقرة/سطر شرح ثابت (مفيهوش أرقام) بيتشال من الشاشة، ونصه بيتحط كتلميح (tooltip) على عنوان الكارت.
// الجداول والمستندات المطبوعة والسطور اللي فيها أرقام (بيانات) مش بتتمس.
(() => {
  const hasDigit = /[0-9٠-٩]/;
  const sweep = () => {
    document.querySelectorAll('p.muted, div.muted, small.muted').forEach((el) => {
      if (el.dataset.sw) return;
      el.dataset.sw = '1';
      if (el.closest('table, .print-area, .kpi, .kpis, [data-info], .login-box, #loginBox')) return;
      const t = (el.textContent || '').trim();
      const min = el.tagName === 'P' ? 28 : 40;
      if (t.length < min || hasDigit.test(t) || el.children.length > 2) return;
      el.style.display = 'none';
      const host = el.closest('.card, .modal, form') || el.parentElement;
      const h = host && host.querySelector('h2, h3');
      if (h) h.title = ((h.title ? h.title + ' · ' : '') + t).slice(0, 600);
    });
  };
  let q = 0;
  const later = () => { if (q) return; q = requestAnimationFrame(() => { q = 0; try { sweep(); } catch (_) {} }); };
  const start = () => { new MutationObserver(later).observe(document.body, { childList: true, subtree: true }); later(); };
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
