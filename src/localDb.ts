// Local Browser Database (localStorage persistent SQLite replica)
// This ensures 100% functionality when deployed to static or serverless environments (like Vercel)

export interface LocalUser {
  id: number;
  username: string;
  name: string;
  role: string;
  permissions: string[];
}

export interface LocalSupplier {
  id: number;
  name: string;
  phone: string;
  address: string;
}

export interface LocalItem {
  id: number;
  barcode: string;
  name: string;
  purchase_price: number;
  retail_price: number;
  wholesale_price: number;
  quantity: number;
  unit: string;
  low_stock_limit: number;
  is_unlimited: number; // 0 or 1
  category?: string;
  supplier_id?: number | null;
  supplier_name?: string | null;
}

export interface LocalInvoice {
  id: number;
  invoice_number: string;
  type: "sales" | "purchases";
  date: string;
  customer_supplier_name: string;
  payment_source: string;
  sale_type?: string | null;
  subtotal: number;
  tax: number;
  discount: number;
  total: number;
  paid: number;
  remaining: number;
  created_by: string;
  created_at: string;
  status?: string; // e.g. 'active', 'returned'
}

export interface LocalInvoiceItem {
  id: number;
  invoice_id: number;
  barcode: string;
  name: string;
  quantity: number;
  unit: string;
  price: number;
  cost_price: number;
  total: number;
  returned_quantity: number;
}

export interface LocalLog {
  id: number;
  timestamp: string;
  user: string;
  action: string;
  details: string;
}

export interface LocalPartner {
  id: number;
  name: string;
  fixed_profit_percentage: number;
  purchase_percentage: number;
}

export interface LocalExpense {
  id: number;
  title: string;
  amount: number;
  date: string;
  category: string;
  notes: string;
}

export interface LocalAudit {
  id: number;
  timestamp: string;
  audited_by: string;
  total_items: number;
  net_deficit: number;
  net_surplus: number;
  notes: string;
}

export interface LocalAuditItem {
  id: number;
  audit_id: number;
  barcode: string;
  name: string;
  system_qty: number;
  actual_qty: number;
  difference: number;
  cost_price: number;
  loss_surplus_value: number;
}

// Key names
const KEYS = {
  USERS: "ymarket_users",
  SUPPLIERS: "ymarket_suppliers",
  ITEMS: "ymarket_items",
  INVOICES: "ymarket_invoices",
  INVOICE_ITEMS: "ymarket_invoice_items",
  LOGS: "ymarket_logs",
  PARTNERS: "ymarket_partners",
  EXPENSES: "ymarket_expenses",
  SETTINGS: "ymarket_settings",
  AUDITS: "ymarket_audits",
  AUDIT_ITEMS: "ymarket_audit_items",
};

// Helper getter & setter
function getJson<T>(key: string, defaultVal: T): T {
  const val = localStorage.getItem(key);
  if (!val) return defaultVal;
  try {
    return JSON.parse(val);
  } catch {
    return defaultVal;
  }
}

function setJson<T>(key: string, data: T) {
  localStorage.setItem(key, JSON.stringify(data));
}

