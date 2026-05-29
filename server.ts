import express from "express";
import path from "path";
import sqlite3 from "sqlite3";
import { createServer as createViteServer } from "vite";

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // Initialize SQLite Database
  const dbPath = path.join(process.cwd(), "database.sqlite");
  const db = new sqlite3.Database(dbPath);

  // Helper functions for Database Promises
  function dbRun(query: string, params: any[] = []): Promise<any> {
    return new Promise((resolve, reject) => {
      db.run(query, params, function (err) {
        if (err) reject(err);
        else resolve({ id: this.lastID, changes: this.changes });
      });
    });
  }

  function dbAll(query: string, params: any[] = []): Promise<any[]> {
    return new Promise((resolve, reject) => {
      db.all(query, params, (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });
  }

  function dbGet(query: string, params: any[] = []): Promise<any> {
    return new Promise((resolve, reject) => {
      db.get(query, params, (err, row) => {
        if (err) reject(err);
        else resolve(row);
      });
    });
  }

  // Set up Database Tables
  await dbRun(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE,
      password TEXT,
      name TEXT,
      role TEXT,
      permissions TEXT
    )
  `);

  await dbRun(`
    CREATE TABLE IF NOT EXISTS suppliers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT,
      phone TEXT,
      address TEXT
    )
  `);

  await dbRun(`
    CREATE TABLE IF NOT EXISTS items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      barcode TEXT UNIQUE,
      name TEXT,
      purchase_price REAL,
      retail_price REAL,
      wholesale_price REAL,
      quantity INTEGER,
      unit TEXT,
      low_stock_limit INTEGER,
      category TEXT DEFAULT 'عام'
    )
  `);

  await dbRun(`
    CREATE TABLE IF NOT EXISTS invoices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      invoice_number TEXT UNIQUE,
      type TEXT, -- 'sales' or 'purchases'
      date TEXT, -- YYYY-MM-DD
      customer_supplier_name TEXT,
      payment_source TEXT, -- 'cash_register' or 'main_safe'
      sale_type TEXT, -- 'retail' or 'wholesale'
      subtotal REAL,
      tax REAL,
      discount REAL,
      total REAL,
      paid REAL,
      remaining REAL,
      created_by TEXT,
      created_at TEXT
    )
  `);

  await dbRun(`
    CREATE TABLE IF NOT EXISTS invoice_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      invoice_id INTEGER,
      barcode TEXT,
      name TEXT,
      quantity INTEGER,
      unit TEXT,
      price REAL,
      cost_price REAL,
      total REAL,
      FOREIGN KEY (invoice_id) REFERENCES invoices (id) ON DELETE CASCADE
    )
  `);

  await dbRun(`
    CREATE TABLE IF NOT EXISTS logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      timestamp TEXT,
      user TEXT,
      action TEXT,
      details TEXT
    )
  `);

  await dbRun(`
    CREATE TABLE IF NOT EXISTS partners (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE,
      fixed_profit_percentage REAL DEFAULT 0,
      purchase_percentage REAL DEFAULT 0
    )
  `);

  await dbRun(`
    CREATE TABLE IF NOT EXISTS expenses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT,
      amount REAL,
      date TEXT,
      category TEXT,
      notes TEXT
    )
  `);

  try {
    await dbRun("ALTER TABLE invoices ADD COLUMN status TEXT DEFAULT 'active'");
  } catch (err) {
    // Column already exists, ignore
  }

  try {
    await dbRun("ALTER TABLE items ADD COLUMN is_unlimited INTEGER DEFAULT 0");
  } catch (err) {
    // Column already exists, ignore
  }

  try {
    await dbRun("ALTER TABLE items ADD COLUMN category TEXT DEFAULT 'عام'");
  } catch (err) {
    // Column already exists, ignore
  }

  try {
    await dbRun("ALTER TABLE invoice_items ADD COLUMN returned_quantity INTEGER DEFAULT 0");
  } catch (err) {
    // Column already exists, ignore
  }

  // Create Settings Table
  await dbRun(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT
    )
  `);

  // Seed default settings if empty
  const settingsCount = await dbGet("SELECT COUNT(*) as count FROM settings");
  if (settingsCount.count === 0) {
    const defaultSettings = [
      { key: "market_name", value: "سوبرماركت المدينة المنورة" },
      { key: "market_phone", value: "01099887766" },
      { key: "market_address", value: "المنطقة الوسطى، المدينة المنورة" },
      { key: "tax_rate", value: "14" },
      { key: "currency", value: "ج.م" },
      { key: "receipt_footer", value: "شكراً لزيارتكم! يسعدنا تقديم أفضل الخدمات لكم دائماً." }
    ];
    for (const d of defaultSettings) {
      await dbRun("INSERT INTO settings (key, value) VALUES (?, ?)", [d.key, d.value]);
    }
  }

  // Create Inventory Audit Tables
  await dbRun(`
    CREATE TABLE IF NOT EXISTS inventory_audits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      timestamp TEXT,
      audited_by TEXT,
      total_items INTEGER,
      net_deficit REAL DEFAULT 0,
      net_surplus REAL DEFAULT 0,
      notes TEXT
    )
  `);

  await dbRun(`
    CREATE TABLE IF NOT EXISTS inventory_audit_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      audit_id INTEGER,
      barcode TEXT,
      name TEXT,
      system_qty INTEGER,
      actual_qty INTEGER,
      difference INTEGER,
      cost_price REAL,
      loss_surplus_value REAL,
      FOREIGN KEY (audit_id) REFERENCES inventory_audits (id) ON DELETE CASCADE
    )
  `);

  // Seed Initial Data if empty
  const usersCount = await dbGet("SELECT COUNT(*) as count FROM users");
  if (usersCount.count === 0) {
    // Standard User Permissions: DB stringified JSON
    // Permissions: sales, purchases, items, suppliers, reports, users
    const adminPermissions = JSON.stringify(["sales", "purchases", "items", "suppliers", "reports", "users"]);
    const cashierPermissions = JSON.stringify(["sales"]);
    const storekeeperPermissions = JSON.stringify(["purchases", "items", "suppliers"]);

    await dbRun(
      "INSERT INTO users (username, password, name, role, permissions) VALUES (?, ?, ?, ?, ?)",
      ["admin", "admin123", "أحمد المدير العام", "admin", adminPermissions]
    );
    await dbRun(
      "INSERT INTO users (username, password, name, role, permissions) VALUES (?, ?, ?, ?, ?)",
      ["cashier", "cashier123", "محمود الكاشير", "cashier", cashierPermissions]
    );
    await dbRun(
      "INSERT INTO users (username, password, name, role, permissions) VALUES (?, ?, ?, ?, ?)",
      ["store", "store123", "سعيد أمين المخزن", "storekeeper", storekeeperPermissions]
    );

    // Seed Suppliers
    await dbRun("INSERT INTO suppliers (name, phone, address) VALUES (?, ?, ?)", [
      "شركة الوداد لتجارة الجملة",
      "01099887766",
      "شارع رمسيس، القاهرة"
    ]);
    await dbRun("INSERT INTO suppliers (name, phone, address) VALUES (?, ?, ?)", [
      "مصنع النور للصناعات الغذائية",
      "01222334455",
      "المنطقة الصناعية، 6 أكتوبر"
    ]);
    await dbRun("INSERT INTO suppliers (name, phone, address) VALUES (?, ?, ?)", [
      "الشركة المصرية المتحدة للمشروبات",
      "01144556677",
      "ش جسر السويس، عين شمس"
    ]);

    // Seed Products
    // barcode, name, purchase_price, retail_price, wholesale_price, quantity, unit, low_stock_limit
    await dbRun("INSERT INTO items (barcode, name, purchase_price, retail_price, wholesale_price, quantity, unit, low_stock_limit) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", [
      "6223000101111", "جبنة عبور لاند فيتا 500ج", 24.00, 30.00, 28.00, 45, "علبة", 15
    ]);
    await dbRun("INSERT INTO items (barcode, name, purchase_price, retail_price, wholesale_price, quantity, unit, low_stock_limit) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", [
      "6221000112222", "حليب جهينة كامل الدسم 1 لتر", 28.00, 38.00, 35.00, 9, "علبة", 15 // triggers low stock (9 < 15)
    ]);
    await dbRun("INSERT INTO items (barcode, name, purchase_price, retail_price, wholesale_price, quantity, unit, low_stock_limit) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", [
      "6224000334444", "أرز المطبخ ممتاز 1 كيلو", 22.00, 28.00, 26.00, 110, "كيلو", 20
    ]);
    await dbRun("INSERT INTO items (barcode, name, purchase_price, retail_price, wholesale_price, quantity, unit, low_stock_limit) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", [
      "6221034567890", "كوكا كولا كانز 330 مل", 7.00, 10.00, 9.00, 150, "قطعة", 30
    ]);
    await dbRun("INSERT INTO items (barcode, name, purchase_price, retail_price, wholesale_price, quantity, unit, low_stock_limit) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", [
      "6221054321098", "كرتونة مياه نستله 20 زجاجة", 60.00, 80.00, 75.00, 4, "كرتونة", 10 // triggers low stock (4 < 10)
    ]);
    await dbRun("INSERT INTO items (barcode, name, purchase_price, retail_price, wholesale_price, quantity, unit, low_stock_limit) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", [
      "6222012345678", "شوكولاتة جالاكسي بالبندق", 12.00, 18.00, 16.00, 12, "قطعة", 25 // triggers low stock (12 < 25)
    ]);

    // Logging initial seed
    const timeNow = new Date().toISOString();
    await dbRun("INSERT INTO logs (timestamp, user, action, details) VALUES (?, ?, ?, ?)", [
      timeNow,
      "SYSTEM",
      "تهيئة قاعدة البيانات",
      "تم إنشاء الجداول الافتراضية بنجاح وإضافة مستخدمي الاختبار والمنتجات"
    ]);

    // Seed some mock invoices for the Dashboard Analytics to be premium out-of-the-box
    const dateToday = new Date().toISOString().split("T")[0];
    const pastDate = (daysAgo: number) => {
      const d = new Date();
      d.setDate(d.getDate() - daysAgo);
      return d.toISOString().split("T")[0];
    };

    // 1. A Purchase Invoice from 3 days ago
    const purchaseInvNum = "PINV-1001";
    await dbRun(`
      INSERT INTO invoices (invoice_number, type, date, customer_supplier_name, payment_source, sale_type, subtotal, tax, discount, total, paid, remaining, created_by, created_at)
      VALUES (?, 'purchases', ?, ?, 'main_safe', NULL, 1500.00, 150.00, 50.00, 1600.00, 1600.00, 0.00, 'admin', ?)
    `, [purchaseInvNum, pastDate(3), "شركة الوداد لتجارة الجملة", pastDate(3) + "T10:00:00Z"]);
    
    const purchaseInvIdResult = await dbGet("SELECT last_insert_rowid() as id");
    const purchaseInvId = purchaseInvIdResult.id;
    await dbRun(`
      INSERT INTO invoice_items (invoice_id, barcode, name, quantity, unit, price, cost_price, total)
      VALUES (?, '6224000334444', 'أرز المطبخ ممتاز 1 كيلو', 50, 'كيلو', 22.00, 22.00, 1100.00)
    `, [purchaseInvId]);
    await dbRun(`
      INSERT INTO invoice_items (invoice_id, barcode, name, quantity, unit, price, cost_price, total)
      VALUES (?, '6221054321098', 'كرتونة مياه نستله 20 زجاجة', 5, 'كرتونة', 60.00, 60.00, 300.00)
    `, [purchaseInvId]);

    // 2. Sales Invoice 2 days ago
    const salesInvNum1 = "SINV-2001";
    await dbRun(`
      INSERT INTO invoices (invoice_number, type, date, customer_supplier_name, payment_source, sale_type, subtotal, tax, discount, total, paid, remaining, created_by, created_at)
      VALUES (?, 'sales', ?, 'عميل كاش', 'cash_register', 'retail', 170.00, 17.00, 10.00, 177.00, 200.00, 0.00, 'admin', ?)
    `, [salesInvNum1, pastDate(2), pastDate(2) + "T14:30:00Z"]);
    const sInvId1Result = await dbGet("SELECT last_insert_rowid() as id");
    const sInvId1 = sInvId1Result.id;
    await dbRun(`
      INSERT INTO invoice_items (invoice_id, barcode, name, quantity, unit, price, cost_price, total)
      VALUES (?, '6223000101111', 'جبنة عبور لاند فيتا 500ج', 3, 'علبة', 30.00, 24.00, 90.00)
    `, [sInvId1]);
    await dbRun(`
      INSERT INTO invoice_items (invoice_id, barcode, name, quantity, unit, price, cost_price, total)
      VALUES (?, '6221034567890', 'كوكا كولا كانز 330 مل', 8, 'قطعة', 10.00, 7.00, 80.00)
    `, [sInvId1]);

    // 3. Sales Invoice yesterday
    const salesInvNum2 = "SINV-2002";
    await dbRun(`
      INSERT INTO invoices (invoice_number, type, date, customer_supplier_name, payment_source, sale_type, subtotal, tax, discount, total, paid, remaining, created_by, created_at)
      VALUES (?, 'sales', ?, 'عميل جملة (محلات النجمة)', 'cash_register', 'wholesale', 635.00, 0.00, 35.00, 600.00, 600.00, 0.00, 'cashier', ?)
    `, [salesInvNum2, pastDate(1), pastDate(1) + "T16:45:00Z"]);
    const sInvId2Result = await dbGet("SELECT last_insert_rowid() as id");
    const sInvId2 = sInvId2Result.id;
    await dbRun(`
      INSERT INTO invoice_items (invoice_id, barcode, name, quantity, unit, price, cost_price, total)
      VALUES (?, '6221000112222', 'حليب جهينة كامل الدسم 1 لتر', 10, 'علبة', 35.00, 28.00, 350.00)
    `, [sInvId2]);
    await dbRun(`
      INSERT INTO invoice_items (invoice_id, barcode, name, quantity, unit, price, cost_price, total)
      VALUES (?, '6224000334444', 'أرز المطبخ ممتاز 1 كيلو', 10, 'كيلو', 26.00, 22.00, 260.00)
    `, [sInvId2]);
    await dbRun(`
      INSERT INTO invoice_items (invoice_id, barcode, name, quantity, unit, price, cost_price, total)
      VALUES (?, '6222012345678', 'شوكولاتة جالاكسي بالبندق', 2, 'قطعة', 16.00, 12.00, 32.00)
    `, [sInvId2]);

    // 4. Sales Invoice today
    const salesInvNum3 = "SINV-2003";
    await dbRun(`
      INSERT INTO invoices (invoice_number, type, date, customer_supplier_name, payment_source, sale_type, subtotal, tax, discount, total, paid, remaining, created_by, created_at)
      VALUES (?, 'sales', ?, 'عميل نقدي افتراضي', 'cash_register', 'retail', 214.00, 20.00, 0.00, 234.00, 234.00, 0.00, 'admin', ?)
    `, [salesInvNum3, dateToday, dateToday + "T11:15:00Z"]);
    const sInvId3Result = await dbGet("SELECT last_insert_rowid() as id");
    const sInvId3 = sInvId3Result.id;
    await dbRun(`
      INSERT INTO invoice_items (invoice_id, barcode, name, quantity, unit, price, cost_price, total)
      VALUES (?, '6223000101111', 'جبنة عبور لاند فيتا 500ج', 2, 'علبة', 30.00, 24.00, 60.00)
    `, [sInvId3]);
    await dbRun(`
      INSERT INTO invoice_items (invoice_id, barcode, name, quantity, unit, price, cost_price, total)
      VALUES (?, '6221000112222', 'حليب جهينة كامل الدسم 1 لتر', 3, 'علبة', 38.00, 28.00, 114.00)
    `, [sInvId3]);
    await dbRun(`
      INSERT INTO invoice_items (invoice_id, barcode, name, quantity, unit, price, cost_price, total)
      VALUES (?, '6221034567890', 'كوكا كولا كانز 330 مل', 4, 'قطعة', 10.00, 7.00, 40.00)
    `, [sInvId3]);
  }

  // Standalone seed for Partners and Expenses
  const partnersCount = await dbGet("SELECT COUNT(*) as count FROM partners");
  if (partnersCount.count === 0) {
    await dbRun("INSERT INTO partners (name, fixed_profit_percentage, purchase_percentage) VALUES (?, ?, ?)", [
      "الحاج أبو بكر (شريك تمويل)", 25.0, 5.0
    ]);
    await dbRun("INSERT INTO partners (name, fixed_profit_percentage, purchase_percentage) VALUES (?, ?, ?)", [
      "المهندس شريف (شريك مؤسس)", 15.0, 0.0
    ]);
    await dbRun("INSERT INTO partners (name, fixed_profit_percentage, purchase_percentage) VALUES (?, ?, ?)", [
      "الأستاذة مروة (مستثمر صامت)", 10.0, 2.0
    ]);
  }

  const expensesCount = await dbGet("SELECT COUNT(*) as count FROM expenses");
  if (expensesCount.count === 0) {
    const todayStr = new Date().toISOString().split("T")[0];
    await dbRun("INSERT INTO expenses (title, amount, date, category, notes) VALUES (?, ?, ?, ?, ?)", [
      "شراء ثلاجة عرض ألبان رئيسية", 14500.00, todayStr, "شراء جهاز", "ثلاجة توشيبا 30 قدم جديدة"
    ]);
    await dbRun("INSERT INTO expenses (title, amount, date, category, notes) VALUES (?, ?, ?, ?, ?)", [
      "أعمال صيانة وإصلاح التكييف المركزي", 650.00, todayStr, "صيانة", "تعبئة الفريون وتغيير فلتر الهواء"
    ]);
    await dbRun("INSERT INTO expenses (title, amount, date, category, notes) VALUES (?, ?, ?, ?, ?)", [
      "تكلفة لافتة المحل الخارجية المضيئة", 3200.00, todayStr, "بناء", "لوحة ليد أكريليك باسم سوبرماركت المدينة"
    ]);
  }

  // API - Auth Login
  app.post("/api/auth/login", async (req, res) => {
    try {
      const { username, password } = req.body;
      const user = await dbGet("SELECT id, username, name, role, permissions FROM users WHERE username = ? AND password = ?", [username, password]);
      if (user) {
        user.permissions = JSON.parse(user.permissions);
        
        // Log Login Action
        const timestamp = new Date().toISOString();
        await dbRun("INSERT INTO logs (timestamp, user, action, details) VALUES (?, ?, 'تسجيل دخول', ?)", [
          timestamp,
          user.name,
          `دخل المستخدم ${user.username} إلى النظام`
        ]);

        return res.json({ success: true, user });
      }
      return res.status(401).json({ success: false, message: "اسم المستخدم أو كلمة المرور غير صحيحة" });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  });

  // API - Operation Logs
  app.get("/api/logs", async (req, res) => {
    try {
      const logsList = await dbAll("SELECT * FROM logs ORDER BY id DESC LIMIT 300");
      res.json(logsList);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // API - Get Settings
  app.get("/api/settings", async (req, res) => {
    try {
      const rows = await dbAll("SELECT * FROM settings");
      const settingsObj: Record<string, string> = {};
      rows.forEach((r) => {
        settingsObj[r.key] = r.value;
      });
      res.json(settingsObj);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // API - Save Settings
  app.post("/api/settings", async (req, res) => {
    try {
      const { settings, user_name } = req.body;
      if (!settings || typeof settings !== "object") {
        return res.status(400).json({ error: "تنسيق البيانات غير صحيح" });
      }

      for (const [key, value] of Object.entries(settings)) {
        await dbRun(
          "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = ?",
          [key, String(value), String(value)]
        );
      }

      // Record log
      await dbRun("INSERT INTO logs (timestamp, user, action, details) VALUES (?, ?, 'تعديل إعدادات المتجر', ?)", [
        new Date().toISOString(),
        user_name || "المدير العام",
        "تم تغيير إعدادات الهوية وسياقات الضريبة ونسبة القيمة المضافة لدرج المبيعات بنجاح."
      ]);

      res.json({ success: true });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // API - Users CRUD
  app.get("/api/users", async (req, res) => {
    try {
      const usersList = await dbAll("SELECT id, username, name, role, permissions FROM users");
      const sanitized = usersList.map(u => ({ ...u, permissions: JSON.parse(u.permissions || "[]") }));
      res.json(sanitized);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post("/api/users", async (req, res) => {
    try {
      const { username, password, name, role, permissions, logCreator } = req.body;
      const permString = JSON.stringify(permissions || []);
      const result = await dbRun(
        "INSERT INTO users (username, password, name, role, permissions) VALUES (?, ?, ?, ?, ?)",
        [username, password, name, role, permString]
      );
      
      await dbRun("INSERT INTO logs (timestamp, user, action, details) VALUES (?, ?, 'إضافة مستخدم', ?)", [
        new Date().toISOString(),
        logCreator || "المدير",
        `تم إضافة مستخدم جديد: ${name} (${username}) بصلاحية ${role}`
      ]);

      res.json({ id: result.id, success: true });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.put("/api/users/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const { username, password, name, role, permissions, logCreator } = req.body;
      const permString = JSON.stringify(permissions || []);
      
      if (password) {
        await dbRun(
          "UPDATE users SET username = ?, password = ?, name = ?, role = ?, permissions = ? WHERE id = ?",
          [username, password, name, role, permString, id]
        );
      } else {
        await dbRun(
          "UPDATE users SET username = ?, name = ?, role = ?, permissions = ? WHERE id = ?",
          [username, name, role, permString, id]
        );
      }

      await dbRun("INSERT INTO logs (timestamp, user, action, details) VALUES (?, ?, 'تعديل مستخدم', ?)", [
        new Date().toISOString(),
        logCreator || "المدير",
        `تم تعديل بيانات المستخدم ID: ${id} واسمه: ${name}`
      ]);

      res.json({ success: true });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.delete("/api/users/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const { logCreator } = req.query;
      const user = await dbGet("SELECT name FROM users WHERE id = ?", [id]);
      
      await dbRun("DELETE FROM users WHERE id = ?", [id]);

      await dbRun("INSERT INTO logs (timestamp, user, action, details) VALUES (?, ?, 'حذف مستخدم', ?)", [
        new Date().toISOString(),
        (logCreator as string) || "المدير",
        `تم حذف المستخدم ${user ? user.name : "غير معروف"} رقم المعرف: ${id}`
      ]);

      res.json({ success: true });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // API - Suppliers CRUD
  app.get("/api/suppliers", async (req, res) => {
    try {
      const s = await dbAll("SELECT * FROM suppliers ORDER BY id DESC");
      res.json(s);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post("/api/suppliers", async (req, res) => {
    try {
      const { name, phone, address, logCreator } = req.body;
      const result = await dbRun("INSERT INTO suppliers (name, phone, address) VALUES (?, ?, ?)", [name, phone, address]);
      
      await dbRun("INSERT INTO logs (timestamp, user, action, details) VALUES (?, ?, 'إضافة مورد', ?)", [
        new Date().toISOString(),
        logCreator || "المدير",
        `تم إضافة المورد ${name}، هاتف: ${phone}`
      ]);

      res.json({ success: true, id: result.id });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.put("/api/suppliers/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const { name, phone, address, logCreator } = req.body;
      await dbRun("UPDATE suppliers SET name = ?, phone = ?, address = ? WHERE id = ?", [name, phone, address, id]);

      await dbRun("INSERT INTO logs (timestamp, user, action, details) VALUES (?, ?, 'تعديل مورد', ?)", [
        new Date().toISOString(),
        logCreator || "المدير",
        `تم تعديل بيانات المورد ${name} رقم المعرف: ${id}`
      ]);

      res.json({ success: true });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.delete("/api/suppliers/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const { logCreator } = req.query;
      const supplier = await dbGet("SELECT name FROM suppliers WHERE id = ?", [id]);

      await dbRun("DELETE FROM suppliers WHERE id = ?", [id]);

      await dbRun("INSERT INTO logs (timestamp, user, action, details) VALUES (?, ?, 'حذف مورد', ?)", [
        new Date().toISOString(),
        (logCreator as string) || "المدير",
        `تم حذف المورد ${supplier ? supplier.name : ""} رقم المعرف: ${id}`
      ]);

      res.json({ success: true });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // API - Items CRUD (الأصناف)
  app.get("/api/items", async (req, res) => {
    try {
      const query = "SELECT * FROM items ORDER BY id DESC";
      const productList = await dbAll(query);
      res.json(productList);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post("/api/items", async (req, res) => {
    try {
      const { barcode, name, purchase_price, retail_price, wholesale_price, quantity, unit, low_stock_limit, is_unlimited, category, logCreator } = req.body;
      const isUnlimitedVal = is_unlimited ? 1 : 0;
      const categoryVal = category || 'عام';
      const result = await dbRun(
        "INSERT INTO items (barcode, name, purchase_price, retail_price, wholesale_price, quantity, unit, low_stock_limit, is_unlimited, category) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [barcode, name, Number(purchase_price), Number(retail_price), Number(wholesale_price), Number(quantity), unit, Number(low_stock_limit), isUnlimitedVal, categoryVal]
      );

      await dbRun("INSERT INTO logs (timestamp, user, action, details) VALUES (?, ?, 'إضافة صنف', ?)", [
        new Date().toISOString(),
        logCreator || "المدير",
        `تم إضافة صنف جديد: ${name} (باركود: ${barcode})، سعر بيع قطاعي: ${retail_price}، المخزن: ${isUnlimitedVal === 1 ? "غير معلوم كميته" : quantity}`
      ]);

      res.json({ success: true, id: result.id });
    } catch (err: any) {
      res.status(500).json({ error: "الباركود قد يكون مكررًا أو البيانات غير مكتملة." });
    }
  });

  app.put("/api/items/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const { barcode, name, purchase_price, retail_price, wholesale_price, quantity, unit, low_stock_limit, is_unlimited, category, logCreator } = req.body;
      const categoryVal = category || 'عام';
      
      const original = await dbGet("SELECT * FROM items WHERE id = ?", [id]);
      if (!original) {
        return res.status(404).json({ error: "الصنف غير موجود بمجموعة البيانات." });
      }

      const isUnlimitedVal = is_unlimited ? 1 : 0;
      let targetQuantity = Number(quantity);

      // Audit and block rules
      if (original.is_unlimited === 0 && original.quantity === 0 && targetQuantity !== 0) {
        // Prevent increasing quantity manually if the item got to 0 in warehouse
        if (isUnlimitedVal === 0) {
          return res.status(400).json({ error: "لا يمكن تعديل كمية الصنف النافذ (0) يدويًا في المستودع لمنع التلاعب. يرجى إدراجه وتحديث كميته حصريًا عبر فاتورة المشتريات." });
        }
      }

      const changes: string[] = [];
      if (original.name !== name) changes.push(`الاسم: "${original.name}" -> "${name}"`);
      if (original.barcode !== barcode) changes.push(`الباركود: "${original.barcode}" -> "${barcode}"`);
      if (Number(original.purchase_price) !== Number(purchase_price)) changes.push(`سعر الشرا: ${original.purchase_price} -> ${purchase_price}`);
      if (Number(original.retail_price) !== Number(retail_price)) changes.push(`البيع قطاعي: ${original.retail_price} -> ${retail_price}`);
      if (Number(original.wholesale_price) !== Number(wholesale_price)) changes.push(`البيع جملة: ${original.wholesale_price} -> ${wholesale_price}`);
      if (Number(original.quantity) !== targetQuantity) changes.push(`الكمية بالمخزن: ${original.quantity} -> ${targetQuantity}`);
      if (original.unit !== unit) changes.push(`الوحدة: "${original.unit}" -> "${unit}"`);
      if (Number(original.low_stock_limit) !== Number(low_stock_limit)) changes.push(`حد الأمان: ${original.low_stock_limit} -> ${low_stock_limit}`);
      if (Number(original.is_unlimited || 0) !== isUnlimitedVal) {
        changes.push(`نوع المخزون: ${original.is_unlimited === 1 ? "غير معلوم" : "محدد"} -> ${isUnlimitedVal === 1 ? "غير معلوم" : "محدد"}`);
      }
      if (original.category !== categoryVal) {
        changes.push(`التصنيف: "${original.category}" -> "${categoryVal}"`);
      }

      await dbRun(
        "UPDATE items SET barcode = ?, name = ?, purchase_price = ?, retail_price = ?, wholesale_price = ?, quantity = ?, unit = ?, low_stock_limit = ?, is_unlimited = ?, category = ? WHERE id = ?",
        [barcode, name, Number(purchase_price), Number(retail_price), Number(wholesale_price), targetQuantity, unit, Number(low_stock_limit), isUnlimitedVal, categoryVal, id]
      );

      if (changes.length > 0) {
        await dbRun("INSERT INTO logs (timestamp, user, action, details) VALUES (?, ?, 'تعديل صنف', ?)", [
          new Date().toISOString(),
          logCreator || "المدير",
          `تم تعديل الصنف "${name}" (معرف: ${id}): [${changes.join(" | ")}]`
        ]);
      }

      res.json({ success: true });
    } catch (err: any) {
      res.status(500).json({ error: err.message || "فشل تعديل الصنف. قد يكون الباركود مستخدمًا بالفعل." });
    }
  });

  app.delete("/api/items/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const { logCreator } = req.query;
      const prod = await dbGet("SELECT name FROM items WHERE id = ?", [id]);
      
      await dbRun("DELETE FROM items WHERE id = ?", [id]);

      await dbRun("INSERT INTO logs (timestamp, user, action, details) VALUES (?, ?, 'حذف صنف', ?)", [
        new Date().toISOString(),
        (logCreator as string) || "المدير",
        `تم حذف الصنف ${prod ? prod.name : ""} كود المعرف: ${id}`
      ]);

      res.json({ success: true });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // API - Search Item by Code or Name
  app.get("/api/items/search", async (req, res) => {
    try {
      const { query } = req.query;
      if (!query) return res.json([]);
      
      const q = `%${query}%`;
      const result = await dbAll(
        "SELECT * FROM items WHERE barcode = ? OR name LIKE ? OR barcode LIKE ? LIMIT 15",
        [query as string, q, q]
      );
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // API - Get All Inventory Audits
  app.get("/api/inventory/audits", async (req, res) => {
    try {
      const audits = await dbAll("SELECT * FROM inventory_audits ORDER BY id DESC");
      res.json(audits);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // API - Get Specific Inventory Audit details
  app.get("/api/inventory/audits/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const audit = await dbGet("SELECT * FROM inventory_audits WHERE id = ?", [id]);
      if (!audit) {
        return res.status(404).json({ error: "جلسة الجرد غير موجودة." });
      }
      const items = await dbAll("SELECT * FROM inventory_audit_items WHERE audit_id = ?", [id]);
      res.json({ audit, items });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // API - Perform General Inventory Audit (تأكيد واعتماد جرد المخازن)
  app.post("/api/inventory/audits", async (req, res) => {
    try {
      const { audited_by, notes, items } = req.body;
      if (!Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ error: "الرجاء توفير قائمة الأصناف المجرودة بشكل صحيح." });
      }

      // Fetch all current items
      const currentItems = await dbAll("SELECT barcode, name, quantity, purchase_price, unit FROM items");
      const itemsMap = new Map<string, any>();
      currentItems.forEach(it => {
        itemsMap.set(it.barcode, it);
      });

      // Insert audit metadata
      const auditResult = await dbRun(
        "INSERT INTO inventory_audits (timestamp, audited_by, total_items, notes) VALUES (?, ?, ?, ?)",
        [new Date().toISOString(), audited_by || "المدير العام", items.length, notes || ""]
      );
      const auditId = auditResult.id;

      let net_deficit = 0;
      let net_surplus = 0;

      for (const audItem of items) {
        const itemInfo = itemsMap.get(audItem.barcode);
        if (!itemInfo) continue;

        const system_qty = Number(itemInfo.quantity || 0);
        const actual_qty = Number(audItem.actual_qty);
        const difference = actual_qty - system_qty;
        const cost_price = Number(itemInfo.purchase_price || 0);
        const loss_surplus_value = difference * cost_price;

        if (difference < 0) {
          net_deficit += Math.abs(loss_surplus_value);
        } else if (difference > 0) {
          net_surplus += loss_surplus_value;
        }

        // 1. Update stock in core items database table
        await dbRun("UPDATE items SET quantity = ? WHERE barcode = ?", [actual_qty, audItem.barcode]);

        // 2. Insert item-level log for this audit
        await dbRun(
          `INSERT INTO inventory_audit_items 
           (audit_id, barcode, name, system_qty, actual_qty, difference, cost_price, loss_surplus_value) 
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [auditId, audItem.barcode, itemInfo.name, system_qty, actual_qty, difference, cost_price, loss_surplus_value]
        );
      }

      // Update calculations
      await dbRun(
        "UPDATE inventory_audits SET net_deficit = ?, net_surplus = ? WHERE id = ?",
        [net_deficit, net_surplus, auditId]
      );

      // Record in security/system audit logs
      const logDetails = `تم اعتماد جرد مخزن كامل وتفصيلي بواسطة ${audited_by || "المدير العام"}. إجمالي الأصناف المجرودة: ${items.length} صنف. العجز الكلي: ${net_deficit.toFixed(2)} ج.م. الزيادة الكلية: ${net_surplus.toFixed(2)} ج.م. ملاحظات: ${notes || "لا يوجد"}`;
      await dbRun(
        "INSERT INTO logs (timestamp, user, action, details) VALUES (?, ?, 'جرد مخزن', ?)",
        [new Date().toISOString(), audited_by || "المدير العام", logDetails]
      );

      res.json({ success: true, auditId, net_deficit, net_surplus });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // API - Create Purchases Invoice (فاتورة مشتريات)
  app.post("/api/purchases", async (req, res) => {
    try {
      const {
        invoice_number,
        date,
        supplier_name,
        payment_source,
        subtotal,
        tax,
        discount,
        total,
        paid,
        remaining,
        items: invoiceItems,
        created_by
      } = req.body;

      // Wrap in manual SQLite transaction logic / sequence
      const created_at = new Date().toISOString();
      await dbRun(`
        INSERT INTO invoices (invoice_number, type, date, customer_supplier_name, payment_source, sale_type, subtotal, tax, discount, total, paid, remaining, created_by, created_at)
        VALUES (?, 'purchases', ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?)
      `, [invoice_number, date, supplier_name, payment_source, subtotal, tax, discount, total, paid, remaining, created_by, created_at]);

      const invIdRow = await dbGet("SELECT last_insert_rowid() as id");
      const invoice_id = invIdRow.id;

      for (const item of invoiceItems) {
        // Add invoice item
        await dbRun(`
          INSERT INTO invoice_items (invoice_id, barcode, name, quantity, unit, price, cost_price, total)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `, [invoice_id, item.barcode, item.name, item.quantity, item.unit, item.purchase_price, item.purchase_price, item.total]);

        // Check if item exists in store. If so, update stock & price. If not, create standard.
        const existing = await dbGet("SELECT id, quantity FROM items WHERE barcode = ?", [item.barcode]);
        if (existing) {
          const newQty = existing.quantity + Number(item.quantity);
          await dbRun(
            "UPDATE items SET quantity = ?, purchase_price = ?, retail_price = ?, wholesale_price = ? WHERE barcode = ?",
            [newQty, Number(item.purchase_price), Number(item.retail_price), Number(item.wholesale_price), item.barcode]
          );
        } else {
          await dbRun(`
            INSERT INTO items (barcode, name, purchase_price, retail_price, wholesale_price, quantity, unit, low_stock_limit)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          `, [item.barcode, item.name, Number(item.purchase_price), Number(item.retail_price), Number(item.wholesale_price), Number(item.quantity), item.unit, 10]);
        }
      }

      await dbRun("INSERT INTO logs (timestamp, user, action, details) VALUES (?, ?, 'فاتورة مشتريات', ?)", [
        new Date().toISOString(),
        created_by || "المدير",
        `تم تسجيل فاتورة مشتريات رقم ${invoice_number} بقيمة ${total} من المورد ${supplier_name}`
      ]);

      res.json({ success: true, invoice_id });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // API - Create Sales Invoice (فاتورة مبيعات)
  app.post("/api/sales", async (req, res) => {
    try {
      const {
        invoice_number,
        date,
        customer_name,
        payment_source, // e.g. 'cash_register'
        sale_type, // 'retail' or 'wholesale'
        subtotal,
        tax,
        discount,
        total,
        paid,
        remaining,
        items: invoiceItems,
        created_by
      } = req.body;

      const created_at = new Date().toISOString();

      await dbRun(`
        INSERT INTO invoices (invoice_number, type, date, customer_supplier_name, payment_source, sale_type, subtotal, tax, discount, total, paid, remaining, created_by, created_at)
        VALUES (?, 'sales', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, [invoice_number, date, customer_name, payment_source, sale_type, subtotal, tax, discount, total, paid, remaining, created_by, created_at]);

      const invIdRow = await dbGet("SELECT last_insert_rowid() as id");
      const invoice_id = invIdRow.id;

      for (const item of invoiceItems) {
        // We need original purchase_price to record cost_price for profit calculation!
        const product = await dbGet("SELECT purchase_price, quantity, is_unlimited FROM items WHERE barcode = ?", [item.barcode]);
        const costPrice = product ? product.purchase_price : item.price;

        // Add item details
        await dbRun(`
          INSERT INTO invoice_items (invoice_id, barcode, name, quantity, unit, price, cost_price, total)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         `, [invoice_id, item.barcode, item.name, item.quantity, item.unit, item.price, costPrice, item.total]);

        // Deduct inventory ONLY if not unlimited
        if (product && product.is_unlimited !== 1) {
          const newQty = Math.max(0, product.quantity - Number(item.quantity));
          await dbRun("UPDATE items SET quantity = ? WHERE barcode = ?", [newQty, item.barcode]);
        }
      }

      await dbRun("INSERT INTO logs (timestamp, user, action, details) VALUES (?, ?, 'فاتورة مبيعات', ?)", [
        new Date().toISOString(),
        created_by || "الكاشير",
        `تم بيع فاتورة مبيعات رقم ${invoice_number} بقيمة ${total} للعميل ${customer_name}`
      ]);

      res.json({ success: true, invoice_id });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // API - Save Thermal Invoice Image Statically (حفظ صورة الفاتورة الأخيرة للمشروع)
  app.post("/api/invoices/save-image", express.json({ limit: "15mb" }), async (req, res) => {
    try {
      const { image } = req.body;
      if (!image) {
        return res.status(400).json({ error: "الرجاء توفير كود الصورة Base64 للملف." });
      }

      const base64Data = image.replace(/^data:image\/png;base64,/, "");
      const fs = await import("fs");
      const path = await import("path");

      // We save it inside the 'public' directory so that Vite serves it.
      const publicDir = path.join(process.cwd(), "public");
      if (!fs.existsSync(publicDir)) {
        fs.mkdirSync(publicDir, { recursive: true });
      }

      // Overwrites old last_invoice.png instantly
      const targetFilePath = path.join(publicDir, "last_invoice.png");
      fs.writeFileSync(targetFilePath, base64Data, "base64");

      // Also copy it to dist/ folder if dist exists (production build folder)
      const distDir = path.join(process.cwd(), "dist");
      if (fs.existsSync(distDir)) {
        fs.writeFileSync(path.join(distDir, "last_invoice.png"), base64Data, "base64");
      }

      res.json({ success: true, url: "/last_invoice.png" });
    } catch (err: any) {
      res.status(500).json({ error: `فشل الحفظ: ${err.message}` });
    }
  });

  // API - Get All Invoices
  app.get("/api/invoices", async (req, res) => {
    try {
      const type = req.query.type; // 'sales' or 'purchases'
      let query = "SELECT * FROM invoices ORDER BY id DESC";
      let params: any[] = [];
      if (type) {
        query = "SELECT * FROM invoices WHERE type = ? ORDER BY id DESC";
        params = [type];
      }
      const list = await dbAll(query, params);
      res.json(list);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // API - Get Single Invoice with Items
  app.get("/api/invoices/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const invoice = await dbGet("SELECT * FROM invoices WHERE id = ?", [id]);
      if (!invoice) return res.status(404).json({ error: "الفاتورة غير موجودة" });

      const invoiceItems = await dbAll("SELECT * FROM invoice_items WHERE invoice_id = ?", [id]);
      res.json({ invoice, items: invoiceItems });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // API - Update/Edit Invoice (تعديل فاتورة)
  app.put("/api/invoices/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const { customer_supplier_name, payment_source, paid, remaining, user_name } = req.body;

      const invoice = await dbGet("SELECT * FROM invoices WHERE id = ?", [id]);
      if (!invoice) return res.status(404).json({ error: "الفاتورة غير موجودة" });

      await dbRun(
        `UPDATE invoices SET customer_supplier_name = ?, payment_source = ?, paid = ?, remaining = ? WHERE id = ?`,
        [customer_supplier_name, payment_source, Number(paid), Number(remaining), id]
      );

      // Log the modification under high-security trace
      await dbRun("INSERT INTO logs (timestamp, user, action, details) VALUES (?, ?, 'تعديل فاتورة أمني', ?)", [
        new Date().toISOString(),
        user_name || "المدير العام",
        `[تعديل أمني] تم تعديل تفاصيل الفاتورة رقم ${invoice.invoice_number} (نوع: ${invoice.type === "sales" ? "مبيعات" : "مشتريات"}). العميل الجديد: ${customer_supplier_name}، المدفوع: ${paid}ج.م، المتبقي: ${remaining}ج.م. بواسطة المستخدم: ${user_name}`
      ]);

      res.json({ success: true, message: "تم تعديل الفاتورة بنجاح" });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // API - Delete Invoice (حذف فاتورة مع استرجاع المخزن)
  app.delete("/api/invoices/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const { user_name, user_role } = req.query; // to track who requested the delete

      const invoice = await dbGet("SELECT * FROM invoices WHERE id = ?", [id]);
      if (!invoice) return res.status(404).json({ error: "الفاتورة غير موجودة" });

      const items = await dbAll("SELECT * FROM invoice_items WHERE invoice_id = ?", [id]);

      // Revert stock changes based on type
      for (const item of items) {
        if (invoice.type === "sales") {
          // If a sold invoice is deleted, restock items
          await dbRun("UPDATE items SET quantity = quantity + ? WHERE barcode = ?", [item.quantity, item.barcode]);
        } else if (invoice.type === "purchases") {
          // If a purchased invoice is deleted, remove those items from stock
          await dbRun("UPDATE items SET quantity = MAX(0, quantity - ?) WHERE barcode = ?", [item.quantity, item.barcode]);
        }
      }

      // Delete the items and main record
      await dbRun("DELETE FROM invoice_items WHERE invoice_id = ?", [id]);
      await dbRun("DELETE FROM invoices WHERE id = ?", [id]);

      // High visibility operational security log
      await dbRun("INSERT INTO logs (timestamp, user, action, details) VALUES (?, ?, 'إلغاء وحذف فاتورة', ?)", [
        new Date().toISOString(),
        user_name || "مدير النظام",
        `[حذف أمني للرقابة الكاشير] تم حذف وإلغاء الفاتورة رقم ${invoice.invoice_number} بالكامل بقيمة ${invoice.total} ج.م، وتم تصفير واستعادة كميات الأصناف المودعة بها تلقائياً لمنع التلاعب. الموظف المسؤول: ${user_name} (صلاحية: ${user_role || "كاشير"})`
      ]);

      res.json({ success: true, message: "تم حذف الفاتورة واستعادة مخزونها بنجاح" });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // API - Return/Refund Invoice (فاتورة مرتجع مالي وأمني عالي)
  app.post("/api/invoices/:id/return", async (req, res) => {
    try {
      const { id } = req.params;
      const { user_name, user_role, refund_items } = req.body; // refund_items contains fine-grained or full returns

      const invoice = await dbGet("SELECT * FROM invoices WHERE id = ?", [id]);
      if (!invoice) return res.status(404).json({ error: "الفاتورة غير موجودة" });

      if (invoice.status === "returned") {
        return res.status(400).json({ error: "هذه الفاتورة مرتجعة بالفعل بالكامل" });
      }

      const items = await dbAll("SELECT * FROM invoice_items WHERE invoice_id = ?", [id]);

      // PARTIAL / FINE-GRAINED RETURN LOGIC
      if (Array.isArray(refund_items) && refund_items.length > 0) {
        // First validate all requested partial refunds
        for (const refItem of refund_items) {
          const ii = items.find(it => it.id === Number(refItem.id));
          if (!ii) {
            return res.status(400).json({ error: `الصنف ذو الرمز ${refItem.barcode} غير متواجد بالفاتورة.` });
          }
          const alreadyReturned = ii.returned_quantity || 0;
          const remainingAvailable = ii.quantity - alreadyReturned;
          if (refItem.qtyToReturn <= 0 || refItem.qtyToReturn > remainingAvailable) {
            return res.status(400).json({ error: `الكمية المدخلة للإرجاع للصنف "${ii.name}" غير صالحة. الكمية المتبقية المتاحة هي ${remainingAvailable}.` });
          }
        }

        let totalRefundSubtotal = 0;
        const detailsArray: string[] = [];

        for (const refItem of refund_items) {
          const ii = items.find(it => it.id === Number(refItem.id))!;
          const qty = Number(refItem.qtyToReturn);

          // Update returned_quantity on the invoice item record
          await dbRun(
            "UPDATE invoice_items SET returned_quantity = IFNULL(returned_quantity, 0) + ? WHERE id = ?",
            [qty, ii.id]
          );

          // Return items back to stock
          if (invoice.type === "sales") {
            await dbRun("UPDATE items SET quantity = quantity + ? WHERE barcode = ?", [qty, ii.barcode]);
          } else if (invoice.type === "purchases") {
            await dbRun("UPDATE items SET quantity = MAX(0, quantity - ?) WHERE barcode = ?", [qty, ii.barcode]);
          }

          totalRefundSubtotal += qty * ii.price;
          detailsArray.push(`${ii.name} (${qty} ${ii.unit})`);
        }

        // Proportional tax, discount and total refund calculation
        const original_subtotal = invoice.subtotal || 1;
        const subtotal_ratio = totalRefundSubtotal / original_subtotal;
        const tax_refund = (invoice.tax || 0) * subtotal_ratio;
        const discount_refund = (invoice.discount || 0) * subtotal_ratio;
        const total_refund = totalRefundSubtotal + tax_refund - discount_refund;

        // Calculate new invoice totals
        const new_subtotal = Math.max(0, invoice.subtotal - totalRefundSubtotal);
        const new_tax = Math.max(0, invoice.tax - tax_refund);
        const new_discount = Math.max(0, invoice.discount - discount_refund);
        const new_total = Math.max(0, invoice.total - total_refund);

        // Adjust paid and remaining balances cleanly
        let to_deduct = total_refund;
        let new_remaining = Math.max(0, (invoice.remaining || 0) - to_deduct);
        let deducted_from_remaining = (invoice.remaining || 0) - new_remaining;
        to_deduct -= deducted_from_remaining;
        let new_paid = Math.max(0, (invoice.paid || 0) - to_deduct);

        // Check if all items in the invoice are fully returned now
        const updatedItems = await dbAll("SELECT id, quantity, IFNULL(returned_quantity, 0) as returned_quantity FROM invoice_items WHERE invoice_id = ?", [id]);
        const allReturned = updatedItems.every(it => it.quantity === it.returned_quantity);
        const newStatus = allReturned ? 'returned' : 'partial_returned';

        await dbRun(
          "UPDATE invoices SET subtotal = ?, tax = ?, discount = ?, total = ?, paid = ?, remaining = ?, status = ? WHERE id = ?",
          [new_subtotal, new_tax, new_discount, new_total, new_paid, new_remaining, newStatus, id]
        );

        // Security operations audit log
        const securityAuditTag = user_role === "cashier" ? "[تحذير أمني: مرتجع جزئي بواسطة كاشير]" : "[مرتجع جزئي معتمد محاسبياً]";
        await dbRun("INSERT INTO logs (timestamp, user, action, details) VALUES (?, ?, 'مرتجع جزئي', ?)", [
          new Date().toISOString(),
          user_name || "الكاشير",
          `${securityAuditTag} تم إجراء مرتجع جزئي على الفاتورة رقم ${invoice.invoice_number} (نوع: ${invoice.type === "sales" ? "مبيعات" : "مشتريات"}) بقيمة مستردة ${total_refund.toFixed(2)} ج.م (تخفيض من الدرج/الخزنة). الأصناف المرتجعة للمخزن: [ ${detailsArray.join("، ")} ]. المستخدم المنفذ: ${user_name} (${user_role})`
        ]);

        return res.json({ success: true, message: `تم تسجيل مرتجع البضاعة الجزئي، وتعديل كميات الأصناف والموازنات الحسابية بنجاح.` });
      }

      // FULL FALLBACK RETURN LOGIC
      // Set status as 'returned'
      await dbRun("UPDATE invoices SET status = 'returned' WHERE id = ?", [id]);

      // Revert stock of items returned
      for (const item of items) {
        const remainingToReturn = item.quantity - (item.returned_quantity || 0);
        if (remainingToReturn > 0) {
          if (invoice.type === "sales") {
            await dbRun("UPDATE items SET quantity = quantity + ? WHERE barcode = ?", [remainingToReturn, item.barcode]);
          } else if (invoice.type === "purchases") {
            await dbRun("UPDATE items SET quantity = MAX(0, quantity - ?) WHERE barcode = ?", [remainingToReturn, item.barcode]);
          }
        }
        await dbRun("UPDATE invoice_items SET returned_quantity = quantity WHERE id = ?", [item.id]);
      }

      // High alert fraud check / security tag
      let securityAuditTag = "[مرتجع معياري]";
      if (user_role === "cashier") {
        securityAuditTag = "[تحذير أمني: مرتجع مالي بواسطة كاشير]";
      } else {
        securityAuditTag = "[مرتجع معتمد إدارياً]";
      }

      const itemsSummary = items.map(it => `${it.name} (${it.quantity} ${it.unit})`).join("، ");

      await dbRun("INSERT INTO logs (timestamp, user, action, details) VALUES (?, ?, 'عملية مرتجع فوري', ?)", [
        new Date().toISOString(),
        user_name || "الكاشير",
        `${securityAuditTag} تم إجراء مرتجع كامل على الفاتورة رقم ${invoice.invoice_number} (نوع: ${invoice.type === "sales" ? "مبيعات" : "مشتريات"}) بقيمة إعفاء مبيعات ${invoice.total} ج.م ومصدر الدفع: ${invoice.payment_source === "cash_register" ? "درج الكاشير" : "الخزنة الرئيسية"}. الأصناف المستردة للمخزن: [ ${itemsSummary} ]. المستخدم المنفذ: ${user_name} (${user_role})`
      ]);

      res.json({ success: true, message: "تم تسجيل مرتجع الفاتورة، تصفير مخرجات المبيعات واستعادة مخزون الأصناف بنجاح" });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // API - Dashboard Stats
  app.get("/api/dashboard/stats", async (req, res) => {
    try {
      const dateToday = new Date().toISOString().split("T")[0];

      // Total Sales Summary
      const salesSum = await dbGet("SELECT SUM(total) as total, COUNT(*) as count FROM invoices WHERE type = 'sales' AND (status != 'returned' OR status IS NULL)");
      // Total Purchases Summary
      const purchasesSum = await dbGet("SELECT SUM(total) as total, COUNT(*) as count FROM invoices WHERE type = 'purchases'");

      // Low Stock Count
      const lowStockCount = await dbGet("SELECT COUNT(*) as count FROM items WHERE quantity <= low_stock_limit");

      // Calculate Net Profits: Sum of (sale_price - cost_price) * qty
      // invoice_items of 'sales' type invoices
      const profitSum = await dbGet(`
        SELECT SUM((ii.price - ii.cost_price) * ii.quantity) as profit
        FROM invoice_items ii
        JOIN invoices i ON ii.invoice_id = i.id
        WHERE i.type = 'sales' AND (i.status != 'returned' OR i.status IS NULL)
      `);

      // Top Selling Products
      const topSelling = await dbAll(`
        SELECT ii.barcode, ii.name, SUM(ii.quantity) as total_qty, ii.unit, SUM(ii.total) as total_sales
        FROM invoice_items ii
        JOIN invoices i ON ii.invoice_id = i.id
        WHERE i.type = 'sales' AND (i.status != 'returned' OR i.status IS NULL)
        GROUP BY ii.barcode, ii.name, ii.unit
        ORDER BY total_qty DESC
        LIMIT 5
      `);

      // Recent 5 Invoices
      const recentInvoices = await dbAll("SELECT * FROM invoices ORDER BY id DESC LIMIT 5");

      // Last 5 Operation logs
      const recentLogs = await dbAll("SELECT * FROM logs ORDER BY id DESC LIMIT 5");

      // Custom Cash Drawer calculations
      const drawerSales = await dbGet("SELECT SUM(total) as s FROM invoices WHERE type = 'sales' AND payment_source = 'cash_register' AND (status != 'returned' OR status IS NULL)");
      const drawerPurchases = await dbGet("SELECT SUM(total) as p FROM invoices WHERE type = 'purchases' AND payment_source = 'cash_register'");
      const drawerBalance = (drawerSales.s || 0) - (drawerPurchases.p || 0);

      // Today's Sales Count
      const todaySales = await dbGet("SELECT COUNT(*) as count FROM invoices WHERE type = 'sales' AND date = ? AND (status != 'returned' OR status IS NULL)", [dateToday]);
      const todaySalesCount = todaySales.count || 0;

      // Today's Returns Count
      const todayReturns = await dbGet("SELECT COUNT(*) as count FROM invoices WHERE status = 'returned' AND date = ?", [dateToday]);
      const todayReturnsCount = todayReturns.count || 0;

      // Graph Data: Past 7 days sales & purchases
      const graphData: any[] = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const dateStr = d.toISOString().split("T")[0];

        // Format label nicely as MM/DD
        const labelParts = dateStr.split("-");
        const displayLabel = `${labelParts[1]}/${labelParts[2]}`;

        const daySales = await dbGet("SELECT SUM(total) as s FROM invoices WHERE type = 'sales' AND date = ? AND (status != 'returned' OR status IS NULL)", [dateStr]);
        const dayPurchases = await dbGet("SELECT SUM(total) as p FROM invoices WHERE type = 'purchases' AND date = ?", [dateStr]);

        graphData.push({
          date: dateStr,
          label: displayLabel,
          sales: daySales.s || 0,
          purchases: dayPurchases.p || 0
        });
      }

      res.json({
        sales: {
          total: salesSum.total || 0,
          count: salesSum.count || 0,
        },
        purchases: {
          total: purchasesSum.total || 0,
          count: purchasesSum.count || 0,
        },
        profit: profitSum.profit || 0,
        lowStockCount: lowStockCount.count || 0,
        topSelling,
        recentInvoices,
        recentLogs,
        graphData,
        drawerBalance,
        todaySalesCount,
        todayReturnsCount
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // API - Partners CRUD
  app.get("/api/partners", async (req, res) => {
    try {
      const list = await dbAll("SELECT * FROM partners ORDER BY id DESC");
      res.json(list);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post("/api/partners", async (req, res) => {
    try {
      const { name, fixed_profit_percentage, purchase_percentage, logCreator } = req.body;
      const result = await dbRun(
        "INSERT INTO partners (name, fixed_profit_percentage, purchase_percentage) VALUES (?, ?, ?)",
        [name, Number(fixed_profit_percentage), Number(purchase_percentage)]
      );
      await dbRun("INSERT INTO logs (timestamp, user, action, details) VALUES (?, ?, 'إضافة شريك', ?)", [
        new Date().toISOString(),
        logCreator || "المدير العام",
        `تم إضافة شريك جديد باسم: ${name} وبنسبة ربح ثابتة ${fixed_profit_percentage}% وقيمة فواتير مشتريات ${purchase_percentage}%`
      ]);
      res.json({ success: true, id: result.id });
    } catch (err: any) {
      res.status(500).json({ error: "اسم الشريك مسجل بالفعل مسبقًا." });
    }
  });

  app.put("/api/partners/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const { name, fixed_profit_percentage, purchase_percentage, logCreator } = req.body;
      const original = await dbGet("SELECT * FROM partners WHERE id = ?", [id]);
      await dbRun(
        "UPDATE partners SET name = ?, fixed_profit_percentage = ?, purchase_percentage = ? WHERE id = ?",
        [name, Number(fixed_profit_percentage), Number(purchase_percentage), id]
      );
      if (original) {
        await dbRun("INSERT INTO logs (timestamp, user, action, details) VALUES (?, ?, 'تعديل شريك', ?)", [
          new Date().toISOString(),
          logCreator || "المدير العام",
          `تم تعديل الشريك "${name}": الربح من ${original.fixed_profit_percentage}% -> ${fixed_profit_percentage}%، تشارك المشتريات من ${original.purchase_percentage}% -> ${purchase_percentage}%`
        ]);
      }
      res.json({ success: true });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.delete("/api/partners/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const { logCreator } = req.query;
      const partner = await dbGet("SELECT name FROM partners WHERE id = ?", [id]);
      await dbRun("DELETE FROM partners WHERE id = ?", [id]);
      if (partner) {
        await dbRun("INSERT INTO logs (timestamp, user, action, details) VALUES (?, ?, 'حذف شريك', ?)", [
          new Date().toISOString(),
          (logCreator as string) || "المدير العام",
          `تم حذف الشريك "${partner.name}" رقم المعرف: ${id}`
        ]);
      }
      res.json({ success: true });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // API - Expenses CRUD
  app.get("/api/expenses", async (req, res) => {
    try {
      const list = await dbAll("SELECT * FROM expenses ORDER BY id DESC");
      res.json(list);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post("/api/expenses", async (req, res) => {
    try {
      const { title, amount, date, category, notes, logCreator } = req.body;
      const result = await dbRun(
        "INSERT INTO expenses (title, amount, date, category, notes) VALUES (?, ?, ?, ?, ?)",
        [title, Number(amount), date, category, notes]
      );
      await dbRun("INSERT INTO logs (timestamp, user, action, details) VALUES (?, ?, 'بند مصروفات', ?)", [
        new Date().toISOString(),
        logCreator || "المدير العام",
        `تم إضافة قيد مصروفات تشغيلية [${category}] ${title} بقيمة ${amount} ج.م`
      ]);
      res.json({ success: true, id: result.id });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.put("/api/expenses/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const { title, amount, date, category, notes, logCreator } = req.body;
      const original = await dbGet("SELECT * FROM expenses WHERE id = ?", [id]);
      await dbRun(
        "UPDATE expenses SET title = ?, amount = ?, date = ?, category = ?, notes = ? WHERE id = ?",
        [title, Number(amount), date, category, notes, id]
      );
      if (original) {
        await dbRun("INSERT INTO logs (timestamp, user, action, details) VALUES (?, ?, 'تعديل مصروفات', ?)", [
          new Date().toISOString(),
          logCreator || "المدير العام",
          `تم تعديل مصروفات "${original.title}" بقيمة ${original.amount} -> "${title}" بقيمة ${amount} ج.م`
        ]);
      }
      res.json({ success: true });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.delete("/api/expenses/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const { logCreator } = req.query;
      const original = await dbGet("SELECT * FROM expenses WHERE id = ?", [id]);
      await dbRun("DELETE FROM expenses WHERE id = ?", [id]);
      if (original) {
        await dbRun("INSERT INTO logs (timestamp, user, action, details) VALUES (?, ?, 'حذف بند مصروفات', ?)", [
          new Date().toISOString(),
          (logCreator as string) || "المدير العام",
          `تم حذف بند مصروفات "${original.title}" بقيمة ${original.amount} ج.م`
        ]);
      }
      res.json({ success: true });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // API - Save Thermal Report Image Statically
  app.post("/api/reports/save-image", express.json({ limit: "25mb" }), async (req, res) => {
    try {
      const { image } = req.body;
      if (!image) {
        return res.status(400).json({ error: "الرجاء توفير كود الصورة Base64 للملف." });
      }

      const base64Data = image.replace(/^data:image\/png;base64,/, "");
      const fs = await import("fs");
      const path = await import("path");

      const publicDir = path.join(process.cwd(), "public");
      if (!fs.existsSync(publicDir)) {
        fs.mkdirSync(publicDir, { recursive: true });
      }

      const targetFilePath = path.join(publicDir, "last_report.png");
      fs.writeFileSync(targetFilePath, base64Data, "base64");

      const distDir = path.join(process.cwd(), "dist");
      if (fs.existsSync(distDir)) {
        fs.writeFileSync(path.join(distDir, "last_report.png"), base64Data, "base64");
      }

      res.json({ success: true, url: "/last_report.png" });
    } catch (err: any) {
      res.status(500).json({ error: `فشل الحفظ: ${err.message}` });
    }
  });

  // API - Reports
  app.get("/api/reports", async (req, res) => {
    try {
      const { reportType, startDate, endDate } = req.query;
      let invoicesQuery = `
        SELECT * FROM invoices 
        WHERE date >= ? AND date <= ?
      `;
      let params = [startDate as string, endDate as string];

      if (reportType === "sales") {
        invoicesQuery += " AND type = 'sales'";
      } else if (reportType === "purchases") {
        invoicesQuery += " AND type = 'purchases'";
      }
      
      invoicesQuery += " ORDER BY id DESC";

      const rInvoices = await dbAll(invoicesQuery, params);

      // Fetch all items within dates
      const rItems = await dbAll(`
        SELECT ii.*, i.type, i.date
        FROM invoice_items ii
        JOIN invoices i ON ii.invoice_id = i.id
        WHERE i.date >= ? AND i.date <= ?
      `, [startDate as string, endDate as string]);

      // Calculate profitability or stock levels
      const inventoryStatus = await dbAll("SELECT * FROM items ORDER BY quantity ASC");

      // Fetch operational expenses & partners
      const rPartners = await dbAll("SELECT * FROM partners ORDER BY name ASC");
      const rExpenses = await dbAll("SELECT * FROM expenses WHERE date >= ? AND date <= ? ORDER BY date DESC", [startDate as string, endDate as string]);

      res.json({
        invoices: rInvoices,
        invoiceItems: rItems,
        inventoryStatus,
        partners: rPartners,
        expenses: rExpenses
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Vite development vs production fallback
  const isDev = process.env.NODE_ENV !== "production" || !process.argv[1] || !process.argv[1].includes("server.cjs");
  if (isDev) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer().catch((e) => {
  console.error("FATAL: Failed to start server:", e);
});
