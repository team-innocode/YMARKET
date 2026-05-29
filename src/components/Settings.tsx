import React, { useEffect, useState } from "react";
import {
  Settings as SettingsIcon,
  Store,
  Phone,
  MapPin,
  Percent,
  Coins,
  FileText,
  Save,
  CheckCircle,
  AlertTriangle,
  RotateCcw,
  Sparkles,
  Users,
  Plus,
  Trash2,
  Edit,
  Scale,
  Briefcase
} from "lucide-react";
import { User } from "../types";

interface SettingsProps {
  currentUser: User | null;
}

export default function Settings({ currentUser }: SettingsProps) {
  const [settings, setSettings] = useState({
    market_name: "",
    market_phone: "",
    market_address: "",
    tax_rate: "14",
    currency: "ج.م",
    receipt_footer: ""
  });
  
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  // Partners CRUD State
  const [partners, setPartners] = useState<any[]>([]);
  const [partnersLoading, setPartnersLoading] = useState(true);
  const [partnersError, setPartnersError] = useState("");
  const [partnersSuccess, setPartnersSuccess] = useState("");
  const [savingPartner, setSavingPartner] = useState(false);
  const [partnerForm, setPartnerForm] = useState({ id: 0, name: "", fixed_profit_percentage: 0, purchase_percentage: 0 });

  const isAdmin = currentUser?.role === "admin";

  const fetchSettings = async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/settings");
      if (!response.ok) throw new Error("فشلت الشبكة في تحميل الإعدادات الأساسية.");
      const data = await response.json();
      setSettings({
        market_name: data.market_name || "",
        market_phone: data.market_phone || "",
        market_address: data.market_address || "",
        tax_rate: data.tax_rate || "14",
        currency: data.currency || "ج.م",
        receipt_footer: data.receipt_footer || ""
      });
    } catch (err: any) {
      setError(err.message || "حدث خطأ غير متوقع.");
    } finally {
      setLoading(false);
    }
  };

  const fetchPartners = async () => {
    setPartnersLoading(true);
    setPartnersError("");
    try {
      const response = await fetch("/api/partners");
      if (!response.ok) throw new Error("فشل تحميل قائمة الشركاء المسجلين.");
      const list = await response.json();
      setPartners(list);
    } catch (err: any) {
      setPartnersError(err.message || "حدث خطأ أثناء جلب قائمة الشركاء من مخرجات الخادم.");
    } finally {
      setPartnersLoading(false);
    }
  };

  useEffect(() => {
    fetchSettings();
    fetchPartners();
  }, []);

  const handleSavePartner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) {
      setPartnersError("عذراً، هذه الخاصية مسموحة فقط لمدراء النظام.");
      return;
    }
    if (!partnerForm.name.trim()) {
      setPartnersError("يرجى كتابة اسم الشريك الاستثماري.");
      return;
    }

    setSavingPartner(true);
    setPartnersError("");
    setPartnersSuccess("");
    const isEdit = partnerForm.id > 0;
    const url = isEdit ? `/api/partners/${partnerForm.id}` : "/api/partners";
    const method = isEdit ? "PUT" : "POST";

    try {
      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: partnerForm.name.trim(),
          fixed_profit_percentage: partnerForm.fixed_profit_percentage,
          purchase_percentage: partnerForm.purchase_percentage,
          logCreator: currentUser?.name || "المدير العام"
        })
      });

      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errData.error || "فشل إرسال البيانات المحدثة لقاعدة البيانات.");
      }

      setPartnersSuccess(isEdit ? "تم حفظ وتعميم تعديلات الشريك بنجاح تواصل!" : "تم تسجيل الشريك الاستثماري الجديد وتثبيت حصته بنجاح!");
      setPartnerForm({ id: 0, name: "", fixed_profit_percentage: 0, purchase_percentage: 0 });
      fetchPartners();
    } catch (err: any) {
      setPartnersError(err.message || "حدث خطأ أثناء حفظ الشريك.");
    } finally {
      setSavingPartner(false);
    }
  };

  const handleDeletePartner = async (id: number) => {
    if (!isAdmin) {
      setPartnersError("عذراً، هذه الإجراءات خاصة بمدير النظام فقط.");
      return;
    }
    if (!window.confirm("هل أنت متأكد من حذف هذا الشريك نهائياً من ميزانية المحل؟")) return;

    setPartnersError("");
    setPartnersSuccess("");
    try {
      const response = await fetch(`/api/partners/${id}?logCreator=${encodeURIComponent(currentUser?.name || "المدير العام")}`, {
        method: "DELETE"
      });

      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errData.error || "فشل حذف الشريك.");
      }

      setPartnersSuccess("تم حذف الشريك الاستثماري وإعادة ترتيب عوائد الموازنة العامة بنجاح.");
      if (partnerForm.id === id) {
        setPartnerForm({ id: 0, name: "", fixed_profit_percentage: 0, purchase_percentage: 0 });
      }
      fetchPartners();
    } catch (err: any) {
      setPartnersError(err.message || "حدث خطأ أثناء إجراءات حذف الشريك.");
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) {
      setError("عذراً، صلاحية مدير النظام فقط هي المسموح لها بتغيير الإعدادات العامة للمتجر.");
      return;
    }
    
    setSaving(true);
    setMessage("");
    setError("");
    try {
      const response = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          settings,
          user_name: currentUser?.name || "المدير العام"
        })
      });

      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errData.error || "فشل حفظ الإعدادات الأساسية للمتجر.");
      }

      setMessage("تم تحديث إعدادات السوبرماركت وحفظ الهوية والضريبة بنجاح تام!");
      
      // Update local storage so cashier changes align immediately for this browser
      localStorage.setItem("supermarket_market_name", settings.market_name);
      localStorage.setItem("supermarket_market_phone", settings.market_phone);
      localStorage.setItem("supermarket_tax_rate", settings.tax_rate);
    } catch (err: any) {
      setError(err.message || "حدث خطأ غير متوقع.");
    } finally {
      setSaving(false);
    }
  };

  if (!isAdmin) {
    return (
      <div className="flex-1 p-6 flex flex-col items-center justify-center text-right font-sans select-none" id="settings-unauthorized" style={{ direction: "rtl" }}>
        <div className="bg-white p-8 rounded-3xl border border-slate-200 text-center max-w-md space-y-4 shadow-sm">
          <div className="w-12 h-12 bg-red-50 text-red-650 rounded-full flex items-center justify-center mx-auto shadow-sm">
            <AlertTriangle className="text-red-700" size={24} />
          </div>
          <h3 className="text-base font-black text-slate-900">غير مسموح بالدخول للموظفين</h3>
          <p className="text-xs text-slate-950 font-bold leading-relaxed">
            تعديل الإعدادات الأساسية للسوبر ماركت كالهوية، العنوان، الضرائب العامة، والعملات، هي مسؤولية إدارية خاصة بمدير النظام فقط. الرجاء التواصل مع المشرف لطلب التعديلات.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 p-4 md:p-6 lg:p-8 overflow-y-auto space-y-4 md:space-y-6 font-sans select-none text-right scrollbar-none" id="settings-view" style={{ direction: "rtl" }}>
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-5 md:p-6 rounded-3xl border border-slate-200 shadow-sm relative overflow-hidden">
        <div className="text-right space-y-1">
          <h2 className="text-xl font-extrabold text-slate-950 flex items-center gap-2">
            <SettingsIcon size={22} className="text-slate-950" />
            <span>إعدادات السوبر ماركت الأساسية والهوية</span>
          </h2>
          <p className="text-xs text-slate-900 font-extrabold">
            تخصيص الهوية التجارية للمحل، الفروع، الضرائب الحسابية وتذييل فواتير الحراري المطبوعة
          </p>
        </div>
        <button
          onClick={fetchSettings}
          className="flex items-center gap-2 bg-slate-50 hover:bg-slate-100 border border-slate-250 p-2.5 rounded-xl text-xs font-bold text-slate-800 transition-all cursor-pointer"
        >
          <RotateCcw size={14} className="text-slate-700" />
          <span>إعادة التحميل</span>
        </button>
      </div>

      {message && (
        <div className="bg-green-50 border-r-4 border-green-500 p-4 rounded-xl text-green-800 text-xs flex items-center gap-3 font-semibold" id="settings-success">
          <CheckCircle size={16} className="text-green-700 shrink-0" />
          <p>{message}</p>
        </div>
      )}

      {error && (
        <div className="bg-red-50 border-r-4 border-red-500 p-4 rounded-xl text-red-700 text-xs flex items-center gap-3 font-semibold" id="settings-error">
          <AlertTriangle size={16} className="text-red-650 shrink-0" />
          <p>{error}</p>
        </div>
      )}

      {loading ? (
        <div className="p-16 text-center text-[#222] bg-white rounded-3xl border border-slate-200 shadow-xs animate-pulse font-extrabold text-xs">
          جاري جلب إعدادات السوبرماركت والهوية من قاعدة البيانات...
        </div>
      ) : (
        <form onSubmit={handleSave} className="bg-white rounded-3xl border border-slate-200 shadow-sm p-4 md:p-6 space-y-6" id="settings-form">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
            
            {/* Section 1: Store Branding */}
            <div className="space-y-4">
              <h3 className="text-xs font-extrabold text-slate-900 border-b pb-2 flex items-center gap-1.5">
                <Store size={15} className="text-slate-900" />
                <span>بيانات الهوية والاتصال (الطباعة واللوحات)</span>
              </h3>

              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] font-extrabold text-slate-700 mb-1">اسم السوبر ماركت</label>
                  <div className="relative">
                    <input
                      type="text"
                      value={settings.market_name}
                      onChange={(e) => setSettings({ ...settings, market_name: e.target.value })}
                      placeholder="مثال: سوبرماركت الهدى والسلام"
                      required
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 pr-10 pl-4 text-right text-xs font-bold text-slate-800 focus:outline-none focus:ring-1 focus:ring-slate-900 focus:bg-white transition-all"
                    />
                    <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-[#222]">
                      <Store size={14} />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-extrabold text-slate-700 mb-1">رقم الهاتف العام</label>
                  <div className="relative">
                    <input
                      type="text"
                      value={settings.market_phone}
                      onChange={(e) => setSettings({ ...settings, market_phone: e.target.value })}
                      placeholder="مثال: 01012345678"
                      required
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 pr-10 pl-4 text-right text-xs font-bold text-slate-800 focus:outline-none focus:ring-1 focus:ring-slate-900 focus:bg-white transition-all"
                    />
                    <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-[#222]">
                      <Phone size={14} />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-extrabold text-slate-700 mb-1">عنوان المتجر</label>
                  <div className="relative">
                    <input
                      type="text"
                      value={settings.market_address}
                      onChange={(e) => setSettings({ ...settings, market_address: e.target.value })}
                      placeholder="مثال: وسط البلد، مواجه للمحطة المركزية"
                      required
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 pr-10 pl-4 text-right text-xs font-bold text-slate-800 focus:outline-none focus:ring-1 focus:ring-slate-900 focus:bg-white transition-all"
                    />
                    <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-[#222]">
                      <MapPin size={14} />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Section 2: Financial Rules */}
            <div className="space-y-4">
              <h3 className="text-xs font-extrabold text-slate-900 border-b pb-2 flex items-center gap-1.5">
                <Percent size={15} className="text-slate-900" />
                <span>الضرائب الحسابية ومعاملات الفواتير المطبوعة</span>
              </h3>

              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] font-extrabold text-slate-700 mb-1">ضريبة القيمة المضافة الإفتراضية (%)</label>
                  <div className="relative">
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      max="100"
                      value={settings.tax_rate}
                      onChange={(e) => setSettings({ ...settings, tax_rate: e.target.value })}
                      required
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 pr-10 pl-4 text-right text-xs font-bold text-slate-800 focus:outline-none focus:ring-1 focus:ring-slate-900 focus:bg-white transition-all"
                    />
                    <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-[#222]">
                      <Percent size={14} />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-extrabold text-slate-700 mb-1">رمز العملة الرسمي</label>
                  <div className="relative">
                    <input
                      type="text"
                      value={settings.currency}
                      onChange={(e) => setSettings({ ...settings, currency: e.target.value })}
                      placeholder="مثال: ج.م"
                      required
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 pr-10 pl-4 text-right text-xs font-bold text-slate-800 focus:outline-none focus:ring-1 focus:ring-slate-900 focus:bg-white transition-all"
                    />
                    <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-[#222]">
                      <Coins size={14} />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-extrabold text-slate-700 mb-1">تذييل إيصال المبيعات (الطباعة الحرارية)</label>
                  <div className="relative">
                    <textarea
                      rows={3}
                      value={settings.receipt_footer}
                      onChange={(e) => setSettings({ ...settings, receipt_footer: e.target.value })}
                      placeholder="الرجاء كتابة شروط الاسترجاع أو شعار الترحيب بالزبائن المطبوع بالأسفل..."
                      required
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 pr-10 pl-4 text-right text-xs font-semibold text-slate-800 focus:outline-none focus:ring-1 focus:ring-slate-900 focus:bg-white transition-all"
                    />
                    <div className="absolute top-3.5 right-0 pr-3.5 pointer-events-none text-[#222]">
                      <FileText size={14} />
                    </div>
                  </div>
                </div>
              </div>
            </div>

          </div>

          <div className="pt-4 border-t border-slate-100 flex justify-end">
            <button
              type="submit"
              id="btn-save-supermarket-settings"
              disabled={saving}
              className="flex items-center gap-2 bg-slate-950 hover:bg-black text-white font-black py-2.5 px-6 rounded-xl text-xs transition-all cursor-pointer shadow-md shadow-slate-950/20 disabled:opacity-40"
            >
              <Save size={14} />
              <span>{saving ? "جاري الحفظ الآمن..." : "حفظ إعدادات النظام"}</span>
            </button>
          </div>
        </form>
      )}

      {/* SECTION 3: FIXED PARTNERS MANAGER */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-4 md:p-6 space-y-6" id="settings-partners-fixed-section">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b pb-4">
          <div className="text-right space-y-1">
            <h3 className="text-base font-extrabold text-slate-950 flex items-center gap-2">
              <Users size={18} className="text-slate-950 animate-pulse" />
              <span>الشركاء الاستثماريين والأرباح الثابتة (سجل دائم)</span>
            </h3>
            <p className="text-xs text-slate-500">
              إضافة وتعديل الشركاء وتحديد نسب أرباحهم الثابتة ومساهمة المشتريات لاستخدامها تلقائياً في التقارير والتقسيم المالي
            </p>
          </div>
          <button
            onClick={() => {
              setPartnerForm({ id: 0, name: "", fixed_profit_percentage: 0, purchase_percentage: 0 });
              setPartnersError("");
              setPartnersSuccess("");
            }}
            className="flex items-center gap-1 bg-slate-50 hover:bg-slate-100 border p-2.5 rounded-xl text-xs font-bold text-slate-800 transition-all cursor-pointer"
          >
            <RotateCcw size={12} />
            <span>تصفير النموذج</span>
          </button>
        </div>

        {partnersSuccess && (
          <div className="bg-green-50 border-r-4 border-green-500 p-4 rounded-xl text-green-800 text-xs flex items-center gap-3 font-semibold" id="partners-success">
            <CheckCircle size={16} className="text-green-700 shrink-0" />
            <p>{partnersSuccess}</p>
          </div>
        )}

        {partnersError && (
          <div className="bg-red-50 border-r-4 border-red-500 p-4 rounded-xl text-red-700 text-xs flex items-center gap-3 font-semibold" id="partners-error">
            <AlertTriangle size={16} className="text-red-650 shrink-0" />
            <p>{partnersError}</p>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 text-right">
          {/* Form to Create/Edit Partner */}
          <div className="lg:col-span-12 xl:col-span-5 bg-slate-50 p-5 rounded-2xl border border-slate-200 space-y-4">
            <h4 className="text-xs font-extrabold text-slate-950 flex items-center gap-1.5 border-b pb-2">
              <Briefcase size={14} className="text-slate-700" />
              <span>{partnerForm.id > 0 ? "تعديل بيانات شريك حالي" : "إدراج شريك استثماري جديد"}</span>
            </h4>

            <form onSubmit={handleSavePartner} className="space-y-4">
              <div>
                <label className="block text-[11px] font-extrabold text-slate-755 mb-1">اسم الشريك الكامل</label>
                <input
                  type="text"
                  value={partnerForm.name}
                  onChange={(e) => setPartnerForm({ ...partnerForm, name: e.target.value })}
                  placeholder="مثال: م. أحمد عبد الرحمن"
                  required
                  className="w-full bg-white border border-slate-200 rounded-xl py-2.5 px-3 text-right text-xs font-bold text-slate-800 focus:outline-none focus:ring-1 focus:ring-slate-950 transition-all"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-extrabold text-slate-755 mb-1">نسبة الربح الثابتة (%)</label>
                  <div className="relative">
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      max="100"
                      value={partnerForm.fixed_profit_percentage || ""}
                      onChange={(e) => setPartnerForm({ ...partnerForm, fixed_profit_percentage: parseFloat(e.target.value) || 0 })}
                      placeholder="أدخل عدد %"
                      required
                      className="w-full bg-white border border-slate-200 rounded-xl py-2.5 pl-8 pr-3 text-right text-xs font-bold text-slate-800 focus:outline-none focus:ring-1 focus:ring-slate-900 transition-all"
                    />
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-550 font-bold text-xs">%</div>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-extrabold text-slate-755 mb-1">نسبة المشتريات (%)</label>
                  <div className="relative">
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      max="100"
                      value={partnerForm.purchase_percentage || ""}
                      onChange={(e) => setPartnerForm({ ...partnerForm, purchase_percentage: parseFloat(e.target.value) || 0 })}
                      placeholder="أدخل عدد %"
                      required
                      className="w-full bg-white border border-slate-200 rounded-xl py-2.5 pl-8 pr-3 text-right text-xs font-bold text-slate-800 focus:outline-none focus:ring-1 focus:ring-slate-950 transition-all"
                    />
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-550 font-bold text-xs">%</div>
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={savingPartner}
                className="w-full flex items-center justify-center gap-2 bg-slate-950 hover:bg-black text-white font-extrabold py-2.5 px-4 rounded-xl text-xs transition-all cursor-pointer shadow-md disabled:opacity-40"
              >
                {savingPartner ? "جاري الحفظ الآمن..." : partnerForm.id > 0 ? "تحديث بيانات الشريك" : "تسجيل وإضافة الشريك"}
              </button>
            </form>
          </div>

          {/* Directory Grid */}
          <div className="lg:col-span-12 xl:col-span-7 space-y-4">
            <h4 className="text-xs font-extrabold text-slate-950 flex items-center gap-1.5 border-b pb-2">
              <Scale size={14} className="text-slate-700" />
              <span>دليل الشركاء الحالي ونسب المحاصصة الحسابية ({partners.length})</span>
            </h4>

            {partnersLoading ? (
              <div className="p-8 text-center text-[#222] bg-slate-50 rounded-2xl border border-slate-150 animate-pulse font-extrabold text-xs">
                جاري جلب سجل الشركاء الدائم من لقاعدة البيانات...
              </div>
            ) : partners.length === 0 ? (
              <div className="p-12 text-center text-slate-500 bg-slate-50 rounded-2xl border border-dashed border-slate-300 text-xs font-bold">
                لا يوجد أي شركاء مسجلين حالياً كشركاء ثابتين في إعدادات النظام. يمكنك إضافتهم عبر النموذج الجانبي.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-h-80 overflow-y-auto pr-1">
                {partners.map((p) => (
                  <div key={p.id} className="bg-white rounded-2xl border border-slate-200 p-4 relative flex flex-col justify-between hover:border-slate-350 transition-all shadow-xs">
                    <div className="text-right space-y-2">
                      <div className="flex justify-between items-center">
                        <span className="text-xs font-black text-slate-950">{p.name}</span>
                        <span className="text-[9px] font-black bg-slate-100 text-slate-700 px-2 py-0.5 rounded-full font-mono">ID: {p.id}</span>
                      </div>
                      
                      <div className="grid grid-cols-2 gap-2 text-[10px] bg-slate-50 p-2.5 rounded-xl border border-slate-150">
                        <div className="text-right">
                          <span className="block text-[8px] text-[#222] font-black">أرباح ثابتة</span>
                          <span className="font-extrabold text-red-600 font-mono">{p.fixed_profit_percentage}%</span>
                        </div>
                        <div className="text-right border-r pr-2 border-slate-200">
                          <span className="block text-[8px] text-[#222] font-black">نسبة مشتريات</span>
                          <span className="font-extrabold text-green-600 font-mono">{p.purchase_percentage}%</span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 pt-2.5 border-t border-slate-100 flex justify-end gap-2">
                      <button
                        onClick={() => {
                          setPartnerForm({ ...p });
                          setPartnersError("");
                          setPartnersSuccess("");
                        }}
                        className="p-1.5 hover:bg-slate-100 hover:text-slate-650 rounded-lg text-slate-500 transition-all cursor-pointer"
                        title="تعديل الشريك"
                      >
                        <Edit size={14} />
                      </button>
                      <button
                        onClick={() => handleDeletePartner(p.id)}
                        className="p-1.5 hover:bg-red-50 hover:text-red-600 rounded-lg text-slate-500 transition-all cursor-pointer"
                        title="إزالة الشريك"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Decorative Tips Panel */}
      <div className="bg-slate-950 rounded-3xl p-5 border border-slate-800 text-white flex items-center gap-4 relative overflow-hidden" id="settings-premium-tip">
        <div className="absolute left-0 top-0 translate-x-5 -translate-y-5 opacity-5 pointer-events-none">
          <Sparkles size={110} />
        </div>
        <div className="w-10 h-10 bg-slate-800 text-white rounded-xl flex items-center justify-center shrink-0">
          <Store size={20} />
        </div>
        <div className="space-y-0.5 text-right flex-1">
          <h4 className="text-xs font-black text-slate-100">نظام الرقابة اللامركزي نشط</h4>
          <p className="text-[10px] text-slate-400">
            أي تغيير يطرأ على الهوية أو الضريبة هنا يتم تعميمه على كافة أجهزة الكاشير والمخازن المتصلة بالنظام فوراً بعد الحفظ بشكل متوازي لمنع حدوث فروقات حسابية بين الورديات.
          </p>
        </div>
      </div>
    </div>
  );
}