// Seeds if empty
export function initLocalDb() {
  // 1. Settings
  const settings = getJson<Record<string, string>>(KEYS.SETTINGS, {});
  if (Object.keys(settings).length === 0) {
    setJson(KEYS.SETTINGS, {
      market_name: "سوبرماركت المدينة المنورة",
      market_phone: "01099887766",
      market_address: "المنطقة الوسطى، المدينة المنورة",
      tax_rate: "14",
      currency: "ج.م",
      receipt_footer: "شكراً لزيارتكم! يسعدنا تقديم أفضل الخدمات لكم دائماً.",
    });
  }

  // 2. Users
  const users = getJson<any[]>(KEYS.USERS, []);
  if (users.length === 0) {
    setJson(KEYS.USERS, [
      {
        id: 1,
        username: "admin",
        password: "admin123",
        name: "أحمد المدير العام",
        role: "admin",
        permissions: ["sales", "purchases", "items", "suppliers", "reports", "users"],
      },
      {
        id: 2,
        username: "cashier",
        password: "cashier123",
        name: "محمود الكاشير",
        role: "cashier",
        permissions: ["sales"],
      },
      {
        id: 3,
        username: "store",
        password: "store123",
        name: "سعيد أمين المخزن",
        role: "storekeeper",
        permissions: ["purchases", "items", "suppliers"],
      },
      {
        id: 4,
        username: "innocode",
        password: "yrcode",
        name: "مبرمج النظام (InnoCode)",
        role: "developer",
        permissions: ["sales", "purchases", "items", "suppliers", "reports", "users", "developer"],
      },
    ]);
  }

  // 3. Suppliers
  const suppliers = getJson<LocalSupplier[]>(KEYS.SUPPLIERS, []);
  if (suppliers.length === 0) {
    setJson(KEYS.SUPPLIERS, [
      { id: 1, name: "شركة الوداد لتجارة الجملة", phone: "01099887766", address: "شارع رمسيس، القاهرة" },
      { id: 2, name: "مصنع النور للصناعات الغذائية", phone: "01222334455", address: "المنطقة الصناعية، 6 أكتوبر" },
      { id: 3, name: "الشركة المصرية المتحدة للمشروبات", phone: "01144556677", address: "ش جسر السويس، عين شمس" },
    ]);
  }

  // 4. Items (Products)
  const items = getJson<LocalItem[]>(KEYS.ITEMS, []);
  if (items.length === 0) {
    setJson(KEYS.ITEMS, [
      {
        id: 1,
        barcode: "6223000101111",
        name: "جبنة عبور لاند فيتا 500ج",
        purchase_price: 24.0,
        retail_price: 30.0,
        wholesale_price: 28.0,
        quantity: 45,
        unit: "علبة",
        low_stock_limit: 15,
        is_unlimited: 0,
      },
      {
        id: 2,
        barcode: "6221000112222",
        name: "حليب جهينة كامل الدسم 1 لتر",
        purchase_price: 28.0,
        retail_price: 38.0,
        wholesale_price: 35.0,
        quantity: 9,
        unit: "علبة",
        low_stock_limit: 15,
        is_unlimited: 0,
      },
      {
        id: 3,
        barcode: "6224000334444",
        name: "أرز المطبخ ممتاز 1 كيلو",
        purchase_price: 22.0,
        retail_price: 28.0,
        wholesale_price: 26.0,
        quantity: 110,
        unit: "كيلو",
        low_stock_limit: 20,
        is_unlimited: 0,
      },
      {
        id: 4,
        barcode: "6221034567890",
        name: "كوكا كولا كانز 330 مل",
        purchase_price: 7.0,
        retail_price: 10.0,
        wholesale_price: 9.0,
        quantity: 150,
        unit: "قطعة",
        low_stock_limit: 30,
        is_unlimited: 0,
      },
      {
        id: 5,
        barcode: "6221054321098",
        name: "كرتونة مياه نستله 20 زجاجة",
        purchase_price: 60.0,
        retail_price: 80.0,
        wholesale_price: 75.0,
        quantity: 4,
        unit: "كرتونة",
        low_stock_limit: 10,
        is_unlimited: 0,
      },
      {
        id: 6,
        barcode: "6222012345678",
        name: "شوكولاتة جالاكسي بالبندق",
        purchase_price: 12.0,
        retail_price: 18.0,
        wholesale_price: 16.0,
        quantity: 12,
        unit: "قطعة",
        low_stock_limit: 25,
        is_unlimited: 0,
      },
    ]);
  }

  // 5. Partners
  const partners = getJson<LocalPartner[]>(KEYS.PARTNERS, []);
  if (partners.length === 0) {
    setJson(KEYS.PARTNERS, [
      { id: 1, name: "الحاج أبو بكر (شريك تمويل)", fixed_profit_percentage: 25.0, purchase_percentage: 5.0 },
      { id: 2, name: "المهندس شريف (شريك مؤسس)", fixed_profit_percentage: 15.0, purchase_percentage: 0.0 },
      { id: 3, name: "الأستاذة مروة (مستثمر صامت)", fixed_profit_percentage: 10.0, purchase_percentage: 2.0 },
    ]);
  }

  // 6. Expenses
  const expenses = getJson<LocalExpense[]>(KEYS.EXPENSES, []);
  if (expenses.length === 0) {
    const todayStr = new Date().toISOString().split("T")[0];
    setJson(KEYS.EXPENSES, [
      { id: 1, title: "شراء ثلاجة عرض ألبان رئيسية", amount: 14500.0, date: todayStr, category: "شراء جهاز", notes: "ثلاجة توشيبا 30 قدم جديدة" },
      { id: 2, title: "أعمال صيانة وإصلاح التكييف المركزي", amount: 650.0, date: todayStr, category: "صيانة", notes: "تعبئة الفريون وتغيير فلتر الهواء" },
      { id: 3, title: "تكلفة لافتة المحل الخارجية المضيئة", amount: 3200.0, date: todayStr, category: "بناء", notes: "لوحة ليد أكريليك باسم سوبرماركت المدينة" },
    ]);
  }

  // 7. Invoices & Invoices Items (Historic seed so dashboard analytics shows graphs)
  const invoices = getJson<LocalInvoice[]>(KEYS.INVOICES, []);
  if (invoices.length === 0) {
    const pastDateStr = (daysAgo: number) => {
      const d = new Date();
      d.setDate(d.getDate() - daysAgo);
      return d.toISOString().split("T")[0];
    };
    const dateToday = pastDateStr(0);

    const seededInvoices: LocalInvoice[] = [
      {
        id: 1,
        invoice_number: "PINV-1001",
        type: "purchases",
        date: pastDateStr(3),
        customer_supplier_name: "شركة الوداد لتجارة الجملة",
        payment_source: "main_safe",
        sale_type: null,
        subtotal: 1500.0,
        tax: 150.0,
        discount: 50.0,
        total: 1600.0,
        paid: 1600.0,
        remaining: 0.0,
        created_by: "admin",
        created_at: pastDateStr(3) + "T10:00:00Z",
        status: "active",
      },
      {
        id: 2,
        invoice_number: "SINV-2001",
        type: "sales",
        date: pastDateStr(2),
        customer_supplier_name: "عميل كاش",
        payment_source: "cash_register",
        sale_type: "retail",
        subtotal: 170.0,
        tax: 17.0,
        discount: 10.0,
        total: 177.0,
        paid: 200.0,
        remaining: 0.0,
        created_by: "admin",
        created_at: pastDateStr(2) + "T14:30:00Z",
        status: "active",
      },
      {
        id: 3,
        invoice_number: "SINV-2002",
        type: "sales",
        date: pastDateStr(1),
        customer_supplier_name: "عميل جملة (محلات النجمة)",
        payment_source: "cash_register",
        sale_type: "wholesale",
        subtotal: 635.0,
        tax: 0.0,
        discount: 35.0,
        total: 600.0,
        paid: 600.0,
        remaining: 0.0,
        created_by: "cashier",
        created_at: pastDateStr(1) + "T16:45:00Z",
        status: "active",
      },
      {
        id: 4,
        invoice_number: "SINV-2003",
        type: "sales",
        date: dateToday,
        customer_supplier_name: "عميل نقدي افتراضي",
        payment_source: "cash_register",
        sale_type: "retail",
        subtotal: 214.0,
        tax: 20.0,
        discount: 0.0,
        total: 234.0,
        paid: 234.0,
        remaining: 0.0,
        created_by: "admin",
        created_at: dateToday + "T11:15:00Z",
        status: "active",
      },
    ];

    const seededInvoiceItems: LocalInvoiceItem[] = [
      // PINV-1001 items
      { id: 1, invoice_id: 1, barcode: "6224000334444", name: "أرز المطبخ ممتاز 1 كيلو", quantity: 50, unit: "كيلو", price: 22.0, cost_price: 22.0, total: 1100.0, returned_quantity: 0 },
      { id: 2, invoice_id: 1, barcode: "6221054321098", name: "كرتونة مياه نستله 20 زجاجة", quantity: 5, unit: "كرتونة", price: 60.0, cost_price: 60.0, total: 300.0, returned_quantity: 0 },
      // SINV-2001 items
      { id: 3, invoice_id: 2, barcode: "6223000101111", name: "جبنة عبور لاند فيتا 500ج", quantity: 3, unit: "علبة", price: 30.0, cost_price: 24.0, total: 90.0, returned_quantity: 0 },
      { id: 4, invoice_id: 2, barcode: "6221034567890", name: "كوكا كولا كانز 330 مل", quantity: 8, unit: "قطعة", price: 10.0, cost_price: 7.0, total: 80.0, returned_quantity: 0 },
      // SINV-2002 items
      { id: 5, invoice_id: 3, barcode: "6221000112222", name: "حليب جهينة كامل الدسم 1 لتر", quantity: 10, unit: "علبة", price: 35.0, cost_price: 28.0, total: 350.0, returned_quantity: 0 },
      { id: 6, invoice_id: 3, barcode: "6224000334444", name: "أرز المطبخ ممتاز 1 كيلو", quantity: 10, unit: "كيلو", price: 26.0, cost_price: 22.0, total: 260.0, returned_quantity: 0 },
      { id: 7, invoice_id: 3, barcode: "6222012345678", name: "شوكولاتة جالاكسي بالبندق", quantity: 2, unit: "قطعة", price: 16.0, cost_price: 12.0, total: 32.0, returned_quantity: 0 },
      // SINV-2003 items
      { id: 8, invoice_id: 4, barcode: "6223000101111", name: "جبنة عبور لاند فيتا 500ج", quantity: 2, unit: "علبة", price: 30.0, cost_price: 24.0, total: 60.0, returned_quantity: 0 },
      { id: 9, invoice_id: 4, barcode: "6221000112222", name: "حليب جهينة كامل الدسم 1 لتر", quantity: 3, unit: "علبة", price: 38.0, cost_price: 28.0, total: 114.0, returned_quantity: 0 },
      { id: 10, invoice_id: 4, barcode: "6221034567890", name: "كوكا كولا كانز 330 مل", quantity: 4, unit: "قطعة", price: 10.0, cost_price: 7.0, total: 40.0, returned_quantity: 0 },
    ];

    setJson(KEYS.INVOICES, seededInvoices);
    setJson(KEYS.INVOICE_ITEMS, seededInvoiceItems);
  }

  // 8. Logs
  const logs = getJson<LocalLog[]>(KEYS.LOGS, []);
  if (logs.length === 0) {
    setJson(KEYS.LOGS, [
      {
        id: 1,
        timestamp: new Date().toISOString(),
        user: "SYSTEM",
        action: "تهيئة قاعدة البيانات السحابية",
        details: "تم تهيئة قاعدة البيانات المحلية للمتصفح (Demo/Client Base) لضمان العمل بدون خادم خارجي.",
      },
    ]);
  }

  // 9. Audits
  getJson<LocalAudit[]>(KEYS.AUDITS, []);
  getJson<LocalAuditItem[]>(KEYS.AUDIT_ITEMS, []);
}

