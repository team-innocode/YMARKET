import React, { useEffect, useState } from "react";
import {
  BarChart3,
  Calendar,
  Search,
  Filter,
  Download,
  Printer,
  TrendingUp,
  TrendingDown,
  DollarSign,
  AlertTriangle,
  Receipt,
  FileSpreadsheet,
  CheckCircle,
  Package,
  Plus,
  Trash2,
  Edit,
  Users,
  Settings,
  X,
  CreditCard,
  Percent,
  TrendingUp as TrendingUpIcon,
  Check
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { User } from "../types";

interface ReportsProps {
  currentUser?: User | null;
}

interface Partner {
  id: number;
  name: string;
  fixed_profit_percentage: number;
  purchase_percentage: number;
}

interface Expense {
  id: number;
  title: string;
  amount: number;
  date: string;
  category: string;
  notes: string;
}

export default function Reports({ currentUser }: ReportsProps = {}) {
  const [activeTab, setActiveTab] = useState<"financial_status" | "partners_ledger" | "expenses_manager">("financial_status");
  const [reportType, setReportType] = useState<"all" | "sales" | "purchases" | "profit" | "stock" | "expenses">("all");

  const canViewReports = currentUser?.role === "admin" || currentUser?.permissions?.includes("reports");

  if (!canViewReports) {
    return (
      <div className="flex-1 p-6 flex flex-col items-center justify-center text-right font-sans select-none" id="reports-unauthorized" style={{ direction: "rtl" }}>
        <div className="bg-white p-8 rounded-3xl border border-slate-200 text-center max-w-md space-y-4 shadow-sm">
          <div className="w-12 h-12 bg-red-50 text-red-600 rounded-full flex items-center justify-center mx-auto shadow-sm">
            <AlertTriangle className="text-red-700" size={24} />
          </div>
          <h3 className="text-base font-black text-slate-900 font-extrabold">صلاحية غير كافية للدخول</h3>
          <p className="text-xs text-slate-500 leading-relaxed font-semibold">
            عذراً، صلاحيات المستخدم الحالي لا تسمح بالاطلاع على التقارير المالية التفصيلية أو موازنات الأرباح والخسائر والشركاء لتأمين البيانات المالية للمتجر.
          </p>
        </div>
      </div>
    );
  }
  
  // Date states
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [data, setData] = useState<any>(null);

  // Partners & Expenses CRUD states
  const [partners, setPartners] = useState<Partner[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  
  // Partner Form State
  const [showPartnerModal, setShowPartnerModal] = useState(false);
  const [partnerForm, setPartnerForm] = useState({ id: 0, name: "", fixed_profit_percentage: 0, purchase_percentage: 0 });
  const [partnerError, setPartnerError] = useState("");

  // Expenses Form State
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [expenseForm, setExpenseForm] = useState({ id: 0, title: "", amount: 0, date: "", category: "صيانة", notes: "" });
  const [expenseError, setExpenseError] = useState("");

  // Cashier Commission State
  const [cashierCommPercent, setCashierCommPercent] = useState<number>(0); // as percentage of net profit
  const [cashierPayingPartners, setCashierPayingPartners] = useState<number[]>([]); // list of partner IDs paying it

  // Print Thermal Report states
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [printScope, setPrintScope] = useState<{ type: "system" | "partner"; partnerId?: number }>({ type: "system" });
  const [isSavingImage, setIsSavingImage] = useState(false);
  const [imageSavedStatus, setImageSavedStatus] = useState("");

  // Set default current month dates
  useEffect(() => {
    const today = new Date();
    const formattedToday = today.toISOString().split("T")[0];
    
    const startObj = new Date(today.getFullYear(), today.getMonth(), 1);
    const formattedStart = startObj.toISOString().split("T")[0];

    setStartDate(formattedStart);
    setEndDate(formattedToday);
    
    // Default form date
    setExpenseForm(prev => ({ ...prev, date: formattedToday }));
  }, []);

  const fetchReport = async () => {
    if (!startDate || !endDate) return;
    setLoading(true);
    setError("");
    try {
      const url = `/api/reports?reportType=${reportType}&startDate=${startDate}&endDate=${endDate}`;
      const response = await fetch(url);
      if (!response.ok) throw new Error("فشل الخادم في تجميع التقارير والبيانات الحسابية.");
      const resData = await response.json();
      setData(resData);
      
      if (resData.partners) {
        setPartners(resData.partners);
        // Default paying list to all partners if empty
        if (cashierPayingPartners.length === 0) {
          setCashierPayingPartners(resData.partners.map((p: any) => p.id));
        }
      }
      if (resData.expenses) {
        setExpenses(resData.expenses);
      }
    } catch (err: any) {
      setError(err.message || "حدث خطأ غير متوقع.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (startDate && endDate) {
      fetchReport();
    }
  }, [reportType, startDate, endDate]);

  // Set preset ranges
  const setPreset = (type: "today" | "month" | "year") => {
    const today = new Date();
    const formattedToday = today.toISOString().split("T")[0];

    if (type === "today") {
      setStartDate(formattedToday);
      setEndDate(formattedToday);
    } else if (type === "month") {
      const startObj = new Date(today.getFullYear(), today.getMonth(), 1);
      setStartDate(startObj.toISOString().split("T")[0]);
      setEndDate(formattedToday);
    } else if (type === "year") {
      const startObj = new Date(today.getFullYear(), 0, 1);
      setStartDate(startObj.toISOString().split("T")[0]);
      setEndDate(formattedToday);
    }
  };

  // Export to CSV
  const exportToCSV = () => {
    if (!data) return;
    let csvContent = "\uFEFF"; // UTF-8 byte order mark for Arabic in Excel
    
    if (reportType === "stock") {
      csvContent += "الباركود,اسم الصنف,سعر الشراء,سعر البيع قطاعي,الكمية الحالية,الوحدة\n";
      data.inventoryStatus.forEach((it: any) => {
        csvContent += `"${it.barcode}","${it.name}",${it.purchase_price},${it.retail_price},${it.quantity},"${it.unit}"\n`;
      });
    } else if (reportType === "expenses") {
      csvContent += "البند,المبلغ,التاريخ,التصنيف,الملاحظات\n";
      expenses.forEach((ex: any) => {
        csvContent += `"${ex.title}",${ex.amount},"${ex.date}","${ex.category}","${ex.notes || ""}"\n`;
      });
    } else {
      csvContent += "رقم الفاتورة,التاريخ,الجهة,النوع,الإجمالي الجزئي,الضريبة,الخصم,الصافي النهائي,المدفوع\n";
      data.invoices.forEach((inv: any) => {
        const typeAr = inv.type === "sales" ? "مبيعات" : "مشتريات";
        csvContent += `"${inv.invoice_number}","${inv.date}","${inv.customer_supplier_name}","${typeAr}",${inv.subtotal},${inv.tax},${inv.discount},${inv.total},${inv.paid}\n`;
      });
    }

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `تقرير_سوبرماركت_${reportType}_${startDate}_إلى_${endDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Partners CRUD operations
  const handleSavePartner = async (e: React.FormEvent) => {
    e.preventDefault();
    setPartnerError("");
    const isEdit = partnerForm.id > 0;
    const url = isEdit ? `/api/partners/${partnerForm.id}` : "/api/partners";
    const method = isEdit ? "PUT" : "POST";

    try {
      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...partnerForm,
          logCreator: localStorage.getItem("supermarket_user_name") || "مسؤول المتجر"
        })
      });
      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errData.error || "فشل حفظ بيانات الشريك.");
      }
      setShowPartnerModal(false);
      setPartnerForm({ id: 0, name: "", fixed_profit_percentage: 0, purchase_percentage: 0 });
      fetchReport();
    } catch (err: any) {
      setPartnerError(err.message);
    }
  };

  const handleDeletePartner = async (id: number) => {
    if (!window.confirm("هل أنت متأكد من رغبتك في إقصاء هذا الشريك؟ لن تضيع البيانات الحسابية ولكن لن يتم احتسابه مستقبلاً.")) return;
    try {
      const response = await fetch(`/api/partners/${id}?logCreator=${encodeURIComponent(localStorage.getItem("supermarket_user_name") || "مسؤول المتجر")}`, {
        method: "DELETE"
      });
      if (!response.ok) throw new Error("فشل إقصاء الشريك.");
      fetchReport();
    } catch (err: any) {
      alert(err.message);
    }
  };

  // Expenses CRUD operations
  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    setExpenseError("");
    const isEdit = expenseForm.id > 0;
    const url = isEdit ? `/api/expenses/${expenseForm.id}` : "/api/expenses";
    const method = isEdit ? "PUT" : "POST";

    try {
      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...expenseForm,
          logCreator: localStorage.getItem("supermarket_user_name") || "مسؤول المتجر"
        })
      });
      if (!response.ok) throw new Error("فشل تسجيل قيد المصروفات.");
      setShowExpenseModal(false);
      setExpenseForm({ id: 0, title: "", amount: 0, date: new Date().toISOString().split("T")[0], category: "صيانة", notes: "" });
      fetchReport();
    } catch (err: any) {
      setExpenseError(err.message);
    }
  };

  const handleDeleteExpense = async (id: number) => {
    if (!window.confirm("هل أنت متأكد من حذف قيد المصروف هذا نهائيًا من السجل؟")) return;
    try {
      const response = await fetch(`/api/expenses/${id}?logCreator=${encodeURIComponent(localStorage.getItem("supermarket_user_name") || "مسؤول المتجر")}`, {
        method: "DELETE"
      });
      if (!response.ok) throw new Error("فشل حذف قيد المصروف.");
      fetchReport();
    } catch (err: any) {
      alert(err.message);
    }
  };

  // General statistics calculations
  const totalSales = data?.invoices?.filter((i: any) => i.type === "sales" && i.status !== "returned").reduce((add: number, i: any) => add + i.total, 0) || 0;
  const totalPurchases = data?.invoices?.filter((i: any) => i.type === "purchases" && i.status !== "returned").reduce((add: number, i: any) => add + i.total, 0) || 0;
  
  // Cost of items sold
  const totalCostOfSales = data?.invoiceItems?.filter((ii: any) => ii.type === "sales").reduce((add: number, ii: any) => add + (ii.cost_price * ii.quantity), 0) || 0;
  const totalSalesRevenue = data?.invoiceItems?.filter((ii: any) => ii.type === "sales").reduce((add: number, ii: any) => add + ii.total, 0) || 0;
  
  // Operational Expenses sum
  const totalExpensesSum = expenses?.reduce((add, ex) => add + Number(ex.amount), 0) || 0;
  
  // Calculations
  const grossProfit = totalSalesRevenue - totalCostOfSales; // (بيع - تكلفة)
  const netProfit = grossProfit - totalExpensesSum;

  // Cashier Profit calculation
  const cashierCommissionAmount = netProfit > 0 ? (netProfit * cashierCommPercent) / 100 : 0;
  const netProfitAfterCashier = netProfit - cashierCommissionAmount;

  // Partner calculations structure
  const partnersShares = partners.map(partner => {
    // 1. Portion of purchase invoices
    const purchaseShare = (totalPurchases * partner.purchase_percentage) / 100;
    
    // 2. Portion of net profit
    const netProfitShare = netProfitAfterCashier > 0 ? (netProfitAfterCashier * partner.fixed_profit_percentage) / 100 : 0;
    
    // 3. Deduction of Cashier Commission (if this partner is selected to pay)
    const paysCashier = cashierPayingPartners.includes(partner.id);
    let cashierDeductionShare = 0;
    if (paysCashier && cashierCommissionAmount > 0) {
      const totalPayingWeights = partners
        .filter(p => cashierPayingPartners.includes(p.id))
        .reduce((sum, p) => sum + p.fixed_profit_percentage, 0);

      if (totalPayingWeights > 0) {
        cashierDeductionShare = (cashierCommissionAmount * partner.fixed_profit_percentage) / totalPayingWeights;
      }
    }

    const totalIncome = netProfitShare + purchaseShare;
    const finalPayout = totalIncome - cashierDeductionShare;

    return {
      ...partner,
      purchaseShare,
      netProfitShare,
      cashierDeductionShare,
      totalIncome,
      finalPayout
    };
  });

  const totalPartnersPayout = partnersShares.reduce((add, p) => add + p.finalPayout, 0);
  const remainingStoreSurplus = netProfitAfterCashier - partnersShares.reduce((add, p) => add + p.netProfitShare, 0);

  // Generate Receipt image automatically
  const generateThermalReceiptImage = async () => {
    const node = document.getElementById("reports-80mm-thermal-area");
    if (!node) return;
    setIsSavingImage(true);
    setImageSavedStatus("جاري تحويل وتجهيز وطباعة نسخة كربونية (80mm) ونقلها للمشروع...");
    try {
      const { toPng } = await import("html-to-image");
      const dataUrl = await toPng(node, {
        backgroundColor: "#ffffff",
        style: {
          transform: "scale(1)",
          transformOrigin: "top right"
        }
      });
      const res = await fetch("/api/reports/save-image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: dataUrl })
      });
      if (res.ok) {
        setImageSavedStatus("تم توليد وحفظ الكشف الحراري (PNG) بالدليل الموحد للمشروع بنجاح (/public/last_report.png).");
      } else {
        throw new Error("خطأ من خادم الحسابات.");
      }
    } catch (err: any) {
      console.error("Save image err", err);
      setImageSavedStatus("فشل توليد الصورة البرمجية ولكن يمكنك الطباعة يدويًا.");
    } finally {
      setIsSavingImage(false);
    }
  };

  useEffect(() => {
    if (showPrintModal) {
      const timer = setTimeout(() => {
        generateThermalReceiptImage();
      }, 800);
      return () => clearTimeout(timer);
    }
  }, [showPrintModal, printScope]);

  return (
    <div className="flex-1 p-6 overflow-y-auto space-y-6 font-sans select-none" id="reports-module" style={{ direction: "rtl" }}>
      
      {/* Header section with print and export tools */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white p-6 rounded-3xl border border-gray-100 shadow-sm no-print">
        <div className="text-right">
          <h2 className="text-xl font-extrabold text-slate-950 flex items-center gap-2.5">
            <BarChart3 className="text-slate-950" size={24} />
            <span>نظام الحسابات التحليلي وإدارة الشركاء المتقدم</span>
          </h2>
          <p className="text-xs text-slate-900 font-extrabold mt-1">
            إدارة متكاملة للأرباح، المصروفات التشغيلية، ومستحقات الشركاء بالتفصيل مع تصدير فواتير حرارية 80mm
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {data && (
            <>
              <button
                id="btn-trigger-print-80mm"
                onClick={() => {
                  setPrintScope({ type: "system" });
                  setShowPrintModal(true);
                }}
                className="flex items-center gap-2 bg-slate-100 hover:bg-slate-200 border border-slate-200 p-2.5 rounded-xl text-xs font-black text-slate-800 cursor-pointer transition-all"
                title="طباعة كشف حساب المجمع 80mm"
              >
                <Printer size={15} />
                <span>طباعة تقرير ككاشير 80mm</span>
              </button>
              <button
                id="btn-export-csv"
                onClick={exportToCSV}
                className="flex items-center gap-2 bg-slate-50 hover:bg-slate-100 border border-slate-100 p-2.5 rounded-xl text-xs font-bold text-gray-700 cursor-pointer transition-all"
                title="تصدير Excel CSV"
              >
                <FileSpreadsheet size={15} className="text-green-700" />
                <span>تصدير Excel</span>
              </button>
              <button
                id="btn-print-reports"
                onClick={() => window.print()}
                className="flex items-center gap-2 bg-slate-950 hover:bg-black text-white font-bold py-2.5 px-4 rounded-xl text-xs transition-all shadow-sm cursor-pointer"
                title="طباعة عامة"
              >
                <Printer size={15} />
                <span>طباعة PDF شاملة</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Primary Navigation Tabs */}
      <div className="flex border-b border-gray-200 gap-1.5 no-print overflow-x-auto whitespace-nowrap scrollbar-none pb-1" id="reports-tab-navigation">
        <button
          onClick={() => setActiveTab("financial_status")}
          className={`px-5 py-3 text-xs font-extrabold rounded-t-2xl transition-all border-b-2 flex items-center gap-2 cursor-pointer shrink-0 ${
            activeTab === "financial_status" 
              ? "border-slate-950 text-slate-950 bg-white shadow-xs font-black" 
              : "border-transparent text-[#222] hover:text-gray-700 hover:bg-slate-50"
          }`}
        >
          <BarChart3 size={15} />
          <span>التقارير والمؤشرات المالية للأرباح</span>
        </button>
        <button
          onClick={() => setActiveTab("partners_ledger")}
          className={`px-5 py-3 text-xs font-extrabold rounded-t-2xl transition-all border-b-2 flex items-center gap-2 cursor-pointer shrink-0 ${
            activeTab === "partners_ledger" 
              ? "border-slate-950 text-slate-950 bg-white shadow-xs font-black" 
              : "border-transparent text-[#222] hover:text-gray-700 hover:bg-slate-50"
          }`}
        >
          <Users size={15} />
          <span>كشف حساب الشركاء ونسب المشتريات</span>
        </button>
        <button
          onClick={() => setActiveTab("expenses_manager")}
          className={`px-5 py-3 text-xs font-extrabold rounded-t-2xl transition-all border-b-2 flex items-center gap-2 cursor-pointer shrink-0 ${
            activeTab === "expenses_manager" 
              ? "border-slate-950 text-slate-950 bg-white shadow-xs font-black" 
              : "border-transparent text-[#222] hover:text-gray-700 hover:bg-slate-50"
          }`}
        >
          <CreditCard size={15} />
          <span>المصاريف التشغيلية والتأسيسية</span>
        </button>
      </div>

      {/* Date Filters Row - Always visible for reports */}
      <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm grid grid-cols-1 lg:grid-cols-12 gap-4 items-end no-print" id="reports-filters-toolbar">
        {/* Presets */}
        <div className="lg:col-span-4 grid grid-cols-3 gap-1.5">
          <button
            onClick={() => setPreset("today")}
            className="bg-slate-50 hover:bg-slate-100 text-[11px] font-bold text-[#222] py-2.5 px-2 rounded-xl border border-slate-100/50 transition-all cursor-pointer"
          >
            حساب اليوم
          </button>
          <button
            onClick={() => setPreset("month")}
            className="bg-slate-50 hover:bg-slate-100 text-[11px] font-bold text-[#222] py-2.5 px-2 rounded-xl border border-slate-100/50 transition-all cursor-pointer"
          >
            الشهر المالي
          </button>
          <button
            onClick={() => setPreset("year")}
            className="bg-slate-50 hover:bg-slate-100 text-[11px] font-bold text-[#222] py-2.5 px-2 rounded-xl border border-slate-100/50 transition-all cursor-pointer"
          >
            العام بالكامل
          </button>
        </div>

        {/* Custom date range inputs */}
        <div className="lg:col-span-5 grid grid-cols-2 gap-3 text-right">
          <div>
            <label className="block text-[10px] font-bold text-[#222] mb-1 leading-none">تاريخ الابتداء</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full bg-slate-50 border border-slate-100 rounded-xl px-3 py-2 text-right text-xs"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-gray-450 mb-1 leading-none">تاريخ الانتهاء</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full bg-slate-50 border border-slate-100 rounded-xl px-3 py-2 text-right text-xs"
            />
          </div>
        </div>

        {/* Financial reports selectors */}
        <div className="lg:col-span-3 text-right">
          <label className="block text-[10px] font-bold text-[#222] mb-1 leading-none">تصفية نوع المستندات</label>
          <select
            value={reportType}
            onChange={(e: any) => setReportType(e.target.value)}
            className="w-full bg-slate-50 border border-slate-100 rounded-xl p-2.5 px-3 text-right text-xs font-bold cursor-pointer"
          >
            <option value="all">كشف الفواتير الشامل (مبيع ومشتريات)</option>
            <option value="sales">فواتير حركة المبيعات والعملاء</option>
            <option value="purchases">فواتير الواردات من الموردين</option>
            <option value="profit">تحليل وربحية المنتجات والمخزن</option>
            <option value="stock">رصيد المخزون وقيم السيولة الحالية</option>
            <option value="expenses">المصاريف المقيدة فقط بالفترة</option>
          </select>
        </div>
      </div>

      {loading || !data ? (
        <div className="p-16 text-center text-slate-500 font-bold bg-white rounded-3xl border animate-pulse">
          جاري تلخيص وحساب السجلات المالية وحسابات الشركاء وتدقيق موازنة المصاريف...
        </div>
      ) : error ? (
        <div className="p-4 bg-red-50 text-red-700 text-xs font-extrabold rounded-2xl border border-red-100 text-right">
          📌 حدث خطأ: {error}
        </div>
      ) : (
        <AnimatePresence mode="wait">
          
          {/* TAB 1: Financial Status & Performance */}
          {activeTab === "financial_status" && (
            <motion.div
              key="financial_status"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-6"
            >
              {/* Financial Dashboard Highlights */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {/* 1. Sales banner */}
                <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-xs text-right hover:shadow-md transition-all">
                  <div className="flex justify-between items-center">
                    <span className="text-[10px] font-extrabold text-slate-800">حجم مبيعات الفترة</span>
                    <div className="w-8 h-8 rounded-lg bg-slate-50 text-slate-700 flex items-center justify-center">
                      <TrendingUp size={16} />
                    </div>
                  </div>
                  <h4 className="text-lg font-black text-slate-950 mt-2">{(totalSales).toFixed(2)} ج.م</h4>
                  <p className="text-[9px] text-slate-900 font-extrabold mt-1">تداول {data?.invoices?.filter((i: any) => i.type === "sales").length || 0} عملية بيع ناجحة</p>
                </div>

                {/* 2. Purchases */}
                <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-xs text-right hover:shadow-md transition-all">
                  <div className="flex justify-between items-center">
                    <span className="text-[10px] font-extrabold text-slate-800">فواتير مشتريات وتوريد بضاعة</span>
                    <div className="w-8 h-8 rounded-lg bg-slate-50 text-slate-600 flex items-center justify-center">
                      <TrendingDown size={16} />
                    </div>
                  </div>
                  <h4 className="text-lg font-black text-slate-950 mt-2">{(totalPurchases).toFixed(2)} ج.m</h4>
                  <p className="text-[9px] text-slate-900 font-extrabold mt-1">تكاليف توريدات الموردين المسجلة</p>
                </div>

                {/* 3. Expenses */}
                <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-xs text-right hover:shadow-md transition-all">
                  <div className="flex justify-between items-center">
                    <span className="text-[10px] font-extrabold text-slate-800">المصاريف التشغيلية الرأسمالية</span>
                    <div className="w-8 h-8 rounded-lg bg-red-50 text-red-600 flex items-center justify-center">
                      <CreditCard size={16} />
                    </div>
                  </div>
                  <h4 className="text-lg font-black text-[#b07070] mt-2">{(totalExpensesSum).toFixed(2)} ج.م</h4>
                  <p className="text-[9px] text-slate-900 font-extrabold mt-1">تأسيس وصيانة وتشغيل فوري في هذه الفترة</p>
                </div>

                {/* 4. Net Profits */}
                <div className="bg-slate-950 p-5 rounded-2xl text-white shadow-xs text-right hover:shadow-lg transition-all relative overflow-hidden">
                  <div className="absolute right-0 bottom-0 translate-x-4 translate-y-4 opacity-5 pointer-events-none">
                    <DollarSign size={120} />
                  </div>
                  <div className="flex justify-between items-center relative z-10">
                    <span className="text-[10px] font-bold text-slate-400">الربح الصافي الفعلي</span>
                    <div className="w-8 h-8 rounded-lg bg-slate-800 text-slate-400 flex items-center justify-center">
                      <DollarSign size={16} />
                    </div>
                  </div>
                  <h4 className={`text-lg font-black mt-2 ${netProfit >= 0 ? "text-[#739e73]" : "text-[#b07070]"}`}>
                    {(netProfit).toFixed(2)} ج.م
                  </h4>
                  <p className="text-[9px] text-slate-400 mt-1">الربح الصافي = (المبيعات - التكلفة) - التشغيلي</p>
                </div>
              </div>

              {/* Partners Calculations Recap Card */}
              {partners.length > 0 && (
                <div className="bg-slate-50 p-6 rounded-3xl border border-slate-200/60 grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-8 space-y-4 text-right">
                    <h3 className="text-xs font-black text-slate-900 flex items-center gap-2">
                      <Users size={16} />
                      <span>تدقيق توزيع مستحقات الشركاء وخصومات تداول الكاشير بالفترة</span>
                    </h3>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      هذا السجل يظهر احتساب نسب الشركاء تلقائياً من الربح الصافي الفعلي بعد خصم المصروفات التشغيلية. كما يشتمل على حصصهم من تداول فواتير مشتريات التوريد المخططة.
                    </p>

                    {/* Partners table summary */}
                    <div className="bg-white rounded-2xl border overflow-x-auto scrollbar-none">
                      <table className="w-full text-[11px] text-right min-w-[500px]">
                        <thead>
                          <tr className="bg-slate-100/65 font-bold border-b text-slate-700">
                            <th className="py-2 px-3">اسم الشريك</th>
                            <th className="py-2 px-3 text-center">حصة الربح الصافي ({cashierCommPercent > 0 ? "بعد اقتطاع الكاشير" : "ثابتة"})</th>
                            <th className="py-2 px-3 text-center">حصة المشتريات</th>
                            <th className="py-2 px-3 text-left">صافي المستحق النهائي</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y text-slate-600">
                          {partnersShares.map(p => (
                            <tr key={p.id} className="hover:bg-slate-50">
                              <td className="py-2.5 px-3 font-bold">{p.name}</td>
                              <td className="py-2.5 px-3 text-center">
                                {p.netProfitShare.toFixed(2)} ج.م
                                <span className="text-[9px] text-[#222] font-bold block">({p.fixed_profit_percentage}%)</span>
                              </td>
                              <td className="py-2.5 px-3 text-center">
                                {p.purchaseShare.toFixed(2)} ج.م
                                <span className="text-[9px] text-[#222] font-bold block">({p.purchase_percentage}%)</span>
                              </td>
                              <td className="py-2.5 px-3 text-left font-black text-slate-900">{p.finalPayout.toFixed(2)} ج.م</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Cashier Share Calculator Form inside Reports */}
                  <div className="lg:col-span-4 bg-white p-5 rounded-2xl border border-slate-250 text-right space-y-4">
                    <div className="border-b pb-3 mb-2">
                       <h4 className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                        <Percent size={14} className="text-slate-600" />
                        <span>احتساب عمولة الكاشير ومصدر خصمها</span>
                      </h4>
                      <p className="text-[10px] text-[#222] font-semibold mt-1">تحديد مكافأة الكاشير من صافي ربح تداولات السوبرماركت</p>
                    </div>

                    <div className="space-y-3">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 mb-1">نسبة الكاشير من صافي الربح</label>
                        <div className="relative">
                          <input
                            type="number"
                            min="0"
                            max="100"
                            value={cashierCommPercent}
                            onChange={(e) => setCashierCommPercent(Math.max(0, parseFloat(e.target.value) || 0))}
                            placeholder="مثال: 5"
                            className="w-full bg-slate-50 border rounded-xl py-2 px-3 pl-8 text-right text-xs font-bold focus:ring-1 focus:ring-slate-900"
                          />
                          <div className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-500 font-bold text-xs">%</div>
                        </div>
                        <p className="text-[9px] text-[#222] font-extrabold mt-1">القيمة المحتسبة: <span className="font-bold text-slate-800">{cashierCommissionAmount.toFixed(2)} ج.م</span></p>
                      </div>

                      {partners.length > 0 && cashierCommissionAmount > 0 && (
                        <div className="space-y-1.5 pt-1">
                          <label className="block text-[10px] font-bold text-slate-600 mb-1">تحديد الشركاء المنوطين بدعم هذه التكلفة:</label>
                          <div className="space-y-2 bg-slate-50 p-2.5 rounded-xl border">
                            {partners.map(p => {
                              const checked = cashierPayingPartners.includes(p.id);
                              return (
                                <label key={p.id} className="flex items-center gap-2 cursor-pointer text-[10px] font-semibold text-slate-700">
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => {
                                      if (checked) {
                                        setCashierPayingPartners(cashierPayingPartners.filter(id => id !== p.id));
                                      } else {
                                        setCashierPayingPartners([...cashierPayingPartners, p.id]);
                                      }
                                    }}
                                    className="rounded border-gray-300 text-slate-500 font-bold focus:ring-slate-500"
                                  />
                                  <span>{p.name} ({p.fixed_profit_percentage}%)</span>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Core Financial Records Table */}
              <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-6" id="reports-main-data-table-section">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center border-b pb-4 mb-4 gap-3 text-right">
                  <div>
                    <h3 className="font-extrabold text-sm text-slate-900">كشف السجلات والوثائق التفصيلية بالميزانية</h3>
                    <p className="text-[10px] text-[#222] font-semibold">سجل مفصل للعمليات التي خضعت للتصفية أعلاه</p>
                  </div>
                </div>

                {reportType === "stock" ? (
                  <div className="overflow-x-auto scrollbar-none">
                    <table className="w-full text-right text-xs min-w-[800px]">
                      <thead>
                        <tr className="bg-slate-50 border-b font-bold text-gray-700">
                          <th className="py-2.5 px-3">رقم الباركود</th>
                          <th className="py-2.5 px-3">صنف المادة</th>
                          <th className="py-2.5 px-3 text-center">تكلفة الشراء</th>
                          <th className="py-2.5 px-3 text-center">بيع قطاعي</th>
                          <th className="py-2.5 px-3 text-center">الكمية الحالية</th>
                          <th className="py-2.5 px-3 text-left">الوحدة</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y text-gray-600">
                        {data?.inventoryStatus?.map((it: any) => (
                          <tr key={it.id} className="hover:bg-slate-50 transition-all">
                            <td className="py-3 px-3 font-mono text-slate-800 font-semibold">{it.barcode}</td>
                            <td className="py-3 px-3 font-bold text-slate-900">{it.name}</td>
                            <td className="py-3 px-3 text-center">{it.purchase_price.toFixed(2)} ج.م</td>
                            <td className="py-3 px-3 text-center font-bold text-slate-800">{it.retail_price.toFixed(2)} ج.م</td>
                            <td className={`py-3 px-3 text-center font-black ${it.quantity <= it.low_stock_limit ? "text-[#b07070] bg-red-50" : "text-[#739e73]"}`}>
                              {it.quantity}
                            </td>
                            <td className="py-3 px-3 text-left text-gray-405">{it.unit}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : reportType === "expenses" ? (
                  <div className="overflow-x-auto scrollbar-none">
                    <table className="w-full text-right text-xs min-w-[800px]">
                      <thead>
                        <tr className="bg-slate-50 border-b font-bold text-gray-700">
                          <th className="py-2.5 px-3">بند المصروف</th>
                          <th className="py-2.5 px-3 text-center">المبلغ</th>
                          <th className="py-2.5 px-3 text-center">التاريخ واليوم</th>
                          <th className="py-2.5 px-3 text-center">تصنيف المصروف</th>
                          <th className="py-2.5 px-3 text-left">الملاحظات</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y text-gray-600">
                        {expenses.length > 0 ? (
                          expenses.map((ex: any) => (
                            <tr key={ex.id} className="hover:bg-slate-50 transition-all">
                              <td className="py-3 px-3 font-bold text-slate-900">{ex.title}</td>
                              <td className="py-3 px-3 text-center font-black text-[#b07070]">-{ex.amount.toFixed(2)} ج.م</td>
                              <td className="py-3 px-3 text-center font-mono">{ex.date}</td>
                              <td className="py-3 px-3 text-center">
                                <span className="bg-slate-100 text-slate-800 font-bold px-2.5 py-0.5 rounded-full text-[10px]">
                                  {ex.category}
                                </span>
                              </td>
                              <td className="py-3 px-3 text-left truncate max-w-[200px] text-[#222] font-semibold">{ex.notes || "لا يوجد"}</td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td colSpan={5} className="py-12 text-center text-[#222] font-bold">لا يوجد مصاريف تشغيلية مقيدة ضمن التواريخ المحددة.</td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="overflow-x-auto font-sans scrollbar-none">
                    <table className="w-full text-right text-xs min-w-[800px]">
                      <thead>
                        <tr className="bg-slate-50 border-b font-bold text-gray-700">
                          <th className="py-2.5 px-3">رقم الفاتورة</th>
                          <th className="py-2.5 px-3 text-center">صاحب الحركة / المورد</th>
                          <th className="py-2.5 px-3 text-center">التاريخ واليوم</th>
                          <th className="py-2.5 px-3 text-center">التوع</th>
                          <th className="py-2.5 px-3 text-center">الخصوم والتنزيل</th>
                          <th className="py-2.5 px-3 text-center">المصدر المالي</th>
                          <th className="py-2.5 px-3 text-left">الصافي الكلي</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y text-gray-600">
                        {data?.invoices && data?.invoices.length > 0 ? (
                          data?.invoices.map((inv: any) => (
                            <tr key={inv.id} className="hover:bg-slate-50 transition-all">
                              <td className="py-3 px-3 font-semibold font-mono text-slate-900">{inv.invoice_number}</td>
                              <td className="py-3 px-3 text-center font-bold">{inv.customer_supplier_name}</td>
                              <td className="py-3 px-3 text-center font-mono">{inv.date}</td>
                              <td className="py-3 px-3 text-center">
                                <span className={`px-2 py-0.5 rounded-lg text-[9px] font-extrabold ${inv.type === "sales" ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-800"}`}>
                                  {inv.type === "sales" ? "مبيعات" : "مشتريات"}
                                </span>
                              </td>
                              <td className="py-3 px-3 text-center text-[#b07070] font-bold">-{inv.discount.toFixed(2)} ج.م</td>
                              <td className="py-3 px-3 text-center font-semibold text-slate-500">
                                {inv.payment_source === "cash_register" ? "درج الكاشير" : "الخزنة العامة"}
                              </td>
                              <td className="py-3 px-3 text-left font-black text-slate-900">{inv.total.toFixed(2)} ج.م</td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td colSpan={7} className="py-12 text-center text-[#222] font-bold">لا يوجد فواتير مقيدة بالفترة المفلترة.</td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {/* TAB 2: Partners Management & Payout calculations */}
          {activeTab === "partners_ledger" && (
            <motion.div
              key="partners_ledger"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-6"
            >
              {/* Management head with partner add trigger */}
              <div className="flex justify-between items-center bg-white p-5 rounded-3xl border border-gray-100 shadow-xs text-right no-print">
                <div>
                  <h3 className="font-extrabold text-sm text-slate-900">سجل الشركاء والنسب المعتمدة</h3>
                  <p className="text-[10px] text-gray-450 mt-1">تحديد نسب الشركاء من مجمل الأرباح وفواتير المشتريات المباشرة</p>
                </div>
                <button
                  id="btn-add-partner-modal"
                  onClick={() => {
                    setPartnerForm({ id: 0, name: "", fixed_profit_percentage: 0, purchase_percentage: 0 });
                    setPartnerError("");
                    setShowPartnerModal(true);
                  }}
                  className="bg-slate-950 hover:bg-black text-white font-extrabold text-xs py-2 px-3.5 rounded-xl flex items-center gap-1.5 cursor-pointer shadow-sm transition-all"
                >
                  <Plus size={14} />
                  <span>إضافة شريك جديد</span>
                </button>
              </div>

              {/* Partners Directory Grid list */}
              {partners.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6" id="partners-list-grid">
                  {partnersShares.map(p => (
                    <div key={p.id} className="bg-white rounded-3xl border border-gray-100 hover:border-slate-200 transition-all p-5 shadow-xs flex flex-col justify-between" id={`partner-card-${p.id}`}>
                      {/* Top Header info */}
                      <div className="text-right space-y-2">
                        <div className="flex justify-between items-start">
                          <span className="bg-sky-50 text-sky-800 text-[10px] font-extrabold px-3 py-1 rounded-full flex items-center gap-1">
                            <Users size={12} />
                            <span>شريك مستثمر</span>
                          </span>
                          <div className="flex gap-1.5 no-print">
                            <button
                              onClick={() => {
                                setPartnerForm({ ...p });
                                setPartnerError("");
                                setShowPartnerModal(true);
                              }}
                              className="p-1.5 bg-slate-50 hover:bg-slate-100 rounded-lg text-slate-500 cursor-pointer"
                            >
                              <Edit size={13} />
                            </button>
                            <button
                              onClick={() => handleDeletePartner(p.id)}
                              className="p-1.5 bg-red-50 hover:bg-red-100 rounded-lg text-red-600 cursor-pointer"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>

                        <h4 className="font-extrabold text-sm text-slate-900 pt-1">{p.name}</h4>
                        <div className="border-b pb-2 flex gap-4 text-[10px] font-black text-[#222]">
                          <span className="flex items-center gap-1"><Percent size={12} className="text-[#222]" /> ربح ثابت: {p.fixed_profit_percentage}%</span>
                          <span className="flex items-center gap-1"><Percent size={12} className="text-[#222]" /> من مشتريات: {p.purchase_percentage}%</span>
                        </div>
                      </div>

                      {/* Financial performance indicators within filtered date */}
                      <div className="mt-4 bg-slate-50 p-3 rounded-2xl border space-y-2 text-right">
                        <div className="flex justify-between items-center text-[10px] font-medium text-slate-500">
                          <span>حصة فواتير المشتريات:</span>
                          <span className="font-extrabold text-slate-800">{p.purchaseShare.toFixed(2)} ج.م</span>
                        </div>
                        <div className="flex justify-between items-center text-[10px] font-medium text-slate-500">
                          <span>حصة صافي الأرباح:</span>
                          <span className="font-extrabold text-slate-800">{p.netProfitShare.toFixed(2)} ج.م</span>
                        </div>
                        {p.cashierDeductionShare > 0 && (
                          <div className="flex justify-between items-center text-[10px] font-medium text-[#b07070]">
                            <span>خصم مساهمة عمولة الكاشير:</span>
                            <span className="font-mono font-bold">-{p.cashierDeductionShare.toFixed(2)} ج.م</span>
                          </div>
                        )}
                        <div className="border-t border-dashed pt-2 flex justify-between items-center text-xs font-black text-slate-950">
                          <span>صافي التحصيل بالفترة:</span>
                          <span className="text-slate-950 font-black">{p.finalPayout.toFixed(2)} ج.م</span>
                        </div>
                      </div>

                      {/* Partner specific thermal printable preview toggle */}
                      <button
                        onClick={() => {
                          setPrintScope({ type: "partner", partnerId: p.id });
                          setShowPrintModal(true);
                        }}
                        className="mt-4 w-full bg-slate-100 hover:bg-slate-200 border text-slate-900 font-extrabold text-[10px] py-2 rounded-xl flex items-center justify-center gap-1 transition-all cursor-pointer no-print"
                      >
                        <Printer size={12} />
                        <span>طباعة إيصال الشريك المالي 80mm</span>
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="bg-white p-16 text-center text-[#222] font-semibold rounded-3xl border text-sm">
                  لا يتواجد شركاء ماليون بقاعدة البيانات حالياً. اضغط على الزر أعلاه لإدراج أول شريك.
                </div>
              )}
            </motion.div>
          )}

          {/* TAB 3: Operational Expenses manager */}
          {activeTab === "expenses_manager" && (
            <motion.div
              key="expenses_manager"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-6"
            >
              {/* Head strip */}
              <div className="flex justify-between items-center bg-white p-5 rounded-3xl border border-gray-100 shadow-xs text-right no-print">
                <div>
                  <h3 className="font-extrabold text-sm text-slate-900">ليدجر المـصروفات والإنفاق الرأسمالي بالمتجر</h3>
                  <p className="text-[10px] text-gray-450 mt-1">تسجيل تكاليف الصيانة، المشتريات التأسيسية، الرواتب، وتجهيز المتجر</p>
                </div>
                <button
                  id="btn-add-expense-modal"
                  onClick={() => {
                    const todayStr = new Date().toISOString().split("T")[0];
                    setExpenseForm({ id: 0, title: "", amount: 0, date: todayStr, category: "صيانة", notes: "" });
                    setExpenseError("");
                    setShowExpenseModal(true);
                  }}
                  className="bg-slate-950 hover:bg-black text-white font-extrabold text-xs py-2 px-3.5 rounded-xl flex items-center gap-1.5 cursor-pointer shadow-sm transition-all"
                >
                  <Plus size={14} />
                  <span>قيد مصروف تشغيلي جديد</span>
                </button>
              </div>

              {/* Detailed Ledger Grid */}
              <div className="bg-white rounded-3xl border border-gray-100 shadow-xs p-6 overflow-hidden">
                <div className="overflow-x-auto scrollbar-none">
                  <table className="w-full text-right text-xs min-w-[800px]">
                    <thead>
                      <tr className="bg-slate-50 border-b font-bold text-gray-700">
                        <th className="py-2.5 px-3">مستند المصروف / العنوان</th>
                        <th className="py-2.5 px-3 text-center">المبلغ المستهلك</th>
                        <th className="py-2.5 px-3 text-center">تاريخ القيد العلمي</th>
                        <th className="py-2.5 px-3 text-center">فئة وتصنيف الإنفاق</th>
                        <th className="py-2.5 px-3 text-right">بيانات الملاحظات</th>
                        <th className="py-2.5 px-3 text-left no-print">إجراءات</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y text-gray-600">
                      {expenses.length > 0 ? (
                        expenses.map((ex) => (
                          <tr key={ex.id} className="hover:bg-slate-50/70 transition-all font-sans">
                            <td className="py-3 px-3 font-bold text-slate-900">{ex.title}</td>
                            <td className="py-3 px-3 text-center font-black text-[#b07070]">-{ex.amount.toFixed(2)} ج.م</td>
                            <td className="py-3 px-3 text-center font-mono">{ex.date}</td>
                            <td className="py-3 px-3 text-center">
                              <span className="bg-slate-100 text-slate-800 font-extrabold px-3 py-0.5 rounded-xl text-[10px]">
                                {ex.category}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-right max-w-[250px] truncate text-[#222] font-semibold">{ex.notes || "لا يوجد ملاحظات إضافية"}</td>
                            <td className="py-3 px-3 text-left no-print">
                              <div className="flex gap-1.5 justify-end">
                                <button
                                  onClick={() => {
                                    setExpenseForm({ ...ex });
                                    setExpenseError("");
                                    setShowExpenseModal(true);
                                  }}
                                  className="p-1.5 bg-slate-50 hover:bg-slate-100 rounded-lg text-slate-500 cursor-pointer"
                                >
                                  <Edit size={13} />
                                </button>
                                <button
                                  onClick={() => handleDeleteExpense(ex.id)}
                                  className="p-1.5 bg-red-50 hover:bg-red-100 rounded-lg text-red-600 cursor-pointer"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={6} className="py-12 text-center text-[#222] font-bold">لا يتواجد بنود مصرفية مسجلة للتواريخ المحددة.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </motion.div>
          )}

        </AnimatePresence>
      )}

      {/* dialog 1: Partner ADD/EDIT form Modal */}
      {showPartnerModal && (
        <div className="fixed inset-0 bg-slate-950/40 backdrop-blur-xs flex justify-center items-center p-4 sm:p-6 z-50 text-right no-print">
          <div className="bg-white rounded-2xl p-5 sm:p-6 w-full max-w-sm border shadow-xl relative max-h-[90vh] overflow-y-auto scrollbar-none">
            <button
              onClick={() => setShowPartnerModal(false)}
              className="absolute top-4 left-4 p-1.5 bg-slate-50 hover:bg-slate-100 rounded-lg text-[#222] hover:text-gray-700 cursor-pointer"
            >
              <X size={15} />
            </button>

            <h3 className="font-extrabold text-sm text-slate-900 border-b pb-3 mb-4">
              {partnerForm.id > 0 ? "تحديث بيانات الشريك الاستثماري" : "تسجيل شريك استثماري جديد"}
            </h3>

            {partnerError && (
              <p className="bg-red-50 text-red-700 border p-2.5 rounded-xl text-[10px] font-bold mb-3">{partnerError}</p>
            )}

            <form onSubmit={handleSavePartner} className="space-y-4 text-xs font-semibold">
              <div>
                <label className="block text-slate-800 font-extrabold mb-1">اسم الشريك التعاقدي بالكامل</label>
                <input
                  type="text"
                  required
                  value={partnerForm.name}
                  onChange={(e) => setPartnerForm({ ...partnerForm, name: e.target.value })}
                  placeholder="مثال: الحاج طارق السويدي"
                  className="w-full bg-slate-50 border rounded-xl py-2 px-3 text-right text-slate-900 font-bold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-800 font-extrabold mb-1">نسبة الأرباح الصافية %</label>
                  <input
                    type="number"
                    required
                    min="0"
                    max="100"
                    step="0.1"
                    value={partnerForm.fixed_profit_percentage || ""}
                    onChange={(e) => setPartnerForm({ ...partnerForm, fixed_profit_percentage: parseFloat(e.target.value) || 0 })}
                    placeholder="مثال: 20"
                    className="w-full bg-slate-50 border rounded-xl py-2 px-3 text-right font-mono text-slate-900 font-bold"
                  />
                </div>
                <div>
                  <label className="block text-slate-800 font-extrabold mb-1">نسبة من المشتريات %</label>
                  <input
                    type="number"
                    required
                    min="0"
                    max="100"
                    step="0.1"
                    value={partnerForm.purchase_percentage || ""}
                    onChange={(e) => setPartnerForm({ ...partnerForm, purchase_percentage: parseFloat(e.target.value) || 0 })}
                    placeholder="مثال: 5"
                    className="w-full bg-slate-50 border rounded-xl py-2 px-3 text-right font-mono text-slate-900 font-bold"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full bg-slate-950 hover:bg-black text-white font-black py-2.5 rounded-xl transition-all shadow-xs cursor-pointer mt-2"
              >
                {partnerForm.id > 0 ? "تحديث وحفظ البيانات الحسابية" : "إدراج الشريك وبدء الدورة المالية"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* dialog 2: Expense ADD/EDIT form Modal */}
      {showExpenseModal && (
        <div className="fixed inset-0 bg-slate-950/40 backdrop-blur-xs flex justify-center items-center p-4 sm:p-6 z-50 text-right no-print">
          <div className="bg-white rounded-2xl p-5 sm:p-6 w-full max-w-sm border shadow-xl relative max-h-[90vh] overflow-y-auto scrollbar-none">
            <button
              onClick={() => setShowExpenseModal(false)}
              className="absolute top-4 left-4 p-1.5 bg-slate-50 hover:bg-slate-100 rounded-lg text-[#222] hover:text-gray-700 cursor-pointer"
            >
              <X size={15} />
            </button>

            <h3 className="font-extrabold text-sm text-slate-900 border-b pb-3 mb-4">
              {expenseForm.id > 0 ? "تحديث وتعديل قيد تشغيلي" : "تسجيل مستند مصروفات تشغيلية"}
            </h3>

            {expenseError && (
              <p className="bg-red-50 text-red-700 border p-2.5 rounded-xl text-[10px] font-bold mb-3">{expenseError}</p>
            )}

            <form onSubmit={handleSaveExpense} className="space-y-4 text-xs font-semibold">
              <div>
                <label className="block text-slate-800 font-extrabold mb-1">اسم بند المصروف بالتفصيل</label>
                <input
                  type="text"
                  required
                  value={expenseForm.title}
                  onChange={(e) => setExpenseForm({ ...expenseForm, title: e.target.value })}
                  placeholder="مثال: بناء منصة تداول خشبية أو صيانة لابتوب"
                  className="w-full bg-slate-50 border rounded-xl py-2 px-3 text-right text-slate-900 font-bold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-800 font-extrabold mb-1">المبلغ (ج.م)</label>
                  <input
                    type="number"
                    required
                    min="0.1"
                    step="0.01"
                    value={expenseForm.amount || ""}
                    onChange={(e) => setExpenseForm({ ...expenseForm, amount: parseFloat(e.target.value) || 0 })}
                    placeholder="0.00"
                    className="w-full bg-slate-50 border rounded-xl py-2 px-3 text-right font-bold text-red-600"
                  />
                </div>
                <div>
                  <label className="block text-slate-800 font-extrabold mb-1">فئة ومجال التكلفة</label>
                  <select
                    value={expenseForm.category}
                    onChange={(e) => setExpenseForm({ ...expenseForm, category: e.target.value })}
                    className="w-full bg-slate-50 border rounded-xl py-2 px-3 text-right font-bold cursor-pointer text-slate-900"
                  >
                    <option value="صيانة">صيانة عامة</option>
                    <option value="شراء جهاز">شراء أجهزة وتوصيلات</option>
                    <option value="بناء">بناء وتطوير المحل</option>
                    <option value="برمجيات ورخص">رخص وبرامج المتجر</option>
                    <option value="كهرباء ومرافق">فواتير طاقة ومرافق</option>
                    <option value="رواتب">رواتب وتأمينات عامة</option>
                    <option value="أخرى">أخرى ومصروفات نثرية</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-slate-800 font-extrabold mb-1">تاريخ الإنفاق الفعلي</label>
                <input
                  type="date"
                  required
                  value={expenseForm.date}
                  onChange={(e) => setExpenseForm({ ...expenseForm, date: e.target.value })}
                  className="w-full bg-slate-50 border rounded-xl py-2 px-3 text-right text-slate-900 font-bold"
                />
              </div>

              <div>
                <label className="block text-slate-800 font-extrabold mb-1">ملاحظات وشهود المعاملة</label>
                <textarea
                  value={expenseForm.notes}
                  onChange={(e) => setExpenseForm({ ...expenseForm, notes: e.target.value })}
                  placeholder="المحل التجاري واسم المهندس أو الفني القائم بالعمل..."
                  rows={2}
                  className="w-full bg-slate-50 border rounded-xl py-2 px-3 text-right text-slate-900 font-semibold"
                />
              </div>

              <button
                type="submit"
                className="w-full bg-slate-950 hover:bg-black text-white font-black py-2.5 rounded-xl transition-all shadow-xs cursor-pointer mt-2"
              >
                {expenseForm.id > 0 ? "حفظ كود التعديل بقاعدة البيانات" : "قيد المعاملة وموازنتها حالاً"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* dialog 3: Advanced Thermal 80mm Multi-purpose Receipt Preview */}
      {showPrintModal && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs flex justify-center items-center p-4 sm:p-6 z-50 overflow-y-auto no-print">
          <div className="bg-white rounded-2xl p-5 sm:p-6 w-full max-w-sm border shadow-xl relative max-h-[90vh] overflow-y-auto scrollbar-none flex flex-col">
            <button
              onClick={() => {
                setShowPrintModal(false);
                setImageSavedStatus("");
              }}
              className="absolute top-4 left-4 p-2 bg-slate-100 hover:bg-slate-200 text-slate-500 rounded-lg cursor-pointer flex items-center justify-center transition-all"
            >
              <X size={15} />
            </button>

            <h3 className="text-xs font-black text-slate-900 text-center mb-1">معاينة التقرير الحراري للورق (80mm)</h3>
            <p className="text-[9px] text-[#222] text-center mb-4 leading-relaxed font-black">توليد تلقائي فوري وتصدير صورة حرة بجودة مثلى لخادم المحاسبة</p>

            {/* Simulated scrollable 80mm space to enable exact screenshot creation */}
            <div className="max-h-[360px] overflow-y-auto border border-dashed rounded-2xl p-2 bg-slate-50 flex justify-center">
              <div
                id="reports-80mm-thermal-area"
                className="bg-white p-4 font-mono text-slate-900 space-y-4 printable-receipt text-right border"
                style={{ direction: "rtl", width: "80mm", minWidth: "80mm", maxWidth: "80mm" }}
              >
                {/* Header info */}
                <div className="text-center space-y-0.5 border-b border-dashed pb-3">
                  <h4 className="font-extrabold text-[11px]">{localStorage.getItem("supermarket_market_name") || "سوبرماركت المدينة المضيئة"}</h4>
                  <p className="text-[8px] text-gray-500">تقرير محاسبي وتدقيق شركاء مبسط</p>
                  <p className="text-[8px] text-[#222] font-semibold">النطاق: من {startDate} إلى {endDate}</p>
                  <p className="text-[8px] text-slate-500 font-bold">تاريخ الطباعة: {new Date().toLocaleString("ar-EG")}</p>
                </div>

                {printScope.type === "system" ? (
                  <>
                    {/* General System summary */}
                    <div className="space-y-1 text-[8px] border-b border-dashed pb-2">
                      <p className="font-bold text-[9px] text-slate-800 text-center mb-1">موازنة ميزانية المجمع والمبيعات</p>
                      <div className="flex justify-between"><span>إجمالي فواتير الصادرات:</span> <span>{totalSales.toFixed(2)} ج.م</span></div>
                      <div className="flex justify-between"><span>تكلفة المبيعات في المخازن:</span> <span>{totalCostOfSales.toFixed(2)} ج.م</span></div>
                      <div className="flex justify-between font-bold text-[#739e73]"><span>مكسب تداول الكاشير:</span> <span>{(totalSales - totalCostOfSales).toFixed(2)} ج.م</span></div>
                      <div className="flex justify-between text-[#b07070]"><span>المصروفات التشغيلية المخصومة:</span> <span>-{totalExpensesSum.toFixed(2)} ج.م</span></div>
                      <div className="border-t border-dashed my-1"></div>
                      <div className={`flex justify-between font-black text-[10px] ${netProfit >= 0 ? "text-[#739e73]" : "text-[#b07070]"}`}><span>صافي ربح المجمع الفعلي:</span> <span>{netProfit.toFixed(2)} ج.م</span></div>
                    </div>

                    {/* Expenses breakdown */}
                    {expenses.length > 0 && (
                      <div className="space-y-1 text-[8px] border-b border-dashed pb-2">
                        <p className="font-bold text-slate-800 mb-1">قائمة المصروفات التفصيلية ({expenses.length}):</p>
                        {expenses.map(ex => (
                          <div key={ex.id} className="flex justify-between font-sans">
                            <span className="truncate max-w-[130px]">{ex.title}</span>
                            <span className="font-bold">-{ex.amount.toFixed(1)} ج.م</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Partners distribution details */}
                    {partnersShares.length > 0 && (
                      <div className="space-y-1 text-[8px] border-b border-dashed pb-2">
                        <p className="font-bold text-slate-800 mb-1 text-center">توزيع صافي الأرباح على الشركاء</p>
                        {partnersShares.map(p => (
                          <div key={p.id} className="space-y-0.5 border-b border-slate-100 last:border-0 pb-1 pt-1">
                            <div className="flex justify-between font-bold">
                              <span>شريك / {p.name}:</span>
                              <span>{p.finalPayout.toFixed(2)} ج.م</span>
                            </div>
                            <div className="flex justify-between text-[7px] text-[#222] font-semibold pr-1">
                              <span>حصة الأرباح ({p.fixed_profit_percentage}%):</span>
                              <span>{p.netProfitShare.toFixed(2)} ج.م</span>
                            </div>
                            <div className="flex justify-between text-[7px] text-[#222] font-semibold pr-1">
                              <span>دعم المشتريات ({p.purchase_percentage}%):</span>
                              <span>{p.purchaseShare.toFixed(2)} ج.m</span>
                            </div>
                            {p.cashierDeductionShare > 0 && (
                              <div className="flex justify-between text-[7px] text-[#b07070] pr-1">
                                <span>صيانة عمولة الكاشير:</span>
                                <span>-{p.cashierDeductionShare.toFixed(2)} ج.م</span>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Cashier Share inside thermal report */}
                    {cashierCommissionAmount > 0 && (
                      <div className="space-y-1 text-[8px] border-b border-dashed pb-2">
                        <div className="flex justify-between font-bold">
                          <span>إجمالي مكافأة الكاشير ({cashierCommPercent}%):</span>
                          <span>{cashierCommissionAmount.toFixed(2)} ج.م</span>
                        </div>
                        <div className="text-[7px] text-[#222] font-semibold">مقسمة على الشركاء المشاركين بالتكلفة بالتناسب المعتمد.</div>
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    {/* Specific Partner single analysis printing */}
                    {(() => {
                      const sp = partnersShares.find(p => p.id === printScope.partnerId);
                      if (!sp) return null;
                      return (
                        <div className="space-y-2.5 text-[8px]">
                          <p className="font-black text-[9px] text-slate-800 text-center border-b pb-1">إيصال المستحقات المالية للشريك التعاقدي</p>
                          <div className="space-y-1">
                            <p><span className="font-bold">اسم الشريك:</span> {sp.name}</p>
                            <p><span className="font-bold">معدل الربح الصافي:</span> {sp.fixed_profit_percentage}%</p>
                            <p><span className="font-bold">معدل تمويل المشتريات:</span> {sp.purchase_percentage}%</p>
                          </div>
                          
                          <div className="border-t border-dashed pt-1.5 space-y-1">
                            <div className="flex justify-between">
                              <span>1. المستحق الثابت من صافي الربح:</span>
                              <span>{sp.netProfitShare.toFixed(2)} ج.م</span>
                            </div>
                            <div className="flex justify-between">
                              <span>2. الحصة المغذاة من تمويل المشتريات:</span>
                              <span>{sp.purchaseShare.toFixed(2)} ج.م</span>
                            </div>
                            {sp.cashierDeductionShare > 0 && (
                              <div className="flex justify-between text-[#b07070] font-bold">
                                <span>3. مساهمة تأمين الكاشير:</span>
                                <span>-{sp.cashierDeductionShare.toFixed(2)} ج.م</span>
                              </div>
                            )}
                            <div className="border-t border-dashed my-1"></div>
                            <div className="flex justify-between font-black text-[10px] text-slate-950 pt-1">
                              <span>إجمالي الصافي المستحق الصرف:</span>
                              <span>{sp.finalPayout.toFixed(2)} ج.م</span>
                            </div>
                          </div>

                          <div className="border-t border-dashed pt-3 text-center space-y-1">
                            <div className="h-10 border border-slate-300 w-36 mx-auto rounded"></div>
                            <p className="text-[7px] text-[#222] font-semibold">توقيع المندوب المالي / الشريك</p>
                          </div>
                        </div>
                      );
                    })()}
                  </>
                )}

                <div className="text-center pt-2.5 border-t border-dashed text-[7px] text-[#222] font-semibold">
                  <p>الحسابات معتمدة ومطابقة لدفاتر التدقيق المالي</p>
                  <p>تصدير ذكي من Supermarket POS</p>
                </div>
              </div>
            </div>

            {/* Image saving status */}
            {imageSavedStatus && (
              <div className="mt-4 p-2.5 bg-slate-50 border rounded-xl text-[10px] text-center font-sans font-bold text-slate-700 leading-normal">
                {imageSavedStatus}
              </div>
            )}

            {/* Trigger buttons */}
            <div className="mt-4 flex gap-2">
              <button
                onClick={() => window.print()}
                className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-900 border font-extrabold py-2 px-4 rounded-xl text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Printer size={13} />
                <span>طباعة حرارية يدوية</span>
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
