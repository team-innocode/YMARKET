import React, { useEffect, useState } from "react";
import {
  ClipboardCheck,
  Search,
  History,
  RotateCcw,
  CheckCircle,
  AlertTriangle,
  FileText,
  Printer,
  TrendingDown,
  TrendingUp,
  Coins,
  Package,
  ArrowUpDown,
  Filter
} from "lucide-react";
import { User, Item, InventoryAudit as AuditType, InventoryAuditItem as AuditItemType } from "../types";

interface InventoryAuditProps {
  currentUser: User | null;
}

export default function InventoryAudit({ currentUser }: InventoryAuditProps) {
  // Navigation: "new_audit" (Active session) or "history" (Past audits)
  const [activeSubTab, setActiveSubTab] = useState<"new_audit" | "history">("new_audit");

  const [items, setItems] = useState<Item[]>([]);
  const [audits, setAudits] = useState<AuditType[]>([]);
  const [loadingItems, setLoadingItems] = useState(false);
  const [loadingAudits, setLoadingAudits] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterDiscrepancyOnly, setFilterDiscrepancyOnly] = useState(false);

  // Active session quantities: item barcode -> actual quantity text/number
  const [actualQuantities, setActualQuantities] = useState<Record<string, number>>({});
  const [prefilled, setPrefilled] = useState(false);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  // History detail viewing
  const [selectedAuditId, setSelectedAuditId] = useState<number | null>(null);
  const [auditDetail, setAuditDetail] = useState<{ audit: AuditType; items: AuditItemType[] } | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const isAdminOrStorekeeper = currentUser?.role === "admin" || currentUser?.role === "storekeeper";

  // Fetch items from API
  const fetchItems = async () => {
    setLoadingItems(true);
    try {
      const res = await fetch("/api/items");
      if (!res.ok) throw new Error("فشلت الشبكة في تحميل قائمة الأصناف.");
      const data = await res.json();
      setItems(data);
      
      // Initialize actual quantities to 0 by default
      const initialQ: Record<string, number> = {};
      data.forEach((it: Item) => {
        initialQ[it.barcode] = 0;
      });
      setActualQuantities(initialQ);
      setPrefilled(false);
      setError("");
    } catch (err: any) {
      setError(err.message || "حدث خطأ أثناء تحميل الأصناف.");
    } finally {
      setLoadingItems(false);
    }
  };

  // Fetch past audits
  const fetchAudits = async () => {
    setLoadingAudits(true);
    try {
      const res = await fetch("/api/inventory/audits");
      if (!res.ok) throw new Error("فشلت الشبكة في جلب أرشيف الجرد.");
      const data = await res.json();
      setAudits(data);
    } catch (err: any) {
      console.error("Error loading audits:", err);
    } finally {
      setLoadingAudits(false);
    }
  };

  // Load specific audit details
  const fetchAuditDetail = async (id: number) => {
    setLoadingDetail(true);
    setSelectedAuditId(id);
    try {
      const res = await fetch(`/api/inventory/audits/${id}`);
      if (!res.ok) throw new Error("فشل جلب تفاصيل الجلسة المطلوبة.");
      const data = await res.json();
      setAuditDetail(data);
    } catch (err: any) {
      alert(err.message || "عفواً، فشل جلب التفاصيل.");
    } finally {
      setLoadingDetail(false);
    }
  };

  useEffect(() => {
    fetchItems();
    fetchAudits();
  }, []);

  // Sync actual quantities back to system quantities (prefill helper)
  const prefillWithSystemQuantities = () => {
    const filled: Record<string, number> = {};
    items.forEach((it) => {
      filled[it.barcode] = it.quantity || 0;
    });
    setActualQuantities(filled);
    setPrefilled(true);
  };

  const handleQtyChange = (barcode: string, val: number) => {
    setActualQuantities((prev) => ({
      ...prev,
      [barcode]: Math.max(0, val)
    }));
  };

  const handleSaveAudit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdminOrStorekeeper) {
      setError("عذراً، لا تمتلك الصلاحيات اللازمة لاعتماد جرد المخزن الكلي وتعديل الكميات.");
      return;
    }

    if (items.length === 0) {
      setError("لا يوجد أصناف في النظام لإجراء جرد عليها.");
      return;
    }

    const confirmAudit = window.confirm("هل أنت متأكد من رغبتك في اعتماد هذا الجرد؟ سيقوم النظام بتسوية وتعديل كميات المخزن الدفترية في النظام بناء على الأعداد الفعلية المدخلة فوراً.");
    if (!confirmAudit) return;

    setSaving(true);
    setMessage("");
    setError("");

    try {
      // Build elements array
      const auditedItems = items.map((it) => ({
        barcode: it.barcode,
        actual_qty: typeof actualQuantities[it.barcode] === "number" ? actualQuantities[it.barcode] : 0
      }));

      const payload = {
        audited_by: currentUser?.name || "مشرف جرد المخازن",
        notes: notes.trim(),
        items: auditedItems
      };

      const res = await fetch("/api/inventory/audits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || "حدوث خطأ أثناء الاتصال بالخادم لحفظ الجرد.");
      }

      const resData = await res.json();
      setMessage(`تم اعتماد وحفظ محضر الجرد العام بنجاح تام! رقم السند: ${resData.auditId}. إجمالي العجز المالي المكتشف: ${resData.net_deficit.toFixed(2)} ج.م. إجمالي الزيادة: ${resData.net_surplus.toFixed(2)} ج.م.`);
      setNotes("");
      
      // Refresh list
      fetchItems();
      fetchAudits();
      setActiveSubTab("history");
      if (resData.auditId) {
        fetchAuditDetail(resData.auditId);
      }
    } catch (err: any) {
      setError(err.message || "حدث خطأ مفاجئ.");
    } finally {
      setSaving(false);
    }
  };

  // Perform Calculations on active session items for live stats view
  const computedStats = () => {
    let contestedItemsCount = 0;
    let discrepanciesCount = 0;
    let totalValueSystemCost = 0;
    let totalDeficit = 0;
    let totalSurplus = 0;

    items.forEach((it) => {
      const qSystem = it.quantity || 0;
      const qActual = actualQuantities[it.barcode] ?? 0;
      const diff = qActual - qSystem;
      const cost = it.purchase_price || 0;

      totalValueSystemCost += qSystem * cost;

      if (diff === 0) {
        contestedItemsCount++;
      } else {
        discrepanciesCount++;
        const financialValue = diff * cost;
        if (diff < 0) {
          totalDeficit += Math.abs(financialValue);
        } else {
          totalSurplus += financialValue;
        }
      }
    });

    return {
      totalValueSystemCost,
      totalDeficit,
      totalSurplus,
      contestedItemsCount,
      discrepanciesCount,
      totalItems: items.length
    };
  };

  const { totalValueSystemCost, totalDeficit, totalSurplus, contestedItemsCount, discrepanciesCount, totalItems } = computedStats();

  // Filter items based on active search
  const filteredActiveItems = items.filter((it) => {
    const matchSearch =
      it.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      it.barcode.includes(searchQuery);

    if (filterDiscrepancyOnly) {
      const systemVal = it.quantity || 0;
      const actualVal = actualQuantities[it.barcode] ?? 0;
      return matchSearch && systemVal !== actualVal;
    }

    return matchSearch;
  });

  const handlePrintAudit = () => {
    window.print();
  };

  return (
    <div className="flex-1 p-4 md:p-6 lg:p-8 overflow-y-auto space-y-4 md:space-y-6 font-sans select-none text-right scrollbar-none" id="inventory-audit-view" style={{ direction: "rtl" }}>
      {/* Visual Title Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-5 md:p-6 rounded-3xl border border-slate-200 shadow-sm relative overflow-hidden">
        <div className="text-right space-y-1">
          <h2 className="text-xl font-extrabold text-slate-950 flex items-center gap-2">
            <ClipboardCheck size={24} className="text-slate-900" />
            <span>نظام الجرد والكشف التفصيلي للمخازن</span>
          </h2>
          <p className="text-xs text-slate-500">
            تدقيق مستويات المخزون بالدكان، احتساب العجز والزيادة على أساس الشراء الفعلي، واعتماد المحاضر لتسوية الدفاتر
          </p>
        </div>

        {/* Sub tabs switches */}
        <div className="flex bg-slate-100 p-1 rounded-xl shrink-0 overflow-x-auto whitespace-nowrap scrollbar-none" id="audit-subtabs-parent">
          <button
            type="button"
            id="tab-new-audit"
            onClick={() => {
              setActiveSubTab("new_audit");
              setMessage("");
              setError("");
            }}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-lg transition-all shrink-0 ${
              activeSubTab === "new_audit"
                ? "bg-slate-950 text-white shadow-md shadow-slate-950/10"
                : "text-slate-500 hover:text-slate-950"
            }`}
          >
            <span>جلسة جرد جارية</span>
          </button>
          <button
            type="button"
            id="tab-audit-history"
            onClick={() => {
              setActiveSubTab("history");
              setMessage("");
              setError("");
              fetchAudits();
            }}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-lg transition-all shrink-0 ${
              activeSubTab === "history"
                ? "bg-slate-950 text-white shadow-md shadow-slate-950/10"
                : "text-slate-500 hover:text-slate-950"
            }`}
          >
            <History size={13} />
            <span>أرشيف المحاضر المعتمدة</span>
          </button>
        </div>
      </div>

      {message && (
        <div className="bg-green-50 border-r-4 border-green-500 p-4 rounded-xl text-green-800 text-xs flex items-center gap-3 font-bold" id="audit-msg-success">
          <CheckCircle size={16} className="text-green-700 shrink-0" />
          <p>{message}</p>
        </div>
      )}

      {error && (
        <div className="bg-red-50 border-r-4 border-red-500 p-4 rounded-xl text-red-700 text-xs flex items-center gap-3 font-bold" id="audit-msg-error">
          <AlertTriangle size={16} className="text-red-650 shrink-0" />
          <p>{error}</p>
        </div>
      )}

      {/* Main layout contents based on standard tab selection */}
      {activeSubTab === "new_audit" ? (
        <div className="space-y-6">
          {/* Quick Informational Stats */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            <div className="bg-white p-4 rounded-2xl border border-slate-150 text-right space-y-1">
              <span className="block text-[10px] text-[#222] font-bold">إجمالي أصناف المخزن</span>
              <p className="text-lg font-black text-slate-900">{totalItems}</p>
              <span className="block text-[9px] text-[#222] font-semibold">صنف فريد مسجل</span>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-150 text-right space-y-1">
              <span className="block text-[10px] text-[#222] font-bold">رأس مال المخزن بالشراء</span>
              <p className="text-lg font-black text-slate-800">{totalValueSystemCost.toLocaleString(undefined, {minimumFractionDigits: 2})} ج.م</p>
              <span className="block text-[9px] text-[#222] font-semibold">للكمية الدفترية الحالية</span>
            </div>

            <div className="bg-red-50 p-4 rounded-2xl border border-red-100 text-right space-y-1">
              <span className="block text-[10px] text-[#b07070] font-bold flex items-center gap-1">
                <TrendingDown size={12} />
                <span>عجز لجرد اليوم</span>
              </span>
              <p className="text-lg font-black text-[#b07070]">{totalDeficit.toLocaleString(undefined, {minimumFractionDigits: 2})} ج.م</p>
              <span className="block text-[9px] text-[#b07070]/70">قيمة النقص بالشراء</span>
            </div>

            <div className="bg-green-50 p-4 rounded-2xl border border-green-100 text-right space-y-1">
              <span className="block text-[10px] text-[#739e73] font-bold flex items-center gap-1">
                <TrendingUp size={12} />
                <span>زيادة لجرد اليوم</span>
              </span>
              <p className="text-lg font-black text-[#739e73]">{totalSurplus.toLocaleString(undefined, {minimumFractionDigits: 2})} ج.م</p>
              <span className="block text-[9px] text-[#739e73]/70">قيمة الوفر والوفرة</span>
            </div>

            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 text-right space-y-1 col-span-2 md:col-span-1">
              <span className="block text-[10px] text-slate-500 font-bold">الأصناف المتطابقة / المعيبة</span>
              <p className="text-lg font-black text-slate-800">
                {contestedItemsCount} <span className="text-xs text-gray-450 font-normal">منها</span> {discrepanciesCount}
              </p>
              <span className="block text-[9px] text-[#222] font-semibold">{discrepanciesCount} صنف بها فروقات</span>
            </div>
          </div>

          {/* Action Toolbar */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 flex flex-col md:flex-row gap-3 justify-between items-center">
            
            {/* Search inputs */}
            <div className="flex flex-col sm:flex-row gap-2.5 w-full md:w-auto">
              <div className="relative flex-1 sm:w-64">
                <input
                  type="text"
                  placeholder="ابحث عن باركود أو اسم الصنف للتسوية..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 pr-9 pl-4 text-right text-xs font-bold text-slate-800 focus:outline-none focus:ring-1 focus:ring-slate-900 focus:bg-white transition-all"
                />
                <div className="absolute inset-y-0 right-3 flex items-center pointer-events-none text-[#222]">
                  <Search size={14} />
                </div>
              </div>

              {/* Discrepancies Only Filter */}
              <button
                type="button"
                onClick={() => setFilterDiscrepancyOnly(!filterDiscrepancyOnly)}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-all ${
                  filterDiscrepancyOnly
                    ? "bg-slate-950 text-white border-slate-950"
                    : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                }`}
              >
                <Filter size={13} />
                <span>{filterDiscrepancyOnly ? "عرض كل الأصناف" : "تصفية الفروقات فقط"}</span>
              </button>
            </div>

            {/* Quick Prefill trigger */}
            <div className="flex gap-2 w-full md:w-auto justify-end">
              <button
                type="button"
                onClick={prefillWithSystemQuantities}
                className="flex items-center gap-1.5 bg-slate-550 border border-slate-200 hover:bg-slate-100 p-2 rounded-xl text-xs font-bold text-slate-700 transition-colors"
                title="تسهيلاً لإدخال البيانات، سيتم نسخ الأعداد المسجلة كأعداد فعلية لتقوم بنسخ الفروقات فقط"
              >
                <RotateCcw size={13} className="text-slate-650" />
                <span>مطابقة الأعداد والكميات الإفتراضية</span>
              </button>
              
              <button
                type="button"
                onClick={fetchItems}
                className="flex items-center gap-1 bg-slate-100 font-bold hover:bg-slate-200 hover:text-slate-900 border border-slate-200 text-slate-700 text-xs px-3 py-2 rounded-xl transition-all"
              >
                <span>إعادة تصفير</span>
              </button>
            </div>
          </div>

          {/* Form wrapper */}
          <form onSubmit={handleSaveAudit} className="space-y-6">
            
            {/* Table Area */}
            <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-xs">
              <div className="overflow-x-auto">
                {loadingItems ? (
                  <div className="p-16 text-center text-[#222] animate-pulse font-extrabold text-xs">
                    جاري تحميل مخزون الدكان من قاعدة البيانات لتسوية دفتر الجرد...
                  </div>
                ) : filteredActiveItems.length === 0 ? (
                  <div className="p-16 text-center text-[#222] font-bold text-xs space-y-1">
                    <p>لا توجد أصناف تطابق فلاتر البحث أو التصفية الحالية.</p>
                    <p className="text-[10px] text-slate-800 font-bold mt-1">الرجاء إدخال باركود صالح أو التأكد من إعدادات التصفية.</p>
                  </div>
                ) : (
                  <table className="w-full min-w-[800px] text-right my-0 font-sans">
                    <thead>
                      <tr className="bg-slate-50 text-slate-600 text-[11px] font-black uppercase text-right border-b border-slate-150">
                        <th className="py-3 px-4">الصنف وبيانات الباركود</th>
                        <th className="py-3 px-4">رأس المال الفردي بالشراء</th>
                        <th className="py-3 px-4">الكمية الدفترية</th>
                        <th className="py-3 px-4 text-center w-40">الكمية الفعلية بالجرد</th>
                        <th className="py-3 px-4">الفارق (عجز/زيادة)</th>
                        <th className="py-3 px-4">صيانة التكلفة المالية</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs font-semibold">
                      {filteredActiveItems.map((it) => {
                        const systemQty = it.quantity || 0;
                        const actualQty = actualQuantities[it.barcode] ?? 0;
                        const diff = actualQty - systemQty;
                        const cost = it.purchase_price || 0;
                        const lossSurplus = diff * cost;

                        return (
                          <tr key={it.barcode} className="hover:bg-slate-50/55 transition-colors">
                            <td className="py-3 px-4">
                              <p className="font-extrabold text-slate-900 mb-0.5">{it.name}</p>
                              <div className="flex gap-2 items-center text-[10px] text-[#222] font-bold">
                                <span>باركود: <b className="text-[#222] font-mono font-black">{it.barcode}</b></span>
                                <span>&bull;</span>
                                <span>الوحدة: {it.unit}</span>
                              </div>
                            </td>
                            <td className="py-3 px-4 text-slate-600">
                              {cost.toFixed(2)} ج.م
                            </td>
                            <td className="py-3 px-4 text-slate-800">
                              <span className="bg-slate-100 py-1 px-2.5 rounded-lg text-[11px] font-black">
                                {systemQty} {it.unit}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-center">
                              <div className="flex items-center gap-1.5 justify-center">
                                <button
                                  type="button"
                                  onClick={() => handleQtyChange(it.barcode, actualQty - 1)}
                                  className="w-7 h-7 rounded-lg bg-slate-50 border border-slate-200 text-slate-700 hover:bg-slate-150 transition-colors font-black flex items-center justify-center cursor-pointer"
                                >
                                  -
                                </button>
                                <input
                                  type="number"
                                  min="0"
                                  value={actualQty}
                                  onChange={(e) => handleQtyChange(it.barcode, Number(e.target.value))}
                                  className="w-16 bg-slate-50 border border-slate-200 rounded-lg py-1 text-center font-black text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleQtyChange(it.barcode, actualQty + 1)}
                                  className="w-7 h-7 rounded-lg bg-slate-50 border border-slate-200 text-slate-700 hover:bg-slate-150 transition-colors font-black flex items-center justify-center cursor-pointer"
                                >
                                  +
                                </button>
                              </div>
                            </td>
                            <td className="py-3 px-4">
                              {diff === 0 ? (
                                <span className="text-[10px] text-[#222] font-bold bg-slate-50 py-0.5 px-2 rounded-md">
                                  لا فارق (متطابق)
                                </span>
                              ) : diff < 0 ? (
                                <span className="text-[10px] font-black text-red-650 bg-red-50 py-0.5 px-2 rounded-md">
                                  {diff} {it.unit} (عجز)
                                </span>
                              ) : (
                                <span className="text-[10px] font-black text-green-650 bg-green-50 py-0.5 px-2 rounded-md">
                                  +{diff} {it.unit} (زيادة)
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4 font-black">
                              {diff === 0 ? (
                                <span className="text-[#222] font-bold">---</span>
                              ) : diff < 0 ? (
                                <span className="text-red-700">
                                  -{Math.abs(lossSurplus).toFixed(2)} ج.م
                                </span>
                              ) : (
                                <span className="text-green-700">
                                  +{lossSurplus.toFixed(2)} ج.م
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </div>

            {/* Note Area & Submit Section */}
            <div className="bg-white p-5 md:p-6 rounded-3xl border border-slate-200 space-y-4">
              <div>
                <label className="block text-[11px] font-extrabold text-slate-700 mb-1.5">ملاحظات وتقرير جلسة الجرد الاستثنائية</label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="الرجاء تدوين أسباب وجود العجز أو الفروق (مثال: تالف لانتهاء الصلاحية، عينات توزيع مجانية، خسارة هدر بالأكياس... إلخ)"
                  className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-3 text-right text-xs font-semibold text-slate-850 focus:outline-none focus:ring-1 focus:ring-slate-900 focus:bg-white transition-all"
                />
              </div>

              <div className="flex flex-col sm:flex-row justify-between items-center gap-3 pt-3 border-t border-slate-100">
                <p className="text-[10px] text-yellow-700 bg-yellow-50 rounded-lg p-2.5 font-semibold text-right max-w-lg leading-relaxed flex items-center gap-1.5 border border-yellow-100">
                  <AlertTriangle size={15} className="shrink-0 text-yellow-800" />
                  <span>تنبيه أمني محمي: جرد المخازن يقوم بالتعديل الصارم والمباشر لقاعدة البيانات، وسيسجل باسمك ورقابتك الإدارية على خادم الرقابة التفصيلية.</span>
                </p>

                <button
                  type="submit"
                  disabled={saving || loadingItems}
                  className="w-full sm:w-auto flex items-center justify-center gap-2 bg-slate-950 hover:bg-black text-white font-black py-3 px-8 text-xs rounded-xl shadow-md cursor-pointer transition-colors disabled:opacity-40"
                >
                  <ClipboardCheck size={15} />
                  <span>{saving ? "جاري الاعتماد وحفظ الدفاتر..." : "اعتماد وبث الجرد وتحديث المخزن"}</span>
                </button>
              </div>
            </div>

          </form>
        </div>
      ) : (
        /* History Archive Section */
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-6" id="audits-history-layout">
          
          {/* History Lists Panel */}
          <div className="md:col-span-1 bg-white rounded-3xl border border-slate-200 shadow-sm p-4 h-[650px] flex flex-col space-y-4">
            <h3 className="text-xs font-extrabold text-slate-950 pb-2 border-b flex items-center gap-1.5">
              <History size={15} className="text-slate-900" />
              <span>قائمة جداول الجرد المحفوظة</span>
            </h3>

            <div className="flex-1 overflow-y-auto space-y-2">
              {loadingAudits ? (
                <div className="p-8 text-center text-[#222] font-black text-xs animate-pulse">
                  جاري تحميل أرشيف المعاملات الدفترية...
                </div>
              ) : audits.length === 0 ? (
                <div className="p-12 text-center text-[#222] font-black text-xs">
                  لا توجد عمليات جرد سابقة محفوظة في الأرشيف الدفتري.
                </div>
              ) : (
                audits.map((aud) => {
                  const isSelected = selectedAuditId === aud.id;
                  return (
                    <button
                      key={aud.id}
                      type="button"
                      onClick={() => fetchAuditDetail(aud.id!)}
                      className={`w-full text-right p-3 rounded-2xl border text-xs transition-all flex flex-col space-y-2 ${
                        isSelected
                          ? "bg-slate-950 border-slate-950 text-white shadow-md"
                          : "bg-slate-50 hover:bg-slate-100 border-slate-200/60 text-slate-800"
                      }`}
                    >
                      <div className="flex justify-between items-center w-full">
                        <span className={`font-black uppercase text-[10px] ${isSelected ? "text-slate-200" : "text-slate-900"}`}>
                          رقم السند: #{aud.id}
                        </span>
                        <span className={`text-[9px] ${isSelected ? "text-slate-300" : "text-slate-900 font-extrabold"}`}>
                          {new Date(aud.timestamp).toLocaleDateString("ar-EG", {
                            year: "numeric",
                            month: "numeric",
                            day: "numeric",
                            hour: "2-digit",
                            minute: "2-digit"
                          })}
                        </span>
                      </div>

                      <div className="flex justify-between items-center w-full">
                        <span className="font-extrabold text-xs">بواسطة: {aud.audited_by}</span>
                        <span className={`py-0.5 px-2 rounded-lg text-[10px] font-black ${isSelected ? "bg-slate-800 text-white" : "bg-white border border-slate-150"}`}>
                          {aud.total_items} صنف
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-1 border-t pt-2 w-full" style={{ borderColor: isSelected ? "#334155" : "#e2e8f0" }}>
                        <div>
                          <span className={`block text-[9px] ${isSelected ? "text-slate-300" : "text-slate-900 font-extrabold"}`}>إجمالي عجز:</span>
                          <span className={`font-black font-mono text-center ${isSelected ? "text-red-300" : "text-red-700"}`}>
                            -{aud.net_deficit.toFixed(2)} ج.م
                          </span>
                        </div>
                        <div>
                          <span className={`block text-[9px] ${isSelected ? "text-slate-300" : "text-slate-900 font-extrabold"}`}>إجمالي زيادة:</span>
                          <span className={`font-black font-mono text-center ${isSelected ? "text-green-300" : "text-green-700"}`}>
                            +{aud.net_surplus.toFixed(2)} ج.م
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Details Area */}
          <div className="md:col-span-2 bg-white rounded-3xl border border-slate-200 shadow-sm p-5 h-[650px] flex flex-col space-y-4">
            {loadingDetail ? (
              <div className="flex-1 flex flex-col items-center justify-center text-[#222] text-xs font-black animate-pulse">
                جاري تحميل أرصدة وفروقات الجرد التفصيلية...
              </div>
            ) : auditDetail ? (
              <div className="flex-1 flex flex-col h-full space-y-4" id="printable-area-audit">
                
                {/* Audit Metadata View */}
                <div className="flex justify-between items-start border-b pb-4">
                  <div className="space-y-1">
                    <span className="text-[10px] text-slate-500 font-extrabold uppercase">محضر جرد وتسوية مخازن رقم #{auditDetail.audit.id}</span>
                    <h3 className="text-sm font-black text-slate-900">
                      مسؤول الجرد: {auditDetail.audit.audited_by}
                    </h3>
                    <p className="text-[10px] text-slate-900 font-extrabold">
                      تاريخ المعاملة: {new Date(auditDetail.audit.timestamp).toLocaleString("ar-EG")}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handlePrintAudit}
                    className="flex items-center gap-1.5 bg-slate-50 hover:bg-slate-100 border border-slate-250 p-2 rounded-xl text-xs font-bold text-slate-800 transition-colors shrink-0 print:hidden cursor-pointer"
                  >
                    <Printer size={13} className="text-slate-700" />
                    <span>طباعة المحضر</span>
                  </button>
                </div>

                {/* Grid financial indicators for past audit */}
                <div className="grid grid-cols-3 gap-2">
                  <div className="bg-slate-50 p-3 rounded-xl text-right">
                    <span className="block text-[9px] text-slate-900 font-black">أصناف المحضر</span>
                    <span className="text-xs font-black text-slate-800">{auditDetail.audit.total_items} صنف</span>
                  </div>
                  <div className="bg-red-50/70 border border-red-100 p-3 rounded-xl text-right">
                    <span className="block text-[9px] text-[#b07070] font-bold">العجز العام بالمحضر</span>
                    <span className="text-xs font-mono font-black text-[#b07070]">-{auditDetail.audit.net_deficit.toFixed(2)} ج.م</span>
                  </div>
                  <div className="bg-green-50/70 border border-green-100 p-3 rounded-xl text-right">
                    <span className="block text-[9px] text-[#739e73] font-bold">الزيادات المستثناة</span>
                    <span className="text-xs font-mono font-black text-[#739e73]">+{auditDetail.audit.net_surplus.toFixed(2)} ج.م</span>
                  </div>
                </div>

                {/* Past audit notes */}
                {auditDetail.audit.notes && (
                  <div className="bg-slate-50 border border-slate-100 p-3 rounded-xl text-right space-y-0.5">
                    <span className="block text-[9px] text-slate-700 font-extrabold">&bull; تقرير وملاحظات الجلسة:</span>
                    <p className="text-[11px] text-slate-750 font-medium leading-relaxed">
                      {auditDetail.audit.notes}
                    </p>
                  </div>
                )}

                {/* Audit Items Diff list */}
                <span className="block text-[10px] font-black text-slate-900">جدول الاختلافات والتسوية العينية للمخزن:</span>
                
                <div className="flex-1 overflow-y-auto border border-slate-150 rounded-2xl bg-white">
                  <table className="w-full text-right table-auto border-collapse my-0 text-xs">
                    <thead>
                      <tr className="bg-slate-50 text-slate-900 font-extrabold text-[10px] uppercase border-b border-slate-150">
                        <th className="py-2.5 px-3.5">اسم الصنف</th>
                        <th className="py-2.5 px-3.5 text-center">الكمية المقيدة</th>
                        <th className="py-2.5 px-3.5 text-center">الكمية الموجدة</th>
                        <th className="py-2.5 px-3.5 text-center">الاختلاف</th>
                        <th className="py-2.5 px-3.5">سعر التكلفة</th>
                        <th className="py-2.5 px-3.5 text-left">قيمة العجز/الوفر</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-[11px] font-semibold">
                      {auditDetail.items.map((it) => (
                        <tr key={it.id} className="hover:bg-slate-50/50">
                          <td className="py-2.5 px-3.5">
                            <span className="font-extrabold text-slate-800">{it.name}</span>
                            <span className="block text-[9px] text-slate-800 font-mono font-bold">#{it.barcode}</span>
                          </td>
                          <td className="py-2.5 px-3.5 text-center text-slate-900 font-bold">{it.system_qty}</td>
                          <td className="py-2.5 px-3.5 text-center text-slate-800 font-black">{it.actual_qty}</td>
                          <td className="py-2.5 px-3.5 text-center">
                            {it.difference === 0 ? (
                              <span className="text-slate-800 font-bold">مطابق</span>
                            ) : it.difference < 0 ? (
                              <span className="text-red-650 font-black font-mono">{it.difference}</span>
                            ) : (
                              <span className="text-green-650 font-black font-mono">+{it.difference}</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3.5 text-slate-900 font-bold">{it.cost_price.toFixed(2)} ج.م</td>
                          <td className="py-2.5 px-3.5 text-left font-black">
                            {it.loss_surplus_value === 0 ? (
                              <span className="text-slate-800 font-bold">---</span>
                            ) : it.loss_surplus_value < 0 ? (
                              <span className="text-red-750">
                                -{Math.abs(it.loss_surplus_value).toFixed(2)} ج.م
                              </span>
                            ) : (
                              <span className="text-green-750">
                                +{it.loss_surplus_value.toFixed(2)} ج.م
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center space-y-3 text-slate-800 text-xs font-bold leading-relaxed">
                <div className="w-12 h-12 bg-slate-50 text-slate-950 border border-dashed border-slate-200 rounded-full flex items-center justify-center">
                  <FileText size={22} />
                </div>
                <div>
                  <p className="font-extrabold text-slate-950">الرجاء تحديد أحد محاضر وجلسات الجرد من القائمة الجانبية اليمنى</p>
                  <p className="text-[10px] text-slate-800 font-bold">لعرض تقرير تسوية الكميات التفصيلية وقيم العجز والزيادة بالأوراق الرسمية.</p>
                </div>
              </div>
            )}
          </div>

        </div>
      )}
    </div>
  );
}
