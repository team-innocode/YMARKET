import React, { useEffect, useState } from "react";
import {
  Package,
  Plus,
  Search,
  Edit2,
  Trash2,
  AlertTriangle,
  Barcode,
  Check,
  X,
  Filter,
  CheckCircle,
  Info
} from "lucide-react";
import { Item, UnitType, User } from "../types";

interface ProductsProps {
  currentUser: User | null;
}

export default function Products({ currentUser }: ProductsProps) {
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  
  // Search and Filter States
  const [searchQuery, setSearchQuery] = useState("");
  const [stockFilter, setStockFilter] = useState<"all" | "low" | "available">("all");
  const [unitFilter, setUnitFilter] = useState("all");

  // Edit / Add Modal controller
  const [showModal, setShowModal] = useState(false);
  const [selectedItem, setSelectedItem] = useState<Item | null>(null);

  // Form states
  const [name, setName] = useState("");
  const [barcode, setBarcode] = useState("");
  const [purchasePrice, setPurchasePrice] = useState(0);
  const [retailPrice, setRetailPrice] = useState(0);
  const [wholesalePrice, setWholesalePrice] = useState(0);
  const [quantity, setQuantity] = useState(0);
  const [unit, setUnit] = useState<UnitType>("قطعة");
  const [lowStockLimit, setLowStockLimit] = useState(10);
  const [isUnlimited, setIsUnlimited] = useState<number>(0);

  // Barcode mock input emulator
  const [mockScanCode, setMockScanCode] = useState("");

  const units: UnitType[] = ["كرتونة", "قطعة", "دستة", "علبة", "كيلو", "جرام", "متر", "وحدة"];

  const fetchItems = async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/items");
      if (!response.ok) throw new Error("تعذر سحب المنتجات من خادم البيانات.");
      const data = await response.json();
      setItems(data);
    } catch (err: any) {
      setError(err.message || "حدث خطأ غير متوقع.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchItems();
  }, []);

  const handleOpenAdd = () => {
    setSelectedItem(null);
    setName("");
    setBarcode("");
    setPurchasePrice(0);
    setRetailPrice(0);
    setWholesalePrice(0);
    setQuantity(0);
    setUnit("قطعة");
    setLowStockLimit(10);
    setIsUnlimited(0);
    setError("");
    setShowModal(true);
  };

  const handleOpenEdit = (item: Item) => {
    setSelectedItem(item);
    setName(item.name);
    setBarcode(item.barcode);
    setPurchasePrice(item.purchase_price);
    setRetailPrice(item.retail_price);
    setWholesalePrice(item.wholesale_price);
    setQuantity(item.quantity);
    setUnit(item.unit as UnitType);
    setLowStockLimit(item.low_stock_limit);
    setIsUnlimited(item.is_unlimited || 0);
    setError("");
    setShowModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (!name || !barcode || purchasePrice < 0 || retailPrice < 0 || wholesalePrice < 0 || quantity < 0) {
      setError("الرجاء التحقق من المدخلات وملء جميع الحقول الإلزامية ببيانات صحيحة.");
      return;
    }

    const itemPayload = {
      barcode,
      name,
      purchase_price: purchasePrice,
      retail_price: retailPrice,
      wholesale_price: wholesalePrice,
      quantity,
      unit,
      low_stock_limit: lowStockLimit,
      is_unlimited: isUnlimited,
      logCreator: currentUser?.name || "المدير"
    };

    try {
      const url = selectedItem ? `/api/items/${selectedItem.id}` : "/api/items";
      const method = selectedItem ? "PUT" : "POST";
      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(itemPayload),
      });

      const resData = await response.json();
      if (response.ok && (resData.success || !resData.error)) {
        setSuccess(selectedItem ? "تم حفظ التعديلات بنجاح واحتسابها." : "تم إضافة صنف المنتج الجديد للمخازن.");
        setShowModal(false);
        fetchItems();
        setTimeout(() => setSuccess(""), 3000);
      } else {
        setError(resData.error || "تعذرت العملية. يرجى مراجعة قيم الباركود.");
      }
    } catch (err: any) {
      setError("فشل الاتصال بالخادم لحفظ الصنف.");
    }
  };

  const handleDeleteItem = async (id: number) => {
    if (!window.confirm("هل أنت متأكد من رغبتك في حذف هذا الصنف بالكامل؟ لا يمكن التراجع عن هذا الإجراء.")) return;
    try {
      const url = `/api/items/${id}?logCreator=${encodeURIComponent(currentUser?.name || "")}`;
      const response = await fetch(url, { method: "DELETE" });
      const data = await response.json();
      if (response.ok && data.success) {
        setSuccess("تم إزالة الصنف بالكامل من قاعدة البيانات وتحديث العمليات.");
        fetchItems();
        setTimeout(() => setSuccess(""), 3000);
      } else {
        setError(data.error || "تعذر إتمام عملية الحذف.");
      }
    } catch (err) {
      setError("حدث خطأ أثناء الاتصال بالخادم لحذف الصنف.");
    }
  };

  // Mock scan trigger
  const triggerMockScan = () => {
    if (!mockScanCode) return;
    setSearchQuery(mockScanCode);
    setMockScanCode("");
  };

  // Filter Items
  const filteredItems = items.filter((item) => {
    const matchesSearch =
      item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.barcode.includes(searchQuery);

    const matchesStock =
      stockFilter === "all" ||
      (stockFilter === "low" && item.quantity <= item.low_stock_limit) ||
      (stockFilter === "available" && item.quantity > item.low_stock_limit);

    const matchesUnit = unitFilter === "all" || item.unit === unitFilter;

    return matchesSearch && matchesStock && matchesUnit;
  });

  return (
    <div className="flex-1 p-6 overflow-y-auto space-y-6 font-sans select-none" id="items-view" style={{ direction: "rtl" }}>
      {/* View Header section */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white p-6 rounded-3xl border border-gray-100 shadow-sm">
        <div className="text-right">
          <h2 className="text-xl font-extrabold text-slate-950 flex items-center gap-2">
            <Package className="text-slate-950" />
            <span>إدارة الأصناف والمستودع</span>
          </h2>
          <p className="text-xs text-gray-400 mt-1">تعديل الأسعار والمخزون، تتبع مستويات الإمداد وتنبيهات النقص الفوري بالأصناف</p>
        </div>
        
        {/* Actions Button */}
        {(currentUser?.role === "admin" || currentUser?.role === "storekeeper") && (
          <button
            id="btn-add-item-modal"
            onClick={handleOpenAdd}
            className="flex items-center gap-2 bg-slate-950 hover:bg-black text-white font-bold py-2.5 px-5 rounded-xl text-xs transition-all cursor-pointer shadow-md shadow-slate-950/20"
          >
            <Plus size={16} />
            <span>إضافة صنف جديد (F4)</span>
          </button>
        )}
      </div>

      {/* Operation Alert banner */}
      {success && (
        <div className="bg-slate-950 border-r-4 border-slate-700 p-4 rounded-xl text-white text-sm flex items-center gap-3 shadow-md shadow-slate-950/10" id="items-success-alert">
          <CheckCircle size={18} />
          <p className="font-semibold text-right">{success}</p>
        </div>
      )}

      {error && !showModal && (
        <div className="bg-red-50 border-r-4 border-red-500 p-4 rounded-xl text-red-700 text-sm flex items-center gap-3" id="items-error-alert">
          <AlertTriangle size={18} />
          <p className="font-semibold text-right">{error}</p>
        </div>
      )}

      {/* Filters & Barcode mocking toolbox */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 bg-white p-5 rounded-2xl border border-gray-100 shadow-sm" id="items-filter-bar">
        {/* Search Input */}
        <div className="lg:col-span-2 relative">
          <input
            id="items-search-input"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ابحث بالاسم أو رمز الباركود الدولي..."
            className="w-full bg-slate-50 border border-slate-100 rounded-xl py-2.5 pr-10 pl-4 text-right text-xs text-gray-700 focus:outline-none focus:ring-2 focus:ring-slate-950/20 focus:border-slate-950 transition-all"
          />
          <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-gray-400">
            <Search size={16} />
          </div>
          {searchQuery && (
            <button
               id="clear-items-search"
               onClick={() => setSearchQuery("")}
               className="absolute inset-y-0 left-0 pl-3 flex items-center text-gray-400 hover:text-gray-600 text-[10px]"
            >
               مسح
            </button>
          )}
        </div>

        {/* Stock status filter */}
        <div className="relative">
          <select
            id="items-stock-filter"
            value={stockFilter}
            onChange={(e: any) => setStockFilter(e.target.value)}
            className="w-full bg-slate-50 border border-slate-100 rounded-xl py-2.5 px-3 pr-8 text-right text-xs text-gray-600 focus:outline-none focus:ring-2 focus:ring-slate-950/20 focus:border-slate-950"
          >
            <option value="all">كل المخزون الأمني</option>
            <option value="low">المنتهية والناقصة (تحذير)</option>
            <option value="available">المتوفرة بوفرة</option>
          </select>
          <div className="absolute inset-y-0 right-3 flex items-center pointer-events-none text-gray-400">
            <Filter size={14} />
          </div>
        </div>

        {/* Barcode scan emulator */}
        <div className="relative flex gap-2">
          <input
            id="barcode-emulator-input"
            type="text"
            value={mockScanCode}
            onChange={(e) => setMockScanCode(e.target.value)}
            placeholder="محاكي ماسح الباركود..."
            className="w-full bg-slate-50 border border-slate-100 rounded-xl py-2 px-3 text-center text-[11px] text-gray-700 focus:outline-none focus:ring-2 focus:ring-slate-950/20"
          />
          <button
            id="btn-trigger-scan"
            onClick={triggerMockScan}
            className="bg-slate-100 hover:bg-slate-200 text-slate-700 p-2.5 rounded-xl text-xs transition-all font-bold cursor-pointer"
            title="امسح الباركود"
          >
            <Barcode size={16} />
          </button>
        </div>
      </div>

      {/* Main Stock Table */}
      <div className="bg-white rounded-3xl border border-gray-100 shadow-sm overflow-hidden" id="items-stock-table-card">
        {loading ? (
          <div className="p-12 text-center text-gray-400">تحميل حركة المخازن...</div>
        ) : filteredItems.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead>
                <tr className="bg-slate-50/70 border-b border-gray-100 text-gray-600 font-bold">
                  <th className="py-3 px-5">الباركود</th>
                  <th className="py-3 px-4">اسم المنتج</th>
                  <th className="py-3 px-4 text-center">سعر الشراء</th>
                  <th className="py-3 px-4 text-center font-semibold text-slate-800">بيعر القطاعي</th>
                  <th className="py-3 px-4 text-center">الجملة</th>
                  <th className="py-3 px-4 text-center">الكمية</th>
                  <th className="py-3 px-4 text-center">الوحدة</th>
                  <th className="py-3 px-4 text-center">حالة الإمداد</th>
                  <th className="py-3 px-5 text-center">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-gray-600">
                {filteredItems.map((item) => {
                  const isUnlimitedStock = item.is_unlimited === 1;
                  const isLowStock = !isUnlimitedStock && (item.quantity <= item.low_stock_limit);

                  return (
                    <tr key={item.id} className="hover:bg-slate-50/30 transition-colors">
                      <td className="py-3 px-5 font-mono font-medium text-slate-900">{item.barcode}</td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-800">{item.name}</div>
                      </td>
                      <td className="py-3 px-4 text-center text-slate-500">{item.purchase_price.toFixed(2)} ج.م</td>
                      <td className="py-3 px-4 text-center font-bold text-slate-950">{item.retail_price.toFixed(2)} ج.م</td>
                      <td className="py-3 px-4 text-center text-slate-600">{item.wholesale_price.toFixed(2)} ج.م</td>
                      <td className="py-3 px-4 text-center font-extrabold">
                        {isUnlimitedStock ? (
                          <span className="text-blue-600 font-black">غير محددة</span>
                        ) : (
                          <span className={isLowStock ? "text-red-600 underline decoration-red-300" : "text-gray-800"}>
                            {item.quantity}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className="bg-slate-50 text-slate-500 px-2.5 py-1 rounded-full text-[10px] font-bold">
                          {item.unit}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        {isUnlimitedStock ? (
                          <span className="inline-flex items-center gap-1 bg-blue-50 text-blue-700 text-[10px] font-bold px-2 py-0.5 rounded-full">
                            <Check size={10} />
                            <span>مخزون خدمي</span>
                          </span>
                        ) : isLowStock ? (
                          <span className="inline-flex items-center gap-1 bg-red-50 text-red-700 text-[10px] font-bold px-2 py-0.5 rounded-full animate-pulse">
                            <AlertTriangle size={10} />
                            <span>نقص مخزون!</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 bg-slate-950 text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
                            <Check size={10} />
                            <span>كافٍ ومؤمن</span>
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-5 text-center">
                        <div className="flex justify-center gap-2">
                          {(currentUser?.role === "admin" || currentUser?.role === "storekeeper") ? (
                            <>
                              <button
                                id={`btn-edit-item-${item.id}`}
                                onClick={() => handleOpenEdit(item)}
                                className="p-1 px-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[10px] font-bold transition-all cursor-pointer flex items-center gap-1"
                              >
                                <Edit2 size={11} />
                                <span>تعديل</span>
                              </button>
                              <button
                                id={`btn-delete-item-${item.id}`}
                                onClick={() => handleDeleteItem(item.id!)}
                                className="p-1 px-2.5 bg-red-50 hover:bg-red-100 text-red-600 rounded-lg text-[10px] font-bold transition-all cursor-pointer flex items-center gap-1"
                              >
                                <Trash2 size={11} />
                                <span>حذف</span>
                              </button>
                            </>
                          ) : (
                            <span className="text-gray-400 text-[10px] flex items-center gap-0.5 justify-center">
                              <Info size={10} />
                              عرض فقط
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-12 text-center text-gray-400 flex flex-col items-center justify-center gap-2">
            <Package size={36} />
            <p className="text-sm">لا توجد منتجات مطابقة لخيارات البحث أو الفلترة المحددة.</p>
          </div>
        )}
      </div>

      {/* Product Add / Edit Dialog Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex justify-center items-center p-4 z-50 animate-fade-in" id="product-modal">
          <div className="bg-white rounded-3xl w-full max-w-lg border border-slate-100 shadow-2xl p-6 relative">
            <button
              id="btn-close-product-modal"
              onClick={() => setShowModal(false)}
              className="absolute top-4 left-4 p-2 bg-slate-50 hover:bg-slate-100 rounded-lg text-gray-400 hover:text-gray-600 transition-all cursor-pointer"
            >
              <X size={16} />
            </button>

            <h3 className="text-base font-black text-gray-800 text-right mb-4">
              {selectedItem ? `تعديل الصنف: ${selectedItem.name}` : "إضافة صنف منتج جديد للرفوف"}
            </h3>

            {error && (
              <div className="mb-4 bg-red-50 border-r-3 border-red-500 p-3 rounded-xl text-red-700 text-xs flex items-center gap-2">
                <AlertTriangle size={14} className="shrink-0" />
                <p className="font-semibold text-right">{error}</p>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4 text-right">
              {/* Name */}
              <div>
                <label className="block text-xs font-bold text-gray-400 mb-1">اسم الصنف</label>
                <input
                  id="modal-item-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="مثال: زيت سمارت 1 لتر"
                  className="w-full bg-slate-50 border border-slate-100 rounded-xl px-3 py-2.5 text-right text-xs focus:outline-none focus:ring-2 focus:ring-slate-950/20"
                />
              </div>

              {/* Barcode & Unit in grid */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-400 mb-1">الباركود الدولي</label>
                  <input
                    id="modal-item-barcode"
                    type="text"
                    required
                    value={barcode}
                    onChange={(e) => setBarcode(e.target.value)}
                    placeholder="باركود فريد أو SKU"
                    className="w-full bg-slate-50 border border-slate-100 rounded-xl px-3 py-2.5 text-left text-xs focus:outline-none focus:ring-2 focus:ring-slate-950/20 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-400 mb-1">الوحدة</label>
                  <select
                    id="modal-item-unit"
                    value={unit}
                    onChange={(e: any) => setUnit(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-100 rounded-xl px-3 py-2.5 text-right text-xs focus:outline-none focus:ring-2"
                  >
                    {units.map((u) => (
                      <option key={u} value={u}>{u}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Purchase, Retail, and Wholesale pricing grid */}
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-400 mb-1">سعر الشراء</label>
                  <input
                    id="modal-item-purchase-price"
                    type="number"
                    step="0.01"
                    required
                    value={purchasePrice}
                    onChange={(e) => setPurchasePrice(Number(e.target.value))}
                    className="w-full bg-slate-50 border border-slate-100 rounded-xl px-3 py-2.5 text-center text-xs focus:outline-none focus:ring-2 focus:ring-slate-950/20 font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-400 mb-1">بيع قطاعي</label>
                  <input
                    id="modal-item-retail-price"
                    type="number"
                    step="0.01"
                    required
                    value={retailPrice}
                    onChange={(e) => setRetailPrice(Number(e.target.value))}
                    className="w-full bg-slate-50 border border-slate-100 rounded-xl px-3 py-2.5 text-center text-xs focus:outline-none focus:ring-2 focus:ring-slate-950/20 font-bold text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-400 mb-1">بيع جملة</label>
                  <input
                    id="modal-item-wholesale-price"
                    type="number"
                    step="0.01"
                    required
                    value={wholesalePrice}
                    onChange={(e) => setWholesalePrice(Number(e.target.value))}
                    className="w-full bg-slate-50 border border-slate-100 rounded-xl px-3 py-2.5 text-center text-xs focus:outline-none focus:ring-2 focus:ring-slate-950/20 font-bold text-slate-700"
                  />
                </div>
              </div>

              {/* Unlimited/Unknown status checkbox toggler */}
              <div className="flex items-center gap-2 bg-slate-50 p-3 rounded-xl border border-slate-100">
                <input
                  id="modal-item-is-unlimited"
                  type="checkbox"
                  checked={isUnlimited === 1}
                  onChange={(e) => {
                    const checked = e.target.checked ? 1 : 0;
                    setIsUnlimited(checked);
                    if (checked) {
                      setQuantity(0);
                    }
                  }}
                  className="w-4 h-4 text-slate-900 border-gray-200 rounded focus:ring-slate-900"
                />
                <label htmlFor="modal-item-is-unlimited" className="text-xs font-black text-slate-900 select-none cursor-pointer">
                  هذا الصنف خدمي/يدوي (حالة المخزن غير معلومة / لا تحسب كميته)
                </label>
              </div>

              {/* Quantity in warehouse + alarm limit levels */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-400 mb-1">الكمية بالمخزن</label>
                  <input
                    id="modal-item-quantity"
                    type="number"
                    required
                    disabled={isUnlimited === 1 || (selectedItem !== null && selectedItem.quantity === 0 && (selectedItem.is_unlimited || 0) === 0)}
                    value={isUnlimited === 1 ? "" : quantity}
                    onChange={(e) => setQuantity(Number(e.target.value))}
                    className="w-full bg-slate-50 border border-slate-100 rounded-xl px-3 py-2.5 text-center text-xs focus:outline-none focus:ring-2 focus:ring-slate-950/20 disabled:opacity-60 disabled:bg-gray-100"
                    placeholder={isUnlimited === 1 ? "غير معلومة" : ""}
                  />
                  {selectedItem !== null && selectedItem.quantity === 0 && (selectedItem.is_unlimited || 0) === 0 && (
                    <span className="text-[9px] text-red-500 font-bold block mt-1">الكمية 0؛ يرجى تحديثها فقط عبر فواتير المشتريات منعاً للتلاعب</span>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-400 mb-1">حد تنبيه النقص</label>
                  <input
                    id="modal-item-low-stock-limit"
                    type="number"
                    required
                    disabled={isUnlimited === 1}
                    value={isUnlimited === 1 ? "" : lowStockLimit}
                    onChange={(e) => setLowStockLimit(Number(e.target.value))}
                    className="w-full bg-slate-50 border border-slate-100 rounded-xl px-3 py-2.5 text-center text-xs focus:outline-none focus:ring-2 focus:ring-slate-950/20 text-red-600 disabled:opacity-60 disabled:bg-gray-100"
                    placeholder={isUnlimited === 1 ? "لا ينطبق" : ""}
                  />
                </div>
              </div>

              <button
                id="btn-save-item-submit"
                type="submit"
                className="w-full bg-slate-900 hover:bg-slate-800 text-white font-bold py-3 px-4 rounded-xl text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer mt-4"
              >
                <Check size={16} />
                <span>حفظ بيانات الصنف وتحديث المخازن</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
