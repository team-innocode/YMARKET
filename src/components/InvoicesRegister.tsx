import React, { useState, useEffect, useMemo } from "react";
import { User } from "../types";
import { 
  Printer, 
  Search, 
  X, 
  Edit2, 
  Save, 
  Calendar, 
  RotateCcw, 
  Download, 
  Filter, 
  FileText, 
  DollarSign, 
  Layers, 
  CheckCircle2, 
  AlertCircle,
  Eye,
  ChevronDown,
  ChevronUp,
  Package,
  Clock,
  User as UserIcon,
  Tag
} from "lucide-react";

interface InvoicesRegisterProps {
  currentUser: User | null;
}

export default function InvoicesRegister({ currentUser }: InvoicesRegisterProps) {
  const [filterType, setFilterType] = useState<"all" | "sales" | "purchases">("all");
  const [datePreset, setDatePreset] = useState<"all" | "today" | "yesterday" | "week" | "month" | "custom">("all");
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [paymentSourceFilter, setPaymentSourceFilter] = useState<string>("all");

  const [invoices, setInvoices] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [printData, setPrintData] = useState<any>(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editData, setEditData] = useState<any>(null);

  // Invoice Items Expansion & Detail Modal States
  const [expandedInvoiceIds, setExpandedInvoiceIds] = useState<number[]>([]);
  const [invoiceItemsMap, setInvoiceItemsMap] = useState<Record<number, any[]>>({});
  const [loadingInvoiceId, setLoadingInvoiceId] = useState<number | null>(null);
  const [viewDetailsModal, setViewDetailsModal] = useState<{ invoice: any; items: any[] } | null>(null);

  const setDateRangeByPreset = (preset: "all" | "today" | "yesterday" | "week" | "month" | "custom") => {
    setDatePreset(preset);
    const today = new Date();
    const formatDate = (d: Date) => {
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    };

    if (preset === "all") {
      setStartDate("");
      setEndDate("");
    } else if (preset === "today") {
      const dStr = formatDate(today);
      setStartDate(dStr);
      setEndDate(dStr);
    } else if (preset === "yesterday") {
      const y = new Date();
      y.setDate(today.getDate() - 1);
      const dStr = formatDate(y);
      setStartDate(dStr);
      setEndDate(dStr);
    } else if (preset === "week") {
      const w = new Date();
      w.setDate(today.getDate() - 7);
      setStartDate(formatDate(w));
      setEndDate(formatDate(today));
    } else if (preset === "month") {
      const firstDay = new Date(today.getFullYear(), today.getMonth(), 1);
      setStartDate(formatDate(firstDay));
      setEndDate(formatDate(today));
    }
  };

  const resetAllFilters = () => {
    setFilterType("all");
    setDatePreset("all");
    setStartDate("");
    setEndDate("");
    setSearchTerm("");
    setStatusFilter("all");
    setPaymentSourceFilter("all");
  };

  const fetchInvoices = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filterType !== "all") params.append("type", filterType);
      if (startDate) params.append("startDate", startDate);
      if (endDate) params.append("endDate", endDate);
      if (statusFilter !== "all") params.append("status", statusFilter);
      if (paymentSourceFilter !== "all") params.append("paymentSource", paymentSourceFilter);
      if (searchTerm.trim()) params.append("search", searchTerm.trim());

      const res = await fetch(`/api/invoices?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setInvoices(data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  // Toggle Row Expansion and fetch invoice items if not loaded
  const handleToggleExpand = async (invoiceId: number) => {
    if (expandedInvoiceIds.includes(invoiceId)) {
      setExpandedInvoiceIds(expandedInvoiceIds.filter(id => id !== invoiceId));
    } else {
      setExpandedInvoiceIds([...expandedInvoiceIds, invoiceId]);
      if (!invoiceItemsMap[invoiceId]) {
        setLoadingInvoiceId(invoiceId);
        try {
          const res = await fetch(`/api/invoices/${invoiceId}`);
          if (res.ok) {
            const data = await res.json();
            setInvoiceItemsMap(prev => ({ ...prev, [invoiceId]: data.items || [] }));
          }
        } catch (err) {
          console.error(err);
        } finally {
          setLoadingInvoiceId(null);
        }
      }
    }
  };

  // Open Full Invoice Items Modal
  const handleOpenDetailsModal = async (invoiceId: number) => {
    setLoadingInvoiceId(invoiceId);
    try {
      const res = await fetch(`/api/invoices/${invoiceId}`);
      if (res.ok) {
        const data = await res.json();
        setInvoiceItemsMap(prev => ({ ...prev, [invoiceId]: data.items || [] }));
        setViewDetailsModal(data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingInvoiceId(null);
    }
  };

  useEffect(() => {
    fetchInvoices();
  }, [filterType, startDate, endDate, statusFilter, paymentSourceFilter]);

  // Handle Search input with slight delay or enter
  useEffect(() => {
    const timer = setTimeout(() => {
      fetchInvoices();
    }, 250);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  // Statistics calculation for the filtered invoices
  const summaryStats = useMemo(() => {
    const count = invoices.length;
    const totalAmount = invoices.reduce((sum, inv) => sum + (Number(inv.total) || 0), 0);
    const totalPaid = invoices.reduce((sum, inv) => sum + (Number(inv.paid) || 0), 0);
    const totalRemaining = invoices.reduce((sum, inv) => sum + (Number(inv.remaining) || 0), 0);
    return { count, totalAmount, totalPaid, totalRemaining };
  }, [invoices]);

  const handleExportCSV = () => {
    if (invoices.length === 0) {
      alert("لا توجد فواتير لتصديرها.");
      return;
    }
    let csvContent = "\uFEFF"; // UTF-8 BOM
    csvContent += "رقم الفاتورة,النوع,العميل / المورد,التاريخ,الحالة,مصدر الدفع,الإجمالي الفرعي,الضريبة,الخصم,الإجمالي النهائي,المدفوع,المتبقي\n";

    invoices.forEach((inv) => {
      const typeLabel = inv.type === "sales" ? "مبيعات" : "مشتريات";
      const statusLabel = inv.status === "returned" ? "مرتجع كلي" : inv.status === "partial_returned" ? "مرتجع جزئي" : "معتمدة";
      const paymentSourceLabel = inv.payment_source === "main_safe" ? "الخزنة الرئيسية" : "درج الكاشير";
      csvContent += `"${inv.invoice_number}","${typeLabel}","${inv.customer_supplier_name || ""}","${inv.date}","${statusLabel}","${paymentSourceLabel}",${inv.subtotal || inv.total || 0},${inv.tax || 0},${inv.discount || 0},${inv.total || 0},${inv.paid || 0},${inv.remaining || 0}\n`;
    });

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `سجل_الفواتير_${new Date().toISOString().split("T")[0]}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleOpenEditModal = async (invoiceId: number) => {
    try {
      const res = await fetch(`/api/invoices/${invoiceId}`);
      if (res.ok) {
        const { invoice } = await res.json();
        const sub = invoice.subtotal || invoice.total || 0;
        const disc = invoice.discount || 0;
        const discPct = sub > 0 ? Number(((disc / sub) * 100).toFixed(2)) : 0;
        setEditData({
          id: invoice.id,
          invoice_number: invoice.invoice_number,
          customer_supplier_name: invoice.customer_supplier_name || "",
          payment_source: invoice.payment_source || "cash_register",
          type: invoice.type,
          subtotal: sub,
          tax: invoice.tax || 0,
          discount: disc,
          discount_percent: discPct,
          total: invoice.total,
          paid: invoice.paid || 0,
          remaining: invoice.remaining || 0
        });
        setShowEditModal(true);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleSaveEdit = async () => {
    if (!editData) return;
    try {
      const res = await fetch(`/api/invoices/${editData.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_supplier_name: editData.customer_supplier_name,
          payment_source: editData.payment_source,
          tax: editData.tax,
          discount: editData.discount,
          total: editData.total,
          paid: editData.paid,
          remaining: Math.max(0, editData.total - editData.paid),
          user_name: currentUser?.name
        })
      });
      if (res.ok) {
        setShowEditModal(false);
        setEditData(null);
        fetchInvoices();
        alert("تم تعديل الفاتورة بنجاح وحفظ كافة البيانات المحاسبية");
      } else {
        const d = await res.json();
        alert(d.error || "خطأ أثناء التعديل");
      }
    } catch (err) {
      alert("خطأ في الاتصال");
    }
  };

  const handleReprintInvoice = async (invoiceId: number) => {
    try {
      const res = await fetch(`/api/invoices/${invoiceId}`);
      if (res.ok) {
        const { invoice, items } = await res.json();
        setPrintData({
          type: invoice.type,
          invoice_number: invoice.invoice_number,
          date: invoice.date,
          customer_supplier_name: invoice.customer_supplier_name,
          payment_source: invoice.payment_source,
          subtotal: invoice.subtotal || invoice.total,
          tax: invoice.tax || 0,
          discount: invoice.discount || 0,
          total: invoice.total,
          paid: invoice.paid || invoice.total,
          remaining: invoice.remaining || 0,
          items: items
        });
        setShowPrintModal(true);
      }
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="flex-1 flex flex-col bg-[#c3c6bb] overflow-hidden font-sans" style={{ direction: "rtl" }}>
      {/* Header */}
      <header className="bg-[#c3c6bb] p-4 border-b border-[#222222] shrink-0 flex flex-wrap justify-between items-center gap-3 no-print">
        <div className="flex items-center gap-3">
          <div className="bg-[#222222] p-2.5 text-[#c3c6bb]">
            <Search size={22} strokeWidth={1.5} />
          </div>
          <div>
            <h2 className="text-lg font-black text-[#000000]">سجل الفواتير الشامل</h2>
            <p className="text-xs text-[#555555] font-bold mt-0.5">البحث والفلترة والتدقيق المحاسبي لفواتير المبيعات والمشتريات</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleExportCSV}
            className="h-9 px-3 bg-[#b8bcb2] hover:bg-[#222222] hover:text-[#c3c6bb] border border-[#888888] text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
            title="تصدير كشف الفواتير"
          >
            <Download size={15} strokeWidth={1.5} />
            <span>تصدير Excel/CSV</span>
          </button>
          <button
            onClick={resetAllFilters}
            className="h-9 px-3 bg-[#b8bcb2] hover:bg-[#222222] hover:text-[#c3c6bb] border border-[#888888] text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
            title="إعادة تعيين كافة الفلاتر"
          >
            <RotateCcw size={15} strokeWidth={1.5} />
            <span>إعادة ضبط</span>
          </button>
        </div>
      </header>

      {/* Filter Control Box */}
      <div className="bg-[#b8bcb2] p-4 border-b border-[#888888] space-y-3 shrink-0 no-print">
        {/* Row 1: Invoice Type Tabs & Quick Date Range Presets */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Invoice Type */}
          <div className="flex gap-1 bg-[#c3c6bb] p-1 border border-[#888888]">
            <button
              onClick={() => setFilterType("all")}
              className={`px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                filterType === "all" ? "bg-[#222222] text-[#c3c6bb]" : "text-[#000000] hover:bg-[#b8bcb2]"
              }`}
            >
              كافة الفواتير
            </button>
            <button
              onClick={() => setFilterType("sales")}
              className={`px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                filterType === "sales" ? "bg-[#222222] text-[#c3c6bb]" : "text-[#000000] hover:bg-[#b8bcb2]"
              }`}
            >
              فواتير المبيعات
            </button>
            <button
              onClick={() => setFilterType("purchases")}
              className={`px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                filterType === "purchases" ? "bg-[#222222] text-[#c3c6bb]" : "text-[#000000] hover:bg-[#b8bcb2]"
              }`}
            >
              فواتير المشتريات
            </button>
          </div>

          {/* Quick Date Presets */}
          <div className="flex flex-wrap items-center gap-1 text-xs font-bold">
            <span className="text-[#555555] ml-1 flex items-center gap-1">
              <Calendar size={14} strokeWidth={1.5} />
              <span>الفترة:</span>
            </span>
            <button
              onClick={() => setDateRangeByPreset("all")}
              className={`px-2.5 py-1 border transition-colors cursor-pointer ${
                datePreset === "all" ? "bg-[#222222] text-[#c3c6bb] border-[#000000]" : "bg-[#c3c6bb] text-[#000000] border-[#888888] hover:bg-white"
              }`}
            >
              الكل
            </button>
            <button
              onClick={() => setDateRangeByPreset("today")}
              className={`px-2.5 py-1 border transition-colors cursor-pointer ${
                datePreset === "today" ? "bg-[#222222] text-[#c3c6bb] border-[#000000]" : "bg-[#c3c6bb] text-[#000000] border-[#888888] hover:bg-white"
              }`}
            >
              اليوم
            </button>
            <button
              onClick={() => setDateRangeByPreset("yesterday")}
              className={`px-2.5 py-1 border transition-colors cursor-pointer ${
                datePreset === "yesterday" ? "bg-[#222222] text-[#c3c6bb] border-[#000000]" : "bg-[#c3c6bb] text-[#000000] border-[#888888] hover:bg-white"
              }`}
            >
              أمس
            </button>
            <button
              onClick={() => setDateRangeByPreset("week")}
              className={`px-2.5 py-1 border transition-colors cursor-pointer ${
                datePreset === "week" ? "bg-[#222222] text-[#c3c6bb] border-[#000000]" : "bg-[#c3c6bb] text-[#000000] border-[#888888] hover:bg-white"
              }`}
            >
              آخر ٧ أيام
            </button>
            <button
              onClick={() => setDateRangeByPreset("month")}
              className={`px-2.5 py-1 border transition-colors cursor-pointer ${
                datePreset === "month" ? "bg-[#222222] text-[#c3c6bb] border-[#000000]" : "bg-[#c3c6bb] text-[#000000] border-[#888888] hover:bg-white"
              }`}
            >
              هذا الشهر
            </button>
          </div>
        </div>

        {/* Row 2: Search, Date From/To, Status, Payment Source */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-2 text-xs font-bold">
          {/* Instant Search */}
          <div className="md:col-span-2 relative">
            <label className="block text-[#000000] mb-1">بحث برقم الفاتورة أو الطرف أو الملاحظات</label>
            <div className="relative">
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="رقم الفاتورة، اسم العميل / المورد..."
                className="w-full h-9 bg-[#c3c6bb] border border-[#888888] pr-8 pl-3 text-right text-xs font-bold text-[#000000] focus:outline-none focus:border-[#222222]"
              />
              <Search size={15} strokeWidth={1.5} className="absolute right-2.5 top-2.5 text-[#555555]" />
              {searchTerm && (
                <button
                  onClick={() => setSearchTerm("")}
                  className="absolute left-2 top-2 text-[#555555] hover:text-[#000000]"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>

          {/* Date From */}
          <div>
            <label className="block text-[#000000] mb-1">من تاريخ</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setDatePreset("custom");
              }}
              className="w-full h-9 bg-[#c3c6bb] border border-[#888888] px-2 text-xs font-bold text-[#000000] focus:outline-none focus:border-[#222222] font-mono"
            />
          </div>

          {/* Date To */}
          <div>
            <label className="block text-[#000000] mb-1">إلى تاريخ</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setDatePreset("custom");
              }}
              className="w-full h-9 bg-[#c3c6bb] border border-[#888888] px-2 text-xs font-bold text-[#000000] focus:outline-none focus:border-[#222222] font-mono"
            />
          </div>

          {/* Status & Payment Source */}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[#000000] mb-1">الحالة</label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full h-9 bg-[#c3c6bb] border border-[#888888] px-1 text-xs font-bold text-[#000000] focus:outline-none focus:border-[#222222]"
              >
                <option value="all">كافة الحالات</option>
                <option value="approved">معتمدة (سارية)</option>
                <option value="remaining">آجل / به متبقي</option>
                <option value="paid">مسددة بالكامل (خالصة)</option>
                <option value="partial_returned">مرتجع جزئي</option>
                <option value="returned">مرتجع كلي</option>
              </select>
            </div>
            <div>
              <label className="block text-[#000000] mb-1">الخزينة</label>
              <select
                value={paymentSourceFilter}
                onChange={(e) => setPaymentSourceFilter(e.target.value)}
                className="w-full h-9 bg-[#c3c6bb] border border-[#888888] px-1 text-xs font-bold text-[#000000] focus:outline-none focus:border-[#222222]"
              >
                <option value="all">كافة الخزائن</option>
                <option value="cash_register">درج الكاشير</option>
                <option value="main_safe">الخزنة الرئيسية</option>
              </select>
            </div>
          </div>
        </div>

        {/* Quick KPI Stats summary bar for filtered invoices */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-[#888888]/60">
          <div className="bg-[#c3c6bb] border border-[#888888] p-2 text-right">
            <span className="text-[11px] text-[#555555] font-bold block">عدد الفواتير المعروضة</span>
            <span className="text-sm font-black font-mono text-[#000000]">{summaryStats.count} فاتورة</span>
          </div>
          <div className="bg-[#c3c6bb] border border-[#888888] p-2 text-right">
            <span className="text-[11px] text-[#555555] font-bold block">إجمالي مبالغ الفواتير</span>
            <span className="text-sm font-black font-mono text-[#000000]">{summaryStats.totalAmount.toFixed(2)} ج.م</span>
          </div>
          <div className="bg-[#c3c6bb] border border-[#888888] p-2 text-right">
            <span className="text-[11px] text-[#555555] font-bold block">إجمالي المدفوع</span>
            <span className="text-sm font-black font-mono text-green-900">{summaryStats.totalPaid.toFixed(2)} ج.م</span>
          </div>
          <div className="bg-[#c3c6bb] border border-[#888888] p-2 text-right">
            <span className="text-[11px] text-[#555555] font-bold block">إجمالي المتبقي (الآجل)</span>
            <span className="text-sm font-black font-mono text-red-900">{summaryStats.totalRemaining.toFixed(2)} ج.م</span>
          </div>
        </div>
      </div>

      {/* Main Content Table */}
      <div className="flex-1 overflow-y-auto p-4 bg-white">
        {loading ? (
          <div className="p-12 text-center text-[#555555] font-bold">جاري تحميل وتحديث سجل الفواتير...</div>
        ) : (
          <div className="border border-[#888888] overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead>
                <tr className="bg-[#222222] text-[#c3c6bb] font-bold border-b border-[#000000]">
                  <th className="py-3 px-3 text-center">رقم الفاتورة</th>
                  <th className="py-3 px-3">النوع</th>
                  <th className="py-3 px-3">الطرف (العميل / المورد)</th>
                  <th className="py-3 px-3">التاريخ والوقت</th>
                  <th className="py-3 px-3">مصدر الدفع</th>
                  <th className="py-3 px-3 text-center">الإجمالي</th>
                  <th className="py-3 px-3 text-center">المدفوع</th>
                  <th className="py-3 px-3 text-center">المتبقي</th>
                  <th className="py-3 px-3 text-center">الحالة</th>
                  <th className="py-3 px-3 text-center no-print">إجراءات ومحتويات الفاتورة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#888888]/40 font-bold text-[#000000]">
                {invoices.length > 0 ? (
                  invoices.map((inv) => {
                    const isExpanded = expandedInvoiceIds.includes(inv.id);
                    const items = invoiceItemsMap[inv.id] || [];
                    const isItemLoading = loadingInvoiceId === inv.id;

                    return (
                      <React.Fragment key={inv.id}>
                        <tr className={`hover:bg-[#b8bcb2] transition-colors ${isExpanded ? "bg-[#b8bcb2]/40" : ""}`}>
                          <td className="py-2.5 px-3 text-center font-mono font-black">
                            <button
                              onClick={() => handleToggleExpand(inv.id)}
                              className="inline-flex items-center gap-1.5 hover:text-[#000000] cursor-pointer font-mono font-black"
                              title="عرض محتويات وأصناف الفاتورة مباشرة"
                            >
                              {isExpanded ? <ChevronUp size={14} className="text-[#222222]" /> : <ChevronDown size={14} className="text-[#555555]" />}
                              <span>{inv.invoice_number}</span>
                            </button>
                          </td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`px-2 py-0.5 text-[10px] font-black border ${
                                inv.type === "sales"
                                  ? "bg-[#222222] text-[#c3c6bb] border-[#000000]"
                                  : "bg-[#b8bcb2] text-[#000000] border-[#888888]"
                              }`}
                            >
                              {inv.type === "sales" ? "مبيعات" : "مشتريات"}
                            </span>
                          </td>
                          <td className="py-2.5 px-3">{inv.customer_supplier_name || "نقدي"}</td>
                          <td className="py-2.5 px-3 font-mono text-[11px] text-[#333333]">{inv.date}</td>
                          <td className="py-2.5 px-3 text-[11px]">
                            {inv.payment_source === "main_safe" ? "الخزنة الرئيسية" : "درج الكاشير"}
                          </td>
                          <td className="py-2.5 px-3 text-center font-mono font-black">
                            {(Number(inv.total) || 0).toFixed(2)} ج.م
                          </td>
                          <td className="py-2.5 px-3 text-center font-mono text-green-900">
                            {(Number(inv.paid) || 0).toFixed(2)} ج.م
                          </td>
                          <td className="py-2.5 px-3 text-center font-mono text-red-900">
                            {(Number(inv.remaining) || 0).toFixed(2)} ج.م
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            {inv.status === "returned" ? (
                              <span className="bg-red-200 text-red-900 border border-red-400 px-2 py-0.5 text-[10px]">
                                مرتجع كلي
                              </span>
                            ) : inv.status === "partial_returned" ? (
                              <span className="bg-orange-200 text-orange-900 border border-orange-400 px-2 py-0.5 text-[10px]">
                                مرتجع جزئي
                              </span>
                            ) : (
                              <span className="bg-green-100 text-green-900 border border-green-300 px-2 py-0.5 text-[10px]">
                                معتمدة
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-center no-print">
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                onClick={() => handleOpenDetailsModal(inv.id)}
                                className="bg-[#222222] text-[#c3c6bb] hover:bg-[#000000] px-2 py-1 font-bold text-xs flex items-center gap-1 cursor-pointer transition-colors"
                                title="عرض محتويات وأصناف الفاتورة بالتفصيل"
                              >
                                <Eye size={13} />
                                <span>المحتويات</span>
                              </button>
                              <button
                                onClick={() => handleReprintInvoice(inv.id)}
                                className="bg-[#b8bcb2] text-[#000000] border border-[#888888] hover:bg-[#888888] px-2 py-1 font-bold text-xs flex items-center gap-1 cursor-pointer transition-colors"
                                title="طباعة إيصال حراري"
                              >
                                <Printer size={13} />
                                <span>طباعة</span>
                              </button>
                              {(currentUser?.role === "admin" || currentUser?.permissions?.includes("edit_invoice")) && (
                                <button
                                  onClick={() => handleOpenEditModal(inv.id)}
                                  className="bg-[#b8bcb2] text-[#000000] border border-[#888888] hover:bg-[#888888] px-2 py-1 font-bold text-xs flex items-center gap-1 cursor-pointer transition-colors"
                                  title="تعديل الفاتورة"
                                >
                                  <Edit2 size={13} />
                                  <span>تعديل</span>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>

                        {/* Inline Accordion Row for Invoice Items */}
                        {isExpanded && (
                          <tr className="bg-[#f2f4ef] border-b-2 border-[#222222]">
                            <td colSpan={10} className="p-3">
                              <div className="bg-white border border-[#888888] p-3 space-y-2">
                                <div className="flex justify-between items-center pb-2 border-b border-[#dddddd]">
                                  <div className="flex items-center gap-2">
                                    <Package size={15} className="text-[#222222]" />
                                    <span className="font-black text-xs text-[#000000]">
                                      محتويات وأصناف الفاتورة #{inv.invoice_number} ({inv.type === "sales" ? "مبيعات" : "مشتريات"})
                                    </span>
                                  </div>
                                  <div className="text-[11px] text-[#555555] font-bold">
                                    <span>محرر الفاتورة: {inv.created_by || "الكاشير العام"}</span>
                                    {inv.notes && <span className="mr-3">| ملاحظات: {inv.notes}</span>}
                                  </div>
                                </div>

                                {isItemLoading ? (
                                  <div className="py-4 text-center text-xs text-[#555555] font-bold">
                                    جاري جلب أصناف الفاتورة...
                                  </div>
                                ) : items.length > 0 ? (
                                  <div className="overflow-x-auto">
                                    <table className="w-full text-right text-xs">
                                      <thead>
                                        <tr className="bg-[#b8bcb2] text-[#000000] font-bold border-b border-[#888888]">
                                          <th className="py-1.5 px-2.5">#</th>
                                          <th className="py-1.5 px-2.5">اسم الصنف</th>
                                          <th className="py-1.5 px-2.5 text-center">الباركود</th>
                                          <th className="py-1.5 px-2.5 text-center">الكمية</th>
                                          <th className="py-1.5 px-2.5 text-center">سعر الوحدة</th>
                                          <th className="py-1.5 px-2.5 text-center">إجمالي البند</th>
                                          {items.some(i => i.returned_quantity > 0) && (
                                            <th className="py-1.5 px-2.5 text-center text-red-800">المرتجع</th>
                                          )}
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-[#eeeeee] font-bold">
                                        {items.map((it: any, idx: number) => (
                                          <tr key={it.id || idx} className="hover:bg-[#f9faf8]">
                                            <td className="py-1.5 px-2.5 font-mono text-center text-[#666666]">{idx + 1}</td>
                                            <td className="py-1.5 px-2.5 text-[#000000]">{it.name || it.item_name}</td>
                                            <td className="py-1.5 px-2.5 text-center font-mono text-[11px] text-[#555555]">{it.barcode || "-"}</td>
                                            <td className="py-1.5 px-2.5 text-center font-mono">{it.quantity} {it.unit || ""}</td>
                                            <td className="py-1.5 px-2.5 text-center font-mono">{(Number(it.price) || 0).toFixed(2)} ج.م</td>
                                            <td className="py-1.5 px-2.5 text-center font-mono font-black text-[#000000]">{(Number(it.total) || (Number(it.quantity) * Number(it.price)) || 0).toFixed(2)} ج.م</td>
                                            {items.some(i => i.returned_quantity > 0) && (
                                              <td className="py-1.5 px-2.5 text-center font-mono text-red-800 font-bold">
                                                {it.returned_quantity > 0 ? `${it.returned_quantity} ${it.unit || ""}` : "-"}
                                              </td>
                                            )}
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                ) : (
                                  <div className="py-3 text-center text-xs text-[#555555] font-bold">
                                    لا توجد تفاصيل أصناف لهذه الفاتورة.
                                  </div>
                                )}
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={10} className="py-12 text-center text-[#555555] font-bold">
                      لا توجد فواتير مطابقة لمعايير البحث والفلترة المحددة.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* EDIT INVOICE MODAL */}
      {showEditModal && editData && (
        <div className="fixed inset-0 bg-[#000000]/60 flex justify-center items-center p-4 z-50">
          <div className="bg-[#c3c6bb] p-5 w-full max-w-md border border-[#222222] relative flex flex-col space-y-4 shadow-2xl">
            <button
              onClick={() => {
                setShowEditModal(false);
                setEditData(null);
              }}
              className="absolute top-3 left-3 w-8 h-8 flex items-center justify-center bg-[#b8bcb2] hover:bg-[#222222] hover:text-[#c3c6bb] border border-[#888888] cursor-pointer"
            >
              <X size={16} />
            </button>
            <h3 className="text-sm font-black border-b border-[#888888] pb-2 text-[#000000]">
              تعديل الفاتورة: {editData.invoice_number}
            </h3>

            <div className="space-y-3 text-xs font-bold">
              <div>
                <label className="block text-[#000000] mb-1">
                  {editData.type === "sales" ? "اسم العميل" : "اسم المورد"}
                </label>
                <input
                  type="text"
                  value={editData.customer_supplier_name || ""}
                  onChange={(e) => setEditData({ ...editData, customer_supplier_name: e.target.value })}
                  className="w-full h-9 bg-[#b8bcb2] border border-[#888888] px-3 focus:border-[#222222] focus:outline-none text-right font-bold text-xs text-[#000000]"
                  placeholder={editData.type === "sales" ? "اسم العميل..." : "اسم المورد..."}
                />
              </div>

              <div>
                <label className="block text-[#555555] mb-1">الإجمالي الفرعي (قبل الضريبة والخصم)</label>
                <input
                  type="number"
                  disabled
                  value={editData.subtotal}
                  className="w-full h-9 bg-[#d3d3d3] border border-[#aaaaaa] px-3 cursor-not-allowed font-mono text-center font-bold text-[#333333]"
                />
              </div>

              <div>
                <label className="block text-[#000000] mb-1">الضريبة (مبلغ ثابت ج.م)</label>
                <input
                  type="number"
                  step="0.01"
                  value={editData.tax}
                  onChange={(e) => {
                    const newTax = Number(e.target.value) || 0;
                    const newTotal = Math.max(0, Number((editData.subtotal + newTax - editData.discount).toFixed(2)));
                    setEditData({ ...editData, tax: newTax, total: newTotal, paid: newTotal });
                  }}
                  className="w-full h-9 bg-[#b8bcb2] border border-[#888888] px-3 focus:border-[#222222] focus:outline-none font-mono text-center font-bold text-[#000000]"
                />
              </div>

              {/* Synchronized Discount Inputs */}
              <div className="bg-[#b8bcb2] p-2 border border-[#888888] space-y-2">
                <label className="block text-[#000000] font-extrabold">الخصم (تزامن تلقائي للنسبة والقيمة)</label>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <span className="block text-[#555555] text-[11px] mb-1">النسبة (%)</span>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="100"
                      value={editData.discount_percent !== undefined ? editData.discount_percent : ""}
                      onChange={(e) => {
                        const valStr = e.target.value;
                        if (valStr === "") {
                          const newTotal = Math.max(0, Number((editData.subtotal + editData.tax).toFixed(2)));
                          setEditData({ ...editData, discount_percent: 0, discount: 0, total: newTotal, paid: newTotal });
                          return;
                        }
                        const pct = parseFloat(valStr) || 0;
                        const newDisc = Number(((editData.subtotal * pct) / 100).toFixed(2));
                        const newTotal = Math.max(0, Number((editData.subtotal + editData.tax - newDisc).toFixed(2)));
                        setEditData({ ...editData, discount_percent: pct, discount: newDisc, total: newTotal, paid: newTotal });
                      }}
                      className="w-full h-8 bg-[#c3c6bb] border border-[#888888] px-2 text-center font-bold font-mono focus:outline-none focus:border-[#222222] text-[#000000]"
                      placeholder="0 %"
                    />
                  </div>
                  <div>
                    <span className="block text-[#555555] text-[11px] mb-1">القيمة (ج.م)</span>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={editData.discount !== undefined ? editData.discount : ""}
                      onChange={(e) => {
                        const valStr = e.target.value;
                        if (valStr === "") {
                          const newTotal = Math.max(0, Number((editData.subtotal + editData.tax).toFixed(2)));
                          setEditData({ ...editData, discount: 0, discount_percent: 0, total: newTotal, paid: newTotal });
                          return;
                        }
                        const newDisc = parseFloat(valStr) || 0;
                        const pct = editData.subtotal > 0 ? Number(((newDisc / editData.subtotal) * 100).toFixed(2)) : 0;
                        const newTotal = Math.max(0, Number((editData.subtotal + editData.tax - newDisc).toFixed(2)));
                        setEditData({ ...editData, discount: newDisc, discount_percent: pct, total: newTotal, paid: newTotal });
                      }}
                      className="w-full h-8 bg-[#c3c6bb] border border-[#888888] px-2 text-center font-bold font-mono focus:outline-none focus:border-[#222222] text-[#000000]"
                      placeholder="0.00"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-[#000000] mb-1">الإجمالي النهائي</label>
                <input
                  type="number"
                  disabled
                  value={editData.total}
                  className="w-full h-9 bg-[#d3d3d3] border border-[#aaaaaa] px-3 cursor-not-allowed font-mono text-center font-black text-[#000000]"
                />
              </div>
              <div>
                <label className="block text-[#000000] mb-1">المدفوع الفعلي</label>
                <input
                  type="number"
                  step="0.01"
                  value={editData.paid}
                  onChange={(e) => setEditData({ ...editData, paid: Number(e.target.value) || 0 })}
                  className="w-full h-9 bg-[#b8bcb2] border border-[#888888] px-3 focus:border-[#222222] focus:outline-none font-mono text-center font-bold text-[#000000]"
                />
              </div>
            </div>

            <button
              onClick={handleSaveEdit}
              className="w-full h-10 bg-[#222222] hover:bg-[#000000] text-[#c3c6bb] font-bold text-xs transition-colors flex items-center justify-center gap-2 mt-4 cursor-pointer"
            >
              <Save size={16} />
              <span>حفظ التعديلات المحاسبية</span>
            </button>
          </div>
        </div>
      )}

      {/* PRINT RECEIPT MODAL */}
      {showPrintModal && printData && (
        <div className="fixed inset-0 bg-[#000000]/60 flex justify-center items-center p-4 z-50 no-print">
          <div className="bg-[#c3c6bb] p-4 w-full max-w-sm border border-[#222222] relative flex flex-col space-y-3 font-sans shadow-2xl">
            <button
              onClick={() => {
                setShowPrintModal(false);
                setPrintData(null);
              }}
              className="absolute top-3 left-3 w-8 h-8 flex items-center justify-center bg-[#b8bcb2] hover:bg-[#222222] hover:text-[#c3c6bb] border border-[#888888] cursor-pointer"
            >
              <X size={16} />
            </button>

            <div className="text-center">
              <h3 className="text-xs font-black text-[#000000]">إيصال {printData.type === "sales" ? "مبيعات" : "مشتريات"}</h3>
              <p className="text-xs text-[#555555] font-semibold mt-0.5">معاينة للطباعة (80mm)</p>
            </div>

            <div
              id="thermal-receipt-printable-area"
              className="printable-receipt border border-[#222222]"
              style={{
                direction: "rtl",
                width: "302px",
                minWidth: "302px",
                maxWidth: "302px",
                boxSizing: "border-box",
                backgroundColor: "#ffffff",
                color: "#000000",
                padding: "16px 12px",
                margin: "0 auto",
                fontFamily: "Arial, Tahoma, sans-serif",
                fontSize: "11px",
                lineHeight: "1.4"
              }}
            >
              <div style={{ textAlign: "center", marginBottom: "10px", borderBottom: "1px dashed #000", paddingBottom: "10px" }}>
                <h2 style={{ fontSize: "16px", fontWeight: "900", margin: "0 0 4px 0" }}>
                  {localStorage.getItem("supermarket_market_name") || "سوبرماركت المدينة المنورة"}
                </h2>
                <p style={{ margin: "2px 0", fontSize: "12px", fontWeight: "bold" }}>
                  سند {printData.type === "sales" ? "مبيعات" : "توريد مشتريات"}
                </p>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "10px", marginTop: "8px" }}>
                  <span>رقم: <span style={{ fontFamily: "monospace" }}>{printData.invoice_number}</span></span>
                  <span style={{ fontFamily: "monospace", direction: "ltr" }}>{new Date(printData.date).toLocaleString("en-GB")}</span>
                </div>
              </div>

              <div style={{ marginBottom: "10px", paddingBottom: "10px", borderBottom: "1px dashed #000" }}>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "4px" }}>
                  <span style={{ fontWeight: "bold" }}>{printData.type === "sales" ? "العميل" : "المورد"}:</span>
                  <span style={{ fontWeight: "bold" }}>{printData.customer_supplier_name || "نقدي"}</span>
                </div>
              </div>

              <table style={{ width: "100%", marginBottom: "10px", borderCollapse: "collapse" }}>
                <thead>
                  <tr style={{ borderBottom: "1px solid #000", fontWeight: "bold" }}>
                    <th style={{ textAlign: "right", padding: "4px 0" }}>الصنف</th>
                    <th style={{ textAlign: "center", padding: "4px 0" }}>الكمية</th>
                    <th style={{ textAlign: "center", padding: "4px 0" }}>السعر</th>
                    <th style={{ textAlign: "left", padding: "4px 0" }}>الإجمالي</th>
                  </tr>
                </thead>
                <tbody>
                  {printData.items.map((it: any, i: number) => (
                    <tr key={i} style={{ borderBottom: "1px dotted #ccc" }}>
                      <td style={{ textAlign: "right", padding: "6px 0", fontWeight: "bold" }}>{it.name}</td>
                      <td style={{ textAlign: "center", padding: "6px 0", fontFamily: "monospace" }}>{it.quantity}</td>
                      <td style={{ textAlign: "center", padding: "6px 0", fontFamily: "monospace" }}>{(it.price || 0).toFixed(2)}</td>
                      <td style={{ textAlign: "left", padding: "6px 0", fontFamily: "monospace", fontWeight: "bold" }}>{(it.total || 0).toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div style={{ borderTop: "1px dashed #000", paddingTop: "10px", marginTop: "10px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "4px" }}>
                  <span style={{ fontWeight: "bold" }}>الإجمالي:</span>
                  <span style={{ fontFamily: "monospace", fontWeight: "bold" }}>{(printData.subtotal || 0).toFixed(2)} ج.م</span>
                </div>
                {printData.discount > 0 && (
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "4px" }}>
                    <span style={{ fontWeight: "bold" }}>خصم:</span>
                    <span style={{ fontFamily: "monospace" }}>{(printData.discount || 0).toFixed(2)} ج.م</span>
                  </div>
                )}
                {printData.tax > 0 && (
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "4px" }}>
                    <span style={{ fontWeight: "bold" }}>ضريبة:</span>
                    <span style={{ fontFamily: "monospace" }}>{(printData.tax || 0).toFixed(2)} ج.م</span>
                  </div>
                )}
                <div style={{ display: "flex", justifyContent: "space-between", marginTop: "8px", paddingTop: "8px", borderTop: "2px solid #000", fontSize: "14px" }}>
                  <span style={{ fontWeight: "900" }}>الصافي:</span>
                  <span style={{ fontFamily: "monospace", fontWeight: "900" }}>{(printData.total || 0).toFixed(2)} ج.م</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", marginTop: "8px", fontSize: "10px" }}>
                  <span style={{ fontWeight: "bold" }}>المدفوع:</span>
                  <span style={{ fontFamily: "monospace" }}>{(printData.paid || 0).toFixed(2)} ج.م</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", marginTop: "4px", fontSize: "10px" }}>
                  <span style={{ fontWeight: "bold" }}>المتبقي:</span>
                  <span style={{ fontFamily: "monospace" }}>{(printData.remaining || 0).toFixed(2)} ج.م</span>
                </div>
              </div>

              <div style={{ textAlign: "center", marginTop: "20px", fontSize: "10px", fontWeight: "bold" }}>
                <p>تم الإصدار بواسطة: {currentUser?.name}</p>
                <p>شكراً لتعاملكم معنا</p>
              </div>
            </div>

            <button
              onClick={async () => {
                const node = document.getElementById("thermal-receipt-printable-area");
                if (node) {
                  try {
                    const { toPng } = await import("html-to-image");
                    const width = node.offsetWidth || 302;
                    const height = node.scrollHeight || node.offsetHeight;

                    const dataUrl = await toPng(node, {
                      width,
                      height,
                      backgroundColor: "#ffffff",
                      style: {
                        transform: "scale(1)",
                        transformOrigin: "top left",
                        width: `${width}px`,
                        height: `${height}px`
                      }
                    });

                    const link = document.createElement("a");
                    link.download = `سند_${printData?.invoice_number || "سجل"}.png`;
                    link.href = dataUrl;
                    link.click();
                  } catch (e: any) {
                    alert("تعذر حفظ صورة السند: " + e.message);
                  }
                }
              }}
              className="w-full h-10 bg-[#222222] hover:bg-[#000000] text-[#c3c6bb] font-bold text-xs transition-colors cursor-pointer flex items-center justify-center gap-2"
            >
              <Printer size={16} strokeWidth={1.5} />
              <span>تنفيذ الطباعة (80mm)</span>
            </button>
          </div>
        </div>
      )}

      {/* FULL INVOICE ITEMS & DETAILS MODAL */}
      {viewDetailsModal && (
        <div className="fixed inset-0 bg-[#000000]/60 flex justify-center items-center p-4 z-50">
          <div className="bg-[#c3c6bb] w-full max-w-3xl border border-[#222222] p-5 relative flex flex-col space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto font-sans" style={{ direction: "rtl" }}>
            <button
              onClick={() => setViewDetailsModal(null)}
              className="absolute top-3 left-3 w-8 h-8 flex items-center justify-center bg-[#b8bcb2] hover:bg-[#222222] hover:text-[#c3c6bb] border border-[#888888] cursor-pointer"
            >
              <X size={16} />
            </button>

            {/* Header info */}
            <div className="border-b border-[#888888] pb-3 text-right">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-black text-[#000000] flex items-center gap-2">
                  <FileText size={18} />
                  <span>تفاصيل ومحتويات الفاتورة #{viewDetailsModal.invoice?.invoice_number}</span>
                </h3>
                <span className={`px-2.5 py-0.5 text-xs font-black border ${
                  viewDetailsModal.invoice?.type === "sales"
                    ? "bg-[#222222] text-[#c3c6bb] border-[#000000]"
                    : "bg-[#b8bcb2] text-[#000000] border-[#888888]"
                }`}>
                  {viewDetailsModal.invoice?.type === "sales" ? "فاتورة مبيعات" : "فاتورة مشتريات"}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-3 text-xs font-bold text-[#444444] bg-[#b8bcb2] p-2.5 border border-[#888888]">
                <div>
                  <span className="text-[#666666]">الطرف (العميل / المورد): </span>
                  <span className="text-[#000000] font-black">{viewDetailsModal.invoice?.customer_supplier_name || "نقدي / عام"}</span>
                </div>
                <div>
                  <span className="text-[#666666]">التاريخ والوقت: </span>
                  <span className="font-mono text-[#000000]">{viewDetailsModal.invoice?.date}</span>
                </div>
                <div>
                  <span className="text-[#666666]">مصدر الدفع: </span>
                  <span className="text-[#000000]">
                    {viewDetailsModal.invoice?.payment_source === "main_safe" ? "الخزنة الرئيسية" : "درج الكاشير"}
                  </span>
                </div>
                <div>
                  <span className="text-[#666666]">محرر الفاتورة: </span>
                  <span className="text-[#000000]">{viewDetailsModal.invoice?.created_by || "الكاشير"}</span>
                </div>
                <div>
                  <span className="text-[#666666]">حالة الفاتورة: </span>
                  <span className="text-[#000000]">
                    {viewDetailsModal.invoice?.status === "returned"
                      ? "مرتجع كلي"
                      : viewDetailsModal.invoice?.status === "partial_returned"
                      ? "مرتجع جزئي"
                      : "معتمدة"}
                  </span>
                </div>
                {viewDetailsModal.invoice?.notes && (
                  <div className="sm:col-span-3">
                    <span className="text-[#666666]">ملاحظات الفاتورة: </span>
                    <span className="text-[#000000]">{viewDetailsModal.invoice?.notes}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Items Table */}
            <div className="border border-[#888888] overflow-x-auto bg-white">
              <table className="w-full text-right text-xs">
                <thead>
                  <tr className="bg-[#222222] text-[#c3c6bb] font-bold">
                    <th className="py-2.5 px-3">#</th>
                    <th className="py-2.5 px-3">اسم الصنف</th>
                    <th className="py-2.5 px-3 text-center">الباركود</th>
                    <th className="py-2.5 px-3 text-center">الكمية المباعة/المشتراة</th>
                    <th className="py-2.5 px-3 text-center">سعر الوحدة</th>
                    <th className="py-2.5 px-3 text-center">إجمالي البند</th>
                    {viewDetailsModal.items && viewDetailsModal.items.some((i: any) => i.returned_quantity > 0) && (
                      <th className="py-2.5 px-3 text-center text-red-400">الكمية المرتجعة</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#888888]/30 font-bold text-[#000000]">
                  {viewDetailsModal.items && viewDetailsModal.items.length > 0 ? (
                    viewDetailsModal.items.map((it: any, idx: number) => (
                      <tr key={it.id || idx} className="hover:bg-[#f2f4ef] transition-colors">
                        <td className="py-2 px-3 text-center font-mono text-[#666666]">{idx + 1}</td>
                        <td className="py-2 px-3 font-black text-[#000000]">{it.name || it.item_name}</td>
                        <td className="py-2 px-3 text-center font-mono text-[11px] text-[#555555]">{it.barcode || "-"}</td>
                        <td className="py-2 px-3 text-center font-mono">{it.quantity} {it.unit || ""}</td>
                        <td className="py-2 px-3 text-center font-mono">{(Number(it.price) || 0).toFixed(2)} ج.م</td>
                        <td className="py-2 px-3 text-center font-mono font-black">{(Number(it.total) || (Number(it.quantity) * Number(it.price)) || 0).toFixed(2)} ج.م</td>
                        {viewDetailsModal.items.some((i: any) => i.returned_quantity > 0) && (
                          <td className="py-2 px-3 text-center font-mono text-red-800 font-bold">
                            {it.returned_quantity > 0 ? `${it.returned_quantity} ${it.unit || ""}` : "-"}
                          </td>
                        )}
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-[#555555] font-bold">
                        لا توجد بنود أصناف مسجلة داخل هذه الفاتورة.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Financial Totals Summary */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-[#b8bcb2] p-3 border border-[#888888] text-right font-bold text-xs">
              <div>
                <span className="text-[#555555] text-[11px] block">الإجمالي الفرعي:</span>
                <span className="font-mono text-[#000000] font-black text-sm">{(Number(viewDetailsModal.invoice?.subtotal) || Number(viewDetailsModal.invoice?.total) || 0).toFixed(2)} ج.م</span>
              </div>
              <div>
                <span className="text-[#555555] text-[11px] block">الخصم / الضريبة:</span>
                <span className="font-mono text-[#000000]">
                  خصم: {(Number(viewDetailsModal.invoice?.discount) || 0).toFixed(2)} | ضريبة: {(Number(viewDetailsModal.invoice?.tax) || 0).toFixed(2)}
                </span>
              </div>
              <div>
                <span className="text-[#555555] text-[11px] block">الصافي النهائي:</span>
                <span className="font-mono text-[#000000] font-black text-sm">{(Number(viewDetailsModal.invoice?.total) || 0).toFixed(2)} ج.م</span>
              </div>
              <div>
                <span className="text-[#555555] text-[11px] block">المدفوع / المتبقي:</span>
                <span className="font-mono text-green-900 font-bold text-sm">{(Number(viewDetailsModal.invoice?.paid) || 0).toFixed(2)}</span>
                <span className="text-[#555555]"> / </span>
                <span className="font-mono text-red-900 font-bold text-sm">{(Number(viewDetailsModal.invoice?.remaining) || 0).toFixed(2)} ج.م</span>
              </div>
            </div>

            {/* Actions footer */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#888888]">
              <button
                onClick={() => {
                  const inv = viewDetailsModal.invoice;
                  const items = viewDetailsModal.items;
                  setPrintData({
                    type: inv.type,
                    invoice_number: inv.invoice_number,
                    date: inv.date,
                    customer_supplier_name: inv.customer_supplier_name,
                    payment_source: inv.payment_source,
                    subtotal: inv.subtotal || inv.total,
                    tax: inv.tax || 0,
                    discount: inv.discount || 0,
                    total: inv.total,
                    paid: inv.paid || inv.total,
                    remaining: inv.remaining || 0,
                    items: items
                  });
                  setShowPrintModal(true);
                }}
                className="h-9 px-4 bg-[#222222] hover:bg-[#000000] text-[#c3c6bb] font-bold text-xs cursor-pointer transition-colors flex items-center gap-2"
              >
                <Printer size={15} />
                <span>طباعة إيصال الفاتورة</span>
              </button>

              <button
                onClick={() => setViewDetailsModal(null)}
                className="h-9 px-6 bg-[#b8bcb2] hover:bg-[#222222] hover:text-[#c3c6bb] border border-[#888888] font-bold text-xs cursor-pointer transition-colors"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
