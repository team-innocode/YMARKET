import React, { useState, useEffect, useRef } from "react";
import {
  ShoppingCart,
  Search,
  Plus,
  Trash2,
  Printer,
  Tag,
  Percent,
  Calculator,
  User,
  Barcode,
  CornerDownLeft,
  X,
  CreditCard,
  Coins,
  DollarSign,
  Monitor
} from "lucide-react";
import { Item, InvoiceItem, User as LoggedUser } from "../types";

interface SalesInvoiceProps {
  currentUser: LoggedUser | null;
}

export default function SalesInvoice({ currentUser }: SalesInvoiceProps) {
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [date, setDate] = useState("");
  const [customerName, setCustomerName] = useState("عميل نقدي افتراضي");
  const [saleType, setSaleType] = useState<"retail" | "wholesale">("retail");
  const [paymentSource, setPaymentSource] = useState<"cash_register" | "main_safe">("cash_register");

  // Local Persistent Settings
  const [marketName, setMarketName] = useState(() => localStorage.getItem("supermarket_market_name") || "سوبرماركت المدينة المضيئة");
  const [marketPhone, setMarketPhone] = useState(() => localStorage.getItem("supermarket_market_phone") || "01099887766");
  const [taxRate, setTaxRate] = useState(() => Number(localStorage.getItem("supermarket_tax_rate") ?? "14"));
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "instapay" | "visa" | "vodafone">("cash");

  // Image Saving indicators
  const [isSavingImage, setIsSavingImage] = useState(false);
  const [imageSavedStatus, setImageSavedStatus] = useState("");

  // Search
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<Item[]>([]);
  
  // Cart
  const [cart, setCart] = useState<InvoiceItem[]>([]);
  
  // Calculations
  const [discount, setDiscount] = useState(0);
  const [paid, setPaid] = useState(0);

  // States
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [printedInvoiceId, setPrintedInvoiceId] = useState<any>(null);
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [printData, setPrintData] = useState<any>(null);

  const barcodeInputRef = useRef<HTMLInputElement>(null);

  // Auto-generate invoice number and set date
  const generateInvoiceProps = () => {
    const d = new Date();
    const formattedDate = d.toISOString().split("T")[0];
    setDate(formattedDate);

    // Random unique invoice number for beauty
    const randNum = Math.floor(100000 + Math.random() * 900000);
    setInvoiceNumber(`SINV-${randNum}`);
  };

  useEffect(() => {
    generateInvoiceProps();
    if (barcodeInputRef.current) {
      barcodeInputRef.current.focus();
    }
  }, []);

  // Handle Search Input Change
  useEffect(() => {
    const searchItems = async () => {
      if (!searchQuery) {
        setSearchResults([]);
        return;
      }
      try {
        const response = await fetch(`/api/items/search?query=${encodeURIComponent(searchQuery)}`);
        if (response.ok) {
          const data = await response.json();
          setSearchResults(data);

          // If barcode matches exactly, add it instantly to cart and clear search
          const exactMatch = data.find((i: Item) => i.barcode === searchQuery);
          if (exactMatch) {
            addToCart(exactMatch);
            setSearchQuery("");
            setSearchResults([]);
          }
        }
      } catch (err) {
        console.error("خطأ أثناء البحث المتزامن", err);
      }
    };

    const timer = setTimeout(searchItems, 200);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Key shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F2") {
        e.preventDefault();
        if (barcodeInputRef.current) {
          barcodeInputRef.current.focus();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const addToCart = (product: Item) => {
    setError("");
    const existingIndex = cart.findIndex((i) => i.barcode === product.barcode);
    const selectedPrice = saleType === "retail" ? product.retail_price : product.wholesale_price;

    if (product.quantity <= 0) {
      setError("تنبيه: لا يتوفر مخزون كافٍ لهذا المنتج في المستودع حاليًا.");
    }

    if (existingIndex > -1) {
      const updatedCart = [...cart];
      const newQty = updatedCart[existingIndex].quantity + 1;
      
      if (newQty > product.quantity) {
        setError(`تنبيه: الكمية المطلوبة تتجاوز المتاح في الرفوف (${product.quantity})`);
      }

      updatedCart[existingIndex].quantity = newQty;
      updatedCart[existingIndex].total = newQty * updatedCart[existingIndex].price;
      setCart(updatedCart);
    } else {
      const newItem: InvoiceItem = {
        barcode: product.barcode,
        name: product.name,
        quantity: 1,
        unit: product.unit,
        price: selectedPrice,
        cost_price: product.purchase_price,
        total: selectedPrice
      };
      setCart([...cart, newItem]);
    }

    if (barcodeInputRef.current) {
      barcodeInputRef.current.focus();
    }
  };

  const updateCartQty = (barcode: string, qtyStr: string) => {
    const qty = parseInt(qtyStr) || 0;
    if (qty < 1) return;

    const updated = cart.map((item) => {
      if (item.barcode === barcode) {
        return {
          ...item,
          quantity: qty,
          total: qty * item.price
        };
      }
      return item;
    });
    setCart(updated);
  };

  const updateCartPrice = (barcode: string, priceStr: string) => {
    const price = parseFloat(priceStr) || 0;
    const updated = cart.map((item) => {
      if (item.barcode === barcode) {
        return {
          ...item,
          price: price,
          total: item.quantity * price
        };
      }
      return item;
    });
    setCart(updated);
  };

  const removeFromCart = (barcode: string) => {
    setCart(cart.filter((i) => i.barcode !== barcode));
  };

  // Cart totals math
  const subtotal = cart.reduce((add, item) => add + item.total, 0);
  const taxAmount = (subtotal * taxRate) / 100;
  const total = subtotal + taxAmount - discount;
  const remaining = Math.max(0, total - paid);

  // Sync paid amount auto value
  useEffect(() => {
    setPaid(total);
  }, [total]);

  // Recalculate price tier if retail/wholesale flips
  useEffect(() => {
    const adjustCartPrices = async () => {
      const response = await fetch("/api/items");
      if (response.ok) {
        const dbItems: Item[] = await response.json();
        const updatedCart = cart.map((cartItem) => {
          const matched = dbItems.find((p) => p.barcode === cartItem.barcode);
          if (matched) {
            const chosenPrice = saleType === "retail" ? matched.retail_price : matched.wholesale_price;
            return {
              ...cartItem,
              price: chosenPrice,
              total: cartItem.quantity * chosenPrice
            };
          }
          return cartItem;
        });
        setCart(updatedCart);
      }
    };
    if (cart.length > 0) {
      adjustCartPrices();
    }
  }, [saleType]);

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

  const handleSubmitInvoice = async () => {
    setError("");
    setSuccess("");

    if (cart.length === 0) {
      setError("الرجاء إضافة صنف واحد على الأقل للفاتورة الحالية.");
      return;
    }

    // Capture precise day/time details in Arabic for display on invoice image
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

    const payload = {
      invoice_number: invoiceNumber,
      date,
      customer_name: customerName,
      payment_source: paymentSource,
      sale_type: saleType,
      subtotal,
      tax: taxAmount,
      discount,
      total,
      paid,
      remaining,
      items: cart,
      created_by: currentUser?.name || "الكاشير",
      payment_method: paymentMethod
    };

    setLoading(true);
    try {
      const response = await fetch("/api/sales", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      const result = await response.json();
      if (response.ok && result.success) {
        setSuccess("تم توريد وحفظ فاتورة المبيعات بنجاح، وخصم البضائع من المخزون.");
        setPrintData({
          invoice_number: invoiceNumber,
          date,
          arabicDateStr,
          customer_name: customerName,
          payment_source: paymentSource,
          payment_method: paymentMethod,
          sale_type: saleType,
          subtotal,
          tax: taxAmount,
          discount,
          total,
          paid,
          remaining,
          items: cart,
          cashier: currentUser?.name || "كاشير الكشك",
          marketName,
          marketPhone
        });
        setPrintedInvoiceId(result.invoice_id);
        setShowPrintModal(true);

        // Reset cashier screen
        setCart([]);
        setDiscount(0);
        generateInvoiceProps();
      } else {
        setError(result.error || "حدث خطأ غير متوقع أثناء الحفظ.");
      }
    } catch (err) {
      setError("خطأ اتصال في شبكة الخادم المحلي.");
    } finally {
      setLoading(false);
    }
  };

  const handleManualPrint = () => {
    window.print();
  };

  return (
    <div className="flex-1 flex flex-col font-sans select-none overflow-hidden h-full" id="cashier-root-container" style={{ direction: "rtl" }}>
      {/* Top Meta Details bar */}
      <div className="bg-white p-4 border-b border-gray-100 flex flex-col sm:flex-row justify-between items-center gap-4 shrink-0" id="cashier-meta-bar">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-slate-950 text-white flex items-center justify-center">
            <ShoppingCart size={20} />
          </div>
          <div className="text-right">
            <h2 className="text-sm font-black text-gray-800">نقطة البيع السريعة (POS)</h2>
            <p className="text-[10px] text-gray-400">واجهة مبيعات الكاشير والمحاسبة الذاتية الحرارية</p>
          </div>
        </div>

        {/* Form parameters */}
        <div className="flex flex-wrap items-center gap-3" id="cashier-shortcut-controls">
          {/* Invoice Number */}
          <div className="bg-slate-50 border border-slate-100 rounded-xl px-3 py-1.5 text-center">
            <p className="text-[9px] font-bold text-gray-400">رقم الفاتورة</p>
            <p className="text-xs font-mono font-bold text-slate-800">{invoiceNumber}</p>
          </div>

          {/* Type Retail / Wholesale */}
          <div className="flex bg-slate-100 p-1 rounded-xl">
            <button
              id="btn-sale-retail"
              onClick={() => setSaleType("retail")}
              className={`px-3 py-1 text-xs font-bold rounded-lg transition-all ${saleType === "retail" ? "bg-white text-slate-900 shadow-xs" : "text-gray-400"}`}
            >
              قطاعي
            </button>
            <button
              id="btn-sale-wholesale"
              onClick={() => setSaleType("wholesale")}
              className={`px-3 py-1 text-xs font-bold rounded-lg transition-all ${saleType === "wholesale" ? "bg-white text-slate-900 shadow-xs" : "text-gray-400"}`}
            >
              جملة
            </button>
          </div>

          {/* Money Source selection */}
          <div className="relative">
            <select
              id="select-payment-source"
              value={paymentSource}
              onChange={(e: any) => setPaymentSource(e.target.value)}
              className="bg-slate-50 border border-slate-100 rounded-xl px-3 py-2 text-right text-xs"
            >
              <option value="cash_register">درج الكاشير</option>
              <option value="main_safe">الخزنة الرئيسية</option>
            </select>
          </div>
        </div>
      </div>

      {/* Main Two-Column POS workspace */}
      <div className="flex-1 flex flex-col lg:flex-row h-full overflow-hidden" id="cashier-workspace-grid">
        {/* Left Column - Product scanning / adding & list (70% wider) */}
        <div className="flex-1 flex flex-col bg-slate-50 p-4 overflow-hidden" id="cashier-left-main">
          {error && (
            <div className="bg-red-50 border-r-4 border-red-500 p-3 rounded-xl text-red-700 text-xs text-right mb-3 flex items-center gap-2">
              <X size={14} className="cursor-pointer" onClick={() => setError("")} />
              <p className="font-semibold">{error}</p>
            </div>
          )}

          {success && (
            <div className="bg-slate-950 border-r-4 border-slate-700 p-4 rounded-xl text-white text-xs text-right mb-3 shadow-md shadow-slate-950/10">
              <p className="font-semibold">{success}</p>
            </div>
          )}

          {/* Barcode / Name Fast input scanning */}
          <div className="flex gap-2.5 mb-4 shrink-0 relative" id="cashier-search-panel">
            <div className="flex-1 relative">
              <input
                id="cashier-product-search-bar"
                ref={barcodeInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="امسح باركود الصنف بـ Scanner أو اكتب اسمه للبحث السريع... (اضغط F2 للتركيز)"
                className="w-full bg-white border border-slate-200 rounded-2xl py-3 pr-11 pl-4 text-right text-xs text-gray-700 focus:outline-none focus:ring-2 focus:ring-slate-950/20 focus:border-slate-950 shadow-xs"
              />
              <div className="absolute inset-y-0 right-0 pr-4 flex items-center pointer-events-none text-slate-950">
                <Barcode size={20} className="animate-pulse" />
              </div>

              {/* Instant Search Results Dropdown overlay */}
              {searchResults.length > 0 && (
                <div className="absolute top-full left-0 right-0 bg-white rounded-2xl border border-gray-100 shadow-xl mt-1.5 overflow-hidden z-20 max-h-60 overflow-y-auto">
                  {searchResults.map((prod) => (
                    <div
                      key={prod.id}
                      onClick={() => {
                        addToCart(prod);
                        setSearchQuery("");
                        setSearchResults([]);
                      }}
                      className="flex justify-between items-center p-3 hover:bg-slate-50 cursor-pointer border-b border-slate-50 last:border-b-0"
                    >
                      <div className="text-right">
                        <p className="text-xs font-bold text-gray-800">{prod.name}</p>
                        <p className="text-[10px] text-gray-400 font-mono">الباركود: {prod.barcode}</p>
                      </div>
                      <div className="text-left font-bold text-xs text-slate-950">
                        {saleType === "retail" ? prod.retail_price.toFixed(2) : prod.wholesale_price.toFixed(2)} ج.م
                        <span className="text-[10px] text-gray-400 font-normal mr-1.5">({prod.quantity} {prod.unit} متوفر)</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Current cart item list */}
          <div className="flex-1 bg-white rounded-3xl border border-gray-100 shadow-xs overflow-hidden flex flex-col" id="cashier-cart-box">
            <div className="bg-slate-50/50 p-3 border-b border-gray-100 flex text-gray-500 text-[10px] font-bold shrink-0">
              <span className="w-12 text-center">إزالة</span>
              <span className="flex-1 text-right">اسم المادة</span>
              <span className="w-20 text-center">سعر البيع</span>
              <span className="w-24 text-center">الكمية</span>
              <span className="w-24 text-left px-2">الإجمالي</span>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-gray-100" id="cashier-cart-items">
              {cart.length > 0 ? (
                cart.map((item, index) => (
                  <div key={index} className="p-3 flex items-center text-xs hover:bg-slate-50/20">
                    <div className="w-12 text-center">
                      <button
                        id={`btn-remove-from-cart-${item.barcode}`}
                        onClick={() => removeFromCart(item.barcode)}
                        className="text-red-500 hover:text-red-700 p-1 rounded-lg hover:bg-red-50 cursor-pointer"
                        title="حذف"
                      >
                        <Trash2 size={14} className="mx-auto" />
                      </button>
                    </div>

                    <div className="flex-1 text-right">
                      <p className="font-extrabold text-gray-800 leading-relaxed text-[13px]">{item.name}</p>
                      <p className="text-[10px] text-gray-400 font-mono">الباركود: {item.barcode}</p>
                    </div>

                    {/* Adjustable pricing */}
                    <div className="w-20 text-center">
                      <input
                        id={`cart-price-${item.barcode}`}
                        type="number"
                        step="0.01"
                        value={item.price}
                        onChange={(e) => updateCartPrice(item.barcode, e.target.value)}
                        className="w-16 bg-slate-50 hover:bg-slate-100 border border-transparent hover:border-slate-200 rounded-lg p-1 text-center font-bold text-xs"
                      />
                    </div>

                    <div className="w-24 text-center flex items-center justify-center gap-1.5">
                      <input
                        id={`cart-qty-${item.barcode}`}
                        type="number"
                        value={item.quantity}
                        onChange={(e) => updateCartQty(item.barcode, e.target.value)}
                        className="w-14 bg-slate-100 border border-slate-200 rounded-lg py-1.5 text-center font-extrabold text-sm text-slate-900"
                        min="1"
                      />
                      <span className="text-[10px] text-gray-400 font-semibold">{item.unit}</span>
                    </div>

                    <div className="w-24 text-left font-black text-slate-900 px-2 text-sm">{item.total.toFixed(2)} ج.م</div>
                  </div>
                ))
              ) : (
                <div className="h-full flex flex-col items-center justify-center text-gray-400 text-center p-8 gap-3">
                  <div className="w-16 h-16 rounded-2xl bg-slate-50 flex items-center justify-center text-gray-300">
                    <ShoppingCart size={32} />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-bold">درج الكاشير فارغ</p>
                    <p className="text-[11px]">مرر الباركود أو اكتب اسم المنتج لإدراجه بالفاتورة فورًا</p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Column - Billing controls, discounts, tax fields (30% wider) */}
        <div className="w-full lg:w-96 bg-white border-r border-gray-100 p-5 flex flex-col justify-between overflow-y-auto shrink-0" id="cashier-right-sidebar">
          {/* Header Customer info */}
          <div className="space-y-4">
            <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider text-right">معلومات الفواتير والحسابات</h3>
            
            <div className="space-y-3">
              {/* Supermarket configuration (Dynamic Settings) */}
              <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-100 space-y-2" id="market-general-settings">
                <p className="text-[10px] font-black text-slate-800 border-b pb-1 flex justify-between">
                  <span>إعدادات السوبر ماركت والضريبة</span>
                  <span className="text-[8px] text-gray-400 font-normal">تتحفظ محلياً</span>
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[8px] font-bold text-gray-400 mb-0.5">اسم المتجر</label>
                    <input
                      type="text"
                      value={marketName}
                      onChange={(e) => {
                        setMarketName(e.target.value);
                        localStorage.setItem("supermarket_market_name", e.target.value);
                      }}
                      className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1 text-[10px] font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[8px] font-bold text-gray-400 mb-0.5">الهاتف</label>
                    <input
                      type="text"
                      value={marketPhone}
                      onChange={(e) => {
                        setMarketPhone(e.target.value);
                        localStorage.setItem("supermarket_market_phone", e.target.value);
                      }}
                      className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1 text-[10px] font-bold font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* Customer Name input */}
              <div>
                <label className="block text-[10px] font-bold text-gray-400 mb-1">اسم العميل</label>
                <div className="relative">
                  <input
                    id="sales-customer-name"
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="افتراضي: عميل نقدي افتراضي"
                    className="w-full bg-slate-50 border border-slate-100 rounded-xl px-3 py-2 text-right text-xs text-gray-700"
                  />
                  <div className="absolute inset-y-0 left-3 flex items-center pointer-events-none text-gray-400">
                    <User size={12} />
                  </div>
                </div>
              </div>

              {/* Date selection - restricted to Admin role only */}
              <div>
                <label className="block text-[10px] font-bold text-gray-400 mb-1">تاريخ الفاتورة</label>
                <input
                  id="sales-invoice-date"
                  type="date"
                  value={date}
                  disabled={currentUser?.role !== "admin"}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-100 rounded-xl px-3 py-2 text-right text-xs disabled:opacity-60 disabled:cursor-not-allowed"
                />
                {currentUser?.role !== "admin" && (
                  <span className="text-[8px] text-gray-400 block mt-1">يُشترط صلاحية "مدير النظام" لتعديل تاريخ الفاتورة.</span>
                )}
              </div>

              {/* Payment Method Selector */}
              <div>
                <label className="block text-[10px] font-bold text-gray-400 mb-1">طريقة دفع الفاتورة</label>
                <select
                  id="sales-invoice-payment-method"
                  value={paymentMethod}
                  onChange={(e: any) => setPaymentMethod(e.target.value)}
                  className="w-full bg-indigo-50/50 border border-indigo-100 text-indigo-950 rounded-xl px-3 py-2 text-right text-xs font-black cursor-pointer"
                >
                  <option value="cash">💵 نقداً (كاش للدرج)</option>
                  <option value="instapay">⚡ انستاباي (Instapay)</option>
                  <option value="visa">💳 بطاقة فيزا / ماستر كارد</option>
                  <option value="vodafone">📱 فودافون كاش</option>
                </select>
              </div>
            </div>

            {/* Accounting calculations box */}
            <div className="bg-slate-50 p-4 rounded-3xl space-y-3 mt-4" id="billing-calculations-stats">
              <div className="flex justify-between items-center text-xs border-b pb-1.5 border-dashed border-gray-100">
                <span className="text-gray-500">الإجمالي الجزئي</span>
                <span className="font-bold text-gray-800">{subtotal.toFixed(2)} ج.م</span>
              </div>

              <div className="flex justify-between items-center text-xs">
                <span className="text-gray-500 flex items-center gap-1">
                  <span>الضريبة من الإعدادات</span>
                  <input
                    id="sales-invoice-tax-rate"
                    type="number"
                    value={taxRate}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setTaxRate(val);
                      localStorage.setItem("supermarket_tax_rate", String(val));
                    }}
                    className="w-10 bg-white border border-slate-200 rounded px-1 py-0.5 text-center font-bold text-[10px]"
                    min="0"
                  />
                  <span>%</span>
                </span>
                <span className="font-bold text-gray-800">{taxAmount.toFixed(2)} ج.م</span>
              </div>

              <div className="flex justify-between items-center text-xs pb-1.5 border-b border-dashed border-gray-100">
                <span className="text-gray-500 flex items-center gap-1">
                  <span>الخصم الكاش</span>
                  <input
                    id="sales-invoice-discount"
                    type="number"
                    value={discount}
                    onChange={(e) => setDiscount(Number(e.target.value))}
                    className="w-16 bg-white border border-slate-200 rounded px-1.5 py-0.5 text-center font-bold text-xs"
                    min="0"
                  />
                  <span>ج.م</span>
                </span>
                <span className="font-bold text-red-500">-{discount.toFixed(2)} ج.م</span>
              </div>

              <div className="pt-2 flex justify-between items-center">
                <span className="text-xs font-black text-slate-800">مطلوب من العميل</span>
                <span className="text-xl font-black text-slate-950">{total.toFixed(2)} ج.م</span>
              </div>
            </div>

            {/* Paid & Changes due inputs + Speedy Cashier Buttons */}
            <div className="space-y-3 mt-4" id="checkout-cashier-actions">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-bold text-gray-400 mb-1">المدفوع المستلم</label>
                  <input
                    id="sales-invoice-paid"
                    type="number"
                    value={paid}
                    onChange={(e) => setPaid(Number(e.target.value))}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-center font-black text-sm text-slate-950"
                    min="0"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-gray-400 mb-1">المتبقي المطلوب</label>
                  <div className={`w-full rounded-xl px-3 py-2 text-center font-black text-sm ${remaining > 0 ? "bg-red-50 text-red-600 animate-pulse" : "bg-slate-950 text-white"}`}>
                    {remaining.toFixed(2)} ج.م
                  </div>
                </div>
              </div>

              {/* Cash remainder to return helper (الباقي للعميل) */}
              {paid > total && (
                <div className="bg-emerald-50 text-emerald-800 border-2 border-dashed border-emerald-200 p-3 rounded-xl flex justify-between items-center text-[10px] font-bold">
                  <span>💵 فكة العميل المستحقة للرد:</span>
                  <span className="text-xs font-extrabold text-emerald-900 bg-emerald-100 rounded px-2 py-0.5 font-mono">
                    {(paid - total).toFixed(2)} ج.م
                  </span>
                </div>
              )}

              {/* Speedy payment calculator shortcuts */}
              <div className="space-y-1 bg-slate-50/50 p-2.5 rounded-2xl border border-dashed border-slate-100">
                <p className="text-[8px] font-black text-gray-400">تسهيل الدفع السريع للكاشير:</p>
                <div className="grid grid-cols-4 gap-1">
                  <button
                    type="button"
                    onClick={() => setPaid(total)}
                    className="bg-slate-900 hover:bg-slate-800 text-white font-extrabold py-1.5 px-0.5 text-[9px] rounded-lg transition-all cursor-pointer"
                  >
                    بالظبط
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaid(50)}
                    className="bg-white hover:bg-slate-50 text-slate-800 border font-extrabold py-1.5 px-0.5 text-[9px] rounded-lg transition-all cursor-pointer"
                  >
                    ٥٠ ج
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaid(100)}
                    className="bg-white hover:bg-slate-50 text-slate-800 border font-extrabold py-1.5 px-0.5 text-[9px] rounded-lg transition-all cursor-pointer"
                  >
                    ١٠٠ ج
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaid(200)}
                    className="bg-white hover:bg-slate-50 text-slate-800 border font-extrabold py-1.5 px-0.5 text-[9px] rounded-lg transition-all cursor-pointer"
                  >
                    ٢٠٠ ج
                  </button>
                </div>
                <div className="grid grid-cols-4 gap-1 pt-1 border-t border-slate-200/50 mt-1">
                  <button
                    type="button"
                    onClick={() => setPaid((p) => p + 10)}
                    className="bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-extrabold py-1.5 px-0.5 text-[9px] rounded-lg transition-all cursor-pointer"
                  >
                    +١٠ ج
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaid((p) => p + 20)}
                    className="bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-extrabold py-1.5 px-0.5 text-[9px] rounded-lg transition-all cursor-pointer"
                  >
                    +٢٠ ج
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaid((p) => p + 50)}
                    className="bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-extrabold py-1.5 px-0.5 text-[9px] rounded-lg transition-all cursor-pointer"
                  >
                    +٥٠ ج
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaid((p) => p + 100)}
                    className="bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-extrabold py-1.5 px-0.5 text-[9px] rounded-lg transition-all cursor-pointer"
                  >
                    +١٠٠ ج
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Checkout trigger */}
          <div className="mt-8 space-y-3">
            <button
              id="btn-confirm-checkout"
              onClick={handleSubmitInvoice}
              disabled={loading || cart.length === 0}
              className="w-full bg-slate-950 hover:bg-black text-white font-extrabold py-4 px-6 rounded-2xl shadow-lg shadow-slate-950/10 transition-all duration-200 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 text-sm"
            >
              <CreditCard size={18} />
              <span>حفظ الفاتورة وتفجير الدرج</span>
            </button>
          </div>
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
              }}
              className="absolute top-4 left-4 p-2 bg-slate-50 hover:bg-slate-100 rounded-lg text-gray-400 hover:text-gray-600 transition-all cursor-pointer"
            >
              <X size={16} />
            </button>

            <h3 className="text-sm font-extrabold text-slate-900 text-center mb-1">فاتورة مبيعات جديدة</h3>
            <p className="text-[10px] text-gray-400 text-center mb-4 font-sans font-semibold">تجرى طباعة وتصدير صورة حية للفاتورة بالخلفية</p>

            {/* Receipt container simulation - forced width and styled beautifully */}
            <div
              id="thermal-receipt-printable-area"
              className="border border-dashed border-gray-300 bg-white p-4 mx-auto font-mono text-slate-900 space-y-3 printable-receipt text-right"
              style={{ direction: "rtl", width: "80mm", minWidth: "80mm", maxWidth: "80mm" }}
            >
              <div className="text-center space-y-0.5">
                <h4 className="font-extrabold text-xs">{printData.marketName || "سوبرماركت المدينة"}</h4>
                <p className="text-[9px] text-gray-500">هاتف: {printData.marketPhone || "غير مسجل"} - سجل تجاري مبسط</p>
                <div className="border-b border-dashed border-gray-300 my-1"></div>
                <p className="text-[9px] text-gray-400 font-bold">فاتورة مبيعات مبسطة</p>
              </div>

              <div className="space-y-0.5 text-[9px] leading-relaxed">
                <p><span className="font-bold">رقم الفاتورة:</span> {printData.invoice_number}</p>
                <p><span className="font-bold">اليوم والتاريخ:</span> {printData.arabicDateStr || printData.date}</p>
                <p><span className="font-bold">العميل:</span> {printData.customer_name}</p>
                <p><span className="font-bold">الكاشير:</span> {printData.cashier}</p>
                <p><span className="font-bold">طريقة الدفع:</span> {
                  printData.payment_method === "cash" ? "نقداً (كاش)" :
                  printData.payment_method === "instapay" ? "انستاباي (Instapay)" :
                  printData.payment_method === "visa" ? "فيزا كارد" :
                  printData.payment_method === "vodafone" ? "فودافون كاش" : "نقداً"
                }</p>
              </div>

              {/* Invoice table header */}
              <div className="border-t border-dashed border-gray-300 pt-1.5">
                <div className="flex justify-between font-bold text-[9px] pb-1 border-b border-dashed border-gray-200">
                  <span className="w-1/2 text-right">المادة/الكمية</span>
                  <span className="w-1/4 text-center">السعر</span>
                  <span className="w-1/4 text-left">الإجمالي</span>
                </div>
                {/* List items */}
                <div className="divide-y divide-dashed divide-gray-100 py-1 text-[9px] space-y-0.5">
                  {printData.items.map((it: any, index: number) => (
                    <div key={index} className="flex justify-between py-0.5">
                      <span className="w-1/2 text-right truncate">
                        {it.name} <br />
                        <span className="text-gray-400 text-[8px]">({it.quantity} {it.unit})</span>
                      </span>
                      <span className="w-1/4 text-center">{it.price.toFixed(1)}</span>
                      <span className="w-1/4 text-left">{it.total.toFixed(2)}</span>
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
                    <span>الضريبة ({taxRate}%)</span>
                    <span>{printData.tax.toFixed(2)} ج.م</span>
                  </div>
                )}
                {printData.discount > 0 && (
                  <div className="flex justify-between text-red-600">
                    <span>خصم نقدي</span>
                    <span>-{printData.discount.toFixed(2)} ج.م</span>
                  </div>
                )}
                <div className="flex justify-between font-extrabold text-[11px] border-t border-dashed border-gray-200 pt-1">
                  <span>الصافي الكلي</span>
                  <span>{printData.total.toFixed(2)} ج.م</span>
                </div>
                <div className="flex justify-between text-[8px] text-gray-500">
                  <span>المدفوع نقداً</span>
                  <span>{printData.paid.toFixed(2)} ج.م</span>
                </div>
                {printData.remaining > 0 ? (
                  <div className="flex justify-between font-bold text-red-600 text-[9px]">
                    <span>المبلغ المتبقي</span>
                    <span>{printData.remaining.toFixed(2)} ج.م</span>
                  </div>
                ) : (
                  printData.paid > printData.total && (
                    <div className="flex justify-between font-black text-emerald-800 text-[9px] bg-emerald-50 px-1 py-0.5 rounded">
                      <span>الباقي للعميل (الفكة):</span>
                      <span>{(printData.paid - printData.total).toFixed(2)} ج.m</span>
                    </div>
                  )
                )}
              </div>

              <div className="text-center pt-2.5 border-t border-dashed border-gray-300 text-[8px] text-gray-400">
                <p>شكراً لزيارتكم، يرجى الاحتفاظ بالفاتورة للاستبدال</p>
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
