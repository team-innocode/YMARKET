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
  Info,
  ArrowUpDown,
  LayoutGrid,
  List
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
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [sortFilter, setSortFilter] = useState("added_desc");
  const [viewFormat, setViewFormat] = useState<"table" | "grid">("table");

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
  const [category, setCategory] = useState("عام");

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
    setCategory("عام");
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
    setCategory(item.category || "عام");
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
      category,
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
  const triggerMockScan = async () => {
    if (!mockScanCode) return;
    
    if (isContinuousScan) {
      const existing = items.find((i) => i.barcode === mockScanCode);
      try {
        if (!existing) {
          const newItem = {
            name: "صنف مضاف سريعاً",
            barcode: mockScanCode,
            purchase_price: 1,
            retail_price: 1.5,
            wholesale_price: 1.25,
            quantity: 1,
            unit: "قطعة",
            low_stock_limit: 10,
            is_unlimited: 0
          };
          const response = await fetch("/api/items", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(newItem)
          });
          if (response.ok) {
            setSuccess(`تم إضافة المنتج ${mockScanCode} للجدول تلقائياً.`);
            setTimeout(() => setSuccess(""), 3000);
            fetchItems();
          }
        } else {
          const updatedItem = { ...existing };
          updatedItem.quantity += 1;
          const response = await fetch(`/api/items/${existing.id}?logCreator=${encodeURIComponent(currentUser?.name || "نظام المسح")}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(updatedItem)
          });
          if (response.ok) {
            setSuccess(`تم تحديث كمية المنتج: ${existing.name}`);
            setTimeout(() => setSuccess(""), 3000);
            fetchItems();
          }
        }
      } catch (err: any) {
        setError(err.message || "فشل المسح المستمر");
      }
    } else {
      setSearchQuery(mockScanCode);
    }
    setMockScanCode("");
  };

  // Filter Items
  const [isContinuousScan, setIsContinuousScan] = useState(false);

  const filteredItems = items.filter((item) => {
    const matchesSearch =
      item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.barcode.includes(searchQuery);

    const matchesStock =
      stockFilter === "all" ||
      (stockFilter === "low" && item.quantity <= item.low_stock_limit) ||
      (stockFilter === "available" && item.quantity > item.low_stock_limit);

    const matchesCategory = categoryFilter === "all" || item.category === categoryFilter;
    const matchesUnit = unitFilter === "all" || item.unit === unitFilter;

    return matchesSearch && matchesStock && matchesUnit && matchesCategory;
  }).sort((a, b) => {
    if (sortFilter === "purchase_asc") {
      return a.purchase_price - b.purchase_price;
    } else if (sortFilter === "purchase_desc") {
      return b.purchase_price - a.purchase_price;
    } else if (sortFilter === "profit_desc") {
      const profitA = a.retail_price - a.purchase_price;
      const profitB = b.retail_price - b.purchase_price;
      return profitB - profitA;
    }
    return b.id - a.id;
  });

  return (
    <div className="flex-1 flex flex-col font-sans select-none overflow-hidden h-full bg-slate-50/50" id="items-view" style={{ direction: "rtl" }}>
      <div className="flex-1 overflow-y-auto p-4 md:p-6 lg:p-8 space-y-5 custom-scrollbar">
      
      {/* Operation Alert banner */}
      {success && (
        <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl text-white text-sm flex items-center gap-3 shadow-md animate-fade-in" id="items-success-alert">
          <CheckCircle size={18} className="shrink-0 text-green-400" />
          <p className="font-semibold text-right leading-relaxed">{success}</p>
        </div>
      )}

      {error && !showModal && (
        <div className="bg-red-50 border border-red-100 p-4 rounded-xl text-[#b07070] text-sm flex items-center gap-3 shadow-sm animate-fade-in" id="items-error-alert">
          <AlertTriangle size={18} className="shrink-0" />
          <p className="font-bold text-right leading-relaxed">{error}</p>
        </div>
      )}

      {/* Main Header & Filters Panel */}
      <div className="bg-white p-5 rounded-[2rem] border border-gray-100 shadow-sm transition-all hover:shadow-md" id="items-meta-inputs">
         <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6 pb-4 border-b border-gray-50">
            <div className="flex items-center gap-3 text-right">
              <div className="w-10 h-10 rounded-2xl bg-slate-900 text-white flex items-center justify-center shadow-md">
                 <Package size={20} strokeWidth={2.5} />
              </div>
              <div>
                <h2 className="text-base font-black text-slate-900 tracking-tight block">إدارة الأصناف والمستودع</h2>
                <p className="text-[10px] sm:text-xs text-slate-500 font-semibold mt-0.5">تعديل الأسعار والمخزون، وتتبع مستويات الإمداد</p>
              </div>
            </div>
            
            {/* Actions Button */}
            {(currentUser?.role === "admin" || currentUser?.role === "storekeeper") && (
              <button
                id="btn-add-item-modal"
                onClick={handleOpenAdd}
                className="relative z-10 flex items-center gap-2 text-xs font-bold text-white bg-slate-900 py-3 px-5 pt-3.5 rounded-xl transition-all cursor-pointer shadow-sm shadow-slate-900/10 hover:bg-black hover:shadow-md active:scale-95 w-full sm:w-auto justify-center group"
              >
                <Plus size={16} strokeWidth={2.5} className="group-hover:rotate-90 transition-transform duration-300" />
                <span>إضافة صنف جديد (F4)</span>
              </button>
            )}
         </div>

        {/* Filters & Barcode mocking toolbox */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4" id="items-filter-bar">
          {/* Search Input */}
        <div className="lg:col-span-2 relative group focus-within:text-slate-900">
          <input
            id="items-search-input"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ابحث بالاسم أو رمز الباركود الدولي..."
            className="w-full bg-slate-50 border border-slate-200 focus:border-slate-400 focus:bg-white rounded-xl py-3 pr-12 pl-12 text-right text-sm font-bold text-slate-800 focus:outline-none transition-all shadow-sm"
          />
          <div className="absolute inset-y-0 right-0 pr-4 flex items-center pointer-events-none text-slate-400 group-focus-within:text-slate-900 transition-colors">
            <Search size={18} />
          </div>
          {searchQuery && (
            <button
               id="clear-items-search"
               onClick={() => setSearchQuery("")}
               className="absolute inset-y-0 left-0 pl-4 flex items-center text-slate-400 hover:text-[#b07070] transition-colors cursor-pointer"
               title="مسح"
            >
               <X size={16} strokeWidth={2.5} />
            </button>
          )}
        </div>

        {/* Stock status filter */}
        <div className="relative group">
          <select
            id="items-stock-filter"
            value={stockFilter}
            onChange={(e: any) => setStockFilter(e.target.value)}
            className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 focus:border-slate-400 rounded-xl py-3 px-4 pr-10 text-right text-sm font-bold text-slate-800 focus:outline-none transition-all shadow-sm cursor-pointer appearance-none"
            style={{ backgroundImage: `url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3e%3cpath stroke='%236b7280' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='M6 8l4 4 4-4'/%3e%3c/svg%3e")`, backgroundPosition: `left 1rem center`, backgroundRepeat: `no-repeat`, backgroundSize: `1.2em 1.2em`, paddingLeft: `2.5rem` }}
          >
            <option value="all">كل المخزون الأمني</option>
            <option value="low">المنتهية والناقصة</option>
            <option value="available">المتوفرة بوفرة</option>
          </select>
          <div className="absolute inset-y-0 right-3.5 flex items-center pointer-events-none text-slate-400 group-focus-within:text-slate-900 transition-colors">
            <Filter size={16} />
          </div>
        </div>

        {/* Category filter */}
        <div className="relative group">
          <select
            id="items-category-filter"
            value={categoryFilter}
            onChange={(e: any) => setCategoryFilter(e.target.value)}
            className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 focus:border-slate-400 rounded-xl py-3 px-4 pr-10 text-right text-sm font-bold text-slate-800 focus:outline-none transition-all shadow-sm cursor-pointer appearance-none"
            style={{ backgroundImage: `url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3e%3cpath stroke='%236b7280' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='M6 8l4 4 4-4'/%3e%3c/svg%3e")`, backgroundPosition: `left 1rem center`, backgroundRepeat: `no-repeat`, backgroundSize: `1.2em 1.2em`, paddingLeft: `2.5rem` }}
          >
            <option value="all">كل التصنيفات</option>
            {/* Extract unique categories from items */}
            {Array.from(new Set(items.map(i => i.category || 'عام'))).map(c => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <div className="absolute inset-y-0 right-3.5 flex items-center pointer-events-none text-slate-400 group-focus-within:text-slate-900 transition-colors">
            <Package size={16} />
          </div>
        </div>

        {/* Sort options */}
        <div className="relative group">
          <select
            id="items-sort-filter"
            value={sortFilter}
            onChange={(e) => setSortFilter(e.target.value)}
            className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 focus:border-slate-400 rounded-xl py-3 px-4 pr-10 text-right text-sm font-bold text-slate-800 focus:outline-none transition-all shadow-sm cursor-pointer appearance-none"
            style={{ backgroundImage: `url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3e%3cpath stroke='%236b7280' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='M6 8l4 4 4-4'/%3e%3c/svg%3e")`, backgroundPosition: `left 1rem center`, backgroundRepeat: `no-repeat`, backgroundSize: `1.2em 1.2em`, paddingLeft: `2.5rem` }}
          >
            <option value="added_desc">الأحدث إضافة</option>
            <option value="purchase_desc">أعلى سعر شراء</option>
            <option value="purchase_asc">أقل سعر شراء</option>
            <option value="profit_desc">أعلى ربحية (هامش)</option>
          </select>
          <div className="absolute inset-y-0 right-3.5 flex items-center pointer-events-none text-slate-400 group-focus-within:text-slate-900 transition-colors">
            <ArrowUpDown size={16} />
          </div>
        </div>
        </div>
      </div>
      
      {/* Scanner & View Toggle Bar */}
      <div className="flex flex-col md:flex-row justify-between items-center gap-4">
        {/* View mode toggle */}
        <div className="flex bg-white border border-gray-200 rounded-xl p-1 shadow-sm w-full md:w-auto">
          <button
            onClick={() => setViewFormat("table")}
            className={`flex-1 md:flex-none px-6 py-2 flex justify-center items-center rounded-lg transition-all text-sm font-bold ${viewFormat === "table" ? "bg-slate-100 text-slate-900 shadow-inner" : "text-slate-500 hover:text-slate-700 hover:bg-slate-50"}`}
            title="عرض كجدول"
          >
            <List size={18} className="ml-2" /> جدول
          </button>
          <button
            onClick={() => setViewFormat("grid")}
            className={`flex-1 md:flex-none px-6 py-2 flex justify-center items-center rounded-lg transition-all text-sm font-bold ${viewFormat === "grid" ? "bg-slate-100 text-slate-900 shadow-inner" : "text-slate-500 hover:text-slate-700 hover:bg-slate-50"}`}
            title="عرض شبكي"
          >
            <LayoutGrid size={18} className="ml-2" /> شبكة
          </button>
        </div>

        {/* Barcode scan emulator */}
        <div className="w-full md:w-auto flex flex-col sm:flex-row gap-3 items-center bg-white p-2 rounded-2xl border border-gray-100 shadow-sm">
          <div className="flex gap-2 w-full sm:w-auto">
            <input
              id="barcode-emulator-input"
              type="text"
              value={mockScanCode}
              onChange={(e) => setMockScanCode(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && triggerMockScan()}
              placeholder="محاكي ماسح الباركود..."
              className="flex-1 sm:w-48 bg-slate-50 border border-slate-200 focus:border-slate-400 focus:bg-white rounded-xl py-2 px-4 text-center text-xs font-mono font-bold text-slate-900 outline-none transition-colors"
            />
            <button
              id="btn-trigger-scan"
              onClick={triggerMockScan}
              className="bg-slate-900 hover:bg-slate-800 text-white px-4 rounded-xl text-xs transition-all font-bold cursor-pointer shrink-0 shadow-md flex items-center justify-center"
              title="امسح الباركود"
            >
              <Barcode size={18} />
            </button>
          </div>
          <div className="flex items-center gap-2 px-2 pb-1 sm:pb-0">
            {isContinuousScan && (
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-green-500"></span>
              </span>
            )}
            <label htmlFor="continuous-scan-toggle" className="text-xs font-bold text-slate-600 cursor-pointer select-none">
              مسح مستمر للجدول
            </label>
            <input 
              id="continuous-scan-toggle"
              type="checkbox" 
              checked={isContinuousScan}
              onChange={(e) => setIsContinuousScan(e.target.checked)}
              className="rounded cursor-pointer w-4 h-4 accent-slate-900 border-slate-300 flex-shrink-0"
            />
          </div>
        </div>
      </div>

      {/* Main Stock Table */}
      <div className="bg-white rounded-[1.5rem] border border-gray-100 shadow-[0_2px_10px_rgba(0,0,0,0.02)] overflow-hidden flex-1 shrink-0 min-h-0 relative" id="items-stock-table-card">
        {loading ? (
          <div className="p-12 h-64 text-center text-slate-500 font-bold text-sm flex items-center justify-center">جاري تحميل حركة المخازن...</div>
        ) : filteredItems.length > 0 ? (
          viewFormat === "table" ? (
            <div className="overflow-x-auto h-full scrollbar-none">
              <table className="w-full text-right text-xs min-w-[900px] border-collapse relative">
                <thead className="bg-slate-50/80 backdrop-blur-md sticky top-0 z-10 border-b-2 border-slate-100">
                  <tr className="text-slate-500 font-black tracking-wide">
                    <th className="py-4 px-6">الباركود</th>
                    <th className="py-4 px-4 text-slate-900">اسم المنتج</th>
                    <th className="py-4 px-4 text-center">التصنيف</th>
                    <th className="py-4 px-4 text-center">سعر الشراء</th>
                    <th className="py-4 px-4 text-center text-slate-800">السعر القطاعي</th>
                    <th className="py-4 px-4 text-center">الجملة</th>
                    <th className="py-4 px-4 text-center">الكمية</th>
                    <th className="py-4 px-4 text-center">الوحدة</th>
                    <th className="py-4 px-4 text-center">حالة الإمداد</th>
                    <th className="py-4 px-6 text-center w-36">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100/60 text-slate-700 font-medium">
                  {filteredItems.map((item) => {
                    const isUnlimitedStock = item.is_unlimited === 1;
                    const isLowStock = !isUnlimitedStock && (item.quantity <= item.low_stock_limit);

                    return (
                      <tr key={item.id} className="hover:bg-slate-50/50 transition-colors group">
                        <td className="py-4 px-6 font-mono font-bold text-slate-900">{item.barcode}</td>
                        <td className="py-4 px-4">
                          <div className="font-extrabold text-slate-900 group-hover:text-black transition-colors">{item.name}</div>
                        </td>
                        <td className="py-4 px-4 text-center">
                          <span className="bg-slate-50 text-slate-600 px-2.5 py-1 rounded-md text-[10px] font-bold border border-slate-100/60">
                            {item.category || "عام"}
                          </span>
                        </td>
                        <td className="py-4 px-4 text-center text-slate-500">{item.purchase_price.toFixed(2)} ج.م</td>
                        <td className="py-4 px-4 text-center font-black text-slate-900">{item.retail_price.toFixed(2)} ج.م</td>
                        <td className="py-4 px-4 text-center text-slate-500">{item.wholesale_price.toFixed(2)} ج.م</td>
                        <td className="py-4 px-4 text-center font-black text-lg">
                          {isUnlimitedStock ? (
                            <span className="text-slate-300 text-sm">-</span>
                          ) : (
                            <span className={isLowStock ? "text-red-500" : "text-slate-800"}>
                              {item.quantity}
                            </span>
                          )}
                        </td>
                        <td className="py-4 px-4 text-center">
                          <span className="bg-slate-100 text-slate-600 px-3 py-1.5 rounded-lg text-[11px] font-bold">
                            {item.unit}
                          </span>
                        </td>
                        <td className="py-4 px-4 text-center">
                          {isUnlimitedStock ? (
                            <span className="inline-flex items-center gap-1.5 bg-slate-100 text-slate-600 text-[10px] font-bold px-2.5 py-1 rounded-md">
                              <Check size={14} />
                              <span>مخزون خدمي</span>
                            </span>
                          ) : isLowStock ? (
                            <span className="inline-flex items-center gap-1.5 bg-red-50 text-red-600 text-[10px] font-bold px-2.5 py-1 rounded-md border border-red-100 hover:bg-red-100 transition-colors">
                              <AlertTriangle size={14} className="animate-pulse" />
                              <span>نقص مخزون!</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center text-green-700 bg-green-50 border border-green-100/60 text-[10px] font-bold px-2.5 py-1 rounded-md">
                              مؤمن ومستقر
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-6 text-center">
                          <div className="flex justify-center gap-2">
                            {(currentUser?.role === "admin" || currentUser?.role === "storekeeper") ? (
                              <>
                                <button
                                  id={`btn-edit-item-${item.id}`}
                                  onClick={() => handleOpenEdit(item)}
                                  className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100 border border-transparent hover:border-slate-200 transition-colors cursor-pointer"
                                  title="تعديل"
                                >
                                  <Edit2 size={16} strokeWidth={2.5} />
                                </button>
                                <button
                                  id={`btn-delete-item-${item.id}`}
                                  onClick={() => handleDeleteItem(item.id!)}
                                  className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 border border-transparent hover:border-red-100 transition-colors cursor-pointer"
                                  title="حذف"
                                >
                                  <Trash2 size={16} strokeWidth={2.5} />
                                </button>
                              </>
                            ) : (
                              <span className="text-slate-400 font-bold text-[10px] flex items-center gap-1 bg-slate-50 px-2 py-1.5 rounded-lg border border-slate-100">
                                <Info size={12} />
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
            <div className="p-5 bg-slate-50/50 h-full overflow-y-auto custom-scrollbar">
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5">
                {filteredItems.map((item) => {
                  const isUnlimitedStock = item.is_unlimited === 1;
                  const isLowStock = !isUnlimitedStock && (item.quantity <= item.low_stock_limit);

                  return (
                    <div key={item.id} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 flex flex-col justify-between hover:shadow-md hover:border-slate-300 transition-all relative group">
                      <div className="flex justify-between items-start mb-4">
                        <div className="bg-slate-50 px-2.5 py-1 rounded-lg border border-slate-200 text-[11px] font-mono text-slate-800 font-bold tracking-wide shadow-sm">
                          {item.barcode}
                        </div>
                        {isUnlimitedStock ? (
                          <span className="inline-flex items-center gap-1.5 text-slate-600 bg-slate-100 text-[10px] font-bold px-2 py-0.5 rounded-md">
                            <Check size={12} strokeWidth={2.5} /> خدمي
                          </span>
                        ) : isLowStock ? (
                          <span className="inline-flex items-center gap-1.5 bg-red-50 text-red-600 text-[10px] font-bold px-2 py-0.5 rounded-md border border-red-100">
                            <AlertTriangle size={12} strokeWidth={2.5} className="animate-pulse" /> ناقص
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-green-700 bg-green-50 border border-green-100 text-[10px] font-bold px-2 py-0.5 rounded-md">
                            كافٍ
                          </span>
                        )}
                      </div>
                      
                      <div className="mb-5">
                        <div className="flex items-center gap-2 mb-2">
                           <h3 className="font-black text-slate-900 text-sm line-clamp-2 leading-snug flex-1">{item.name}</h3>
                           <span className="bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded-lg text-[10px] font-bold border border-indigo-100 shrink-0">
                               {item.category || "عام"}
                           </span>
                        </div>
                        <div className="flex items-center justify-between mt-3 bg-slate-50/80 rounded-xl p-3 border border-slate-100">
                           <span className="text-slate-900 font-black text-base">{item.retail_price.toFixed(2)} <span className="text-[10px] font-bold text-slate-500">ج.م</span></span>
                           {isUnlimitedStock ? (
                             <span className="text-[10px] font-bold text-slate-400">غير محدود</span>
                           ) : (
                             <span className={`text-sm font-black ${isLowStock ? 'text-red-500' : 'text-slate-800'}`}><span className="text-[10px] font-bold text-slate-500 ml-1.5">متاح:</span>{item.quantity}</span>
                           )}
                        </div>
                        <div className="flex justify-between text-[10px] font-bold text-slate-400 mt-3 px-1">
                          <span>شراء: {item.purchase_price.toFixed(2)}</span>
                          <span>جملة: {item.wholesale_price.toFixed(2)}</span>
                        </div>
                      </div>

                      <div className="flex gap-2 mt-auto pt-4 border-t border-slate-100">
                        {(currentUser?.role === "admin" || currentUser?.role === "storekeeper") ? (
                          <>
                            <button
                              onClick={() => handleOpenEdit(item)}
                              className="flex-[3] bg-white border-2 border-slate-900 hover:bg-slate-900 text-slate-900 hover:text-white py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 shadow-sm"
                            >
                              <Edit2 size={14} strokeWidth={2.5} /> تعديل
                            </button>
                            <button
                              onClick={() => handleDeleteItem(item.id!)}
                              className="flex-1 bg-white hover:bg-red-50 border-2 border-slate-200 hover:border-red-200 text-slate-400 hover:text-red-500 py-2 rounded-xl transition-all flex items-center justify-center shadow-sm"
                            >
                              <Trash2 size={16} strokeWidth={2.5} />
                            </button>
                          </>
                        ) : (
                          <button className="flex-1 bg-slate-50 text-slate-400 py-2 rounded-xl text-xs font-bold cursor-not-allowed border border-slate-100">
                            العرض فقط (غير مصرح)
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )
        ) : (
          <div className="p-16 h-64 flex flex-col items-center justify-center gap-4 bg-slate-50/50">
            <div className="bg-white p-4 rounded-full shadow-sm border border-slate-100">
                <Package size={32} className="text-slate-300" />
            </div>
            <div className="text-center space-y-1">
                <p className="font-bold text-slate-800">لا توجد منتجات مطابقة</p>
                <p className="text-xs text-slate-500 font-medium max-w-xs leading-relaxed">لم نتمكن من العثور على أية أصناف لخيارات البحث أو الفلترة المحددة. جرب تغيير كلمات البحث.</p>
            </div>
          </div>
        )}
      </div>

      {/* Product Add / Edit Dialog Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center p-4 sm:p-6 z-[60] animate-fade-in" id="product-modal">
          <div className="bg-white rounded-[2rem] w-full max-w-2xl shadow-2xl relative max-h-[95vh] overflow-y-auto scrollbar-none flex flex-col">
            
            {/* Modal Header */}
            <div className="bg-slate-50 px-6 py-5 border-b border-gray-100 flex items-center justify-between sticky top-0 z-10">
              <h3 className="text-lg font-black text-slate-800 flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center">
                    {selectedItem ? <Edit2 size={16} /> : <Package size={16} />}
                </div>
                {selectedItem ? `تعديل الصنف: ${selectedItem.name}` : "إضافة صنف جديد"}
              </h3>
              <button
                id="btn-close-product-modal"
                onClick={() => setShowModal(false)}
                className="w-8 h-8 flex items-center justify-center bg-white hover:bg-slate-200 rounded-full text-slate-500 hover:text-slate-800 transition-all cursor-pointer shadow-sm border border-slate-200"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-6 md:p-8 flex-1">
              {error && (
                <div className="mb-6 bg-red-50 border border-red-100 p-4 rounded-xl text-[#b07070] text-sm flex items-center gap-3">
                  <AlertTriangle size={18} className="shrink-0" />
                  <p className="font-bold text-right leading-relaxed">{error}</p>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-6 text-right">
                
                {/* Basic Info Section */}
                <div className="bg-slate-50/50 p-5 rounded-2xl border border-slate-100 space-y-4 shadow-sm">
                    <h4 className="text-xs font-black text-slate-400 mb-2 uppercase tracking-wider">البيانات الأساسية</h4>
                    {/* Name */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
                        <div className="group focus-within:text-slate-900">
                            <label className="block text-xs font-bold text-slate-600 transition-colors mb-1.5">اسم الصنف</label>
                            <input
                            id="modal-item-name"
                            type="text"
                            required
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="مثال: زيت سمارت 1 لتر"
                            className="w-full bg-white border border-slate-200 focus:border-slate-400 rounded-xl px-4 py-3 text-right text-sm font-bold text-slate-900 focus:outline-none transition-all shadow-sm"
                            />
                        </div>
                        
                        <div className="group focus-within:text-slate-900">
                            <label className="block text-xs font-bold text-slate-600 transition-colors mb-1.5">التصنيف</label>
                            <input
                            id="modal-item-category"
                            type="text"
                            required
                            value={category}
                            onChange={(e) => setCategory(e.target.value)}
                            placeholder="مثال: منظفات، بقالة..."
                            className="w-full bg-white border border-slate-200 focus:border-slate-400 rounded-xl px-4 py-3 text-right text-sm font-bold text-slate-900 focus:outline-none transition-all shadow-sm"
                            />
                        </div>
                    </div>

                    {/* Barcode & Unit in grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="group focus-within:text-slate-900">
                        <label className="block text-xs font-bold text-slate-600 transition-colors mb-1.5">الباركود الدولي أو SKU</label>
                        <input
                            id="modal-item-barcode"
                            type="text"
                            required
                            value={barcode}
                            onChange={(e) => setBarcode(e.target.value)}
                            placeholder="باركود فريد..."
                            className="w-full bg-white border border-slate-200 focus:border-slate-400 rounded-xl px-4 py-3 text-left text-sm font-mono font-bold text-slate-900 focus:outline-none transition-all shadow-sm"
                        />
                        </div>
                        <div className="group focus-within:text-slate-900">
                        <label className="block text-xs font-bold text-slate-600 transition-colors mb-1.5">وحدة القياس</label>
                        <select
                            id="modal-item-unit"
                            value={unit}
                            onChange={(e: any) => setUnit(e.target.value)}
                            className="w-full bg-white border border-slate-200 focus:border-slate-400 rounded-xl px-4 py-3 text-right text-sm font-bold text-slate-900 focus:outline-none transition-all shadow-sm cursor-pointer appearance-none"
                            style={{ backgroundImage: `url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3e%3cpath stroke='%236b7280' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='M6 8l4 4 4-4'/%3e%3c/svg%3e")`, backgroundPosition: `left 1rem center`, backgroundRepeat: `no-repeat`, backgroundSize: `1.2em 1.2em`, paddingLeft: `2.5rem` }}
                        >
                            {units.map((u) => (
                            <option key={u} value={u}>{u}</option>
                            ))}
                        </select>
                        </div>
                    </div>
                </div>

                {/* Pricing Section */}
                <div className="bg-slate-50/50 p-5 rounded-2xl border border-slate-100 space-y-4 shadow-sm">
                    <h4 className="text-xs font-black text-slate-400 mb-2 uppercase tracking-wider">التسعير</h4>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div className="group focus-within:text-slate-900">
                        <label className="block text-xs font-bold text-slate-600 transition-colors mb-1.5">سعر الشراء</label>
                        <div className="relative">
                            <input
                                id="modal-item-purchase-price"
                                type="number"
                                step="0.01"
                                required
                                value={purchasePrice}
                                onChange={(e) => setPurchasePrice(Number(e.target.value))}
                                className="w-full bg-white border border-slate-200 focus:border-slate-400 rounded-xl pl-10 pr-4 py-3 text-center text-sm font-black text-slate-500 focus:text-slate-900 focus:outline-none transition-all shadow-sm"
                            />
                            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 pointer-events-none">ج.م</span>
                        </div>
                        </div>
                        <div className="group focus-within:text-slate-900">
                        <label className="block text-xs font-bold text-slate-600 transition-colors mb-1.5">البيع القطاعي</label>
                        <div className="relative">
                            <input
                                id="modal-item-retail-price"
                                type="number"
                                step="0.01"
                                required
                                value={retailPrice}
                                onChange={(e) => setRetailPrice(Number(e.target.value))}
                                className="w-full bg-white border-2 border-green-100 focus:border-green-400 rounded-xl pl-10 pr-4 py-3 text-center text-sm font-black text-green-700 focus:outline-none transition-all shadow-sm"
                            />
                            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xs font-bold text-green-600 pointer-events-none">ج.م</span>
                        </div>
                        </div>
                        <div className="group focus-within:text-slate-900">
                        <label className="block text-xs font-bold text-slate-600 transition-colors mb-1.5">بيع جملة</label>
                        <div className="relative">
                            <input
                                id="modal-item-wholesale-price"
                                type="number"
                                step="0.01"
                                required
                                value={wholesalePrice}
                                onChange={(e) => setWholesalePrice(Number(e.target.value))}
                                className="w-full bg-white border border-slate-200 focus:border-slate-400 rounded-xl pl-10 pr-4 py-3 text-center text-sm font-black text-slate-700 focus:text-slate-900 focus:outline-none transition-all shadow-sm"
                            />
                            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 pointer-events-none">ج.م</span>
                        </div>
                        </div>
                    </div>
                </div>

                {/* Stock Section */}
                <div className="bg-slate-50/50 p-5 rounded-2xl border border-slate-100 space-y-4 shadow-sm">
                    <div className="flex items-center justify-between rtl:flex-row-reverse mb-2">
                         <h4 className="text-xs font-black text-slate-400 uppercase tracking-wider">الكميات والمخزون</h4>
                         {/* Unlimited/Unknown status checkbox toggler */}
                        <div className="flex items-center gap-2">
                            <label htmlFor="modal-item-is-unlimited" className="text-[10px] font-bold text-slate-600 select-none cursor-pointer">
                            مخزون خدمي / غير متتبع
                            </label>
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
                            className="w-4 h-4 text-slate-900 border-slate-300 rounded focus:ring-slate-900 cursor-pointer"
                            />
                        </div>
                    </div>
                    
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="group focus-within:text-slate-900">
                        <label className="block text-xs font-bold text-slate-600 transition-colors mb-1.5 flex justify-between">
                            <span>الكمية المتاحة</span>
                            {selectedItem !== null && selectedItem.quantity === 0 && (selectedItem.is_unlimited || 0) === 0 && (
                                <span className="text-[9px] text-[#b07070]">الرصيد يٌحدث بفواتير الشراء</span>
                            )}
                        </label>
                        <input
                            id="modal-item-quantity"
                            type="number"
                            required
                            disabled={isUnlimited === 1 || (selectedItem !== null && selectedItem.quantity === 0 && (selectedItem.is_unlimited || 0) === 0)}
                            value={isUnlimited === 1 ? "" : quantity}
                            onChange={(e) => setQuantity(Number(e.target.value))}
                            className="w-full bg-white border border-slate-200 focus:border-slate-400 rounded-xl px-4 py-3 text-center text-sm font-black focus:outline-none transition-all shadow-sm disabled:opacity-50 disabled:bg-slate-100 disabled:cursor-not-allowed text-slate-900"
                            placeholder={isUnlimited === 1 ? "غير معلومة" : ""}
                        />
                        </div>
                        <div className="group focus-within:text-slate-900">
                        <label className="block text-xs font-bold text-slate-600 transition-colors mb-1.5">حد التنبيه عند النقص</label>
                        <input
                            id="modal-item-low-stock-limit"
                            type="number"
                            required
                            disabled={isUnlimited === 1}
                            value={isUnlimited === 1 ? "" : lowStockLimit}
                            onChange={(e) => setLowStockLimit(Number(e.target.value))}
                            className="w-full bg-white border border-slate-200 focus:border-slate-400 rounded-xl px-4 py-3 text-center text-sm font-black focus:outline-none transition-all shadow-sm text-slate-600 disabled:opacity-50 disabled:bg-slate-100 disabled:cursor-not-allowed"
                            placeholder={isUnlimited === 1 ? "لا ينطبق" : ""}
                        />
                        </div>
                    </div>
                </div>

                <div className="pt-2">
                    <button
                        id="btn-save-item-submit"
                        type="submit"
                        className="w-full bg-slate-900 hover:bg-black text-white font-black py-4 px-6 rounded-2xl shadow-lg shadow-slate-900/20 transition-all duration-200 flex items-center justify-center gap-3 cursor-pointer text-sm active:scale-[0.98]"
                    >
                        <Check size={20} />
                        <span>{selectedItem ? "حفظ التعديلات وتحديث السجل" : "إضافة الصنف للمستودع"}</span>
                    </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
      
      </div> {/* End scrollable content */}
    </div>
  );
}
