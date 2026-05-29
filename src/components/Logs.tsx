import React, { useEffect, useState } from "react";
import {
  ClipboardList,
  Search,
  RefreshCw,
  AlertTriangle,
  Clock,
  User as UserIcon,
  HardDrive,
  Lock,
  Filter,
  CheckCircle,
  Tag,
  FileSpreadsheet
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { ActivityLog, User } from "../types";

interface LogsProps {
  currentUser?: User | null;
}

export default function Logs({ currentUser }: LogsProps = {}) {
  const [logsList, setLogsList] = useState<ActivityLog[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState<"all" | "sales_purchases" | "items_pricing" | "employees_auth" | "partners_expenses">("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 20;

  const fetchLogs = async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/logs");
      if (!response.ok) throw new Error("فشلت الشبكة في جلب سجلات العمليات تفصيليًا.");
      const data = await response.json();
      setLogsList(data);
    } catch (err: any) {
      setError(err.message || "حدث خطأ غير متوقع.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, []);

  const canView = currentUser?.role === "admin" || currentUser?.permissions?.includes("reports");

  if (!canView) {
    return (
      <div className="flex-1 p-6 flex flex-col items-center justify-center text-right font-sans select-none" id="logs-unauthorized" style={{ direction: "rtl" }}>
        <div className="bg-white p-8 rounded-3xl border border-slate-200 text-center max-w-md space-y-4 shadow-sm animate-fade-in">
          <div className="w-12 h-12 bg-red-50 text-red-650 rounded-full flex items-center justify-center mx-auto shadow-sm">
            <AlertTriangle className="text-red-700" size={24} />
          </div>
          <h3 className="text-base font-black text-slate-900 font-extrabold">صلاحية غير كافية للدخول</h3>
          <p className="text-xs text-slate-500 leading-relaxed font-semibold">
            عذراً، صلاحيات الحساب الحالي غير مؤهلة لمشاهدة سجل الحركات الأمنية أو مراقبة تعديلات المستخدمين وإيصالات المرتجعات.
          </p>
        </div>
      </div>
    );
  }

  // Reset page when filtering
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, activeCategory]);

  // Map category keywords to log action categories
  const matchesCategory = (log: ActivityLog) => {
    if (activeCategory === "all") return true;
    
    const act = log.action.toLowerCase();
    const det = log.details.toLowerCase();

    if (activeCategory === "sales_purchases") {
      return act.includes("فاتورة") || act.includes("بيع") || act.includes("شراء") || act.includes("مرتجع") || det.includes("فاتورة") || det.includes("مرتجع");
    }
    if (activeCategory === "items_pricing") {
      return act.includes("صنف") || act.includes("تعديل صنف") || act.includes("إضافة صنف") || act.includes("حذف صنف") || act.includes("سعر") || det.includes("سعر");
    }
    if (activeCategory === "employees_auth") {
      return act.includes("دخول") || act.includes("مستخدم") || act.includes("خروج") || act.includes("تسجيل") || det.includes("كلمة المرور") || act.includes("تعديل بيانات المستخدم");
    }
    if (activeCategory === "partners_expenses") {
      return act.includes("شريك") || act.includes("مصروف") || act.includes("قيد") || act.includes("بند") || det.includes("شريك") || det.includes("مصروف");
    }
    return true;
  };

  const filteredLogs = logsList.filter(
    (log) =>
      matchesCategory(log) && (
        log.action.toLowerCase().includes(searchQuery.toLowerCase()) ||
        log.user.toLowerCase().includes(searchQuery.toLowerCase()) ||
        log.details.toLowerCase().includes(searchQuery.toLowerCase())
      )
  );

  const totalPages = Math.ceil(filteredLogs.length / itemsPerPage) || 1;
  const startIndex = (currentPage - 1) * itemsPerPage;
  const paginatedLogs = filteredLogs.slice(startIndex, startIndex + itemsPerPage);

  // Helper to parse details for structured old vs new labels (e.g. "[سعر الصنف من 15 إلى 18]")
  const parseChangesToBadges = (details: string) => {
    // If the text contains modifications separated by "|" or showing "من X إلى Y" or "->"
    // Let's split it nicely to render them as structured UI components.
    if (!details) return null;

    if (details.includes("|")) {
      const parts = details.split("|");
      return (
        <div className="flex flex-wrap gap-1.5 mt-2 overflow-hidden">
          {parts.map((p, idx) => {
            const cleanP = p.trim().replace(/^\[|\]$/g, "");
            return (
              <span key={idx} className="bg-slate-100/90 text-slate-800 text-[9px] font-black py-0.5 px-2 rounded-md border border-slate-200">
                {cleanP}
              </span>
            );
          })}
        </div>
      );
    }

    if (details.includes("->") || details.includes("إلى")) {
      return (
        <div className="flex flex-wrap gap-1.5 mt-2">
          <span className="bg-yellow-50 text-yellow-800 text-[9px] font-black py-0.5 px-2 rounded-md border border-yellow-200">
            {details}
          </span>
        </div>
      );
    }

    return null;
  };

  // Label color themes for actions
  const getActionTheme = (action: string) => {
    const act = action.toLowerCase();
    if (act.includes("تعديل") || act.includes("تحديث")) return "bg-yellow-50 text-yellow-700 border-yellow-100";
    if (act.includes("حذف") || act.includes("إلغاء") || act.includes("إقصاء")) return "bg-red-50 text-red-700 border-red-100";
    if (act.includes("إضافة") || act.includes("قيد") || act.includes("قيد مصروف")) return "bg-slate-50 text-slate-700 border-slate-100";
    if (act.includes("دخول") || act.includes("خروج")) return "bg-slate-50 text-slate-700 border-slate-100";
    return "bg-slate-50 text-slate-705 border-slate-100";
  };

  return (
    <div className="flex-1 p-4 md:p-6 lg:p-8 overflow-y-auto space-y-4 md:space-y-6 font-sans select-none text-right scrollbar-none" id="logs-view" style={{ direction: "rtl" }}>
      
      {/* Immutable security certified Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white p-5 md:p-6 rounded-3xl border border-gray-100 shadow-sm relative overflow-hidden">
        
        {/* Subtle decorative security lock icon */}
        <div className="absolute left-0 top-0 translate-x-3 -translate-y-3 opacity-[0.03] pointer-events-none">
          <Lock size={120} />
        </div>

        <div className="text-right space-y-1">
          <h2 className="text-xl font-extrabold text-slate-950 flex items-center gap-2">
            <ClipboardList size={22} className="text-slate-950" />
            <span>سجل الرقابة العملياتية والحماية الحسابية</span>
          </h2>
          <p className="text-xs text-slate-900 font-extrabold">
            تتبع شامل ثنائي الاتجاه لكافة حركات النظام والتدوير المالي ثانية بثانية
          </p>

          {/* Immutable warning banner */}
          <div className="bg-slate-900 text-white inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-800 text-[10px] mt-2 font-extrabold">
            <Lock size={13} className="text-slate-400" />
            <span>تأمين النواة المالي: هذا السجل محمي بروتوكولياً ومقفل ضد أي مسح أو إفراغ حتى للأجهزة الإدارية العليا</span>
          </div>
        </div>

        <button
          id="btn-refresh-logs-api"
          onClick={fetchLogs}
          className="flex items-center gap-2 bg-slate-100 hover:bg-slate-200 border border-slate-200 p-2.5 rounded-xl text-xs font-black text-slate-800 transition-all cursor-pointer z-10"
        >
          <RefreshCw size={14} className="text-slate-800 animate-spin-hover" />
          <span>تحديث مباشر حركي</span>
        </button>
      </div>

      {error && (
        <div className="bg-red-50 border-r-4 border-red-500 p-4 rounded-xl text-red-700 text-xs flex items-center gap-3 font-bold" id="logs-error">
          <AlertTriangle size={16} />
          <p>{error}</p>
        </div>
      )}

      {/* Advanced filters segment */}
      <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm space-y-4" id="logs-filters-panel">
        
        {/* Row 1: Search query */}
        <div className="relative">
          <input
            id="logs-search-input-instant"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ابحث برمز الصنف، الموظف المنفذ، رقم الفاتورة، أو الكلمات التفصيلية كالسعر أو التاريخ..."
            className="w-full bg-slate-50 border border-slate-100 rounded-xl py-2.5 pr-10 pl-4 text-right text-xs text-gray-800 font-bold focus:outline-none focus:ring-1 focus:ring-slate-900 transition-all"
          />
          <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-gray-405">
            <Search size={16} />
          </div>
        </div>

        {/* Row 2: Sub-categories categories pills */}
        <div className="flex flex-wrap gap-1.5 text-xs font-bold pt-1">
          <button
            onClick={() => setActiveCategory("all")}
            className={`py-2 px-3 rounded-lg border text-[10px] transition-all cursor-pointer ${
              activeCategory === "all"
                ? "bg-slate-900 text-white border-slate-950 shadow-xs"
                : "bg-slate-50 text-slate-600 border-slate-100 hover:bg-slate-100"
            }`}
          >
            الكل ({logsList.length})
          </button>
          <button
            onClick={() => setActiveCategory("sales_purchases")}
            className={`py-2 px-3 rounded-lg border text-[10px] transition-all cursor-pointer ${
              activeCategory === "sales_purchases"
                ? "bg-slate-900 text-white border-slate-950 shadow-xs"
                : "bg-slate-50 text-slate-600 border-slate-100 hover:bg-slate-100"
            }`}
          >
            الفواتير والمبيعات ({logsList.filter(l => matchesCategory({ ...l, action: "فاتورة", details: "" } as any)).length})
          </button>
          <button
            onClick={() => setActiveCategory("items_pricing")}
            className={`py-2 px-3 rounded-lg border text-[10px] transition-all cursor-pointer ${
              activeCategory === "items_pricing"
                ? "bg-slate-900 text-white border-slate-950 shadow-xs"
                : "bg-slate-50 text-slate-600 border-slate-100 hover:bg-slate-100"
            }`}
          >
            الأصناف والتحديث الكودي ({logsList.filter(l => matchesCategory({ ...l, action: "تعديل صنف", details: "" } as any)).length})
          </button>
          <button
            onClick={() => setActiveCategory("employees_auth")}
            className={`py-2 px-3 rounded-lg border text-[10px] transition-all cursor-pointer ${
              activeCategory === "employees_auth"
                ? "bg-slate-900 text-white border-slate-950 shadow-xs"
                : "bg-slate-50 text-slate-600 border-slate-100 hover:bg-slate-100"
            }`}
          >
            الموظفين وتأمين الولوج ({logsList.filter(l => matchesCategory({ ...l, action: "دخول", details: "" } as any)).length})
          </button>
          <button
            onClick={() => setActiveCategory("partners_expenses")}
            className={`py-2 px-3 rounded-lg border text-[10px] transition-all cursor-pointer ${
              activeCategory === "partners_expenses"
                ? "bg-slate-900 text-white border-slate-950 shadow-xs"
                : "bg-slate-50 text-slate-600 border-slate-100 hover:bg-slate-100"
            }`}
          >
            الشركاء والمصروفات ({logsList.filter(l => matchesCategory({ ...l, action: "شريك", details: "" } as any)).length})
          </button>
        </div>
      </div>

      {/* Main timeline listing */}
      {loading ? (
        <div className="p-16 text-center text-[#222] bg-white rounded-3xl border border-gray-150 shadow-xs animate-pulse font-extrabold text-xs">
          جاري قراءة وتجميع تسلسلات الرقابة من قفل قواعد البيانات المغلق...
        </div>
      ) : paginatedLogs.length > 0 ? (
        <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-4 md:p-6 space-y-4" id="logs-timeline-container">
          <div className="space-y-3.5" id="logs-interactive-list">
            {paginatedLogs.map((log) => {
              const dateObj = new Date(log.timestamp);
              const dateStr = dateObj.toLocaleDateString("ar-EG");
              const timeStr = dateObj.toLocaleTimeString("ar-EG", {
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit"
              });

              return (
                <div
                  key={log.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-50/50 p-4.5 rounded-2xl border border-slate-150/40 hover:border-slate-200 hover:bg-white transition-all text-right"
                  id={`log-trail-${log.id}`}
                >
                  {/* Left part: Action name and info parser */}
                  <div className="flex gap-3 text-right flex-1 items-start">
                    <div className="w-9 h-9 rounded-xl bg-slate-100/80 border border-slate-200 text-slate-700 flex items-center justify-center shrink-0 mt-0.5 font-bold">
                      <ClipboardList size={17} />
                    </div>
                    <div className="space-y-1 w-full">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`px-2.5 py-0.5 rounded-lg text-[9px] font-extrabold border ${getActionTheme(log.action)}`}>
                          {log.action}
                        </span>
                        <span className="text-[10px] text-slate-800 font-extrabold flex items-center gap-1">
                          <Clock size={11} />
                          <span>{dateStr} {timeStr}</span>
                        </span>
                      </div>
                      
                      <p className="text-[11px] text-slate-800 leading-relaxed font-bold mt-1.5">{log.details}</p>
                      
                      {/* Structure modifications display */}
                      {parseChangesToBadges(log.details)}
                    </div>
                  </div>

                  {/* Right part: Operator user info */}
                  <div className="flex items-center gap-1.5 justify-end text-[10px] font-black text-slate-705 border-t sm:border-t-0 sm:pt-0 pt-2 border-slate-100 shrink-0">
                    <span className="bg-slate-100 text-slate-800 px-2.5 py-1 rounded-lg">المنفذ: {log.user}</span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Pagination tools */}
          {totalPages > 1 && (
            <div className="flex justify-between items-center bg-slate-50 p-3 rounded-2xl text-[10px] pt-4 font-bold" id="logs-pagination-toolbar">
              <button
                id="btn-logs-page-prev"
                disabled={currentPage === 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="px-4 py-2 bg-white border border-gray-100 rounded-xl font-extrabold hover:bg-slate-100 cursor-pointer disabled:opacity-40"
              >
                الصفحة السابقة
              </button>
              <span className="text-gray-500 text-[11px] font-extrabold">
                صفحة <span className="text-slate-900 font-black">{currentPage}</span> من <span className="text-slate-900 font-black">{totalPages}</span> (إجمالي {filteredLogs.length} سجل رقابة)
              </span>
              <button
                id="btn-logs-page-next"
                disabled={currentPage === totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="px-4 py-2 bg-white border border-gray-100 rounded-xl font-extrabold hover:bg-slate-100 cursor-pointer disabled:opacity-40"
              >
                الصفحة التالية
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="bg-white p-16 text-center text-[#222] rounded-3xl border border-gray-150 shadow-sm" id="logs-empty-view">
          <HardDrive size={38} className="mx-auto mb-2.5 text-[#222]" />
          <p className="text-xs font-bold">لا تتوفر أي سجلات رقابية متوافقة مع المحددات الحالية.</p>
        </div>
      )}
    </div>
  );
}
