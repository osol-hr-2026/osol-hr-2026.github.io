// ===== الموقع التعريفي لسند فاينانس (صفحة عامة لغير المسجلين) =====
// v1126: صور WebP/AVIF مع fallback — نفس الروابط القديمة بتفضل شغالة (الباندويدث)
function picImg(dir, file, attrs) {
  const base = file.replace(/\.(png|jpe?g)$/i, '');
  return `<picture><source type="image/avif" srcset="/${dir}/${base}.avif">`
    + `<source type="image/webp" srcset="/${dir}/${base}.webp">`
    + `<img src="/${dir}/${file}"${attrs || ''}></picture>`;
}
function siteShot(file, cap, wide) {
  return `<figure class="site-shot${wide ? ' wide' : ''}">${picImg('img', file, ' alt="' + cap + '" width="1280" height="900" loading="lazy" decoding="async"')}<figcaption>${cap}</figcaption></figure>`;
}

// v642: أسعار الباقات بتيجي من /api/plans (نفس أرقام النظام). القيم تحت احتياطية لو النداء فشل.
let SITE_PLANS = null, SITE_PLANS_ASKED = false;
const SITE_PLANS_FALLBACK = {
  launch: true, from: '2026-12-17', to: '2027-03-31', setup_fee: 2000,
  plans: [
    { code: 'start', name: 'بداية', employees: 10, monthly: 500, annual: 4800, is_launch: true },
    { code: 'growth', name: 'نمو', employees: 30, monthly: 1000, annual: 9600, is_launch: true },
    { code: 'pro', name: 'احترافي', employees: 100, monthly: 2000, annual: 19200, is_launch: true },
  ],
};
const PLAN_FEATURES = {
  start: ['حضور (بصمة أو GPS)', 'مرتبات بقواعد قانون العمل والإجازات', 'قسائم المرتب', 'قيود اليومية وسندات الخزينة', 'التقارير الأساسية', 'المخازن: أكتر من مخزن وأذون إضافة وصرف', 'فواتير مبيعات ومشتريات ومردوداتها', 'إشعارات مدينة ودائنة', 'مستخدم مدير واحد', 'الموظف يشوف بياناته', 'دعم على واتساب'],
  growth: ['كل ما في «بداية»', '3 مستخدمين', 'أرصدة الإجازات والموافقات', 'تسوية نهاية الخدمة', 'ضريبة كسب العمل والتأمينات', 'ميزان المراجعة والقوائم المالية', 'طباعة نماذج الموارد البشرية'],
  pro: ['كل ما في «نمو»', '5 مستخدمين', 'فروع ونطاقات جغرافية', 'مراكز تكلفة', 'تقارير تفصيلية بفلاتر وتصدير Excel', 'دعم أولوية'],
};
function plansData() { return SITE_PLANS || SITE_PLANS_FALLBACK; }
function priceCardsHtml() {
  const d = plansData();
  return d.plans.map((p, i) => {
    const feats = (PLAN_FEATURES[p.code] || []).map((f) => '<li>' + esc(f) + '</li>').join('');
    const tag = p.is_launch ? '<span class="launch-tag">سعر إطلاق</span>' : '';
    return '<div class="price-card' + (i === 1 ? ' mid' : '') + '">'
      + '<h3>' + esc(p.name) + tag + '</h3>'
      + '<div class="price-val">' + Number(p.monthly).toLocaleString('en-US') + ' <small>جنيه / شهر</small></div>'
      + '<p class="price-sub">لحد ' + p.employees + ' موظف · ' + Number(p.annual).toLocaleString('en-US') + ' جنيه في السنة (خصم 20%)</p>'
      + '<ul>' + feats + '</ul>'
      + '<a class="site-btn ' + (i === 1 ? 'primary' : 'ghost') + '" href="#/signup">ابدأ التجربة</a></div>';
  }).join('');
}
function renderSite(opts) {
  opts = opts || {};
  if (!SITE_PLANS && !SITE_PLANS_ASKED) {
    SITE_PLANS_ASKED = true;
    try { api('/api/plans').then((d) => { if (d && d.plans && d.plans.length) { SITE_PLANS = d; try { renderSite(opts); } catch (e) {} } }).catch(() => {}); } catch (e) {}
  }
  document.body.classList.add('site-mode');
  const app = document.getElementById('app');
  // v893: صفحة الترحيب بالتصميم الجديد (نفس تصميم الموقع العام). النسخة القديمة تحت كـfallback
  const __oldWelcome = /[?&]old=1/.test(location.search);
  // focus:'signup' → فورم تسجيل الشركة القديم زي ما هو (منطق التسجيل متغيّرش)
  if (window.WELCOME_HTML && !__oldWelcome && opts.focus !== 'signup') { app.innerHTML = window.WELCOME_HTML; try { if (window.WELCOME_INIT) window.WELCOME_INIT(); } catch (e) { } return; }
  app.innerHTML = `
<div class="site">
  <div class="site-nav"><div class="site-wrap">
    <a class="site-logo" href="#/"><img src="/logo.svg" alt=""><span class="lk"><b>سند فاينانس</b><span class="en">Sanad Finance</span><span class="tl">سند ليك… وشريكك في النجاح</span></span></a>
    <div class="links">
      <a href="#about" data-scroll="about">إيه اللي بيعمله</a>
      <a href="#modules" data-scroll="modules">الوحدات</a>
      <a href="#shots" data-scroll="shots">من جوه البرنامج</a>
      <a href="#statements" data-scroll="statements">القوائم المالية</a>
      <a href="#pricing" data-scroll="pricing">الأسعار</a>
      <a href="#faq" data-scroll="faq">أسئلة شائعة</a>
      <a href="#contact" data-scroll="contact">تواصل معنا</a>
    </div>
    <div class="actions">
      <a class="site-btn ghost" href="#/login">دخول</a>
      <a class="site-btn primary" href="#/signup">ابدأ التجربة</a>
    </div>
  </div></div>

  <div class="hero"><div class="site-wrap hero-grid">
    <div class="hero-copy">
      <h1 class="hero-line">محاسبتك ومخزونك ومرتباتك في مكان واحد</h1>
      <div class="cta">
        <a class="site-btn primary lg" href="#/signup">ابدأ التجربة</a>
        <a class="site-btn ghost lg" href="#/login">دخول</a>
      </div>
      <p class="hero-offer">التجربة شهرين مجانًا من يوم التسجيل، من غير كارت.</p>
    </div>
    <div class="phone-wrap" aria-hidden="true">
      <div class="phone"><div class="screen">
        ${picImg('hero', 'dash.jpg', ' alt="" width="660" height="1261" fetchpriority="high" decoding="async"')}
        ${picImg('hero', 'sales.jpg', ' alt="" width="660" height="1259" loading="lazy" decoding="async"')}
        ${picImg('hero', 'payroll.jpg', ' alt="" width="660" height="1259" loading="lazy" decoding="async"')}
        ${picImg('hero', 'item.jpg', ' alt="" width="660" height="1259" loading="lazy" decoding="async"')}
      </div></div>
    </div>
  </div></div>

  <section class="site-sec" id="about"><div class="site-wrap">
    <h2>إيه اللي بيعمله سند فاينانس؟</h2>
    <p class="lead">سند فاينانس بيشغّل الحضور والرواتب والخزينة والدفاتر اليومية في نظام واحد، بالعربي، وعلى الموبايل زي الكمبيوتر — من غير شيتات إكسل ولا أرقام بتتكرر في مكانين.</p>
    <p class="lead">بيجمع الشغل اللي بيتفرق عادة بين شيت حضور، وملف رواتب، ودفتر يومية، وسندات خزينة — في مكان واحد، والحساب بيتحرك لوحده من أول اليوم لحد القوائم المالية.</p>
    <div class="grid2">
      <div class="tile"><h3>حساب مش متكرر</h3><p>الحضور والانصراف بيروح للرواتب، والراتب بيروح للدفتر، وسند الصرف بيروح للخزينة — القيد بيتعمل مرة واحدة وبيظهر في كل تقرير.</p></div>
      <div class="tile"><h3>صلاحيات وسجل</h3><p>المحاسب بيدخل ويحسب، والاعتماد والترحيل والإعدادات لصاحب الشركة. وكل حركة ليها سجل مين عملها وامتى.</p></div>
      <div class="tile"><h3>شغال على الموبايل</h3><p>نفس البرنامج بيفتح من الموبايل كتطبيق، والموظف بيسجل حضوره من مكانه لو حبيت.</p></div>
      <div class="tile"><h3>مخازن مربوطة بالحساب</h3><p>أكتر من مخزن، ورصيد كل صنف في كل مخزن على حدة. أذون إضافة وصرف داخلي وصرف لمورد، وتسويات تالف وعجز، وحد أدنى للصنف ينبهك قبل ما يخلص — وكل حركة بتتحوّل لقيدها في الدفاتر.</p></div>
    </div>
  </div></section>

  <section class="site-sec alt" id="modules"><div class="site-wrap">
    <h2>الوحدات</h2>
    <p class="lead">الوحدات اللي شغالة فعلاً في سند فاينانس الآن.</p>
    <div class="grid3">
      <div class="tile"><h3>المخازن</h3>
        <p class="mod-line">تعرف كل صنف فين، وكام، وبكام — من غير جرد كل شهر.</p>
        <ul><li>أكتر من مخزن، ورصيد كل صنف في كل مخزن لوحده</li><li>أذون إضافة وصرف داخلي وصرف لمورد</li><li>تسويات تالف وعجز ورصيد افتتاحي</li><li>حد أدنى للصنف وتنبيه قبل ما يخلص</li><li>تقييم المخزون وحركة كل صنف</li></ul></div>
      <div class="tile"><h3>فواتير المبيعات</h3>
        <p class="mod-line">فاتورة تخرج في دقيقة، ومخزونك ودفترك بيتحركوا معاها لوحدهم.</p>
        <ul><li>فاتورة بضاعة أو خدمة بضريبة 14% أو من غيرها</li><li>خصم وإضافة على الفاتورة</li><li>تخصم من المخزن وتتعمل بقيدها</li><li>طباعة، وتحصيل مربوط بالعميل</li></ul></div>
      <div class="tile"><h3>فواتير المشتريات</h3>
        <p class="mod-line">بضاعة تدخل المخزن، ورصيد المورد يتحدّث، والقيد يتسجل مرة واحدة.</p>
        <ul><li>فاتورة شراء بأصنافها وأسعارها</li><li>إذن استلام للمخزن</li><li>ضريبة القيمة المضافة وخصم وإضافة</li><li>ربطها برصيد المورد والخزينة</li></ul></div>
      <div class="tile"><h3>المبيعات</h3>
        <p class="mod-line">تعرف بتبيع إيه، لمين، وفاضل لك كام عند كل عميل.</p>
        <ul><li>تقرير مبيعات بالفترة والعميل</li><li>أرصدة العملاء وكشف حساب كل عميل</li><li>المحصّل والمتبقي على كل فاتورة</li></ul></div>
      <div class="tile"><h3>مردودات المبيعات</h3>
        <p class="mod-line">المرتجع بيرجع المخزن، وحساب العميل والضريبة بيتسوّوا معاه.</p>
        <ul><li>مردود مربوط بفاتورة المبيعات نفسها</li><li>البضاعة ترجع للمخزن بالكمية</li><li>تسوية حساب العميل والضريبة</li></ul></div>
      <div class="tile"><h3>مردودات المشتريات</h3>
        <p class="mod-line">ترجّع للمورد بالكمية اللي خرجت، وبتتابع اللي لم رجعش.</p>
        <ul><li>مردود مربوط بفاتورة الشراء</li><li>إذن صرف للكمية المرتجعة</li><li>متابعة الأذون اللي لم اترجعتش</li></ul></div>
      <div class="tile"><h3>الإشعارات المدينة والدائنة</h3>
        <p class="mod-line">تعديل على فاتورة اتسجلت — بالقيمة من غير ما تلمس الكميات.</p>
        <ul><li>إشعار دائن أو مدين على فاتورة مبيعات</li><li>إشعار دائن أو مدين على فاتورة مشتريات</li><li>بالقيمة، وبيتعمل بقيده</li><li>تقارير الإشعارات وضريبتها</li></ul></div>
      <div class="tile"><h3>الموارد البشرية والحضور</h3>
        <p class="mod-line">حضور الموظفين وإجازاتهم، جاهز يتحوّل لمرتّب في آخر الشهر.</p>
        <ul><li>ملفات الموظفين والعقود</li><li>حضور وانصراف وورديات</li><li>إجازات وأذونات</li><li>مكافآت وخصومات</li></ul></div>
      <div class="tile"><h3>الرواتب</h3>
        <p class="mod-line">مسير الشهر بيتحسب من الحضور، وبيتعتمد ويترحّل ويطلع سنداته.</p>
        <ul><li>مسير شهري ومراجعة قبل الاعتماد</li><li>بدلات وخصومات وسلف</li><li>قسائم رواتب للطباعة</li><li>سند صرف لكل موظف على الخزينة</li></ul></div>
      <div class="tile"><h3>المحاسبة والدفاتر</h3>
        <p class="mod-line">كل حركة ليها قيد، وكل قيد بيظهر في ميزانك وقوائمك.</p>
        <ul><li>شجرة حسابات وقيود يومية يدوية</li><li>دفتر الأستاذ وميزان المراجعة</li><li>قوائم مالية</li><li>إقفال الشهور</li></ul></div>
      <div class="tile"><h3>الخزينة والسندات</h3>
        <p class="mod-line">فلوس داخلة وخارجة بسند، ورصيد الخزنة ماشي مع الدفاتر.</p>
        <ul><li>سندات صرف وقبض</li><li>أرصدة الخزائن والبنوك</li><li>طلبات صرف وموافقة</li><li>ربط السند بقيده</li></ul></div>
      <div class="tile"><h3>التقارير</h3>
        <p class="mod-line">تقرير جاهز للطبع بدل ما تجمّع أرقام من كل مكان.</p>
        <ul><li>كشف حساب وأرصدة</li><li>تكلفة الموظف والرواتب</li><li>أعمار الديون والموردين</li><li>تصدير وطباعة</li></ul></div>
      <div class="tile"><h3>لمين؟</h3>
        <p class="mod-line">مبني لشركة بتشتغل بالعربي وبتدير مخزن وموظفين.</p>
        <ul><li>شركات صغيرة ومتوسطة</li><li>شركات التوريدات والمقاولات</li><li>مكاتب محاسبة بتدير أكتر من شركة</li></ul></div>
    </div>
  </div></section>

  <section class="site-sec alt" id="statements"><div class="site-wrap">
    <h2>القوائم المالية بتطلع لوحدها</h2>
    <p class="lead">لا يحتاج تقعد آخر الشهر تجمع أرقام من شيتات. القوائم بتتكوّن من نفس القيود اللي اتسجلت في الشغل اليومي — الرقم اللي في الفاتورة هو نفسه اللي في القائمة.</p>
    <div class="grid2">
      <div class="tile"><h3>قائمة الدخل</h3>
        <p class="mod-line">تعرف كسبت كام الفترة دي، وإيه اللي خد الربح: تكلفة البضاعة اللي بعتها ولا المصاريف.</p>
        <ul><li>الإيرادات وتكلفة الإيرادات ومجمل الربح</li><li>المصروفات التشغيلية ومصاريف التمويل والضريبة</li><li>صافي الربح أو الخسارة، والمطابقة ظاهرة جنب القائمة</li></ul>
        <p class="mod-line">تحتاجها: كل شهر عشان تقارن، وقبل أي قرار في الأسعار.</p></div>
      <div class="tile"><h3>المركز المالي</h3>
        <p class="mod-line">صورة الشركة في يوم واحد: الكاش والمخزون والعملاء، قصاد اللي عليك للموردين وفلوسك اللي في الشركة.</p>
        <ul><li>أصول متداولة وغير متداولة، مع إهلاك الأصول الثابتة</li><li>اللي عليك، قصير الأجل وطويل الأجل</li><li>فحص بيقولك الأرقام متزنة ولا فيه قيد غلط</li></ul>
        <p class="mod-line">تحتاجها: لما بنك أو جهة تطلب منك صورة مركز الشركة، وقبل ما تدخل شريك.</p></div>
      <div class="tile"><h3>التدفقات النقدية</h3>
        <p class="mod-line">الفلوس دخلت منين وخرجت فين — حتى لو الورق بيقول فيه ربح.</p>
        <ul><li>تشغيل واستثمار وتمويل في قائمة واحدة</li><li>مطابقة الكاش آخر الفترة مع أرصدة الخزائن والبنوك</li></ul>
        <p class="mod-line">تحتاجها: لما تلاقي ربح في الورق ولا يوجد كاش في الدرج، وقبل أي تمويل.</p></div>
      <div class="tile"><h3>ميزان المراجعة</h3>
        <p class="mod-line">كل حساب وحركته وأرصدة أول وآخر الفترة — ده اللي المحاسب بيبدأ منه.</p>
        <ul><li>مدين ودائن وفحص اتزان لكل فترة</li><li>تحميل Excel وطباعة أو PDF</li></ul>
        <p class="mod-line">تحتاجها: آخر كل شهر، وقبل ما تسلّم الدفاتر للمراجع.</p></div>
    </div>
    <div class="shots">
      ${siteShot('site-fs-income.png', 'قائمة الدخل')}
      ${siteShot('site-fs-position.png', 'المركز المالي')}
      ${siteShot('site-fs-cash.png', 'التدفقات النقدية')}
      ${siteShot('site-fs-trial.png', 'ميزان المراجعة')}
    </div>
    <p class="lead">وفيه كمان قائمة بتحرّك فلوسك في الشركة (رأس المال والأرباح) خلال الفترة، في نفس شاشة القوائم.</p>
  </div></section>

  <section class="site-sec" id="shots"><div class="site-wrap">
    <h2>شوف البرنامج من جوه</h2>
    <p class="lead">شاشات حقيقية من سند فاينانس.</p>
    <div class="shots">
      ${siteShot('site-attendance.png', 'الحضور والانصراف')}
      ${siteShot('site-employees.png', 'ملفات الموظفين')}
      ${siteShot('site-vouchers.png', 'سندات الخزينة')}
      ${siteShot('site-form-invoice.png', 'فاتورة مبيعات')}
      ${siteShot('site-form-purchase.png', 'فاتورة مشتريات')}
      ${siteShot('site-form-return.png', 'مرتجع مبيعات')}
      ${siteShot('site-form-journal.png', 'قيد يومية')}
      ${siteShot('site-ledger.png', 'قيود اليومية', true)}
    </div>
  </div></section>

  <section class="site-sec" id="who"><div class="site-wrap">
    <h2>لمين سند؟</h2>
    <div class="grid3" style="margin-top:14px">
      <div class="tile"><h3>الشركات الناشئة</h3><p class="mod-line">سند معاك من أول يوم… للشركات الناشئة</p></div>
      <div class="tile"><h3>المكاتب المحاسبية</h3><p class="mod-line">شركة لكل عميل بمساحة بيانات لوحدها، وتبديل بينهم من نفس الحساب.</p></div>
      <div class="tile"><h3>الشركات الصغيرة والمتوسطة</h3><p class="mod-line">حضور ورواتب ومخازن ودفاتر في نظام واحد بدل شيتات متفرقة.</p></div>
    </div>
  </div></section>

  <section class="site-sec alt" id="pricing"><div class="site-wrap">
    <h2>الأسعار</h2>
    <p class="lead">باقات حسب حجم الشركة، وكل باقة فيها اللي قبلها وزيادة.</p>
    <p class="price-offer">التجربة شهرين مجانًا من يوم التسجيل، من غير كارت.</p>
    <div class="prices">${priceCardsHtml()}</div>
    <div class="price-notes">
      <p>الأسعار بالجنيه المصري شهريًا. الدفع السنوي بخصم 20%.</p>
      <p>سعر الإطلاق ساري لحد ٣١ مارس ٢٠٢٧، وأي شركة تسجّل في الفترة دي بتفضل على سعر الإطلاق بعد كده.</p>
      <p>رسوم تنفيذ لمرة واحدة ${Number(plansData().setup_fee || 2000).toLocaleString('en-US')} جنيه عند بدء الاشتراك.</p>
      <p>دخول الموظفين محسوب ضمن عدد الموظفين في الباقة، مش ضمن عدد المستخدمين.</p>
      <p>المخازن متاحة في كل الباقات، من غير حد لعدد المخازن.</p>
      <p>إضافات: موظف زيادة 10 جنيه/شهر · مستخدم مدير زيادة 100 جنيه/شهر.</p>
      <p class="price-trial">التجربة شهرين مجانًا من يوم التسجيل، من غير كارت.</p>
    </div>
  </div></section>

  <section class="site-sec" id="faq"><div class="site-wrap">
    <h2>أسئلة شائعة</h2>
    <div class="faq" style="margin-top:24px">
      <details><summary>أبدأ إزاي؟</summary><p>سجّل بيانات شركتك من الفورم، والشركة بتتفتح على طول بمساحة بيانات لوحدها وشجرة حسابات جاهزة، ولكل شركة جديدة تجربة مجانية شهرين من يوم التسجيل، من غير كارت.</p></details>
      <details><summary>التجربة بتشتغل إزاي؟</summary><p>تجربة مجانية شهرين من يوم التسجيل لكل شركة جديدة — من غير كارت ومن غير أي دفع. بعد ما تخلص، بياناتك بتفضل محفوظة زي ما هي وتقدر تدخل وتشوف وتطبع كل حاجة، بس إضافة أو تعديل جديد بيتوقف لحد ما تشترك.</p></details>
      <details><summary>بياناتي مع مين؟</summary><p>كل شركة ليها مساحة منفصلة تمامًا في قاعدة البيانات، ومحدش بيشوف بيانات شركة تانية — ولا إدارة سند فاينانس من شاشاتها.</p></details>
      <details><summary>بيشتغل على الموبايل؟</summary><p>أيوه، سند فاينانس بيفتح من متصفح الموبايل ويتثبّت كتطبيق، ونفس الشاشات بتشتغل على الكمبيوتر.</p></details>
      <details><summary>فيه نسخة احتياطية؟</summary><p>أيوه، النظام بيعمل نسخة احتياطية يومية لبيانات الشركة أوتوماتيك.</p></details>
    </div>
  </div></section>

  <section class="signup-sec" id="signup"><div class="site-wrap">
    <div>
      <h2>ابدأ الآن</h2>
      <p class="lead">سجّل بيانات شركتك، ونراجع طلبك ونفتحلك الحساب — التجربة شهرين مجانًا من يوم التسجيل، من غير كارت.</p>
      <div class="grid2" style="margin-top:8px">
        <div class="tile"><h3>املأ البيانات</h3><p>اسم الشركة، اسم المسؤول، بريدك، رقمك، وكلمة المرور اللي هتدخل بيها.</p></div>
        <div class="tile"><h3>مساحة بيانات لوحدك</h3><p>كل شركة ليها مساحة بيانات منفصلة وشجرة حسابات جاهزة، وبنراجع كل طلب قبل ما نفتح الحساب.</p></div>
      </div>
    </div>
    <div class="signup-form" id="signupFormBox">
      <h3>تسجيل شركة جديدة</h3>
      <p class="sub">كل الخانات مطلوبة.</p>
      <form id="siteSignupForm">
        <p class="signup-step">١) نشاط الشركة — البرنامج هيفتح أقسام النشاط ده بس</p>
        <div class="act-pick">${(typeof COMPANY_ACTIVITIES !== 'undefined' ? COMPANY_ACTIVITIES : []).map((a) => `<label class="act-opt"><input type="radio" name="activity" value="${a.id}" required><span><b>${a.name}</b><small>${a.short}</small></span></label>`).join('')}</div>
        <p class="signup-step">٢) بيانات الشركة</p>
        <label class="f">اسم الشركة<input name="company_name" required maxlength="80"></label>
        <label class="f">اسم المسؤول<input name="contact_name" required maxlength="60"></label>
        <label class="f">البريد الإلكتروني<input name="email" type="email" required maxlength="80" dir="ltr" autocomplete="email"></label>
        <label class="f">رقم الموبايل<input name="phone" required maxlength="20" dir="ltr" autocomplete="tel" inputmode="numeric" placeholder="01xxxxxxxxx" pattern="01[0-9]{9}"></label>
        <p class="field-note">الرقم للتواصل بخصوص حسابك بس — مفيش رسايل تسويقية.</p>
        <label class="f">كلمة المرور (لأول مستخدم للشركة)<input name="password" type="password" required minlength="8" maxlength="72" autocomplete="new-password"></label>
        <button type="submit">ابدأ التجربة</button>
      </form>
      <p class="hint">هتستخدم البريد الإلكتروني ده وكلمة المرور للدخول. عندك حساب؟ <a href="#/login"><b>دخول</b></a></p>
    </div>
  </div></section>

  <section class="site-sec contact" id="contact"><div class="site-wrap">
    <h2>تواصل معنا</h2>
    <p class="lead">عندك سؤال قبل ما تبدأ، أو عايز تعرف سند فاينانس يناسب شركتك؟ كلّمنا على طول.</p>
    <div class="contact-grid">
      <div class="contact-card">
        <span class="c-lbl">موبايل / واتساب</span>
        <a class="c-num" href="tel:+201112634128" dir="ltr">01112634128</a>
        <p class="c-note">الرقم ده واتساب كمان — كلّمنا أو ابعت رسالة، وهنرد عليك.</p>
        <a class="site-btn primary wa-btn" href="https://wa.me/201112634128" target="_blank" rel="noopener">
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path fill="currentColor" d="M12.04 2c-5.46 0-9.9 4.44-9.9 9.9 0 1.75.46 3.45 1.32 4.95L2 22l5.3-1.39c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.9-4.44 9.9-9.9S17.5 2 12.04 2zm0 18.02c-1.48 0-2.93-.4-4.2-1.15l-.3-.18-3.12.82.83-3.05-.19-.31a8.11 8.11 0 0 1-1.25-4.35c0-4.48 3.65-8.12 8.13-8.12 4.48 0 8.12 3.64 8.12 8.12 0 4.48-3.64 8.12-8.12 8.12zm4.47-6.08c-.24-.12-1.45-.72-1.67-.8-.22-.08-.38-.12-.55.12-.16.24-.63.8-.77.96-.14.16-.28.18-.52.06-.24-.12-1.02-.38-1.94-1.2-.72-.64-1.2-1.43-1.34-1.67-.14-.24-.02-.37.1-.49.11-.11.24-.28.36-.42.12-.14.16-.24.24-.4.08-.16.04-.3-.02-.42-.06-.12-.55-1.33-.75-1.81-.2-.48-.4-.41-.55-.42h-.47c-.16 0-.42.06-.64.3-.22.24-.84.82-.84 2 0 1.18.86 2.32.98 2.48.12.16 1.69 2.58 4.1 3.52 2.41.94 2.41.63 2.85.59.44-.04 1.41-.58 1.61-1.14.2-.56.2-1.04.14-1.14-.06-.1-.22-.16-.46-.28z"/></svg>
          <span>كلّمنا على واتساب</span>
        </a>
      </div>
      <div class="contact-card soft">
        <span class="c-lbl">تحب تبدأ بنفسك؟</span>
        <p>سجّل بيانات شركتك من الفورم، وهنراجع الطلب ونبلّغك على بريدك أول ما يتوافق عليه — التجربة شهرين مجانًا من يوم التسجيل، من غير كارت.</p>
        
      </div>
    </div>
  </div></section>

  <div class="site-foot"><div class="site-wrap">
    <div class="brand-wrap"><div class="brand"><img src="/logo.svg" alt="">سند فاينانس · Sanad Finance</div><div class="foot-tag">سند ليك… وشريكك في النجاح</div></div>
    <div>دقة . التزام . نظام.</div>
    <div class="foot-links"><a href="#/login">دخول</a> · <a class="yt-link" href="https://www.youtube.com/@sanad_erp" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><path fill="currentColor" d="M21.6 7.2s-.2-1.4-.8-2c-.7-.8-1.6-.8-2-.9C16.9 4.1 12 4.1 12 4.1h0s-4.9 0-6.8.2c-.4.1-1.3.1-2 .9-.6.6-.8 2-.8 2S2.2 8.8 2.2 10.5v1.6c0 1.6.2 3.3.2 3.3s.2 1.4.8 2c.7.8 1.7.8 2.1.9 1.5.1 6.7.2 6.7.2s4.9 0 6.8-.2c.4-.1 1.3-.1 2-.9.6-.6.8-2 .8-2s.2-1.6.2-3.3v-1.6c0-1.7-.2-3.3-.2-3.3zM9.9 14.3V8.6l6.1 2.9-6.1 2.8z"/></svg>تابعنا على يوتيوب</a></div>
  </div></div>
</div>`;

  // روابط القائمة بتتحرك للقسم في نفس الصفحة من غير ما تغيّر مسار التطبيق
  document.querySelectorAll('[data-scroll]').forEach((a) => {
    a.onclick = (e) => {
      e.preventDefault();
      const el = document.getElementById(a.getAttribute('data-scroll'));
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
  });
  const normEgPhone = (raw) => {
    let d = String(raw == null ? '' : raw).replace(/[^0-9+]/g, '');
    if (!d) return { phone: '', ok: false, empty: true };
    if (d.startsWith('+20')) d = '0' + d.slice(3);
    else if (d.startsWith('0020')) d = '0' + d.slice(4);
    else if (d.startsWith('20') && d.length === 12) d = '0' + d.slice(2);
    else if (d.startsWith('1') && d.length === 10) d = '0' + d;
    d = d.replace(/\D/g, '');
    return { phone: d, ok: /^01[0-9]{9}$/.test(d), empty: false };
  };
  const f = document.getElementById('siteSignupForm');
  f.onsubmit = async (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.target));
    // v792: تنضيف رقم الموبايل قبل الإرسال + رسالة واضحة
    const ph = normEgPhone(data.phone);
    if (ph.empty) return toast('رقم الموبايل مطلوب — اكتب رقمك المصري (11 رقم يبدأ بـ 01)', true);
    if (!ph.ok) return toast('رقم الموبايل غير صحيح — لازم يكون 11 رقم ويبدأ بـ 01 (مثال: 01112634128)', true);
    data.phone = ph.phone;
    try {
      const r = await api('/api/signup', 'POST', data);
      if (r && r.pending) {
        document.getElementById('signupFormBox').innerHTML = `<div class="ok-box"><b>طلبك وصل.</b><br>هنراجع طلبك وهنبلغك على بريدك أول ما يتوافق عليه — مش هتقدر تدخل قبل كده.</div>`;
        return;
      }
      // v929: التسجيل المفتوح — بنروح على طول لشاشة كود التفعيل
      const sent = r && r.code_sent === false ? '<br><span style="color:#b42318">البريد مش اتبعت — اضغط «ابعته تاني» في الشاشة اللي جاية.</span>' : '<br>بعتنالك كود تأكيد على بريدك.';
      document.getElementById('signupFormBox').innerHTML = `<div class="ok-box"><b>شركتك اتفتحت.</b>${sent}<br>جارٍ فتح البرنامج...</div>`;
      location.hash = '#/';
      setTimeout(() => location.reload(), 900);
    } catch (err) { toast(err.message, true); }
  };
  if (opts.focus === 'signup') {
    const el = document.getElementById('signup');
    if (el) setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  } else window.scrollTo(0, 0);
}
