import React, { useState, useEffect, useRef } from "react";
import { hasNamedCustomer, money, type CreditInvoice } from "../credit";
import CreditInvoiceNotice from "./CreditInvoiceNotice";
import {
  ShoppingCart,
  Search,
  Trash2,
  Printer,
  Barcode,
  X,
  Wallet,
  AlertTriangle,
  CheckCircle,
  Pause,
  Monitor,
  Download,
  ExternalLink,
  Keyboard
} from "lucide-react";
import { Item, InvoiceItem, User as LoggedUser } from "../types";

interface SalesInvoiceProps {
  currentUser: LoggedUser | null;
}

export default function SalesInvoice({ currentUser }: SalesInvoiceProps) {
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [date, setDate] = useState("");
  const [customerName, setCustomerName] = useState("عميل نقدي افتراضي");
  const [creditCustomers, setCreditCustomers] = useState<string[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/credit", { signal: controller.signal })
      .then(response => response.ok ? response.json() : [])
      .then((invoices: CreditInvoice[]) => {
        const names = invoices.filter(invoice => invoice.type === "sales")
          .map(invoice => invoice.customer_supplier_name?.trim())
          .filter(hasNamedCustomer);
        setCreditCustomers(Array.from(new Set(names)));
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);
  const [saleType, setSaleType] = useState<"retail" | "wholesale">("retail");
  const [paymentSource, setPaymentSource] = useState<"cash_register" | "main_safe">("cash_register");

  // Local Persistent Settings
  const [marketName, setMarketName] = useState(() => localStorage.getItem("supermarket_market_name") || "سوبرماركت المدينة المضيئة");
  const [marketPhone, setMarketPhone] = useState(() => localStorage.getItem("supermarket_market_phone") || "01099887766");
  const [taxRate, setTaxRate] = useState(() => Number(localStorage.getItem("supermarket_tax_rate") ?? "0"));
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "instapay" | "visa" | "vodafone">("cash");

  // Image Saving indicators
  const [isSavingImage, setIsSavingImage] = useState(false);
  const [imageSavedStatus, setImageSavedStatus] = useState("");
  const [savedImageUrl, setSavedImageUrl] = useState("");
  const [savedFilename, setSavedFilename] = useState("");

  // Search
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<Item[]>([]);
  
  // Cart
  const [cart, setCart] = useState<InvoiceItem[]>([]);
  const [cartPage, setCartPage] = useState(1);
  const itemsPerPage = 5;
  
  // Calculations
  const [discount, setDiscount] = useState(0);
  const [discountPercent, setDiscountPercent] = useState<number | string>(0);
  const [enteredPaid, setPaid] = useState<number | null>(null);
  const [creditTitle, setCreditTitle] = useState("");

  // States
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [printedInvoiceId, setPrintedInvoiceId] = useState<any>(null);
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [showShortcutsPopover, setShowShortcutsPopover] = useState(false);
  const [printData, setPrintData] = useState<any>(null);
  const [showInvoiceHistory, setShowInvoiceHistory] = useState(false);
  const [historyInvoices, setHistoryInvoices] = useState<any[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const loadInvoiceHistory = async () => {
    setHistoryLoading(true);
    setShowInvoiceHistory(true);
    try {
      const res = await fetch("/api/invoices?type=sales");
      if (res.ok) {
        const data = await res.json();
        setHistoryInvoices(data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleReprintInvoice = async (invoiceId: number) => {
    try {
      const res = await fetch(`/api/invoices/${invoiceId}`);
      if (res.ok) {
        const { invoice, items } = await res.json();
        setPrintData({
          invoice_number: invoice.invoice_number,
          date: invoice.date,
          customer_name: invoice.customer_supplier_name,
          payment_source: invoice.payment_source,
          payment_method: invoice.payment_method || "cash",
          sale_type: invoice.sale_type || "retail",
          subtotal: invoice.subtotal || invoice.total,
          tax: invoice.tax || 0,
          discount: invoice.discount || 0,
          total: invoice.total,
          paid: invoice.paid || 0,
          remaining: invoice.remaining || 0,
          items: items.map((it: any) => ({
            name: it.name || it.item_name,
            quantity: it.quantity,
            unit: it.unit || "",
            price: it.price || 0,
            total: it.total || 0
          })),
          cashier: invoice.cashier || "الكاشير",
          marketName: marketName,
          marketPhone: marketPhone
        });
        setShowInvoiceHistory(false);
        setShowPrintModal(true);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const barcodeInputRef = useRef<HTMLInputElement>(null);
  const discountInputRef = useRef<HTMLInputElement>(null);
  const paidInputRef = useRef<HTMLInputElement>(null);
  const customerInputRef = useRef<HTMLInputElement>(null);

  const handleSubmitInvoiceRef = useRef<any>(null);
  const clearCartRef = useRef<any>(null);

  const handleHoldInvoice = () => {
    if (cart.length === 0) return;
    alert("تم تعليق الفاتورة بنجاح.");
    clearCart();
  };
  const handleHoldInvoiceRef = useRef<any>(null);

  const generateInvoiceProps = () => {
    const d = new Date();
    const formattedDate = d.toISOString().split("T")[0];
    setDate(formattedDate);

    const randNum = Math.floor(100000 + Math.random() * 900000);
    setInvoiceNumber(`SINV-${randNum}`);
  };

  useEffect(() => {
    generateInvoiceProps();
    if (barcodeInputRef.current) {
      barcodeInputRef.current.focus();
    }
  }, []);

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

          const exactMatch = data.find((i: Item) => i.barcode === searchQuery);
          if (exactMatch) {
            if (!exactMatch.is_unlimited && exactMatch.quantity <= 0) {
              setError(`عفواً، لا يمكن بيع المنتج "${exactMatch.name}" لنفاد الرصيد بالمخزن (الرصيد: 0).`);
            } else {
              addToCart(exactMatch);
            }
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

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key;
      const lowerKey = key.toLowerCase();

      // Save Invoice: Alt+1 OR Ctrl+Enter OR F1
      if ((e.altKey && key === "1") || (e.ctrlKey && key === "Enter") || key === "F1") {
        e.preventDefault();
        if (handleSubmitInvoiceRef.current) {
          handleSubmitInvoiceRef.current();
        }
      } 
      // Focus Barcode / Search: Alt+2 OR Alt+B OR F2
      else if ((e.altKey && (key === "2" || lowerKey === "b")) || key === "F2") {
        e.preventDefault();
        if (barcodeInputRef.current) {
          barcodeInputRef.current.focus();
          barcodeInputRef.current.select();
        }
      } 
      // Toggle Sale Type: Alt+3 OR Alt+T OR F3
      else if ((e.altKey && (key === "3" || lowerKey === "t")) || key === "F3") {
        e.preventDefault();
        setSaleType((prev) => (prev === "retail" ? "wholesale" : "retail"));
      } 
      // Focus Discount: Alt+4 OR Alt+D OR F4
      else if ((e.altKey && (key === "4" || lowerKey === "d")) || key === "F4") {
        e.preventDefault();
        if (discountInputRef.current) {
          discountInputRef.current.focus();
          discountInputRef.current.select();
        }
      } 
      // Focus Paid: Alt+5 OR Alt+P OR F8
      else if ((e.altKey && (key === "5" || lowerKey === "p")) || key === "F8") {
        e.preventDefault();
        if (paidInputRef.current) {
          paidInputRef.current.focus();
          paidInputRef.current.select();
        }
      } 
      // Hold Invoice: Alt+6 OR Alt+H OR F9
      else if ((e.altKey && (key === "6" || lowerKey === "h")) || key === "F9") {
        e.preventDefault();
        if (handleHoldInvoiceRef.current) {
          handleHoldInvoiceRef.current();
        }
      } 
      // Clear Cart: Alt+7 OR Alt+C OR F10
      else if ((e.altKey && (key === "7" || lowerKey === "c")) || key === "F10") {
        e.preventDefault();
        if (clearCartRef.current) {
          clearCartRef.current();
        }
      } 
      // Escape
      else if (key === "Escape" || key === "Esc") {
        if (showPrintModal) {
          e.preventDefault();
          setShowPrintModal(false);
          setPrintData(null);
        } else if (searchQuery) {
          e.preventDefault();
          setSearchQuery("");
          setSearchResults([]);
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showPrintModal, searchQuery]);

  const addToCart = (product: Item) => {
    setError("");

    // BLOCK selling if out of stock
    if (!product.is_unlimited && product.quantity <= 0) {
      setError(`عفواً، لا يمكن بيع المنتج "${product.name}" لعدم توفر رصيد منه بالمخزن (الرصيد: 0).`);
      return;
    }

    const existingIndex = cart.findIndex((i) => i.barcode === product.barcode);
    const selectedPrice = saleType === "retail" ? product.retail_price : product.wholesale_price;

    if (existingIndex > -1) {
      const updatedCart = [...cart];
      const newQty = updatedCart[existingIndex].quantity + 1;
      
      if (!product.is_unlimited && newQty > product.quantity) {
        setError(`عفواً، لا يمكن زيادة الكمية للمنتج "${product.name}". المتاح في المخزن (${product.quantity}) فقط.`);
        return;
      }

      const updatedItem = { ...updatedCart[existingIndex] };
      updatedItem.quantity = newQty;
      updatedItem.total = newQty * updatedItem.price;
      updatedItem.max_quantity = product.quantity;
      updatedItem.is_unlimited = product.is_unlimited;
      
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
        total: selectedPrice,
        max_quantity: product.quantity,
        is_unlimited: product.is_unlimited
      };
      setCart([newItem, ...cart]);
      setCartPage(1);
    }

    if (barcodeInputRef.current) {
      barcodeInputRef.current.focus();
    }
  };

  const updateCartQty = (barcode: string, qtyStr: string) => {
    const qty = parseFloat(qtyStr);
    if (isNaN(qty) || qty <= 0) return;

    const targetItem = cart.find(i => i.barcode === barcode);
    if (targetItem && !targetItem.is_unlimited && targetItem.max_quantity !== undefined && qty > targetItem.max_quantity) {
      setError(`عفواً، الكمية المطلوبة (${qty}) تتجاوز الرصيد المتاح بالمخزن (${targetItem.max_quantity}) للصنف "${targetItem.name}".`);
      return;
    }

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

  const removeFromCart = (barcode: string) => {
    setCart(cart.filter((i) => i.barcode !== barcode));
  };

  const clearCart = () => {
    setCart([]);
    setPaid(null);
    setCreditTitle("");
    setDiscount(0);
    setDiscountPercent(0);
    if (barcodeInputRef.current) {
      barcodeInputRef.current.focus();
    }
  };

  const subtotal = cart.reduce((add, item) => add + item.total, 0);
  const taxAmount = (subtotal * taxRate) / 100;
  const total = Math.max(0, subtotal + taxAmount - discount);
  const paid = enteredPaid ?? money(total);
  const remaining = Math.max(0, money(total - paid));
  const change = Math.max(0, money(paid - total));

  // Handle synchronized discount % and amount changes
  const handleDiscountAmountChange = (valStr: string) => {
    if (valStr === "") {
      setDiscount(0);
      setDiscountPercent("");
      return;
    }
    const val = parseFloat(valStr) || 0;
    setDiscount(val);
    if (subtotal > 0) {
      setDiscountPercent(Number(((val / subtotal) * 100).toFixed(2)));
    } else {
      setDiscountPercent(0);
    }
  };

  const handleDiscountPercentChange = (valStr: string) => {
    if (valStr === "") {
      setDiscountPercent("");
      setDiscount(0);
      return;
    }
    const pct = parseFloat(valStr) || 0;
    setDiscountPercent(pct);
    const val = Number(((subtotal * pct) / 100).toFixed(2));
    setDiscount(val);
  };

  // Re-sync discount amount if subtotal changes and percentage is set
  useEffect(() => {
    if (discountPercent !== "" && Number(discountPercent) > 0) {
      const val = Number(((subtotal * Number(discountPercent)) / 100).toFixed(2));
      setDiscount(val);
    } else if (discount > 0 && subtotal > 0) {
      setDiscountPercent(Number(((discount / subtotal) * 100).toFixed(2)));
    }
  }, [subtotal]);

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
    setImageSavedStatus("جاري تحويل وحفظ صورة الفاتورة في المجلد...");
    try {
      const { toPng } = await import("html-to-image");
      const width = node.offsetWidth || 302;
      const height = node.scrollHeight || node.offsetHeight;

      const dataUrl = await toPng(node, {
        backgroundColor: "#ffffff",
        quality: 1.0,
        pixelRatio: 2,
        cacheBust: true,
        width: width,
        height: height,
        style: {
          transform: "none",
          margin: "0",
          width: "302px",
          minWidth: "302px",
          maxWidth: "302px",
          boxSizing: "border-box"
        }
      });

      const link = document.createElement("a");
link.download = "فاتورة_" + (invoiceNumber || "بدون_رقم") + ".png";
link.href = dataUrl;
link.click();
const data = { success: true, url: dataUrl, filename: link.download };
if (true) {
        setSavedImageUrl(data.url);
        setSavedFilename(data.filename);
        setImageSavedStatus(`تم حفظ صورة الفاتورة بنجاح بالاسم الثابت (${data.filename}).`);
      } else {
        throw new Error((data as any).error || "فشل الرد من الخادم.");
      }
    } catch (err: any) {
      console.error("Image saving failure", err);
      setImageSavedStatus("تعذر حفظ صورة الفاتورة في المجلد.");
    } finally {
      setIsSavingImage(false);
    }
  };


  const handleSubmitInvoice = async () => {
    setError("");
    setSuccess("");

    if (cart.length === 0) {
      setError("الرجاء إضافة صنف واحد على الأقل للفاتورة.");
      return;
    }
    if (paid < 0 || !Number.isFinite(paid)) {
      setError("أدخل مبلغًا مدفوعًا صحيحًا.");
      return;
    }
    if (remaining > 0 && !hasNamedCustomer(customerName)) {
      setError("اكتب اسم العميل لفتح حساب أجل أو اختر اسمًا مسجلًا.");
      customerInputRef.current?.focus();
      return;
    }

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
      customer_name: customerName.trim() || "عميل نقدي افتراضي",
      payment_source: paymentSource,
      sale_type: saleType,
      subtotal,
      tax: taxAmount,
      discount,
      total,
      paid: Math.min(money(paid), money(total)),
      remaining,
      credit_title: remaining > 0 ? creditTitle : "",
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
        setSuccess("تم حفظ الفاتورة وخصم المخزون بنجاح.");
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
          change,
          items: cart,
          cashier: currentUser?.name || "الكاشير",
          marketName,
          marketPhone
        });
        setPrintedInvoiceId(result.invoice_id);
        setShowPrintModal(true);

        setCart([]);
        setPaid(null);
        setCreditTitle("");
        setDiscount(0);
        setDiscountPercent(0);
        if (remaining > 0) {
          setCreditCustomers(names => Array.from(new Set([...names, customerName.trim()])));
        }
        setCustomerName("عميل نقدي افتراضي");
        generateInvoiceProps();
      } else {
        setError(result.error || "حدث خطأ أثناء حفظ الفاتورة.");
      }
    } catch (err) {
      setError("خطأ في الاتصال بالخادم.");
    } finally {
      setLoading(false);
    }
  };

  handleSubmitInvoiceRef.current = handleSubmitInvoice;
  clearCartRef.current = clearCart;
  handleHoldInvoiceRef.current = handleHoldInvoice;

  const handleManualPrint = async () => {
    await saveReceiptAsImage();
  };

  return (
    <div className="w-full space-y-6 select-none font-sans" id="cashier-root-container" style={{ direction: "rtl" }}>
      
      {/* Top Header */}
      <div className="bg-[#c3c6bb] p-4 border border-[#222222] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-[#000000] flex items-center gap-2">
            <Monitor size={20} strokeWidth={1.5} />
            <span>نقطة البيع والتحصيل</span>
          </h2>
          <p className="text-xs text-[#555555] font-semibold mt-1">
            رقم الفاتورة: <span className="font-mono text-[#000000] font-bold">{invoiceNumber}</span> | الكاشير: {currentUser?.name || "الكاشير"}
          </p>
        </div>
        
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadInvoiceHistory}
            className="h-9 px-3 flex items-center justify-center gap-1.5 bg-[#b8bcb2] hover:bg-[#888888] text-[#000000] font-bold text-xs border border-[#888888] transition-colors cursor-pointer"
          >
            <Search size={14} />
            <span>سجل الفواتير</span>
          </button>
          {/* Shortcuts Popover Trigger */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowShortcutsPopover(!showShortcutsPopover)}
              className="bg-[#222222] hover:bg-[#000000] text-[#c3c6bb] hover:text-[#ffffff] px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer border border-[#555555]"
              title="عرض اختصارات المفاتيح"
            >
              <Keyboard size={14} strokeWidth={1.5} />
              <span>اختصارات المفاتيح</span>
            </button>

            {showShortcutsPopover && (
              <div className="absolute left-0 mt-2 w-64 bg-[#222222] text-[#ffffff] border border-[#000000] p-3 shadow-2xl z-50 text-xs">
                <div className="flex justify-between items-center pb-2 mb-2 border-b border-[#444444]">
                  <span className="font-extrabold flex items-center gap-1.5 text-xs text-[#c3c6bb]">
                    <Keyboard size={14} /> دليل اختصارات المفاتيح
                  </span>
                  <button 
                    type="button"
                    onClick={() => setShowShortcutsPopover(false)}
                    className="text-[#888888] hover:text-[#ffffff] p-0.5 cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                </div>
                <div className="space-y-2 text-[11px] font-semibold">
                  <div className="flex justify-between items-center pb-1 border-b border-[#333333]">
                    <span className="text-[#dddddd]">حفظ وتأكيد الفاتورة</span>
                    <span className="bg-[#444444] text-[#ffffff] px-1.5 py-0.5 font-mono text-[10px] border border-[#555555]">Ctrl + Enter</span>
                  </div>
                  <div className="flex justify-between items-center pb-1 border-b border-[#333333]">
                    <span className="text-[#dddddd]">التركيز على الباركود</span>
                    <span className="bg-[#444444] text-[#ffffff] px-1.5 py-0.5 font-mono text-[10px] border border-[#555555]">Alt + 2 / F2</span>
                  </div>
                  <div className="flex justify-between items-center pb-1 border-b border-[#333333]">
                    <span className="text-[#dddddd]">التركيز على المدفوع</span>
                    <span className="bg-[#444444] text-[#ffffff] px-1.5 py-0.5 font-mono text-[10px] border border-[#555555]">Alt + 5</span>
                  </div>
                  <div className="flex justify-between items-center pb-1 border-b border-[#333333]">
                    <span className="text-[#dddddd]">تفريغ السلة</span>
                    <span className="bg-[#444444] text-[#ffffff] px-1.5 py-0.5 font-mono text-[10px] border border-[#555555]">Alt + 7</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-[#dddddd]">إلغاء / إغلاق النافذة</span>
                    <span className="bg-[#444444] text-[#ffffff] px-1.5 py-0.5 font-mono text-[10px] border border-[#555555]">ESC</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="bg-[#222222] text-[#c3c6bb] px-3 py-1.5 text-xs font-bold shrink-0">
            الكاشير: نشط
          </div>
        </div>
      </div>

      {error && (
        <div className="bg-[#c3c6bb] border border-[#222222] p-3 text-[#000000] text-xs flex items-center gap-2 font-bold">
          <AlertTriangle size={16} strokeWidth={1.5} className="text-[#222222] shrink-0" />
          <p>{error}</p>
        </div>
      )}

      {success && (
        <div className="bg-[#c3c6bb] border border-[#222222] p-3 text-[#000000] text-xs flex items-center gap-2 font-bold">
          <CheckCircle size={16} strokeWidth={1.5} className="text-[#000000] shrink-0" />
          <p>{success}</p>
        </div>
      )}

      {/* Main 12-Column Grid Area */}
      <div className="grid grid-cols-12 gap-x-4 gap-y-2 items-start">
        
        {/* Left Column (8 Cols): Cart & Search */}
        <div className="col-span-12 lg:col-span-8 space-y-4">
          
          {/* Search Box */}
          <div className="bg-[#c3c6bb] p-4 border border-[#222222] space-y-2 relative">
            <label className="block text-xs font-extrabold text-[#000000]">البحث عن منتج / مسح الباركود (F2)</label>
            <div className="relative">
              <input
                id="cashier-product-search-bar"
                ref={barcodeInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ابحث باسم المنتج أو امسح الباركود..."
                className="w-full h-9 bg-[#b8bcb2] border border-[#888888] pr-9 pl-3 text-right text-xs font-bold text-[#000000] focus:outline-none focus:border-[#222222]"
              />
              <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none text-[#555555]">
                <Search size={16} strokeWidth={1.5} />
              </div>
            </div>

            {/* Instant Search Results Dropdown overlay */}
            {searchResults.length > 0 && (
              <div className="absolute top-[100%] mt-1 left-0 right-0 bg-[#c3c6bb] border border-[#222222] z-50 max-h-60 overflow-y-auto divide-y divide-[#888888]/40 shadow-xl">
                {searchResults.map((prod) => {
                  const isOutOfStock = !prod.is_unlimited && prod.quantity <= 0;
                  return (
                    <div
                      key={prod.id}
                      onClick={() => {
                        if (isOutOfStock) {
                          setError(`عفواً، لا يمكن بيع المنتج "${prod.name}" لنفاد الرصيد بالمخزن.`);
                          return;
                        }
                        addToCart(prod);
                        setSearchQuery("");
                        setSearchResults([]);
                      }}
                      className={`p-3 flex justify-between items-center text-xs font-bold ${
                        isOutOfStock
                          ? "bg-[#e5e5e5] text-[#888888] cursor-not-allowed opacity-80"
                          : "hover:bg-[#b8bcb2] cursor-pointer text-[#000000]"
                      }`}
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="font-extrabold">{prod.name}</p>
                          {isOutOfStock && (
                            <span className="bg-[#b3261e] text-white text-[10px] px-1.5 py-0.5 rounded font-bold">
                              نفد المخزون
                            </span>
                          )}
                        </div>
                        <p className="text-[#555555] text-[10px] font-mono">{prod.barcode}</p>
                      </div>
                      <div className="text-left">
                        <span className="font-mono">{saleType === "retail" ? (prod.retail_price || 0).toFixed(2) : (prod.wholesale_price || 0).toFixed(2)} ج.م</span>
                        <span className={`block text-[10px] font-mono ${isOutOfStock ? "text-[#b3261e] font-extrabold" : "text-[#555555]"}`}>
                          المتاح: {prod.is_unlimited ? "غير محدود" : `${prod.quantity} ${prod.unit}`}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Cart Table */}
          <div className="bg-[#c3c6bb] border border-[#222222] p-4 space-y-3">
            <div className="flex justify-between items-center border-b border-[#888888] pb-3">
              <h3 className="text-sm font-extrabold text-[#000000] flex items-center gap-2">
                <ShoppingCart size={16} strokeWidth={1.5} />
                <span>محتويات الفاتورة ({cart.length})</span>
              </h3>
              {cart.length > 0 && (
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      alert("تم تعليق الفاتورة بنجاح.");
                      clearCart();
                    }}
                    className="h-8 px-2.5 bg-[#b8bcb2] hover:bg-[#c3c6bb] border border-[#888888] text-xs font-bold text-[#000000] flex items-center gap-2 cursor-pointer"
                  >
                    <Pause size={14} strokeWidth={1.5} />
                    <span>تعليق</span>
                  </button>
                  <button
                    onClick={clearCart}
                    className="h-8 px-2.5 bg-[#b8bcb2] hover:bg-[#c3c6bb] border border-[#888888] text-xs font-bold text-[#000000] flex items-center gap-2 cursor-pointer"
                  >
                    <Trash2 size={14} strokeWidth={1.5} />
                    <span>إفراغ</span>
                  </button>
                </div>
              )}
            </div>

            {cart.length === 0 ? (
              <div className="p-12 text-center text-[#555555] font-bold text-xs space-y-1">
                <p>السلة فارغة حالياً.</p>
                <p className="text-[10px]">امسح الباركود أو استخدم مربع البحث لإضافة أصناف.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs min-w-[750px] border-collapse">
                  <thead>
                    <tr className="bg-[#222222] text-[#c3c6bb] font-bold h-10">
                      <th className="py-3 px-4 whitespace-nowrap w-12">#</th>
                      <th className="py-3 px-4 min-w-[200px]">الصنف</th>
                      <th className="py-3 px-4 text-center whitespace-nowrap w-28">السعر</th>
                      <th className="py-3 px-4 text-center whitespace-nowrap w-36">الكمية</th>
                      <th className="py-3 px-4 text-center whitespace-nowrap w-28">الإجمالي</th>
                      <th className="py-3 px-4 text-left whitespace-nowrap w-16">حذف</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#888888]/40 text-[#000000] font-bold">
                    {cart.slice((cartPage - 1) * itemsPerPage, cartPage * itemsPerPage).map((item, index) => {
                      const actualIndex = (cartPage - 1) * itemsPerPage + index;
                      return (
                        <tr key={actualIndex} className="hover:bg-[#b8bcb2] transition-colors">
                          <td className="py-3 px-4 text-[#555555] font-mono whitespace-nowrap">{actualIndex + 1}</td>
                          <td className="py-3 px-4 min-w-[180px]">
                            <p className="font-extrabold text-sm leading-tight">{item.name}</p>
                            <p className="text-[11px] text-[#555555] font-mono mt-0.5">{item.barcode}</p>
                          </td>
                          <td className="py-3 px-4 text-center font-black font-mono text-sm whitespace-nowrap">
                            {(item.price || 0).toFixed(2)}
                          </td>
                          <td className="py-3 px-4 text-center whitespace-nowrap">
                            <div className="flex items-center justify-center gap-1">
                              <button
                                onClick={() => updateCartQty(item.barcode, String(Math.max(0.1, item.quantity - 1)))}
                                className="w-7 h-7 bg-[#b8bcb2] border border-[#888888] font-black cursor-pointer hover:bg-[#222222] hover:text-[#c3c6bb] transition-colors"
                              >-</button>
                              <input
                                type="number"
                                step="any"
                                value={item.quantity || ""}
                                onChange={(e) => updateCartQty(item.barcode, e.target.value)}
                                className="w-14 h-7 bg-[#b8bcb2] border border-[#888888] text-center text-xs font-bold text-[#000000] focus:outline-none"
                                min="0.001"
                              />
                              <button
                                onClick={() => updateCartQty(item.barcode, String(item.quantity + 1))}
                                className="w-7 h-7 bg-[#b8bcb2] border border-[#888888] font-black cursor-pointer hover:bg-[#222222] hover:text-[#c3c6bb] transition-colors"
                              >+</button>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-center font-black font-mono text-sm whitespace-nowrap">{(item.total || 0).toFixed(2)}</td>
                          <td className="py-3 px-4 text-left whitespace-nowrap">
                            <button
                              onClick={() => removeFromCart(item.barcode)}
                              className="w-8 h-8 flex items-center justify-center bg-[#b8bcb2] hover:bg-[#222222] hover:text-[#c3c6bb] border border-[#888888] cursor-pointer transition-colors"
                              title="إزالة"
                            >
                              <Trash2 size={14} strokeWidth={1.5} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

                {/* Pagination */}
                {Math.ceil(cart.length / itemsPerPage) > 1 && (
                  <div className="flex justify-center items-center gap-x-4 gap-y-2 pt-3 border-t border-[#888888] mt-2">
                    <button
                      onClick={() => setCartPage(prev => Math.max(1, prev - 1))}
                      disabled={cartPage === 1}
                      className="px-3 h-7 bg-[#b8bcb2] border border-[#888888] text-xs font-bold cursor-pointer disabled:opacity-40"
                    >السابق</button>
                    <span className="text-xs font-bold">{cartPage} / {Math.ceil(cart.length / itemsPerPage)}</span>
                    <button
                      onClick={() => setCartPage(prev => Math.min(Math.ceil(cart.length / itemsPerPage), prev + 1))}
                      disabled={cartPage === Math.ceil(cart.length / itemsPerPage)}
                      className="px-3 h-7 bg-[#b8bcb2] border border-[#888888] text-xs font-bold cursor-pointer disabled:opacity-40"
                    >التالي</button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right Column (4 Cols): Checkout & Summary */}
        <div className="col-span-12 lg:col-span-4 bg-[#c3c6bb] border border-[#222222] p-4 space-y-4">
          <h3 className="text-sm font-extrabold text-[#000000] border-b border-[#888888] pb-2">
            بيانات التحصيل والتصفية
          </h3>

          <div className="space-y-3 text-xs font-bold text-[#000000]">
            
            {/* Sale Type */}
            <div>
              <label className="block text-[#000000] mb-1">نوع البيع</label>
              <div className="grid grid-cols-2 gap-x-4 gap-y-2 bg-[#b8bcb2] p-1 border border-[#888888]">
                <button
                  type="button"
                  onClick={() => setSaleType("retail")}
                  className={`h-8 text-xs font-bold cursor-pointer ${saleType === "retail" ? "bg-[#222222] text-[#c3c6bb]" : "text-[#000000]"}`}
                >قطاعي</button>
                <button
                  type="button"
                  onClick={() => setSaleType("wholesale")}
                  className={`h-8 text-xs font-bold cursor-pointer ${saleType === "wholesale" ? "bg-[#222222] text-[#c3c6bb]" : "text-[#000000]"}`}
                >جملة</button>
              </div>
            </div>

            {/* Customer Name */}
            <div>
              <label htmlFor="sales-customer-name" className="block text-[#000000] mb-1">اسم العميل</label>
              <input
                id="sales-customer-name"
                list="sales-credit-customers"
                ref={customerInputRef}
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="اسم العميل..."
                className="w-full h-9 bg-[#b8bcb2] border border-[#888888] px-3 text-right text-xs font-bold text-[#000000] focus:outline-none focus:border-[#222222]"
              />
              <datalist id="sales-credit-customers">
                {creditCustomers.map(name => <option key={name} value={name} />)}
              </datalist>
            </div>

            {/* Totals Breakdown */}
            <div className="bg-[#b8bcb2] p-3 border border-[#888888] space-y-2">
              <div className="flex justify-between">
                <span className="text-[#555555]">المجموع الفرعي:</span>
                <span className="font-mono">{(subtotal || 0).toFixed(2)} ج.م</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#555555]">الضريبة ({taxRate}%):</span>
                <span className="font-mono">{(taxAmount || 0).toFixed(2)} ج.م</span>
              </div>
              <div className="pt-2 border-t border-[#888888] space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-[#000000] font-bold">الخصم (% نسبة):</span>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="100"
                    value={discountPercent !== "" ? discountPercent : ""}
                    onChange={(e) => handleDiscountPercentChange(e.target.value)}
                    className="w-24 h-7 bg-[#c3c6bb] border border-[#888888] text-center text-xs font-bold text-[#000000] focus:outline-none focus:border-[#222222] font-mono"
                    placeholder="0 %"
                  />
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-[#000000] font-bold">الخصم (قيمة ج.م):</span>
                  <input
                    ref={discountInputRef}
                    type="number"
                    step="0.01"
                    min="0"
                    value={discount || ""}
                    onChange={(e) => handleDiscountAmountChange(e.target.value)}
                    className="w-24 h-7 bg-[#c3c6bb] border border-[#888888] text-center text-xs font-bold text-[#000000] focus:outline-none focus:border-[#222222] font-mono"
                    placeholder="0.00"
                  />
                </div>
              </div>
            </div>

            {/* Final Total Display */}
            <div className="bg-[#222222] text-[#c3c6bb] p-3 flex justify-between items-center font-black text-sm">
              <span>الإجمالي النهائي:</span>
              <span className="text-xl font-mono">{(total || 0).toFixed(2)} <span className="text-xs">ج.م</span></span>
            </div>

            {/* Payment Options */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2">
              <div>
                <label className="block text-[#000000] mb-1">طريقة الدفع</label>
                <select
                  value={paymentMethod}
                  onChange={(e: any) => setPaymentMethod(e.target.value)}
                  className="w-full h-9 bg-[#b8bcb2] border border-[#888888] px-2 text-right text-xs font-bold text-[#000000] cursor-pointer focus:outline-none focus:border-[#222222]"
                >
                  <option value="cash">نقداً (كاش)</option>
                  <option value="instapay">انستاباي</option>
                  <option value="visa">بطاقة بنكية</option>
                  <option value="vodafone">محفظة إلكترونية</option>
                </select>
              </div>
              <div>
                <label className="block text-[#000000] mb-1">الخزنة / الإيداع</label>
                <select
                  value={paymentSource}
                  onChange={(e: any) => setPaymentSource(e.target.value)}
                  className="w-full h-9 bg-[#b8bcb2] border border-[#888888] px-2 text-right text-xs font-bold text-[#000000] cursor-pointer focus:outline-none focus:border-[#222222]"
                >
                  <option value="cash_register">درج الكاشير</option>
                  <option value="main_safe">الخزنة الرئيسية</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2">
              <div>
                <label className="block text-[#000000] mb-1">المدفوع</label>
                <input
                  ref={paidInputRef}
                  type="number"
                  step="0.01"
                  value={paid === 0 ? "" : paid}
                  onChange={(e) => setPaid(Number(e.target.value))}
                  className="w-full h-9 bg-[#b8bcb2] border border-[#888888] px-3 text-center text-xs font-bold text-[#000000] focus:outline-none focus:border-[#222222]"
                  placeholder="0.00"
                />
                <div className="flex flex-wrap gap-1 mt-1">
                  <button type="button" onClick={() => setPaid(null)} className="flex-1 py-1 bg-[#c3c6bb] hover:bg-[#888888] text-[#000000] text-[10px] font-bold border border-[#888888] transition-colors cursor-pointer">كامل المبلغ</button>
                  <button type="button" onClick={() => setPaid(0)} className="flex-1 px-2 py-1 border border-[#888888] text-[10px] font-bold">كامل المبلغ آجل</button>
                  <button type="button" onClick={() => setPaid(50)} className="flex-1 py-1 bg-[#c3c6bb] hover:bg-[#888888] text-[#000000] text-[10px] font-bold border border-[#888888] transition-colors cursor-pointer">50</button>
                  <button type="button" onClick={() => setPaid(100)} className="flex-1 py-1 bg-[#c3c6bb] hover:bg-[#888888] text-[#000000] text-[10px] font-bold border border-[#888888] transition-colors cursor-pointer">100</button>
                  <button type="button" onClick={() => setPaid(200)} className="flex-1 py-1 bg-[#c3c6bb] hover:bg-[#888888] text-[#000000] text-[10px] font-bold border border-[#888888] transition-colors cursor-pointer">200</button>
                </div>
              </div>
              <div>
                <label className="block text-[#000000] mb-1">{change > 0 ? "الباقي للعميل" : "المتبقي على العميل"}</label>
                <div className="w-full h-9 bg-[#b8bcb2] border border-[#888888] flex items-center justify-center font-bold font-mono">
                  {(change || remaining).toFixed(2)}
                </div>
              </div>
            </div>

            {remaining > 0 && <CreditInvoiceNotice value={creditTitle} onChange={setCreditTitle} />}
            {/* Submit */}
            <button
              onClick={handleSubmitInvoice}
              disabled={loading || cart.length === 0}
              className="w-full h-10 bg-[#222222] hover:bg-[#000000] text-[#c3c6bb] font-bold text-xs transition-colors flex items-center justify-center gap-x-4 gap-y-2 cursor-pointer disabled:opacity-40"
            >
              <Wallet size={16} strokeWidth={1.5} />
              <span>{loading ? "جاري الحفظ..." : "حفظ وتأكيد الفاتورة"}</span>
            </button>

          </div>
        </div>

      </div>

      {/* Invoice History Modal */}
      {showInvoiceHistory && (
        <div className="fixed inset-0 bg-[#000000]/60 flex justify-center items-center p-4 z-50">
          <div className="bg-[#c3c6bb] border border-[#222222] p-4 w-full max-w-2xl relative space-y-4 max-h-[90vh] flex flex-col">
            <button
              onClick={() => setShowInvoiceHistory(false)}
              className="absolute top-3 left-3 w-7 h-7 flex items-center justify-center bg-[#b8bcb2] hover:bg-[#222222] hover:text-[#c3c6bb] border border-[#888888] text-[#000000] cursor-pointer"
            >
              <X size={14} />
            </button>
            <h3 className="text-sm font-black text-[#000000] border-b border-[#888888] pb-2">
              سجل الفواتير السابقة
            </h3>
            <div className="overflow-y-auto flex-1 bg-white border border-[#888888]">
              {historyLoading ? (
                <div className="p-8 text-center text-[#555555] font-bold">جاري تحميل الفواتير...</div>
              ) : historyInvoices.length > 0 ? (
                <table className="w-full text-sm text-center border-collapse">
                  <thead>
                    <tr className="bg-[#222222] text-[#c3c6bb]">
                      <th className="py-2 px-3">رقم الفاتورة</th>
                      <th className="py-2 px-3">العميل</th>
                      <th className="py-2 px-3">التاريخ</th>
                      <th className="py-2 px-3">الإجمالي</th>
                      <th className="py-2 px-3">إجراء</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#888888]/40">
                    {historyInvoices.map((inv) => (
                      <tr key={inv.id} className="hover:bg-[#b8bcb2] transition-colors text-black font-bold">
                        <td className="py-2 px-3 font-mono">{inv.invoice_number}</td>
                        <td className="py-2 px-3">{inv.customer_supplier_name || "عميل نقدي"}</td>
                        <td className="py-2 px-3 font-mono">{inv.date}</td>
                        <td className="py-2 px-3 font-mono">{(inv.total || 0).toFixed(2)} ج.م</td>
                        <td className="py-2 px-3">
                          <button
                            onClick={() => handleReprintInvoice(inv.id)}
                            className="bg-[#222222] text-[#c3c6bb] hover:bg-[#000000] px-3 py-1 font-bold text-xs flex items-center gap-1 mx-auto cursor-pointer"
                          >
                            <Printer size={12} /> طباعة
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div className="p-8 text-center text-[#555555] font-bold">لا توجد فواتير سابقة.</div>
              )}
            </div>
          </div>
        </div>
      )}
      {/* Thermal Print Modal */}
      {showPrintModal && printData && (
        <div className="fixed inset-0 bg-[#000000]/60 flex justify-center items-center p-4 z-50">
          <div className="bg-[#c3c6bb] border border-[#222222] p-4 w-full max-w-sm relative space-y-3">
            <button
              id="btn-close-print-modal"
              onClick={() => {
                setShowPrintModal(false);
                setPrintData(null);
              }}
              className="absolute top-3 left-3 w-7 h-7 flex items-center justify-center bg-[#b8bcb2] hover:bg-[#222222] hover:text-[#c3c6bb] border border-[#888888] text-[#000000] cursor-pointer"
            >
              <X size={14} />
            </button>

            <h3 className="text-xs font-black text-[#000000] text-center border-b border-[#888888] pb-2">
              فاتورة مبيعات مبسطة
            </h3>

            <div
              id="thermal-receipt-printable-area"
              className="printable-receipt"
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
                border: "1px solid #000000",
                lineHeight: "1.4"
              }}
            >
              {/* Receipt Header */}
              <div style={{ textAlign: "center", marginBottom: "8px" }}>
                <h4 style={{ fontSize: "15px", fontWeight: "900", margin: "0 0 2px 0", color: "#000000" }}>
                  {printData.marketName || "سوبرماركت المدينة المنورة"}
                </h4>
                {printData.marketPhone && (
                  <p style={{ fontSize: "10px", margin: "0", color: "#444444" }}>
                    هاتف: {printData.marketPhone}
                  </p>
                )}
                <div style={{ margin: "6px 0 4px 0", padding: "2px 0", borderTop: "1px solid #000000", borderBottom: "1px solid #000000", fontWeight: "bold", fontSize: "11px" }}>
                  إيصال مبيعات
                </div>
              </div>

              {/* Receipt Meta Details */}
              <div style={{ fontSize: "10px", fontWeight: "bold", borderBottom: "1px dashed #000000", paddingBottom: "6px", marginBottom: "6px" }}>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span>رقم الفاتورة:</span>
                  <span style={{ fontFamily: "monospace", fontSize: "11px" }}>{printData.invoice_number}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", marginTop: "2px" }}>
                  <span>التاريخ:</span>
                  <span>{printData.arabicDateStr || printData.date}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", marginTop: "2px" }}>
                  <span>العميل:</span>
                  <span>{printData.customer_name || "عميل نقدي"}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", marginTop: "2px" }}>
                  <span>الكاشير:</span>
                  <span>{printData.cashier || "النظام"}</span>
                </div>
              </div>

              {/* Items Table */}
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "10px", marginBottom: "8px" }}>
                <thead>
                  <tr style={{ borderBottom: "1.5px solid #000000", fontWeight: "900" }}>
                    <th style={{ textAlign: "right", paddingBottom: "4px" }}>الصنف</th>
                    <th style={{ textAlign: "center", paddingBottom: "4px", width: "32px" }}>ك</th>
                    <th style={{ textAlign: "center", paddingBottom: "4px", width: "45px" }}>السعر</th>
                    <th style={{ textAlign: "left", paddingBottom: "4px", width: "55px" }}>الإجمالي</th>
                  </tr>
                </thead>
                <tbody>
                  {printData.items.map((it: any, index: number) => (
                    <tr key={index} style={{ borderBottom: "1px dashed #dddddd" }}>
                      <td style={{ textAlign: "right", padding: "4px 0", fontWeight: "bold", wordBreak: "break-word" }}>
                        {it.name}
                      </td>
                      <td style={{ textAlign: "center", padding: "4px 0", fontFamily: "monospace" }}>
                        {it.quantity}
                      </td>
                      <td style={{ textAlign: "center", padding: "4px 0", fontFamily: "monospace" }}>
                        {(it.price || 0).toFixed(1)}
                      </td>
                      <td style={{ textAlign: "left", padding: "4px 0", fontWeight: "bold", fontFamily: "monospace" }}>
                        {(it.total || 0).toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* Totals Summary */}
              <div style={{ borderTop: "1.5px solid #000000", paddingTop: "6px", fontSize: "10px", fontWeight: "bold" }}>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "2px" }}>
                  <span>المجموع الفرعي:</span>
                  <span style={{ fontFamily: "monospace" }}>{(printData.subtotal || 0).toFixed(2)} ج.م</span>
                </div>

                {printData.tax > 0 && (
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "2px" }}>
                    <span>الضريبة:</span>
                    <span style={{ fontFamily: "monospace" }}>{(printData.tax || 0).toFixed(2)} ج.م</span>
                  </div>
                )}

                {printData.discount > 0 && (
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "2px" }}>
                    <span>الخصم:</span>
                    <span style={{ fontFamily: "monospace" }}>-{(printData.discount || 0).toFixed(2)} ج.م</span>
                  </div>
                )}

                <div style={{
                  display: "flex",
                  justifyContent: "space-between",
                  backgroundColor: "#000000",
                  color: "#ffffff",
                  padding: "5px 6px",
                  fontWeight: "900",
                  fontSize: "12px",
                  marginTop: "4px",
                  marginBottom: "4px"
                }}>
                  <span>الإجمالي النهائي:</span>
                  <span style={{ fontFamily: "monospace" }}>{(printData.total || 0).toFixed(2)} ج.م</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "10px", marginTop: "4px" }}>
                  <span>طريقة الدفع:</span>
                  <span style={{ fontFamily: "monospace", fontWeight: "bold" }}>
                    {printData.payment_method === "cash" ? "نقدي" : printData.payment_method === "visa" ? "فيزا" : printData.payment_method === "instapay" ? "إنستاباي" : printData.payment_method === "vodafone" ? "فودافون كاش" : "غير محدد"}
                  </span>
                </div>
                {printData.paid !== undefined && (
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "10px", color: "#333333", marginTop: "2px" }}>
                    <span>المدفوع:</span>
                    <span style={{ fontFamily: "monospace" }}>{(printData.paid || 0).toFixed(2)} ج.م</span>
                  </div>
                )}
                {printData.remaining !== undefined && (
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "10px", color: "#333333", marginTop: "2px" }}>
                    <span>{printData.change > 0 ? "الباقي للعميل" : "المتبقي على العميل"}</span>
                    <span style={{ fontFamily: "monospace" }}>{(printData.change || printData.remaining || 0).toFixed(2)} ج.م</span>
                  </div>
                )}
              </div>

              {/* Footer */}
              <div style={{ textAlign: "center", marginTop: "10px", paddingTop: "6px", borderTop: "1px dashed #000000", fontSize: "9px", fontWeight: "bold", color: "#222222" }}>
                <p style={{ margin: "0 0 2px 0" }}>شكراً لتسوقكم معنا! يسعدنا خدمتكم دائماً.</p>
                <p style={{ margin: "0", fontSize: "8px", color: "#666666", fontFamily: "monospace" }}>InnoCode POS System</p>
              </div>
            </div>


            <button
              onClick={handleManualPrint}
              className="w-full h-9 bg-[#222222] hover:bg-[#000000] text-[#c3c6bb] font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Printer size={14} />
              <span>طباعة</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