// Emulation services
export const dbMock = {
  // Login
  login: (body: any) => {
    const { username, password } = body;
    const users = getJson<any[]>(KEYS.USERS, []);
    const user = users.find(u => u.username === username && u.password === password);
    if (user) {
      // Log connection
      dbMock.addLog(user.name, "تسجيل دخول", `دخل المستخدم ${user.username} إلى النظام (محاكاة محلياً)`);
      const { password: _, ...sanitized } = user;
      return { success: true, user: sanitized };
    }
    return { success: false, message: "اسم المستخدم أو كلمة المرور غير صحيحة" };
  },

  // Logs
  getLogs: () => {
    return getJson<LocalLog[]>(KEYS.LOGS, []).slice(0, 300);
  },
  addLog: (user: string, action: string, details: string) => {
    const logs = getJson<LocalLog[]>(KEYS.LOGS, []);
    const newLog: LocalLog = {
      id: logs.length > 0 ? Math.max(...logs.map(l => l.id)) + 1 : 1,
      timestamp: new Date().toISOString(),
      user,
      action,
      details,
    };
    logs.unshift(newLog); // Put new at start
    setJson(KEYS.LOGS, logs);
    return newLog;
  },

  // Settings
  getSettings: () => {
    return getJson<Record<string, string>>(KEYS.SETTINGS, {});
  },
  saveSettings: (body: any) => {
    const { settings, user_name } = body;
    const current = getJson<Record<string, string>>(KEYS.SETTINGS, {});
    const updated = { ...current, ...settings };
    setJson(KEYS.SETTINGS, updated);
    dbMock.addLog(user_name || "المدير العام", "تعديل إعدادات المتجر", "تم تعديل إعدادات الهوية ومحددات البيع بالمتجر.");
    return { success: true };
  },

  // Users
  getUsers: () => {
    const users = getJson<any[]>(KEYS.USERS, []);
    return users.map(({ password: _, ...u }) => u);
  },
  addUser: (body: any) => {
    const { username, password, name, role, permissions, logCreator } = body;
    const users = getJson<any[]>(KEYS.USERS, []);
    const newId = users.length > 0 ? Math.max(...users.map(u => u.id)) + 1 : 1;
    const newUser = { id: newId, username, password, name, role, permissions: permissions || [] };
    users.push(newUser);
    setJson(KEYS.USERS, users);
    dbMock.addLog(logCreator || "المدير", "إضافة مستخدم", `تم إضافة مستخدم: ${name} (${username}) بصلاحية ${role}`);
    return { success: true, id: newId };
  },
  updateUser: (id: number, body: any) => {
    const { username, password, name, role, permissions, logCreator } = body;
    const users = getJson<any[]>(KEYS.USERS, []);
    const idx = users.findIndex(u => u.id === id);
    if (idx !== -1) {
      users[idx].username = username;
      users[idx].name = name;
      users[idx].role = role;
      users[idx].permissions = permissions || [];
      if (password) {
        users[idx].password = password;
      }
      setJson(KEYS.USERS, users);
      dbMock.addLog(logCreator || "المدير", "تعديل مستخدم", `تم تعديل بيانات المستخدم ID: ${id} واسمه ${name}`);
      return { success: true };
    }
    return { success: false, message: "المستخدم غير موجود" };
  },
  deleteUser: (id: number, logCreator: string) => {
    const users = getJson<any[]>(KEYS.USERS, []);
    const user = users.find(u => u.id === id);
    if (user) {
      const filtered = users.filter(u => u.id !== id);
      setJson(KEYS.USERS, filtered);
      dbMock.addLog(logCreator || "المدير", "حذف مستخدم", `تم حذف المستخدم ${user.name} رقم المعرف: ${id}`);
      return { success: true };
    }
    return { success: false, message: "المستخدم غير موجود" };
  },

  // Suppliers
  getSuppliers: () => {
    return getJson<LocalSupplier[]>(KEYS.SUPPLIERS, []);
  },
  addSupplier: (body: any) => {
    const { name, phone, address, logCreator } = body;
    const suppliers = getJson<LocalSupplier[]>(KEYS.SUPPLIERS, []);
    const newId = suppliers.length > 0 ? Math.max(...suppliers.map(s => s.id)) + 1 : 1;
    const newSup: LocalSupplier = { id: newId, name, phone, address };
    suppliers.unshift(newSup);
    setJson(KEYS.SUPPLIERS, suppliers);
    dbMock.addLog(logCreator || "المدير", "إضافة مورد", `تم إضافة المورد ${name}، هاتف: ${phone}`);
    return { success: true, id: newId };
  },
  updateSupplier: (id: number, body: any) => {
    const { name, phone, address, logCreator } = body;
    const suppliers = getJson<LocalSupplier[]>(KEYS.SUPPLIERS, []);
    const idx = suppliers.findIndex(s => s.id === id);
    if (idx !== -1) {
      suppliers[idx] = { id, name, phone, address };
      setJson(KEYS.SUPPLIERS, suppliers);
      dbMock.addLog(logCreator || "المدير", "تعديل مورد", `تم تعديل المورد ${name} رقم المعرف: ${id}`);
      return { success: true };
    }
    return { success: false, message: "المورد غير موجود" };
  },
  deleteSupplier: (id: number, logCreator: string) => {
    const suppliers = getJson<LocalSupplier[]>(KEYS.SUPPLIERS, []);
    const sup = suppliers.find(s => s.id === id);
    if (sup) {
      const filtered = suppliers.filter(s => s.id !== id);
      setJson(KEYS.SUPPLIERS, filtered);
      dbMock.addLog(logCreator || "المدير", "حذف مورد", `تم حذف المورد ${sup.name} رقم المعرف: ${id}`);
      return { success: true };
    }
    return { success: false, message: "المورد غير موجود" };
  },
