import React, { useState, useEffect } from "react";
import {
  TrendingDown,
  Plus,
  Trash2,
  FileText,
  Truck,
  DollarSign,
  Calculator,
  Percent,
  CheckCircle,
  AlertTriangle,
  X,
  CreditCard,
  Barcode,
  Printer,
  RefreshCw,
  Search,
  Save
} from "lucide-react";
import { Supplier, Item, InvoiceItem, UnitType, User } from "../types";

interface PurchaseInvoiceProps {
  currentUser: User | null;
}

export default function PurchaseInvoice({ currentUser }: PurchaseInvoiceProps) {
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [date, setDate] = useState("");
  const [supplierName, setSupplierName] = useState("");
  const [paymentSource, setPaymentSource] = useState<"cash_register" | "main_safe">("main_safe");

  // Print Preview Dialog States
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [printData, setPrintData] = useState<any>(null);
  const [isSavingImage, setIsSavingImage] = useState(false);
  const [imageSavedStatus, setImageSavedStatus] = useState("");

  // Suppliers & Products
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [dbItems, setDbItems] = useState<Item[]>([]);

  // Cart
  type PurchaseItemInput = {
    barcode: string;
    name: string;
    quantity: number;
    unit: string;
    purchase_price: number;
    retail_price: number;
    wholesale_price: number;
    total: number;
  };
  const [items, setItems] = useState<PurchaseItemInput[]>([]);

  // Dynamic values
  const [searchCode, setSearchCode] = useState("");
  const [searchResults, setSearchResults] = useState<Item[]>([]);
  const [taxRate, setTaxRate] = useState(0); // Optional sales tax for purchases
  const [discount, setDiscount] = useState(0);
  const [paid, setPaid] = useState(0);

  // States
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const units: UnitType[] = ["كرتونة", "قطعة", "دستة", "علبة", "كيلو", "جرام", "متر", "وحدة"];

  const buildConfigs = async () => {
    try {
      const supResponse = await fetch("/api/suppliers");
      const supData = await supResponse.json();
      setSuppliers(supData);
      if (supData.length > 0) {
        setSupplierName(supData[0].name);
      }

      const itemResponse = await fetch("/api/items");
      const itemData = await itemResponse.json();
      setDbItems(itemData);
    } catch (err) {
      console.error("خطأ أثناء جلب التهيئة للمشتريات", err);
    }
  };

  const generateInvoiceProps = () => {
    const formattedDate = new Date().toISOString().split("T")[0];
    setDate(formattedDate);
    // Random purchase barcode/invoice number
    const randNum = Math.floor(100000 + Math.random() * 900000);
    setInvoiceNumber(`PINV-${randNum}`);
  };

  useEffect(() => {
    buildConfigs();
    generateInvoiceProps();
  }, []);

  // Handle Search Input Change
  useEffect(() => {
    const searchItems = async () => {
      if (!searchCode) {
        setSearchResults([]);
        return;
      }
      try {
        const response = await fetch(`/api/items/search?query=${encodeURIComponent(searchCode)}`);
        if (response.ok) {
          const data = await response.json();
          setSearchResults(data);

          // If barcode matches exactly, add it instantly to purchase items and clear search
          const exactMatch = data.find((i: Item) => i.barcode === searchCode);
          if (exactMatch) {
            addExistingProductToInvoice(exactMatch);
            setSearchCode("");
            setSearchResults([]);
          }
        }
      } catch (err) {
        console.error("خطأ أثناء البحث المتزامن للمشتريات", err);
      }
    };

    const timer = setTimeout(searchItems, 200);
    return () => clearTimeout(timer);
  }, [searchCode]);

  const addExistingProductToInvoice = (found: Item) => {
    const existingIdx = items.findIndex((it) => it.barcode === found.barcode);
    if (existingIdx > -1) {
      const updated = [...items];
      updated[existingIdx].quantity += 1;
      updated[existingIdx].total = updated[existingIdx].quantity * updated[existingIdx].purchase_price;
      setItems(updated);
    } else {
      const newItem: PurchaseItemInput = {
        barcode: found.barcode,
        name: found.name,
        quantity: 1,
        unit: found.unit,
        purchase_price: found.purchase_price,
        retail_price: found.retail_price,
        wholesale_price: found.wholesale_price,
        total: found.purchase_price
      };
      setItems([...items, newItem]);
    }
  };

  // When a supplier is added or edited elsewhere, reload configs
  const handleReloadStock = async () => {
    const itemResponse = await fetch("/api/items");
    const itemData = await itemResponse.json();
    setDbItems(itemData);
  };

  const handleBarcodeSearchKeyPress = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      triggerBarcodeSearch();
    }
  };

  const triggerBarcodeSearch = () => {
    if (!searchCode) return;
    setError("");

    // Find in current stock DB list
    const found = dbItems.find((p) => p.barcode === searchCode);
    if (found) {
      addExistingProductToInvoice(found);
      setSearchCode("");
      setSearchResults([]);
    } else {
      // Prompt user to add a brand new item with this barcode
      const newItem: PurchaseItemInput = {
        barcode: searchCode,
        name: "صنف جديد غير مصنف علمياً",
        quantity: 1,
        unit: "قطعة",
        purchase_price: 0,
        retail_price: 0,
        wholesale_price: 0,
        total: 0
      };
      setItems([...items, newItem]);
      setSearchCode("");
      setSearchResults([]);
    }
  };

  const addNewItemRow = () => {
    const newItem: PurchaseItemInput = {
      barcode: `622-${Math.floor(100000 + Math.random() * 900000)}`,
      name: "",
      quantity: 1,
      unit: "قطعة",
      purchase_price: 0,
      retail_price: 0,
      wholesale_price: 0,
      total: 0
    };
    setItems([...items, newItem]);
  };

  const updateRowField = (idx: number, field: keyof PurchaseItemInput, val: any) => {
    const updated = [...items];
    const item = updated[idx];

    if (field === "barcode") item.barcode = val;
    else if (field === "name") item.name = val;
    else if (field === "unit") item.unit = val;
    else if (field === "quantity") {
      const valNum = Number(val) || 0;
      item.quantity = valNum;
      item.total = valNum * item.purchase_price;
    } else if (field === "purchase_price") {
      const valNum = Number(val) || 0;
      item.purchase_price = valNum;
      item.total = item.quantity * valNum;
    } else if (field === "retail_price") item.retail_price = Number(val) || 0;
    else if (field === "wholesale_price") item.wholesale_price = Number(val) || 0;

    setItems(updated);
  };

  const removeRow = (idx: number) => {
    setItems(items.filter((_, i) => i !== idx));
  };

  // Math
  const subtotal = items.reduce((sum, item) => sum + item.total, 0);
  const taxAmount = (subtotal * taxRate) / 100;
  const total = subtotal + taxAmount - discount;
  const remaining = Math.max(0, total - paid);

  // Auto equal paid amount on change
  useEffect(() => {
    setPaid(total);
  }, [total]);

  const saveReceiptAsImage = async () => {
    const node = document.getElementById("thermal-receipt-printable-area");
    if (!node) return;
    setIsSavingImage(true);
    setImageSavedStatus("جاري طباعة وحفظ صورة الفاتورة...");
    try {
      const { toPng } = await import("html-to-image");
      const dataUrl = await toPng(node, {
        backgroundColor: "#ffffff",
        style: {
          transform: "scale(1)",
          transformOrigin: "top right"
        }
      });

      const res = await fetch("/api/invoices/save-image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: dataUrl })
      });
      if (res.ok) {
        setImageSavedStatus("تم توليد وحفظ صورة الفاتورة (80mm) بنجاح.");
      } else {
        throw new Error("فشل الرد التوريدي من الخادم.");
      }
    } catch (err: any) {
      console.error("Image saving failure", err);
      setImageSavedStatus("أكملت الفاتورة ولكن تعذر حفظ نسختها كصورة.");
    } finally {
      setIsSavingImage(false);
    }
  };

  useEffect(() => {
    if (showPrintModal && printData) {
      const t = setTimeout(() => {
        saveReceiptAsImage();
      }, 700);
      return () => clearTimeout(t);
    }
  }, [showPrintModal]);

  const handleManualPrint = () => {
    window.print();
  };

  const handleSubmit = async () => {
    setError("");
    setSuccess("");

    if (!supplierName) {
      setError("الرجاء اختيار اسم المورد المسجل أولاً لإتمام الحفظ.");
      return;
    }

    if (items.length === 0) {
      setError("لا يمكن إرسال فاتورة فارغة. يرجى إدراج صنف واحد على الأقل.");
      return;
    }

    // Check complete fields
    const invalid = items.some((item) => !item.name || !item.barcode || item.purchase_price <= 0);
    if (invalid) {
      setError("يرجى التأكد من ملء الحقول بالكامل (اسم الصنف، الباركود، وسعر الشراء أكبر من صفر) لكل الأسطر.");
      return;
    }

    const payload = {
      invoice_number: invoiceNumber,
      date,
      supplier_name: supplierName,
      payment_source: paymentSource,
      subtotal,
      tax: taxAmount,
      discount,
      total,
      paid,
      remaining,
      items,
      created_by: currentUser?.name || "مسؤول المتجر"
    };

    setLoading(true);
    try {
      const response = await fetch("/api/purchases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      if (response.ok) {
        const arabicDateStr = new Intl.DateTimeFormat("ar-EG", {
          weekday: "long",
          year: "numeric",
          month: "long",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: true
        }).format(new Date());

        const savedMarketName = localStorage.getItem("supermarket_market_name") || "سوبرماركت المدينة المضيئة";
        const savedMarketPhone = localStorage.getItem("supermarket_market_phone") || "01099887766";

        setPrintData({
          invoice_number: invoiceNumber,
          date,
          arabicDateStr,
          supplier_name: supplierName,
          payment_source: paymentSource,
          subtotal,
          tax: taxAmount,
          discount,
          total,
          paid,
          remaining,
          items: [...items],
          cashier: currentUser?.name || "مسؤول المتجر",
          marketName: savedMarketName,
          marketPhone: savedMarketPhone,
          is_purchase: true
        });

        setSuccess("تم تسجيل وحفظ فاتورة الاستيراد بنجاح، ورفع حصيلة المخزون تلقائيًا.");
        setShowPrintModal(true);
        setItems([]);
        setDiscount(0);
        generateInvoiceProps();
        handleReloadStock();
      } else {
        const d = await response.json();
        setError(d.error || "فشل تسجيل الفاتورة في قاعدة البيانات.");
      }
    } catch (err) {
      setError("حدث خطأ في الاتصال بالشبكة المحمية.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex-1 p-4 lg:p-6 overflow-y-auto space-y-4 font-sans select-none scrollbar-none bg-slate-50 relative h-full" id="purchase-invoice-view" style={{ direction: "rtl" }}>
      
      {success && (
        <div className="bg-slate-900 border-r-4 border-slate-700 p-4 rounded-2xl text-white text-sm flex items-center gap-3 shadow-md border border-slate-800 animate-fade-in" id="purchase-success">
          <CheckCircle size={20} className="shrink-0 text-green-400" />
          <p className="font-bold text-right leading-relaxed">{success}</p>
        </div>
      )}

      {error && (
        <div className="bg-red-50 border-r-4 border-[#b07070] p-4 rounded-2xl text-[#b07070] text-sm flex items-center gap-3 shadow-sm animate-fade-in" id="purchase-error">
          <AlertTriangle size={20} className="shrink-0" />
          <p className="font-bold text-right leading-relaxed">{error}</p>
        </div>
      )}

      {/* Main Form Fields Panel */}
      <div className="bg-white p-5 rounded-[2rem] border border-gray-100 shadow-sm transition-all hover:shadow-md" id="purchase-meta-inputs">
         <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6 pb-4 border-b border-gray-50">
            <div className="flex items-center gap-3 text-right">
              <div className="w-10 h-10 rounded-2xl bg-slate-900 text-white flex items-center justify-center shadow-md">
                 <TrendingDown size={20} strokeWidth={2.5} />
              </div>
              <div>
                <h2 className="text-base font-black text-slate-900 tracking-tight block">فاتورة توريد ومشتريات</h2>
                <p className="text-[10px] sm:text-xs text-slate-500 font-semibold mt-0.5">تسجيل الأصناف الواردة، تحديث الأسعار ورصيد المخزون.</p>
              </div>
            </div>
            
            <button
              id="btn-reload-items-spec"
              onClick={handleReloadStock}
              className="relative z-10 flex items-center gap-2 text-xs font-bold text-slate-700 bg-slate-50 border border-slate-200 py-2 px-4 rounded-xl hover:bg-slate-100 transition-all cursor-pointer shadow-sm group w-full sm:w-auto justify-center"
            >
              <RefreshCw size={14} className="group-hover:rotate-180 transition-transform duration-500 text-slate-400" />
              <span>تحديث وحفظ الأصناف</span>
            </button>
         </div>

         <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {/* Invoice Number */}

            <div className="space-y-1.5 focus-within:text-slate-900 group">
              <label className="block text-[11px] font-black text-slate-500 group-focus-within:text-slate-900 transition-colors">رقم الفاتورة الواردة</label>
              <div className="relative">
                <input
                  id="purchase-invoice-num"
                  type="text"
                  required
                  value={invoiceNumber}
                  onChange={(e) => setInvoiceNumber(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-right text-sm text-slate-900 font-mono font-bold focus:outline-none focus:bg-white focus:ring-2 focus:ring-slate-900/10 focus:border-slate-900/30 transition-all shadow-sm"
                />
              </div>
            </div>

            {/* Invoice Date */}
            <div className="space-y-1.5 focus-within:text-slate-900 group">
              <label className="block text-[11px] font-black text-slate-500 group-focus-within:text-slate-900 transition-colors">تاريخ التوريد</label>
              <input
                id="purchase-invoice-date"
                type="date"
                required
                disabled={currentUser?.role !== "admin"}
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-right text-sm text-slate-900 font-bold focus:outline-none focus:bg-white focus:ring-2 focus:ring-slate-900/10 focus:border-slate-900/30 transition-all shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
              />
              {currentUser?.role !== "admin" && (
                <span className="text-[10px] text-slate-400 font-bold mt-1 block">يتطلب صلاحية استثنائية للتعديل</span>
              )}
            </div>

            {/* Supplier Selector */}
            <div className="space-y-1.5 focus-within:text-slate-900 group">
              <label className="block text-[11px] font-black text-slate-500 group-focus-within:text-slate-900 transition-colors">تحديد المورد</label>
              {suppliers.length > 0 ? (
                <select
                  id="purchase-invoice-supplier"
                  value={supplierName}
                  onChange={(e) => setSupplierName(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-right text-sm font-bold text-slate-900 focus:outline-none focus:bg-white focus:ring-2 focus:ring-slate-900/10 focus:border-slate-900/30 transition-all shadow-sm cursor-pointer"
                >
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.name}>{s.name}</option>
                  ))}
                </select>
              ) : (
                <div className="text-[11px] text-[#b07070] py-2 px-3 bg-red-50 rounded-xl font-bold border border-red-100 flex items-center gap-1">
                  <AlertTriangle size={12} />
                  لم بتم تسجيل موردين
                </div>
              )}
            </div>

            {/* Payment Source funds */}
            <div className="space-y-1.5 focus-within:text-slate-900 group">
              <label className="block text-[11px] font-black text-slate-500 group-focus-within:text-slate-900 transition-colors">مصدر تمويل الصفقة</label>
              <select
                id="purchase-payment-source"
                value={paymentSource}
                onChange={(e: any) => setPaymentSource(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-right text-sm font-bold text-slate-900 focus:outline-none focus:bg-white focus:ring-2 focus:ring-slate-900/10 focus:border-slate-900/30 transition-all shadow-sm cursor-pointer"
              >
                <option value="main_safe">الخزنة المركزية / حساب الشركة</option>
                <option value="cash_register">درج الكاشير / مبيعات اليوم</option>
              </select>
            </div>
         </div>
      </div>

      {/* Row add toolkit */}
      <div className="flex flex-col md:flex-row justify-between items-center gap-4 bg-white p-5 rounded-[1.5rem] border border-gray-100 shadow-sm" id="purchase-row-insert-tool">
        <div className="w-full md:flex-1 md:max-w-md relative group">
          <div className="absolute inset-y-0 right-4 flex items-center pointer-events-none text-slate-400 group-focus-within:text-slate-900 transition-colors">
            <Search size={18} />
          </div>
          <input
            id="purchase-barcode-search"
            type="text"
            value={searchCode}
            onChange={(e) => setSearchCode(e.target.value)}
            onKeyDown={handleBarcodeSearchKeyPress}
            placeholder="ابحث بباركود أو اسم صنف مسجل لتجده آلياً..."
            className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-3.5 pr-12 pl-4 text-right text-sm font-bold text-slate-900 placeholder-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-slate-900/10 focus:border-slate-900/30 transition-all shadow-sm"
          />
          
          {/* Dynamic autocomplete menu overlay */}
          {searchResults.length > 0 && (
            <div className="absolute top-full left-0 right-0 bg-white rounded-2xl border border-slate-200 shadow-xl mt-2 overflow-hidden z-20 max-h-64 overflow-y-auto w-full divide-y divide-slate-100">
              {searchResults.map((prod) => (
                <div
                  key={prod.id}
                  onClick={() => {
                    addExistingProductToInvoice(prod);
                    setSearchCode("");
                    setSearchResults([]);
                  }}
                  className="flex justify-between items-center p-3.5 hover:bg-slate-50 cursor-pointer text-right group/item transition-colors"
                  style={{ direction: "rtl" }}
                >
                  <div>
                    <p className="text-sm font-bold text-slate-900 group-hover/item:text-black">{prod.name}</p>
                    <p className="text-[11px] text-slate-500 font-semibold font-mono mt-0.5">{prod.barcode}</p>
                  </div>
                  <div className="text-left flex flex-col items-end">
                    <span className="font-extrabold text-sm text-slate-900 bg-slate-100 px-2 py-0.5 rounded-lg border border-slate-200">{prod.purchase_price.toFixed(2)} ج.م</span>
                    <span className="text-slate-500 font-bold text-[10px] mt-1">الرصيد: {prod.quantity} {prod.unit}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <button
          id="btn-add-purchase-row"
          type="button"
          onClick={addNewItemRow}
          className="w-full md:w-auto flex items-center justify-center gap-2 bg-slate-900 hover:bg-slate-800 text-white font-bold py-3.5 px-6 rounded-2xl text-sm transition-all cursor-pointer shadow-md active:scale-95"
        >
          <Plus size={18} strokeWidth={2.5} />
          <span>إدراج سطر جديد</span>
        </button>
      </div>

      {/* Detailed purchase sheet table */}
      <div className="bg-white rounded-[2rem] border border-gray-100 shadow-sm overflow-hidden flex-1 flex flex-col min-h-[300px]" id="purchase-sheet-table">
        {items.length > 0 ? (
          <div className="overflow-x-auto flex-1 custom-scrollbar">
            <table className="w-full text-right min-w-[900px] border-collapse relative">
              <thead className="sticky top-0 z-10">
                <tr className="bg-slate-50 border-b-2 border-slate-100 text-slate-500 text-[11px] font-black uppercase tracking-wider backdrop-blur-sm">
                  <th className="py-4 px-4 w-14 text-center">حذف</th>
                  <th className="py-4 px-4 w-36">تعريف الباركود</th>
                  <th className="py-4 px-4">اسم الصنف الوارد</th>
                  <th className="py-4 px-3 text-center w-28">الكمية الواردة</th>
                  <th className="py-4 px-3 w-32 text-center">التعبئة/الوحدة</th>
                  <th className="py-4 px-3 text-center w-32">سعر الإستلام</th>
                  <th className="py-4 px-3 text-center w-28">البيع قطاعي</th>
                  <th className="py-4 px-3 text-center w-28">البيع جملة</th>
                  <th className="py-4 px-5 text-left w-36 text-slate-900 text-[12px] bg-slate-100">الإجمالي</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-800">
                {items.map((it, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/50 transition-colors group">
                    <td className="py-2.5 px-4 text-center">
                      <button
                        id={`btn-remove-purchase-row-${idx}`}
                        type="button"
                        onClick={() => removeRow(idx)}
                        className="w-8 h-8 flex items-center justify-center bg-white hover:bg-slate-100 text-slate-400 hover:text-[#b07070] border border-slate-200 rounded-xl transition-all cursor-pointer mx-auto shadow-sm"
                        title="حذف السطر"
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>

                    {/* Barcode input */}
                    <td className="py-2.5 px-4 relative">
                      <input
                        type="text"
                        required
                        value={it.barcode}
                        onChange={(e) => updateRowField(idx, "barcode", e.target.value)}
                        className="w-full bg-transparent border border-transparent hover:border-slate-200 focus:border-slate-400 rounded-xl p-2 focus:outline-none focus:bg-white text-right font-mono font-bold text-[13px] transition-colors"
                      />
                    </td>

                    {/* Product Name input */}
                    <td className="py-2.5 px-4 relative">
                      <input
                        type="text"
                        required
                        value={it.name}
                        onChange={(e) => updateRowField(idx, "name", e.target.value)}
                        placeholder="أدخل الاسم لرفوف المتجر"
                        className="w-full bg-transparent border border-transparent hover:border-slate-200 focus:border-slate-400 rounded-xl p-2 focus:outline-none focus:bg-white font-bold text-sm transition-colors"
                      />
                    </td>

                    {/* Quantity field */}
                    <td className="py-2.5 px-3 text-center">
                      <input
                        type="number"
                        required
                        value={it.quantity}
                        onChange={(e) => updateRowField(idx, "quantity", e.target.value)}
                        className="w-full max-w-[80px] bg-slate-50 border border-slate-200 focus:border-slate-400 rounded-xl p-2 text-center font-extrabold text-slate-900 mx-auto transition-colors"
                        min="1"
                      />
                    </td>

                    {/* Unit Selector */}
                    <td className="py-2.5 px-3 text-center relative">
                      <select
                        value={it.unit}
                        onChange={(e) => updateRowField(idx, "unit", e.target.value)}
                        className="w-full max-w-[100px] bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 rounded-xl p-2 text-right font-bold text-xs mx-auto focus:outline-none focus:border-slate-400 transition-colors cursor-pointer appearance-none"
                        style={{ backgroundImage: `url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3e%3cpath stroke='%236b7280' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='M6 8l4 4 4-4'/%3e%3c/svg%3e")`, backgroundPosition: `left 0.5rem center`, backgroundRepeat: `no-repeat`, backgroundSize: `1.5em 1.5em`, paddingLeft: `2.5rem` }}
                      >
                        {units.map((u) => (
                          <option key={u} value={u}>{u}</option>
                        ))}
                      </select>
                    </td>

                    {/* Raw Purchase cost price */}
                    <td className="py-2.5 px-3 text-center">
                      <input
                        type="number"
                        step="0.01"
                        required
                        value={it.purchase_price}
                        onChange={(e) => updateRowField(idx, "purchase_price", e.target.value)}
                        className="w-full max-w-[90px] bg-slate-50 focus:bg-white border border-slate-200 rounded-xl p-2 text-center font-black text-[#555] mx-auto focus:outline-none focus:border-slate-400 transition-colors"
                        min="0"
                      />
                    </td>

                    {/* Target Retail Price */}
                    <td className="py-2.5 px-3 text-center">
                      <input
                        type="number"
                        step="0.01"
                        required
                        value={it.retail_price}
                        onChange={(e) => updateRowField(idx, "retail_price", e.target.value)}
                        className="w-full max-w-[90px] bg-transparent border border-transparent hover:border-slate-200 focus:border-slate-400 focus:bg-white rounded-xl p-2 text-center font-bold text-slate-700 mx-auto transition-colors"
                        min="0"
                      />
                    </td>

                    {/* Target Wholesale Price */}
                    <td className="py-2.5 px-3 text-center">
                      <input
                        type="number"
                        step="0.01"
                        required
                        value={it.wholesale_price}
                        onChange={(e) => updateRowField(idx, "wholesale_price", e.target.value)}
                        className="w-full max-w-[90px] bg-transparent border border-transparent hover:border-slate-200 focus:border-slate-400 focus:bg-white rounded-xl p-2 text-center font-bold text-slate-700 mx-auto transition-colors"
                        min="0"
                      />
                    </td>

                    <td className="py-2.5 px-5 text-left font-black text-slate-900 bg-slate-50/50 group-hover:bg-slate-100/50 transition-colors text-sm font-mono border-r border-slate-100">
                      {it.total.toFixed(2)} <span className="text-[10px] text-slate-400 font-sans">ج.م</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-12 text-center text-slate-400 min-h-[300px]">
            <div className="w-24 h-24 bg-slate-50 rounded-full flex items-center justify-center mb-4 border border-slate-100 shadow-sm">
              <FileText size={48} className="text-slate-300" strokeWidth={1.5} />
            </div>
            <h3 className="text-lg font-black text-slate-700 mb-1">ورقة الفاتورة خالية</h3>
            <p className="text-sm font-medium">ابدأ بإدراج منتجات لتسجيل توريد جديد وإضافته لمخازنك.</p>
          </div>
        )}
      </div>

      {/* Financial totals and finalization controls */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch" id="purchase-accounting-footer">
        {/* Helper Tip Section */}
        <div className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-[2rem] p-6 lg:p-8 flex flex-col justify-center text-right shadow-lg text-slate-300 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-40 h-40 bg-slate-800 rounded-full -m-20 blur-3xl opacity-50"></div>
          <div className="relative z-10 space-y-3">
             <div className="flex items-center gap-2 mb-2">
                <div className="w-8 h-8 rounded-full bg-slate-800 flex items-center justify-center text-slate-300">
                   <Truck size={14} />
                </div>
                <h4 className="font-black text-sm text-white tracking-widest uppercase">دورة توريد وحفظ مسعرة</h4>
             </div>
             <p className="text-[13px] leading-relaxed font-medium text-slate-400">
                بمجرد الاعتماد، يتم تحديث <strong className="text-white">كميات الرصيد</strong> لجميع التعبئات والوحدات المسرودة أعلاه فورياً.
                إذا كان الباركود غير متواجد على النظام سيتم إدراج الصنف كمنتج جديد وتفعيل شاشات البيع الخاصة به بصورة كاملة.
             </p>
          </div>
        </div>

        {/* Totals panel */}
        <div className="lg:col-span-5 bg-white p-6 rounded-[2rem] border border-gray-200 shadow-xl space-y-5" id="purchase-billing-card">
          <div className="space-y-4">
            <div className="flex justify-between items-center bg-slate-50 p-4 rounded-2xl border border-slate-100">
              <span className="text-slate-600 font-bold text-xs flex items-center gap-2">
                 <Calculator size={16} />
                 إجمالي قيمة الأصناف
              </span>
              <span className="font-extrabold text-slate-900 text-lg font-mono">{subtotal.toFixed(2)} ج.م</span>
            </div>

            <div className="space-y-3 px-2">
              <div className="flex justify-between items-center">
                <span className="text-slate-500 font-bold text-xs flex items-center gap-2">
                  <span>الضريبة المُضافة</span>
                  <div className="relative group">
                    <input
                      type="number"
                      value={taxRate}
                      onChange={(e) => setTaxRate(Number(e.target.value))}
                      className="w-16 bg-slate-50 border border-slate-200 rounded-lg text-center text-xs font-bold py-1.5 focus:outline-none focus:border-slate-400 focus:bg-white transition-all pr-5"
                      min="0"
                    />
                    <Percent size={12} className="absolute inset-y-0 my-auto right-1.5 text-slate-400" />
                  </div>
                </span>
                <span className="font-extrabold text-slate-700 font-mono text-sm">{taxAmount.toFixed(2)} ج.م</span>
              </div>

              <div className="flex justify-between items-center">
                <span className="text-slate-500 font-bold text-xs flex items-center gap-2">
                  <span>قيمة خصم مستقطع</span>
                  <div className="relative group">
                    <input
                      type="number"
                      value={discount}
                      onChange={(e) => setDiscount(Number(e.target.value))}
                      className="w-20 bg-slate-50 border border-slate-200 rounded-lg text-center font-bold text-xs py-1.5 focus:outline-none focus:border-slate-400 focus:bg-white transition-all pl-6"
                      min="0"
                    />
                    <span className="absolute inset-y-0 my-auto left-2 text-[10px] items-center flex text-slate-400 font-bold">ج.م</span>
                  </div>
                </span>
                <span className="font-extrabold text-[#b07070] font-mono text-sm">-{discount.toFixed(2)} ج.م</span>
              </div>
            </div>

            <div className="border-t-2 border-dashed border-slate-100 pt-5 flex justify-between items-end px-2">
              <span className="text-slate-900 font-black tracking-tight text-sm">صافي المطلق للفاتورة</span>
              <span className="font-black text-slate-950 text-2xl font-mono">{total.toFixed(2)} <span className="text-[12px] text-slate-500 font-sans">ج.م</span></span>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-3">
              <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200 space-y-2 focus-within:ring-2 focus-within:ring-slate-900/10 focus-within:border-slate-300 transition-all">
                <label className="block text-slate-600 font-black text-[11px] mb-1">المسدد نقداً للمورد</label>
                <div className="relative">
                   <input
                     type="number"
                     value={paid}
                     onChange={(e) => setPaid(Number(e.target.value))}
                     className="w-full bg-white border border-slate-200 rounded-xl p-2.5 text-center font-black text-sm text-slate-900 focus:outline-none transition-all font-mono"
                     min="0"
                   />
                </div>
              </div>
              <div className={`p-3.5 rounded-2xl border space-y-2 flex flex-col justify-between transition-all ${remaining > 0 ? "bg-red-50 border-[#b07070]/30 shadow-inner" : "bg-slate-50 border-slate-200"}`}>
                <label className={`block font-black text-[11px] mb-1 ${remaining > 0 ? "text-[#b07070]" : "text-slate-600"}`}>الرصيد الآجل المتبقي</label>
                <div className={`w-full rounded-xl py-2.5 text-center font-black text-sm transition-all font-mono border ${remaining > 0 ? "bg-white text-[#b07070] border-transparent shadow-sm" : "bg-white text-slate-900 border-transparent shadow-sm"}`}>
                  {remaining.toFixed(2)} ج.م
                </div>
              </div>
            </div>
          </div>

          <button
            id="btn-confirm-purchase-invoice"
            onClick={handleSubmit}
            disabled={loading || items.length === 0}
            className="w-full bg-[#222] hover:bg-black text-white font-black py-4 px-4 rounded-2xl text-sm transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 shadow-lg active:scale-[0.98]"
          >
            <Save size={18} strokeWidth={2.5} />
            <span>تسجيل وحفظ فاتورة الإستيراد</span>
          </button>
        </div>
      </div>

      {/* Styled 80mm Printable receipt pop-up dialog */}
      {showPrintModal && printData && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm flex justify-center items-center p-4 z-50 overflow-y-auto no-print">
          <div className="bg-white rounded-[2rem] p-6 sm:p-8 w-full max-w-sm border border-slate-100 shadow-2xl relative animate-fade-in shadow-[0_20px_60px_-15px_rgba(0,0,0,0.3)]">
            <button
              onClick={() => {
                setShowPrintModal(false);
                setPrintData(null);
                setImageSavedStatus("");
              }}
              className="absolute top-5 left-5 w-8 h-8 flex items-center justify-center bg-slate-100 hover:bg-slate-200 rounded-full text-slate-700 hover:text-slate-950 transition-all cursor-pointer"
            >
              <X size={16} strokeWidth={2.5} />
            </button>

            <h3 className="text-base font-black text-slate-900 text-center mb-1">معاينة ورقة الدليل</h3>
            <p className="text-xs text-slate-500 text-center mb-6 font-sans font-bold">صورة ملتقطة للعملية للتوثيق المكتبي</p>

            {/* Receipt container simulation */}
            <div
              id="thermal-receipt-printable-area"
              className="bg-white p-5 mx-auto font-mono text-slate-900 space-y-4 printable-receipt text-right shadow-[0_0_15px_rgba(0,0,0,0.05)] border border-slate-200 relative"
              style={{ direction: "rtl", width: "80mm", minWidth: "80mm", maxWidth: "80mm" }}
            >
               {/* Jagged edge effect top */}
               <div className="absolute top-[-5px] left-0 right-0 h-[10px] bg-repeat-x z-10" style={{backgroundImage: `radial-gradient(circle at 50% 0, transparent 0, transparent 4px, white 5px)` , backgroundSize: `10px 10px`}}></div>

              <div className="text-center space-y-1 relative z-0 text-slate-900">
                <h4 className="font-black text-sm tracking-tight">{printData.marketName || "مؤسسة المتجر المتقدم"}</h4>
                <p className="text-[10px] text-slate-600 font-bold">هاتف: {printData.marketPhone || "غير مسجل"} - سجل مشتريات مبسط</p>
                <div className="border-b border-dashed border-slate-400 my-2"></div>
                <p className="text-[11px] bg-slate-900 text-white inline-block px-3 py-0.5 rounded font-black tracking-widest mt-1">إيصال توريد و استلام</p>
              </div>

              <div className="space-y-1 text-[10px] leading-relaxed pt-2">
                <div className="flex justify-between"><span className="font-bold text-slate-600">رقم المرجع:</span> <span className="font-black">{printData.invoice_number}</span></div>
                <div className="flex justify-between"><span className="font-bold text-slate-600">التاريخ:</span> <span className="font-black">{printData.arabicDateStr || printData.date}</span></div>
                <div className="flex justify-between"><span className="font-bold text-slate-600">المورد:</span> <span className="font-black bg-slate-100 px-1 rounded">{printData.supplier_name}</span></div>
                <div className="flex justify-between"><span className="font-bold text-slate-600">أمناء الخزينة:</span> <span className="font-black">{printData.cashier}</span></div>
                <div className="flex justify-between"><span className="font-bold text-slate-600">صندوق الدفع:</span> <span className="font-black">{printData.payment_source === "main_safe" ? "الخزنة المركزية" : "مبيعات الكاشير"}</span></div>
              </div>

              {/* Invoice table header */}
              <div className="border-t-2 border-slate-900 pt-2 pb-1">
                <div className="flex justify-between font-black text-[10px] pb-1 border-b border-dashed border-slate-300 uppercase tracking-widest">
                  <span className="w-1/2 text-right">البيان/الصافي</span>
                  <span className="w-1/4 text-center">السعر</span>
                  <span className="w-1/4 text-left">الإجمالي</span>
                </div>
                {/* List items */}
                <div className="py-1 text-[10px] space-y-1.5 text-slate-800 font-bold">
                  {printData.items.map((it: any, index: number) => (
                    <div key={index} className="flex justify-between items-start pt-1">
                      <span className="w-1/2 text-right leading-tight">
                        {it.name || "صنف مجهول"} <br />
                        <span className="text-slate-500 text-[9px]">العدد: {it.quantity} {it.unit}</span>
                      </span>
                      <span className="w-1/4 text-center mt-1">{(it.purchase_price || 0).toFixed(1)}</span>
                      <span className="w-1/4 text-left font-black mt-1">{(it.total || 0).toFixed(2)}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Total calculations */}
              <div className="border-t-2 border-slate-900 pt-2 space-y-1 text-[10px] text-slate-800">
                <div className="flex justify-between font-bold">
                  <span>الإجمالي الجزئي</span>
                  <span>{printData.subtotal.toFixed(2)} ج.م</span>
                </div>
                {printData.tax > 0 && (
                  <div className="flex justify-between font-bold">
                    <span>تحصيل ضريبي مُضاف</span>
                    <span>{printData.tax.toFixed(2)} ج.م</span>
                  </div>
                )}
                {printData.discount > 0 && (
                  <div className="flex justify-between font-bold text-[#b07070]">
                    <span>خصم معتمد (تنقيص)</span>
                    <span>-{printData.discount.toFixed(2)} ج.م</span>
                  </div>
                )}
                <div className="flex justify-between font-black text-[12px] bg-slate-100 p-1.5 rounded mt-1 border border-slate-200">
                  <span>إجمالي الاستحقاق</span>
                  <span>{printData.total.toFixed(2)} ج.م</span>
                </div>
                <div className="flex justify-between text-[10px] font-bold mt-2">
                  <span>النقدية المسددة حالياً</span>
                  <span>{printData.paid.toFixed(2)} ج.م</span>
                </div>
                {printData.remaining > 0 && (
                  <div className="flex justify-between font-black text-slate-500 text-[10px] border-t border-dashed border-slate-300 pt-1 mt-1">
                    <span>متبقى مستحق (دين آجل)</span>
                    <span>{printData.remaining.toFixed(2)} ج.م</span>
                  </div>
                )}
              </div>

              <div className="text-center pt-3 pb-1 border-t-2 border-slate-900 text-[9px] text-slate-600 font-bold leading-relaxed">
                <p>--- تمت المراجعة والإستلام ---</p>
                <p>مخرج إلكتروني رسمي للرقابة والمتابعة</p>
              </div>
              
              {/* Jagged edge effect bottom */}
              <div className="absolute bottom-[-5px] left-0 right-0 h-[10px] bg-repeat-x z-10" style={{backgroundImage: `radial-gradient(circle at 50% 10px, transparent 0, transparent 4px, white 5px)` , backgroundSize: `10px 10px`}}></div>
            </div>

            {/* Automation image-save status alert */}
            {imageSavedStatus && (
              <div className="mt-5 p-3 bg-slate-50 border border-slate-200 rounded-xl text-[10px] md:text-sm text-center font-sans font-bold text-slate-600 shadow-sm">
                {imageSavedStatus}
              </div>
            )}

            {/* Print trigger button */}
            <div className="mt-5 flex gap-3">
              <button
                onClick={handleManualPrint}
                className="flex-1 bg-[#222] hover:bg-black text-white font-black py-3.5 px-4 rounded-xl text-sm transition-all flex items-center justify-center gap-2 cursor-pointer shadow-md active:scale-95"
              >
                <Printer size={16} strokeWidth={2.5} />
                <span>تنفيذ الطباعة</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
