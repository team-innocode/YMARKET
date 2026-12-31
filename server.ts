import multer from 'multer';
import fs from 'fs';
import express from "express";
import path from "path";
import sqlite3 from "sqlite3";
import crypto from "crypto";
import os from "os";
import { execFile } from "child_process";
import { promisify } from "util";
import { creditPayment, creditTitle, invalidCreditPayment, creditBalanceChanged, lockedCreditInvoice, hasNamedCustomer, money, normalizeCustomerName, savedCustomerNames } from "./src/credit";

const execFileAsync = promisify(execFile);

async function getHardwareIdentity(dataDir: string) {
  const identity: Record<string, string> = {
    hostname: os.hostname(),
    platform: os.platform(),
    arch: os.arch(),
    dataDir,
  };
  if (process.platform !== "win32") return identity;
  try {
    const script = "$ErrorActionPreference='SilentlyContinue'; $machineGuid=(Get-ItemPropertyValue -Path 'HKLM:\\SOFTWARE\\Microsoft\\Cryptography' -Name MachineGuid); $board=(Get-CimInstance Win32_BaseBoard | Select-Object -First 1 -ExpandProperty SerialNumber); $bios=(Get-CimInstance Win32_BIOS | Select-Object -First 1 -ExpandProperty SerialNumber); $disk=(Get-CimInstance Win32_DiskDrive | Where-Object { $_.Index -eq 0 } | Select-Object -First 1 -ExpandProperty SerialNumber); [PSCustomObject]@{ machineGuid=$machineGuid; boardSerial=$board; biosSerial=$bios; diskSerial=$disk } | ConvertTo-Json -Compress";
    const result = await execFileAsync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], { windowsHide: true, timeout: 8000, maxBuffer: 1024 * 1024 });
    const values = JSON.parse(String(result.stdout || "{}"));
    for (const key of ["machineGuid", "boardSerial", "biosSerial", "diskSerial"]) {
      const value = String(values[key] || "").trim();
      if (value && !/^to be filled|default string|unknown|null$/i.test(value)) identity[key] = value;
    }
  } catch {
    // نستخدم بصمة النظام الأساسية إذا كانت قراءة معلومات العتاد غير متاحة.
  }
  return identity;
}

