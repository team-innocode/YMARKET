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
  Printer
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
      quantity: 10,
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
    setImageSavedStatus("جاري طباعة وحفظ صورة الفاتورة الأخيرة للمشروع...");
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
        setImageSavedStatus("تم توليد وحفظ صورة الفاتورة (80mm) بنجاح بالمجلد الموحد للمشروع.");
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
    <div className="flex-1 p-6 overflow-y-auto space-y-6 font-sans select-none" id="purchase-invoice-view" style={{ direction: "rtl" }}>
      {/* Header section */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white p-6 rounded-3xl border border-gray-100 shadow-sm">
        <div className="text-right">
          <h2 className="text-xl font-extrabold text-slate-950 flex items-center gap-2">
            <TrendingDown className="text-slate-950" />
            <span>فاتورة توريد ومشتريات (Purchase Invoice)</span>
          </h2>
          <p className="text-xs text-gray-400 mt-1">إدخال فواتير المشتريات من المصانع والموردين، وتحديث مستويات المخازن وأسعار البيع المقترحة</p>
        </div>

        {/* Reload items list tracker */}
        <button
          id="btn-reload-items-spec"
          onClick={handleReloadStock}
          className="text-xs font-bold text-slate-500 bg-slate-50 border border-slate-100 p-2 rounded-xl hover:bg-slate-100 cursor-pointer"
        >
          مزامنة المنتجات النشطة
        </button>
      </div>

      {success && (
        <div className="bg-slate-950 border-r-4 border-slate-700 p-4 rounded-xl text-white text-sm flex items-center gap-3 shadow-md shadow-slate-950/10" id="purchase-success">
          <CheckCircle size={18} />
          <p className="font-semibold text-right">{success}</p>
        </div>
      )}

      {error && (
        <div className="bg-red-50 border-r-4 border-red-500 p-4 rounded-xl text-red-700 text-sm flex items-center gap-3" id="purchase-error">
          <AlertTriangle size={18} />
          <p className="font-semibold text-right">{error}</p>
        </div>
      )}

      {/* Main Form Fields Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 bg-white p-5 rounded-2xl border border-gray-100 shadow-sm" id="purchase-meta-inputs">
        {/* Invoice Number */}
        <div>
          <label className="block text-[10px] font-bold text-gray-400 mb-1">رقم الفاتورة الوارد</label>
          <input
            id="purchase-invoice-num"
            type="text"
            required
            value={invoiceNumber}
            onChange={(e) => setInvoiceNumber(e.target.value)}
            className="w-full bg-slate-50 border border-slate-100 rounded-xl px-3 py-2 text-right text-xs text-slate-800 font-mono font-bold"
          />
        </div>

        {/* Invoice Date - Restricted to Admin role only */}
        <div>
          <label className="block text-[10px] font-bold text-gray-400 mb-1">تاريخ تحرير التوريد</label>
          <input
            id="purchase-invoice-date"
            type="date"
            required
            disabled={currentUser?.role !== "admin"}
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-full bg-slate-50 border border-slate-100 rounded-xl px-3 py-2 text-right text-xs disabled:opacity-60 disabled:cursor-not-allowed"
          />
          {currentUser?.role !== "admin" && (
            <span className="text-[8px] text-gray-400 block mt-1">يُشترط صلاحية "مدير النظام" لتعديل تاريخ التوريد.</span>
          )}
        </div>

        {/* Supplier Selector */}
        <div>
          <label className="block text-[10px] font-bold text-gray-400 mb-1">المورد المسجل</label>
          {suppliers.length > 0 ? (
            <select
              id="purchase-invoice-supplier"
              value={supplierName}
              onChange={(e) => setSupplierName(e.target.value)}
              className="w-full bg-slate-50 border border-slate-100 rounded-xl px-3 py-2 text-right text-xs"
            >
              {suppliers.map((s) => (
                <option key={s.id} value={s.name}>{s.name}</option>
              ))}
            </select>
          ) : (
            <div className="text-xs text-red-500 py-2">لا يوجد موردين مسجلين بقاعدة البيانات. قم بإضافتهم أولاً.</div>
          )}
        </div>

        {/* Payment Source funds */}
        <div>
          <label className="block text-[10px] font-bold text-gray-400 mb-1">الدفع مقتطع من</label>
          <select
            id="purchase-payment-source"
            value={paymentSource}
            onChange={(e: any) => setPaymentSource(e.target.value)}
            className="w-full bg-slate-50 border border-slate-100 rounded-xl px-3 py-2 text-right text-xs"
          >
            <option value="main_safe">الخزنة الرئيسية للفرع</option>
            <option value="cash_register">درج الكاشير المباشر</option>
          </select>
        </div>
      </div>

      {/* Row add toolkit */}
      <div className="flex justify-between items-center bg-white p-4 rounded-xl border border-gray-100 shadow-sm" id="purchase-row-insert-tool">
        <div className="flex-1 max-w-sm relative">
          <input
            id="purchase-barcode-search"
            type="text"
            value={searchCode}
            onChange={(e) => setSearchCode(e.target.value)}
            onKeyDown={handleBarcodeSearchKeyPress}
            placeholder="ابحث بباركود أو اسم صنف مسجل لتجده آلياً..."
            className="w-full bg-slate-50 border border-slate-100 rounded-xl py-2 pr-10 pl-3 text-right text-xs"
          />
          <div className="absolute inset-y-0 right-3 flex items-center text-gray-400">
            <Barcode size={16} />
          </div>

          {/* Dynamic autocomplete menu overlay */}
          {searchResults.length > 0 && (
            <div className="absolute top-full left-0 right-0 bg-white rounded-xl border border-gray-100 shadow-xl mt-1.5 overflow-hidden z-20 max-h-60 overflow-y-auto w-full">
              {searchResults.map((prod) => (
                <div
                  key={prod.id}
                  onClick={() => {
                    addExistingProductToInvoice(prod);
                    setSearchCode("");
                    setSearchResults([]);
                  }}
                  className="flex justify-between items-center p-3 hover:bg-slate-50 cursor-pointer border-b border-slate-50 last:border-b-0 text-right"
                  style={{ direction: "rtl" }}
                >
                  <div>
                    <p className="text-xs font-bold text-gray-800">{prod.name}</p>
                    <p className="text-[10px] text-gray-400 font-mono">الباركود: {prod.barcode}</p>
                  </div>
                  <div className="text-left font-semibold text-[10px] text-slate-500">
                    {prod.purchase_price.toFixed(2)} ج.م (شراء)
                    <span className="text-slate-400 block font-normal text-[9px] mt-0.5">({prod.quantity} {prod.unit} بالرصيد)</span>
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
          className="flex items-center gap-1.5 bg-slate-950 hover:bg-black text-white font-bold py-2 px-4 rounded-xl text-xs transition-all cursor-pointer shadow-xs"
        >
          <Plus size={14} />
          <span>إدراج سطر حر جديد</span>
        </button>
      </div>

      {/* Detailed purchase sheet table */}
      <div className="bg-white rounded-3xl border border-gray-100 shadow-sm overflow-hidden" id="purchase-sheet-table">
        {items.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs min-w-[800px]">
              <thead>
                <tr className="bg-slate-50/70 border-b border-gray-100 text-gray-600 font-bold">
                  <th className="py-3 px-4 w-12 text-center">حذف</th>
                  <th className="py-3 px-4 w-40">أكواد الباركود</th>
                  <th className="py-3 px-4">اسم الصنف الوارد</th>
                  <th className="py-3 px-4 text-center w-24">الكمية</th>
                  <th className="py-3 px-3 w-28 text-center">الوحدة</th>
                  <th className="py-3 px-3 text-center w-28">سعر الشراء</th>
                  <th className="py-3 px-3 text-center w-28">البيع قطاعي</th>
                  <th className="py-3 px-3 text-center w-28">البيع جملة</th>
                  <th className="py-3 px-4 text-left w-28 font-extrabold text-slate-800">إجمالي السطر</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-gray-600">
                {items.map((it, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/30 transition-colors">
                    <td className="py-3 px-4 text-center">
                      <button
                        id={`btn-remove-purchase-row-${idx}`}
                        type="button"
                        onClick={() => removeRow(idx)}
                        className="p-1 bg-red-50 hover:bg-red-100 text-red-500 rounded-lg transition-all cursor-pointer"
                        title="حذف السطر"
                      >
                        <Trash2 size={13} className="mx-auto" />
                      </button>
                    </td>

                    {/* Barcode input */}
                    <td className="py-3 px-4">
                      <input
                        id={`purchase-item-barcode-${idx}`}
                        type="text"
                        required
                        value={it.barcode}
                        onChange={(e) => updateRowField(idx, "barcode", e.target.value)}
                        className="w-full bg-slate-50 border border-transparent hover:border-slate-100 rounded-lg p-1.5 focus:outline-none focus:bg-white focus:border-slate-950 text-left font-mono font-bold"
                      />
                    </td>

                    {/* Product Name input */}
                    <td className="py-3 px-4">
                      <input
                        id={`purchase-item-name-${idx}`}
                        type="text"
                        required
                        value={it.name}
                        onChange={(e) => updateRowField(idx, "name", e.target.value)}
                        placeholder="أدخل الاسم لرفوف المتجر"
                        className="w-full bg-slate-50 border border-transparent hover:border-slate-100 rounded-lg p-1.5 focus:outline-none focus:bg-white focus:border-slate-950 font-semibold"
                      />
                    </td>

                    {/* Quantity field */}
                    <td className="py-3 px-4 text-center">
                      <input
                        id={`purchase-item-qty-${idx}`}
                        type="number"
                        required
                        value={it.quantity}
                        onChange={(e) => updateRowField(idx, "quantity", e.target.value)}
                        className="w-16 bg-slate-100 border border-slate-200 rounded-lg p-1.5 text-center font-extrabold"
                        min="1"
                      />
                    </td>

                    {/* Unit Selector */}
                    <td className="py-3 px-3 text-center">
                      <select
                        id={`purchase-item-unit-${idx}`}
                        value={it.unit}
                        onChange={(e) => updateRowField(idx, "unit", e.target.value)}
                        className="w-24 bg-slate-50 border border-transparent rounded-lg p-1 py-1.5 text-right font-bold text-[11px]"
                      >
                        {units.map((u) => (
                          <option key={u} value={u}>{u}</option>
                        ))}
                      </select>
                    </td>

                    {/* Raw Purchase cost price */}
                    <td className="py-3 px-3 text-center">
                      <input
                        id={`purchase-item-price-${idx}`}
                        type="number"
                        step="0.01"
                        required
                        value={it.purchase_price}
                        onChange={(e) => updateRowField(idx, "purchase_price", e.target.value)}
                        className="w-20 bg-slate-100 border border-slate-200 rounded-lg p-1.5 text-center font-black text-rose-700"
                        min="0"
                      />
                    </td>

                    {/* Target Retail Price */}
                    <td className="py-3 px-3 text-center">
                      <input
                        id={`purchase-item-retail-${idx}`}
                        type="number"
                        step="0.01"
                        required
                        value={it.retail_price}
                        onChange={(e) => updateRowField(idx, "retail_price", e.target.value)}
                        className="w-20 bg-slate-50 border border-transparent hover:border-slate-100 rounded-lg p-1.5 text-center font-bold text-slate-800"
                        min="0"
                      />
                    </td>

                    {/* Target Wholesale Price */}
                    <td className="py-3 px-3 text-center">
                      <input
                        id={`purchase-item-wholesale-${idx}`}
                        type="number"
                        step="0.01"
                        required
                        value={it.wholesale_price}
                        onChange={(e) => updateRowField(idx, "wholesale_price", e.target.value)}
                        className="w-20 bg-slate-50 border border-transparent hover:border-slate-100 rounded-lg p-1.5 text-center font-bold text-slate-700"
                        min="0"
                      />
                    </td>

                    <td className="py-3 px-4 text-left font-black text-slate-900 w-28 text-sm">{it.total.toFixed(2)} ج.م</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-12 text-center text-gray-400 flex flex-col items-center justify-center gap-2">
            <FileText size={32} />
            <p className="text-sm">ورقة الفواتير خالية تماماً من المنتجات حالياً.</p>
          </div>
        )}
      </div>

      {/* Financial totals and finalization controls */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start" id="purchase-accounting-footer">
        {/* Left padding space */}
        <div className="lg:col-span-8 bg-white p-5 rounded-2xl border border-gray-100 shadow-sm text-right space-y-1 select-none">
          <h4 className="font-bold text-xs text-gray-400 uppercase tracking-wider">نصائح الأمان والحسابات</h4>
          <p className="text-[11px] text-gray-500 leading-relaxed">
            عند حفظ فاتورة توريد جديدة، ستقوم المنظومة الآمنة برفع كمية المخزون لهذه المنتجات تلقائيًا. في حالة وجود باركود مكرر، سيتم تعديل سعر الشراء والبيع والكمية الحالية للصنف دون تكراره، أما إذا كان الباركود مسجل للمرة الأولى فلن تضطر للذهاب لصفحة الأصناف وسيتم إنشاؤه مسبقاً.
          </p>
        </div>

        {/* Totals panel */}
        <div className="lg:col-span-4 bg-white p-5 rounded-2xl border border-gray-100 shadow-sm space-y-4" id="purchase-billing-card">
          <div className="space-y-2 text-xs">
            <div className="flex justify-between items-center">
              <span className="text-gray-500">الإجمالي الجزئي للمشتريات</span>
              <span className="font-bold text-gray-800">{subtotal.toFixed(2)} ج.م</span>
            </div>

            <div className="flex justify-between items-center text-xs">
              <span className="text-gray-500 flex items-center gap-1">
                <span>الضريبة المُضافة</span>
                <input
                  id="purchase-tax-input"
                  type="number"
                  value={taxRate}
                  onChange={(e) => setTaxRate(Number(e.target.value))}
                  className="w-10 bg-slate-50 border border-slate-200 rounded text-center text-[10px] font-bold py-0.5"
                  min="0"
                />
                <span>%</span>
              </span>
              <span className="font-bold text-gray-800">{taxAmount.toFixed(2)} ج.م</span>
            </div>

            <div className="flex justify-between items-center text-xs">
              <span className="text-gray-500 flex items-center gap-1">
                <span>خصم مستقطع</span>
                <input
                  id="purchase-discount-input"
                  type="number"
                  value={discount}
                  onChange={(e) => setDiscount(Number(e.target.value))}
                  className="w-16 bg-slate-50 border border-slate-200 rounded text-center font-bold text-xs py-0.5"
                  min="0"
                />
                <span>ج.م</span>
              </span>
              <span className="font-bold text-red-500">-{discount.toFixed(2)} ج.م</span>
            </div>

            <div className="border-t border-slate-200 pt-2 flex justify-between items-center font-extrabold text-sm text-slate-900">
              <span>الصافي الكلي المطلوب</span>
              <span>{total.toFixed(2)} ج.م</span>
            </div>

            <div className="border-t border-slate-200 pt-2 grid grid-cols-2 gap-2 text-[10px]">
              <div>
                <label className="block text-gray-400 mb-0.5">المدفوع للمورد</label>
                <input
                  id="purchase-paid-input"
                  type="number"
                  value={paid}
                  onChange={(e) => setPaid(Number(e.target.value))}
                  className="w-full bg-slate-100 border border-slate-200 rounded-lg p-1.5 text-center font-extrabold text-xs text-rose-700"
                  min="0"
                />
              </div>
              <div>
                <label className="block text-gray-500 mb-0.5">الباقي كحساب آجل</label>
                <div className="w-full bg-red-50 text-red-600 rounded-lg p-1.5 text-center font-extrabold text-xs">
                  {remaining.toFixed(2)} ج.م
                </div>
              </div>
            </div>
          </div>

          <button
            id="btn-confirm-purchase-invoice"
            onClick={handleSubmit}
            disabled={loading || items.length === 0}
            className="w-full bg-slate-950 hover:bg-black text-white font-black py-3 px-4 rounded-xl text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-xs"
          >
            <CreditCard size={15} />
            <span>تسجيل وحفظ الفاتورة آلياً</span>
          </button>
        </div>
      </div>

      {/* Styled 80mm Printable receipt pop-up dialog */}
      {showPrintModal && printData && (
        <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs flex justify-center items-center p-4 z-50 overflow-y-auto no-print">
          <div className="bg-white rounded-3xl p-6 w-full max-w-sm border border-slate-100 shadow-2xl relative">
            <button
              id="btn-close-print-modal"
              onClick={() => {
                setShowPrintModal(false);
                setPrintData(null);
                setImageSavedStatus("");
              }}
              className="absolute top-4 left-4 p-2 bg-slate-50 hover:bg-slate-100 rounded-lg text-gray-400 hover:text-gray-600 transition-all cursor-pointer"
            >
              <X size={16} />
            </button>

            <h3 className="text-sm font-extrabold text-slate-900 text-center mb-1">فاتورة توريد ومشتريات</h3>
            <p className="text-[10px] text-gray-400 text-center mb-4 font-sans font-semibold">تجرى طباعة وتصدير صورة حية للفاتورة بالخلفية</p>

            {/* Receipt container simulation - forced width and styled beautifully */}
            <div
              id="thermal-receipt-printable-area"
              className="border border-dashed border-gray-300 bg-white p-4 mx-auto font-mono text-slate-900 space-y-3 printable-receipt text-right"
              style={{ direction: "rtl", width: "80mm", minWidth: "80mm", maxWidth: "80mm" }}
            >
              <div className="text-center space-y-0.5">
                <h4 className="font-extrabold text-xs">{printData.marketName || "سوبرماركت المدينة"}</h4>
                <p className="text-[9px] text-gray-500">هاتف: {printData.marketPhone || "غير مسجل"} - سجل مشتريات مبسط</p>
                <div className="border-b border-dashed border-gray-300 my-1"></div>
                <p className="text-[9px] text-gray-400 font-bold">فاتورة توريد بضاعة</p>
              </div>

              <div className="space-y-0.5 text-[9px] leading-relaxed">
                <p><span className="font-bold">رقم الفاتورة:</span> {printData.invoice_number}</p>
                <p><span className="font-bold">اليوم والتاريخ:</span> {printData.arabicDateStr || printData.date}</p>
                <p><span className="font-bold">المورد:</span> {printData.supplier_name}</p>
                <p><span className="font-bold">المستلم:</span> {printData.cashier}</p>
                <p><span className="font-bold">طريقة التمويل:</span> {printData.payment_source === "main_safe" ? "الخزنة الرئيسية لشركتنا" : "درج الكاشير المباشر"}</p>
              </div>

              {/* Invoice table header */}
              <div className="border-t border-dashed border-gray-300 pt-1.5">
                <div className="flex justify-between font-bold text-[9px] pb-1 border-b border-dashed border-gray-200">
                  <span className="w-1/2 text-right">الصنف/الكمية</span>
                  <span className="w-1/4 text-center">سعر الشراء</span>
                  <span className="w-1/4 text-left">الإجمالي</span>
                </div>
                {/* List items */}
                <div className="divide-y divide-dashed divide-gray-100 py-1 text-[9px] space-y-0.5">
                  {printData.items.map((it: any, index: number) => (
                    <div key={index} className="flex justify-between py-0.5">
                      <span className="w-1/2 text-right truncate">
                        {it.name || "صنف مجهول"} <br />
                        <span className="text-gray-400 text-[8px]">({it.quantity} {it.unit})</span>
                      </span>
                      <span className="w-1/4 text-center">{(it.purchase_price || 0).toFixed(1)}</span>
                      <span className="w-1/4 text-left">{(it.total || 0).toFixed(2)}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Total calculations */}
              <div className="border-t border-dashed border-gray-300 pt-1.5 space-y-0.5 text-[9px]">
                <div className="flex justify-between">
                  <span>الإجمالي الجزئي</span>
                  <span>{printData.subtotal.toFixed(2)} ج.م</span>
                </div>
                {printData.tax > 0 && (
                  <div className="flex justify-between">
                    <span>الضريبة المُضافة</span>
                    <span>{printData.tax.toFixed(2)} ج.م</span>
                  </div>
                )}
                {printData.discount > 0 && (
                  <div className="flex justify-between text-red-600">
                    <span>خصم مستقطع</span>
                    <span>-{printData.discount.toFixed(2)} ج.م</span>
                  </div>
                )}
                <div className="flex justify-between font-extrabold text-[11px] border-t border-dashed border-gray-200 pt-1">
                  <span>الصافي المطلوب</span>
                  <span>{printData.total.toFixed(2)} ج.م</span>
                </div>
                <div className="flex justify-between text-[8px] text-gray-500">
                  <span>المدفوع نقداً للمورد</span>
                  <span>{printData.paid.toFixed(2)} ج.م</span>
                </div>
                {printData.remaining > 0 && (
                  <div className="flex justify-between font-bold text-red-600 text-[9px]">
                    <span>المبلغ الآجل المتبقي</span>
                    <span>{printData.remaining.toFixed(2)} ج.م</span>
                  </div>
                )}
              </div>

              <div className="text-center pt-2.5 border-t border-dashed border-gray-300 text-[8px] text-gray-400">
                <p>مراجعة التوريد صحيحة - مستند مخازن معتمد</p>
                <p>صُمم بواسطة Supermarket POS</p>
              </div>
            </div>

            {/* Automation image-save status alert */}
            {imageSavedStatus && (
              <div className="mt-4 p-2.5 bg-slate-50 border border-slate-100 rounded-xl text-[10px] text-center font-sans font-bold text-slate-700 leading-normal mb-1">
                {imageSavedStatus}
              </div>
            )}

            {/* Print trigger button */}
            <div className="mt-4 flex gap-2">
              <button
                id="btn-execute-print"
                onClick={handleManualPrint}
                className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-900 border font-extrabold py-2.5 px-4 rounded-xl text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Printer size={14} />
                <span>طباعة يدوية</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
