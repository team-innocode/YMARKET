import React, { useEffect, useState } from "react";
import {
  BarChart3,
  Search,
  Printer,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  FileSpreadsheet,
  CheckCircle,
  Plus,
  Trash2,
  Edit,
  Users,
  X,
  Download,
  LineChart as LineChartIcon
} from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer } from "recharts";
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
  payment_source?: "cash_register" | "main_safe";
}

// Helper to get accurate Arabic day name without UTC/local timezone shift issues
const getArabicDayName = (dateStr: string): string => {
  if (!dateStr || dateStr === "غير محدد") return "";
  const days = ["الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
  
  const cleanStr = dateStr.trim().split("T")[0].split(" ")[0];
  const delimiter = cleanStr.includes("-") ? "-" : cleanStr.includes("/") ? "/" : null;

  if (delimiter) {
    const parts = cleanStr.split(delimiter);
    if (parts.length === 3) {
      let year = 0;
      let month = 0;
      let day = 0;

      if (parts[0].length === 4) {
        // YYYY-MM-DD or YYYY/MM/DD
        year = parseInt(parts[0], 10);
        month = parseInt(parts[1], 10) - 1;
        day = parseInt(parts[2], 10);
      } else if (parts[2].length === 4) {
        // DD-MM-YYYY or DD/MM/YYYY
        day = parseInt(parts[0], 10);
        month = parseInt(parts[1], 10) - 1;
        year = parseInt(parts[2], 10);
      }

      if (year > 1900 && month >= 0 && month <= 11 && day >= 1 && day <= 31) {
        // Noon (12:00) avoids any UTC/local timezone shifts or daylight saving issues
        const dt = new Date(year, month, day, 12, 0, 0);
        if (!isNaN(dt.getTime())) {
          return days[dt.getDay()] || "";
        }
      }
    }
  }

  const dateObj = new Date(dateStr);
  if (!isNaN(dateObj.getTime())) {
    return days[dateObj.getUTCDay()] || days[dateObj.getDay()] || "";
  }
  return "";
};

export default function Reports({ currentUser }: ReportsProps = {}) {
  const [activeTab, setActiveTab] = useState<"financial_status" | "partners_ledger" | "expenses_manager" | "sales_charts" | "detailed_sales_report">("financial_status");
  const [reportType, setReportType] = useState<"all" | "sales" | "purchases" | "profit" | "stock" | "expenses">("all");

  const canViewReports = currentUser?.role === "admin" || currentUser?.permissions?.includes("reports");

  if (!canViewReports) {
    return (
      <div className="w-full p-6 flex flex-col items-center justify-center text-right select-none" id="reports-unauthorized" style={{ direction: "rtl" }}>
        <div className="bg-[#c3c6bb] p-6 border border-[#222222] text-center max-w-md space-y-3">
          <AlertTriangle size={24} strokeWidth={1.5} className="mx-auto text-[#222222]" />
          <h3 className="text-sm font-black text-[#000000]">صلاحية الوصول غير متاحة</h3>
          <p className="text-xs text-[#555555] font-semibold leading-relaxed">
            عذراً، صلاحيات الحساب الحالي لا تسمح بالاطلاع على التقارير المالية أو موازنات الأرباح والشراكات.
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
  const [expenseForm, setExpenseForm] = useState({ id: 0, title: "", amount: 0, date: "", category: "صيانة", notes: "", payment_source: "cash_register" });
  const [expenseError, setExpenseError] = useState("");
  const [expenseSearch, setExpenseSearch] = useState("");
  const [expenseCategoryFilter, setExpenseCategoryFilter] = useState("all");
  const [expenseSourceFilter, setExpenseSourceFilter] = useState("all");

  // Cashier Commission State
  const [cashierCommPercent, setCashierCommPercent] = useState<number>(0);
  const [cashierPayingPartners, setCashierPayingPartners] = useState<number[]>([]);

  // Print Thermal Report states
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [printScope, setPrintScope] = useState<{ type: "system" | "partner"; partnerId?: number }>({ type: "system" });

  // Charts State
  const [chartViewType, setChartViewType] = useState<"hourly" | "daily">("hourly");
  const [chartDate, setChartDate] = useState<string>("");

  useEffect(() => {
    const today = new Date();
    const formattedToday = today.toISOString().split("T")[0];
    
    const startObj = new Date(today.getFullYear(), today.getMonth(), 1);
    const formattedStart = startObj.toISOString().split("T")[0];

    setStartDate(formattedStart);
    setEndDate(formattedToday);
    setChartDate(formattedToday);
    
    setExpenseForm(prev => ({ ...prev, date: formattedToday }));
  }, []);

  const fetchReport = async () => {
    if (!startDate || !endDate) return;
    setLoading(true);
    setError("");
    try {
      const url = `/api/reports?reportType=${reportType}&startDate=${startDate}&endDate=${endDate}`;
      const response = await fetch(url);
      if (!response.ok) throw new Error("فشل الخادم في جلب البيانات والتقارير الحسابية.");
      const resData = await response.json();
      setData(resData);
      
      if (resData.partners) {
        setPartners(resData.partners);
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

  const exportToCSV = () => {
    if (!data) return;
    let csvContent = "\uFEFF";
    
    if (activeTab === "partners_ledger") {
      csvContent += "اسم الشريك,نسبة المبيعات %,مستحقات المبيعات (ج.م),نسبة الأرباح %,إجمالي مستحقات الأرباح (ج.م),خصم الكاشير (ج.م),صافي مستحقات الأرباح (ج.م)\n";
      partnersShares.forEach((p: any) => {
        const netProfitAfterCashierForPartner = Math.max(0, (p.netProfitShare || 0) - (p.cashierDeductionShare || 0));
        csvContent += `"${p.name}",${p.purchase_percentage || 0},${(p.salesShare || 0).toFixed(2)},${p.fixed_profit_percentage || 0},${(p.netProfitShare || 0).toFixed(2)},${(p.cashierDeductionShare || 0).toFixed(2)},${netProfitAfterCashierForPartner.toFixed(2)}\n`;
      });
    } else if (reportType === "stock") {
      csvContent += "الباركود,اسم الصنف,سعر الشراء,سعر البيع قطاعي,الكمية الحالية,الوحدة\n";
      data.inventoryStatus.forEach((it: any) => {
        csvContent += `"${it.barcode}","${it.name}",${it.purchase_price},${it.retail_price},${it.quantity},"${it.unit}"\n`;
      });
    } else if (activeTab === "expenses_manager" || reportType === "expenses") {
      csvContent += "عنوان المصروف,المبلغ (ج.م),مصدر الدفع,التاريخ,التصنيف,الملاحظات\n";
      filteredExpenses.forEach((ex: any) => {
        const pSource = ex.payment_source === "main_safe" ? "الخزنة الرئيسية" : "درج الكاشير";
        csvContent += `"${ex.title}",${(Number(ex.amount) || 0).toFixed(2)},"${pSource}","${ex.date}","${ex.category}","${(ex.notes || "").replace(/"/g, '""')}"\n`;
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
    let filename = `تقرير_${reportType}_${startDate}_إلى_${endDate}.csv`;
    if (activeTab === "partners_ledger") {
      filename = `كشف_حسابات_الشركاء_${startDate}_إلى_${endDate}.csv`;
    } else if (activeTab === "expenses_manager") {
      filename = `سجل_المصروفات_التشغيلية_${startDate}_إلى_${endDate}.csv`;
    }
    link.setAttribute("download", filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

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
    if (!window.confirm("هل أنت متأكد من حذف هذا الشريك؟")) return;
    try {
      const response = await fetch(`/api/partners/${id}?logCreator=${encodeURIComponent(localStorage.getItem("supermarket_user_name") || "مسؤول المتجر")}`, {
        method: "DELETE"
      });
      if (!response.ok) throw new Error("فشل حذف الشريك.");
      fetchReport();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    setExpenseError("");
    if (!expenseForm.title || !expenseForm.title.trim()) {
      setExpenseError("يرجى إدخال عنوان المصروف.");
      return;
    }
    if (Number(expenseForm.amount) <= 0) {
      setExpenseError("يجب أن يكون المبلغ أكبر من الصفر.");
      return;
    }
    const isEdit = expenseForm.id > 0;
    const url = isEdit ? `/api/expenses/${expenseForm.id}` : "/api/expenses";
    const method = isEdit ? "PUT" : "POST";

    try {
      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...expenseForm,
          payment_source: expenseForm.payment_source || "cash_register",
          logCreator: localStorage.getItem("supermarket_user_name") || "مسؤول المتجر"
        })
      });
      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errData.error || "فشل تسجيل قيد المصروفات.");
      }
      setShowExpenseModal(false);
      const todayStr = new Date().toISOString().split("T")[0];
      setExpenseForm({ id: 0, title: "", amount: 0, date: todayStr, category: "صيانة", notes: "", payment_source: "cash_register" });
      fetchReport();
    } catch (err: any) {
      setExpenseError(err.message);
    }
  };

  const handleDeleteExpense = async (id: number) => {
    if (!window.confirm("هل أنت متأكد من حذف هذا المصروف؟")) return;
    try {
      const response = await fetch(`/api/expenses/${id}?logCreator=${encodeURIComponent(localStorage.getItem("supermarket_user_name") || "مسؤول المتجر")}`, {
        method: "DELETE"
      });
      if (!response.ok) throw new Error("فشل حذف المصروف.");
      fetchReport();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const totalSales = data?.invoices?.filter((i: any) => i.type === "sales" && i.status !== "returned").reduce((add: number, i: any) => add + i.total, 0) || 0;
  const totalPurchases = data?.invoices?.filter((i: any) => i.type === "purchases" && i.status !== "returned").reduce((add: number, i: any) => add + i.total, 0) || 0;
  
  const totalCostOfSales = data?.invoiceItems?.filter((ii: any) => ii.type === "sales").reduce((add: number, ii: any) => add + (ii.cost_price * ii.quantity), 0) || 0;
  const totalSalesRevenue = data?.invoiceItems?.filter((ii: any) => ii.type === "sales").reduce((add: number, ii: any) => add + ii.total, 0) || 0;
  
  const totalExpensesSum = expenses?.reduce((add, ex) => add + Number(ex.amount || 0), 0) || 0;
  const cashRegisterExpenses = expenses?.filter(e => !e.payment_source || e.payment_source === "cash_register").reduce((add, ex) => add + Number(ex.amount || 0), 0) || 0;
  const mainSafeExpenses = expenses?.filter(e => e.payment_source === "main_safe").reduce((add, ex) => add + Number(ex.amount || 0), 0) || 0;

  const filteredExpenses = expenses.filter((ex) => {
    const q = expenseSearch.trim().toLowerCase();
    const matchesSearch = !q || (ex.title && ex.title.toLowerCase().includes(q)) || (ex.notes && ex.notes.toLowerCase().includes(q));
    const matchesCat = expenseCategoryFilter === "all" || ex.category === expenseCategoryFilter;
    const pSource = ex.payment_source || "cash_register";
    const matchesSource = expenseSourceFilter === "all" || pSource === expenseSourceFilter;
    return matchesSearch && matchesCat && matchesSource;
  });
  
  const grossProfit = totalSalesRevenue - totalCostOfSales;
  const netProfit = grossProfit - totalExpensesSum;

  const cashierCommissionAmount = netProfit > 0 ? (netProfit * cashierCommPercent) / 100 : 0;
  const netProfitAfterCashier = netProfit - cashierCommissionAmount;

  const partnersShares = partners.map(partner => {
    // Calculate sales share based on total sales for the selected date range
    const salesPercentage = Number(partner.purchase_percentage) || 0;
    const profitPercentage = Number(partner.fixed_profit_percentage) || 0;

    const salesShare = (totalSales * salesPercentage) / 100;
    const netProfitShare = netProfitAfterCashier > 0 ? (netProfitAfterCashier * profitPercentage) / 100 : 0;
    
    const paysCashier = cashierPayingPartners.includes(partner.id);
    let cashierDeductionShare = 0;
    if (paysCashier && cashierCommissionAmount > 0) {
      const totalPayingWeights = partners
        .filter(p => cashierPayingPartners.includes(p.id))
        .reduce((sum, p) => sum + Number(p.fixed_profit_percentage || 0), 0);

      if (totalPayingWeights > 0) {
        cashierDeductionShare = (cashierCommissionAmount * profitPercentage) / totalPayingWeights;
      }
    }

    const totalIncome = netProfitShare + salesShare;
    const finalPayout = Math.max(0, totalIncome - cashierDeductionShare);

    return {
      ...partner,
      salesShare,
      netProfitShare,
      cashierDeductionShare,
      totalIncome,
      finalPayout
    };
  });

  const processChartData = () => {
    if (!data || !data.invoices) return [];
    
    const salesInvoices = data.invoices.filter((inv: any) => inv.type === "sales");

    if (chartViewType === "hourly") {
      const activeSales = salesInvoices.filter((inv: any) => inv.date === chartDate);
      
      const hourlyData = Array.from({ length: 24 }, (_, i) => ({
        label: `${i.toString().padStart(2, "0")}:00`,
        hour: i,
        المبيعات: 0
      }));

      activeSales.forEach((inv: any) => {
        if (inv.created_at) {
          const dateObj = new Date(inv.created_at);
          const hour = dateObj.getHours();
          hourlyData[hour].المبيعات += (inv.total || 0);
        }
      });
      return hourlyData;
    } else {
      const dailyMap: Record<string, number> = {};
      salesInvoices.forEach((inv: any) => {
        if (inv.date) {
            dailyMap[inv.date] = (dailyMap[inv.date] || 0) + (inv.total || 0);
        }
      });
      
      const sortedKeys = Object.keys(dailyMap).sort();
      return sortedKeys.map(date => ({
         label: date,
         المبيعات: dailyMap[date]
      }));
    }
  };

  const chartDataArray = processChartData();

  // Calculation for detailed sales report
  const getDetailedSalesData = () => {
    if (!data?.invoices) return { daily: [], totalPeriod: 0, periodDetails: [] };

    const validSalesInvoiceIds = new Set(
      (data.invoices || []).filter((i: any) => i.type === "sales" && i.status !== "returned").map((i: any) => i.id)
    );
    const invoiceMap = new Map<number, any>((data.invoices || []).map((i: any) => [i.id, i]));
    const validSalesItems = (data.invoiceItems || []).filter((ii: any) => {
      const inv = invoiceMap.get(ii.invoice_id);
      return (ii.type === "sales" || inv?.type === "sales" || !ii.type) && validSalesInvoiceIds.has(ii.invoice_id);
    });

    const dailyMap: Record<string, { total: number, items: Record<string, { name: string, qty: number, total: number }> }> = {};
    const periodItemsMap: Record<string, { name: string, qty: number, total: number }> = {};
    let totalPeriod = 0;

    validSalesItems.forEach((ii: any) => {
      const inv = invoiceMap.get(ii.invoice_id);
      const d = ii.date || inv?.date || "غير محدد";
      if (!dailyMap[d]) {
        dailyMap[d] = { total: 0, items: {} };
      }
      
      const key = ii.barcode || ii.name || "صنف";
      
      // Daily aggregation
      if (!dailyMap[d].items[key]) {
        dailyMap[d].items[key] = { name: ii.name || "صنف", qty: 0, total: 0 };
      }
      const qtyNum = Number(ii.quantity) || 0;
      const totalNum = Number(ii.total) || 0;
      dailyMap[d].items[key].qty += qtyNum;
      dailyMap[d].items[key].total += totalNum;
      dailyMap[d].total += totalNum;

      // Period aggregation
      if (!periodItemsMap[key]) {
        periodItemsMap[key] = { name: ii.name || "صنف", qty: 0, total: 0 };
      }
      periodItemsMap[key].qty += qtyNum;
      periodItemsMap[key].total += totalNum;
      
      totalPeriod += totalNum;
    });

    const dailyArray = Object.keys(dailyMap).sort().map(d => {
      const dayName = getArabicDayName(d);
      
      return {
        date: d,
        dayName,
        total: dailyMap[d].total,
        items: Object.values(dailyMap[d].items).sort((a, b) => b.total - a.total)
      };
    });

    const periodDetails = Object.values(periodItemsMap).sort((a, b) => b.total - a.total);

    return {
      daily: dailyArray,
      totalPeriod,
      periodDetails
    };
  };

  const detailedSalesData = activeTab === "detailed_sales_report" ? getDetailedSalesData() : null;

  const [isExportingPdf, setIsExportingPdf] = useState(false);

  const handleExportPdf = async () => {
    if (!detailedSalesData) return;
    setIsExportingPdf(true);

    try {
      const { toPng } = await import("html-to-image");
      const { jsPDF } = await import("jspdf");
      
      const node = document.getElementById("detailed-sales-print-area");
      if (!node) throw new Error("لم يتم العثور على التقرير");

      // Temporarily make the header visible for the PDF screenshot
      const header = node.querySelector('.hidden.print\\:block');
      if (header) {
        header.classList.remove('hidden', 'print:block');
        header.classList.add('block');
      }

      // 1. Take a screenshot of the node using html-to-image (which supports modern CSS like oklab)
      const dataUrl = await toPng(node, {
        backgroundColor: '#ffffff',
        pixelRatio: 2,
        style: {
          direction: 'rtl'
        }
      });

      // Restore header visibility immediately
      if (header) {
        header.classList.add('hidden', 'print:block');
        header.classList.remove('block');
      }

      // 2. Generate PDF with jsPDF
      const pdf = new jsPDF("p", "mm", "a4");
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = pdf.internal.pageSize.getHeight();
      
      const imgProps = pdf.getImageProperties(dataUrl);
      const margin = 10;
      
      const contentWidth = pdfWidth - (margin * 2);
      const contentHeight = (imgProps.height * contentWidth) / imgProps.width;
      
      const pageUsableHeight = pdfHeight - (margin * 2);
      
      let heightLeft = contentHeight;
      let currentPosition = margin;
      
      pdf.addImage(dataUrl, 'PNG', margin, currentPosition, contentWidth, contentHeight);
      heightLeft -= pageUsableHeight;
      
      // Auto pagination for long reports
      while (heightLeft > 0) {
        pdf.addPage();
        currentPosition -= pageUsableHeight;
        pdf.addImage(dataUrl, 'PNG', margin, currentPosition, contentWidth, contentHeight);
        heightLeft -= pageUsableHeight;
      }

      pdf.save(`detailed_sales_report_${startDate}_to_${endDate}.pdf`);

    } catch (err) {
      console.error('PDF generation failed', err);
      alert("حدث خطأ أثناء تصدير PDF. تفاصيل: " + (err as Error).message);
    } finally {
      setIsExportingPdf(false);
    }
  };

  return (
    <div className="w-full space-y-6 select-none font-sans" id="reports-module" style={{ direction: "rtl" }} dir="rtl">
      
      {/* Header section with print and export tools */}
      <div className="bg-[#c3c6bb] p-4 border border-[#222222] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-x-4 gap-y-2 no-print">
        <div>
          <h2 className="text-xl font-extrabold text-[#000000] flex items-center gap-2">
            <BarChart3 size={20} strokeWidth={1.5} />
            <span>التقارير الحسابية والتحليل المالي</span>
          </h2>
          <p className="text-xs text-[#555555] font-semibold mt-1">تتبع إحصائيات المبيعات والأرباح والمصروفات ومستحقات الشركاء</p>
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
                className="h-9 px-3 bg-[#b8bcb2] hover:bg-[#c3c6bb] border border-[#888888] font-bold text-xs text-[#000000] transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Printer size={16} strokeWidth={1.5} />
                <span>طباعة حرارية</span>
              </button>
              <button
                id="btn-export-csv"
                onClick={exportToCSV}
                className="h-9 px-3 bg-[#b8bcb2] hover:bg-[#c3c6bb] border border-[#888888] font-bold text-xs text-[#000000] transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <FileSpreadsheet size={16} strokeWidth={1.5} />
                <span>تصدير CSV</span>
              </button>
              <button
                id="btn-print-reports"
                onClick={async () => {
                  const node = document.getElementById("reports-container");
                  if (node) {
                    try {
                      const { toPng } = await import("html-to-image");
                      const dataUrl = await toPng(node, { backgroundColor: "#ffffff" });
                      const link = document.createElement("a");
                      link.download = "التقارير.png";
                      link.href = dataUrl;
                      link.click();
                    } catch (e) {
                      alert("تعذر حفظ الصورة: " + e.message);
                    }
                  }
                }}
                className="h-9 px-3 bg-[#222222] hover:bg-[#000000] text-[#c3c6bb] font-bold text-xs transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Printer size={16} strokeWidth={1.5} />
                <span>حفظ كصورة</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Primary Navigation Tabs */}
      <div className="flex border-b border-[#222222] gap-x-4 gap-y-2 no-print overflow-x-auto" id="reports-tab-navigation">
        <button
          onClick={() => setActiveTab("financial_status")}
          className={`px-4 py-2 text-xs font-bold transition-colors cursor-pointer shrink-0 border-t border-x border-[#222222] ${
            activeTab === "financial_status" 
              ? "bg-[#222222] text-[#c3c6bb]" 
              : "bg-[#b8bcb2] text-[#000000] hover:bg-[#c3c6bb]"
          }`}
        >
          <span>المؤشرات والأرباح</span>
        </button>
        <button
          onClick={() => setActiveTab("partners_ledger")}
          className={`px-4 py-2 text-xs font-bold transition-colors cursor-pointer shrink-0 border-t border-x border-[#222222] ${
            activeTab === "partners_ledger" 
              ? "bg-[#222222] text-[#c3c6bb]" 
              : "bg-[#b8bcb2] text-[#000000] hover:bg-[#c3c6bb]"
          }`}
        >
          <span>حسابات الشركاء</span>
        </button>
        <button
          onClick={() => setActiveTab("expenses_manager")}
          className={`px-4 py-2 text-xs font-bold transition-colors cursor-pointer shrink-0 border-t border-x border-[#222222] ${
            activeTab === "expenses_manager" 
              ? "bg-[#222222] text-[#c3c6bb]" 
              : "bg-[#b8bcb2] text-[#000000] hover:bg-[#c3c6bb]"
          }`}
        >
          <span>المصروفات التشغيلية</span>
        </button>
        <button
          onClick={() => setActiveTab("sales_charts")}
          className={`px-4 py-2 text-xs font-bold transition-colors cursor-pointer shrink-0 border-t border-x border-[#222222] ${
            activeTab === "sales_charts" 
              ? "bg-[#222222] text-[#c3c6bb]" 
              : "bg-[#b8bcb2] text-[#000000] hover:bg-[#c3c6bb]"
          }`}
        >
          <span>مخطط المبيعات</span>
        </button>
        <button
          onClick={() => setActiveTab("detailed_sales_report")}
          className={`px-4 py-2 text-xs font-bold transition-colors cursor-pointer shrink-0 border-t border-x border-[#222222] ${
            activeTab === "detailed_sales_report" 
              ? "bg-[#222222] text-[#c3c6bb]" 
              : "bg-[#b8bcb2] text-[#000000] hover:bg-[#c3c6bb]"
          }`}
        >
          <span>تقرير المبيعات التفصيلي</span>
        </button>
      </div>

      {/* Date Filters 12-Column Grid */}
      <div className="bg-[#c3c6bb] p-4 border border-[#222222] grid grid-cols-12 gap-x-4 gap-y-2 items-end no-print" id="reports-filters-toolbar">
        <div className="col-span-12 lg:col-span-4 grid grid-cols-1 sm:grid-cols-3 gap-x-4 gap-y-2">
          <button
            onClick={() => setPreset("today")}
            className="h-9 bg-[#b8bcb2] hover:bg-[#c3c6bb] text-xs font-bold text-[#000000] border border-[#888888] transition-colors cursor-pointer"
          >
            اليوم
          </button>
          <button
            onClick={() => setPreset("month")}
            className="h-9 bg-[#b8bcb2] hover:bg-[#c3c6bb] text-xs font-bold text-[#000000] border border-[#888888] transition-colors cursor-pointer"
          >
            الشهر
          </button>
          <button
            onClick={() => setPreset("year")}
            className="h-9 bg-[#b8bcb2] hover:bg-[#c3c6bb] text-xs font-bold text-[#000000] border border-[#888888] transition-colors cursor-pointer"
          >
            السنة
          </button>
        </div>

        <div className="col-span-12 sm:col-span-6 lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 text-right">
          <div>
            <label className="block text-xs font-bold text-[#000000] mb-1">من تاريخ</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full h-9 bg-[#b8bcb2] border border-[#888888] px-2 text-right text-xs font-bold text-[#000000] focus:outline-none focus:border-[#222222]"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#000000] mb-1">إلى تاريخ</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full h-9 bg-[#b8bcb2] border border-[#888888] px-2 text-right text-xs font-bold text-[#000000] focus:outline-none focus:border-[#222222]"
            />
          </div>
        </div>

        <div className="col-span-12 sm:col-span-6 lg:col-span-3 text-right">
          <label className="block text-xs font-bold text-[#000000] mb-1">نوع المستند</label>
          <select
            value={reportType}
            onChange={(e: any) => setReportType(e.target.value)}
            className="w-full h-9 bg-[#b8bcb2] border border-[#888888] px-2 text-right text-xs font-bold text-[#000000] cursor-pointer focus:outline-none focus:border-[#222222]"
          >
            <option value="all">كشف الفواتير الشامل</option>
            <option value="sales">فواتير المبيعات</option>
            <option value="purchases">فواتير المشتريات</option>
            <option value="profit">تحليل أرباح المنتجات</option>
            <option value="stock">تقييم المخزون الحالي</option>
            <option value="expenses">قائمة المصروفات</option>
          </select>
        </div>
      </div>

      {loading || !data ? (
        <div className="p-12 text-center text-[#555555] bg-[#c3c6bb] border border-[#222222] font-bold text-xs">
          جاري تجميع البيانات الحسابية والتقارير...
        </div>
      ) : error ? (
        <div className="p-3 bg-[#c3c6bb] text-[#000000] text-xs font-bold border border-[#222222] text-right">
          حدث خطأ: {error}
        </div>
      ) : (
        <AnimatePresence mode="wait">
          
          {/* TAB 1: Financial Status */}
          {activeTab === "financial_status" && (
            <motion.div
              key="financial_status"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="space-y-6"
            >
              {/* Highlights 12-Column Grid */}
              <div className="grid grid-cols-12 gap-4">
                <div className="col-span-12 sm:col-span-6 lg:col-span-3 bg-[#c3c6bb] p-4 border border-[#222222] text-right">
                  <span className="text-xs font-bold text-[#555555]">إجمالي المبيعات</span>
                  <h4 className="text-xl font-black text-[#000000] mt-1">{((totalSales || 0)).toFixed(2)} ج.م</h4>
                  <p className="text-xs text-[#555555] font-bold mt-1">الفواتير: {data?.invoices?.filter((i: any) => i.type === "sales").length || 0}</p>
                </div>

                <div className="col-span-12 sm:col-span-6 lg:col-span-3 bg-[#c3c6bb] p-4 border border-[#222222] text-right">
                  <span className="text-xs font-bold text-[#555555]">إجمالي المشتريات</span>
                  <h4 className="text-xl font-black text-[#000000] mt-1">{((totalPurchases || 0)).toFixed(2)} ج.م</h4>
                  <p className="text-xs text-[#555555] font-bold mt-1">تكلفة التوريدات</p>
                </div>

                <div className="col-span-12 sm:col-span-6 lg:col-span-3 bg-[#c3c6bb] p-4 border border-[#222222] text-right">
                  <span className="text-xs font-bold text-[#555555]">المصروفات التشغيلية</span>
                  <h4 className="text-xl font-black text-[#000000] mt-1">{((totalExpensesSum || 0)).toFixed(2)} ج.م</h4>
                  <p className="text-xs text-[#555555] font-bold mt-1">تكاليف التشغيل والخدمات</p>
                </div>

                <div className="col-span-12 sm:col-span-6 lg:col-span-3 bg-[#222222] p-4 border border-[#222222] text-right text-[#c3c6bb]">
                  <span className="text-xs font-bold text-[#b8bcb2]">صافي الربح الفعلي</span>
                  <h4 className="text-xl font-black text-[#c3c6bb] mt-1">
                    {((netProfit || 0)).toFixed(2)} ج.م
                  </h4>
                  <p className="text-xs text-[#b8bcb2] font-bold mt-1">عائد الأرباح النهائي</p>
                </div>
              </div>

              {/* Partners Calculations Grid */}
              {partners.length > 0 && (
                <div className="grid grid-cols-12 gap-4">
                  <div className="col-span-12 lg:col-span-8 bg-[#c3c6bb] p-4 border border-[#222222] space-y-3 text-right">
                    <h3 className="text-sm font-extrabold text-[#000000] flex items-center gap-2">
                      <Users size={16} strokeWidth={1.5} />
                      <span>جدول مستحقات الشركاء</span>
                    </h3>

                    <div className="overflow-x-auto">
                      <table className="w-full text-xs text-right min-w-[500px]">
                        <thead>
                          <tr className="bg-[#222222] text-[#c3c6bb] font-bold h-9">
                            <th className="py-2 px-3">الشريك</th>
                            <th className="py-2 px-3 text-center">الأرباح</th>
                            <th className="py-2 px-3 text-center">المشتريات</th>
                            <th className="py-2 px-3 text-left">الصافي</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#888888]/40 text-[#000000] font-bold">
                          {partnersShares.map(p => (
                            <tr key={p.id}>
                              <td className="py-2.5 px-3">{p.name}</td>
                              <td className="py-2.5 px-3 text-center">
                                {(p.netProfitShare || 0).toFixed(2)} ج.م ({p.fixed_profit_percentage}%)
                              </td>
                              <td className="py-2.5 px-3 text-center">
                                {(p.salesShare || 0).toFixed(2)} ج.م ({p.purchase_percentage}%)
                              </td>
                              <td className="py-2.5 px-3 text-left font-black">{(p.finalPayout || 0).toFixed(2)} ج.م</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="col-span-12 lg:col-span-4 bg-[#c3c6bb] p-4 border border-[#222222] text-right space-y-3">
                    <h4 className="text-xs font-bold text-[#000000]">عمولة الكاشير</h4>
                    <div className="space-y-3">
                      <div>
                        <label className="block text-xs font-bold text-[#000000] mb-1">النسبة من صافي الربح %</label>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={cashierCommPercent}
                          onChange={(e) => setCashierCommPercent(Math.max(0, parseFloat(e.target.value) || 0))}
                          className="w-full h-9 bg-[#b8bcb2] border border-[#888888] px-3 text-right text-xs font-bold text-[#000000] focus:outline-none focus:border-[#222222]"
                        />
                        <p className="text-xs text-[#555555] font-bold mt-1">المبلغ المحتسب: {(cashierCommissionAmount || 0).toFixed(2)} ج.م</p>
                      </div>

                      {cashierCommissionAmount > 0 && (
                        <div className="space-y-1">
                          <label className="block text-xs font-bold text-[#000000] mb-1">المساهمون في التكلفة:</label>
                          <div className="space-y-1 bg-[#b8bcb2] p-2 border border-[#888888]">
                            {partners.map(p => {
                              const checked = cashierPayingPartners.includes(p.id);
                              return (
                                <label key={p.id} className="flex items-center gap-2 cursor-pointer text-xs font-bold text-[#000000]">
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

              {/* Data Table Section */}
              <div className="bg-[#c3c6bb] border border-[#222222] p-4" id="reports-main-data-table-section">
                <div className="border-b border-[#888888] pb-2 mb-3 text-right">
                  <h3 className="font-extrabold text-xs text-[#000000]">السجلات المسرودة تفصيلياً</h3>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-right text-xs min-w-[850px] border-collapse">
                    <thead>
                      <tr className="bg-[#222222] text-[#c3c6bb] font-bold h-10">
                        <th className="py-3 px-4 whitespace-nowrap">رقم المستند</th>
                        <th className="py-3 px-4 text-center whitespace-nowrap min-w-[160px]">الطرف الثاني</th>
                        <th className="py-3 px-4 text-center whitespace-nowrap">التاريخ</th>
                        <th className="py-3 px-4 text-center whitespace-nowrap">النوع</th>
                        <th className="py-3 px-4 text-center whitespace-nowrap">الخصم</th>
                        <th className="py-3 px-4 text-center whitespace-nowrap">المصدر</th>
                        <th className="py-3 px-4 text-left whitespace-nowrap">الصافي</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#888888]/40 text-[#000000] font-bold">
                      {data?.invoices && data?.invoices.length > 0 ? (
                        data?.invoices.map((inv: any) => (
                          <tr key={inv.id} className="hover:bg-[#b8bcb2] transition-colors">
                            <td className="py-3 px-4 font-mono whitespace-nowrap">{inv.invoice_number}</td>
                            <td className="py-3 px-4 text-center min-w-[160px]">{inv.customer_supplier_name}</td>
                            <td className="py-3 px-4 text-center font-mono whitespace-nowrap">{inv.date}</td>
                            <td className="py-3 px-4 text-center whitespace-nowrap">
                              <span className="bg-[#222222] text-[#c3c6bb] px-2.5 py-1 text-xs font-bold">
                                {inv.type === "sales" ? "مبيعات" : "مشتريات"}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-center font-mono whitespace-nowrap">-{(inv.discount || 0).toFixed(2)} ج.م</td>
                            <td className="py-3 px-4 text-center whitespace-nowrap">
                              {inv.payment_source === "cash_register" ? "الكاشير" : "الخزنة"}
                            </td>
                            <td className="py-3 px-4 text-left font-black font-mono text-sm whitespace-nowrap">{(inv.total || 0).toFixed(2)} ج.م</td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={7} className="py-8 text-center text-[#555555] font-bold">لا توجد سجلات متوفرة في هذه الفترة.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </motion.div>
          )}

          {/* TAB 2: Partners Ledger */}
          {activeTab === "partners_ledger" && (
            <motion.div
              key="partners_ledger"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="space-y-4"
            >
              {/* Partners Summary Banner for the Selected Period */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4" id="partners-period-summary">
                <div className="bg-[#c3c6bb] border border-[#222222] p-4 text-right">
                  <span className="text-xs text-[#555555] font-bold block mb-1">إجمالي مبيعات الفترة</span>
                  <div className="text-lg font-black text-[#000000] font-mono">{(totalSales || 0).toFixed(2)} ج.م</div>
                </div>
                <div className="bg-[#c3c6bb] border border-[#222222] p-4 text-right">
                  <span className="text-xs text-[#555555] font-bold block mb-1">صافي أرباح المتجر بالفترة</span>
                  <div className="text-lg font-black text-[#000000] font-mono">{(netProfitAfterCashier || 0).toFixed(2)} ج.م</div>
                </div>
                <div className="bg-[#b8bcb2] border border-[#222222] p-4 text-right">
                  <span className="text-xs text-[#222222] font-black block mb-1">إجمالي مستحقات المبيعات للشركاء</span>
                  <div className="text-lg font-black text-[#000000] font-mono">
                    {partnersShares.reduce((sum, p) => sum + (p.salesShare || 0), 0).toFixed(2)} ج.م
                  </div>
                </div>
                <div className="bg-[#222222] border border-[#000000] p-4 text-right text-[#c3c6bb]">
                  <span className="text-xs text-[#b8bcb2] font-bold block mb-1">إجمالي مستحقات الأرباح للشركاء</span>
                  <div className="text-lg font-black text-white font-mono">
                    {partnersShares.reduce((sum, p) => sum + Math.max(0, (p.netProfitShare || 0) - (p.cashierDeductionShare || 0)), 0).toFixed(2)} ج.م
                  </div>
                </div>
              </div>

              <div className="flex justify-between items-center bg-[#c3c6bb] p-4 border border-[#222222] text-right no-print">
                <div>
                  <h3 className="font-extrabold text-sm text-[#000000]">سجل حسابات الشركاء والنسب المعتمدة</h3>
                  <p className="text-xs text-[#555555] font-semibold mt-0.5">
                    احتساب تفصيلي مستحقات المبيعات والأرباح لكل شريك من تاريخ {startDate} إلى {endDate}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={exportToCSV}
                    className="h-9 px-3 bg-[#b8bcb2] hover:bg-[#c3c6bb] text-[#000000] border border-[#888888] font-bold text-xs flex items-center gap-2 cursor-pointer"
                  >
                    <Download size={15} strokeWidth={1.5} />
                    <span>تصدير Excel</span>
                  </button>
                  <button
                    id="btn-add-partner-modal"
                    onClick={() => {
                      setPartnerForm({ id: 0, name: "", fixed_profit_percentage: 0, purchase_percentage: 0 });
                      setPartnerError("");
                      setShowPartnerModal(true);
                    }}
                    className="h-9 px-3 bg-[#222222] hover:bg-[#000000] text-[#c3c6bb] font-bold text-xs flex items-center gap-2 cursor-pointer"
                  >
                    <Plus size={16} strokeWidth={1.5} />
                    <span>إضافة شريك جديد</span>
                  </button>
                </div>
              </div>

              {partners.length > 0 ? (
                <div className="grid grid-cols-12 gap-4" id="partners-list-grid">
                  {partnersShares.map(p => {
                    const netPartnerProfit = Math.max(0, (p.netProfitShare || 0) - (p.cashierDeductionShare || 0));
                    return (
                      <div key={p.id} className="col-span-12 sm:col-span-6 lg:col-span-4 bg-[#c3c6bb] border border-[#222222] p-4 flex flex-col justify-between space-y-4" id={`partner-card-${p.id}`}>
                        <div className="text-right space-y-2">
                          <div className="flex justify-between items-start pb-2 border-b border-[#888888]">
                            <span className="bg-[#222222] text-[#c3c6bb] text-xs font-bold px-2 py-0.5 flex items-center gap-1">
                              <Users size={14} strokeWidth={1.5} />
                              <span>شريك مسجل</span>
                            </span>
                            <div className="flex gap-x-4 gap-y-2 no-print">
                              <button
                                onClick={() => {
                                  setPartnerForm({ ...p });
                                  setPartnerError("");
                                  setShowPartnerModal(true);
                                }}
                                className="w-7 h-7 flex items-center justify-center bg-[#b8bcb2] hover:bg-[#222222] hover:text-[#c3c6bb] border border-[#888888] cursor-pointer"
                                title="تعديل الشريك"
                              >
                                <Edit size={14} strokeWidth={1.5} />
                              </button>
                              <button
                                onClick={() => handleDeletePartner(p.id)}
                                className="w-7 h-7 flex items-center justify-center bg-[#b8bcb2] hover:bg-[#222222] hover:text-[#c3c6bb] border border-[#888888] cursor-pointer"
                                title="حذف الشريك"
                              >
                                <Trash2 size={14} strokeWidth={1.5} />
                              </button>
                            </div>
                          </div>

                          <h4 className="font-extrabold text-sm text-[#000000]">{p.name}</h4>
                        </div>

                        {/* Separate Sales Breakdown Box */}
                        <div className="bg-[#b8bcb2] p-3 border border-[#888888] space-y-1.5 text-right font-bold text-xs">
                          <div className="text-[11px] font-black text-[#000000] border-b border-[#888888] pb-1 flex justify-between items-center">
                            <span>تفصيلي مستحقات المبيعات:</span>
                            <span className="text-[#555555]">نسبة {p.purchase_percentage || 0}%</span>
                          </div>
                          <div className="flex justify-between items-center text-[#000000] pt-0.5">
                            <span>مستحق المبيعات:</span>
                            <span className="font-mono text-sm font-black text-[#000000]">{(p.salesShare || 0).toFixed(2)} ج.م</span>
                          </div>
                        </div>

                        {/* Separate Profits Breakdown Box */}
                        <div className="bg-[#b8bcb2] p-3 border border-[#888888] space-y-1.5 text-right font-bold text-xs">
                          <div className="text-[11px] font-black text-[#000000] border-b border-[#888888] pb-1 flex justify-between items-center">
                            <span>تفصيلي مستحقات الأرباح:</span>
                            <span className="text-[#555555]">نسبة {p.fixed_profit_percentage || 0}%</span>
                          </div>
                          <div className="flex justify-between items-center text-[#000000]">
                            <span>إجمالي حصة الأرباح:</span>
                            <span className="font-mono">{(p.netProfitShare || 0).toFixed(2)} ج.م</span>
                          </div>
                          {p.cashierDeductionShare > 0 && (
                            <div className="flex justify-between items-center text-[#000000]">
                              <span>خصم عمولة الكاشير:</span>
                              <span className="font-mono text-red-700">-{(p.cashierDeductionShare || 0).toFixed(2)} ج.م</span>
                            </div>
                          )}
                          <div className="border-t border-[#888888] pt-1.5 flex justify-between items-center text-xs font-black text-[#000000]">
                            <span>صافي مستحق الأرباح:</span>
                            <span className="font-mono text-sm font-black text-[#000000]">{netPartnerProfit.toFixed(2)} ج.م</span>
                          </div>
                        </div>

                        <button
                          onClick={() => {
                            setPrintScope({ type: "partner", partnerId: p.id });
                            setShowPrintModal(true);
                          }}
                          className="h-9 w-full bg-[#222222] hover:bg-[#000000] text-[#c3c6bb] font-bold text-xs flex items-center justify-center gap-x-4 gap-y-2 cursor-pointer no-print"
                        >
                          <Printer size={16} strokeWidth={1.5} />
                          <span>طباعة كشف حساب الشريك (80mm)</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="bg-[#c3c6bb] p-12 text-center text-[#000000] font-bold border border-[#222222] text-xs">
                  لا يوجد شركاء مسجلين بالنظام حالياً. اضغط على "إضافة شريك جديد" لبدء الإعداد.
                </div>
              )}
            </motion.div>
          )}

          {/* TAB 3: Operational Expenses */}
          {activeTab === "expenses_manager" && (
            <motion.div
              key="expenses_manager"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="space-y-4"
            >
              {/* Top Financial KPI Summary */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 no-print" id="expenses-kpi-cards">
                <div className="bg-[#c3c6bb] p-4 border border-[#222222] text-right space-y-1">
                  <span className="text-[11px] font-bold text-[#555555]">إجمالي المصروفات بالفترة</span>
                  <div className="text-xl font-mono font-black text-[#000000]">
                    {(totalExpensesSum || 0).toFixed(2)} <span className="text-xs font-sans">ج.م</span>
                  </div>
                </div>

                <div className="bg-[#c3c6bb] p-4 border border-[#222222] text-right space-y-1">
                  <span className="text-[11px] font-bold text-[#555555]">منصرف من درج الكاشير</span>
                  <div className="text-xl font-mono font-black text-[#000000]">
                    {(cashRegisterExpenses || 0).toFixed(2)} <span className="text-xs font-sans">ج.م</span>
                  </div>
                </div>

                <div className="bg-[#c3c6bb] p-4 border border-[#222222] text-right space-y-1">
                  <span className="text-[11px] font-bold text-[#555555]">منصرف من الخزنة الرئيسية</span>
                  <div className="text-xl font-mono font-black text-[#000000]">
                    {(mainSafeExpenses || 0).toFixed(2)} <span className="text-xs font-sans">ج.م</span>
                  </div>
                </div>

                <div className="bg-[#c3c6bb] p-4 border border-[#222222] text-right space-y-1">
                  <span className="text-[11px] font-bold text-[#555555]">إجمالي القيود المسجلة</span>
                  <div className="text-xl font-mono font-black text-[#000000]">
                    {expenses.length} <span className="text-xs font-sans">قيد</span>
                  </div>
                </div>
              </div>

              {/* Toolbar & Filters */}
              <div className="bg-[#c3c6bb] p-4 border border-[#222222] text-right space-y-3 no-print">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                  <div>
                    <h3 className="font-extrabold text-sm text-[#000000]">سجل المصروفات التشغيلية</h3>
                    <p className="text-xs text-[#555555] font-semibold mt-0.5">تسجيل ومتابعة تكاليف الصيانة والخدمات وفواتير التشغيل</p>
                  </div>
                  <button
                    id="btn-add-expense-modal"
                    onClick={() => {
                      const todayStr = new Date().toISOString().split("T")[0];
                      setExpenseForm({ id: 0, title: "", amount: 0, date: todayStr, category: "صيانة", notes: "", payment_source: "cash_register" });
                      setExpenseError("");
                      setShowExpenseModal(true);
                    }}
                    className="h-9 px-4 bg-[#222222] hover:bg-[#000000] text-[#c3c6bb] font-bold text-xs flex items-center gap-2 cursor-pointer transition-colors"
                  >
                    <Plus size={16} strokeWidth={1.5} />
                    <span>تسجيل مصروف جديد</span>
                  </button>
                </div>

                {/* Filter Controls */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-2 border-t border-[#888888]/30">
                  <div className="sm:col-span-6 relative">
                    <label className="block text-[11px] font-bold text-[#000000] mb-1">بحث في المصروفات</label>
                    <div className="relative">
                      <input
                        type="text"
                        value={expenseSearch}
                        onChange={(e) => setExpenseSearch(e.target.value)}
                        placeholder="ابحث بالعنوان أو الملاحظات..."
                        className="w-full h-9 bg-[#b8bcb2] border border-[#888888] px-3 pl-8 text-right text-xs font-bold text-[#000000] focus:outline-none focus:border-[#222222]"
                      />
                      <Search size={14} className="absolute left-2.5 top-2.5 text-[#555555]" />
                    </div>
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-bold text-[#000000] mb-1">التصنيف</label>
                    <select
                      value={expenseCategoryFilter}
                      onChange={(e) => setExpenseCategoryFilter(e.target.value)}
                      className="w-full h-9 bg-[#b8bcb2] border border-[#888888] px-2 text-right text-xs font-bold text-[#000000] cursor-pointer focus:outline-none focus:border-[#222222]"
                    >
                      <option value="all">كافة التصنيفات</option>
                      <option value="صيانة">صيانة عامة</option>
                      <option value="شراء جهاز">شراء معدات</option>
                      <option value="بناء">تجهيزات المتجر</option>
                      <option value="برمجيات ورخص">تراخيص وبرامج</option>
                      <option value="كهرباء ومرافق">فواتير ومرافق</option>
                      <option value="رواتب">رواتب وأجور</option>
                      <option value="أخرى">مصروفات أخرى</option>
                    </select>
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-bold text-[#000000] mb-1">مصدر الصرف</label>
                    <select
                      value={expenseSourceFilter}
                      onChange={(e) => setExpenseSourceFilter(e.target.value)}
                      className="w-full h-9 bg-[#b8bcb2] border border-[#888888] px-2 text-right text-xs font-bold text-[#000000] cursor-pointer focus:outline-none focus:border-[#222222]"
                    >
                      <option value="all">كافة المصادر</option>
                      <option value="cash_register">درج الكاشير</option>
                      <option value="main_safe">الخزنة الرئيسية</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Table */}
              <div className="bg-[#c3c6bb] border border-[#222222] p-4">
                <div className="overflow-x-auto">
                  <table className="w-full text-right text-xs min-w-[850px] border-collapse">
                    <thead>
                      <tr className="bg-[#222222] text-[#c3c6bb] font-bold h-10">
                        <th className="py-3 px-4 whitespace-nowrap min-w-[180px]">عنوان المصروف</th>
                        <th className="py-3 px-4 text-center whitespace-nowrap">المبلغ</th>
                        <th className="py-3 px-4 text-center whitespace-nowrap">مصدر الصرف</th>
                        <th className="py-3 px-4 text-center whitespace-nowrap">التاريخ</th>
                        <th className="py-3 px-4 text-center whitespace-nowrap">التصنيف</th>
                        <th className="py-3 px-4 text-right min-w-[200px]">الملاحظات</th>
                        <th className="py-3 px-4 text-left whitespace-nowrap no-print">إجراءات</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#888888]/40 text-[#000000] font-bold">
                      {filteredExpenses.length > 0 ? (
                        filteredExpenses.map((ex) => (
                          <tr key={ex.id} className="hover:bg-[#b8bcb2] transition-colors">
                            <td className="py-3 px-4 min-w-[180px]">{ex.title}</td>
                            <td className="py-3 px-4 text-center font-mono whitespace-nowrap font-black text-red-700">-{(Number(ex.amount) || 0).toFixed(2)} ج.م</td>
                            <td className="py-3 px-4 text-center whitespace-nowrap">
                              <span className={`px-2 py-0.5 text-[11px] border ${
                                ex.payment_source === "main_safe"
                                  ? "bg-[#222222] text-[#c3c6bb] border-[#222222]"
                                  : "bg-[#b8bcb2] text-[#000000] border-[#888888]"
                              }`}>
                                {ex.payment_source === "main_safe" ? "الخزنة الرئيسية" : "درج الكاشير"}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-center font-mono whitespace-nowrap">{ex.date}</td>
                            <td className="py-3 px-4 text-center whitespace-nowrap">
                              <span className="bg-[#b8bcb2] px-2 py-0.5 border border-[#888888] text-[11px]">
                                {ex.category}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right min-w-[200px] leading-snug">{ex.notes || "لا يوجد"}</td>
                            <td className="py-3 px-4 text-left whitespace-nowrap no-print">
                              <div className="flex gap-1.5 justify-end">
                                <button
                                  onClick={() => {
                                    setExpenseForm({
                                      id: ex.id,
                                      title: ex.title,
                                      amount: ex.amount,
                                      date: ex.date,
                                      category: ex.category || "صيانة",
                                      notes: ex.notes || "",
                                      payment_source: ex.payment_source || "cash_register"
                                    });
                                    setExpenseError("");
                                    setShowExpenseModal(true);
                                  }}
                                  title="تعديل"
                                  className="w-7 h-7 flex items-center justify-center bg-[#b8bcb2] hover:bg-[#222222] hover:text-[#c3c6bb] border border-[#888888] cursor-pointer transition-colors"
                                >
                                  <Edit size={14} strokeWidth={1.5} />
                                </button>
                                <button
                                  onClick={() => handleDeleteExpense(ex.id)}
                                  title="حذف"
                                  className="w-7 h-7 flex items-center justify-center bg-[#b8bcb2] hover:bg-[#222222] hover:text-[#c3c6bb] border border-[#888888] cursor-pointer transition-colors"
                                >
                                  <Trash2 size={14} strokeWidth={1.5} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={7} className="py-8 text-center text-[#555555] font-bold">
                            {expenses.length === 0 ? "لا توجد مصروفات مسجلة خلال الفترة المحددة." : "لا توجد مصروفات تطابق معايير البحث والفلترة."}
                          </td>
                        </tr>
                      )}
                    </tbody>
                    {filteredExpenses.length > 0 && (
                      <tfoot>
                        <tr className="bg-[#b8bcb2] border-t-2 border-[#222222] font-black text-[#000000]">
                          <td className="py-3 px-4">إجمالي المصروفات المعروضة:</td>
                          <td className="py-3 px-4 text-center font-mono font-black text-red-700">
                            -{(filteredExpenses.reduce((sum, e) => sum + Number(e.amount || 0), 0)).toFixed(2)} ج.م
                          </td>
                          <td colSpan={5} className="py-3 px-4 text-left text-[#555555] text-[11px]">
                            {filteredExpenses.length} من أصل {expenses.length} بند
                          </td>
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              </div>
            </motion.div>
          )}

          {/* TAB 4: Sales Charts */}
          {activeTab === "sales_charts" && (
            <motion.div
              key="sales_charts"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="space-y-4"
            >
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center bg-[#c3c6bb] p-4 border border-[#222222] text-right gap-3">
                <div>
                  <h3 className="font-extrabold text-sm text-[#000000]">رسم بياني لحجم المبيعات</h3>
                  <p className="text-xs text-[#555555] font-semibold mt-0.5">تحليل توزع المبيعات بالساعات أو الأيام</p>
                </div>
                
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-2 bg-[#b8bcb2] p-1 border border-[#888888]">
                    <button
                      onClick={() => setChartViewType("hourly")}
                      className={`px-3 py-1 text-xs font-bold cursor-pointer ${
                        chartViewType === "hourly" ? "bg-[#222222] text-[#c3c6bb]" : "text-[#000000]"
                      }`}
                    >
                      ساعات اليوم
                    </button>
                    <button
                      onClick={() => setChartViewType("daily")}
                      className={`px-3 py-1 text-xs font-bold cursor-pointer ${
                        chartViewType === "daily" ? "bg-[#222222] text-[#c3c6bb]" : "text-[#000000]"
                      }`}
                    >
                      الأيام
                    </button>
                  </div>
                  
                  {chartViewType === "hourly" && (
                    <input
                      type="date"
                      value={chartDate}
                      onChange={(e) => setChartDate(e.target.value)}
                      className="h-8 bg-[#b8bcb2] border border-[#888888] px-2 text-xs font-bold text-[#000000] focus:outline-none focus:border-[#222222]"
                    />
                  )}
                </div>
              </div>

              <div className="bg-[#c3c6bb] border border-[#222222] p-4 h-[350px]">
                {chartDataArray.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartDataArray} margin={{ top: 15, right: 15, left: 15, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="2 2" vertical={false} stroke="#888888" />
                      <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#000000', fontWeight: 'bold' }} dy={5} />
                      <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#000000', fontWeight: 'bold' }} dx={-5} />
                      <RechartsTooltip 
                        contentStyle={{ backgroundColor: '#c3c6bb', border: '1px solid #222222', borderRadius: '0px', fontSize: '11px', fontWeight: 'bold', color: '#000000' }} 
                        itemStyle={{ color: '#000000' }}
                        formatter={(value: number) => [`${value.toFixed(2)} ج.م`, "المبيعات"]}
                      />
                      <Bar dataKey="المبيعات" fill="#222222" maxBarSize={40} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center text-[#555555]">
                    <LineChartIcon size={36} strokeWidth={1.5} className="mb-2 text-[#222222]" />
                    <p className="font-bold text-xs">لا توجد سجلات مبيعات بالفترة المحددة.</p>
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {activeTab === "detailed_sales_report" && detailedSalesData && (
            <motion.div
              key="detailed_sales_report"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="space-y-6"
            >
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center bg-[#c3c6bb] p-4 border border-[#222222] text-right gap-3">
                <div>
                  <h3 className="font-extrabold text-sm text-[#000000]">تقرير المبيعات التفصيلي للمنتجات</h3>
                  <p className="text-xs text-[#555555] font-semibold mt-0.5">تفصيل المبيعات بشكل يومي مع إجماليات كل صنف</p>
                </div>
                <div className="flex gap-2 no-print w-full sm:w-auto">
                  <button
                    disabled={isExportingPdf}
                    onClick={handleExportPdf}
                    className="h-10 px-6 bg-[#222222] hover:bg-[#000000] text-[#c3c6bb] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer w-full sm:w-auto border border-[#000000] disabled:opacity-60"
                  >
                    <Printer size={18} />
                    <span>{isExportingPdf ? "جاري تجهيز وتحميل ملف PDF..." : "تصدير PDF / طباعة التقرير"}</span>
                  </button>
                </div>
              </div>

              {/* Print-friendly container for detailed report */}
              <div className="bg-[#c3c6bb] border border-[#222222] p-4 sm:p-6 printable-a4-report w-full !relative !border-none !p-0 sm:!p-6" style={{ position: "relative", direction: "rtl" }} dir="rtl" id="detailed-sales-print-area">
                <div className="text-center mb-8 hidden print:block border-b-2 border-[#222222] pb-6">
                  <h1 className="text-2xl font-black mb-2 uppercase tracking-wider">YMARKET SYSTEM</h1>
                  <h2 className="text-xl font-bold mb-2">{localStorage.getItem("supermarket_market_name") || "سوبر ماركت"}</h2>
                  <h3 className="text-lg font-bold mb-4 bg-[#222222] text-[#c3c6bb] inline-block px-4 py-1">تقرير المبيعات التفصيلي للمنتجات</h3>
                  <p className="text-sm font-bold text-[#555555]">عن الفترة من: {startDate} إلى: {endDate}</p>
                </div>

                <div className="space-y-8">
                  {detailedSalesData.daily.map((dayObj, idx) => (
                    <div key={idx} className="space-y-3">
                      <div className="bg-[#b8bcb2] border-b-2 border-[#222222] p-2 flex justify-between items-center text-sm font-black text-[#000000]">
                        <span>{dayObj.dayName} - {dayObj.date}</span>
                        <span>إجمالي اليوم: {dayObj.total.toFixed(2)} ج.م</span>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-right text-xs">
                          <thead>
                            <tr className="border-b border-[#888888]">
                              <th className="py-2 px-2 font-bold text-[#555555]">المنتج</th>
                              <th className="py-2 px-2 font-bold text-[#555555] text-center w-24">الكمية المباعة</th>
                              <th className="py-2 px-2 font-bold text-[#555555] text-left w-32">إجمالي المبيعات</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#888888]/30 text-[#000000] font-bold">
                            {dayObj.items.map((item, i) => (
                              <tr key={i} className="hover:bg-[#b8bcb2] transition-colors">
                                <td className="py-2 px-2">{item.name}</td>
                                <td className="py-2 px-2 text-center">{item.qty}</td>
                                <td className="py-2 px-2 text-left">{item.total.toFixed(2)} ج.م</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ))}

                  {detailedSalesData.daily.length === 0 && (
                    <div className="text-center text-[#555555] font-bold py-6 text-xs">
                      لا توجد مبيعات في الفترة المحددة
                    </div>
                  )}

                  {detailedSalesData.daily.length > 0 && (
                    <div className="mt-8 pt-6 border-t-4 border-[#222222] space-y-4">
                      <div className="text-center mb-4">
                        <h3 className="text-lg font-black text-[#000000]">ملخص المبيعات التفصيلي للفترة بالكامل</h3>
                      </div>
                      
                      <div className="overflow-x-auto">
                        <table className="w-full text-right text-xs bg-[#b8bcb2] border border-[#222222]">
                          <thead>
                            <tr className="bg-[#222222] text-[#c3c6bb]">
                              <th className="py-2.5 px-3 font-bold">اليوم والتاريخ</th>
                              <th className="py-2.5 px-3 font-bold text-left w-40">القيمة الإجمالية</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#888888] text-[#000000] font-bold">
                            {detailedSalesData.daily.map((dayObj, i) => (
                              <tr key={i}>
                                <td className="py-2 px-3">{dayObj.dayName} - {dayObj.date}</td>
                                <td className="py-2 px-3 text-left font-black">{dayObj.total.toFixed(2)} ج.م</td>
                              </tr>
                            ))}
                          </tbody>
                          <tfoot>
                            <tr className="bg-[#222222] text-[#c3c6bb] text-sm">
                              <td className="py-3 px-3 font-black text-left">المبيعات الإجمالية النهائية:</td>
                              <td className="py-3 px-3 font-black text-left">{detailedSalesData.totalPeriod.toFixed(2)} ج.م</td>
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          )}

        </AnimatePresence>
      )}

      {/* Partner Modal */}
      {showPartnerModal && (
        <div className="fixed inset-0 bg-[#000000]/60 flex justify-center items-center p-4 z-50 text-right no-print">
          <div className="bg-[#c3c6bb] border border-[#222222] p-4 w-full max-w-sm relative space-y-3 font-sans">
            <button
              onClick={() => setShowPartnerModal(false)}
              className="absolute top-3 left-3 w-8 h-8 flex items-center justify-center bg-[#b8bcb2] hover:bg-[#222222] hover:text-[#c3c6bb] border border-[#888888] cursor-pointer"
            >
              <X size={16} />
            </button>

            <h3 className="font-extrabold text-sm text-[#000000] border-b border-[#888888] pb-2">
              {partnerForm.id > 0 ? "تعديل بيانات الشريك" : "إضافة شريك جديد"}
            </h3>

            {partnerError && (
              <p className="bg-[#b8bcb2] text-[#000000] border border-[#222222] p-2 text-xs font-bold">{partnerError}</p>
            )}

            <form onSubmit={handleSavePartner} className="space-y-3 text-xs font-bold">
              <div>
                <label className="block text-[#000000] mb-1">اسم الشريك</label>
                <input
                  type="text"
                  required
                  value={partnerForm.name}
                  onChange={(e) => setPartnerForm({ ...partnerForm, name: e.target.value })}
                  placeholder="اسم الشريك..."
                  className="w-full h-9 bg-[#b8bcb2] border border-[#888888] px-3 text-right text-xs font-bold text-[#000000] focus:outline-none focus:border-[#222222]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2">
                <div>
                  <label className="block text-[#000000] mb-1">نسبة المبيعات (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.1"
                    value={partnerForm.purchase_percentage !== undefined ? partnerForm.purchase_percentage : 0}
                    onChange={(e) => setPartnerForm({ ...partnerForm, purchase_percentage: e.target.value === "" ? 0 : (parseFloat(e.target.value) || 0) })}
                    className="w-full h-9 bg-[#b8bcb2] border border-[#888888] px-3 text-right text-xs font-bold text-[#000000] focus:outline-none focus:border-[#222222]"
                  />
                  <span className="text-[10px] text-[#555555] block mt-0.5 font-normal">حصة من إجمالي مبيعات الفترة (مسموح 0%)</span>
                </div>
                <div>
                  <label className="block text-[#000000] mb-1">نسبة الأرباح (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.1"
                    value={partnerForm.fixed_profit_percentage !== undefined ? partnerForm.fixed_profit_percentage : 0}
                    onChange={(e) => setPartnerForm({ ...partnerForm, fixed_profit_percentage: e.target.value === "" ? 0 : (parseFloat(e.target.value) || 0) })}
                    className="w-full h-9 bg-[#b8bcb2] border border-[#888888] px-3 text-right text-xs font-bold text-[#000000] focus:outline-none focus:border-[#222222]"
                  />
                  <span className="text-[10px] text-[#555555] block mt-0.5 font-normal">حصة من صافي أرباح الفترة (مسموح 0%)</span>
                </div>
              </div>

              <button
                type="submit"
                className="w-full h-9 bg-[#222222] hover:bg-[#000000] text-[#c3c6bb] font-bold text-xs transition-colors cursor-pointer mt-2"
              >
                {partnerForm.id > 0 ? "حفظ التعديلات" : "إضافة الشريك"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Expense Modal */}
      {showExpenseModal && (
        <div className="fixed inset-0 bg-[#000000]/60 flex justify-center items-center p-4 z-50 text-right no-print">
          <div className="bg-[#c3c6bb] border border-[#222222] p-4 w-full max-w-sm relative space-y-3 font-sans">
            <button
              onClick={() => setShowExpenseModal(false)}
              className="absolute top-3 left-3 w-8 h-8 flex items-center justify-center bg-[#b8bcb2] hover:bg-[#222222] hover:text-[#c3c6bb] border border-[#888888] cursor-pointer"
            >
              <X size={16} />
            </button>

            <h3 className="font-extrabold text-sm text-[#000000] border-b border-[#888888] pb-2">
              {expenseForm.id > 0 ? "تعديل قيد المصروف" : "تسجيل مصروف جديد"}
            </h3>

            {expenseError && (
              <p className="bg-[#b8bcb2] text-[#000000] border border-[#222222] p-2 text-xs font-bold">{expenseError}</p>
            )}

            <form onSubmit={handleSaveExpense} className="space-y-3 text-xs font-bold">

                <div>
                  <label className="block text-[#000000] mb-1">مصدر الدفع</label>
                  <select
                    value={expenseForm.payment_source || "cash_register"}
                    onChange={(e) => setExpenseForm({ ...expenseForm, payment_source: e.target.value })}
                    className="w-full h-9 bg-[#b8bcb2] border border-[#888888] px-2 text-right text-xs font-bold text-[#000000] cursor-pointer focus:outline-none focus:border-[#222222]"
                  >
                    <option value="cash_register">درج الكاشير</option>
                    <option value="main_safe">الخزينة الرئيسية</option>
                  </select>
                </div>

              <div>
                <label className="block text-[#000000] mb-1">عنوان المصروف</label>
                <input
                  type="text"
                  required
                  value={expenseForm.title}
                  onChange={(e) => setExpenseForm({ ...expenseForm, title: e.target.value })}
                  placeholder="عنوان المصروف..."
                  className="w-full h-9 bg-[#b8bcb2] border border-[#888888] px-3 text-right text-xs font-bold text-[#000000] focus:outline-none focus:border-[#222222]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2">
                <div>
                  <label className="block text-[#000000] mb-1">المبلغ (ج.م)</label>
                  <input
                    type="number"
                    required
                    min="0"
                    step="0.1"
                    value={expenseForm.amount || ""}
                    onChange={(e) => setExpenseForm({ ...expenseForm, amount: parseFloat(e.target.value) || 0 })}
                    className="w-full h-9 bg-[#b8bcb2] border border-[#888888] px-3 text-right text-xs font-bold text-[#000000] focus:outline-none focus:border-[#222222]"
                  />
                </div>
                <div>
                  <label className="block text-[#000000] mb-1">التصنيف</label>
                  <select
                    value={expenseForm.category}
                    onChange={(e) => setExpenseForm({ ...expenseForm, category: e.target.value })}
                    className="w-full h-9 bg-[#b8bcb2] border border-[#888888] px-2 text-right text-xs font-bold text-[#000000] cursor-pointer focus:outline-none focus:border-[#222222]"
                  >
                    <option value="صيانة">صيانة عامة</option>
                    <option value="شراء جهاز">شراء معدات</option>
                    <option value="بناء">تجهيزات المتجر</option>
                    <option value="برمجيات ورخص">تراخيص وبرامج</option>
                    <option value="كهرباء ومرافق">فواتير ومرافق</option>
                    <option value="رواتب">رواتب وأجور</option>
                    <option value="أخرى">مصروفات أخرى</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[#000000] mb-1">تاريخ الإنفاق</label>
                <input
                  type="date"
                  required
                  value={expenseForm.date}
                  onChange={(e) => setExpenseForm({ ...expenseForm, date: e.target.value })}
                  className="w-full h-9 bg-[#b8bcb2] border border-[#888888] px-3 text-right text-xs font-bold text-[#000000] focus:outline-none focus:border-[#222222]"
                />
              </div>

              <div>
                <label className="block text-[#000000] mb-1">ملاحظات</label>
                <textarea
                  value={expenseForm.notes}
                  onChange={(e) => setExpenseForm({ ...expenseForm, notes: e.target.value })}
                  placeholder="ملاحظات..."
                  rows={2}
                  className="w-full bg-[#b8bcb2] border border-[#888888] p-2 text-right text-xs font-bold text-[#000000] focus:outline-none focus:border-[#222222]"
                />
              </div>

              <button
                type="submit"
                className="w-full h-9 bg-[#222222] hover:bg-[#000000] text-[#c3c6bb] font-bold text-xs transition-colors cursor-pointer mt-2"
              >
                {expenseForm.id > 0 ? "حفظ التعديلات" : "تسجيل المصروف"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Print Thermal Modal */}
      {showPrintModal && (
        <div className="fixed inset-0 bg-[#000000]/60 flex justify-center items-center p-4 z-50 no-print">
          <div className="bg-[#c3c6bb] border border-[#222222] p-4 w-full max-w-sm relative font-sans space-y-3">
            <button
              onClick={() => setShowPrintModal(false)}
              className="absolute top-3 left-3 w-8 h-8 flex items-center justify-center bg-[#b8bcb2] hover:bg-[#222222] hover:text-[#c3c6bb] border border-[#888888] cursor-pointer"
            >
              <X size={16} />
            </button>

            <h3 className="text-xs font-black text-[#000000] text-center">معاينة طباعة التقرير (80mm)</h3>

            <div className="max-h-[350px] overflow-y-auto border border-[#222222] p-2 bg-white flex justify-center">
              <div
                id="reports-80mm-thermal-area"
                className="bg-white p-3 font-sans text-black space-y-3 printable-receipt text-right border"
                style={{ direction: "rtl", width: "80mm", minWidth: "80mm", maxWidth: "80mm" }}
              >
                {printScope.type === "partner" ? (() => {
                  const p = partnersShares.find(item => item.id === printScope.partnerId) || partnersShares[0];
                  if (!p) return <div>لا توجد بيانات للشريك</div>;
                  return (
                    <>
                      <div className="text-center space-y-0.5 border-b border-black pb-2 text-xs">
                        <h4 className="font-bold">{localStorage.getItem("supermarket_market_name") || "سوبرماركت المدينة المنورة"}</h4>
                        <p className="text-[11px] font-black text-black">كشف مستحقات شريك</p>
                        <p className="text-xs font-bold text-black border border-black py-0.5 mt-1 bg-gray-100">{p.name}</p>
                        <p className="text-[10px] text-gray-700 font-semibold mt-1">عن الفترة: من {startDate} إلى {endDate}</p>
                      </div>

                      <div className="space-y-1.5 text-xs border-b border-black pb-2">
                        <div className="flex justify-between text-gray-700">
                          <span>إجمالي مبيعات المتجر:</span>
                          <span className="font-bold font-mono">{(totalSales || 0).toFixed(2)} ج.م</span>
                        </div>
                        <div className="flex justify-between text-gray-700">
                          <span>صافي أرباح المتجر:</span>
                          <span className="font-bold font-mono">{(netProfitAfterCashier || 0).toFixed(2)} ج.م</span>
                        </div>
                      </div>

                      <div className="space-y-2 text-xs border-b border-black pb-2">
                        {/* Sales Share Block */}
                        <div className="border border-black p-1.5 bg-gray-50 space-y-1">
                          <div className="font-bold flex justify-between border-b border-gray-300 pb-0.5">
                            <span>١. مستحقات المبيعات:</span>
                            <span>نسبة {p.purchase_percentage || 0}%</span>
                          </div>
                          <div className="flex justify-between font-black">
                            <span>مبلغ المبيعات المستحق:</span>
                            <span className="font-mono text-sm">{(p.salesShare || 0).toFixed(2)} ج.م</span>
                          </div>
                        </div>

                        {/* Profit Share Block */}
                        <div className="border border-black p-1.5 bg-gray-50 space-y-1">
                          <div className="font-bold flex justify-between border-b border-gray-300 pb-0.5">
                            <span>٢. مستحقات الأرباح:</span>
                            <span>نسبة {p.fixed_profit_percentage || 0}%</span>
                          </div>
                          <div className="flex justify-between">
                            <span>إجمالي حصة الأرباح:</span>
                            <span className="font-mono">{(p.netProfitShare || 0).toFixed(2)} ج.م</span>
                          </div>
                          {p.cashierDeductionShare > 0 && (
                            <div className="flex justify-between text-red-600 font-semibold text-[11px]">
                              <span>خصم عمولة الكاشير:</span>
                              <span className="font-mono">-{(p.cashierDeductionShare || 0).toFixed(2)} ج.م</span>
                            </div>
                          )}
                          <div className="flex justify-between font-black border-t border-gray-300 pt-0.5">
                            <span>صافي الأرباح المستحق:</span>
                            <span className="font-mono text-sm">{Math.max(0, (p.netProfitShare || 0) - (p.cashierDeductionShare || 0)).toFixed(2)} ج.م</span>
                          </div>
                        </div>
                      </div>

                      <div className="text-[9px] text-gray-600 space-y-3 pt-2 text-center">
                        <div className="flex justify-between pt-4">
                          <span>توقيع المحاسب: .............</span>
                          <span>توقيع الشريك: .............</span>
                        </div>
                        <p>{new Date().toLocaleString("ar-EG")}</p>
                      </div>
                    </>
                  );
                })() : (
                  <>
                    <div className="text-center space-y-0.5 border-b border-black pb-2 text-xs">
                      <h4 className="font-bold">{localStorage.getItem("supermarket_market_name") || "سوبرماركت المدينة المنورة"}</h4>
                      <p className="text-[10px] text-gray-600">تقرير مالي وإحصائي</p>
                      <p className="text-[10px] text-black font-semibold">من {startDate} إلى {endDate}</p>
                    </div>

                    <div className="space-y-1 text-xs border-b border-black pb-2 font-bold">
                      <div className="flex justify-between"><span>المبيعات:</span> <span>{(totalSales || 0).toFixed(2)} ج.م</span></div>
                      <div className="flex justify-between"><span>المشتريات:</span> <span>{(totalPurchases || 0).toFixed(2)} ج.م</span></div>
                      <div className="flex justify-between"><span>المصروفات:</span> <span>-{(totalExpensesSum || 0).toFixed(2)} ج.م</span></div>
                      <div className="flex justify-between font-black text-sm border-t border-black pt-1"><span>صافي الربح:</span> <span>{(netProfit || 0).toFixed(2)} ج.م</span></div>
                    </div>
                  </>
                )}
              </div>
            </div>

            <button
              onClick={async () => {
                const node = document.getElementById("modal-print-container") || document.body;
                try {
                  const { toPng } = await import("html-to-image");
                  const dataUrl = await toPng(node, { backgroundColor: "#ffffff" });
                  const link = document.createElement("a");
                  link.download = "مستند.png";
                  link.href = dataUrl;
                  link.click();
                } catch (e) {
                  alert("تعذر حفظ الصورة: " + e.message);
                }
              }}
              className="w-full h-9 bg-[#222222] hover:bg-[#000000] text-[#c3c6bb] font-bold text-xs transition-colors cursor-pointer flex items-center justify-center gap-2"
            >
              <Printer size={16} strokeWidth={1.5} />
              <span>حفظ المستند كصورة</span>
            </button>
          </div>
        </div>
      )}

    </div>
  );
}