async function startServer() {
  const app = express();
  const PORT = 3000;
  const dataDir = process.env.YMARKET_DATA_DIR || process.cwd();
  const distPath = process.env.YMARKET_DIST_DIR || path.join(process.cwd(), "dist");
  const publicDir = process.env.YMARKET_PUBLIC_DIR || path.join(process.cwd(), "public");
  const updatesDir = path.join(dataDir, "updates");
  const updateUploadDir = path.join(updatesDir, "incoming");
  const activeUpdateDir = path.join(updatesDir, "active");
  const rollbackDir = path.join(updatesDir, "rollback");
  const databaseUploadDir = path.join(dataDir, "uploads");

  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(publicDir, { recursive: true });
  fs.mkdirSync(updateUploadDir, { recursive: true });
  fs.mkdirSync(rollbackDir, { recursive: true });
  fs.mkdirSync(databaseUploadDir, { recursive: true });

  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ extended: true, limit: "50mb" }));

  app.get("/api/license/device", (_req, res) => {
    if (installationLocked) return res.status(423).json({ error: "هذا التثبيت مرتبط بجهاز آخر." });
    return res.json({ deviceId, message: "أدخل مفتاح الاشتراك الصادر لهذا الجهاز." });
  });
  app.get("/api/license/status", async (_req, res) => {
    try {
      if (installationLocked) return res.status(423).json({ active: false, error: "هذا التثبيت مرتبط بجهاز آخر." });
      const stored = await readEncryptedLicense();
      if (!stored) return res.json({ active: false, deviceId, error: "License not activated" });
      if (stored.deviceId !== deviceId) return res.status(403).json({ active: false, deviceId, error: "License is bound to another device" });

      const now = Date.now();
      const lastObservedAt = Date.parse(stored.lastObservedAt || stored.activatedAt || "");
      if (Number.isFinite(lastObservedAt) && now + CLOCK_ROLLBACK_TOLERANCE_MS < lastObservedAt) {
        return res.status(403).json({ active: false, deviceId, error: "System clock moved backwards" });
      }

      const startsAt = Date.parse(stored.startsAt || "");
      const expiresAt = Date.parse(stored.expiresAt || "");
      const graceUntil = Date.parse(stored.graceUntil || stored.expiresAt || "");
      if (!Number.isFinite(expiresAt) || !Number.isFinite(graceUntil)) {
        return res.status(403).json({ active: false, deviceId, error: "Stored license data is incomplete" });
      }

      const active = (!Number.isFinite(startsAt) || now >= startsAt) && now <= graceUntil;
      if (!active) return res.status(403).json({ active: false, deviceId, expired: now > graceUntil, startsAt: stored.startsAt, expiresAt: stored.expiresAt, graceUntil: stored.graceUntil });

      stored.lastObservedAt = new Date(now).toISOString();
      await writeEncryptedLicense(stored);
      const { token: _token, ...safeLicenseInfo } = stored;
      return res.json({ active: true, deviceId, offline: true, grace: now > expiresAt, ...safeLicenseInfo });
    } catch (error: any) { return res.status(403).json({ active: false, deviceId, error: `Stored license unavailable: ${error.message}` }); }
  });
  app.post("/api/license/activate", async (req, res) => {
    try {
      if (installationLocked) return res.status(423).json({ error: "هذا التثبيت مرتبط بجهاز آخر." });
      const result = await callLicenseApi({ action: "validate", token: req.body?.token, deviceId });
      if (!result.ok || !result.data?.active) return res.status(403).json(result.data);
      const now = new Date().toISOString();
      await writeEncryptedLicense({
        version: 1,
        token: req.body.token,
        deviceId,
        activatedAt: now,
        lastOnlineCheckAt: now,
        lastObservedAt: now,
        startsAt: result.data.startsAt || now,
        expiresAt: result.data.expiresAt,
        graceUntil: result.data.graceUntil || result.data.expiresAt,
        trial: Boolean(result.data.trial),
        autoRenew: Boolean(result.data.autoRenew),
        reminderDays: result.data.reminderDays,
        maxDevices: result.data.maxDevices,
      });
      res.json({ success: true, ...result.data });
    } catch (error: any) { res.status(503).json({ error: `License service unavailable: ${error.message}` }); }
  });
  app.post("/api/license/issue", async (req, res) => {
    try {
      const result = await callLicenseApi({ action: "issue", ...req.body });
      res.status(result.ok ? 200 : 400).json(result.data);
    } catch (error: any) { res.status(503).json({ error: `License service unavailable: ${error.message}` }); }
  });

  const updateUpload = multer({
    dest: updateUploadDir,
    limits: { fileSize: 300 * 1024 * 1024 },
    fileFilter: (_req, file, callback) => callback(null, /\.zip$/i.test(file.originalname)),
  });

  // Initialize SQLite Database
  const dbPath = path.join(dataDir, "database.sqlite");
  const db = new sqlite3.Database(dbPath);
  db.configure("busyTimeout", 5000);
  const backupsDir = process.env.YMARKET_BACKUP_DIR || path.join(dataDir, "backups");
  const licenseFile = path.join(dataDir, "license.dat");
  const installationFile = path.join(dataDir, "installation.dat");
  const legacyLicenseFile = path.join(dataDir, "license.json");
  const licenseApiUrl = process.env.YMARKET_LICENSE_API_URL || "https://ymarket-pos.vercel.app/api/license";
  fs.mkdirSync(backupsDir, { recursive: true });

  const legacyDeviceId = crypto.createHash("sha256").update(`${os.hostname()}|${os.platform()}|${os.arch()}|${dataDir}`).digest("hex");
  const hardwareIdentity = await getHardwareIdentity(dataDir);
  let deviceId = crypto.createHash("sha256").update(JSON.stringify(hardwareIdentity)).digest("hex");
  let licenseEncryptionKey = crypto.createHash("sha256").update(`YMARKET-OFFLINE-LICENSE|${deviceId}|innocode`).digest();
  let installationEncryptionKey = crypto.createHash("sha256").update(`YMARKET-INSTALLATION|${deviceId}|innocode`).digest();
  const CLOCK_ROLLBACK_TOLERANCE_MS = 5 * 60 * 1000;
  let installationLocked = false;

  function decryptWithKey(value: string, key: Buffer, expectedVersion: string): Record<string, any> {
    const [version, ivValue, tagValue, encryptedValue] = value.trim().split(".");
    if (version !== expectedVersion || !ivValue || !tagValue || !encryptedValue) throw new Error("Invalid encrypted identity");
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(ivValue, "base64url"));
    decipher.setAuthTag(Buffer.from(tagValue, "base64url"));
    return JSON.parse(Buffer.concat([decipher.update(Buffer.from(encryptedValue, "base64url")), decipher.final()]).toString("utf8"));
  }

  async function preserveLegacyDeviceBinding() {
    const legacyLicenseKey = crypto.createHash("sha256").update(`YMARKET-OFFLINE-LICENSE|${legacyDeviceId}|innocode`).digest();
    const legacyInstallationKey = crypto.createHash("sha256").update(`YMARKET-INSTALLATION|${legacyDeviceId}|innocode`).digest();
    try {
      if (fs.existsSync(licenseFile)) {
        const stored = decryptWithKey(await fs.promises.readFile(licenseFile, "utf8"), legacyLicenseKey, "YMARKET-LICENSE-V1");
        if (stored.deviceId === legacyDeviceId) {
          deviceId = legacyDeviceId;
          licenseEncryptionKey = legacyLicenseKey;
          installationEncryptionKey = legacyInstallationKey;
          return;
        }
      }
      if (fs.existsSync(installationFile)) {
        const stored = decryptWithKey(await fs.promises.readFile(installationFile, "utf8"), legacyInstallationKey, "YMARKET-INSTALLATION-V1");
        if (stored.deviceId === legacyDeviceId) {
          deviceId = legacyDeviceId;
          licenseEncryptionKey = legacyLicenseKey;
          installationEncryptionKey = legacyInstallationKey;
        }
      }
    } catch {
      // ملف جديد أو ملف غير صالح: نستخدم البصمة القوية الجديدة.
    }
  }

  await preserveLegacyDeviceBinding();

  function encryptInstallation(payload: Record<string, unknown>) {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv("aes-256-gcm", installationEncryptionKey, iv);
    const encrypted = Buffer.concat([cipher.update(JSON.stringify(payload), "utf8"), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `YMARKET-INSTALLATION-V1.${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
  }

  function decryptInstallation(value: string): Record<string, any> {
    const [version, ivValue, tagValue, encryptedValue] = value.trim().split(".");
    if (version !== "YMARKET-INSTALLATION-V1" || !ivValue || !tagValue || !encryptedValue) throw new Error("Invalid installation format");
    const decipher = crypto.createDecipheriv("aes-256-gcm", installationEncryptionKey, Buffer.from(ivValue, "base64url"));
    decipher.setAuthTag(Buffer.from(tagValue, "base64url"));
    return JSON.parse(Buffer.concat([decipher.update(Buffer.from(encryptedValue, "base64url")), decipher.final()]).toString("utf8"));
  }

  async function initializeInstallationBinding() {
    if (!fs.existsSync(installationFile)) {
      const now = new Date().toISOString();
      await fs.promises.writeFile(installationFile, encryptInstallation({ version: 1, deviceId, createdAt: now, hostname: os.hostname(), platform: os.platform(), arch: os.arch() }), "utf8");
      return;
    }
    try {
      const identity = decryptInstallation(await fs.promises.readFile(installationFile, "utf8"));
      if (identity.deviceId !== deviceId) installationLocked = true;
    } catch {
      installationLocked = true;
    }
  }

  function encryptLicense(payload: Record<string, unknown>) {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv("aes-256-gcm", licenseEncryptionKey, iv);
    const encrypted = Buffer.concat([cipher.update(JSON.stringify(payload), "utf8"), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `YMARKET-LICENSE-V1.${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
  }

  function decryptLicense(value: string): Record<string, any> {
    const [version, ivValue, tagValue, encryptedValue] = value.trim().split(".");
    if (version !== "YMARKET-LICENSE-V1" || !ivValue || !tagValue || !encryptedValue) throw new Error("Invalid license format");
    const decipher = crypto.createDecipheriv("aes-256-gcm", licenseEncryptionKey, Buffer.from(ivValue, "base64url"));
    decipher.setAuthTag(Buffer.from(tagValue, "base64url"));
    const decrypted = Buffer.concat([decipher.update(Buffer.from(encryptedValue, "base64url")), decipher.final()]).toString("utf8");
    return JSON.parse(decrypted);
  }

  async function writeEncryptedLicense(payload: Record<string, unknown>) {
    const tempFile = `${licenseFile}.tmp`;
    await fs.promises.writeFile(tempFile, encryptLicense(payload), "utf8");
    await fs.promises.rename(tempFile, licenseFile);
    if (fs.existsSync(legacyLicenseFile)) {
      await fs.promises.rm(legacyLicenseFile, { force: true });
    }
  }

  async function readEncryptedLicense(): Promise<Record<string, any> | null> {
    if (fs.existsSync(licenseFile)) return decryptLicense(await fs.promises.readFile(licenseFile, "utf8"));
    if (fs.existsSync(legacyLicenseFile)) {
      JSON.parse(await fs.promises.readFile(legacyLicenseFile, "utf8"));
      // Legacy files are never accepted for offline access; activation migrates them after a successful online check.
      throw new Error("Online activation is required to migrate this license");
    }
    return null;
  }
  const callLicenseApi = async (body: Record<string, unknown>) => {
    const response = await fetch(licenseApiUrl, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return { ok: response.ok, data: await response.json() };
  };

  // حفظ نسخة SQLite غير متزامنة كل دقيقة حتى لا تتوقف الواجهة أثناء النسخ.
  let backupInProgress = false;
  let lastBackupSignature = "";
  const getDatabaseSignature = async () => {
    const files = [dbPath, `${dbPath}-wal`, `${dbPath}-shm`];
    const signature = [];
    for (const file of files) {
      try {
        const stat = await fs.promises.stat(file);
        signature.push(`${file}:${stat.size}:${stat.mtimeMs}`);
      } catch {
        signature.push(`${file}:missing`);
      }
    }
    return signature.join("|");
  };
  const createAutomaticBackup = async () => {
    if (backupInProgress || !fs.existsSync(dbPath)) return;
    backupInProgress = true;
    try {
      const currentSignature = await getDatabaseSignature();
      if (currentSignature === lastBackupSignature) return;
      await dbRun("PRAGMA wal_checkpoint(TRUNCATE)");
      const stamp = new Date().toISOString().replace(/[:.]/g, "-");
      await fs.promises.copyFile(dbPath, path.join(backupsDir, `database-${stamp}.sqlite`));
      await fs.promises.rm(`${dbPath}-wal`, { force: true });
      await fs.promises.rm(`${dbPath}-shm`, { force: true });
      lastBackupSignature = await getDatabaseSignature();
    } catch (error) {
      console.error("Automatic backup failed:", error);
    } finally {
      backupInProgress = false;
    }
  };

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

  // تشغيل SQLite بدون ملفات WAL حتى تظل النسخة الاحتياطية ملفًا واحدًا فقط.
  await dbRun("PRAGMA journal_mode=DELETE");
  await dbRun("PRAGMA synchronous=FULL");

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

  await createAutomaticBackup();
  const backupTimer = setInterval(createAutomaticBackup, 60_000);

  async function runArchiveCommand(command: string, args: string[]) {
    return execFileAsync(command, args, { windowsHide: true, maxBuffer: 8 * 1024 * 1024 });
  }

  async function listZipEntries(archivePath: string) {
    try {
      return String((await runArchiveCommand("tar", ["-tf", archivePath])).stdout);
    } catch (error) {
      if (process.platform !== "win32") throw error;
      const safePath = archivePath.replace(/'/g, "''");
      const command = `$zip=[IO.Compression.ZipFile]::OpenRead('${safePath}'); try { $zip.Entries | ForEach-Object { $_.FullName } } finally { $zip.Dispose() }`;
      return String((await runArchiveCommand("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", command])).stdout);
    }
  }

  async function validateUpdateArchive(archivePath: string) {
    const entries = (await listZipEntries(archivePath)).split(/\r?\n/).map((entry) => entry.trim()).filter(Boolean);
    if (!entries.length || entries.some((entry) => path.isAbsolute(entry) || /^[A-Za-z]:[\\/]/.test(entry) || entry.split(/[\\/]/).includes(".."))) {
      throw new Error("ملف التحديث يحتوي على مسارات غير آمنة.");
    }
    return entries;
  }

  async function extractUpdateArchive(archivePath: string, destination: string) {
    try {
      await runArchiveCommand("tar", ["-xf", archivePath, "-C", destination]);
    } catch (error) {
      if (process.platform !== "win32") throw error;
      const safeArchive = archivePath.replace(/'/g, "''");
      const safeDestination = destination.replace(/'/g, "''");
      const command = `Expand-Archive -LiteralPath '${safeArchive}' -DestinationPath '${safeDestination}' -Force`;
      await runArchiveCommand("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", command]);
    }
  }

  async function findUpdateRoot(directory: string): Promise<string | null> {
    if (fs.existsSync(path.join(directory, "dist", "server.cjs"))) return directory;
    const children = await fs.promises.readdir(directory, { withFileTypes: true });
    for (const child of children) {
      if (!child.isDirectory()) continue;
      const candidate = path.join(directory, child.name);
      if (fs.existsSync(path.join(candidate, "dist", "server.cjs"))) return candidate;
    }
    return null;
  }

  async function findSourceRoot(directory: string): Promise<string | null> {
    if (fs.existsSync(path.join(directory, "package.json"))) return directory;
    const children = await fs.promises.readdir(directory, { withFileTypes: true });
    for (const child of children) {
      if (!child.isDirectory()) continue;
      const candidate = path.join(directory, child.name);
      if (fs.existsSync(path.join(candidate, "package.json"))) return candidate;
    }
    return null;
  }

  async function runSourceBuild(sourceRoot: string) {
    const builderRoot = process.env.YMARKET_BUILDER_DIR || path.join(distPath, "..", "builder");
    const bundledNode = process.platform === "win32" && fs.existsSync(path.join(builderRoot, "node.exe"))
      ? path.join(builderRoot, "node.exe")
      : process.execPath;
    const bundledNpm = path.join(builderRoot, "node_modules", "npm", "bin", "npm-cli.js");
    const useBundledNpm = fs.existsSync(bundledNpm);
    const npmCommand = useBundledNpm ? bundledNode : (process.platform === "win32" ? "npm.cmd" : "npm");
    const npmPrefix = useBundledNpm ? [bundledNpm] : [];
    const npmEnvironment = { ...process.env, CI: "1", ELECTRON_RUN_AS_NODE: bundledNode === process.execPath ? "1" : process.env.ELECTRON_RUN_AS_NODE };
    const npmOptions = { cwd: sourceRoot, env: npmEnvironment, windowsHide: true, timeout: 20 * 60 * 1000, maxBuffer: 16 * 1024 * 1024 };
    await execFileAsync(npmCommand, [...npmPrefix, "install", "--no-audit", "--no-fund"], npmOptions);
    await execFileAsync(npmCommand, [...npmPrefix, "run", "build"], npmOptions);
  }

  async function prepareRuntime(sourceRoot: string, destination: string) {
    await fs.promises.mkdir(destination, { recursive: true });
    await fs.promises.cp(path.join(sourceRoot, "dist"), path.join(destination, "dist"), { recursive: true });
    const sourceAssets = path.join(sourceRoot, "assets");
    if (fs.existsSync(sourceAssets)) await fs.promises.cp(sourceAssets, path.join(destination, "assets"), { recursive: true });
    await fs.promises.writeFile(path.join(destination, "update-manifest.json"), JSON.stringify({ name: "YMARKET", type: "runtime-update", installedAt: new Date().toISOString(), preserves: ["database.sqlite", "license.dat", "backups"] }, null, 2));
  }

  // يقبل ملف المصدر أو حزمة تشغيل جاهزة، ويبني المصدر تلقائياً قبل التثبيت.
  app.post("/api/developer/update", updateUpload.single("update"), async (req, res) => {
    let archivePath = req.file?.path;
    let stagingDir = "";
    try {
      if (req.body?.passwordConfirm !== "yrcode") return res.status(401).json({ error: "كلمة مرور المبرمج غير صحيحة." });
      if (!req.file) return res.status(400).json({ error: "اختار ملف تحديث بصيغة ZIP." });

      await validateUpdateArchive(archivePath);
      stagingDir = path.join(updatesDir, `staging-${crypto.randomUUID()}`);
      await fs.promises.mkdir(stagingDir, { recursive: true });
      await extractUpdateArchive(archivePath, stagingDir);
      let updateRoot = await findUpdateRoot(stagingDir);
      if (!updateRoot) {
        const sourceRoot = await findSourceRoot(stagingDir);
        if (!sourceRoot) throw new Error("الحزمة غير صالحة. لازم تحتوي على package.json أو dist/server.cjs.");
        await runSourceBuild(sourceRoot);
        updateRoot = await findUpdateRoot(sourceRoot);
        if (!updateRoot) throw new Error("فشل البناء: لم يتم إنشاء dist/server.cjs.");
      }

      await createAutomaticBackup();
      const runtimeStage = path.join(stagingDir, "runtime");
      await prepareRuntime(updateRoot, runtimeStage);
      if (fs.existsSync(activeUpdateDir)) {
        const rollbackPath = path.join(rollbackDir, `update-${new Date().toISOString().replace(/[:.]/g, "-")}`);
        await fs.promises.rename(activeUpdateDir, rollbackPath);
      }
      await fs.promises.rename(runtimeStage, activeUpdateDir);
      await fs.promises.rm(stagingDir, { recursive: true, force: true });
      res.json({ success: true, message: "تم بناء وتثبيت التحديث بأمان. سيتم إعادة تشغيل التطبيق الآن مع الحفاظ على بيانات العميل." });
      setTimeout(() => process.exit(42), 700);
    } catch (error: any) {
      if (stagingDir) await fs.promises.rm(stagingDir, { recursive: true, force: true }).catch(() => {});
      res.status(400).json({ error: error.message || "تعذر تثبيت التحديث." });
    } finally {
      if (archivePath) await fs.promises.rm(archivePath, { force: true }).catch(() => {});
    }
  });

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
      ,supplier TEXT DEFAULT ''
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
    CREATE TABLE IF NOT EXISTS sales_customers (
      name TEXT PRIMARY KEY COLLATE NOCASE
    )
  `);
  await dbRun(`
    INSERT OR IGNORE INTO sales_customers (name)
    SELECT DISTINCT TRIM(customer_supplier_name) FROM invoices
    WHERE type = 'sales' AND LENGTH(TRIM(customer_supplier_name)) > 0
      AND TRIM(customer_supplier_name) NOT IN ('عميل نقدي', 'عميل نقدي افتراضي', 'عميل كاش', 'عميل كاش افتراضي')
  `);
  await dbRun(`
    CREATE TRIGGER IF NOT EXISTS save_sales_customer
    AFTER INSERT ON invoices
    WHEN NEW.type = 'sales'
      AND LENGTH(TRIM(COALESCE(NEW.customer_supplier_name, ''))) > 0
      AND TRIM(NEW.customer_supplier_name) NOT IN ('عميل نقدي', 'عميل نقدي افتراضي', 'عميل كاش', 'عميل كاش افتراضي')
    BEGIN
      INSERT OR IGNORE INTO sales_customers (name) VALUES (TRIM(NEW.customer_supplier_name));
    END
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
      notes TEXT,
      payment_source TEXT DEFAULT 'cash_register'
    )
  `);

  await dbRun(`
    CREATE TABLE IF NOT EXISTS treasury_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT, 
      amount REAL,
      source TEXT,
      destination TEXT,
      date TEXT,
      notes TEXT,
      created_by TEXT
    )
  `);

  try {
    await dbRun("ALTER TABLE expenses ADD COLUMN payment_source TEXT DEFAULT 'cash_register'");
  } catch (e) {
    // Column might already exist
  }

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
    await dbRun("ALTER TABLE items ADD COLUMN supplier TEXT DEFAULT ''");
  } catch (err) {
    // Column already exists, ignore
  }

  try {
    await dbRun("ALTER TABLE items ADD COLUMN supplier_id INTEGER");
  } catch (err) {
    // Column already exists, ignore
  }

  try {
    await dbRun("ALTER TABLE items ADD COLUMN supplier_name TEXT");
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

  // Function to seed 100+ realistic products, suppliers, invoices and data
  async function seed100ItemsAndFullData() {
    const sample100Items = [
      // ألبان وأجبان
      { barcode: "6223000101111", name: "جبنة عبور لاند فيتا 500ج", purchase_price: 24, retail_price: 30, wholesale_price: 28, quantity: 45, unit: "علبة", low_stock_limit: 15, category: "ألبان وأجبان" },
      { barcode: "6223000101128", name: "جبنة عبور لاند إسطنبولي 500ج", purchase_price: 25, retail_price: 32, wholesale_price: 29, quantity: 38, unit: "علبة", low_stock_limit: 15, category: "ألبان وأجبان" },
      { barcode: "6223000101135", name: "جبنة دومتي بلس فيتا 250ج", purchase_price: 13, retail_price: 17, wholesale_price: 15, quantity: 60, unit: "علبة", low_stock_limit: 20, category: "ألبان وأجبان" },
      { barcode: "6223000101142", name: "جبنة دومتي بلس رومي 250ج", purchase_price: 14, retail_price: 18, wholesale_price: 16, quantity: 50, unit: "علبة", low_stock_limit: 15, category: "ألبان وأجبان" },
      { barcode: "6221000112222", name: "حليب جهينة كامل الدسم 1 لتر", purchase_price: 28, retail_price: 38, wholesale_price: 35, quantity: 9, unit: "علبة", low_stock_limit: 15, category: "ألبان وأجبان" },
      { barcode: "6221000112239", name: "حليب جهينة خالي الدسم 1 لتر", purchase_price: 28, retail_price: 38, wholesale_price: 35, quantity: 24, unit: "علبة", low_stock_limit: 10, category: "ألبان وأجبان" },
      { barcode: "6221000112246", name: "حليب المراعي كامل الدسم 1 لتر", purchase_price: 29, retail_price: 39, wholesale_price: 36, quantity: 32, unit: "علبة", low_stock_limit: 10, category: "ألبان وأجبان" },
      { barcode: "6221000112253", name: "حليب بخيره 500 مل", purchase_price: 13, retail_price: 17, wholesale_price: 15, quantity: 48, unit: "علبة", low_stock_limit: 15, category: "ألبان وأجبان" },
      { barcode: "6221000112260", name: "زبادي جهينة طبيعي 105ج", purchase_price: 6, retail_price: 8.5, wholesale_price: 7.5, quantity: 80, unit: "علبة", low_stock_limit: 25, category: "ألبان وأجبان" },
      { barcode: "6221000112277", name: "زبادي المراعي لايت 105ج", purchase_price: 6.5, retail_price: 9, wholesale_price: 8, quantity: 65, unit: "علبة", low_stock_limit: 20, category: "ألبان وأجبان" },
      { barcode: "6221000112284", name: "جبنة رومي قديم مبشور 250ج", purchase_price: 42, retail_price: 55, wholesale_price: 50, quantity: 22, unit: "طبق", low_stock_limit: 8, category: "ألبان وأجبان" },
      { barcode: "6221000112291", name: "جبنة موزاريلا الفراودة 500ج", purchase_price: 55, retail_price: 72, wholesale_price: 65, quantity: 18, unit: "كيس", low_stock_limit: 10, category: "ألبان وأجبان" },
      { barcode: "6221000112307", name: "قشطة جهينة بلدي 100ج", purchase_price: 18, retail_price: 24, wholesale_price: 21, quantity: 30, unit: "علبة", low_stock_limit: 10, category: "ألبان وأجبان" },
      { barcode: "6221000112314", name: "زبدة لورباك غير مملحة 200ج", purchase_price: 85, retail_price: 110, wholesale_price: 100, quantity: 14, unit: "قطعة", low_stock_limit: 5, category: "ألبان وأجبان" },
      { barcode: "6221000112321", name: "زبدة فيرن خليط 1 كيلو", purchase_price: 110, retail_price: 135, wholesale_price: 125, quantity: 25, unit: "كيلو", low_stock_limit: 8, category: "ألبان وأجبان" },

      // عصائر ومشروبات
      { barcode: "6221034567890", name: "كوكا كولا كانز 330 مل", purchase_price: 7, retail_price: 10, wholesale_price: 9, quantity: 150, unit: "قطعة", low_stock_limit: 30, category: "عصائر ومشروبات" },
      { barcode: "6221034567807", name: "بيبسي كانز 330 مل", purchase_price: 7, retail_price: 10, wholesale_price: 9, quantity: 140, unit: "قطعة", low_stock_limit: 30, category: "عصائر ومشروبات" },
      { barcode: "6221034567814", name: "سفن أب كانز 330 مل", purchase_price: 7, retail_price: 10, wholesale_price: 9, quantity: 120, unit: "قطعة", low_stock_limit: 25, category: "عصائر ومشروبات" },
      { barcode: "6221034567821", name: "فريندا برتقال 250 مل", purchase_price: 5, retail_price: 8, wholesale_price: 7, quantity: 90, unit: "زجاجة", low_stock_limit: 20, category: "عصائر ومشروبات" },
      { barcode: "6221034567838", name: "عصير جهينة مانجو 1 لتر", purchase_price: 22, retail_price: 30, wholesale_price: 27, quantity: 40, unit: "علبة", low_stock_limit: 12, category: "عصائر ومشروبات" },
      { barcode: "6221034567845", name: "عصير جهينة جوافة 1 لتر", purchase_price: 22, retail_price: 30, wholesale_price: 27, quantity: 35, unit: "علبة", low_stock_limit: 12, category: "عصائر ومشروبات" },
      { barcode: "6221034567852", name: "عصير جهينة تفاح 200 مل", purchase_price: 5.5, retail_price: 8, wholesale_price: 7, quantity: 110, unit: "علبة", low_stock_limit: 30, category: "عصائر ومشروبات" },
      { barcode: "6221034567869", name: "عصير المراعي كوكتيل 1 لتر", purchase_price: 24, retail_price: 32, wholesale_price: 28, quantity: 28, unit: "علبة", low_stock_limit: 10, category: "عصائر ومشروبات" },
      { barcode: "6221054321012", name: "مياه نستله 1.5 لتر", purchase_price: 6, retail_price: 9, wholesale_price: 8, quantity: 180, unit: "زجاجة", low_stock_limit: 40, category: "عصائر ومشروبات" },
      { barcode: "6221054321098", name: "كرتونة مياه نستله 20 زجاجة", purchase_price: 60, retail_price: 80, wholesale_price: 75, quantity: 4, unit: "كرتونة", low_stock_limit: 10, category: "عصائر ومشروبات" },
      { barcode: "6221054321029", name: "مياه بركة 600 مل", purchase_price: 3.5, retail_price: 5, wholesale_price: 4.5, quantity: 220, unit: "زجاجة", low_stock_limit: 50, category: "عصائر ومشروبات" },
      { barcode: "6221054321036", name: "شاي العروسة 250ج", purchase_price: 38, retail_price: 48, wholesale_price: 44, quantity: 55, unit: "باكو", low_stock_limit: 15, category: "عصائر ومشروبات" },
      { barcode: "6221054321043", name: "شاي ليبتون 100 فتلة", purchase_price: 62, retail_price: 78, wholesale_price: 72, quantity: 42, unit: "علبة", low_stock_limit: 12, category: "عصائر ومشروبات" },
      { barcode: "6221054321050", name: "نسكافيه بلاك 100ج", purchase_price: 70, retail_price: 92, wholesale_price: 85, quantity: 20, unit: "برطمان", low_stock_limit: 8, category: "عصائر ومشروبات" },
      { barcode: "6221054321067", name: "نسكافيه 3 في 1 كلاسيك", purchase_price: 4.5, retail_price: 6, wholesale_price: 5.5, quantity: 300, unit: "كيس", low_stock_limit: 60, category: "عصائر ومشروبات" },
      { barcode: "6221054321074", name: "بن شاهين فاتح محوج 200ج", purchase_price: 68, retail_price: 88, wholesale_price: 80, quantity: 25, unit: "باكو", low_stock_limit: 10, category: "عصائر ومشروبات" },
      { barcode: "6221054321081", name: "بن العروبة سادة 100ج", purchase_price: 30, retail_price: 40, wholesale_price: 36, quantity: 30, unit: "باكو", low_stock_limit: 10, category: "عصائر ومشروبات" },

      // بقالة وزيوت
      { barcode: "6224000334444", name: "أرز المطبخ ممتاز 1 كيلو", purchase_price: 22, retail_price: 28, wholesale_price: 26, quantity: 110, unit: "كيلو", low_stock_limit: 20, category: "بقالة وزيوت" },
      { barcode: "6224000334451", name: "أرز الضحى فاخر 1 كيلو", purchase_price: 27, retail_price: 35, wholesale_price: 32, quantity: 85, unit: "كيلو", low_stock_limit: 20, category: "بقالة وزيوت" },
      { barcode: "6224000334468", name: "أرز الساعة 5 كيلو", purchase_price: 125, retail_price: 155, wholesale_price: 142, quantity: 30, unit: "شكارة", low_stock_limit: 8, category: "بقالة وزيوت" },
      { barcode: "6224000334475", name: "زيت عافية عباد الشمس 1.6 لتر", purchase_price: 95, retail_price: 120, wholesale_price: 110, quantity: 40, unit: "زجاجة", low_stock_limit: 10, category: "بقالة وزيوت" },
      { barcode: "6224000334482", name: "زيت كريستال ذرة 800 مل", purchase_price: 62, retail_price: 78, wholesale_price: 72, quantity: 50, unit: "زجاجة", low_stock_limit: 12, category: "بقالة وزيوت" },
      { barcode: "6224000334499", name: "زيت هلا عباد 800 مل", purchase_price: 48, retail_price: 60, wholesale_price: 55, quantity: 65, unit: "زجاجة", low_stock_limit: 15, category: "بقالة وزيوت" },
      { barcode: "6224000334505", name: "زيت زيتون وادي فود 500 مل", purchase_price: 140, retail_price: 180, wholesale_price: 165, quantity: 16, unit: "زجاجة", low_stock_limit: 5, category: "بقالة وزيوت" },
      { barcode: "6224000334512", name: "سمنة كريستال ذرة 700ج", purchase_price: 58, retail_price: 74, wholesale_price: 68, quantity: 32, unit: "برطمان", low_stock_limit: 10, category: "بقالة وزيوت" },
      { barcode: "6224000334529", name: "سمنة روابي بلدي 1.5 كيلو", purchase_price: 115, retail_price: 145, wholesale_price: 132, quantity: 22, unit: "علبة", low_stock_limit: 6, category: "بقالة وزيوت" },
      { barcode: "6224000334536", name: "مكرونة الملكة اسباجيتي 400ج", purchase_price: 9.5, retail_price: 13, wholesale_price: 11.5, quantity: 140, unit: "كيس", low_stock_limit: 30, category: "بقالة وزيوت" },
      { barcode: "6224000334543", name: "مكرونة الملكة بنة 400ج", purchase_price: 9.5, retail_price: 13, wholesale_price: 11.5, quantity: 150, unit: "كيس", low_stock_limit: 30, category: "بقالة وزيوت" },
      { barcode: "6224000334550", name: "مكرونة الضحى شعرية 400ج", purchase_price: 12, retail_price: 16, wholesale_price: 14.5, quantity: 90, unit: "كيس", low_stock_limit: 20, category: "بقالة وزيوت" },
      { barcode: "6224000334567", name: "مكرونة حواء لسان عصفور 400ج", purchase_price: 9, retail_price: 12.5, wholesale_price: 11, quantity: 110, unit: "كيس", low_stock_limit: 25, category: "بقالة وزيوت" },
      { barcode: "6224000334574", name: "دقيق الضحى فاخر 1 كيلو", purchase_price: 18, retail_price: 24, wholesale_price: 22, quantity: 75, unit: "كيلو", low_stock_limit: 20, category: "بقالة وزيوت" },
      { barcode: "6224000334581", name: "دقيق المطبخ 1 كيلو", purchase_price: 16, retail_price: 21, wholesale_price: 19, quantity: 95, unit: "كيلو", low_stock_limit: 20, category: "بقالة وزيوت" },
      { barcode: "6224000334598", name: "سكر الأسرة 1 كيلو", purchase_price: 27, retail_price: 35, wholesale_price: 32, quantity: 130, unit: "كيلو", low_stock_limit: 30, category: "بقالة وزيوت" },
      { barcode: "6224000334604", name: "سكر المطبخ بلوري 1 كيلو", purchase_price: 26, retail_price: 34, wholesale_price: 31, quantity: 100, unit: "كيلو", low_stock_limit: 25, category: "بقالة وزيوت" },
      { barcode: "6224000334611", name: "ملح طعام بونو 300ج", purchase_price: 2.5, retail_price: 4, wholesale_price: 3.5, quantity: 200, unit: "كيس", low_stock_limit: 40, category: "بقالة وزيوت" },

      // معلبات وصلصات
      { barcode: "6225000441011", name: "صلصة طماطم هاينز 360ج", purchase_price: 18, retail_price: 24, wholesale_price: 21, quantity: 60, unit: "برطمان", low_stock_limit: 15, category: "معلبات وصلصات" },
      { barcode: "6225000441028", name: "صلصة فاين فودز 280ج", purchase_price: 14, retail_price: 19, wholesale_price: 17, quantity: 70, unit: "برطمان", low_stock_limit: 15, category: "معلبات وصلصات" },
      { barcode: "6225000441035", name: "كاتشب هاينز ضاغط 285ج", purchase_price: 25, retail_price: 32, wholesale_price: 29, quantity: 45, unit: "عبوة", low_stock_limit: 10, category: "معلبات وصلصات" },
      { barcode: "6225000441042", name: "مايونيز هاينز 285ج", purchase_price: 28, retail_price: 36, wholesale_price: 32, quantity: 38, unit: "عبوة", low_stock_limit: 10, category: "معلبات وصلصات" },
      { barcode: "6225000441059", name: "تونة سان جيو مفتتة 185ج", purchase_price: 28, retail_price: 36, wholesale_price: 32, quantity: 80, unit: "علبة", low_stock_limit: 20, category: "معلبات وصلصات" },
      { barcode: "6225000441066", name: "تونة دولفين قطع 200ج", purchase_price: 42, retail_price: 54, wholesale_price: 48, quantity: 65, unit: "علبة", low_stock_limit: 15, category: "معلبات وصلصات" },
      { barcode: "6225000441073", name: "فول حدائق كاليفورنيا 400ج", purchase_price: 11, retail_price: 15, wholesale_price: 13.5, quantity: 120, unit: "علبة", low_stock_limit: 25, category: "معلبات وصلصات" },
      { barcode: "6225000441080", name: "فول أمريكانا خلطة 400ج", purchase_price: 10.5, retail_price: 14.5, wholesale_price: 13, quantity: 110, unit: "علبة", low_stock_limit: 25, category: "معلبات وصلصات" },
      { barcode: "6225000441097", name: "مشروم أمريكانا شرائح 400ج", purchase_price: 32, retail_price: 42, wholesale_price: 38, quantity: 35, unit: "علبة", low_stock_limit: 10, category: "معلبات وصلصات" },
      { barcode: "6225000441103", name: "ذرة حلوة جولد ليف 340ج", purchase_price: 26, retail_price: 34, wholesale_price: 30, quantity: 40, unit: "علبة", low_stock_limit: 10, category: "معلبات وصلصات" },
      { barcode: "6225000441110", name: "مرقة دجاج فاين فودز 12 مكعب", purchase_price: 12, retail_price: 16, wholesale_price: 14.5, quantity: 95, unit: "علبة", low_stock_limit: 20, category: "معلبات وصلصات" },
      { barcode: "6225000441127", name: "خردل هاينز أصفر 220ج", purchase_price: 22, retail_price: 29, wholesale_price: 26, quantity: 28, unit: "عبوة", low_stock_limit: 8, category: "معلبات وصلصات" },

      // مجمدات ومصنعات
      { barcode: "6226000552018", name: "برجر أطياب بقرى 8 قطع", purchase_price: 75, retail_price: 98, wholesale_price: 88, quantity: 22, unit: "علبة", low_stock_limit: 8, category: "مجمدات ومصنعات" },
      { barcode: "6226000552025", name: "كفتة أطياب مشوية 900ج", purchase_price: 110, retail_price: 140, wholesale_price: 128, quantity: 18, unit: "كيس", low_stock_limit: 6, category: "مجمدات ومصنعات" },
      { barcode: "6226000552032", name: "بانيه كوكي عادي 1 كيلو", purchase_price: 120, retail_price: 155, wholesale_price: 140, quantity: 25, unit: "علبة", low_stock_limit: 8, category: "مجمدات ومصنعات" },
      { barcode: "6226000552049", name: "بانيه كوكي حار 1 كيلو", purchase_price: 120, retail_price: 155, wholesale_price: 140, quantity: 20, unit: "علبة", low_stock_limit: 8, category: "مجمدات ومصنعات" },
      { barcode: "6226000552056", name: "فراخ مجمده العابد 1.1 كيلو", purchase_price: 105, retail_price: 130, wholesale_price: 120, quantity: 15, unit: "قطعة", low_stock_limit: 5, category: "مجمدات ومصنعات" },
      { barcode: "6226000552063", name: "ملوخية بسمة مجمده 400ج", purchase_price: 12, retail_price: 16.5, wholesale_price: 14.5, quantity: 50, unit: "كيس", low_stock_limit: 15, category: "مجمدات ومصنعات" },
      { barcode: "6226000552070", name: "خضار مشكل بسمة 400ج", purchase_price: 14, retail_price: 19, wholesale_price: 17, quantity: 45, unit: "كيس", low_stock_limit: 12, category: "مجمدات ومصنعات" },
      { barcode: "6226000552087", name: "بطاطس فارم فرتس 2.5 كيلو", purchase_price: 95, retail_price: 125, wholesale_price: 112, quantity: 16, unit: "كيس", low_stock_limit: 5, category: "مجمدات ومصنعات" },
      { barcode: "6226000552094", name: "جلاش الكرامة 350ج", purchase_price: 15, retail_price: 21, wholesale_price: 18.5, quantity: 40, unit: "لفة", low_stock_limit: 10, category: "مجمدات ومصنعات" },
      { barcode: "6226000552100", name: "سمبوسك الكرامة بالجبنة 500ج", purchase_price: 28, retail_price: 36, wholesale_price: 32, quantity: 30, unit: "علبة", low_stock_limit: 10, category: "مجمدات ومصنعات" },

      // تسالي وشوكولاتة
      { barcode: "6222012345678", name: "شوكولاتة جالاكسي بالبندق", purchase_price: 12, retail_price: 18, wholesale_price: 16, quantity: 12, unit: "قطعة", low_stock_limit: 25, category: "تسالي وشوكولاتة" },
      { barcode: "6227000663015", name: "شيبسي طماطم عائلي", purchase_price: 8, retail_price: 12, wholesale_price: 10.5, quantity: 85, unit: "كيس", low_stock_limit: 20, category: "تسالي وشوكولاتة" },
      { barcode: "6227000663022", name: "شيبسي ملح وخل كبير", purchase_price: 8, retail_price: 12, wholesale_price: 10.5, quantity: 90, unit: "كيس", low_stock_limit: 20, category: "تسالي وشوكولاتة" },
      { barcode: "6227000663039", name: "دوريتوس بالجبنة الناتشو", purchase_price: 9, retail_price: 13, wholesale_price: 11.5, quantity: 70, unit: "كيس", low_stock_limit: 15, category: "تسالي وشوكولاتة" },
      { barcode: "6227000663046", name: "بيج شيبس فلفل حلو", purchase_price: 5, retail_price: 8, wholesale_price: 7, quantity: 110, unit: "كيس", low_stock_limit: 25, category: "تسالي وشوكولاتة" },
      { barcode: "6227000663053", name: "شوكولاتة كادبوري بابلي 87ج", purchase_price: 22, retail_price: 30, wholesale_price: 26, quantity: 40, unit: "قطعة", low_stock_limit: 12, category: "تسالي وشوكولاتة" },
      { barcode: "6227000663060", name: "شوكولاتة كيت كات 4 أصابع", purchase_price: 15, retail_price: 21, wholesale_price: 18.5, quantity: 65, unit: "قطعة", low_stock_limit: 15, category: "تسالي وشوكولاتة" },
      { barcode: "6227000663077", name: "بسكويت أولكر لوكر بالموز", purchase_price: 6, retail_price: 9, wholesale_price: 8, quantity: 100, unit: "قطعة", low_stock_limit: 20, category: "تسالي وشوكولاتة" },
      { barcode: "6227000663084", name: "بسكويت بيمبو الشوكولاتة", purchase_price: 4.5, retail_price: 7, wholesale_price: 6, quantity: 130, unit: "قطعة", low_stock_limit: 30, category: "تسالي وشوكولاتة" },
      { barcode: "6227000663091", name: "بسكويت شاي أولكر 12 قطعة", purchase_price: 3.5, retail_price: 5, wholesale_price: 4.5, quantity: 150, unit: "باكو", low_stock_limit: 35, category: "تسالي وشوكولاتة" },
      { barcode: "6227000663107", name: "مارشميلو كاندي 150ج", purchase_price: 12, retail_price: 17, wholesale_price: 15, quantity: 45, unit: "كيس", low_stock_limit: 10, category: "تسالي وشوكولاتة" },
      { barcode: "6227000663114", name: "لبان كليرتس نعناع", purchase_price: 2, retail_price: 3.5, wholesale_price: 3, quantity: 200, unit: "شريط", low_stock_limit: 40, category: "تسالي وشوكولاتة" },

      // منظفات ورقيات
      { barcode: "6228000774012", name: "مسحوق أريال أوتوماتيك 4 كيلو", purchase_price: 180, retail_price: 230, wholesale_price: 210, quantity: 25, unit: "شكارة", low_stock_limit: 8, category: "منظفات ورقيات" },
      { barcode: "6228000774029", name: "مسحوق برسيل جيل 2.6 لتر", purchase_price: 125, retail_price: 160, wholesale_price: 145, quantity: 30, unit: "زجاجة", low_stock_limit: 8, category: "منظفات ورقيات" },
      { barcode: "6228000774036", name: "مسحوق باهي يدوي 1 كيلو", purchase_price: 28, retail_price: 36, wholesale_price: 32, quantity: 60, unit: "كيس", low_stock_limit: 15, category: "منظفات ورقيات" },
      { barcode: "6228000774043", name: "صابون أطباق فيري 650 مل", purchase_price: 32, retail_price: 42, wholesale_price: 38, quantity: 50, unit: "زجاجة", low_stock_limit: 12, category: "منظفات ورقيات" },
      { barcode: "6228000774050", name: "صابون أطباق بريل 1 لتر", purchase_price: 24, retail_price: 32, wholesale_price: 28, quantity: 65, unit: "زجاجة", low_stock_limit: 15, category: "منظفات ورقيات" },
      { barcode: "6228000774067", name: "مناديل فاين ناعمة 550 منديل", purchase_price: 48, retail_price: 62, wholesale_price: 56, quantity: 40, unit: "علبة", low_stock_limit: 10, category: "منظفات ورقيات" },
      { barcode: "6228000774074", name: "مناديل مطبخ زينة 4 رول", purchase_price: 32, retail_price: 42, wholesale_price: 38, quantity: 45, unit: "لفة", low_stock_limit: 12, category: "منظفات ورقيات" },
      { barcode: "6228000774081", name: "ورق تواليت فاين 6 رول", purchase_price: 38, retail_price: 50, wholesale_price: 45, quantity: 35, unit: "لفة", low_stock_limit: 10, category: "منظفات ورقيات" },
      { barcode: "6228000774098", name: "ورق ألومنيوم فريش 10 متر", purchase_price: 28, retail_price: 37, wholesale_price: 33, quantity: 50, unit: "لفة", low_stock_limit: 12, category: "منظفات ورقيات" },
      { barcode: "6228000774104", name: "أكياس قمامة زينة 70x90 سم", purchase_price: 22, retail_price: 30, wholesale_price: 26, quantity: 55, unit: "لفة", low_stock_limit: 15, category: "منظفات ورقيات" },

      // عناية شخصية
      { barcode: "6229000885019", name: "صابون لوكس معطر 120ج", purchase_price: 9, retail_price: 13, wholesale_price: 11.5, quantity: 120, unit: "قطعة", low_stock_limit: 25, category: "عناية شخصية" },
      { barcode: "6229000885026", name: "صابون دوف بيضاء 100ج", purchase_price: 18, retail_price: 25, wholesale_price: 22, quantity: 90, unit: "قطعة", low_stock_limit: 20, category: "عناية شخصية" },
      { barcode: "6229000885033", name: "شامبو هيد اند شولدرز 400مل", purchase_price: 55, retail_price: 72, wholesale_price: 65, quantity: 30, unit: "عبوة", low_stock_limit: 8, category: "عناية شخصية" },
      { barcode: "6229000885040", name: "شامبو بانتين بديل الزيت 360مل", purchase_price: 50, retail_price: 66, wholesale_price: 58, quantity: 28, unit: "عبوة", low_stock_limit: 8, category: "عناية شخصية" },
      { barcode: "6229000885057", name: "معجون أسنان سيجنال 120مل", purchase_price: 20, retail_price: 27, wholesale_price: 24, quantity: 70, unit: "أنبوب", low_stock_limit: 15, category: "عناية شخصية" },
      { barcode: "6229000885064", name: "معجون أسنان سنسوداين 75مل", purchase_price: 42, retail_price: 56, wholesale_price: 50, quantity: 40, unit: "أنبوب", low_stock_limit: 10, category: "عناية شخصية" },
      { barcode: "6229000885071", name: "بلسم صان سيلك ليمون 350مل", purchase_price: 32, retail_price: 43, wholesale_price: 38, quantity: 35, unit: "عبوة", low_stock_limit: 10, category: "عناية شخصية" },
      { barcode: "6229000885088", name: "شاور جيل كاماي أحمر 750مل", purchase_price: 45, retail_price: 60, wholesale_price: 53, quantity: 25, unit: "عبوة", low_stock_limit: 6, category: "عناية شخصية" },
      { barcode: "6229000885095", name: "حفاضات بيللا مقاس 4 كبير 40 حفاضة", purchase_price: 130, retail_price: 165, wholesale_price: 150, quantity: 20, unit: "عبوة", low_stock_limit: 5, category: "عناية شخصية" },
      { barcode: "6229000885101", name: "فوائد صحية أولويز بلس 16 قطعة", purchase_price: 32, retail_price: 42, wholesale_price: 38, quantity: 50, unit: "عبوة", low_stock_limit: 12, category: "عناية شخصية" },

      // عطارة ومستلزمات
      { barcode: "6221000996016", name: "فلفل أسود حصى 100ج", purchase_price: 25, retail_price: 34, wholesale_price: 30, quantity: 60, unit: "كيس", low_stock_limit: 15, category: "عطارة ومستلزمات" },
      { barcode: "6221000996023", name: "كمون مطحون 100ج", purchase_price: 28, retail_price: 38, wholesale_price: 34, quantity: 55, unit: "كيس", low_stock_limit: 15, category: "عطارة ومستلزمات" },
      { barcode: "6221000996030", name: "شطة حارة مطحونة 100ج", purchase_price: 15, retail_price: 22, wholesale_price: 19, quantity: 70, unit: "كيس", low_stock_limit: 15, category: "عطارة ومستلزمات" },
      { barcode: "6221000996047", name: "كركديه أسواني فاخر 250ج", purchase_price: 35, retail_price: 48, wholesale_price: 42, quantity: 40, unit: "كيس", low_stock_limit: 10, category: "عطارة ومستلزمات" },
      { barcode: "6221000996054", name: "فاصوليا بيضاء الضحى 500ج", purchase_price: 28, retail_price: 36, wholesale_price: 32, quantity: 45, unit: "كيس", low_stock_limit: 10, category: "عطارة ومستلزمات" },
      { barcode: "6221000996061", name: "عدس أصفر الضحى 500ج", purchase_price: 26, retail_price: 34, wholesale_price: 30, quantity: 50, unit: "كيس", low_stock_limit: 12, category: "عطارة ومستلزمات" },
      { barcode: "6221000996078", name: "خميرة فورية كوكس 11ج", purchase_price: 3, retail_price: 5, wholesale_price: 4, quantity: 250, unit: "ظرف", low_stock_limit: 50, category: "عطارة ومستلزمات" },
      { barcode: "6221000996085", name: "بيكنج بودر كوكس 16ج", purchase_price: 3, retail_price: 5, wholesale_price: 4, quantity: 240, unit: "ظرف", low_stock_limit: 50, category: "عطارة ومستلزمات" },
      { barcode: "6221000996092", name: "فانيليا كوكس 5 أظرف", purchase_price: 4, retail_price: 6.5, wholesale_price: 5.5, quantity: 180, unit: "علبة", low_stock_limit: 30, category: "عطارة ومستلزمات" },
      { barcode: "6221000996108", name: "خل أبيض هاينز 1 لتر", purchase_price: 12, retail_price: 17, wholesale_price: 15, quantity: 80, unit: "زجاجة", low_stock_limit: 20, category: "عطارة ومستلزمات" }
    ];

    for (const item of sample100Items) {
      const existing = await dbGet("SELECT id FROM items WHERE barcode = ?", [item.barcode]);
      if (!existing) {
        await dbRun(
          `INSERT INTO items (barcode, name, purchase_price, retail_price, wholesale_price, quantity, unit, low_stock_limit, category)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [item.barcode, item.name, item.purchase_price, item.retail_price, item.wholesale_price, item.quantity, item.unit, item.low_stock_limit, item.category]
        );
      }
    }

    // Seed 10 Suppliers
    const suppliersCount = await dbGet("SELECT COUNT(*) as count FROM suppliers");
    if (suppliersCount.count < 5) {
      const defaultSuppliers = [
        { name: "شركة الوداد لتجارة الجملة والتوزيع", phone: "01099887766", address: "شارع رمسيس، القاهرة" },
        { name: "مصنع النور للصناعات الغذائية والألبان", phone: "01222334455", address: "المنطقة الصناعية، 6 أكتوبر" },
        { name: "الشركة المصرية المتحدة للمشروبات والأغذية", phone: "01144556677", address: "ش جسر السويس، عين شمس" },
        { name: "مجموعة الأهرام للتجارة والتوريدات", phone: "01001122334", address: "طريق مصر إسكندرية الزراعي" },
        { name: "شركة الدلتا للتوزيع والخدمات اللوجستية", phone: "01288776655", address: "طنطا - شارع البحر" },
        { name: "مؤسسة البركة للمستوردات والمواد الغذائية", phone: "01555443322", address: "السويس - حي الأربعين" },
        { name: "شركة العالمية للمنظفات والورقيات", phone: "01033221100", address: "العاشر من رمضان - المنطقة الثالثة" },
        { name: "شركة النيل للزيوت والحبوب", phone: "01244556677", address: "الزقازيق - طريق المعاهد" },
        { name: "الشركة الوطنية للمجمدات واللحوم", phone: "01199887711", address: "الاسكندرية - كرموز" },
        { name: "شركة العبد للاستيراد والتصدير", phone: "01055443322", address: "دمياط - المنطقة الحرة" }
      ];
      for (const sup of defaultSuppliers) {
        await dbRun("INSERT INTO suppliers (name, phone, address) VALUES (?, ?, ?)", [sup.name, sup.phone, sup.address]);
      }
    }

    // Seed Invoices
    const invoicesCount = await dbGet("SELECT COUNT(*) as count FROM invoices");
    if (invoicesCount.count < 8) {
      const pastDate = (daysAgo: number) => {
        const d = new Date();
        d.setDate(d.getDate() - daysAgo);
        return d.toISOString().split("T")[0];
      };
      const dateToday = new Date().toISOString().split("T")[0];

      const mockInvoicesData = [
        {
          num: "SINV-5001", type: "sales", daysAgo: 10, customer: "عميل كاش - سوبرماركت الهداية", payment: "cash_register", sale_type: "retail",
          subtotal: 450, tax: 45, discount: 15, total: 480, paid: 480, remaining: 0, by: "cashier",
          items: [
            { barcode: "6221000112222", name: "حليب جهينة كامل الدسم 1 لتر", qty: 5, unit: "علبة", price: 38, cost: 28, total: 190 },
            { barcode: "6223000101111", name: "جبنة عبور لاند فيتا 500ج", qty: 6, unit: "علبة", price: 30, cost: 24, total: 180 },
            { barcode: "6221034567890", name: "كوكا كولا كانز 330 مل", qty: 8, unit: "قطعة", price: 10, cost: 7, total: 80 }
          ]
        },
        {
          num: "PINV-6001", type: "purchases", daysAgo: 8, customer: "مصنع النور للصناعات الغذائية والألبان", payment: "main_safe", sale_type: null,
          subtotal: 3500, tax: 0, discount: 100, total: 3400, paid: 3400, remaining: 0, by: "store",
          items: [
            { barcode: "6223000101111", name: "جبنة عبور لاند فيتا 500ج", qty: 100, unit: "علبة", price: 24, cost: 24, total: 2400 },
            { barcode: "6221000112222", name: "حليب جهينة كامل الدسم 1 لتر", qty: 35, unit: "علبة", price: 28, cost: 28, total: 980 }
          ]
        },
        {
          num: "SINV-5002", type: "sales", daysAgo: 6, customer: "مطعم البرنس (عميل جملة)", payment: "cash_register", sale_type: "wholesale",
          subtotal: 1850, tax: 0, discount: 50, total: 1800, paid: 1800, remaining: 0, by: "admin",
          items: [
            { barcode: "6224000334444", name: "أرز المطبخ ممتاز 1 كيلو", qty: 50, unit: "كيلو", price: 26, cost: 22, total: 1300 },
            { barcode: "6224000334475", name: "زيت عافية عباد الشمس 1.6 لتر", qty: 5, unit: "زجاجة", price: 110, cost: 95, total: 550 }
          ]
        },
        {
          num: "SINV-5003", type: "sales", daysAgo: 4, customer: "عميل نقدي", payment: "cash_register", sale_type: "retail",
          subtotal: 320, tax: 32, discount: 0, total: 352, paid: 352, remaining: 0, by: "cashier",
          items: [
            { barcode: "6227000663015", name: "شيبسي طماطم عائلي", qty: 10, unit: "كيس", price: 12, cost: 8, total: 120 },
            { barcode: "6221054321012", name: "مياه نستله 1.5 لتر", qty: 10, unit: "زجاجة", price: 9, cost: 6, total: 90 },
            { barcode: "6222012345678", name: "شوكولاتة جالاكسي بالبندق", qty: 6, unit: "قطعة", price: 18, cost: 12, total: 108 }
          ]
        },
        {
          num: "PINV-6002", type: "purchases", daysAgo: 2, customer: "شركة العالمية للمنظفات والورقيات", payment: "main_safe", sale_type: null,
          subtotal: 5200, tax: 200, discount: 150, total: 5250, paid: 5250, remaining: 0, by: "admin",
          items: [
            { barcode: "6228000774012", name: "مسحوق أريال أوتوماتيك 4 كيلو", qty: 20, unit: "شكارة", price: 180, cost: 180, total: 3600 },
            { barcode: "6228000774067", name: "مناديل فاين ناعمة 550 منديل", qty: 30, unit: "علبة", price: 48, cost: 48, total: 1440 }
          ]
        },
        {
          num: "SINV-5004", type: "sales", daysAgo: 0, customer: "عميل نقدي افتراضي", payment: "cash_register", sale_type: "retail",
          subtotal: 580, tax: 0, discount: 20, total: 560, paid: 600, remaining: 0, by: "cashier",
          items: [
            { barcode: "6226000552032", name: "بانيه كوكي عادي 1 كيلو", qty: 2, unit: "علبة", price: 155, cost: 120, total: 310 },
            { barcode: "6224000334536", name: "مكرونة الملكة اسباجيتي 400ج", qty: 10, unit: "كيس", price: 13, cost: 9.5, total: 130 },
            { barcode: "6225000441011", name: "صلصة طماطم هاينز 360ج", qty: 5, unit: "برطمان", price: 24, cost: 18, total: 120 }
          ]
        }
      ];

      for (const inv of mockInvoicesData) {
        const invDate = inv.daysAgo === 0 ? dateToday : pastDate(inv.daysAgo);
        await dbRun(
          `INSERT INTO invoices (invoice_number, type, date, customer_supplier_name, payment_source, sale_type, subtotal, tax, discount, total, paid, remaining, created_by, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [inv.num, inv.type, invDate, inv.customer, inv.payment, inv.sale_type, inv.subtotal, inv.tax, inv.discount, inv.total, inv.paid, inv.remaining, inv.by, invDate + "T12:00:00Z"]
        );
        const invIdRes = await dbGet("SELECT last_insert_rowid() as id");
        const invId = invIdRes.id;
        for (const item of inv.items) {
          await dbRun(
            `INSERT INTO invoice_items (invoice_id, barcode, name, quantity, unit, price, cost_price, total)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [invId, item.barcode, item.name, item.qty, item.unit, item.price, item.cost, item.total]
          );
        }
      }
    }

    // Seed Expenses
    const expensesCount = await dbGet("SELECT COUNT(*) as count FROM expenses");
    if (expensesCount.count < 5) {
      const todayStr = new Date().toISOString().split("T")[0];
      const defaultExpenses = [
        { title: "شراء ثلاجة عرض ألبان رئيسية", amount: 14500.00, date: todayStr, category: "شراء جهاز", notes: "ثلاجة توشيبا 30 قدم جديدة" },
        { title: "أعمال صيانة وإصلاح التكييف المركزي", amount: 650.00, date: todayStr, category: "صيانة", notes: "تعبئة الفريون وتغيير فلتر الهواء" },
        { title: "تكلفة لافتة المحل الخارجية المضيئة", amount: 3200.00, date: todayStr, category: "بناء", notes: "لوحة ليد أكريليك باسم سوبرماركت المدينة" },
        { title: "فاتورة كهرباء ومياه شهرية", amount: 1850.00, date: todayStr, category: "فواتير خدمية", notes: "سداد فاتورة العداد التجاري" },
        { title: "رواتب ومستحقات العمال والكاشيرية", amount: 12000.00, date: todayStr, category: "أجور ومرتبات", notes: "مرتبات شهر كامل لجميع طاقم العمل" },
        { title: "مطبوعات وكراتين وتغليف الفواتير", amount: 800.00, date: todayStr, category: "دعاية وإعلان", notes: "أكياس مطبوعة باسم المحل ورول حراري" }
      ];
      for (const exp of defaultExpenses) {
        await dbRun("INSERT INTO expenses (title, amount, date, category, notes, payment_source) VALUES (?, ?, ?, ?, ?, ?)", [
          exp.title, exp.amount, exp.date, exp.category, exp.notes
        ]);
      }
    }

    // Seed Users if empty
    const usersCount = await dbGet("SELECT COUNT(*) as count FROM users");
    if (usersCount.count === 0) {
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
    }

    // Log seed completion
    await dbRun("INSERT INTO logs (timestamp, user, action, details) VALUES (?, 'SYSTEM', 'تغذية البيانات الشاملة', ?)", [
      new Date().toISOString(),
      "تم إدراج 105 صنف متكامل وتغذية قاعدة البيانات بالموردين والفواتير والمصروفات"
    ]);
  }

  // Auto-run seed if items count < 50
  const currentItemsCount = await dbGet("SELECT COUNT(*) as count FROM items");
  if (currentItemsCount.count < 50) {
    // await seed100ItemsAndFullData();
  }

  // Ensure Developer Account (innocode / yrcode) always exists
  try {
    const devPermissions = JSON.stringify([
      "sales", "purchases", "items", "suppliers", "reports", "users", "developer",
      "dashboard_stats", "view_purchases_invoices", "edit_invoice", "delete_invoice", "return_invoice"
    ]);
    const devUserExists = await dbGet("SELECT * FROM users WHERE username = ?", ["innocode"]);
    if (!devUserExists) {
      await dbRun(
        "INSERT INTO users (username, password, name, role, permissions) VALUES (?, ?, ?, ?, ?)",
        ["innocode", "yrcode", "مبرمج النظام (InnoCode)", "developer", devPermissions]
      );
    } else {
      await dbRun(
        "UPDATE users SET password = ?, role = 'developer', permissions = ? WHERE username = ?",
        ["yrcode", devPermissions, "innocode"]
      );
    }
  } catch (err) {
    console.error("Error syncing innocode developer account:", err);
  }

  // Standalone seed for Partners and Expenses (DISABLED)
  /*
  const partnersCount = await dbGet("SELECT COUNT(*) as count FROM partners");
  // ...
  const expensesCount = await dbGet("SELECT COUNT(*) as count FROM expenses");
  // ...
  */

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
      const { barcode, name, purchase_price, retail_price, wholesale_price, quantity, unit, low_stock_limit, is_unlimited, category, supplier_id, supplier_name, logCreator } = req.body;
      const isUnlimitedVal = is_unlimited ? 1 : 0;
      const categoryVal = category || 'عام';
      const result = await dbRun(
        "INSERT INTO items (barcode, name, purchase_price, retail_price, wholesale_price, quantity, unit, low_stock_limit, is_unlimited, category, supplier_id, supplier_name) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [barcode, name, Number(purchase_price), Number(retail_price), Number(wholesale_price), Number(quantity), unit, Number(low_stock_limit), isUnlimitedVal, categoryVal, supplier_id || null, supplier_name || null]
      );

      await dbRun("INSERT INTO logs (timestamp, user, action, details) VALUES (?, ?, 'إضافة صنف', ?)", [
        new Date().toISOString(),
        logCreator || "المدير",
        `تم إضافة صنف جديد: ${name} (باركود: ${barcode})، سعر بيع قطاعي: ${retail_price}، المورد: ${supplier_name || "غير محدد"}`
      ]);

      res.json({ success: true, id: result.id });
    } catch (err: any) {
      res.status(500).json({ error: "الباركود قد يكون مكررًا أو البيانات غير مكتملة." });
    }
  });

  app.put("/api/items/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const { barcode, name, purchase_price, retail_price, wholesale_price, quantity, unit, low_stock_limit, is_unlimited, category, supplier_id, supplier_name, logCreator } = req.body;
      const categoryVal = category || 'عام';
      
      const original = await dbGet("SELECT * FROM items WHERE id = ?", [id]);
      if (!original) {
        return res.status(404).json({ error: "الصنف غير موجود بمجموعة البيانات." });
      }

      const isUnlimitedVal = is_unlimited ? 1 : 0;
      // Preserve existing inventory quantity strictly - stock is managed automatically via invoices and audits
      const targetQuantity = original.quantity;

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
      if (original.supplier_name !== supplier_name) {
        changes.push(`المورد: "${original.supplier_name || 'غير محدد'}" -> "${supplier_name || 'غير محدد'}"`);
      }

      await dbRun(
        "UPDATE items SET barcode = ?, name = ?, purchase_price = ?, retail_price = ?, wholesale_price = ?, quantity = ?, unit = ?, low_stock_limit = ?, is_unlimited = ?, category = ?, supplier_id = ?, supplier_name = ? WHERE id = ?",
        [barcode, name, Number(purchase_price), Number(retail_price), Number(wholesale_price), targetQuantity, unit, Number(low_stock_limit), isUnlimitedVal, categoryVal, supplier_id || null, supplier_name || null, id]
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
      const logDetails = `تم اعتماد جرد مخزن كامل وتفصيلي بواسطة ${audited_by || "المدير العام"}. إجمالي الأصناف المجرودة: ${items.length} صنف. العجز الكلي: ${(net_deficit || 0).toFixed(2)} ج.م. الزيادة الكلية: ${(net_surplus || 0).toFixed(2)} ج.م. ملاحظات: ${notes || "لا يوجد"}`;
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
      if (!invoice_number || !supplier_name || !Array.isArray(invoiceItems) || invoiceItems.length === 0) {
        return res.status(400).json({ error: "بيانات الفاتورة غير مكتملة." });
      }
      for (const item of invoiceItems) {
        if (!item.barcode || isNaN(Number(item.quantity)) || Number(item.quantity) <= 0) {
          return res.status(400).json({ error: "بيانات الأصناف غير صحيحة." });
        }
      }

      // Wrap in manual SQLite transaction logic / sequence
      const created_at = new Date().toISOString();
      const { id: invoice_id } = await dbRun(`
        INSERT INTO invoices (invoice_number, type, date, customer_supplier_name, payment_source, sale_type, subtotal, tax, discount, total, paid, remaining, created_by, created_at, credit_title)
        VALUES (?, 'purchases', ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, [invoice_number, date, supplier_name, payment_source, subtotal, tax, discount, total, paid, remaining, created_by, created_at, creditTitle(req.body.credit_title, money(Number(total) - Number(paid)))]);

      // Look up supplier ID if available
      let supRecord = null;
      if (supplier_name) {
        supRecord = await dbGet("SELECT id, name FROM suppliers WHERE name = ?", [supplier_name]);
      }
      const supplierId = supRecord ? supRecord.id : null;
      const supplierName = supplier_name || (supRecord ? supRecord.name : null);

      for (const item of invoiceItems) {
        // Add invoice item
        await dbRun(`
          INSERT INTO invoice_items (invoice_id, barcode, name, quantity, unit, price, cost_price, total)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `, [invoice_id, item.barcode, item.name, item.quantity, item.unit, item.purchase_price, item.purchase_price, item.total]);

        // Check if item exists in store. If so, update stock, price & supplier link. If not, create standard.
        const existing = await dbGet("SELECT id, quantity, is_unlimited FROM items WHERE barcode = ?", [item.barcode]);
        if (existing) {
          const newQty = existing.is_unlimited === 1 ? existing.quantity : (existing.quantity + Number(item.quantity));
          await dbRun(
            "UPDATE items SET quantity = ?, purchase_price = ?, retail_price = ?, wholesale_price = ?, supplier_id = COALESCE(?, supplier_id), supplier_name = COALESCE(?, supplier_name) WHERE barcode = ?",
            [newQty, Number(item.purchase_price), Number(item.retail_price), Number(item.wholesale_price), supplierId, supplierName, item.barcode]
          );
        } else {
          await dbRun(`
            INSERT INTO items (barcode, name, purchase_price, retail_price, wholesale_price, quantity, unit, low_stock_limit, category, supplier_id, supplier_name)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `, [item.barcode, item.name, Number(item.purchase_price), Number(item.retail_price), Number(item.wholesale_price), Number(item.quantity), item.unit, 10, 'عام', supplierId, supplierName]);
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

  app.get("/api/sales/customers", async (_req, res) => {
    try {
      const rows = await dbAll(`
        SELECT name FROM sales_customers
        UNION ALL
        SELECT DISTINCT customer_supplier_name FROM invoices WHERE type = 'sales'
      `);
      res.json(savedCustomerNames(rows.map(row => row.name)));
    } catch {
      res.status(500).json({ error: "تعذر تحميل أسماء العملاء المحفوظين." });
    }
  });

  // API - Create Sales Invoice (فاتورة مبيعات)
  app.post("/api/sales", async (req, res) => {
    try {
      const {
        invoice_number,
        date,
        customer_name: inputCustomerName,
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

      const customer_name = normalizeCustomerName(inputCustomerName) || "عميل نقدي افتراضي";
      const created_at = new Date().toISOString();
      if (!invoice_number || !Array.isArray(invoiceItems) || invoiceItems.length === 0) {
        return res.status(400).json({ error: "بيانات الفاتورة غير مكتملة." });
      }
      if (money(Number(total) - Number(paid)) > 0 && !hasNamedCustomer(customer_name)) {
        return res.status(400).json({ error: "اكتب اسم العميل لفتح حساب أجل." });
      }
      for (const item of invoiceItems) {
        if (!item.barcode || isNaN(Number(item.quantity)) || Number(item.quantity) <= 0) {
          return res.status(400).json({ error: "بيانات الأصناف غير صحيحة." });
        }
        const product = await dbGet("SELECT barcode, name, quantity, is_unlimited FROM items WHERE barcode = ?", [item.barcode]);
        if (!product) {
          return res.status(400).json({ error: `الصنف ذو الباركود ${item.barcode} غير مسجل بالنظام.` });
        }
        if (product.is_unlimited !== 1) {
          if (product.quantity <= 0) {
            return res.status(400).json({ error: `عفواً، لا يمكن إتمام البيع: الصنف "${product.name}" نفد من المخزون تماماً (الرصيد: 0).` });
          }
          if (product.quantity < Number(item.quantity)) {
            return res.status(400).json({ error: `عفواً، لا يمكن إتمام البيع: الصنف "${product.name}" الكمية المطلوبة (${item.quantity}) تتجاوز الرصيد المتاح بالمخزن (${product.quantity}).` });
          }
        }
      }

      const { id: invoice_id } = await dbRun(`
        INSERT INTO invoices (invoice_number, type, date, customer_supplier_name, payment_source, sale_type, subtotal, tax, discount, total, paid, remaining, created_by, created_at, credit_title)
        VALUES (?, 'sales', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, [invoice_number, date, customer_name, payment_source, sale_type, subtotal, tax, discount, total, paid, remaining, created_by, created_at, creditTitle(req.body.credit_title, money(Number(total) - Number(paid)))]);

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

  // API - Save Thermal Invoice Image Statically (حفظ صورة الفاتورة باسم ثابت لجميع الفواتير)
  app.post("/api/invoices/save-image", express.json({ limit: "50mb" }), async (req, res) => {
    try {
      const { image } = req.body;
      if (!image) {
        return res.status(400).json({ error: "الرجاء توفير كود الصورة Base64 للملف." });
      }

      const base64Data = image.replace(/^data:image\/png;base64,/, "");
      const fs = await import("fs");
      const path = await import("path");

      // Save inside public/ with fixed filename: last_invoice.png
      if (!fs.existsSync(publicDir)) {
        fs.mkdirSync(publicDir, { recursive: true });
      }

      // Fixed filenames
      const fixedFileName = "last_invoice.png";
      const targetFilePath = path.join(publicDir, fixedFileName);
      fs.writeFileSync(targetFilePath, base64Data, "base64");

      // Also save to invoice.png for additional alias
      fs.writeFileSync(path.join(publicDir, "invoice.png"), base64Data, "base64");

      // Save in public/invoices/last_invoice.png as well
      const invoicesDir = path.join(publicDir, "invoices");
      if (!fs.existsSync(invoicesDir)) {
        fs.mkdirSync(invoicesDir, { recursive: true });
      }
      fs.writeFileSync(path.join(invoicesDir, fixedFileName), base64Data, "base64");

      // Copy to dist/ if dist directory exists
      const distDir = distPath;
      if (fs.existsSync(distDir)) {
        fs.writeFileSync(path.join(distDir, fixedFileName), base64Data, "base64");
        fs.writeFileSync(path.join(distDir, "invoice.png"), base64Data, "base64");

        const distInvoicesDir = path.join(distDir, "invoices");
        if (!fs.existsSync(distInvoicesDir)) {
          fs.mkdirSync(distInvoicesDir, { recursive: true });
        }
        fs.writeFileSync(path.join(distInvoicesDir, fixedFileName), base64Data, "base64");
      }

      res.json({
        success: true,
        filename: fixedFileName,
        url: `/${fixedFileName}`
      });
    } catch (err: any) {
      res.status(500).json({ error: `فشل حفظ صورة الفاتورة: ${err.message}` });
    }
  });

  // API - Get List of Saved Invoice Images
  app.get("/api/invoices/saved-images", async (req, res) => {
    try {
      const fs = await import("fs");
      const path = await import("path");
      const invoicesDir = path.join(publicDir, "invoices");
      if (!fs.existsSync(invoicesDir)) {
        return res.json([]);
      }
      const files = fs.readdirSync(invoicesDir).filter(f => f.endsWith(".png"));
      const list = files.map(filename => ({
        filename,
        url: `/invoices/${filename}`
      }));
      res.json(list);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // ==================== DEVELOPER CONTROL PANEL APIS ====================
  // API - Get Developer System Statistics
  app.get("/api/developer/stats", async (req, res) => {
    try {
      const usersCount = (await dbGet("SELECT COUNT(*) as c FROM users")).c;
      const itemsCount = (await dbGet("SELECT COUNT(*) as c FROM items")).c;
      const suppliersCount = (await dbGet("SELECT COUNT(*) as c FROM suppliers")).c;
      const invoicesCount = (await dbGet("SELECT COUNT(*) as c FROM invoices")).c;
      const salesCount = (await dbGet("SELECT COUNT(*) as c FROM invoices WHERE type='sales'")).c;
      const purchasesCount = (await dbGet("SELECT COUNT(*) as c FROM invoices WHERE type='purchases'")).c;
      const auditsCount = (await dbGet("SELECT COUNT(*) as c FROM inventory_audits")).c;
      const logsCount = (await dbGet("SELECT COUNT(*) as c FROM logs")).c;
      const expensesCount = (await dbGet("SELECT COUNT(*) as c FROM expenses")).c;
      const partnersCount = (await dbGet("SELECT COUNT(*) as c FROM partners")).c;
      
      const fs = await import("fs");
      let dbSize = "غير معروف";
      try {
        const stats = fs.statSync(dbPath);
        dbSize = (stats.size / (1024 * 1024)).toFixed(2) + " ميجابايت";
      } catch (e) {}

      res.json({
        usersCount,
        itemsCount,
        suppliersCount,
        invoicesCount,
        salesCount,
        purchasesCount,
        auditsCount,
        logsCount,
        expensesCount,
        partnersCount,
        dbSize,
        uptime: Math.floor(process.uptime()) + " ثانية"
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // API - Full System Factory Reset / Wipe Data
  app.post("/api/developer/reset-system", async (req, res) => {
    try {
      const { passwordConfirm, resetOptions, keepDemoData } = req.body;
      if (passwordConfirm !== "yrcode") {
        return res.status(401).json({ error: "كلمة مرور المبرمج غير صحيحة! تم الغاء العملية لحماية النظام." });
      }

      // Default to old behavior if resetOptions is not provided
      const opts = resetOptions || {
        invoices: true, items: true, suppliers: true, expenses: true, partners: true, treasury: true, logs: true
      };

      if (opts.invoices) {
        await dbRun("DELETE FROM invoice_items");
        await dbRun("DELETE FROM invoices");
        await dbRun("DELETE FROM sales_customers");
      }
      
      if (opts.items) {
        await dbRun("DELETE FROM items");
      }
      
      if (opts.suppliers) {
        await dbRun("DELETE FROM suppliers");
      }
      
      if (opts.expenses) {
        await dbRun("DELETE FROM expenses");
      }
      
      if (opts.partners) {
        await dbRun("DELETE FROM partners");
      }
      
      if (opts.treasury) {
        try {
          await dbRun("DELETE FROM treasury_transactions");
        } catch(e) {}
      }
      
      if (opts.logs) {
        await dbRun("DELETE FROM inventory_audit_items");
        await dbRun("DELETE FROM inventory_audits");
        await dbRun("DELETE FROM logs");
      }


      // Reset AutoIncrement counters where applicable
      try {
        await dbRun("DELETE FROM sqlite_sequence");
      } catch (e) {}

      // Re-seed Default System Settings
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

      // Re-seed Default Admin and Developer Users
      const adminPermissions = JSON.stringify([
        "sales", "purchases", "items", "suppliers", "reports", "users",
        "dashboard_stats", "view_purchases_invoices", "edit_invoice", "delete_invoice", "return_invoice"
      ]);
      const devPermissions = JSON.stringify([
        "sales", "purchases", "items", "suppliers", "reports", "users", "developer",
        "dashboard_stats", "view_purchases_invoices", "edit_invoice", "delete_invoice", "return_invoice"
      ]);

      await dbRun(
        "INSERT INTO users (username, password, name, role, permissions) VALUES (?, ?, ?, ?, ?)",
        ["admin", "admin123", "أحمد المدير العام", "admin", adminPermissions]
      );
      await dbRun(
        "INSERT INTO users (username, password, name, role, permissions) VALUES (?, ?, ?, ?, ?)",
        ["innocode", "yrcode", "مبرمج النظام (InnoCode)", "developer", devPermissions]
      );

      // If user chose to include demo data
      if (keepDemoData) {
        // await seed100ItemsAndFullData();
      }

      // Add system log entry for reset
      const timeNow = new Date().toISOString();
      await dbRun("INSERT INTO logs (timestamp, user, action, details) VALUES (?, ?, ?, ?)", [
        timeNow,
        "innocode", "إعادة ضبط المصنع وتصفية النظام",
        keepDemoData ? "تم تفريغ كافة البيانات والعمليات مع إبقاء وتغذية البيانات الضخمة" : "تم تفريغ النظام كاملاً وتفريغ الجداول بالكامل"
      ]);

      res.json({ success: true, message: "تمت تصفية وإعادة ضبط قاعدة البيانات بالنظام بنجاح." });
    } catch (err: any) {
      res.status(500).json({ error: `خطأ أثناء ضبط النظام: ${err.message}` });
    }
  });

  // API - Seed 100+ Items and Full Test Data (شحن بيانات اختبارية شاملة)
  app.post("/api/developer/seed-full-data", async (req, res) => {
    try {
      const { passwordConfirm } = req.body;
      if (passwordConfirm && passwordConfirm !== "yrcode") {
        return res.status(401).json({ error: "كلمة مرور المبرمج غير صحيحة!" });
      }

      // await seed100ItemsAndFullData();
      res.json({ success: true, message: "تمت إضافة 100+ صنف وكافة البيانات الشاملة بنجاح!" });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // API - Execute Raw Developer SQL Command
  app.post("/api/developer/sql", async (req, res) => {
    try {
      const { query, passwordConfirm } = req.body;
      if (passwordConfirm !== "yrcode") {
        return res.status(401).json({ error: "كلمة المرور غير صحيحة." });
      }
      if (!query || typeof query !== "string") {
        return res.status(400).json({ error: "يرجى كتابة استعلام SQL." });
      }

      const trimQ = query.trim().toUpperCase();
      if (trimQ.startsWith("SELECT") || trimQ.startsWith("PRAGMA")) {
        const rows = await dbAll(query);
        res.json({ success: true, type: "SELECT", rows });
      } else {
        const result = await dbRun(query);
        res.json({ success: true, type: "EXECUTE", result });
      }
    } catch (err: any) {
      res.status(500).json({ error: `خطأ في تنفيذ SQL: ${err.message}` });
    }
  });

  // API - Full JSON Database Backup Export
  app.get("/api/developer/backup", async (req, res) => {
    try {
      const tables = ["users", "suppliers", "items", "invoices", "invoice_items", "sales_customers", "logs", "partners", "expenses", "settings", "inventory_audits", "inventory_audit_items"];
      const backupData: Record<string, any[]> = {};
      for (const t of tables) {
        try {
          backupData[t] = await dbAll(`SELECT * FROM ${t}`);
        } catch (e) {
          backupData[t] = [];
        }
      }
      res.json({
        exportedAt: new Date().toISOString(),
        system: "InnoCode POS System",
        data: backupData
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // API - Download Direct SQLite Database File (.sqlite)
  app.get("/api/backup/download-sqlite", async (req, res) => {
    try {
      const fs = await import("fs");
      if (!fs.existsSync(dbPath)) {
        return res.status(404).json({ error: "ملف قاعدة البيانات غير موجود على الخادم." });
      }
      const todayStr = new Date().toISOString().split("T")[0];
      const filename = `database_backup_${todayStr}.sqlite`;
      res.download(dbPath, filename);
    } catch (err: any) {
      res.status(500).json({ error: `فشل تنزيل ملف قاعدة البيانات: ${err.message}` });
    }
  });

  // API - Download Full Backup JSON File
  app.get("/api/backup/download-json", async (req, res) => {
    try {
      const tables = ["users", "suppliers", "items", "invoices", "invoice_items", "sales_customers", "logs", "partners", "expenses", "settings", "inventory_audits", "inventory_audit_items"];
      const backupData: Record<string, any[]> = {};
      for (const t of tables) {
        try {
          backupData[t] = await dbAll(`SELECT * FROM ${t}`);
        } catch (e) {
          backupData[t] = [];
        }
      }
      const fullBackup = {
        exportedAt: new Date().toISOString(),
        system: "InnoCode POS System - SQLite Database Backup",
        data: backupData
      };
      const todayStr = new Date().toISOString().split("T")[0];
      res.setHeader("Content-Type", "application/json");
      res.setHeader("Content-Disposition", `attachment; filename="database_backup_${todayStr}.json"`);
      res.send(JSON.stringify(fullBackup, null, 2));
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // API - Full JSON Database Restore
  app.post("/api/developer/restore", async (req, res) => {
    try {
      const { passwordConfirm, data } = req.body;
      if (passwordConfirm !== "yrcode") {
        return res.status(401).json({ error: "كلمة مرور المبرمج غير صحيحة." });
      }
      if (!data || typeof data !== "object") {
        return res.status(400).json({ error: "بيانات النسخة الاحتياطية غير صالحة." });
      }

      if (Array.isArray(data.invoices) && !Array.isArray(data.sales_customers)) {
        await dbRun("DELETE FROM sales_customers");
      }
      for (const table of Object.keys(data)) {
        const rows = data[table];
        if (Array.isArray(rows)) {
          await dbRun(`DELETE FROM ${table}`);
          for (const row of rows) {
            const keys = Object.keys(row);
            if (keys.length === 0) continue;
            const cols = keys.join(", ");
            const placeholders = keys.map(() => "?").join(", ");
            const values = keys.map(k => row[k]);
            await dbRun(`INSERT INTO ${table} (${cols}) VALUES (${placeholders})`, values);
          }
        }
      }

      res.json({ success: true, message: "تمت استعادة كافة الجداول والبيانات بنجاح." });
    } catch (err: any) {
      res.status(500).json({ error: `فشلت الاستعادة: ${err.message}` });
    }
  });

  // Automatic SQLite snapshots: list, download, and restore by developer password.
  app.get("/api/developer/snapshots", async (_req, res) => {
    try {
      const snapshots = (await fs.promises.readdir(backupsDir))
        .filter((name) => /^database-.*\.sqlite$/.test(name))
        .map((name) => ({
          name,
          createdAt: fs.statSync(path.join(backupsDir, name)).mtime.toISOString(),
          size: fs.statSync(path.join(backupsDir, name)).size,
        }))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      res.json(snapshots);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get("/api/developer/snapshots/:name", async (req, res) => {
    const name = path.basename(req.params.name);
    if (!/^database-.*\.sqlite$/.test(name)) return res.status(400).json({ error: "اسم النسخة غير صالح." });
    const filePath = path.join(backupsDir, name);
    if (!fs.existsSync(filePath)) return res.status(404).json({ error: "النسخة غير موجودة." });
    res.download(filePath, name);
  });

  app.post("/api/developer/snapshots/restore", async (req, res) => {
    try {
      const { name, passwordConfirm } = req.body;
      if (passwordConfirm !== "yrcode") return res.status(401).json({ error: "كلمة مرور المبرمج غير صحيحة." });
      const safeName = path.basename(String(name || ""));
      if (!/^database-.*\.sqlite$/.test(safeName)) return res.status(400).json({ error: "اسم النسخة غير صالح." });
      const sourcePath = path.join(backupsDir, safeName);
      if (!fs.existsSync(sourcePath)) return res.status(404).json({ error: "النسخة غير موجودة." });
      await new Promise<void>((resolve, reject) => db.close((error) => error ? reject(error) : resolve()));
      await fs.promises.copyFile(sourcePath, dbPath);
      res.json({ success: true, message: "تمت استعادة النسخة. سيعاد تشغيل محرك البيانات تلقائياً." });
      setTimeout(() => process.exit(42), 500);
    } catch (err: any) {
      res.status(500).json({ error: `فشلت الاستعادة: ${err.message}` });
    }
  });

  // API - Get All Invoices with flexible filtering
  app.get("/api/invoices", async (req, res) => {
    try {
      const { type, startDate, endDate, search, status, paymentSource } = req.query;
      let query = "SELECT * FROM invoices WHERE 1=1";
      let params: any[] = [];

      if (type && type !== "all") {
        query += " AND type = ?";
        params.push(type);
      }

      if (startDate) {
        query += " AND (date >= ? OR substr(date, 1, 10) >= ?)";
        params.push(startDate, startDate);
      }

      if (endDate) {
        query += " AND (date <= ? OR substr(date, 1, 10) <= ? OR date <= (? || ' 23:59:59') OR date <= (? || 'T23:59:59.999Z'))";
        params.push(endDate, endDate, endDate, endDate);
      }

      if (status && status !== "all") {
        if (status === "approved") {
          query += " AND (status IS NULL OR status = '' OR status = 'approved')";
        } else if (status === "unpaid" || status === "remaining") {
          query += " AND remaining > 0";
        } else if (status === "paid") {
          query += " AND (remaining = 0 OR remaining IS NULL)";
        } else {
          query += " AND status = ?";
          params.push(status);
        }
      }

      if (paymentSource && paymentSource !== "all") {
        query += " AND payment_source = ?";
        params.push(paymentSource);
      }

      if (search && String(search).trim() !== "") {
        const term = `%${String(search).trim()}%`;
        query += " AND (invoice_number LIKE ? OR customer_supplier_name LIKE ? OR notes LIKE ? OR created_by LIKE ? OR id IN (SELECT invoice_id FROM invoice_items WHERE name LIKE ? OR barcode LIKE ?))";
        params.push(term, term, term, term, term, term);
      }

      query += " ORDER BY id DESC";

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

  const invoiceColumns = await dbAll("PRAGMA table_info(invoices)");
  if (!invoiceColumns.some(column => column.name === "credit_payments")) {
    await dbRun("ALTER TABLE invoices ADD COLUMN credit_payments TEXT NOT NULL DEFAULT '[]'");
  }
  if (!invoiceColumns.some(column => column.name === "credit_title")) {
    await dbRun("ALTER TABLE invoices ADD COLUMN credit_title TEXT");
  }

  app.get("/api/credit", async (_req, res) => {
    try {
      const rows = await dbAll(`
        SELECT id, invoice_number, type, date, customer_supplier_name, credit_title, total, paid,
               MAX(0, ROUND(total - COALESCE(paid, 0), 2)) AS remaining, credit_payments
        FROM invoices
        WHERE type IN ('sales', 'purchases') AND COALESCE(status, '') <> 'returned'
          AND (ROUND(total - COALESCE(paid, 0), 2) > 0 OR credit_payments <> '[]')
        ORDER BY date DESC, id DESC
      `);
      res.json(rows.map(({ credit_payments, ...invoice }) => ({
        ...invoice, payments: JSON.parse(credit_payments),
      })));
    } catch {
      res.status(500).json({ error: "تعذر تحميل دفتر الأجل." });
    }
  });

  // Invoice mutations share a lock while their inventory and financial changes run.
  const pendingInvoiceChanges = new Set<number>();
  const guardInvoiceChange: express.RequestHandler = async (req, res, next) => {
    if (req.method === "GET") return next();
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) {
      res.status(400).json({ error: "رقم الفاتورة غير صحيح." });
      return;
    }
    if (pendingInvoiceChanges.has(id)) {
      res.status(409).json({ error: "هناك عملية جارية على الفاتورة. حاول مرة أخرى." });
      return;
    }
    pendingInvoiceChanges.add(id);
    res.once("finish", () => pendingInvoiceChanges.delete(id));
    try {
      if (req.path !== "/credit-payment") {
        const invoice = await dbGet("SELECT credit_payments FROM invoices WHERE id = ?", [id]);
        if (invoice && invoice.credit_payments !== "[]") {
          res.status(409).json({ error: lockedCreditInvoice });
          return;
        }
      }
      next();
    } catch {
      res.status(500).json({ error: "تعذر التحقق من الفاتورة." });
    }
  };
  app.use("/api/invoices/:id", guardInvoiceChange);

  app.post("/api/invoices/:id/credit-payment", async (req, res) => {
    const payment = creditPayment(req.body);
    if (!payment) return res.status(400).json({ error: invalidCreditPayment });
    try {
      const result = await dbRun(`
        UPDATE invoices
        SET paid = ROUND(COALESCE(paid, 0) + ?, 2),
            remaining = MAX(0, ROUND(total - COALESCE(paid, 0) - ?, 2)),
            credit_payments = json_insert(credit_payments, '$[#]', json(?))
        WHERE id = ? AND type IN ('sales', 'purchases') AND COALESCE(status, '') <> 'returned'
          AND ROUND(total - COALESCE(paid, 0), 2) >= ?
          AND NOT EXISTS (SELECT 1 FROM json_each(credit_payments)
                          WHERE json_extract(value, '$.requestId') = ?)
      `, [payment.amount, payment.amount, JSON.stringify(payment), req.params.id, payment.amount, payment.requestId]);
      if (!result.changes) {
        const invoice = await dbGet(`
          SELECT 1 FROM invoices, json_each(credit_payments)
          WHERE invoices.id = ? AND json_extract(value, '$.requestId') = ?
        `, [req.params.id, payment.requestId]);
        if (!invoice) return res.status(409).json({ error: creditBalanceChanged });
      }
      res.json({ success: true });
    } catch {
      res.status(500).json({ error: "تعذر تسجيل الدفعة. حاول مرة أخرى." });
    }
  });

  // API - Update/Edit Invoice (تعديل فاتورة)
  app.put("/api/invoices/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const { customer_supplier_name, payment_source, paid, remaining, user_name, tax, discount, total } = req.body;

      const invoice = await dbGet("SELECT * FROM invoices WHERE id = ?", [id]);
      if (!invoice) return res.status(404).json({ error: "الفاتورة غير موجودة" });

      const updateCustomer = (customer_supplier_name !== undefined && customer_supplier_name !== null && String(customer_supplier_name).trim() !== "") 
        ? String(customer_supplier_name).trim() 
        : invoice.customer_supplier_name;
      const updatePaymentSource = (payment_source !== undefined && payment_source !== null && String(payment_source).trim() !== "") 
        ? payment_source 
        : (invoice.payment_source || "cash_register");
      const updateTax = tax !== undefined ? Number(tax) : invoice.tax;
      const updateDiscount = discount !== undefined ? Number(discount) : invoice.discount;
      const updateTotal = total !== undefined ? Number(total) : invoice.total;
      const updatePaid = paid !== undefined ? Number(paid) : invoice.paid;
      const updateRemaining = remaining !== undefined ? Number(remaining) : (updateTotal - updatePaid);

      await dbRun(
        `UPDATE invoices SET customer_supplier_name = ?, payment_source = ?, paid = ?, remaining = ?, tax = ?, discount = ?, total = ? WHERE id = ?`,
        [updateCustomer, updatePaymentSource, updatePaid, updateRemaining, updateTax, updateDiscount, updateTotal, id]
      );

      // Log the modification under high-security trace
      await dbRun("INSERT INTO logs (timestamp, user, action, details) VALUES (?, ?, 'تعديل فاتورة أمني', ?)", [
        new Date().toISOString(),
        user_name || "المدير العام",
        `[تعديل أمني] تم تعديل تفاصيل الفاتورة رقم ${invoice.invoice_number} (نوع: ${invoice.type === "sales" ? "مبيعات" : "مشتريات"}). العميل/المورد: ${updateCustomer}، الإجمالي: ${updateTotal}ج.م، المدفوع: ${updatePaid}ج.م، المتبقي: ${updateRemaining}ج.م. بواسطة: ${user_name || "المدير العام"}`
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
          await dbRun("UPDATE items SET quantity = quantity + ? WHERE barcode = ? AND (is_unlimited IS NULL OR is_unlimited = 0)", [item.quantity, item.barcode]);
        } else if (invoice.type === "purchases") {
          // If a purchased invoice is deleted, remove those items from stock
          await dbRun("UPDATE items SET quantity = MAX(0, quantity - ?) WHERE barcode = ? AND (is_unlimited IS NULL OR is_unlimited = 0)", [item.quantity, item.barcode]);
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
          const requestedQty = Number(refItem.qtyToReturn !== undefined ? refItem.qtyToReturn : refItem.returned_quantity);
          if (isNaN(requestedQty) || requestedQty <= 0 || requestedQty > remainingAvailable) {
            return res.status(400).json({ error: `الكمية المدخلة للإرجاع للصنف "${ii.name}" غير صالحة.` });
          }
        }

        let totalRefundSubtotal = 0;
        const detailsArray: string[] = [];

        for (const refItem of refund_items) {
          const ii = items.find(it => it.id === Number(refItem.id))!;
          const qty = Number(refItem.qtyToReturn !== undefined ? refItem.qtyToReturn : refItem.returned_quantity);
          console.log("refItem:", refItem, "qty:", qty, "barcode:", ii.barcode);

          // Update returned_quantity on the invoice item record
          await dbRun(
            "UPDATE invoice_items SET returned_quantity = IFNULL(returned_quantity, 0) + ? WHERE id = ?",
            [qty, ii.id]
          );

          // Return items back to stock
          if (invoice.type === "sales") {
            await dbRun("UPDATE items SET quantity = quantity + ? WHERE barcode = ? AND (is_unlimited IS NULL OR is_unlimited = 0)", [qty, ii.barcode]);
          } else if (invoice.type === "purchases") {
            await dbRun("UPDATE items SET quantity = MAX(0, quantity - ?) WHERE barcode = ? AND (is_unlimited IS NULL OR is_unlimited = 0)", [qty, ii.barcode]);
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
          `${securityAuditTag} تم إجراء مرتجع جزئي على الفاتورة رقم ${invoice.invoice_number} (نوع: ${invoice.type === "sales" ? "مبيعات" : "مشتريات"}) بقيمة مستردة ${(total_refund || 0).toFixed(2)} ج.م (تخفيض من الدرج/الخزنة). الأصناف المرتجعة للمخزن: [ ${detailsArray.join("، ")} ]. المستخدم المنفذ: ${user_name} (${user_role})`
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
            await dbRun("UPDATE items SET quantity = quantity + ? WHERE barcode = ? AND (is_unlimited IS NULL OR is_unlimited = 0)", [remainingToReturn, item.barcode]);
          } else if (invoice.type === "purchases") {
            await dbRun("UPDATE items SET quantity = MAX(0, quantity - ?) WHERE barcode = ? AND (is_unlimited IS NULL OR is_unlimited = 0)", [remainingToReturn, item.barcode]);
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
      const { date, viewMode } = req.query;
      const dateToday = new Date().toISOString().split("T")[0];
      const targetDate = (date as string && (date as string).trim() !== "") ? (date as string).trim() : dateToday;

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

      // Full Day Invoices & Returns (جلب اليوم كامل) or All Recent
      let recentInvoices: any[] = [];
      if (viewMode === "all") {
        recentInvoices = await dbAll("SELECT * FROM invoices ORDER BY id DESC LIMIT 100");
      } else {
        recentInvoices = await dbAll(
          "SELECT * FROM invoices WHERE (date = ? OR substr(date, 1, 10) = ?) ORDER BY id DESC",
          [targetDate, targetDate]
        );
      }

      // Last 5 Operation logs
      const recentLogs = await dbAll("SELECT * FROM logs ORDER BY id DESC LIMIT 5");

      // Custom Cash Drawer calculations
      const drawerSales = await dbGet("SELECT SUM(total) as s FROM invoices WHERE type = 'sales' AND payment_source = 'cash_register' AND (status != 'returned' OR status IS NULL)");
      const drawerPurchases = await dbGet("SELECT SUM(total) as p FROM invoices WHERE type = 'purchases' AND payment_source = 'cash_register'");
      const drawerExpenses = await dbGet("SELECT SUM(amount) as e FROM expenses WHERE (payment_source = 'cash_register' OR payment_source IS NULL)");
      const drawerBalance = (drawerSales.s || 0) - (drawerPurchases.p || 0) - (drawerExpenses.e || 0);

      // Selected Day Stats (اليوم كامل)
      const daySales = await dbGet(
        "SELECT SUM(total) as total, COUNT(*) as count FROM invoices WHERE type = 'sales' AND (date = ? OR substr(date, 1, 10) = ?) AND (status != 'returned' OR status IS NULL)",
        [targetDate, targetDate]
      );
      const dayPurchases = await dbGet(
        "SELECT SUM(total) as total, COUNT(*) as count FROM invoices WHERE type = 'purchases' AND (date = ? OR substr(date, 1, 10) = ?)",
        [targetDate, targetDate]
      );
      const dayReturns = await dbGet(
        "SELECT SUM(total) as total, COUNT(*) as count FROM invoices WHERE (status = 'returned' OR status = 'partial_returned') AND (date = ? OR substr(date, 1, 10) = ?)",
        [targetDate, targetDate]
      );

      const todaySalesCount = daySales.count || 0;
      const todaySalesTotal = daySales.total || 0;
      const todayPurchasesCount = dayPurchases.count || 0;
      const todayPurchasesTotal = dayPurchases.total || 0;
      const todayReturnsCount = dayReturns.count || 0;
      const todayReturnsTotal = dayReturns.total || 0;
      const todayInvoicesCount = recentInvoices.length;

      // Graph Data: Past 7 days sales & purchases
      const graphData: any[] = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const dateStr = d.toISOString().split("T")[0];

        // Format label nicely as MM/DD
        const labelParts = dateStr.split("-");
        const displayLabel = `${labelParts[1]}/${labelParts[2]}`;

        const daySalesG = await dbGet("SELECT SUM(total) as s FROM invoices WHERE type = 'sales' AND (date = ? OR substr(date, 1, 10) = ?) AND (status != 'returned' OR status IS NULL)", [dateStr, dateStr]);
        const dayPurchasesG = await dbGet("SELECT SUM(total) as p FROM invoices WHERE type = 'purchases' AND (date = ? OR substr(date, 1, 10) = ?)", [dateStr, dateStr]);

        graphData.push({
          date: dateStr,
          label: displayLabel,
          sales: daySalesG.s || 0,
          purchases: dayPurchasesG.p || 0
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
        targetDate,
        todaySalesCount,
        todaySalesTotal,
        todayPurchasesCount,
        todayPurchasesTotal,
        todayReturnsCount,
        todayReturnsTotal,
        todayInvoicesCount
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
      const profitVal = Number(fixed_profit_percentage || 0);
      const salesVal = Number(purchase_percentage || 0);
      const result = await dbRun(
        "INSERT INTO partners (name, fixed_profit_percentage, purchase_percentage) VALUES (?, ?, ?)",
        [name, profitVal, salesVal]
      );
      await dbRun("INSERT INTO logs (timestamp, user, action, details) VALUES (?, ?, 'إضافة شريك', ?)", [
        new Date().toISOString(),
        logCreator || "المدير العام",
        `تم إضافة شريك جديد باسم: ${name} وبنسبة ربح ${profitVal}% ونسبة مبيعات ${salesVal}%`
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
      const profitVal = Number(fixed_profit_percentage !== undefined ? fixed_profit_percentage : 0);
      const salesVal = Number(purchase_percentage !== undefined ? purchase_percentage : 0);
      const original = await dbGet("SELECT * FROM partners WHERE id = ?", [id]);
      await dbRun(
        "UPDATE partners SET name = ?, fixed_profit_percentage = ?, purchase_percentage = ? WHERE id = ?",
        [name, profitVal, salesVal, id]
      );
      if (original) {
        await dbRun("INSERT INTO logs (timestamp, user, action, details) VALUES (?, ?, 'تعديل شريك', ?)", [
          new Date().toISOString(),
          logCreator || "المدير العام",
          `تم تعديل الشريك "${name}": نسبة الأرباح من ${original.fixed_profit_percentage}% -> ${profitVal}%، نسبة المبيعات من ${original.purchase_percentage}% -> ${salesVal}%`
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
      const { startDate, endDate, category } = req.query;
      let q = "SELECT * FROM expenses WHERE 1=1";
      const params: any[] = [];
      if (startDate && endDate) {
        q += " AND date >= ? AND date <= ?";
        params.push(startDate, endDate);
      }
      if (category && category !== "all") {
        q += " AND category = ?";
        params.push(category);
      }
      q += " ORDER BY date DESC, id DESC";
      const list = await dbAll(q, params);
      res.json(list);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post("/api/expenses", async (req, res) => {
    try {
      const { title, amount, date, category, notes, payment_source, logCreator, created_by } = req.body;
      if (!title || !title.trim()) {
        return res.status(400).json({ error: "يرجى كتابة عنوان المصروف." });
      }
      const numAmount = Number(amount);
      if (isNaN(numAmount) || numAmount <= 0) {
        return res.status(400).json({ error: "المبلغ يجب أن يكون أكبر من الصفر." });
      }
      const pSource = payment_source === "main_safe" ? "main_safe" : "cash_register";
      const expDate = date || new Date().toISOString().split("T")[0];
      const result = await dbRun(
        "INSERT INTO expenses (title, amount, date, category, notes, payment_source) VALUES (?, ?, ?, ?, ?, ?)",
        [title.trim(), numAmount, expDate, category || "صيانة", notes || "", pSource]
      );
      const userLog = logCreator || created_by || "مسؤول المتجر";
      const sourceLabel = pSource === "main_safe" ? "الخزنة الرئيسية" : "درج الكاشير";
      await dbRun("INSERT INTO logs (timestamp, user, action, details) VALUES (?, ?, 'بند مصروفات', ?)", [
        new Date().toISOString(),
        userLog,
        `تم إضافة قيد مصروفات تشغيلية [${category || "عام"}] "${title.trim()}" بقيمة ${numAmount.toFixed(2)} ج.م خصماً من ${sourceLabel}`
      ]);
      res.json({ success: true, id: result.id });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.put("/api/expenses/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const { title, amount, date, category, notes, payment_source, logCreator, created_by } = req.body;
      if (!title || !title.trim()) {
        return res.status(400).json({ error: "يرجى كتابة عنوان المصروف." });
      }
      const numAmount = Number(amount);
      if (isNaN(numAmount) || numAmount <= 0) {
        return res.status(400).json({ error: "المبلغ يجب أن يكون أكبر من الصفر." });
      }
      const pSource = payment_source === "main_safe" ? "main_safe" : "cash_register";
      const original = await dbGet("SELECT * FROM expenses WHERE id = ?", [id]);
      if (!original) {
        return res.status(404).json({ error: "بند المصروف غير موجود." });
      }
      await dbRun(
        "UPDATE expenses SET title = ?, amount = ?, date = ?, category = ?, notes = ?, payment_source = ? WHERE id = ?",
        [title.trim(), numAmount, date, category, notes, pSource, id]
      );
      const userLog = logCreator || created_by || "مسؤول المتجر";
      const sourceLabel = pSource === "main_safe" ? "الخزنة الرئيسية" : "درج الكاشير";
      await dbRun("INSERT INTO logs (timestamp, user, action, details) VALUES (?, ?, 'تعديل مصروفات', ?)", [
        new Date().toISOString(),
        userLog,
        `تم تعديل بند المصروفات رقم ${id} ("${original.title}" -> "${title.trim()}") بقيمة ${numAmount.toFixed(2)} ج.م (${sourceLabel})`
      ]);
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
          (logCreator as string) || "مسؤول المتجر",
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

      if (!fs.existsSync(publicDir)) {
        fs.mkdirSync(publicDir, { recursive: true });
      }

      const targetFilePath = path.join(publicDir, "last_report.png");
      fs.writeFileSync(targetFilePath, base64Data, "base64");

      const distDir = distPath;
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

  
  // Export Database
  app.get("/api/database/export", (req, res) => {
    if (!fs.existsSync(dbPath)) {
      return res.status(404).json({ error: "قاعدة البيانات غير موجودة" });
    }
    res.download(dbPath, `database-export-${Date.now()}.sqlite`);
  });

  // Import Database
  
  const upload = multer({ dest: databaseUploadDir });
  app.post("/api/database/import", upload.single("database"), async (req, res) => {
    if (!req.file) {
      return res.status(400).json({ error: "لم يتم رفع أي ملف" });
    }
    const backupPath = path.join(dataDir, `database-backup-${Date.now()}.sqlite`);
    
    try {
      // Backup current DB
      if (fs.existsSync(dbPath)) {
        fs.copyFileSync(dbPath, backupPath);
      }
      
      // Replace with new DB
      fs.renameSync(req.file.path, dbPath);
      
      res.json({ success: true, message: "تم استيراد قاعدة البيانات بنجاح، يرجى إعادة تشغيل النظام" });
      
      // Note: In a real app we might need to reconnect to sqlite or restart the server.
      // Restarting the process will reload the DB connection.
      setTimeout(() => process.exit(42), 1000); 
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "فشل استيراد قاعدة البيانات" });
    }
  });

  
  // Treasury API
  app.get("/api/treasury", async (req, res) => {
    try {
      const sales = await dbAll("SELECT payment_source, SUM(paid) as total_paid FROM invoices WHERE type = 'sales' AND (status != 'returned' OR status IS NULL) GROUP BY payment_source");
      const purchases = await dbAll("SELECT payment_source, SUM(paid) as total_paid FROM invoices WHERE type = 'purchases' AND (status != 'returned' OR status IS NULL) GROUP BY payment_source");
      const expenses = await dbAll("SELECT payment_source, SUM(amount) as total_amount FROM expenses GROUP BY payment_source");
      
      const transactions = await dbAll("SELECT * FROM treasury_transactions ORDER BY id DESC LIMIT 50");
      
      let cash_register = 0;
      let main_safe = 0;

      sales.forEach(s => {
        if (s.payment_source === 'cash_register') cash_register += s.total_paid;
        if (s.payment_source === 'main_safe') main_safe += s.total_paid;
      });

      purchases.forEach(p => {
        if (p.payment_source === 'cash_register') cash_register -= p.total_paid;
        if (p.payment_source === 'main_safe') main_safe -= p.total_paid;
      });

      expenses.forEach(e => {
        const source = e.payment_source || 'cash_register';
        if (source === 'cash_register') cash_register -= e.total_amount;
        if (source === 'main_safe') main_safe -= e.total_amount;
      });

      const creditTransfers = await dbAll(`
        SELECT invoices.type, invoices.payment_source,
               json_extract(payment.value, '$.source') AS source,
               SUM(json_extract(payment.value, '$.amount')) AS amount
        FROM invoices, json_each(credit_payments) AS payment
        WHERE COALESCE(invoices.status, '') <> 'returned'
        GROUP BY invoices.type, invoices.payment_source, source
      `);
      for (const entry of creditTransfers) {
        const signedAmount = entry.type === "sales" ? entry.amount : -entry.amount;
        if (entry.payment_source === "cash_register") cash_register -= signedAmount;
        if (entry.payment_source === "main_safe") main_safe -= signedAmount;
        if (entry.source === "cash_register") cash_register += signedAmount;
        if (entry.source === "main_safe") main_safe += signedAmount;
      }

      const allTx = await dbAll("SELECT * FROM treasury_transactions");
      allTx.forEach(tx => {
        if (tx.type === 'deposit') {
          if (tx.destination === 'cash_register') cash_register += tx.amount;
          if (tx.destination === 'main_safe') main_safe += tx.amount;
        } else if (tx.type === 'withdraw') {
          if (tx.source === 'cash_register') cash_register -= tx.amount;
          if (tx.source === 'main_safe') main_safe -= tx.amount;
        } else if (tx.type === 'transfer') {
          if (tx.source === 'cash_register') cash_register -= tx.amount;
          if (tx.source === 'main_safe') main_safe -= tx.amount;
          if (tx.destination === 'cash_register') cash_register += tx.amount;
          if (tx.destination === 'main_safe') main_safe += tx.amount;
        }
      });

      res.json({
        balances: {
          cash_register,
          main_safe
        },
        transactions
      });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });

  app.post("/api/treasury/transaction", async (req, res) => {
    try {
        const { type, amount, source, destination, notes, user_name } = req.body;
        if (!amount || amount <= 0) return res.status(400).json({error: "المبلغ غير صحيح"});

        await dbRun("INSERT INTO treasury_transactions (type, amount, source, destination, date, notes, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)", [
            type, Number(amount), source, destination, new Date().toISOString(), notes, user_name || 'System'
        ]);

        let logMsg = `حركة ${type} بقيمة ${amount} ج.م`;
        if (type === 'transfer') logMsg = `تحويل مبلغ ${amount} ج.م من ${source === 'cash_register' ? 'الدرج' : 'الخزنة'} إلى ${destination === 'cash_register' ? 'الدرج' : 'الخزنة'}`;

        await dbRun("INSERT INTO logs (timestamp, user, action, details) VALUES (?, ?, 'حركة مالية', ?)", [
            new Date().toISOString(),
            user_name || "System",
            logMsg
        ]);

        res.json({ success: true });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
  });

  // Vite development vs production fallback
  const isDev = process.env.NODE_ENV !== "production" && (!process.argv[1] || !process.argv[1].includes("server.cjs"));
  if (isDev) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  await initializeInstallationBinding();

  app.listen(PORT, "127.0.0.1", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });

  process.on("exit", () => clearInterval(backupTimer));
}

startServer().catch((e) => {
  console.error("FATAL: Failed to start server:", e);
});
