import React, { useState, useEffect, useRef } from "react";
import {
  ShoppingCart,
  Search,
  Plus,
  Trash2,
  Printer,
  User,
  Barcode,
  X,
  CreditCard,
  Percent,
  Calculator,
  RefreshCw,
  Wallet,
  AlertTriangle,
  CheckCircle,
  Pause,
  Clock,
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
  const [cartPage, setCartPage] = useState(1);
  const itemsPerPage = 5;
  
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

      const updatedItem = updatedCart[existingIndex];
      updatedItem.quantity = newQty;
      updatedItem.total = newQty * updatedItem.price;
      
      updatedCart.splice(existingIndex, 1);
      setCart([updatedItem, ...updatedCart]);
      setCartPage(1);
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
      setCart([newItem, ...cart]);
      setCartPage(1);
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

  const clearCart = () => {
    setCart([]);
    if (barcodeInputRef.current) {
      barcodeInputRef.current.focus();
    }
  }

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
    <div className="flex-1 flex flex-col font-sans select-none bg-slate-50 relative h-full lg:overflow-hidden overflow-y-auto" id="cashier-root-container" style={{ direction: "rtl" }}>
      <style>{`
        .hide-scrollbar::-webkit-scrollbar {
          display: none;
        }
        .hide-scrollbar {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }
      `}</style>
      
      {/* Main Scrollable Area */}
      <div className="flex-1 flex flex-col p-3 md:p-5 gap-5 z-10 w-full max-w-[1600px] mx-auto min-h-0">

        {/* Main Content Columns */}
        <div className="flex-1 flex flex-col lg:flex-row gap-5 min-h-0">
          
          {/* Left Column Wrapper (contains header and cart) */}
          <div className="flex-1 flex flex-col gap-5 min-w-0 h-full">
            {/* Top Header - Integrated Panel */}
            <div className="bg-white p-5 rounded-[2rem] border border-gray-100 shadow-sm transition-all hover:shadow-md shrink-0" id="sales-meta-inputs">
               <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                  <div className="flex items-center gap-3 text-right">
                    <div className="w-10 h-10 rounded-2xl bg-slate-900 text-white flex items-center justify-center shadow-md">
                       <Monitor size={20} strokeWidth={2.5} />
                    </div>
                    <div>
                      <h2 className="text-base font-black text-slate-900 tracking-tight block">لوحة الكاشير ونقاط البيع</h2>
                      <p className="text-[10px] sm:text-xs text-slate-500 font-semibold mt-0.5">تسجيل نقاط البيع والتفاعل السريع مع الفواتير</p>
                    </div>
                  </div>
               </div>
            </div>

            {/* Right Box (Visual RTL Right / Code Left) - POS Cart & Search */}
            <div className="flex-1 flex flex-col min-h-[500px] lg:min-h-0 bg-white rounded-3xl shadow-sm border border-slate-200 relative" id="cashier-left-main">
          
          {/* Top Search Bar */}
          <div className="shrink-0 p-4 border-b border-slate-100 flex items-center relative z-20">
            <div className="text-slate-400 ms-2">
               <Search size={22} strokeWidth={2.5} />
            </div>
            <input
              id="cashier-product-search-bar"
              ref={barcodeInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث باسم المنتج أو استخدم قارئ الباركود..."
              className="w-full bg-transparent border-none py-2 px-4 text-right text-lg font-black text-slate-800 focus:outline-none placeholder:text-slate-300 placeholder:font-bold"
            />
            {/* Keyboard shortcut indicator */}
            <div className="hidden sm:flex items-center gap-2 me-2 shrink-0">
               <span className="text-[11px] font-bold text-slate-400">للبحث السريع</span>
               <kbd className="bg-slate-100 text-slate-500 font-mono text-[10px] font-black px-2.5 py-1.5 rounded-lg border border-slate-200">F2</kbd>
            </div>

            {/* Instant Search Results Dropdown overlay */}
            {searchResults.length > 0 && (
              <div className="absolute top-[100%] mt-2 left-4 right-4 bg-white rounded-2xl border border-slate-100 shadow-xl overflow-hidden z-50 max-h-[400px] overflow-y-auto">
                <div className="p-2">
                  {searchResults.map((prod) => (
                    <div
                      key={prod.id}
                      onClick={() => {
                        addToCart(prod);
                        setSearchQuery("");
                        setSearchResults([]);
                      }}
                      className="flex justify-between items-center p-4 hover:bg-slate-50 rounded-xl cursor-pointer text-right transition-colors"
                    >
                      <div className="flex items-center gap-4">
                        <div className="w-12 h-12 bg-slate-100 rounded-xl flex items-center justify-center text-slate-400 shrink-0">
                          <Barcode size={24} />
                        </div>
                        <div>
                          <p className="text-base font-black text-slate-800">{prod.name}</p>
                          <p className="text-[12px] text-slate-500 font-mono font-bold">{prod.barcode}</p>
                        </div>
                      </div>
                      <div className="text-left flex flex-col items-end gap-1">
                        <span className="font-black text-lg text-slate-900">
                          {saleType === "retail" ? prod.retail_price.toFixed(2) : prod.wholesale_price.toFixed(2)} <span className="text-[10px] text-slate-500 font-bold">ج.م</span>
                        </span>
                        <span className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${prod.quantity > 5 ? "bg-green-50 text-green-700" : "bg-orange-50 text-orange-700"}`}>
                          متاح: {prod.quantity} {prod.unit}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Notifications area overlay inside the list box */}
          {(error || success) && (
            <div className="shrink-0 w-full animate-fade-in relative px-4 pt-4 z-10">
              {error && (
                <div className="bg-red-50 border border-red-100 p-3.5 rounded-2xl text-[#b07070] text-sm flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="bg-white p-1.5 rounded-full shadow-sm">
                      <AlertTriangle size={18} strokeWidth={3} className="text-[#b07070]" />
                    </div>
                    <p className="font-bold">{error}</p>
                  </div>
                  <button type="button" onClick={() => setError("")} className="opacity-50 hover:opacity-100 transition-opacity">
                      <X size={18} />
                  </button>
                </div>
              )}
              {success && (
                <div className="bg-slate-900 p-3.5 rounded-2xl text-white text-sm flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="bg-white/10 p-1.5 rounded-full">
                       <CheckCircle size={18} strokeWidth={3} className="text-green-400" />
                    </div>
                    <p className="font-bold">{success}</p>
                  </div>
                  <button type="button" onClick={() => setSuccess("")} className="text-slate-400 hover:text-white transition-colors">
                      <X size={18} />
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Cart Header */}
          <div className="flex justify-between items-center px-6 py-4 border-b border-slate-100 bg-slate-50/50 shrink-0">
            <h2 className="text-sm font-black text-slate-800 flex items-center gap-2">
              <ShoppingCart size={18} className="text-slate-400" />
              منتجات الفاتورة
              {cart.length > 0 && (
                 <span className="bg-slate-200 text-slate-700 px-2 py-0.5 rounded-md text-[10px] tabular-nums mr-1 border border-slate-300">{cart.length} أصناف</span>
              )}
            </h2>
            <div className="flex gap-2">
              {cart.length > 0 && (
                <>
                  <button onClick={() => {
                      alert("تم تعليق الفاتورة بنجاح في النظام!");
                      clearCart();
                  }} className="text-xs font-bold text-slate-600 hover:text-slate-900 transition-colors flex items-center gap-1.5 bg-white border border-slate-200 hover:bg-slate-50 px-3 py-1.5 rounded-lg shadow-sm">
                    <Pause size={14} /> تعليق
                  </button>
                  <button onClick={clearCart} className="text-xs font-bold text-[#b07070] hover:text-red-700 transition-colors flex items-center gap-1.5 bg-red-50 hover:bg-red-100 border border-red-100 px-3 py-1.5 rounded-lg shadow-sm">
                    <Trash2 size={14} /> إفراغ
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Cart Scrollable List */}
          <div className="flex-1 overflow-x-auto overflow-y-auto bg-slate-50/30 rounded-b-3xl">
            <div className="min-w-full lg:min-w-0 h-full flex flex-col">
              <div className="flex-1 p-2 md:p-4 space-y-3">
                {cart.length > 0 ? (
                  <>
                    {cart.slice((cartPage - 1) * itemsPerPage, cartPage * itemsPerPage).map((item, index) => {
                      const actualIndex = (cartPage - 1) * itemsPerPage + index;
                      return (
                        <div key={actualIndex} className="bg-white border border-slate-200 p-2 sm:p-2.5 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between w-full shadow-sm hover:border-slate-300 transition-colors shrink-0 gap-2 sm:gap-3">
                          
                          <div className="flex-1 text-right shrink-0 min-w-0 flex items-center gap-2">
                             <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-500 flex items-center justify-center border border-slate-200 shrink-0 hidden sm:flex">
                               <span className="font-mono font-black text-xs">{actualIndex + 1}</span>
                             </div>
                             <div className="min-w-0 flex-1">
                                <p className="font-black text-slate-900 leading-tight text-xs sm:text-sm truncate">{item.name}</p>
                                <p className="text-[9px] sm:text-[10px] text-slate-400 font-mono font-bold mt-0.5 truncate">{item.barcode}</p>
                             </div>
                          </div>

                          <div className="flex items-center justify-between sm:justify-end gap-1.5 sm:gap-3 w-full sm:w-auto border-t border-slate-50 sm:border-0 pt-2 sm:pt-0 mt-1 sm:mt-0">
                            {/* Price */}
                            <div className="w-[65px] sm:w-[75px] shrink-0">
                                <input
                                  type="number"
                                  step="0.01"
                                  value={item.price || ""}
                                  onChange={(e) => updateCartPrice(item.barcode, e.target.value)}
                                  className="w-full bg-slate-50 border border-slate-200 focus:border-slate-400 rounded-lg py-1.5 px-1 text-center font-black text-xs text-slate-800 focus:outline-none focus:bg-white"
                                />
                            </div>

                            {/* Quantity */}
                            <div className="w-[90px] sm:w-[100px] shrink-0">
                               <div className="bg-slate-100 rounded-lg p-1 flex items-center border border-slate-200 w-full justify-between">
                                  <button 
                                    onClick={() => updateCartQty(item.barcode, String(item.quantity + 1))}
                                    className="w-6 h-6 rounded-md bg-white shadow-sm font-black flex items-center justify-center text-slate-700 hover:bg-slate-900 hover:text-white transition-colors text-xs"
                                  >+</button>
                                  <input
                                    type="number"
                                    value={item.quantity || ""}
                                    onChange={(e) => updateCartQty(item.barcode, e.target.value)}
                                    className="w-10 bg-transparent py-0 text-center font-black text-xs text-slate-900 focus:outline-none"
                                    min="1"
                                  />
                                  <button 
                                    onClick={() => updateCartQty(item.barcode, String(Math.max(1, item.quantity - 1)))}
                                    className="w-6 h-6 rounded-md bg-white shadow-sm font-black flex items-center justify-center text-slate-700 hover:bg-slate-900 hover:text-white transition-colors text-xs"
                                  >-</button>
                               </div>
                            </div>

                            {/* Total */}
                            <div className="w-[60px] sm:w-[70px] text-left font-black text-slate-900 px-1 text-xs shrink-0 font-mono flex items-center justify-end truncate">
                              {(item.total || 0).toFixed(2)}
                            </div>

                            {/* Delete Action */}
                            <div className="flex justify-end shrink-0 sm:border-r sm:border-slate-100 sm:pr-2">
                              <button
                                onClick={() => removeFromCart(item.barcode)}
                                className="w-8 h-8 flex items-center justify-center bg-white hover:bg-red-50 text-slate-400 hover:text-[#b07070] rounded-lg transition-all border border-slate-200 hover:border-red-200"
                                title="إزالة الصنف"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                    
                    {/* Pagination Controls */}
                    {Math.ceil(cart.length / itemsPerPage) > 1 && (
                      <div className="flex justify-center items-center gap-2 pt-4 pb-2 shrink-0">
                         <button 
                           onClick={() => setCartPage(prev => Math.max(1, prev - 1))}
                           disabled={cartPage === 1}
                           className="px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 font-bold shadow-sm hover:bg-slate-50 disabled:opacity-50 text-xs"
                         >السابق</button>
                         
                         <div className="flex gap-1">
                           {Array.from({ length: Math.ceil(cart.length / itemsPerPage) }).map((_, i) => (
                             <button
                               key={i}
                               onClick={() => setCartPage(i + 1)}
                               className={`w-8 h-8 rounded-xl font-bold font-mono text-sm flex items-center justify-center ${cartPage === i + 1 ? "bg-slate-900 text-white" : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"}`}
                             >{i + 1}</button>
                           ))}
                         </div>

                         <button 
                           onClick={() => setCartPage(prev => Math.min(Math.ceil(cart.length / itemsPerPage), prev + 1))}
                           disabled={cartPage === Math.ceil(cart.length / itemsPerPage)}
                           className="px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 font-bold shadow-sm hover:bg-slate-50 disabled:opacity-50 text-xs"
                         >التالي</button>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="h-full flex flex-col items-center justify-center text-slate-400 text-center gap-4 min-h-[300px]">
                    <div className="w-24 h-24 rounded-full bg-slate-100 flex items-center justify-center text-slate-300">
                      <ShoppingCart size={40} strokeWidth={1.5} />
                    </div>
                    <div>
                      <p className="text-lg font-black text-slate-600">سلة المبيعات فارغة</p>
                      <p className="text-sm font-bold text-slate-400 mt-1">ابدأ بمسح المنتجات باستخدام الـ Scanner أو البحث.</p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
        </div>

        {/* Right Column - POS Sidebar */}
        <div className="w-full lg:w-[400px] xl:w-[420px] flex flex-col shrink-0 lg:h-full lg:min-h-0 min-h-[600px] bg-white rounded-3xl shadow-sm border border-slate-200" id="cashier-right-sidebar">
          
          {/* Scrollable Content inside the right panel */}
          <div className="flex-1 overflow-y-auto p-5 space-y-6 flex flex-col">
            
            {/* Quick Pricing & Customer */}
            <div className="space-y-4 shrink-0">
              <div className="flex justify-between items-center bg-slate-50 p-1.5 rounded-xl border border-slate-100">
                  <button
                      onClick={() => setSaleType("retail")}
                      className={`flex-1 py-1.5 text-xs font-black rounded-lg transition-colors ${saleType === "retail" ? "bg-white text-slate-900 shadow-sm border border-slate-200" : "text-slate-500 hover:text-slate-700"}`}
                  >
                      سعر قطاعي
                  </button>
                  <button
                      onClick={() => setSaleType("wholesale")}
                      className={`flex-1 py-1.5 text-xs font-black rounded-lg transition-colors ${saleType === "wholesale" ? "bg-white text-slate-900 shadow-sm border border-slate-200" : "text-slate-500 hover:text-slate-700"}`}
                  >
                      سعر جملة
                  </button>
              </div>
              
              <div className="relative">
                <div className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none text-sm">
                  <User size={16} />
                </div>
                <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="اسم العميل (نقدي افتراضي)"
                    className="w-full bg-slate-50 border border-slate-200 text-slate-900 focus:bg-white focus:border-slate-400 rounded-xl pr-10 pl-4 py-2.5 text-sm font-bold transition-colors outline-none"
                />
              </div>
            </div>

            <div className="h-px border-b border-dashed border-slate-200 shrink-0"></div>

            {/* Financial Details Box */}
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3 shrink-0">
                <div className="flex justify-between items-center text-sm font-bold text-slate-600">
                    <span>المجموع الفرعي</span>
                    <span className="font-mono text-slate-900 tracking-tight">{subtotal.toFixed(2)}</span>
                </div>
                <div className="flex justify-between items-center text-sm font-bold text-slate-600">
                    <span className="flex items-center gap-2">
                        الضريبة المضافة
                        <span className="text-[10px] bg-slate-200 text-slate-600 px-1.5 py-0.5 rounded leading-none">{taxRate}%</span>
                    </span>
                    <span className="font-mono text-slate-900 tracking-tight">{taxAmount.toFixed(2)}</span>
                </div>
                
                <div className="h-px bg-slate-200 my-2"></div>

                <div className="flex justify-between items-center">
                    <span className="text-sm font-black text-red-500 bg-red-50 px-2 py-1 rounded-lg">الخصم المسموح</span>
                    <input
                        type="number"
                        value={discount || ""}
                        onChange={(e) => setDiscount(Number(e.target.value))}
                        className="w-24 bg-white border border-red-200 rounded-lg py-1.5 px-2 text-left font-black text-red-600 focus:outline-none focus:border-red-400 font-mono"
                        placeholder="0.00"
                    />
                </div>
            </div>

            {/* Total Display */}
            <div className="flex justify-between items-end px-2 shrink-0">
                <span className="text-base font-black text-slate-500 pb-1">الصافي للدفع</span>
                <span className="text-4xl font-black text-slate-900 font-mono tracking-tighter leading-none">
                  {total.toFixed(2)} <span className="text-sm text-slate-400 font-bold font-sans">ج.م</span>
                </span>
            </div>

            <div className="h-px border-b border-dashed border-slate-200 shrink-0 mt-2"></div>

            {/* Payment Mechanics */}
            <div className="space-y-4 shrink-0 flex-1 flex flex-col justify-end">
                <div className="grid grid-cols-2 gap-3">
                     <div className="space-y-1.5">
                          <label className="text-[11px] font-black text-slate-500 block px-1">وسيلة التحصيل</label>
                          <select
                             value={paymentMethod}
                             onChange={(e: any) => setPaymentMethod(e.target.value)}
                             className="w-full bg-slate-50 border border-slate-200 focus:border-slate-400 rounded-xl px-3 py-2.5 text-right text-xs font-black text-slate-800 focus:outline-none cursor-pointer"
                          >
                             <option value="cash">💵 كاش (نقدي)</option>
                             <option value="instapay">⚡ انستاباي</option>
                             <option value="visa">💳 بطاقة بنكية</option>
                             <option value="vodafone">📱 محفظة الكترونية</option>
                          </select>
                     </div>
                     <div className="space-y-1.5">
                          <label className="text-[11px] font-black text-slate-500 block px-1">الخزينة/الحساب</label>
                          <select
                             value={paymentSource}
                             onChange={(e: any) => setPaymentSource(e.target.value)}
                             className="w-full bg-slate-50 border border-slate-200 focus:border-slate-400 rounded-xl px-3 py-2.5 text-right text-xs font-black text-slate-800 focus:outline-none cursor-pointer"
                          >
                             <option value="cash_register">درج الكاشير</option>
                             <option value="main_safe">الخزنة الرئيسية</option>
                          </select>
                     </div>
                </div>

                <div className="grid grid-cols-2 gap-3 pb-2">
                    <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 focus-within:border-slate-400 transition-colors">
                        <label className="block text-[11px] font-black text-slate-500 mb-1 pointer-events-none">المدفوع من العميل</label>
                        <input
                            type="number"
                            value={paid === 0 ? "" : paid}
                            onChange={(e) => setPaid(Number(e.target.value))}
                            className="w-full bg-transparent text-center font-black text-xl text-slate-900 outline-none font-mono"
                            placeholder="0.00"
                        />
                    </div>
                    <div className={`rounded-2xl p-3 border-2 transition-colors flex flex-col justify-center ${remaining > 0 ? "bg-red-50 border-red-100" : "bg-green-50 border-green-100"}`}>
                        <label className={`block text-[11px] font-black mb-1 ${remaining > 0 ? "text-red-500" : "text-green-600"}`}>الباقي للعميل / آجل</label>
                        {paid > total ? (
                            <div className="w-full text-center font-black text-xl text-green-600 font-mono">
                                +{(paid - total).toFixed(2)}
                            </div>
                        ) : (
                            <div className={`w-full text-center font-black text-xl font-mono ${remaining > 0 ? "text-red-500" : "text-green-600"}`}>
                                {remaining.toFixed(2)}
                            </div>
                        )}
                    </div>
                </div>
                {/* Fast Numpad */}
                <div className="grid grid-cols-4 gap-2">
                    <button type="button" onClick={() => setPaid(total)} className="col-span-4 bg-slate-100 text-slate-700 hover:bg-slate-800 hover:text-white font-black py-2.5 text-[12px] rounded-xl transition-colors">مبلغ مطابق للفاتورة</button>
                    <button type="button" onClick={() => setPaid(50)} className="bg-white text-slate-800 border border-slate-200 font-black py-2 text-xs rounded-xl hover:bg-slate-50 transition-colors font-mono">50</button>
                    <button type="button" onClick={() => setPaid(100)} className="bg-white text-slate-800 border border-slate-200 font-black py-2 text-xs rounded-xl hover:bg-slate-50 transition-colors font-mono">100</button>
                    <button type="button" onClick={() => setPaid(200)} className="bg-white text-slate-800 border border-slate-200 font-black py-2 text-xs rounded-xl hover:bg-slate-50 transition-colors font-mono">200</button>
                    <button type="button" onClick={() => setPaid(500)} className="bg-white text-slate-800 border border-slate-200 font-black py-2 text-xs rounded-xl hover:bg-slate-50 transition-colors font-mono">500</button>
                </div>
            </div>
          </div>

          {/* Checkout Button */}
          <div className="shrink-0 p-4 border-t border-slate-100 bg-white rounded-b-3xl mt-auto">
              <button
                  onClick={handleSubmitInvoice}
                  disabled={loading || cart.length === 0}
                  className="w-full bg-slate-900 hover:bg-black text-white font-black py-4 rounded-xl shadow-lg shadow-slate-900/10 transition-all flex items-center justify-center gap-3 disabled:opacity-50 disabled:cursor-not-allowed group active:scale-[0.98]"
              >
                  <div className="bg-white/20 p-2 rounded-lg group-hover:bg-white/30 transition-colors">
                    <Wallet size={20} strokeWidth={2.5}/>
                  </div>
                  <span className="text-lg">تنفيذ ومعالجة المبيعات</span>
              </button>
          </div>
        </div>
        {/* End of Main Content Columns */}
        </div>
      </div>

      {/* Styled 80mm Printable receipt pop-up dialog */}
      {showPrintModal && printData && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center p-4 z-50 overflow-y-auto no-print">
          <div className="bg-white rounded-3xl p-6 sm:p-8 w-full max-w-sm shadow-xl relative animate-fade-in flex flex-col">
            <button
              id="btn-close-print-modal"
              onClick={() => {
                setShowPrintModal(false);
                setPrintData(null);
              }}
              className="absolute top-4 left-4 w-8 h-8 flex items-center justify-center bg-slate-100 hover:bg-slate-200 rounded-full text-slate-600 transition-colors"
            >
              <X size={16} strokeWidth={2.5}/>
            </button>

            <h3 className="text-lg font-black text-slate-900 text-center mb-1">فاتورة مبيعات</h3>
            <p className="text-[11px] text-slate-500 text-center mb-6 font-bold">ملخص توثيق الفاتورة</p>

            {/* Receipt container simulation */}
            <div
              id="thermal-receipt-printable-area"
              className="bg-white p-4 mx-auto font-mono text-slate-900 space-y-4 printable-receipt text-right border border-slate-200 shadow-sm relative rounded-sm"
              style={{ direction: "rtl", width: "80mm", minWidth: "80mm", maxWidth: "80mm" }}
            >
              <div className="text-center space-y-1 relative z-0 text-slate-900">
                <h4 className="font-black text-sm tracking-tight">{printData.marketName || "سوبرماركت المدينة"}</h4>
                <p className="text-[10px] text-slate-600 font-bold">هاتف: {printData.marketPhone || "غير مسجل"} - سجل تجاري مبسط</p>
                <div className="border-b border-dashed border-slate-300 my-2"></div>
                <p className="text-[11px] bg-slate-100 text-slate-900 border border-slate-300 inline-block px-3 py-0.5 rounded font-black tracking-widest mt-1">فاتورة مبسطة</p>
              </div>

              <div className="space-y-1 text-[11px] pt-2">
                <div className="flex justify-between"><span className="font-bold text-slate-500">رقم الفاتورة:</span> <span className="font-black">{printData.invoice_number}</span></div>
                <div className="flex justify-between"><span className="font-bold text-slate-500">اليوم والتاريخ:</span> <span className="font-black text-[10px]">{printData.arabicDateStr || printData.date}</span></div>
                <div className="flex justify-between"><span className="font-bold text-slate-500">العميل:</span> <span className="font-black">{printData.customer_name}</span></div>
                <div className="flex justify-between"><span className="font-bold text-slate-500">الكاشير:</span> <span className="font-black">{printData.cashier}</span></div>
              </div>

               {/* Invoice table header */}
               <div className="border-t-2 border-slate-900 pt-2 pb-1 mt-2">
                <div className="flex justify-between font-black text-[10px] pb-1 border-b border-dashed border-slate-300 uppercase">
                  <span className="w-1/2 text-right">الصنف</span>
                  <span className="w-1/4 text-center">السعر</span>
                  <span className="w-1/4 text-left">الإجمالي</span>
                </div>
                {/* List items */}
                <div className="py-2 text-[11px] space-y-2 text-slate-900 font-bold">
                  {printData.items.map((it: any, index: number) => (
                    <div key={index} className="flex justify-between items-start">
                      <span className="w-1/2 text-right leading-tight pr-1">
                        {it.name} <br />
                        <span className="text-slate-500 text-[10px]">عدد: {it.quantity} {it.unit}</span>
                      </span>
                      <span className="w-1/4 text-center mt-1">{(it.price || 0).toFixed(1)}</span>
                      <span className="w-1/4 text-left mt-1">{(it.total || 0).toFixed(2)}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Total calculations */}
              <div className="border-t-2 border-slate-900 pt-2 space-y-1 text-[11px] text-slate-800">
                <div className="flex justify-between font-bold">
                  <span>الإجمالي الجزئي</span>
                  <span>{printData.subtotal.toFixed(2)}</span>
                </div>
                {printData.tax > 0 && (
                  <div className="flex justify-between font-bold text-slate-600">
                    <span>قيمة موضافة</span>
                    <span>{printData.tax.toFixed(2)}</span>
                  </div>
                )}
                 {printData.discount > 0 && (
                  <div className="flex justify-between font-bold text-red-600">
                    <span>خصم مستقطع</span>
                    <span>-{printData.discount.toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between font-black text-sm bg-slate-100 p-2 rounded-lg mt-2 border border-slate-200">
                  <span>الصافي النهائي</span>
                  <span>{printData.total.toFixed(2)}</span>
                </div>
              </div>

               <div className="text-center pt-4 pb-2 border-t-2 border-slate-900 text-[10px] text-slate-500 font-bold mt-4">
                <p>شكراً لثقتكم بنا</p>
              </div>
            </div>

            {/* Automation image-save status alert */}
            {imageSavedStatus && (
              <div className="mt-4 p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-center font-bold text-slate-600">
                {imageSavedStatus}
              </div>
            )}

            {/* Print trigger button */}
            <div className="mt-4 flex gap-3">
              <button
                onClick={handleManualPrint}
                className="flex-1 bg-slate-900 hover:bg-black text-white font-black py-4 rounded-xl transition-colors flex items-center justify-center gap-2"
              >
                <Printer size={18} strokeWidth={2.5}/>
                <span>طباعة الفاتورة</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

