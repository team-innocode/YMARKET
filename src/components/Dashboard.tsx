import React, { useEffect, useState } from "react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, Legend, ResponsiveContainer } from "recharts";
import {
  TrendingUp,
  TrendingDown,
  DollarSign,
  AlertTriangle,
  Receipt,
  ArrowUpLeft,
  RefreshCw,
  ShoppingBag,
  Bell,
  Eye,
  Edit,
  Trash2,
  RotateCcw,
  Lock,
  CheckCircle,
  X,
  CreditCard,
  UserCheck
} from "lucide-react";
import { DashboardStats, User, Invoice, InvoiceItem } from "../types";

interface DashboardProps {
  onNavigateToTab: (tab: string) => void;
  currentUser: User | null;
}

export default function Dashboard({ onNavigateToTab, currentUser }: DashboardProps) {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  // Modals and interactive overlays state
  const [viewInvoice, setViewInvoice] = useState<Invoice | null>(null);
  const [viewInvoiceItems, setViewInvoiceItems] = useState<InvoiceItem[]>([]);
  const [loadingItems, setLoadingItems] = useState(false);

  // Edit Invoice Modal
  const [editInvoice, setEditInvoice] = useState<Invoice | null>(null);
  const [editCustomerName, setEditCustomerName] = useState("");
  const [editPaymentSource, setEditPaymentSource] = useState<"cash_register" | "main_safe">("cash_register");
  const [editPaid, setEditPaid] = useState(0);
  const [editRemaining, setEditRemaining] = useState(0);

  // Delete Confirm Modal
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [deleteInvoiceNumber, setDeleteInvoiceNumber] = useState("");

  // Return/Refund Confirm Modal
  const [returnInvoice, setReturnInvoice] = useState<Invoice | null>(null);
  const [returnInvoiceDetails, setReturnInvoiceDetails] = useState<{ invoice: any; items: any[] } | null>(null);
  const [returnQuantities, setReturnQuantities] = useState<Record<number, number>>({});
  const [loadingReturnDetails, setLoadingReturnDetails] = useState(false);
  const [returnType, setReturnType] = useState<"full" | "partial">("partial");

  useEffect(() => {
    if (returnInvoice) {
      setLoadingReturnDetails(true);
      setReturnInvoiceDetails(null);
      setReturnQuantities({});
      setReturnType("partial");
      fetch(`/api/invoices/${returnInvoice.id}`)
        .then((res) => res.json())
        .then((data) => {
          setReturnInvoiceDetails(data);
          const initialQ: Record<number, number> = {};
          (data.items || []).forEach((it: any) => {
            initialQ[it.id] = 0;
          });
          setReturnQuantities(initialQ);
        })
        .catch((err) => console.error("Error fetching invoice details for refund:", err))
        .finally(() => setLoadingReturnDetails(false));
    } else {
      setReturnInvoiceDetails(null);
    }
  }, [returnInvoice]);

  const fetchStats = async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/dashboard/stats");
      if (!response.ok) throw new Error("فشل اتصال الشاشة الرئيسية بقاعدة البيانات المحاسبية.");
      const data = await response.json();
      setStats(data);
    } catch (err: any) {
      setError(err.message || "فشلت عملية جلب معلومات الشاشة الرئيسية.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStats();
  }, []);

  // Set response alert timeout
  useEffect(() => {
    if (successMsg) {
      const timer = setTimeout(() => setSuccessMsg(""), 4500);
      return () => clearTimeout(timer);
    }
  }, [successMsg]);

  // Handle invoice view details (loads list of products)
  const handleViewInvoice = async (inv: Invoice) => {
    setViewInvoice(inv);
    setLoadingItems(true);
    try {
      const res = await fetch(`/api/invoices/${inv.id}`);
      if (res.ok) {
        const data = await res.json();
        setViewInvoiceItems(data.items || []);
      }
    } catch (err) {
      console.error("فشل تحميل أصناف الفاتورة تفصيلياً", err);
      // Optional: show a silent toast or error locally, no need to alert to keep UX smooth
    } finally {
      setLoadingItems(false);
    }
  };

  // Trigger modification saver
  const handleSaveEditInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editInvoice || !editInvoice.id) return;

    try {
      const res = await fetch(`/api/invoices/${editInvoice.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_supplier_name: editCustomerName,
          payment_source: editPaymentSource,
          paid: editPaid,
          remaining: editRemaining,
          user_name: currentUser?.name || "مدير النظام"
        })
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || "تعذر مراجعة وتعديل الفاتورة.");
      }

      setSuccessMsg(`تم تعديل بيانات الفاتورة رقم ${editInvoice.invoice_number} بنجاح وتسجيل الإجراء بسجلات التدقيق.`);
      setEditInvoice(null);
      fetchStats();
    } catch (err: any) {
      alert(err.message || "خطأ أثناء حفظ التعديلات");
    }
  };

  // Trigger Delete execution
  const handleDeleteInvoice = async () => {
    if (!deleteId) return;

    try {
      const res = await fetch(`/api/invoices/${deleteId}?user_name=${encodeURIComponent(currentUser?.name || "")}&user_role=${encodeURIComponent(currentUser?.role || "")}`, {
        method: "DELETE"
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || "فشل تنفيذ عملية الحذف الأمنية.");
      }

      setSuccessMsg(`تم حذف الفاتورة وإلغاؤها بالكامل، واستعادة كميات البضائع للمخزن وحفظ الإجراء رقابياً.`);
      setDeleteId(null);
      fetchStats();
    } catch (err: any) {
      alert(err.message || "فشل إلغاء الفاتورة");
    }
  };

  // Trigger Safe Refund/Return Execution
  const handleReturnInvoice = async () => {
    if (!returnInvoice || !returnInvoice.id) return;

    try {
      const payload: any = {
        user_name: currentUser?.name || "الكاشير",
        user_role: currentUser?.role || "cashier"
      };

      if (returnType === "partial") {
        const refund_items = Object.keys(returnQuantities)
          .map((idKey) => ({
            id: Number(idKey),
            qtyToReturn: returnQuantities[Number(idKey)]
          }))
          .filter((item) => item.qtyToReturn > 0);

        if (refund_items.length === 0) {
          alert("الرجاء تحديد كمية صنف واحد على الأقل لإجراء المرتجع الجزئي.");
          return;
        }
        payload.refund_items = refund_items;
      }

      const res = await fetch(`/api/invoices/${returnInvoice.id}/return`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || "خطأ أثناء إجراء معاملة المرتجع.");
      }

      const successLabel = returnType === "partial" 
        ? `[عملية مرتجع جزئي] تم استرداد البضائع المحددة من الفاتورة رقم ${returnInvoice.invoice_number} بنجاح وقيد الحسابات.`
        : `[عملية مرتجع كامل] تم إرجاع الفاتورة رقم ${returnInvoice.invoice_number} بالكامل بنجاح.`;

      setSuccessMsg(successLabel);
      setReturnInvoice(null);
      fetchStats();
    } catch (err: any) {
      alert(err.message || "خطأ في تسجيل مرتجع الفاتورة");
    }
  };

  if (loading) {
    return (
      <div className="flex-1 flex flex-col justify-center items-center h-96 gap-4" id="dashboard-loading">
        <div className="w-12 h-12 border-4 border-slate-100 border-t-slate-950 rounded-full animate-spin"></div>
        <p className="text-slate-500 text-xs font-semibold">جاري تحديث لوحة التحكم والمؤشرات الفورية الشاملة...</p>
      </div>
    );
  }

  if (error || !stats) {
    return (
      <div className="flex-1 p-6 flex flex-col items-center justify-center text-center gap-4 animate-fade-in" id="dashboard-error">
        <AlertTriangle size={48} className="text-yellow-500" />
        <h3 className="text-lg font-bold text-gray-800">تنبيه اتصال بقاعدة البيانات</h3>
        <p className="text-[#222] text-sm max-w-md font-bold">{error || "تأكد من تشغيل الخادم وتثبيت الحزم بالكامل"}</p>
        <button
          onClick={fetchStats}
          className="bg-slate-950 hover:bg-black text-white font-bold py-2.5 px-6 rounded-xl text-sm transition-all"
        >
          إعادة المحاولة
        </button>
      </div>
    );
  }

  // Permission Checks based on criteria
  const isAdmin = currentUser?.role === "admin";
  const canViewReports = isAdmin || currentUser?.permissions?.includes("reports");
  const canViewStats = isAdmin || currentUser?.permissions?.includes("dashboard_stats");
  const canViewPurchasesInvoices = isAdmin || currentUser?.permissions?.includes("view_purchases_invoices");
  const canEditInvoice = isAdmin || currentUser?.permissions?.includes("edit_invoice");
  const canDeleteInvoice = isAdmin || currentUser?.permissions?.includes("delete_invoice");
  const canReturnInvoice = isAdmin || currentUser?.permissions?.includes("return_invoice");

  // Invoices filtered: Cashiers only see Sales, others depend on permission
  const filteredInvoices = (stats.recentInvoices || []).filter((inv) => {
    if (inv.type === "purchases") {
      return canViewPurchasesInvoices;
    }
    return true; // Sales are visible to everyone
  });

  return (
    <div className="flex-1 p-4 md:p-6 lg:p-8 overflow-y-auto space-y-6 md:space-y-8 select-none font-sans scrollbar-none" id="dashboard-view" style={{ direction: "rtl" }}>
      
      {/* Top Banner Greeting */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4 pb-2" id="dashboard-heading">
        <div className="text-right space-y-1">
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
            لوحة المراقبة المحاسبية
          </h2>
          <p className="text-sm text-slate-500 font-medium">
            مؤشرات مبيعات ومرتجعات السوبرماركت الفورية والتحكم بصلاحيات تعديل وحذف الفواتير
          </p>
        </div>
        <button
          onClick={fetchStats}
          id="btn-refresh-dashboard"
          className="flex items-center gap-2 bg-white hover:bg-slate-50 border border-slate-200 px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-700 transition-all cursor-pointer shadow-sm"
        >
          <RefreshCw size={14} className="text-slate-500" />
          <span>تحديث الشاشة</span>
        </button>
      </div>

      {/* Success Alarm Toast */}
      {successMsg && (
        <div className="bg-slate-950 border-r-4 border-slate-700 p-4 rounded-xl text-white text-xs flex items-center gap-3 shadow-md animate-slide-in-right" id="dashboard-success-toast">
          <CheckCircle size={18} className="text-white shrink-0" />
          <p className="font-semibold text-right">{successMsg}</p>
        </div>
      )}

      {/* RENDER STATS GRIDS IF PERMITTED */}
      {canViewStats ? (
        <div className="space-y-8" id="financial-statistics-section">
          
          {/* Main KPI Stats Cards Grid (Classic + 3 New Daily Dashboard Metrics) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4" id="dashboard-kpis">
            
            {/* Sales Stats KPI Card */}
            <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-[0_2px_10px_-3px_rgba(6,81,237,0.03)] hover:shadow-[0_8px_30px_rgb(0,0,0,0.04)] transition-all flex flex-col gap-4 relative overflow-hidden xl:col-span-1" id="kpi-sales">
              <div className="flex justify-between items-center">
                <div className="w-10 h-10 rounded-full bg-slate-50 flex items-center justify-center text-slate-700 border border-slate-100/60">
                  <TrendingUp size={18} strokeWidth={1.5} />
                </div>
                <span className="text-xs font-semibold text-slate-500">
                  المبيعات
                </span>
              </div>
              <div className="text-right">
                <h3 className="text-2xl font-bold text-slate-900 tracking-tight">{(stats.sales?.total || 0).toFixed(2)} <span className="text-sm font-medium text-slate-400">ج.م</span></h3>
                <span className="text-xs text-slate-400 font-medium">({stats.sales?.count || 0} فاتورة)</span>
              </div>
            </div>

            {/* Purchases Stats KPI Card */}
            <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-[0_2px_10px_-3px_rgba(6,81,237,0.03)] hover:shadow-[0_8px_30px_rgb(0,0,0,0.04)] transition-all flex flex-col gap-4 relative overflow-hidden xl:col-span-1" id="kpi-purchases">
              <div className="flex justify-between items-center">
                <div className="w-10 h-10 rounded-full bg-slate-50 flex items-center justify-center text-slate-700 border border-slate-100/60">
                  <TrendingDown size={18} strokeWidth={1.5} />
                </div>
                <span className="text-xs font-semibold text-slate-500">
                  المشتريات
                </span>
              </div>
              <div className="text-right">
                <h3 className="text-2xl font-bold text-slate-900 tracking-tight">{(stats.purchases?.total || 0).toFixed(2)} <span className="text-sm font-medium text-slate-400">ج.م</span></h3>
                <span className="text-xs text-slate-400 font-medium">({stats.purchases?.count || 0} فاتورة)</span>
              </div>
            </div>

            {/* Profit Stats KPI Card */}
            <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-[0_2px_10px_-3px_rgba(6,81,237,0.03)] hover:shadow-[0_8px_30px_rgb(0,0,0,0.04)] transition-all flex flex-col gap-4 relative overflow-hidden xl:col-span-1" id="kpi-profits">
              <div className="flex justify-between items-center">
                <div className="w-10 h-10 rounded-full bg-slate-900 flex items-center justify-center text-white border border-slate-800 shadow-md shadow-slate-900/20">
                  <DollarSign size={18} strokeWidth={1.5} />
                </div>
                <span className="text-xs font-semibold text-slate-500">
                  صافي الأرباح
                </span>
              </div>
              <div className="text-right">
                <h3 className="text-2xl font-bold text-[#739e73] tracking-tight">{(stats.profit || 0).toFixed(2)} <span className="text-sm font-medium text-[#739e73]/70">ج.م</span></h3>
                <span className="text-xs text-slate-400 font-medium">المكسب التراكمي الفعلي</span>
              </div>
            </div>

            {/* NEW STATS CARD 1: Cash in Drawer (رصيد درج الكاشير) */}
            <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-[0_2px_10px_-3px_rgba(6,81,237,0.03)] hover:shadow-[0_8px_30px_rgb(0,0,0,0.04)] transition-all flex flex-col gap-4 relative overflow-hidden xl:col-span-1 bg-gradient-to-br from-green-50/20 to-transparent" id="kpi-drawer-cash">
              <div className="flex justify-between items-center">
                <div className="w-10 h-10 rounded-full bg-slate-50 flex items-center justify-center text-slate-700 border border-slate-100/60 font-bold text-sm">
                  د.ك
                </div>
                <span className="text-xs font-semibold text-slate-500">
                  نقدية الدرج
                </span>
              </div>
              <div className="text-right">
                <h3 className="text-2xl font-bold text-slate-900 tracking-tight">{(stats.drawerBalance || 0).toFixed(2)} <span className="text-sm font-medium text-slate-400">ج.م</span></h3>
                <p className="text-xs text-slate-400 font-medium">السيولة الحالية بنقود الدرج</p>
              </div>
            </div>

            {/* NEW STATS CARD 2: Today's sales count (عدد مبيعات اليوم) */}
            <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-[0_2px_10px_-3px_rgba(6,81,237,0.03)] hover:shadow-[0_8px_30px_rgb(0,0,0,0.04)] transition-all flex flex-col gap-4 relative overflow-hidden xl:col-span-1" id="kpi-today-salesCount">
               <div className="flex justify-between items-center">
                <div className="w-10 h-10 rounded-full bg-slate-50 flex items-center justify-center text-slate-700 border border-slate-100/60">
                  <Receipt size={18} strokeWidth={1.5} />
                </div>
                <span className="text-xs font-semibold text-slate-500">
                  مبيعات اليوم
                </span>
              </div>
              <div className="text-right">
                <h3 className="text-2xl font-bold text-slate-900 tracking-tight">{stats.todaySalesCount}</h3>
                <p className="text-xs text-slate-400 font-medium">فاتورة مبيعات مسجلة اليوم</p>
              </div>
            </div>

            {/* NEW STATS CARD 3: Today's returns count (عدد المرتجعات اليوم) */}
            <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-[0_2px_10px_-3px_rgba(6,81,237,0.03)] hover:shadow-[0_8px_30px_rgb(0,0,0,0.04)] transition-all flex flex-col gap-4 relative overflow-hidden xl:col-span-1 bg-gradient-to-br from-red-50/20 to-transparent" id="kpi-today-returnsCount">
              <div className="flex justify-between items-center">
                <div className="w-10 h-10 rounded-full bg-red-50 flex items-center justify-center text-red-500 border border-red-100/60">
                  <RotateCcw size={18} strokeWidth={1.5} />
                </div>
                <span className="text-xs font-semibold text-red-500">
                  مرتجعات اليوم
                </span>
              </div>
              <div className="text-right">
                <h3 className="text-2xl font-bold text-[#b07070] tracking-tight">{stats.todayReturnsCount}</h3>
                <p className="text-xs text-slate-400 font-medium">عمليات إرجاع مسجلة اليوم</p>
              </div>
            </div>

            {/* Stock Alerts KPI Card */}
            <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-[0_2px_10px_-3px_rgba(6,81,237,0.03)] hover:shadow-[0_8px_30px_rgb(0,0,0,0.04)] transition-all flex flex-col gap-4 relative overflow-hidden cursor-pointer xl:col-span-1" id="kpi-lowstock" onClick={() => onNavigateToTab("items")}>
              <div className="flex justify-between items-center">
                <div className={`w-10 h-10 rounded-full flex items-center justify-center border ${stats.lowStockCount > 0 ? "bg-[#b07070]/10 text-[#b07070] border-[#b07070]/40" : "bg-slate-50 text-slate-700 border-slate-100/60"}`}>
                  <AlertTriangle size={18} strokeWidth={1.5} />
                </div>
                <span className={`text-xs font-semibold ${stats.lowStockCount > 0 ? "text-[#b07070]" : "text-slate-500"}`}>
                  نواقص المستودع
                </span>
              </div>
              <div className="text-right">
                <h3 className={`text-2xl font-bold tracking-tight ${stats.lowStockCount > 0 ? "text-[#b07070]" : "text-slate-900"}`}>{stats.lowStockCount}</h3>
                <span className="text-xs text-slate-400 font-medium">صنف يحتاج لشراء فوري</span>
              </div>
            </div>
            
          </div>

          {/* SVG Chart and Top Products Block */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6" id="dashboard-analytics-section">
            <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-[0_2px_10px_-3px_rgba(6,81,237,0.03)] lg:col-span-2" id="analytics-chart-container">
              <div className="flex justify-between items-center mb-6">
                <div className="text-right">
                  <h3 className="text-base font-semibold text-slate-900 tracking-tight">مؤشر التدفق المالي الأسبوعي</h3>
                  <p className="text-xs text-slate-400 font-medium mt-1">مقارنة حركة مبيعات السوبرماركت اليومية ومشترياته المخزنية لآخر 7 أيام</p>
                </div>
                <div className="flex gap-4 text-xs font-medium">
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full bg-slate-900"></div>
                    <span className="text-slate-500">المبيعات</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full bg-slate-300"></div>
                    <span className="text-slate-500">المشتريات</span>
                  </div>
                </div>
              </div>

              {/* Recharts Chart Graphic */}
              <div className="relative w-full h-64" id="custom-recharts-chart">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={stats.graphData}
                    margin={{
                      top: 10,
                      right: 10,
                      left: -20,
                      bottom: 0,
                    }}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                    <XAxis 
                      dataKey="label" 
                      axisLine={false} 
                      tickLine={false} 
                      tick={{ fill: '#64748b', fontSize: 10, fontWeight: 'bold' }} 
                      dy={10} 
                    />
                    <YAxis 
                      axisLine={false} 
                      tickLine={false} 
                      tick={{ fill: '#64748b', fontSize: 10 }} 
                    />
                    <RechartsTooltip 
                      cursor={{fill: '#f1f5f9'}}
                      content={({ active, payload, label }) => {
                        if (active && payload && payload.length) {
                          // payload[0] might be sales or purchases depending on order
                          const salesP = payload.find(p => p.dataKey === 'sales');
                          const purchasesP = payload.find(p => p.dataKey === 'purchases');
                          
                          // Look up the full date from the original data if available
                          const dataPoint = stats.graphData.find(d => d.label === label);
                          
                          return (
                            <div className="bg-slate-950 text-white rounded-lg p-3 shadow-xl text-xs space-y-1.5 border border-slate-800 text-right" style={{direction: "rtl"}}>
                              <p className="font-bold border-b border-slate-700 pb-1.5 mb-1.5">{dataPoint?.date || label}</p>
                              {salesP && <div className="text-slate-100 flex items-center justify-between gap-4"><span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-slate-400"></span>المبيعات:</span> <span className="font-mono">{Number(salesP.value).toFixed(2)} ج.م</span></div>}
                              {purchasesP && <div className="text-slate-300 flex items-center justify-between gap-4"><span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-slate-400"></span>المشتريات:</span> <span className="font-mono">{Number(purchasesP.value).toFixed(2)} ج.م</span></div>}
                            </div>
                          );
                        }
                        return null;
                      }}
                    />
                    <Bar dataKey="sales" name="المبيعات" fill="#0f172a" radius={[4, 4, 0, 0]} maxBarSize={40} />
                    <Bar dataKey="purchases" name="المشتريات" fill="#94a3b8" radius={[4, 4, 0, 0]} maxBarSize={40} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Top Products */}
            <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-[0_2px_10px_-3px_rgba(6,81,237,0.03)] flex flex-col justify-between animate-fade-in" id="top-selling-products">
              <div>
                <div className="flex justify-between items-center mb-6">
                  <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                    <ShoppingBag size={18} className="text-slate-900" strokeWidth={1.5} />
                    <span>الأكثر مبيعاً</span>
                  </h3>
                </div>

                {stats.topSelling && stats.topSelling.length > 0 ? (
                  <div className="space-y-3" id="top-selling-list">
                    {stats.topSelling.map((p, idx) => (
                      <div key={idx} className="flex justify-between items-center group">
                        <div className="text-right min-w-0 pr-2">
                          <p className="text-sm font-semibold text-slate-800 truncate">{p.name}</p>
                          <span className="text-[10px] text-slate-400 font-mono block mt-0.5">{p.barcode}</span>
                        </div>
                        <div className="text-left shrink-0 pl-2">
                          <p className="text-sm text-slate-900 font-semibold">{p.total_sales.toFixed(1)} <span className="text-[10px] font-medium text-slate-400">ج.م</span></p>
                          <p className="text-[10px] text-slate-400 font-medium">{p.total_qty} {p.unit}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="h-44 flex flex-col items-center justify-center text-center text-slate-400 gap-3">
                    <ShoppingBag size={32} strokeWidth={1} />
                    <p className="text-xs font-medium">لا توفر مبيعات بعد</p>
                  </div>
                )}
              </div>

              {/* Shortcuts */}
              <button
                id="btn-nav-cashier"
                onClick={() => onNavigateToTab("sales")}
                className="w-full mt-6 bg-slate-900 hover:bg-slate-950 text-white font-medium py-3 rounded-xl text-sm transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <ArrowUpLeft size={16} strokeWidth={2} />
                <span>شاشة الكاشير السريع (F2)</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* STATISTICS HIDDEN NOTICE FOR CASHIERS WITHOUT PERMISSION */
        <div className="bg-white p-8 rounded-3xl border border-slate-200 text-center space-y-3 animate-fade-in" id="dashboard-security-placeholder">
          <div className="w-12 h-12 bg-slate-100 text-slate-900 rounded-full flex items-center justify-center mx-auto shadow-sm">
            <Lock size={22} />
          </div>
          <h3 className="text-sm font-bold text-slate-900">حماية الشاشة والبيانات المالية مفعلة</h3>
          <p className="text-xs text-slate-500 max-w-lg mx-auto leading-relaxed">
            تم إخفاء مؤشرات الأرباح، الشارتات، صيانة المشتريات والكميات الكلية تلقائياً من الشاشة الرئيسية لحسابك لعدم وجود صلاحية رؤية الإحصائيات المالية المتقدمة. استخدم أدوات الكاشير والتتبع المقيدة المتاحة بالأسفل لتسيير عملك بكل سهولة.
          </p>
        </div>
      )}

      {/* 3-4: FULL WIDTH NEWLY CREATED INVOICES REGISTER (WITH EDIT, DELETE AND SECURE RETURNS) */}
      <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-[0_2px_10px_-3px_rgba(6,81,237,0.03)] space-y-6" id="recent-invoices-dashboard">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <div className="text-right">
            <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Receipt size={18} className="text-slate-900" strokeWidth={1.5} />
              <span>آخر الفواتير والمردودات</span>
            </h3>
            <p className="text-xs text-slate-500 mt-1 font-medium">
              عرض العمليات المنشأة حديثاً. مبيعات كاشير غير محدودة، ومشتريات مخزنية مقيدة حسب صلاحية مستخدمك.
            </p>
          </div>
          {canViewReports && (
            <button
              id="btn-all-reports-bottom"
              onClick={() => onNavigateToTab("reports")}
              className="text-xs font-semibold text-slate-700 hover:text-slate-900 border border-slate-200 px-4 py-2 rounded-xl hover:bg-slate-50 transition-all text-right"
            >
              الأرشيف والتقارير الشاملة &larr;
            </button>
          )}
        </div>

        <div className="overflow-x-auto scrollbar-none" id="recent-invoices-table">
          <table className="w-full text-right text-sm min-w-[900px]">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 text-xs font-medium tracking-wide">
                <th className="pb-3 pt-1 px-4 font-medium">رقم الفاتورة</th>
                <th className="pb-3 pt-1 px-4 font-medium">المنشئ</th>
                <th className="pb-3 pt-1 px-4 font-medium">النوع</th>
                <th className="pb-3 pt-1 px-4 font-medium">الجهة</th>
                <th className="pb-3 pt-1 px-4 font-medium">المصدر המالي</th>
                <th className="pb-3 pt-1 px-4 font-medium text-left">قيمة الفاتورة</th>
                <th className="pb-3 pt-1 px-4 font-medium text-center">الحالة</th>
                <th className="pb-3 pt-1 px-4 font-medium text-center">الإجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {filteredInvoices.length > 0 ? (
                filteredInvoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50/50 transition-all group">
                    <td className="py-4 px-4 font-medium font-mono text-slate-900 text-xs">{inv.invoice_number}</td>
                    <td className="py-4 px-4 text-xs text-slate-600 font-medium">{inv.created_by || "الكاشير"}</td>
                    <td className="py-4 px-4">
                      <span className={`px-2.5 py-1 rounded-md text-[10px] font-semibold ${inv.type === "sales" ? "bg-slate-100 text-slate-700" : "bg-slate-100 text-slate-600"}`}>
                        {inv.type === "sales" ? "مبيعات" : "مشتريات"}
                      </span>
                    </td>
                    <td className="py-4 px-4 font-semibold text-slate-900 text-xs truncate max-w-[140px]">{inv.customer_supplier_name}</td>
                    <td className="py-4 px-4 text-slate-600 text-xs font-medium">
                      {inv.payment_source === "cash_register" ? "الدرج" : "الخزنة"}
                    </td>
                    <td className="py-4 px-4 text-left font-semibold text-slate-900">{inv.total.toFixed(2)} <span className="text-[10px] text-slate-400">ج.م</span></td>
                    <td className="py-4 px-4 text-center">
                      {inv.status === "returned" ? (
                        <span className="inline-flex items-center gap-1.5 bg-red-50 text-red-600 border border-red-100/60 text-[10px] font-semibold px-2 py-0.5 rounded-md animate-pulse">
                          <RotateCcw size={12} strokeWidth={1.5} />
                          <span>مرتجعة بالكامل</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center text-slate-500 text-[10px] font-medium border border-slate-200 px-2.5 py-0.5 rounded-md">
                          نشطة
                        </span>
                      )}
                    </td>
                    <td className="py-4 px-4 text-center">
                      <div className="flex items-center justify-center gap-1.5 transition-opacity">
                        
                        {/* 1. VIEW DETAILED ITEMS (Eye) */}
                        <button
                          id={`btn-view-inv-${inv.id}`}
                          onClick={() => handleViewInvoice(inv)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 bg-white border border-slate-200 shadow-sm transition-all cursor-pointer"
                          title="عرض الأصناف التفصيلية والمنتجات للفاتورة"
                        >
                          <Eye size={14} strokeWidth={1.5} />
                        </button>

                        {/* 2. EDIT BUTTON (Saves Meta) - controlled by permission edit_invoice */}
                        {canEditInvoice ? (
                          <button
                            id={`btn-edit-inv-${inv.id}`}
                            onClick={() => {
                              setEditInvoice(inv);
                              setEditCustomerName(inv.customer_supplier_name);
                              setEditPaymentSource(inv.payment_source);
                              setEditPaid(inv.paid);
                              setEditRemaining(inv.remaining);
                            }}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 bg-white border border-slate-200 shadow-sm transition-all cursor-pointer"
                            title="تعديل تفاصيل الفاتورة وقيمة الدفع"
                          >
                            <Edit size={14} strokeWidth={1.5} />
                          </button>
                        ) : (
                          <button
                            disabled
                            className="p-1.5 rounded-lg text-slate-300 bg-slate-50 border border-slate-100 cursor-not-allowed"
                            title="تحتاج لصلاحية تعديل الفواتير"
                          >
                            <Lock size={12} strokeWidth={1.5} />
                          </button>
                        )}

                        {/* 3. RETURN / REFUND BUTTON - controlled by permission return_invoice */}
                        {canReturnInvoice ? (
                          <button
                            id={`btn-return-inv-${inv.id}`}
                            onClick={() => setReturnInvoice(inv)}
                            disabled={inv.status === "returned"}
                            className={`p-1.5 rounded-lg border transition-all cursor-pointer shadow-sm ${
                              inv.status === "returned" 
                                ? "text-slate-300 bg-slate-50 border-slate-100 cursor-not-allowed" 
                                : "text-slate-500 hover:text-slate-900 bg-white border-slate-200"
                            }`}
                            title="إجراء مرتجع مالي بضاعة واستعادة قيم الخزائن"
                          >
                            <RotateCcw size={14} strokeWidth={1.5} />
                          </button>
                        ) : (
                          <button
                            disabled
                            className="p-1.5 rounded-lg text-slate-300 bg-slate-50 border border-slate-100 cursor-not-allowed"
                            title="تحتاج لصلاحية مرتجع الفواتير"
                          >
                            <Lock size={12} strokeWidth={1.5} />
                          </button>
                        )}

                        {/* 4. DELETE BUTTON - controlled by permission delete_invoice */}
                        {canDeleteInvoice ? (
                          <button
                            id={`btn-delete-inv-${inv.id}`}
                            onClick={() => {
                              setDeleteId(inv.id || null);
                              setDeleteInvoiceNumber(inv.invoice_number);
                            }}
                            className="p-1.5 rounded-lg text-red-500 hover:text-red-600 bg-white border border-slate-200 shadow-sm transition-all cursor-pointer"
                            title="إلغاء وحذف الفاتورة نهائياً مع استعادة المخزن تزامناً"
                          >
                            <Trash2 size={14} strokeWidth={1.5} />
                          </button>
                        ) : (
                          <button
                            disabled
                            className="p-1.5 rounded-lg text-slate-300 bg-slate-50 border border-slate-100 cursor-not-allowed"
                            title="تحتاج لصلاحية حذف الفواتير"
                          >
                            <Lock size={12} strokeWidth={1.5} />
                          </button>
                        )}

                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-700 font-bold">
                    لا يوجد فواتير منشأة تطابق صلاحيات عرضك حالياً.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* VIEW RECEIPT ITEMS MODAL */}
      {viewInvoice && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex justify-center items-center p-4 sm:p-6 z-50 animate-fade-in" id="modal-invoice-receipt">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 sm:p-6 border border-slate-200 shadow-xl relative space-y-5 max-h-[90vh] flex flex-col">
            
            <div className="flex justify-between items-center border-b border-slate-100 pb-3 shrink-0">
              <div className="text-right">
                <h4 className="text-sm font-black text-slate-900">سند الفاتورة رقم: {viewInvoice.invoice_number}</h4>
                <p className="text-[10px] text-slate-700 font-bold">تاريخ المعاملة: {viewInvoice.date}</p>
              </div>
              <button
                onClick={() => setViewInvoice(null)}
                className="p-1.5 rounded-full bg-slate-50 hover:bg-slate-100 text-slate-750 cursor-pointer font-bold"
              >
                <X size={16} />
              </button>
            </div>

            <div className="text-xs space-y-1.5 bg-slate-50 p-3 rounded-xl border border-slate-200 text-right font-medium">
              <div className="grid grid-cols-2 gap-2">
                <div><span className="text-slate-750 font-bold">منشئ السند:</span> <span className="font-extrabold text-slate-900">{viewInvoice.created_by || "الكاشير"}</span></div>
                <div><span className="text-slate-750 font-bold">طريقة الدفع:</span> <span className="text-slate-900 font-extrabold">{viewInvoice.payment_source === "cash_register" ? "درج الكاشير" : "الخزنة الرئيسية"}</span></div>
              </div>
              <div className="grid grid-cols-2 gap-2 pb-1 border-t border-slate-250 pt-1.5">
                <div><span className="text-slate-750 font-bold">النوع:</span> <span className="font-bold text-slate-900">{viewInvoice.type === "sales" ? "مبيعات" : "مشتريات"}</span></div>
                <div><span className="text-slate-750 font-bold">الطرف الثالث:</span> <span className="font-bold text-slate-900">{viewInvoice.customer_supplier_name}</span></div>
              </div>
            </div>

            <div className="space-y-2 flex-1 min-h-0 flex flex-col">
              <p className="text-[10px] font-black text-slate-805 text-right shrink-0">أصناف الفاتورة:</p>
              
              {loadingItems ? (
                <div className="py-8 text-center text-slate-750 text-xs font-bold animate-pulse shrink-0">جاري تحميل أصناف الفاتورة بآلية أمنة...</div>
              ) : viewInvoiceItems.length > 0 ? (
                <div className="flex-1 overflow-y-auto min-h-[100px] border border-slate-200 rounded-xl divide-y divide-slate-100 text-right text-xs scrollbar-none">
                  {viewInvoiceItems.map((item, id) => (
                    <div key={id} className="p-2.5 flex justify-between items-center hover:bg-slate-50">
                      <div>
                        <p className="font-bold text-slate-950">{item.name}</p>
                        <p className="text-[10px] text-slate-755 font-mono font-bold">{item.barcode}</p>
                      </div>
                      <div className="text-left font-semibold text-slate-900">
                        <p>{item.quantity} {item.unit} &times; {item.price.toFixed(2)} ج.م</p>
                        <p className="text-slate-950 font-black">{item.total.toFixed(2)} ج.م</p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-center py-6 text-slate-700 font-black text-xs">لا توجد أصناف مسجلة في هذه الفاتورة.</p>
              )}
            </div>

            <div className="border-t border-slate-100 pt-4 text-xs space-y-2 text-right shrink-0">
              <div className="flex justify-between font-semibold">
                <span className="text-slate-800 font-bold">المجموع الفرعي:</span>
                <span className="text-slate-900 font-bold">{viewInvoice.subtotal?.toFixed(2) || viewInvoice.total.toFixed(2)} ج.م</span>
              </div>
              <div className="flex justify-between text-slate-800 font-bold text-[11px]">
                <span>الخصومات والضرائب:</span>
                <span className="text-slate-905">خصم: {viewInvoice.discount?.toFixed(2) || 0} ج.م / ضريبة: {viewInvoice.tax?.toFixed(2) || 0} ج.م</span>
              </div>
              <div className="flex justify-between font-extrabold text-sm border-t border-slate-100 pt-2 text-slate-950">
                <span>المبلغ الإجمالي المطلق:</span>
                <span>{viewInvoice.total.toFixed(2)} ج.م</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>المدفوع كاش: {viewInvoice.paid?.toFixed(2)} ج.م</span>
                <span className={viewInvoice.remaining > 0 ? "text-red-650 font-bold" : "text-green-700 font-bold"}>
                  المتبقي: {viewInvoice.remaining?.toFixed(2)} ج.م
                </span>
              </div>
            </div>

            <button
              onClick={() => setViewInvoice(null)}
              className="w-full bg-slate-900 hover:bg-slate-950 text-white font-medium py-2.5 rounded-xl text-sm transition-all cursor-pointer text-center shrink-0"
            >
              إغلاق نافذة السند
            </button>
          </div>
        </div>
      )}

      {/* EDIT INVOICE MODAL */}
      {editInvoice && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex justify-center items-center p-4 sm:p-6 z-50 animate-fade-in" id="modal-edit-invoice">
          <form onSubmit={handleSaveEditInvoice} className="bg-white rounded-2xl max-w-md w-full p-5 sm:p-6 border border-slate-200 shadow-xl relative space-y-4 max-h-[90vh] overflow-y-auto scrollbar-none">
            
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <h4 className="text-sm font-black text-slate-950 flex items-center gap-1.5">
                <Edit size={16} />
                <span>صيانة وتعديل قيم الفاتورة رقم: {editInvoice.invoice_number}</span>
              </h4>
              <button
                type="button"
                onClick={() => setEditInvoice(null)}
                className="p-1.5 rounded-full bg-slate-50 hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="space-y-3 text-right text-xs">
              
              <div>
                <label className="block text-slate-800 font-extrabold mb-1">اسم العميل / الجهة الموردة:</label>
                <input
                  type="text"
                  required
                  value={editCustomerName}
                  onChange={(e) => setEditCustomerName(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-right focus:ring-2 focus:ring-slate-950/20 text-xs focus:outline-none font-bold text-slate-900"
                />
              </div>

              <div>
                <label className="block text-slate-800 font-extrabold mb-1">المصدر والوعاء المالي للفاتورة:</label>
                <select
                  value={editPaymentSource}
                  onChange={(e: any) => setEditPaymentSource(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-right focus:ring-2 focus:ring-slate-950/20 text-xs focus:outline-none font-bold text-slate-900"
                >
                  <option value="cash_register">درج الكاشير الحالي</option>
                  <option value="main_safe">الخزينة الاستراتيجية الكبرى</option>
                </select>
              </div>

              <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100 flex justify-between items-center mb-1">
                <span className="font-bold text-slate-800">المبلغ الإجمالي الأصلي للفاتورة:</span>
                <span className="font-black text-slate-950">{editInvoice.total.toFixed(2)} ج.م</span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-800 font-extrabold mb-1">المبلغ المدفوع (ج.م):</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={editPaid}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setEditPaid(val);
                      setEditRemaining(Math.max(0, editInvoice.total - val));
                    }}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-center font-bold focus:ring-2 focus:ring-slate-950/20 text-xs focus:outline-none font-bold text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-slate-800 font-extrabold mb-1">المبلغ المتبقي (تلقائي):</label>
                  <input
                    type="number"
                    disabled
                    value={editRemaining.toFixed(2)}
                    className="w-full bg-slate-100 border border-slate-200 rounded-xl px-3 py-2 text-center font-bold text-xs text-slate-900 focus:outline-none font-bold"
                  />
                </div>
              </div>

              <p className="text-[10px] text-red-650 font-semibold bg-red-50 p-2 rounded-lg">
                * تنبيه أمني: تعديل الفواتير بعد كتابتها يغير توازنات الخزنة والدرج بتقرير الأرباح السنوي فوراً، وسيتم تسجيل التعديل والموظف المسؤول بالكامل باللوج.
              </p>
            </div>

            <div className="flex gap-2.5 pt-3">
              <button
                type="submit"
                id="btn-confirm-edit-invoice-modal"
                className="flex-1 bg-slate-950 hover:bg-black text-white font-bold py-2.5 rounded-xl text-xs transition-all cursor-pointer text-center"
              >
                تحديث وحفظ السند
              </button>
              <button
                type="button"
                onClick={() => setEditInvoice(null)}
                className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-2.5 rounded-xl text-xs transition-all cursor-pointer text-center"
              >
                إلغاء التعديل
              </button>
            </div>
          </form>
        </div>
      )}

      {/* SECURITY DELETE CONFIRM MODAL */}
      {deleteId && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex justify-center items-center p-4 sm:p-6 z-50 animate-fade-in" id="modal-delete-confirm">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 sm:p-6 border border-slate-200 shadow-xl space-y-4 text-center max-h-[90vh] overflow-y-auto scrollbar-none">
            
            <div className="w-12 h-12 bg-red-50 text-red-600 rounded-full flex items-center justify-center mx-auto shadow-sm">
              <Trash2 size={22} />
            </div>

            <div className="space-y-1">
              <h4 className="text-sm font-black text-slate-950">هل تريد إلغاء وحذف الفاتورة رقم {deleteInvoiceNumber}؟</h4>
              <p className="text-[11px] text-slate-800 max-w-md mx-auto leading-relaxed font-semibold">
                إن حذف هذه الفاتورة سيعمل على **تصفير مبيعاتها بشكل كامل في الخزنة المخصصة** واسترجاع/خصم كميات الأصناف المودعة بالفاتورة إلى مستويات مخزن المستودع كتعويض تلقائياً لمنع التلاعب المالي من الكاشير.
              </p>
            </div>

            <div className="flex gap-2.5 pt-2">
              <button
                onClick={handleDeleteInvoice}
                id="btn-confirm-delete-action"
                className="flex-1 bg-slate-800 hover:bg-slate-900 text-white font-bold py-2.5 rounded-xl text-xs transition-all cursor-pointer"
              >
                تأكيد الحذف والأرصدة
              </button>
              <button
                onClick={() => setDeleteId(null)}
                className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-2.5 rounded-xl text-xs transition-all cursor-pointer"
              >
                إلغاء وتراجع
              </button>
            </div>
          </div>
        </div>
      )}

      {/* HIGH-SECURITY RETURN CONFIRM MODAL */}
      {returnInvoice && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex justify-center items-center p-4 sm:p-6 z-50 animate-fade-in" id="modal-return-confirm" style={{ direction: "rtl" }}>
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 sm:p-6 border border-slate-200 shadow-xl space-y-4 text-center max-h-[90vh] overflow-y-auto scrollbar-none">
            
            <div className="w-12 h-12 bg-yellow-50 text-yellow-605 rounded-full flex items-center justify-center mx-auto shadow-sm">
              <RotateCcw size={22} className="text-yellow-700" />
            </div>

            <div className="space-y-2">
              <h4 className="text-sm font-black text-slate-950">إجراء مرتجع مالي على الفاتورة: ({returnInvoice.invoice_number})</h4>
              
              {/* Tabs for Return type selection */}
              <div className="flex bg-slate-100 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setReturnType("partial")}
                  className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-all ${
                    returnType === "partial" ? "bg-white text-slate-950 shadow-xs" : "text-slate-500 hover:text-slate-950"
                  }`}
                >
                  مرتجع جزئي (أصناف محددة)
                </button>
                <button
                  type="button"
                  onClick={() => setReturnType("full")}
                  className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-all ${
                    returnType === "full" ? "bg-white text-slate-950 shadow-xs" : "text-slate-500 hover:text-slate-950"
                  }`}
                >
                  مرتجع كلي (شامل للفاتورة)
                </button>
              </div>
            </div>

            {returnType === "partial" ? (
              <div className="space-y-3 text-right">
                <p className="text-[11px] text-slate-800 leading-relaxed font-semibold">
                  الرجاء تحديد كميات المواد التي يرغب العميل في إرجاعها للمخزن. سيقوم النظام بحساب التغيرات الضريبية ونسب الخصم وإعادتها فورياً لدرج الكاشير المالي.
                </p>

                {loadingReturnDetails ? (
                  <div className="text-center py-6 text-xs text-slate-700 animate-pulse font-bold">
                    جاري تحميل تفاصيل الفاتورة والأصناف المقيدة...
                  </div>
                ) : (
                  <div className="space-y-2 max-h-52 overflow-y-auto border border-slate-100 rounded-2xl p-3 bg-slate-50">
                    {returnInvoiceDetails?.items && returnInvoiceDetails.items.length > 0 ? (
                      returnInvoiceDetails.items.map((item: any) => {
                        const remaining = item.quantity - (item.returned_quantity || 0);
                        return (
                          <div key={item.id} className="flex justify-between items-center border-b border-white pb-2 last:border-0 last:pb-0">
                            <div>
                              <p className="text-xs font-black text-slate-800">{item.name}</p>
                              <p className="text-[10px] text-slate-700 font-bold">
                                كمية الفاتورة: {item.quantity} {item.unit} | استرجع سابقاً: {item.returned_quantity || 0}
                              </p>
                            </div>
                            
                            <div className="flex items-center gap-2">
                              {remaining > 0 ? (
                                <>
                                  <button
                                    type="button"
                                    disabled={(returnQuantities[item.id] || 0) <= 0}
                                    onClick={() =>
                                      setReturnQuantities({
                                        ...returnQuantities,
                                        [item.id]: Math.max(0, (returnQuantities[item.id] || 0) - 1)
                                      })
                                    }
                                    className="w-6 h-6 rounded-lg bg-white border border-slate-200 text-slate-800 hover:bg-slate-50 transition-all font-bold flex items-center justify-center cursor-pointer disabled:opacity-40"
                                  >
                                    -
                                  </button>
                                  <span className="text-xs font-black w-8 text-center text-slate-900">
                                    {returnQuantities[item.id] || 0}
                                  </span>
                                  <button
                                    type="button"
                                    disabled={(returnQuantities[item.id] || 0) >= remaining}
                                    onClick={() =>
                                      setReturnQuantities({
                                        ...returnQuantities,
                                        [item.id]: Math.min(remaining, (returnQuantities[item.id] || 0) + 1)
                                      })
                                    }
                                    className="w-6 h-6 rounded-lg bg-white border border-slate-200 text-slate-800 hover:bg-slate-50 transition-all font-bold flex items-center justify-center cursor-pointer disabled:opacity-40"
                                  >
                                    +
                                  </button>
                                </>
                              ) : (
                                <span className="text-[10px] text-red-500 font-bold bg-red-50 py-1 px-2.5 rounded-lg animate-fade-in">
                                  تم الإرجاع كاملاً
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })
                    ) : (
                      <p className="text-center py-2 text-[11px] text-slate-700 font-bold">لا يوجد أصناف في هذه الفاتورة.</p>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-1">
                <p className="text-[11px] text-slate-800 max-w-md mx-auto leading-relaxed font-semibold animate-none">
                  سيتم **إلغاء مبيعات الفاتورة بالكامل في الخزنة كأثر رجعي بقيمة {returnInvoice.total.toFixed(2)} ج.م** من {returnInvoice.payment_source === "cash_register" ? "درج الكاشير الحالي" : "الخزنة الميدانية"}. وستتم إعادة كافة الأصناف المتبقية لمستويات المخزون بالدكان تلقائياً.
                </p>
                <div className="bg-slate-50 border border-slate-100 p-2.5 rounded-xl text-xs space-y-1 text-right max-h-32 overflow-y-auto">
                  <span className="font-bold text-[10px] text-slate-850">تفاصيل السند المسترجع بالكامل:</span>
                  <p className="font-bold text-slate-700">&bull; القيمة الكلية: {returnInvoice.total} ج.م</p>
                  <p className="font-bold text-slate-700">&bull; الموظف المسؤول: {returnInvoice.created_by}</p>
                </div>
              </div>
            )}

            <p className="text-[10px] text-yellow-700 bg-yellow-50 rounded-lg p-2 font-semibold text-right leading-relaxed animate-pulse">
              * مراقبة أمنية: إذا كان منفذ طلب المرتجع هو الكاشير، سيظهر للسوبرفايزر في السجل تنبيه فوري باللون الأحمر للرقابة والتدقيق لمنع التلاعب بالعمولات.
            </p>

            <div className="flex gap-2.5 pt-2">
              <button
                onClick={handleReturnInvoice}
                id="btn-confirm-return-action"
                className="flex-1 bg-slate-950 hover:bg-black text-white font-bold py-2.5 rounded-xl text-xs transition-colors cursor-pointer shadow-md shadow-slate-950/20"
              >
                تأكيد المرتجع المالي
              </button>
              <button
                onClick={() => setReturnInvoice(null)}
                className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-2.5 rounded-xl text-xs transition-colors cursor-pointer"
              >
                إلغاء المعاملة
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
