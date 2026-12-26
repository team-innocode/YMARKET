import React, { useState, useEffect, FormEvent } from "react";
import {
  Terminal,
  Database,
  Trash2,
  RefreshCw,
  Download,
  Upload,
  Key,
  ShieldAlert,
  CheckCircle,
  AlertTriangle,
  Play,
  FileCode,
  HardDrive
} from "lucide-react";
import { User } from "../types";

interface DeveloperPanelProps {
  currentUser: User | null;
}

export default function DeveloperPanel({ currentUser }: DeveloperPanelProps) {
  const [stats, setStats] = useState<any>(null);
  const [loadingStats, setLoadingStats] = useState(true);

  // Active Sub-Tab
  const [activeSubTab, setActiveSubTab] = useState<"overview" | "reset" | "sql" | "backup" | "users">("overview");

  // Reset System State
  const [resetPass, setResetPass] = useState("");
  const [resetOptions, setResetOptions] = useState({
    invoices: true,
    items: true,
    suppliers: true,
    expenses: true,
    partners: true,
    treasury: true,
    logs: true
  });
  const [resetMessage, setResetMessage] = useState({ type: "", text: "" });
  const [isResetting, setIsResetting] = useState(false);

  // SQL Console State
  const [sqlQuery, setSqlQuery] = useState("SELECT * FROM users;");
  const [sqlPass, setSqlPass] = useState("yrcode");
  const [sqlResult, setSqlResult] = useState<any>(null);
  const [sqlError, setSqlError] = useState("");
  const [isExecutingSql, setIsExecutingSql] = useState(false);

  // Backup & Restore State
  const [restorePass, setRestorePass] = useState("");
  const [restoreJson, setRestoreJson] = useState("");
  const [backupMessage, setBackupMessage] = useState({ type: "", text: "" });
  const [isRestoring, setIsRestoring] = useState(false);
  const [snapshots, setSnapshots] = useState<Array<{ name: string; createdAt: string; size: number }>>([]);
  const [snapshotPass, setSnapshotPass] = useState("");
  const [selectedSnapshot, setSelectedSnapshot] = useState("");
  const [updateFile, setUpdateFile] = useState<File | null>(null);
  const [updatePass, setUpdatePass] = useState("");
  const [updateMessage, setUpdateMessage] = useState({ type: "", text: "" });
  const [isUpdating, setIsUpdating] = useState(false);
  const [licenseDeviceId, setLicenseDeviceId] = useState("");
  const [licenseDays, setLicenseDays] = useState("30");
  const [licenseId, setLicenseId] = useState("");
  const [licenseToken, setLicenseToken] = useState("");
  const [licenseMessage, setLicenseMessage] = useState("");
  const [locationCode, setLocationCode] = useState("");
  const [locationName, setLocationName] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [licensePhone, setLicensePhone] = useState("");
  const [licenseAddress, setLicenseAddress] = useState("");
  const [maxDevices, setMaxDevices] = useState("1");
  const [durationUnit, setDurationUnit] = useState("days");
  const [startsAt, setStartsAt] = useState("");
  const [graceDays, setGraceDays] = useState("0");
  const [reminderDays, setReminderDays] = useState("7");
  const [trialLicense, setTrialLicense] = useState(false);
  const [autoRenew, setAutoRenew] = useState(false);
  const [managedLicenses, setManagedLicenses] = useState<any[]>([]);

  // User Control State
  const [usersList, setUsersList] = useState<User[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);

  const fetchStats = async () => {
    setLoadingStats(true);
    try {
      const res = await fetch("/api/developer/stats");
      const data = await res.json();
      setStats(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingStats(false);
    }
  };

  const fetchUsers = async () => {
    setLoadingUsers(true);
    try {
      const res = await fetch("/api/users");
      const data = await res.json();
      setUsersList(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingUsers(false);
    }
  };

  const fetchSnapshots = async () => {
    try {
      const res = await fetch("/api/developer/snapshots");
      if (res.ok) setSnapshots(await res.json());
    } catch (err) {
      console.error(err);
    }
  };

  const installUpdate = async (event: FormEvent) => {
    event.preventDefault();
    if (!updateFile) return setUpdateMessage({ type: "error", text: "اختار ملف تحديث مضغوط أولاً." });
    if (updatePass !== "yrcode") return setUpdateMessage({ type: "error", text: "كلمة مرور المبرمج غير صحيحة." });
    if (!window.confirm("سيتم إنشاء نسخة احتياطية ثم تثبيت التحديث وإعادة تشغيل التطبيق. بيانات العميل لن تدخل في التحديث. هل تريد المتابعة؟")) return;
    setIsUpdating(true);
    setUpdateMessage({ type: "", text: "جاري فحص حزمة التحديث وإنشاء نسخة احتياطية..." });
    try {
      const form = new FormData();
      form.append("update", updateFile);
      form.append("passwordConfirm", updatePass);
      const response = await fetch("/api/developer/update", { method: "POST", body: form });
      const data = await response.json();
      setUpdateMessage({ type: response.ok ? "success" : "error", text: data.message || data.error || "تعذر تثبيت التحديث." });
      if (response.ok) setUpdatePass("");
    } catch {
      setUpdateMessage({ type: "error", text: "تعذر الاتصال بمحرك التحديث المحلي." });
    } finally {
      setIsUpdating(false);
    }
  };

  const issueLicense = async (event: FormEvent) => {
    event.preventDefault();
    const licenseEndpoint = window.location.hostname === "127.0.0.1" || window.location.hostname === "localhost" ? "/api/license/issue" : "/api/license";
    const response = await fetch(licenseEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "issue", developerPassword: "yrcode", locationCode, locationName, ownerName, phone: licensePhone, address: licenseAddress, maxDevices: Number(maxDevices), deviceId: licenseDeviceId || null, durationValue: Number(licenseDays), durationUnit, startsAt: startsAt || undefined, graceDays: Number(graceDays), reminderDays: Number(reminderDays), trial: trialLicense, autoRenew, licenseId }),
    });
    const data = await response.json();
    setLicenseToken(data.token || "");
    setLicenseMessage(data.token ? "تم إنشاء مفتاح الاشتراك." : (data.error || "تعذر إنشاء المفتاح."));
    fetchLicenseManagement();
  };

  const fetchLicenseManagement = async () => {
    const licenseEndpoint = window.location.hostname === "127.0.0.1" || window.location.hostname === "localhost" ? "/api/license/issue" : "/api/license";
    try {
      const response = await fetch(licenseEndpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "list", developerPassword: "yrcode" }) });
      const data = await response.json();
      if (response.ok) setManagedLicenses(data.licenses || []);
    } catch (error) { console.error(error); }
  };

  const manageLicense = async (license: any, action: "update" | "reset_device" | "renew") => {
    const licenseEndpoint = window.location.hostname === "127.0.0.1" || window.location.hostname === "localhost" ? "/api/license/issue" : "/api/license";
    const payload = action === "reset_device"
      ? { action, developerPassword: "yrcode", licenseId: license.id }
      : action === "renew"
        ? { action: "update", developerPassword: "yrcode", licenseId: license.id, days: 30 }
      : { action, developerPassword: "yrcode", licenseId: license.id, status: license.status === "active" ? "suspended" : "active" };
    const response = await fetch(licenseEndpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    const data = await response.json();
    setLicenseMessage(response.ok ? (action === "reset_device" ? "تمت إعادة تعريف جهاز الترخيص." : action === "renew" ? "تم تجديد الترخيص لمدة 30 يومًا." : "تم تحديث حالة الترخيص.") : (data.error || "تعذر تحديث الترخيص."));
    fetchLicenseManagement();
  };

  useEffect(() => {
    fetchStats();
    fetchUsers();
    fetchSnapshots();
    fetch("/api/license/device").then((response) => response.json()).then((data) => setLicenseDeviceId(data.deviceId || "")).catch(() => {});
    fetchLicenseManagement();
  }, []);

  // System Reset Handler
  const handleSystemReset = async (e: FormEvent) => {
    e.preventDefault();
    if (resetPass !== "yrcode") {
      setResetMessage({ type: "error", text: "كلمة مرور المبرمج غير صحيحة (yrcode)!" });
      return;
    }

    if (!window.confirm("تأكيد أخير: هل أنت متأكد تماماً من تصفية كافة بيانات النظام والجداول وإعادة الضبط للوضع المصنعي؟")) {
      return;
    }

    setIsResetting(true);
    setResetMessage({ type: "", text: "" });

    try {
      const res = await fetch("/api/developer/reset-system", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          passwordConfirm: resetPass,
          resetOptions
        })
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setResetMessage({ type: "success", text: data.message });
        setResetPass("");
        fetchStats();
        fetchUsers();
      } else {
        setResetMessage({ type: "error", text: data.error || "تعذر إعادة ضبط النظام." });
      }
    } catch (err: any) {
      setResetMessage({ type: "error", text: `خطأ اتصال: ${err.message}` });
    } finally {
      setIsResetting(false);
    }
  };

  // SQL Runner Handler
  const handleExecuteSql = async (e: FormEvent) => {
    e.preventDefault();
    setSqlError("");
    setSqlResult(null);
    setIsExecutingSql(true);

    try {
      const res = await fetch("/api/developer/sql", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: sqlQuery,
          passwordConfirm: sqlPass
        })
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setSqlResult(data);
        fetchStats();
      } else {
        setSqlError(data.error || "فشل تنفيذ الاستعلام.");
      }
    } catch (err: any) {
      setSqlError(`خطأ في الاتصال: ${err.message}`);
    } finally {
      setIsExecutingSql(false);
    }
  };

  // Export Backup
  const handleExportBackup = async () => {
    try {
      const res = await fetch("/api/developer/backup");
      const data = await res.json();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `innocode_database_backup_${new Date().toISOString().split("T")[0]}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      alert("فشل تصدير النسخة الاحتياطية.");
    }
  };

  // Restore Backup
  const handleRestoreBackup = async (e: FormEvent) => {
    e.preventDefault();
    if (restorePass !== "yrcode") {
      setBackupMessage({ type: "error", text: "كلمة مرور المبرمج غير صحيحة!" });
      return;
    }

    let parsedData: any = null;
    try {
      parsedData = JSON.parse(restoreJson);
      if (parsedData.data) parsedData = parsedData.data;
    } catch (e) {
      setBackupMessage({ type: "error", text: "كود النسخة الاحتياطية JSON غير صالح." });
      return;
    }

    setIsRestoring(true);
    setBackupMessage({ type: "", text: "" });

    try {
      const res = await fetch("/api/developer/restore", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          passwordConfirm: restorePass,
          data: parsedData
        })
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setBackupMessage({ type: "success", text: data.message });
        setRestoreJson("");
        fetchStats();
        fetchUsers();
      } else {
        setBackupMessage({ type: "error", text: data.error || "فشلت الاستعادة." });
      }
    } catch (err: any) {
      setBackupMessage({ type: "error", text: `خطأ اتصال: ${err.message}` });
    } finally {
      setIsRestoring(false);
    }
  };

  return (
    <div className="space-y-6 select-none font-sans" id="developer-panel-container">
      
      {/* Title & Developer Banner */}
      <div className="bg-[#c3c6bb] p-5 border border-[#222222] shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-[#222222] text-[#c3c6bb] flex items-center justify-center font-bold">
            <Terminal size={22} strokeWidth={1.5} />
          </div>
          <div>
            <h1 className="text-base font-black text-[#000000]">لوحة تحكم المبرمج المخصصة (InnoCode Suite)</h1>
            <p className="text-xs text-[#555555] font-semibold mt-0.5">
              مرحباً بك المبرمج <strong className="text-[#000000]">innocode</strong> - صلاحيات الوصول الكاملة والجذرية لقواعد البيانات والمحرك
            </p>
          </div>
        </div>

        <button
          onClick={fetchStats}
          className="px-3 py-1.5 bg-[#222222] hover:bg-[#000000] text-[#c3c6bb] font-bold text-xs flex items-center gap-2 transition-colors cursor-pointer self-start md:self-auto"
        >
          <RefreshCw size={14} className={loadingStats ? "animate-spin" : ""} />
          <span>تحديث إحصائيات المحرك</span>
        </button>
      </div>

      {/* Control Tabs Header */}
      <div className="flex flex-wrap gap-x-4 gap-y-2 border-b border-[#222222] pb-2">
        <button
          onClick={() => setActiveSubTab("overview")}
          className={`px-4 py-2 text-xs font-bold transition-colors cursor-pointer flex items-center gap-2 ${
            activeSubTab === "overview"
              ? "bg-[#222222] text-[#c3c6bb]"
              : "bg-[#c3c6bb] text-[#222222] hover:bg-[#b8bcb2]"
          }`}
        >
          <HardDrive size={14} />
          <span>إحصائيات المحرك والجداول</span>
        </button>

        <button
          onClick={() => setActiveSubTab("reset")}
          className={`px-4 py-2 text-xs font-bold transition-colors cursor-pointer flex items-center gap-2 ${
            activeSubTab === "reset"
              ? "bg-[#222222] text-[#c3c6bb]"
              : "bg-[#c3c6bb] text-[#222222] hover:bg-[#b8bcb2]"
          }`}
        >
          <Trash2 size={14} />
          <span>تصفية وتصفير البيانات بالكامل</span>
        </button>

        <button
          onClick={() => setActiveSubTab("sql")}
          className={`px-4 py-2 text-xs font-bold transition-colors cursor-pointer flex items-center gap-2 ${
            activeSubTab === "sql"
              ? "bg-[#222222] text-[#c3c6bb]"
              : "bg-[#c3c6bb] text-[#222222] hover:bg-[#b8bcb2]"
          }`}
        >
          <FileCode size={14} />
          <span>مُحرر واستعلامات SQL المباشرة</span>
        </button>

        <button
          onClick={() => setActiveSubTab("backup")}
          className={`px-4 py-2 text-xs font-bold transition-colors cursor-pointer flex items-center gap-2 ${
            activeSubTab === "backup"
              ? "bg-[#222222] text-[#c3c6bb]"
              : "bg-[#c3c6bb] text-[#222222] hover:bg-[#b8bcb2]"
          }`}
        >
          <Download size={14} />
          <span>النسخ الاحتياطي والاستعادة</span>
        </button>

        <button
          onClick={() => setActiveSubTab("users")}
          className={`px-4 py-2 text-xs font-bold transition-colors cursor-pointer flex items-center gap-2 ${
            activeSubTab === "users"
              ? "bg-[#222222] text-[#c3c6bb]"
              : "bg-[#c3c6bb] text-[#222222] hover:bg-[#b8bcb2]"
          }`}
        >
          <Key size={14} />
          <span>إدارة حسابات النظام والجذر</span>
        </button>
      </div>

      {/* SUB-TAB 1: OVERVIEW & STATS */}
      {activeSubTab === "overview" && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            <div className="bg-[#c3c6bb] p-4 border border-[#222222] text-right">
              <p className="text-[11px] text-[#555555] font-bold">حجم قاعدة البيانات SQLite</p>
              <p className="text-lg font-black text-[#000000] mt-1">{stats?.dbSize || "..."}</p>
            </div>
            <div className="bg-[#c3c6bb] p-4 border border-[#222222] text-right">
              <p className="text-[11px] text-[#555555] font-bold">إجمالي المستخدمين</p>
              <p className="text-lg font-black text-[#000000] mt-1">{stats?.usersCount ?? "..."}</p>
            </div>
            <div className="bg-[#c3c6bb] p-4 border border-[#222222] text-right">
              <p className="text-[11px] text-[#555555] font-bold">إجمالي المنتجات</p>
              <p className="text-lg font-black text-[#000000] mt-1">{stats?.itemsCount ?? "..."}</p>
            </div>
            <div className="bg-[#c3c6bb] p-4 border border-[#222222] text-right">
              <p className="text-[11px] text-[#555555] font-bold">فواتير المبيعات</p>
              <p className="text-lg font-black text-[#000000] mt-1">{stats?.salesCount ?? "..."}</p>
            </div>
            <div className="bg-[#c3c6bb] p-4 border border-[#222222] text-right">
              <p className="text-[11px] text-[#555555] font-bold">فواتير المشتريات</p>
              <p className="text-lg font-black text-[#000000] mt-1">{stats?.purchasesCount ?? "..."}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            <div className="bg-[#c3c6bb] p-4 border border-[#222222] text-right">
              <p className="text-[11px] text-[#555555] font-bold">إجمالي الموردين</p>
              <p className="text-lg font-black text-[#000000] mt-1">{stats?.suppliersCount ?? "..."}</p>
            </div>
            <div className="bg-[#c3c6bb] p-4 border border-[#222222] text-right">
              <p className="text-[11px] text-[#555555] font-bold">جلسات الجرد الكلي</p>
              <p className="text-lg font-black text-[#000000] mt-1">{stats?.auditsCount ?? "..."}</p>
            </div>
            <div className="bg-[#c3c6bb] p-4 border border-[#222222] text-right">
              <p className="text-[11px] text-[#555555] font-bold">سجلات النظام (Logs)</p>
              <p className="text-lg font-black text-[#000000] mt-1">{stats?.logsCount ?? "..."}</p>
            </div>
            <div className="bg-[#c3c6bb] p-4 border border-[#222222] text-right">
              <p className="text-[11px] text-[#555555] font-bold">سجلات المصروفات</p>
              <p className="text-lg font-black text-[#000000] mt-1">{stats?.expensesCount ?? "..."}</p>
            </div>
            <div className="bg-[#c3c6bb] p-4 border border-[#222222] text-right">
              <p className="text-[11px] text-[#555555] font-bold">مدة عمل الخادم (Uptime)</p>
              <p className="text-lg font-black text-[#000000] mt-1">{stats?.uptime ?? "..."}</p>
            </div>
          </div>

          <div className="bg-[#c3c6bb] p-5 border border-[#222222] space-y-3">
            <h3 className="text-xs font-black text-[#000000]">معلومات بيئة التشغيل والخادم:</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-2 text-xs font-medium text-[#333333]">
              <div className="bg-[#b8bcb2] p-2.5 border border-[#888888]">
                <span>اسم المستخدم المبرمج: </span>
                <strong className="text-[#000000]">innocode</strong>
              </div>
              <div className="bg-[#b8bcb2] p-2.5 border border-[#888888]">
                <span>كلمة مرور المبرمج: </span>
                <strong className="text-[#000000]">yrcode</strong>
              </div>
              <div className="bg-[#b8bcb2] p-2.5 border border-[#888888]">
                <span>المحرك وقاعدة البيانات: </span>
                <strong className="text-[#000000]">Node.js / Express / SQLite3</strong>
              </div>
              <div className="bg-[#b8bcb2] p-2.5 border border-[#888888]">
                <span>منفذ السيرفر: </span>
                <strong className="text-[#000000]">Port 3000 (External Ingress)</strong>
              </div>
            </div>
          </div>

          <div className="bg-[#c3c6bb] p-5 border border-[#222222] space-y-4">
            <div>
              <h3 className="text-xs font-black text-[#000000]">إدارة المتاجر والتراخيص</h3>
              <p className="text-xs text-[#555555] mt-1">أنشئ ملفًا مستقلًا لكل متجر، وحدد الأجهزة والمدة والبداية وفترة السماح والحالة.</p>
            </div>
            <form onSubmit={issueLicense} className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <label className="space-y-1 text-[11px] font-black">كود المتجر<input aria-label="كود المتجر" value={locationCode} onChange={(event) => setLocationCode(event.target.value)} placeholder="مثال: STORE-001" dir="ltr" className="w-full h-9 px-3 bg-[#b8bcb2] border border-[#888888] text-xs font-bold" required /></label>
              <label className="space-y-1 text-[11px] font-black md:col-span-2">اسم المتجر<input aria-label="اسم المتجر" value={locationName} onChange={(event) => setLocationName(event.target.value)} placeholder="الاسم الظاهر في الترخيص" className="w-full h-9 px-3 bg-[#b8bcb2] border border-[#888888] text-xs font-bold" required /></label>
              <label className="space-y-1 text-[11px] font-black">اسم المالك<input aria-label="اسم المالك" value={ownerName} onChange={(event) => setOwnerName(event.target.value)} placeholder="اسم صاحب المتجر" className="w-full h-9 px-3 bg-[#b8bcb2] border border-[#888888] text-xs font-bold" /></label>
              <label className="space-y-1 text-[11px] font-black">رقم الهاتف<input aria-label="رقم الهاتف" value={licensePhone} onChange={(event) => setLicensePhone(event.target.value)} placeholder="رقم التواصل" dir="ltr" className="w-full h-9 px-3 bg-[#b8bcb2] border border-[#888888] text-xs font-bold" /></label>
              <label className="space-y-1 text-[11px] font-black md:col-span-2">العنوان<input aria-label="العنوان" value={licenseAddress} onChange={(event) => setLicenseAddress(event.target.value)} placeholder="عنوان المتجر" className="w-full h-9 px-3 bg-[#b8bcb2] border border-[#888888] text-xs font-bold" /></label>
              <label className="space-y-1 text-[11px] font-black">معرّف الجهاز<input aria-label="معرّف الجهاز" value={licenseDeviceId} onChange={(event) => setLicenseDeviceId(event.target.value)} placeholder="اختياري للربط المسبق" dir="ltr" className="w-full h-9 px-3 bg-[#b8bcb2] border border-[#888888] text-xs font-mono" /></label>
              <label className="space-y-1 text-[11px] font-black">معرّف الترخيص<input aria-label="معرّف الترخيص" value={licenseId} onChange={(event) => setLicenseId(event.target.value)} placeholder="اختياري" className="w-full h-9 px-3 bg-[#b8bcb2] border border-[#888888] text-xs font-bold" /></label>
              <label className="space-y-1 text-[11px] font-black">عدد الأجهزة المسموح بها<input aria-label="عدد الأجهزة المسموح بها" type="number" min="1" value={maxDevices} onChange={(event) => setMaxDevices(event.target.value)} className="w-full h-9 px-3 bg-[#b8bcb2] border border-[#888888] text-xs font-bold" /></label>
              <label className="space-y-1 text-[11px] font-black">قيمة مدة الترخيص<input aria-label="قيمة مدة الترخيص" type="number" min="1" value={licenseDays} onChange={(event) => setLicenseDays(event.target.value)} className="w-full h-9 px-3 bg-[#b8bcb2] border border-[#888888] text-xs font-bold" required /></label>
              <label className="space-y-1 text-[11px] font-black">وحدة المدة<select aria-label="وحدة المدة" value={durationUnit} onChange={(event) => setDurationUnit(event.target.value)} className="w-full h-9 px-3 bg-[#b8bcb2] border border-[#888888] text-xs font-bold"><option value="days">أيام</option><option value="weeks">أسابيع</option><option value="months">شهور</option><option value="years">سنوات</option></select></label>
              <label className="space-y-1 text-[11px] font-black">تاريخ بداية الاشتراك<input aria-label="تاريخ بداية الاشتراك" type="datetime-local" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} className="w-full h-9 px-3 bg-[#b8bcb2] border border-[#888888] text-xs font-bold" /></label>
              <label className="space-y-1 text-[11px] font-black">فترة السماح بعد الانتهاء بالأيام<input aria-label="فترة السماح بعد الانتهاء بالأيام" type="number" min="0" value={graceDays} onChange={(event) => setGraceDays(event.target.value)} className="w-full h-9 px-3 bg-[#b8bcb2] border border-[#888888] text-xs font-bold" /></label>
              <label className="space-y-1 text-[11px] font-black">التنبيه قبل الانتهاء بالأيام<input aria-label="التنبيه قبل الانتهاء بالأيام" type="number" min="0" value={reminderDays} onChange={(event) => setReminderDays(event.target.value)} className="w-full h-9 px-3 bg-[#b8bcb2] border border-[#888888] text-xs font-bold" /></label>
              <label className="h-9 mt-5 px-3 bg-[#b8bcb2] border border-[#888888] text-xs font-bold flex items-center gap-2 cursor-pointer"><input aria-label="ترخيص تجريبي" type="checkbox" checked={trialLicense} onChange={(event) => setTrialLicense(event.target.checked)} />ترخيص تجريبي</label>
              <label className="h-9 mt-5 px-3 bg-[#b8bcb2] border border-[#888888] text-xs font-bold flex items-center gap-2 cursor-pointer"><input aria-label="تجديد تلقائي" type="checkbox" checked={autoRenew} onChange={(event) => setAutoRenew(event.target.checked)} />تجديد تلقائي</label>
              <button type="submit" className="md:col-span-4 h-10 bg-[#222222] text-[#c3c6bb] text-xs font-black cursor-pointer">إضافة متجر وإنشاء ترخيص</button>
            </form>
            {licenseMessage && <p className="text-xs font-bold">{licenseMessage}</p>}
            {licenseToken && <textarea value={licenseToken} readOnly rows={3} dir="ltr" className="w-full bg-[#222222] text-[#c3c6bb] border border-[#000000] p-3 font-mono text-[10px]" />}
            <div className="overflow-x-auto border border-[#888888]">
              <table className="w-full text-right text-xs min-w-[1200px]"><thead><tr className="bg-[#222222] text-[#c3c6bb]"><th className="p-2">المتجر</th><th className="p-2">مفتاح الترخيص</th><th className="p-2">الحالة</th><th className="p-2">النوع</th><th className="p-2">البداية</th><th className="p-2">الانتهاء</th><th className="p-2">فترة السماح</th><th className="p-2">الجهاز</th><th className="p-2">الإجراءات</th></tr></thead><tbody>
                {managedLicenses.map((license) => <tr key={license.id} className="border-b border-[#888888]"><td className="p-2 font-bold">{license.merchant_locations?.name || "-"}<div className="text-[10px] font-mono">{license.merchant_locations?.location_code}</div></td><td className="p-2"><div className="max-w-[190px] truncate font-mono text-[10px]" dir="ltr" title={license.license_key}>{license.license_key || "-"}</div><button type="button" onClick={() => license.license_key && navigator.clipboard?.writeText(license.license_key)} className="mt-1 px-2 py-0.5 border border-[#222222] text-[10px] cursor-pointer">نسخ المفتاح</button></td><td className="p-2">{license.status}</td><td className="p-2">{license.trial ? "تجريبي" : "اشتراك"}{license.auto_renew ? <div className="text-[10px]">تجديد تلقائي</div> : null}</td><td className="p-2">{license.starts_at ? new Date(license.starts_at).toLocaleDateString("ar-EG") : "-"}</td><td className="p-2">{license.expires_at ? new Date(license.expires_at).toLocaleDateString("ar-EG") : "-"}</td><td className="p-2">{license.grace_until ? new Date(license.grace_until).toLocaleDateString("ar-EG") : "-"}</td><td className="p-2 font-mono text-[10px]">{license.device_id || "غير مرتبط"}</td><td className="p-2 flex gap-2"><button type="button" onClick={() => manageLicense(license, "update")} className="px-2 py-1 bg-[#222222] text-[#c3c6bb] cursor-pointer">{license.status === "active" ? "إيقاف" : "تفعيل"}</button><button type="button" onClick={() => manageLicense(license, "renew")} className="px-2 py-1 border border-[#222222] cursor-pointer">تجديد 30 يومًا</button><button type="button" onClick={() => manageLicense(license, "reset_device")} className="px-2 py-1 border border-[#222222] cursor-pointer">إعادة تعريف الجهاز</button></td></tr>)}
              </tbody></table>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: FACTORY RESET / WIPE DATA */}
      {activeSubTab === "reset" && (
        <div className="bg-[#c3c6bb] p-6 border border-[#222222] space-y-5">
          <div className="flex items-center gap-2 text-[#222222]">
            <ShieldAlert size={28} className="text-[#000000]" />
            <div>
              <h2 className="text-sm font-black text-[#000000]">إعادة ضبط المصنع وتصفية كافة البيانات</h2>
              <p className="text-xs text-[#555555] font-semibold mt-0.5">
                تتيح هذه الخاصية تفريغ جميع فواتير المبيعات، المشتريات، المنتجات، الموردين، والمصروفات بالكامل وتجهيز السيستم للعميل.
              </p>
            </div>
          </div>

          {resetMessage.text && (
            <div className={`p-3 border text-xs font-bold flex items-center gap-2 ${
              resetMessage.type === "success" 
                ? "bg-[#a8b898] border-[#222222] text-[#000000]" 
                : "bg-[#d8a8a8] border-[#880000] text-[#550000]"
            }`}>
              {resetMessage.type === "success" ? <CheckCircle size={16} /> : <AlertTriangle size={16} />}
              <span>{resetMessage.text}</span>
            </div>
          )}

          <form onSubmit={handleSystemReset} className="space-y-4 max-w-lg">
            <div className="bg-[#b8bcb2] p-4 border border-[#888888] space-y-3">
              <h3 className="text-xs font-bold border-b border-[#888888] pb-2 mb-2 text-[#000000]">حدد الجداول المراد تصفيرها:</h3>
              <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-[#000000]">
                <input type="checkbox" checked={resetOptions.invoices} onChange={(e) => setResetOptions({...resetOptions, invoices: e.target.checked})} className="w-4 h-4 accent-[#222222]" />
                <span>الفواتير (مبيعات ومشتريات) وعناصرها</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-[#000000]">
                <input type="checkbox" checked={resetOptions.treasury} onChange={(e) => setResetOptions({...resetOptions, treasury: e.target.checked})} className="w-4 h-4 accent-[#222222]" />
                <span>سجل الحركات المالية المباشرة (الخزنة والدرج)</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-[#000000]">
                <input type="checkbox" checked={resetOptions.expenses} onChange={(e) => setResetOptions({...resetOptions, expenses: e.target.checked})} className="w-4 h-4 accent-[#222222]" />
                <span>المصروفات</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-[#000000]">
                <input type="checkbox" checked={resetOptions.items} onChange={(e) => setResetOptions({...resetOptions, items: e.target.checked})} className="w-4 h-4 accent-[#222222]" />
                <span>الأصناف والمنتجات</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-[#000000]">
                <input type="checkbox" checked={resetOptions.suppliers} onChange={(e) => setResetOptions({...resetOptions, suppliers: e.target.checked})} className="w-4 h-4 accent-[#222222]" />
                <span>الموردين</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-[#000000]">
                <input type="checkbox" checked={resetOptions.partners} onChange={(e) => setResetOptions({...resetOptions, partners: e.target.checked})} className="w-4 h-4 accent-[#222222]" />
                <span>الشركاء</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-[#000000]">
                <input type="checkbox" checked={resetOptions.logs} onChange={(e) => setResetOptions({...resetOptions, logs: e.target.checked})} className="w-4 h-4 accent-[#222222]" />
                <span>سجل النظام (اللوج) وعمليات الجرد</span>
              </label>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-black text-[#000000]">تأكيد كلمة مرور المبرمج (yrcode) للتنفيذ:</label>
              <input
                type="password"
                value={resetPass}
                onChange={(e) => setResetPass(e.target.value)}
                placeholder="أدخل yrcode هنا"
                className="w-full h-9 px-3 bg-[#b8bcb2] border border-[#888888] text-xs font-bold text-[#000000] focus:outline-none focus:border-[#000000]"
                required
              />
            </div>

            <button
              type="submit"
              disabled={isResetting}
              className="px-5 py-2.5 bg-[#000000] hover:bg-[#222222] text-[#ffffff] font-extrabold text-xs flex items-center gap-2 cursor-pointer transition-colors"
            >
              <Trash2 size={16} />
              <span>{isResetting ? "جاري تصفية البيانات ونظافة النظام..." : "تأكيد تصفية البيانات وإعادة ضبط المصنع"}</span>
            </button>
          </form>

          <div className="pt-6 border-t border-[#888888]">
            <h3 className="text-xs font-black text-[#000000] mb-2">تغذية وشحن قاعدة البيانات المباشر:</h3>
            <p className="text-xs text-[#555555] mb-3">
              يمكنك ضغط الزر التالي لشحن النظام فوراً بأكثر من 100 صنف متنوع (ألبان، مشروبات، بقالة، إلخ) مع كافة الموردين وفواتير المبيعات والمشتريات والمصروفات.
            </p>
            <button
              type="button"
              onClick={async () => {
                if (!window.confirm("هل تريد شحن النظام بـ 100+ صنف وبينات تجريبية كاملة؟")) return;
                try {
                  setIsResetting(true);
                  const res = await fetch("/api/developer/seed-full-data", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ passwordConfirm: "yrcode" })
                  });
                  const data = await res.json();
                  if (res.ok && data.success) {
                    setResetMessage({ type: "success", text: data.message });
                    fetchStats();
                    fetchUsers();
                  } else {
                    setResetMessage({ type: "error", text: data.error || "فشل شحن البيانات" });
                  }
                } catch (e: any) {
                  setResetMessage({ type: "error", text: e.message });
                } finally {
                  setIsResetting(false);
                }
              }}
              disabled={isResetting}
              className="px-5 py-2.5 bg-[#222222] hover:bg-[#000000] text-[#c3c6bb] font-extrabold text-xs flex items-center gap-2 cursor-pointer transition-colors"
            >
              <Database size={16} />
              <span>شحن وتغذية 100+ صنف وداتا تجريبية كاملة</span>
            </button>
          </div>
        </div>
      )}

      {/* SUB-TAB 3: DIRECT SQL QUERY RUNNER */}
      {activeSubTab === "sql" && (
        <div className="bg-[#c3c6bb] p-6 border border-[#222222] space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-black text-[#000000]">مُحرر ومستعلم استعلامات SQL المباشر</h2>
            <span className="text-xs text-[#555555] font-semibold">تأكيد الأمان: yrcode</span>
          </div>

          <form onSubmit={handleExecuteSql} className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs font-bold text-[#333333]">كود استعلام SQLite:</label>
              <textarea
                value={sqlQuery}
                onChange={(e) => setSqlQuery(e.target.value)}
                rows={5}
                dir="ltr"
                className="w-full p-3 bg-[#111111] text-[#00ff66] font-mono text-xs border border-[#222222] focus:outline-none"
                placeholder="SELECT * FROM users;"
              />
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-3">
              <input
                type="password"
                value={sqlPass}
                onChange={(e) => setSqlPass(e.target.value)}
                placeholder="كلمة مرور المبرمج"
                className="h-9 px-3 bg-[#b8bcb2] border border-[#888888] text-xs font-bold text-[#000000] w-full sm:w-48"
              />

              <button
                type="submit"
                disabled={isExecutingSql}
                className="h-9 px-4 bg-[#222222] hover:bg-[#000000] text-[#c3c6bb] font-bold text-xs flex items-center gap-2 cursor-pointer w-full sm:w-auto justify-center"
              >
                <Play size={14} />
                <span>{isExecutingSql ? "جاري التنفيذ..." : "تشغيل الاستعلام"}</span>
              </button>
            </div>
          </form>

          {sqlError && (
            <div className="p-3 bg-[#d8a8a8] border border-[#880000] text-[#550000] text-xs font-bold dir-ltr font-mono">
              {sqlError}
            </div>
          )}

          {sqlResult && (
            <div className="space-y-2 pt-2 border-t border-[#888888]">
              <p className="text-xs font-black text-[#000000]">نتيجة الاستعلام ({sqlResult.type}):</p>

              {sqlResult.rows ? (
                <div className="overflow-x-auto max-h-80 border border-[#222222] bg-[#b8bcb2]">
                  <table className="w-full text-right text-xs min-w-[600px] border-collapse">
                    <thead>
                      <tr className="bg-[#222222] text-[#c3c6bb]">
                        {Object.keys(sqlResult.rows[0] || {}).map((col) => (
                          <th key={col} className="p-2 border border-[#444444] font-bold">{col}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {sqlResult.rows.map((row: any, idx: number) => (
                        <tr key={idx} className="border-b border-[#888888] hover:bg-[#a8aca2]">
                          {Object.values(row).map((val: any, vIdx: number) => (
                            <td key={vIdx} className="p-2 border border-[#888888] font-mono text-[11px] text-[#000000]">
                              {typeof val === "object" ? JSON.stringify(val) : String(val ?? "")}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-3 bg-[#a8b898] border border-[#222222] text-xs font-bold font-mono">
                  {JSON.stringify(sqlResult.result)}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 4: BACKUP & RESTORE */}
      {activeSubTab === "backup" && (
        <div className="space-y-6">
          <div className="bg-[#a8b898] border border-[#222222] p-4 text-xs font-bold">
            يتم إنشاء نسخة SQLite تلقائيًا كل دقيقة في الخلفية دون إيقاف شاشة المبيعات. عدد النسخ الحالية: {snapshots.length}
          </div>
          <div className="bg-[#c3c6bb] border border-[#222222] p-6 space-y-4">
            <div>
              <h2 className="text-sm font-black text-[#000000]">تحديث النظام</h2>
              <p className="text-xs text-[#555555] mt-1 leading-relaxed">ارفع ملف المصدر المضغوط كما هو. التطبيق سيفك الضغط ويثبت الاعتمادات ويعمل البناء تلقائيًا، أو يقبل حزمة تشغيل جاهزة. سيتم حفظ نسخة احتياطية قبل التحديث، ولن يتم لمس قاعدة البيانات أو الترخيص أو النسخ الاحتياطية.</p>
            </div>
            <form onSubmit={installUpdate} className="grid grid-cols-1 md:grid-cols-3 gap-2">
              <input type="file" accept=".zip,application/zip" onChange={(event) => setUpdateFile(event.target.files?.[0] || null)} className="h-10 px-2 py-2 bg-[#b8bcb2] border border-[#888888] text-xs font-bold md:col-span-2" required />
              <input type="password" value={updatePass} onChange={(event) => setUpdatePass(event.target.value)} placeholder="كلمة مرور المبرمج" className="h-10 px-3 bg-[#b8bcb2] border border-[#888888] text-xs font-bold" required />
              <button type="submit" disabled={isUpdating} className="md:col-span-3 h-10 bg-[#222222] text-[#c3c6bb] text-xs font-black cursor-pointer disabled:opacity-50">{isUpdating ? "جاري تثبيت التحديث..." : "فحص وتثبيت التحديث"}</button>
            </form>
            {updateMessage.text && <p className={`text-xs font-bold ${updateMessage.type === "error" ? "text-[#880000]" : "text-[#000000]"}`}>{updateMessage.text}</p>}
          </div>
          <div className="bg-[#c3c6bb] p-6 border border-[#222222] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-black text-[#000000]">النسخ التلقائية بالدقيقة</h2>
                <p className="text-xs text-[#555555] mt-1">يمكن تنزيل أي لحظة أو استعادتها. الاستعادة تعيد تشغيل محرك البيانات تلقائيًا.</p>
              </div>
              <button type="button" onClick={fetchSnapshots} className="h-9 px-4 bg-[#222222] text-[#c3c6bb] text-xs font-bold cursor-pointer">تحديث النسخ</button>
            </div>
            <div className="max-h-72 overflow-y-auto border border-[#888888]">
              {snapshots.length === 0 ? (
                <p className="p-4 text-xs text-[#555555]">لم تُنشأ نسخة تلقائية بعد.</p>
              ) : (
                <div className="divide-y divide-[#888888]">
                  {snapshots.map((snapshot) => (
                    <div key={snapshot.name} className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-[#b8bcb2]">
                      <div className="text-xs font-bold">
                        <div>{new Date(snapshot.createdAt).toLocaleString("ar-EG")}</div>
                        <div className="text-[10px] text-[#555555] font-mono">{(snapshot.size / 1024 / 1024).toFixed(2)} MB</div>
                      </div>
                      <div className="flex gap-2">
                        <a href={`/api/developer/snapshots/${encodeURIComponent(snapshot.name)}`} download className="px-3 py-2 bg-[#222222] text-[#c3c6bb] text-[11px] font-bold">تنزيل</a>
                        <button type="button" onClick={() => setSelectedSnapshot(snapshot.name)} className="px-3 py-2 border border-[#222222] text-[#000000] text-[11px] font-bold cursor-pointer">اختيار للاستعادة</button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            {selectedSnapshot && (
              <form className="border-t border-[#888888] pt-4 space-y-3" onSubmit={async (event) => {
                event.preventDefault();
                if (snapshotPass !== "yrcode") {
                  setBackupMessage({ type: "error", text: "كلمة مرور المبرمج غير صحيحة." });
                  return;
                }
                if (!window.confirm("سيتم استبدال البيانات الحالية بالنسخة المحددة. هل تريد المتابعة؟")) return;
                const res = await fetch("/api/developer/snapshots/restore", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ name: selectedSnapshot, passwordConfirm: snapshotPass }),
                });
                const data = await res.json();
                setBackupMessage({ type: res.ok ? "success" : "error", text: data.message || data.error || "تعذر الاستعادة." });
                if (res.ok) setSnapshotPass("");
              }}>
                <p className="text-xs font-bold">النسخة المحددة: <span className="font-mono">{selectedSnapshot}</span></p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input type="password" value={snapshotPass} onChange={(event) => setSnapshotPass(event.target.value)} placeholder="كلمة مرور المبرمج" className="h-9 px-3 bg-[#b8bcb2] border border-[#888888] text-xs font-bold" required />
                  <button type="submit" className="h-9 px-4 bg-[#000000] text-[#ffffff] text-xs font-bold cursor-pointer">استعادة النسخة</button>
                  <button type="button" onClick={() => setSelectedSnapshot("")} className="h-9 px-4 border border-[#888888] text-xs font-bold cursor-pointer">إلغاء</button>
                </div>
              </form>
            )}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-[#c3c6bb] p-6 border border-[#222222] space-y-4">
            <h2 className="text-sm font-black text-[#000000]">تصدير وتنزيل قاعدة البيانات</h2>
            <p className="text-xs text-[#555555] font-semibold leading-relaxed">
              تتيح لك هذه الأداة سحب ملف قاعدة البيانات SQLite المركزية المباشر أو ملف JSON يحتوي على كامل بيانات كل الجداول (المستخدمين، المنتجات، المبيعات، المشتريات، الموردين) لحفظه بآمان.
            </p>

            <div className="space-y-2 pt-2">
              <a
                href="/api/backup/download-sqlite"
                download
                className="w-full h-10 bg-[#222222] hover:bg-[#000000] text-[#c3c6bb] font-extrabold text-xs flex items-center justify-center gap-x-4 gap-y-2 cursor-pointer transition-colors"
              >
                <HardDrive size={16} />
                <span>تنزيل ملف SQLite المباشر (.sqlite)</span>
              </a>

              <a
                href="/api/backup/download-json"
                download
                className="w-full h-10 bg-[#b8bcb2] hover:bg-[#222222] hover:text-[#c3c6bb] border border-[#888888] text-[#000000] font-extrabold text-xs flex items-center justify-center gap-x-4 gap-y-2 cursor-pointer transition-colors"
              >
                <Download size={16} />
                <span>تنزيل ملف النسخة الاحتياطية (.json)</span>
              </a>
            </div>
          </div>

          <div className="bg-[#c3c6bb] p-6 border border-[#222222] space-y-4">
            <h2 className="text-sm font-black text-[#000000]">استعادة النسخة الاحتياطية</h2>
            
            {backupMessage.text && (
              <div className={`p-3 border text-xs font-bold ${
                backupMessage.type === "success" ? "bg-[#a8b898] text-[#000000]" : "bg-[#d8a8a8] text-[#550000]"
              }`}>
                {backupMessage.text}
              </div>
            )}

            <form onSubmit={handleRestoreBackup} className="space-y-3">
              <textarea
                value={restoreJson}
                onChange={(e) => setRestoreJson(e.target.value)}
                rows={4}
                dir="ltr"
                className="w-full p-2.5 bg-[#b8bcb2] border border-[#888888] font-mono text-[11px] focus:outline-none"
                placeholder="ألصق كود النسخة الاحتياطية JSON هنا..."
                required
              />

              <input
                type="password"
                value={restorePass}
                onChange={(e) => setRestorePass(e.target.value)}
                placeholder="تأكيد كلمة مرور المبرمج (yrcode)"
                className="w-full h-9 px-3 bg-[#b8bcb2] border border-[#888888] text-xs font-bold"
                required
              />

              <button
                type="submit"
                disabled={isRestoring}
                className="w-full h-10 bg-[#222222] hover:bg-[#000000] text-[#c3c6bb] font-extrabold text-xs flex items-center justify-center gap-x-4 gap-y-2 cursor-pointer"
              >
                <Upload size={16} />
                <span>{isRestoring ? "جاري الاستعادة..." : "تنفيذ استعادة البيانات"}</span>
              </button>
            </form>
          </div>
        </div>
        </div>
      )}

      {/* SUB-TAB 5: USERS & ROOT ACCOUNTS */}
      {activeSubTab === "users" && (
        <div className="bg-[#c3c6bb] p-6 border border-[#222222] space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-black text-[#000000]">قائمة الحسابات المسجلة في النظام</h2>
            <button
              onClick={fetchUsers}
              className="px-2.5 py-1 bg-[#222222] text-[#c3c6bb] text-xs font-bold cursor-pointer hover:bg-[#000000]"
            >
              تحديث القائمة
            </button>
          </div>

          <div className="overflow-x-auto border border-[#222222]">
            <table className="w-full text-right text-xs min-w-[600px] border-collapse">
              <thead>
                <tr className="bg-[#222222] text-[#c3c6bb]">
                  <th className="p-2.5 border border-[#444444] font-bold">المعرف</th>
                  <th className="p-2.5 border border-[#444444] font-bold">اسم الحساب</th>
                  <th className="p-2.5 border border-[#444444] font-bold">الاسم الظاهر</th>
                  <th className="p-2.5 border border-[#444444] font-bold">الرتبة</th>
                  <th className="p-2.5 border border-[#444444] font-bold">الصلاحيات</th>
                </tr>
              </thead>
              <tbody>
                {usersList.map((u) => (
                  <tr key={u.id} className={`border-b border-[#888888] ${u.username === "innocode" ? "bg-[#a8b898] font-bold" : "hover:bg-[#b8bcb2]"}`}>
                    <td className="p-2.5 border border-[#888888] font-mono">{u.id}</td>
                    <td className="p-2.5 border border-[#888888] font-bold text-[#000000]">
                      {u.username} {u.username === "innocode" && <span className="mr-1 text-[10px] bg-[#222222] text-[#c3c6bb] px-1.5 py-0.5">(المبرمج)</span>}
                    </td>
                    <td className="p-2.5 border border-[#888888]">{u.name}</td>
                    <td className="p-2.5 border border-[#888888] font-bold">{u.role}</td>
                    <td className="p-2.5 border border-[#888888] text-[10px] text-[#333333]">
                      {Array.isArray(u.permissions) ? u.permissions.join(" | ") : String(u.permissions)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

    </div>
  );
}
