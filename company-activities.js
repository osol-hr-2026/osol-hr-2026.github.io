'use strict';

// نشاط الشركة (v905): العميل بيختار نشاطه مرة واحدة، والبرنامج بيفتح أقسام النشاط ده بس.
// كل نشاط له دورة عمل مختلفة، والأقسام المشتركة (محاسبة/خزينة/تقارير) موجودة في الكل.
// اللي لسه مش مبني في النشاط بيظهر باسمه ومكتوب عليه «قريباً في سند».
const BASE = ['home', 'opening', 'posting', 'inventory', 'customers', 'suppliers', 'sales', 'purchases',
  'treasury', 'settlements', 'receivables', 'payables', 'accounting', 'financials', 'assets', 'employees', 'reports', 'admin'];

const COMPANY_ACTIVITIES = [
  {
    id: 'contracting',
    name: 'المقاولات',
    short: 'مشروعات وجداول كميات ومستخلصات',
    desc: 'عقد ومشروع ← جدول كميات ← مستخلصات ← فواتير ومقاولي باطن',
    // دورة المقاولات: مفيش مخازن للبيع، والتكلفة بتتجمع على بنود العقد
    sections: BASE.filter((s) => s !== 'inventory'),
    contracting: true,
    modules: ['المشروعات وجداول الكميات', 'المستخلصات والتأمين والمقدمة', 'تكلفة كل بند من فواتير الشراء وسندات الصرف', 'مقاولو الباطن كموردين'],
    upcoming: [],
  },
  {
    id: 'hospitals',
    name: 'المستشفيات',
    short: 'مرضى وزيارات وخدمات طبية',
    desc: 'مرضى وزيارات وخدمات طبية ← فواتير ← خزينة وحسابات وتقارير',
    // دورة المستشفى: فواتير خدمات على العملاء، مفيش مقاولات ولا مستخلصات
    sections: BASE.filter((s) => s !== 'inventory').concat(['inventory']),
    contracting: false,
    modules: ['العملاء والفواتير والتحصيل', 'المخازن والصيدلية', 'الموظفون والرواتب', 'الخزينة والحسابات والتقارير'],
    upcoming: ['المرضى وملفاتهم', 'الزيارات والعيادات', 'الأطباء والتخصصات', 'الخدمات والأسعار الطبية', 'التأمين والمطالبات'],
  },
  {
    id: 'trading',
    name: 'الشركات التجارية الصغيرة والمتوسطة',
    short: 'بيع وشراء ومخازن وتحصيل',
    desc: 'أصناف ومخازن ← بيع وشراء ← تحصيل ودفع ← تقارير',
    // الدورة التجارية الكاملة: مخازن وأسعار وبيع وشراء
    sections: BASE.slice(),
    contracting: false,
    modules: ['الأصناف والمخازن والأسعار', 'فواتير البيع والشراء والمردودات', 'العملاء والموردون والتحصيل', 'الخزينة والحسابات والتقارير'],
    upcoming: [],
  },
];

const ACTIVITY_IDS = COMPANY_ACTIVITIES.map((a) => a.id);
const activityById = (id) => COMPANY_ACTIVITIES.find((a) => a.id === id) || null;

if (typeof module !== 'undefined') module.exports = { COMPANY_ACTIVITIES, ACTIVITY_IDS, activityById };
