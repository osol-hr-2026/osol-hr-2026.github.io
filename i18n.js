// i18n.js — تبديل لغة الواجهة (عربي / إنجليزي) بدون لمس بيانات المستخدم
(function () {
  var KEY = 'appLang';
  var rawDict = window.I18N_DICT || {};
  var lang = 'ar';
  try { lang = localStorage.getItem(KEY) === 'en' ? 'en' : 'ar'; } catch (e) {}
  function norm(s) { return String(s).replace(/\\n/g, ' ').replace(/\s+/g, ' ').trim(); }
  var dict = {};
  for (var dk in rawDict) dict[norm(dk)] = rawDict[dk];
  var RULES = [
    [/^هيتمسح \((\d+) صف\)$/, 'Will be deleted ($1 rows)'],
    [/^Will be deleted\s+(\d+)\s+صف\s*·\s*آخر نسخة:\s*(.+?)\s*\(نسخة رقم\s*(\d+)\)$/, 'Will be deleted $1 rows · last backup: $2 (backup #$3)'],
    [/^(\d+) حساب shown من (\d+) في الشجرة$/, '$1 accounts shown out of $2 in the tree'],
    [/^× (\d+)\/(\d+) = ([\d,.]+) ج\.م \(أيام الشهر\)$/, '× $1/$2 = $3 EGP (days of month)'],
    [/^آخر نشر من البنك المركزي:\s*(.+)$/, 'Last CBE publication: $1'],
    [/^أذون صرف غير مفوترة — عميل \((\d+)\)$/, 'Uninvoiced issue notes — customer ($1)'],
    [/^مسير جزئي محسوب لحد (.+) — الباقي من الشهر مش غياب$/, 'Partial run calculated up to $1 — the rest of the month is not absence'],
    [/^Last check (.+) م$/, 'Last check $1 PM'],
    [/^كما في (.+)$/, 'As of $1'],
    [/^الفترة: (.+) — (.+) · كل الفروع$/, 'Period: $1 — $2 · All branches'],
    [/^الفترة: (.+) · كل الفروع$/, 'Period: $1 · All branches'],
    [/^طُبع في (.+)$/, 'Printed $1'],
    [/^الفترة: من بداية الدفاتر حتى اليوم — كل الفروع$/, 'Period: from the start of the books to today — all branches'],
    [/^الفترة: من بداية الدفاتر حتى اليوم — الفرع: (.+)$/, 'Period: from the start of the books to today — branch: $1'],
    [/^الفترة: من بداية الدفاتر حتى اليوم$/, 'Period: from the start of the books to today'],
    [/^الفترة: من بداية الدفاتر — كل الفروع$/, 'Period: from the start of the books — all branches'],
    [/^الفترة: من (.+) حتى اليوم — كل الفروع$/, 'Period: from $1 to today — all branches'],
    [/^الفترة: من (.+) إلى (.+) — كل الفروع$/, 'Period: from $1 to $2 — all branches'],
    [/^الفترة: من (.+) حتى اليوم$/, 'Period: from $1 to today'],
    [/^الفترة: من (.+) إلى (.+)$/, 'Period: from $1 to $2'],
    [/^الفترة: (.+)$/, 'Period: $1'],
    [/^الفترة: من بداية الدفاتر حتى اليوم — كل الفروع$/, 'Period: from the start of the books to today — all branches'],
    [/^تخصيص فاتورة (.+) — (.+)$/, 'Allocated to invoice $1 — $2'],
    [/^(\d{3,6}) (.+)$/, '$1 $2'],
    [/^• أيام فوق الحد اليومي \((\d+)\): (.+)$/, '• Days over the daily limit ($1): $2'],
    [/^• أسابيع فوق الحد الأسبوعي: (.+)$/, '• Weeks over the weekly limit: $1'],
    [/^• أسابيع بدون يوم راحة: (.+)$/, '• Weeks with no rest day: $1'],
    [/^الشهر كامل لحد (.+)$/, 'Full month to $1'],
    [/^(\d+) سطر$/, '$1 lines'],
    [/^الأجر فوق الحد الأدنى \((.+)\)$/, 'Pay above the minimum wage ($1)'],
    [/^حساب — حساب (\d+) موظف — محسوب لحد (.+)$/, 'Calculated — $1 employees — as of $2'],
    [/^\((.+) · (.+), (.+) م\)$/, '($1 · $2, $3 PM)'],
    [/^حُسبت بواسطة (.+) في (.+)\. إعادة الحساب تلغي السابقة وتُرجع السلف ثم تخصمها من جديد\.$/, 'Calculated by $1 on $2. Recalculating voids the previous run, restores the advances, then deducts them again.'],
    [/^منتجات \((\d+)\)$/, 'Products ($1)'],
    [/^خدمات \((\d+)\)$/, 'Services ($1)'],
    [/^آخر (\d+) مستند مسجّل$/, 'Last $1 recorded documents'],
    [/^(\d+) مانع$/, '$1 blocker'],
    [/^(\d+) تنبيه$/, '$1 warning'],
    [/^كل الدفاتر معتمدة \((\d+) موظف\)$/, 'All books approved ($1 employees)'],
    [/^إجازة أسبوعية مدفوعة \((.+)\)$/, 'Paid weekly rest ($1)'],
    [/^([\d,.]+) ج\.م$/, '$1 EGP'],
    [/^الفترة: (.+) · كل الفروع$/, 'Period: $1 · All branches'],
    [/^عن الفترة من (.+) إلى (.+) \(جنيه مصري\)$/, 'For the period $1 to $2 (EGP)'],
    [/^نسخة (.+)$/, 'Version $1'],
    [/^من (\d+) ساعة$/, 'of $1 hours'],
    [/^([\d,.]+) كيلو$/, '$1 KB'],
    [/^(\d+) م$/, '$1 m'],
    [/^كود (.+)$/, 'Code $1'],
    [/^· ([\d,.]+) كيلو · (\d+) جدول · (\d+) صف$/, '· $1 KB · $2 tables · $3 rows'],
    [/^· ([\d,.]+) كيلو$/, '· $1 KB'],
    [/^تنبيه: آخر نسخة احتياطية ناجحة كانت من (\d+) ساعة\. افتح شاشة النسخ الاحتياطي\.$/, 'Alert: the last successful backup was $1 hours ago. Open the Backups screen.'],
    [/^تنبيه: لا توجد نسخة احتياطية ناجحة بعد\. افتح شاشة النسخ الاحتياطي\.$/, 'Alert: there is no successful backup yet. Open the Backups screen.'],
    [/^استرجاع النسخة #(\d+)$/, 'Restore copy #$1'],
    [/^النسخة متاخدة: (.+) · جداول فيها فروق: (\d+)$/, 'Copy taken: $1 · tables with differences: $2'],
    [/^جداول غير موجودة في النسخة وهتفضل زي ما هي: (.+)$/, 'Tables missing from this copy, left as they are: $1'],
    [/^(\d+) جدول · (\d+) صف · ([\d,.]+) كيلو · (\d+) مللي$/, '$1 tables · $2 rows · $3 KB · $4 ms'],
    [/^(\d+) جدول · (\d+) صف · ([\d,.]+) كيلو$/, '$1 tables · $2 rows · $3 KB'],
    [/^استرجاع نسخة #(\d+) · (\d+) جدول · فروق: (\d+)$/, 'Restored copy #$1 · $2 tables · differences: $3'],
    [/^آخر (\d+) نسخة$/, 'Last $1 backups'],
    [/^تمت النسخة: ([\d,.]+) كيلو · (\d+) جدول · (\d+) صف$/, 'Backup done: $1 KB · $2 tables · $3 rows'],
    [/^آخر نسخة: (.+)$/, 'Last backup: $1'],
    [/^نقدي · (.+)$/, 'Cash · $1'],
    [/^شيك · (.+)$/, 'Cheque · $1'],
    [/^تحويل بنكي · (.+)$/, 'Bank transfer · $1'],
    [/^المبلغ: ([\d,.]+) جنيه$/, 'Amount: $1 EGP'],
    [/^رقم السند: (.+)$/, 'Voucher no.: $1'],
    [/^رقم القيد: (.+)$/, 'Entry no.: $1'],
    [/^طريقة الدفع: (.+)$/, 'Payment method: $1'],
    [/^استلمنا من: (.+)$/, 'Received from: $1'],
    [/^صرفنا إلى: (.+)$/, 'Paid to: $1'],
    [/^المبلغ: (.+)$/, 'Amount: $1'],
    [/^الملاحظة: (.+)$/, 'Note: $1'],
    [/^تاريخ السند: (.+)$/, 'Voucher date: $1'],

    [/^الأصناف \((\d+)\)$/, 'Items ($1)'],
    [/^كل التصنيفات \((\d+)\)$/, 'All categories ($1)'],
    [/^الإجمالي \((\d+)\)$/, 'Total ($1)'],
    [/^إجمالي المفتوح \((\d+)\)$/, 'Total open ($1)'],
    [/^إجمالي الأوراق \((\d+)\)$/, 'Total cheques ($1)'],
    [/^فرق عن رصيد الكشف: ([\d,.]+)$/, 'Difference from statement balance: $1'],
    [/^عن إذن الإضافة ([A-Z]+-\d+)$/, 'against receipt note $1'],
    [/^([\d,.]+) قطعة$/, '$1 pcs'],
    [/^· سعر ([\d,.]+)$/, '· Price $1'],
    [/^· (.+) · نقدي$/, '· $1 · Cash'],
    [/^· (.+) · شيك$/, '· $1 · Cheque'],
    [/^· (.+) · تحويل بنكي$/, '· $1 · Bank transfer'],
    [/^· (.+) · آجل$/, '· $1 · Credit'],
    [/^· (.+) · استحقاق$/, '· $1 · Accrual'],
    [/^الاستحقاق (\d+) \+ مُرحَّل (\d+) \+ تسوية (\d+) − مستخدم \(سنوية (\d+) \+ عارضة (\d+)\) =$/, 'Entitlement $1 + carried $2 + adjustment $3 − used (annual $4 + casual $5) ='],
    [/^· العارضة المتبقية (\d+) من (\d+)$/, '· Casual remaining $1 of $2'],
    [/^([\d,]+) حساب معروض من ([\d,]+) في الشجرة \+ (\d+) مقترح$/, '$1 of $2 accounts shown in the tree + $3 suggested'],
    [/^([\d,]+) حساب معروض من ([\d,]+) في الشجرة$/, '$1 of $2 accounts shown in the tree'],
    [/^تسليم (\d+)\/(\d+) · فوترة (\d+)\/(\d+)$/, 'Delivered $1/$2 · Invoiced $3/$4'],
    [/^في (.+) \(جنيه مصري\)$/, 'as of $1 (EGP)'],
    [/^إجمالي المدين = إجمالي الدائن = ([\d,.]+) ج\.م$/, 'Total debit = total credit = $1 EGP'],
    [/^رصيد افتتاحي · (.+)$/, 'Opening balance · $1'],
    [/^أوراق قبض افتتاحية — المتبقي بعد المدفوع \((\d+) ورقة\)$/, 'Opening receivable cheques — remaining after paid ($1 cheques)'],
    [/^أوراق دفع افتتاحية — المتبقي بعد المدفوع \((\d+) ورقة\)$/, 'Opening payable cheques — remaining after paid ($1 cheques)'],
    [/^خزنة — (.+)$/, 'Cash box — $1'],
    [/^بنك — (.+)$/, 'Bank — $1'],
    [/^(\d{4,6}) — (.+) · تاريخ الكشف (.+)$/, '$1 — $2 · statement date $3'],
    [/^الوردية: (.+) \| الأساسي: (.+)$/, 'Shift: $1 | Basic: $2'],

    [/^العطلة الرسمية في يوم عمل تُحتسب/, 'A public holiday on a working day is paid and is not deducted from annual leave; working on it is paid at double (adjustable from settings). Fixed dates are added with one button; Hijri holidays and Sham el-Nessim change every year, so enter them yourself. We do not guess them.'],
    [/^القيم الافتراضية مطابقة للقواعد المصرية/, 'The defaults match the 2026 Egyptian rules: 11% employee and 18.75% employer insurance, a maximum insurable wage of 16,700, a personal exemption of 20,000 and the current tax brackets. If the rules change, edit them here — nothing is hardcoded.'],
    [/^عرض السعر بيستنى اعتماد المشتريات/, 'The quotation awaits purchasing approval before it becomes an order. It does not affect stock or the accounts. After saving it cannot be edited.'],
    [/^عرض السعر مش بيأثر على المخزون/, 'A quotation does not affect stock or the accounts. From its screen it converts to an order with one button, carrying the lines, prices, VAT and customer unchanged, and you can edit it while it is open.'],
    [/^عرض سعر العميل ← طلبية/, 'Customer quotation ← order (from the quotation) ← issue note (moves stock) ← sales invoice. The quotation does not affect stock or the accounts.'],
    [/^عرض سعر المورد ← اعتماد/, 'Supplier quotation ← approval ← supplier order (from the quotation) ← approval ← receipt note (from the order) ← purchase invoice (from the note). A document that is not approved cannot be pulled into the next step.'],
    [/^فيه شيك اتسجل عليه إيداع/, 'A cheque already has a deposit, collection or payment recorded — editing is locked until you reverse it from the receivable cheques screen.'],
    [/^قائمة التدفقات بالطريقة غير المباشرة/, 'The cash flow statement uses the indirect method and is calculated from balance changes; unclosed balances (the opening balances account) appear under financing.'],
    [/^قوائم داخلية من دفتر النظام/, 'Internal statements from the system ledger, unaudited. A statutory accountant must review them before any official use.'],
    [/^قيد واحد لكل سنة مالية/, 'One entry per financial year: assets are debited, liabilities and equity credited, and the difference is written to a capital line. There is no suspense «opening balances» account and no automatic closing.'],
    [/^كل بنك أو خزنة له حساب فرعي/, 'Every bank and cash box has its own sub-account in the tree (under «Banks» or «Cash boxes»), its balance comes from the entries, and you choose it on the receipt and payment voucher.'],
    [/^كل حركة مخزون بتحدّث الكمية/, 'Every stock movement updates the quantity and the average. The average is per item across all warehouses. A movement with an old date does not recompute the average retroactively. For purchases, the accounting entry is recorded with the purchase invoice (debit inventory and VAT / credit supplier), so goods received before the invoice appear here in value and in the books after invoicing.'],
    [/^كل حساب جنبه تصنيفه في القوائم/, 'Every account shows its statement classification and line next to it, and the balance comes from the journal.'],
    [/^كل موظف له حساب فرعي في الشجرة/, 'Every employee has a sub-account in the tree under «Employee dues». A credit balance = owed to the employee. A debit = owed by them (advances). The advance is recorded as soon as it is added in HR. The salary expense (6101) is recorded from the salary payment voucher only, with the employee name inside the entry line. The payroll page calculates the net and compares it with the vouchers issued, and posts no other expense. Employee accounts here are for advances, custody and deductions.'],
    [/^القيد الحالي (.+) بتاريخ (.+) — مرحّل ومطابق$/, 'Current entry $1 dated $2 — posted and matched'],
    [/^القيد الحالي (.+) بتاريخ (.+)$/, 'Current entry $1 dated $2'],
    [/^متأخر (\d+) يوم$/, 'Overdue by $1 days'],
    [/^شيك (\d+) · (.+) · استحقاق (.+)$/, 'Cheque $1 · $2 · due $3'],
    [/^من (\d{4}-\d{2}-\d{2}) إلى (\d{4}-\d{2}-\d{2})$/, 'From $1 to $2'],
    [/^العطلات الرسمية (\d{4})$/, 'Public holidays $1'],
    [/^حضور (\d{4}-\d{2})$/, 'Attendance $1'],
    [/^تاريخ الطباعة: (.+)$/, 'Printed: $1'],
    [/^رصيد الدفاتر في (.+)$/, 'Ledger balance on $1'],
    [/^رصيد كشف البنك في (.+)$/, 'Bank statement balance on $1'],
    [/^تنبيه قادم: الحد الأدنى للأجر يصبح ([\d,]+) من (.+)\.$/, 'Upcoming alert: the minimum wage becomes $1 from $2.'],
    [/^✓ إجمالي الأرصدة = رصيد الخزائن والبنوك في الشجرة: ([\d,.]+)$/, '✓ Total balances = cash boxes and banks balance in the tree: $1'],
    [/^✓ قيمة المخزون في الدفتر = قيمة حركات المخزون: ([\d,.]+)$/, '✓ Inventory value in the books = stock movement value: $1'],
    [/^✓ مطابق آخر الفترة ([\d,.]+) = حقوق الملكية في المركز المالي ([\d,.]+)$/, '✓ Ties: closing $1 = equity on the statement of financial position $2'],
    [/^✓ مطابق الإيرادات ([\d,.]+) − تكلفة الإيرادات ([\d,.]+) = مجمل الربح ([\d,.]+)$/, '✓ Ties: revenue $1 − cost of revenue $2 = gross profit $3'],
    [/^✓ مطابق حقوق الملكية أول الفترة ([\d,.]+) \+ ربح الفترة ([\d,.]+) \+ حركات ([\d,.]+) = آخر الفترة ([\d,.]+)$/, '✓ Ties: opening equity $1 + period profit $2 + movements $3 = closing $4'],
    [/^✓ مطابق مجمل الربح ([\d,.]+) − المصروفات ([\d,.]+) − التمويل ([\d,.]+) − الضريبة ([\d,.]+) = صافي ربح الفترة ([\d,.]+)$/, '✓ Ties: gross profit $1 − expenses $2 − finance $3 − tax $4 = net profit for the period $5'],
    [/^✓ مطابق: الأصول = الخصوم \+ حقوق الملكية$/, '✓ Ties: assets = liabilities + equity'],
    [/^\((\d+) ورقة · ([\d,.]+) جنيه\)$/, '($1 cheques · $2 EGP)'],
    [/^(\d+) ورقة$/, '$1 cheques'],
    [/^(\d+) د$/, '$1 m'],
    [/^إضافة حساب تحت (.+)$/, 'Add account under $1'], [/^Add account under (.+) و(.+)$/, 'Add account under $1, $2'],
    [/^أقدم فاتورة: (.+) · (.+) · (\d+) يوم$/, 'Oldest invoice: $1 · $2 · $3 days'],
    [/^(\d+) فاتورة مستحقة$/, '$1 invoice due'],
    [/^نظرة مالية على الشركة · ملخص النشاط من (.+) إلى (.+)$/, 'Financial view of the company · Activity summary from $1 to $2'],
    [/^إيرادات ([\d,.]+) · تكلفة ([\d,.]+) · مصروفات ([\d,.]+)$/, 'Revenue $1 · Cost $2 · Expenses $3'],
    [/^هامش الربح (\d+)%$/, 'Profit margin $1%'],
    [/^(\d+) فاتورة بيع$/, '$1 sales invoices'],
    [/^(\d+) فاتورة شراء$/, '$1 purchase invoices'],
    [/^(\d+) مردود$/, '$1 returns'],
    [/^متوسط الفاتورة ([\d,.]+)$/, 'Average invoice $1'],
    [/^(\d+)% من المبيعات$/, '$1% of sales'],
    [/^(\d+) عميل عليهم رصيد$/, '$1 customers with a balance'],
    [/^(\d+) مورد لهم رصيد$/, '$1 suppliers with a balance'],
    [/^أكبر مدين: (.+)$/, 'Top debtor: $1'],
    [/^أكبر مدين (\d+)% من الإجمالي$/, 'Top debtor $1% of total'],
    [/^أكبر مستحق: (.+)$/, 'Top payable: $1'],
    [/^أكبر مستحق (\d+)% من الإجمالي$/, 'Top payable $1% of total'],
    [/^(\d+): ([\d.]+) س \(إجازة أسبوعية مدفوعة\)$/, '$1: $2 h (paid weekly rest)'],
    [/^(\d+): ([\d.]+) س$/, '$1: $2 h'],
    [/^· العارضة المتبقية (\d+) من (\d+)$/, '· Casual remaining $1 of $2'],
    [/^رصيد (\d{4}):$/, 'Balance $1:'],
    [/^المتبقي (\d+) يوم$/, 'Remaining $1 days'],
    [/^(.*?) · صفحة (\d+)$/, '$1 · Page $2'],
    [/^(.*?) · صفحة 1$/, '$1 · Page 1'],
    [/^(.*?)\(مدير\)$/, '$1(Admin)'],
    [/^ملخص شهر (.+)$/, 'Summary for $1'],
    [/^(\d[\d,.]*) ج\.م$/, '$1 EGP'],
    [/^(\d+) يوم$/, '$1 days'],
    [/^(\d+) ساعة$/, '$1 hours'],
    [/^(\d+) من (\d+) ساعة$/, '$1 of $2 hours'],
    [/^(\d+)% من مستهدف الشهر$/, '$1% of the monthly target'],
    [/^محصّل ([\d,.]+) \((\d+)%\)$/, 'Collected $1 ($2%)'],
    [/^متبقي ([\d,.]+)$/, 'Remaining $1'],
    [/^(\d+) فاتورة$/, '$1 invoices'],
    [/^✓ مطابق: تشغيلية (.*) \+ استثمارية (.*) \+ تمويلية (.*) = صافي التغير (.*)$/, '✓ Ties: operating $1 + investing $2 + financing $3 = net change $4'],
    [/^✓ مطابق: النقدية أول الفترة (.*) \+ صافي التغير (.*) = النقدية آخر الفترة (.*)$/, '✓ Ties: cash at start $1 + net change $2 = cash at end $3'],
    [/^✓ مطابق: النقدية آخر الفترة (.*) = أرصدة الخزائن والبنوك في الدفاتر$/, '✓ Ties: cash at end $1 = cash boxes and banks balances in the books'],
    [/^الفوائد والعمولات البنكية \((.*)\) محسوبة مصروف جوه صافي الربح، يعني ظاهرة في الأنشطة التشغيلية\. ده مسموح في معيار IAS 7، والبديل المسموح إنها تتحط في الأنشطة التمويلية\.$/, 'Bank interest and charges ($1) are included as an expense inside net profit, so they appear in operating activities. This is allowed under IAS 7; the permitted alternative is to show them under financing activities.'],
    [/^الماركات \((\d+)\)$/, 'Brands ($1)'],
    [/^المجموعات \((\d+)\)$/, 'Groups ($1)'],
    [/^اللي ليه رصيد \((\d+)\)$/, 'With balance ($1)'],
    [/^من غير تكلفة \((\d+)\)$/, 'Without cost ($1)'],
    [/^الكل \((\d+)\)$/, 'All ($1)'],
    [/^معروض (\d+)$/, 'Shown $1'],
    [/^كل الموظفين \((\d+)\)$/, 'All employees ($1)'],
    [/^حركة الفترة: (.+)$/, 'Period movement: $1'],
    [/^إقفال السنة (\d+)$/, 'Close year $1'],
    [/^سجل أصول ثابتة — سنة (\d+)$/, 'Fixed assets register — year $1'],
    [/^النطاق: من (.+) إلى (.+)$/, 'Range: $1 to $2'],
    [/^إجمالي اللي هيترحّل \((\d+) شهر\)$/, 'Total to post ($1 months)'],
    [/^(\d+) موظف دفتره مش معتمد: (.+)$/, '$1 employees have an unapproved book: $2'],
    [/^(RV-\d+) · (\d{4}-\d{2}-\d{2}) · نقدي$/, '$1 · $2 · Cash'],
    [/^(.+) · بتاريخ (.+)$/, '$1 · dated $2'],
    [/^يناير (\d{4})$/, 'January $1'],
    [/^فبراير (\d{4})$/, 'February $1'],
    [/^مارس (\d{4})$/, 'March $1'],
    [/^أبريل (\d{4})$/, 'April $1'],
    [/^مايو (\d{4})$/, 'May $1'],
    [/^يونيو (\d{4})$/, 'June $1'],
    [/^يوليو (\d{4})$/, 'July $1'],
    [/^أغسطس (\d{4})$/, 'August $1'],
    [/^سبتمبر (\d{4})$/, 'September $1'],
    [/^أكتوبر (\d{4})$/, 'October $1'],
    [/^نوفمبر (\d{4})$/, 'November $1'],
    [/^ديسمبر (\d{4})$/, 'December $1'],
    [/^مستحقات ومستقطعات (\d{4}-\d{2})$/, 'Dues and deductions $1'],
    // v821: جمل الرئيسية اللي بتتبني بالبيانات
    [/^أهلًا بك في (.+)$/, 'Welcome to $1'],
    [/^صافي مديونية العملاء = (\d+) \+ (\d+): ([\d,.]+)$/, 'Net customer receivables = $1 + $2: $3'],
    [/^مديونية العملاء = (\d+) \+ (\d+)$/, 'Customer receivables = $1 + $2'],
    [/^دفعات مقدمة: ([\d,.]+)$/, 'Advances: $1'],
    [/^مديونية العملاء = (\d+) \+ (\d+): ([\d,.]+)$/, 'Customer receivables = $1 + $2: $3'],
    [/^المخرجات ([\d,.]+) − المدخلات ([\d,.]+)$/, 'Output $1 − input $2'],
    [/^من إجمالي$/, 'of total'],
    [/^· خدمات$/, '· Services'],
    [/^([\d,]+) حساب معروض من ([\d,]+) في الشجرة$/, '$1 of $2 accounts shown in the tree'],
    [/^· آخر نسخة: (.+)$/, '· Last backup: $1'],
    [/^إيراد (.+) أعلى من (.+) بـ (\d+)%$/, 'Revenue in $1 is $3% above $2'],
    // v822: أنماط متكررة (تفاصيل/ذمة/فحص/مبالغ بالجنيه)
    [/^تفاصيل (.+)$/, 'Details of $1'],
    [/^ذمة: (.+)$/, 'Due: $1'],
    [/^آخر فحص (.+)$/, 'Last check $1'],
    [/^([\d,.]+) جنيه$/, 'EGP $1'],
    [/^([\d,.]+) جنيه \((.+)\)$/, 'EGP $1 ($2)'],
    [/^([\d,.]+) جنيه مرة واحدة$/, 'EGP $1 one-off'],
    [/^([\d,]+) حساب shown من ([\d,]+) في الشجرة$/, '$1 of $2 accounts shown in the tree'],
    [/^(.*)\(ج\.م\)$/, '$1(EGP)'],
    [/^مسح الحركة: ([\d,]+) صف في ([\d,]+) جدول · باقي: ([\d,]+) · نسخة أمان #(\d+)$/, 'Cleared movement: $1 rows in $2 tables · remaining: $3 · safety backup #$4'],
    [/^مسح الحركة: ([\d,]+) صف في ([\d,]+) جدول$/, 'Cleared movement: $1 rows in $2 tables'],
    [/^(\d+) من (\d+) \((\d+)%\)$/, '$1 of $2 ($3%)'],
    [/^(\d+) صنف$/, '$1 items'],
    [/^(\d+) عميل$/, '$1 customers'],
    [/^(\d+) مورد$/, '$1 suppliers'],
    [/^(\d+) فاتورة$/, '$1 invoices'],
    [/^(\d+) أصل$/, '$1 assets'],
    [/^(.+) — دليل ترتيب التهيئة خطوة بخطوة$/, '$1 — step-by-step setup guide'],
  ];
  function trCore(s) {
    var raw = String(s);
    var k = norm(raw);
    if (!k) return s;
    var v = dict[k];
    if (v) {
      var rep0 = raw.replace(k, v);
      // نص فيه سطور/مسافات زيادة: المفتاح المخزّن مطبّع، فبنستبدل النص نفسه بعد التشذيب
      if (rep0 === raw) rep0 = raw.replace(raw.trim(), v);
      return rep0;
    }
    for (var i = 0; i < RULES.length; i++) {
      var m = k.match(RULES[i][0]);
      if (m) {
        var rep = RULES[i][1];
        for (var g = m.length - 1; g >= 1; g--) rep = rep.split('$' + g).join(m[g]);
        for (var kk in dict) { if (kk.length >= 5 && rep.indexOf(kk) >= 0) rep = repWord(rep, kk, dict[kk]); }
        return raw.replace(k, rep);
      }
    }
    // لافتة منتهية بنقطتين: «رقم السند:» -> قاموس + «:»
    var mc = /^(.+):$/.exec(k);
    if (mc && dict[mc[1]]) return raw.replace(k, dict[mc[1]] + ':');
    // سطر توقيع: «المحاسب: ______»
    var ms = /^(.+?):\s*(_+)$/.exec(k);
    if (ms && dict[ms[1]]) return dict[ms[1]] + ': ' + ms[2];
    return s;
  }
  var PH = [
    // v830: شيلنا بادئات الأعمدة (مسلسل/التاريخ/العميل/المندوب/الفرع) — كانت بتلخبط نص زي «التاريخ والوقت»،
    // وعناوين الأعمدة بقت في القاموس بمفاتيح كاملة
    [' · كل الفروع', ' · All branches'],
    ['من تاريخ', 'From date'],

    [' ج.م', ' EGP'],
    ['ج.م', 'EGP'],
    [' م.', ' PM.'],
    [' ص.', ' AM.'],
    [' أسبوع ', ' week '],
    [' (س)', ' (h)'],
    ['س)', 'h)'],['رصيد افتتاحي - ', 'Opening balance - '], ['أصل ثابت افتتاحي - ', 'Opening fixed asset - ']];
  var DIG = { '\u0660': '0', '\u0661': '1', '\u0662': '2', '\u0663': '3', '\u0664': '4', '\u0665': '5', '\u0666': '6', '\u0667': '7', '\u0668': '8', '\u0669': '9' };

  // خريطة أسماء الحسابات القياسية: عرض فقط في الوضع الإنجليزي، والبيانات المخزّنة ما تتغيرش
  var ACCT = {
    'الأصول': 'Assets',
    'النقدية وما في حكمها': 'Cash and cash equivalents',
    'الخزائن': 'Cash boxes',
    'الصندوق الرئيسي': 'Main cash box',
    'الخزينه الفرعية': 'Secondary cash box',
    'البنوك': 'Banks',
    'حساب بنكي عام': 'General bank account',
    'البنك الأهلي المصري': 'National Bank of Egypt',
    'بنك العربي': 'Arab Bank',
    'البنك العربي الأفريقي': 'Arab African International Bank',
    'المحافظ الإلكترونية': 'E-wallets',
    'أوراق القبض': 'Cheques receivable',
    'شيكات تحت التحصيل': 'Cheques under collection',
    'العملاء': 'Accounts receivable',
    'مخصص ديون مشكوك فيها': 'Allowance for doubtful debts',
    'المخزون': 'Inventory',
    'مخزون البضاعة': 'Merchandise inventory',
    'بضاعة بالطريق': 'Goods in transit',
    'أرصدة مدينة أخرى': 'Other receivables',
    'ضريبة القيمة المضافة (مدخلات)': 'VAT (input)',
    'ضريبة خصم وإضافة مستحقة للمصلحة': 'Withholding tax payable',
    'ض. قيمة مضافة': 'VAT',
    'ض. خصم واضافة': 'Withholding',
    '% هامش الربح': 'Profit margin %',
    'ضريبة خصم وإضافة': 'Withholding tax (deducted by customers from our payments)',
    'مدينون (أرصدة مدينة متنوعة)': 'Debtors (sundry receivables)',
    'مصروفات ودفعات مقدمة': 'Prepaid expenses and advances',
    'مصروفات مدفوعة مقدمًا': 'Prepaid expenses',
    'دفعات مقدمة للموردين': 'Advances to suppliers',
    'سلف العاملين': 'Employee advances',
    'عهدة الموظفين': 'Employee custody',
    'الأصول الثابتة (التكلفة)': 'Fixed assets (cost)',
    'الأصول الثابتة': 'Fixed assets',
    'مجمع إهلاك الأصول الثابتة': 'Accumulated depreciation - fixed assets',
    'أصول غير ملموسة': 'Intangible assets',
    'مجمع إهلاك الأصول غير الملموسة': 'Accumulated amortisation - intangible assets',
    'استثمارات طويلة الأجل': 'Long-term investments',
    'الخصوم': 'Liabilities',
    'الموردون والدائنون': 'Suppliers and creditors',
    'الموردون': 'Accounts payable',
    'بضاعة مستلمة لم تُفوتر': 'Goods received not invoiced',
    'أوراق الدفع': 'Notes payable',
    'التزامات ضريبية': 'Tax liabilities',
    'ضريبة القيمة المضافة (مخرجات)': 'VAT (output)',
    'التزامات الموظفين': 'Employee liabilities',
    'ذمم الموظفين (رواتب وسلف)': 'Employee dues (salaries and advances)',
    'تأمينات وضرائب مستحقة': 'Insurance and taxes payable',
    'التزامات أخرى': 'Other liabilities',
    'مصروفات مستحقة': 'Accrued expenses',
    'دفعات مقدمة من العملاء': 'Advances from customers',
    'قروض قصيرة الأجل': 'Short-term loans',
    'التزامات غير متداولة': 'Non-current liabilities',
    'قروض طويلة الأجل': 'Long-term loans',
    'مخصصات': 'Provisions',
    'حقوق الملكية': 'Equity',
    'رأس المال': 'Capital',
    'أرباح مرحّلة': 'Retained earnings',
    'جاري الشركاء': 'Partners\' current accounts',
    'احتياطيات': 'Reserves',
    'أرصدة افتتاحية': 'Opening balances',
    'الإيرادات': 'Revenue',
    'إيرادات المبيعات': 'Sales revenue',
    'مردودات المبيعات': 'Sales returns',
    'خصم مسموح به': 'Discount allowed',
    'إيرادات أخرى': 'Other income',
    'فوائد دائنة': 'Interest income',
    'جزاءات وخصومات الموظفين': 'Employee penalties and deductions',
    'تكلفة المبيعات': 'Cost of sales',
    'تكلفة البضاعة المباعة': 'Cost of goods sold',
    'تسويات وفروق المخزون': 'Stock adjustments and differences',
    'هالك طبيعي': 'Normal shrinkage',
    'تالف وخسائر غير عادية': 'Damage and abnormal losses',
    'المصروفات': 'Expenses',
    'الرواتب والأجور': 'Salaries and wages',
    'إيجارات': 'Rent',
    'كهرباء ومياه واتصالات': 'Electricity, water and communications',
    'مواصلات وانتقالات': 'Transport and travel',
    'تأمينات اجتماعية (حصة صاحب العمل)': 'Social insurance (employer share)',
    'مصروف إهلاك الأصول الثابتة': 'Depreciation - fixed assets',
    'مصروف إهلاك الأصول غير الملموسة': 'Amortisation - intangible assets',
    'مصروفات ومشتريات أخرى': 'Other expenses and purchases',
    'مصاريف بيع وتوزيع': 'Selling and distribution expenses',
    'مصاريف تمويلية وضرائب': 'Finance costs and taxes',
    'مصاريف تمويلية': 'Finance costs',
    'فوائد وعمولات بنكية': 'Bank interest and charges',
    'عمولات تحصيل وإيداع شيكات': 'Cheque collection and deposit fees',
    'فوائد مدينة (على البنك)': 'Interest expense (overdraft)',
    'فروق عملة': 'Foreign exchange differences',
    'ضريبة الدخل': 'Income tax',
  };
  var ACCT_KEYS = Object.keys(ACCT).sort(function (a, b) { return b.length - a.length; });
  // v818: استبدال كلمة كاملة بس — عشان ما نلزقش ترجمة جوه كلمة عربية تانية
  function repWord(str, key, val) {
    try {
      var esc = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      var re = new RegExp('(^|[^\\u0600-\\u06FF])(' + esc + ')(?![\\u0600-\\u06FF])', 'g');
      return str.replace(re, function (_, a, b) { return a + val; });
    } catch (e) { return str; }
  }
  function acctMap(s) {
    if (ACCT[s]) return ACCT[s];
    var m = s.match(/^(\d{1,8})\s*[-—]?\s*(.+)$/);
    if (m) {
      var rest = m[2];
      if (ACCT[rest]) return m[1] + ' — ' + ACCT[rest];
      var parts = rest.split(/\s+[-—]\s+/);
      if (parts.length > 1 && ACCT[parts[0]]) { parts[0] = ACCT[parts[0]]; return m[1] + ' — ' + parts.join(' - '); }
    }
    return null;
  }
  function fixNum(s) { return String(s).replace(/[\u0660-\u0669]/g, function (c) { return DIG[c] || c; }).replace(/\u060C/g, ','); }
  function trText(s) {
    // أسماء الحسابات (ومعاها الكود) بتتترجم الأول، عشان الترجمة الجزئية لكلمة زي «ضريبة» ما تخلطش الاسم
    var am0 = acctMap(norm(s));
    if (am0) { return fixNum(String(s).replace(norm(s), am0)); }
    var out = trCore(s);
    if (out === s) {
      var am = acctMap(norm(out));
      if (am) { return fixNum(out.replace(norm(out), am)); }
      // v823: لاحقات العملة/الوحدة تتطبّق في آخر النص بس (أو أوله لو بادئة معروفة) — مش جوه أي جملة
      for (var i = 0; i < PH.length; i++) {
        var pk = PH[i][0], pv = PH[i][1];
        if (out.length > 60) continue;
        if (pk.length && out.slice(-pk.length) === pk) out = out.slice(0, out.length - pk.length) + pv;
        else if (pk.length && out.slice(0, pk.length) === pk) out = pv + out.slice(pk.length);
      }
    }
    return fixNum(out);
  }
  var SKIP = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, CODE: 1, PRE: 1 };
  var busy = false, pending = false;
  function walk(root) {
    if (lang !== 'en' || !root || busy) return;
    if (root.nodeType === 3) { walk(root.parentNode); return; }
    if (root.nodeType === 1 && root.matches && root.matches('[data-no-i18n]')) return;
    busy = true;
    try {
      var nodes = [], n;
      var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
      while ((n = w.nextNode())) nodes.push(n);
      for (var i = 0; i < nodes.length; i++) {
        var t = nodes[i], p = t.parentNode;
        if (!p || SKIP[p.nodeName]) continue;
        if (p.closest && p.closest('[data-no-i18n]')) continue;
        var v = trText(t.nodeValue);
        if (v !== t.nodeValue) t.nodeValue = v;
      }
      var els = root.querySelectorAll ? root.querySelectorAll('[placeholder],[title],[aria-label]') : [];
      for (var j = 0; j < els.length; j++) {
        for (var a = 0; a < 3; a++) {
          var at = ['placeholder', 'title', 'aria-label'][a];
          var av = els[j].getAttribute(at);
          if (!av) continue;
          var tv = trText(av);
          if (tv !== av) els[j].setAttribute(at, tv);
        }
      }
    } finally { busy = false; if (pending) { pending = false; setTimeout(function () { walk(document.body); }, 0); } }
  }
  function applyDir() {
    var h = document.documentElement;
    h.setAttribute('dir', lang === 'en' ? 'ltr' : 'rtl');
    h.setAttribute('lang', lang === 'en' ? 'en' : 'ar');
    if (lang === 'en') h.classList.add('lang-en'); else h.classList.remove('lang-en');
    if (lang === 'en') { var t = dict[norm(document.title)]; if (t) document.title = t; }
  }
  window.I18N = {
    lang: lang,
    t: function (s) { return lang === 'en' ? trText(s) : s; },
    toggle: function () { try { localStorage.setItem(KEY, lang === 'en' ? 'ar' : 'en'); } catch (e) {} location.reload(); },
    apply: function (root) { walk(root || document.body); }
  };
  window.toggleLang = window.I18N.toggle;
  applyDir();
  var obs = new MutationObserver(function (muts) {
    if (lang !== 'en') return;
    if (busy) { pending = true; return; }
    for (var i = 0; i < muts.length; i++) {
      var m = muts[i];
      if (m.type === 'childList') { for (var j = 0; j < m.addedNodes.length; j++) walk(m.addedNodes[j]); }
      else if (m.type === 'characterData') walk(m.target.parentNode);
    }
  });
  function start() { try { obs.observe(document.body, { childList: true, subtree: true, characterData: true }); } catch (e) {} walk(document.body); if (lang === 'en') { var tt = dict[norm(document.title)]; if (tt) document.title = tt; } }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
