'use strict';

// Company roles. `sections: null` means every section the company itself has switched on.
const COMPANY_ROLES = Object.freeze([
  { id: 'admin', label: 'مدير', sections: null },
  { id: 'accountant', label: 'محاسب', sections: ['home', 'opening', 'posting', 'inventory', 'customers', 'suppliers', 'sales', 'purchases', 'treasury', 'settlements', 'receivables', 'payables', 'accounting', 'financials', 'assets', 'reports'] },
  { id: 'sales', label: 'مبيعات', sections: ['home', 'customers', 'sales'] },
  { id: 'storekeeper', label: 'أمين مخزن', sections: ['home', 'inventory'] },
  { id: 'hr', label: 'موارد بشرية', sections: ['home', 'employees'] },
  { id: 'employee', label: 'موظف', sections: ['home', 'employees'] },
].map(Object.freeze));

if (typeof module !== 'undefined') module.exports = COMPANY_ROLES;
