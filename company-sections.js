'use strict';

// Shared catalog. The anchor is the first route of the existing navigation group.
const COMPANY_SECTIONS = Object.freeze([
  ['home', 'الرئيسية', 'acc_dash'], ['opening', 'الأرصدة الافتتاحية', 'acc_opening'],
  ['posting', 'القيد المركزي', 'acc_ob_central'], ['inventory', 'الأصناف والمخازن', 'acc_items'],
  ['customers', 'العملاء', 'acc_customers'], ['suppliers', 'الموردون', 'acc_suppliers'],
  ['sales', 'المبيعات', 'acc_sales'], ['purchases', 'المشتريات', 'acc_purchases'],
  ['treasury', 'الخزينة والبنوك', 'acc_vouchers'], ['settlements', 'التسويات', 'acc_bankrecon'],
  ['receivables', 'أوراق القبض', 'acc_chq_recv'], ['payables', 'أوراق الدفع', 'acc_chq_pay'],
  ['accounting', 'المحاسبة', 'acc_chart'], ['financials', 'القوائم المالية', 'acc_fs_income'],
  ['assets', 'الأصول الثابتة', 'acc_assets'], ['employees', 'الموظفون', 'attendance'],
  ['reports', 'التقارير', 'acc_customrep'], ['admin', 'الإدارة', 'settings'],
].map(Object.freeze));

if (typeof module !== 'undefined') module.exports = COMPANY_SECTIONS;
