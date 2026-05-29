import React, { useEffect, useState } from "react";
import { Truck, Plus, Search, Edit2, Trash2, X, Check, Save, AlertTriangle, CheckCircle, Smartphone, MapPin } from "lucide-react";
import { Supplier, User } from "../types";

interface SuppliersProps {
  currentUser: User | null;
}

export default function Suppliers({ currentUser }: SuppliersProps) {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Modal Control
  const [showModal, setShowModal] = useState(false);
  const [selectedSupplier, setSelectedSupplier] = useState<Supplier | null>(null);

  // Form fields
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");

  const fetchSuppliers = async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/suppliers");
      if (!response.ok) throw new Error("فشل في تحميل لائحة الموردين من النظام.");
      const data = await response.json();
      setSuppliers(data);
    } catch (err: any) {
      setError(err.message || "حدث خطأ غير متوقع.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSuppliers();
  }, []);

  const handleOpenAdd = () => {
    setSelectedSupplier(null);
    setName("");
    setPhone("");
    setAddress("");
    setError("");
    setShowModal(true);
  };

  const handleOpenEdit = (sup: Supplier) => {
    setSelectedSupplier(sup);
    setName(sup.name);
    setPhone(sup.phone);
    setAddress(sup.address);
    setError("");
    setShowModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (!name || !phone) {
      setError("حقول اسم المورد ورقم الهاتف رئيسية ومطلوبة.");
      return;
    }

    const payload = {
      name,
      phone,
      address,
      logCreator: currentUser?.name || "المدير"
    };

    try {
      const url = selectedSupplier ? `/api/suppliers/${selectedSupplier.id}` : "/api/suppliers";
      const method = selectedSupplier ? "PUT" : "POST";

      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      if (response.ok) {
        setSuccess(selectedSupplier ? "تم تعديل بيانات المورد." : "تم تسجيل المورد الجديد بنجاح في المنظومة.");
        setShowModal(false);
        fetchSuppliers();
        setTimeout(() => setSuccess(""), 3000);
      } else {
        setError("فشلت عملية حفظ المورد، يرجى التأكد من البيانات.");
      }
    } catch (err) {
      setError("خطأ اتصال بالخادم.");
    }
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm("هل ترغب بالفعل بحذف هذا المورد؟")) return;
    try {
      const response = await fetch(`/api/suppliers/${id}?logCreator=${encodeURIComponent(currentUser?.name || "")}`, {
        method: "DELETE"
      });
      if (response.ok) {
        setSuccess("تم إزالة بيانات المورد من النظام بالكامل.");
        fetchSuppliers();
        setTimeout(() => setSuccess(""), 3000);
      } else {
        setError("تعذر الحذف من الخادم.");
      }
    } catch (err) {
      setError("خطأ اتصال بالخادم.");
    }
  };

  const filteredSuppliers = suppliers.filter((s) =>
    s.name.includes(searchQuery) || s.phone.includes(searchQuery)
  );

  return (
    <div className="flex-1 p-4 md:p-6 lg:p-8 overflow-y-auto space-y-4 md:space-y-6 font-sans select-none scrollbar-none" id="suppliers-view" style={{ direction: "rtl" }}>
      {/* Header section */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white p-5 md:p-6 rounded-3xl border border-gray-100 shadow-sm">
        <div className="text-right">
          <h2 className="text-xl font-extrabold text-slate-950 flex items-center gap-2">
            <Truck className="text-slate-950" />
            <span>إدارة الموردين والشركات</span>
          </h2>
          <p className="text-xs text-slate-900 font-extrabold mt-1">تسجيل وتعديل بيانات شركات الجملة ومصانع الأغذية ومتابعة قنوات الاتصال</p>
        </div>

        {(currentUser?.role === "admin" || currentUser?.role === "storekeeper") && (
          <button
            id="btn-add-supplier"
            onClick={handleOpenAdd}
            className="flex items-center gap-2 bg-slate-900 hover:bg-slate-800 text-white font-bold py-2.5 px-5 rounded-xl text-xs transition-all cursor-pointer shadow-md"
          >
            <Plus size={16} />
            <span>تسجيل مورد جديد</span>
          </button>
        )}
      </div>

      {/* Messages */}
      {success && (
        <div className="bg-slate-950 border-r-4 border-slate-700 p-4 rounded-xl text-white text-sm flex items-center gap-3 shadow-md shadow-slate-950/10" id="supplier-success">
          <CheckCircle size={18} />
          <p className="font-semibold text-right">{success}</p>
        </div>
      )}

      {error && !showModal && (
        <div className="bg-red-50 border-r-4 border-red-500 p-4 rounded-xl text-red-700 text-sm flex items-center gap-3" id="supplier-error">
          <AlertTriangle size={18} />
          <p className="font-semibold text-right">{error}</p>
        </div>
      )}

      {/* Filter and search tools */}
      <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm" id="suppliers-search-tool">
        <div className="relative">
          <input
            id="suppliers-search-input"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ابحث عن مورد باسم الشركة أو برقم الهاتف الرئيسي..."
            className="w-full bg-slate-50 border border-slate-100 rounded-xl py-2.5 pr-10 pl-4 text-right text-xs text-gray-700 focus:outline-none focus:ring-2 focus:ring-slate-950/20 focus:border-slate-950 transition-all font-semibold"
          />
          <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-[#222]">
            <Search size={16} />
          </div>
        </div>
      </div>

      {/* Display List Cards grid layout */}
      {loading ? (
        <div className="p-12 text-center text-[#222] font-semibold animate-pulse">تحميل حركة شركاء الإمداد...</div>
      ) : filteredSuppliers.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5" id="suppliers-grid">
          {filteredSuppliers.map((sup) => (
            <div
              key={sup.id}
              className="bg-white rounded-3xl p-5 md:p-6 border border-gray-100 shadow-sm hover:shadow-md transition-all duration-300 relative overflow-hidden"
              id={`supplier-card-${sup.id}`}
            >
              <div className="absolute top-0 left-0 w-20 h-20 bg-slate-100 rounded-full -translate-x-10 -translate-y-10 -z-10"></div>
              <div className="flex justify-between items-start mb-4">
                <div className="w-10 h-10 bg-slate-50 rounded-xl flex items-center justify-center text-slate-800">
                  <Truck size={20} />
                </div>
                {(currentUser?.role === "admin" || currentUser?.role === "storekeeper") && (
                  <div className="flex gap-1.5">
                    <button
                      id={`btn-edit-supplier-${sup.id}`}
                      onClick={() => handleOpenEdit(sup)}
                      className="p-2 bg-slate-50 hover:bg-slate-100 text-slate-600 hover:text-slate-800 rounded-lg transition-all cursor-pointer"
                      title="تعديل المورد"
                    >
                      <Edit2 size={13} />
                    </button>
                    <button
                      id={`btn-delete-supplier-${sup.id}`}
                      onClick={() => handleDelete(sup.id!)}
                      className="p-2 bg-red-50 hover:bg-red-100 text-red-600 border border-red-200/40 rounded-lg transition-all cursor-pointer"
                      title="حذف المورد"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                )}
              </div>

              {/* Supp info list */}
              <div className="text-right space-y-2">
                <h4 className="font-extrabold text-sm text-gray-800 tracking-tight leading-relaxed">{sup.name}</h4>
                
                <div className="flex items-center gap-2 text-xs text-slate-850 mt-1 md:mt-2 justify-end font-bold">
                  <span className="font-bold font-mono">{sup.phone}</span>
                  <Smartphone size={12} className="text-slate-800" />
                </div>

                {sup.address && (
                  <div className="flex items-center gap-2 text-xs text-slate-850 justify-end font-bold">
                    <span className="truncate max-w-[200px]">{sup.address}</span>
                    <MapPin size={12} className="text-slate-800" />
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="bg-white p-12 text-center text-[#222] rounded-3xl border border-gray-100 font-bold">
          <Truck size={36} className="mx-auto mb-2 text-[#222]" />
          <p className="text-xs">لا يوجد موردين مسجلين متوافقين حالياً.</p>
        </div>
      )}

      {/* Supplier Modal Form */}
      {showModal && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex justify-center items-center p-4 z-50 animate-fade-in" id="supplier-modal">
          <div className="bg-white rounded-3xl w-full max-w-md border border-slate-100 shadow-2xl p-6 relative">
            <button
              id="btn-close-supplier-modal"
              onClick={() => setShowModal(false)}
              className="absolute top-4 left-4 p-2 bg-slate-50 hover:bg-slate-100 rounded-lg text-slate-800 hover:text-black transition-all cursor-pointer"
            >
              <X size={16} />
            </button>

            <h3 className="text-base font-black text-gray-800 text-right mb-4">
              {selectedSupplier ? "تعديل بيانات مورد" : "تسجيل مورد تجاري جديد"}
            </h3>

            {error && (
              <div className="mb-4 bg-red-50 border-r-3 border-red-500 p-3 rounded-xl text-red-700 text-xs text-right">
                <p className="font-semibold">{error}</p>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4 text-right">
              <div>
                <label className="block text-xs font-extrabold text-slate-800 mb-1">اسم المورد / الشركة</label>
                <input
                  id="modal-supplier-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="مثال: مصنع النور للأغذية المحفوظة"
                  className="w-full bg-slate-50 border border-slate-100 rounded-xl px-3 py-2.5 text-right text-xs focus:outline-none focus:ring-2 focus:ring-slate-950/20"
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-800 mb-1">رقم الهاتف</label>
                <input
                  id="modal-supplier-phone"
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="أدخل رقم الهاتف للاتصال"
                  className="w-full bg-slate-50 border border-slate-100 rounded-xl px-3 py-2.5 text-left text-xs focus:outline-none focus:ring-2 focus:ring-slate-950/20 font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-800 mb-1">العنوان بالتفصيل</label>
                <textarea
                  id="modal-supplier-address"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="أدخل عنوان المقر الرئيسي للمورد"
                  rows={2}
                  className="w-full bg-slate-50 border border-slate-100 rounded-xl px-3 py-2 text-right text-xs focus:outline-none focus:ring-2 focus:ring-slate-950/20"
                />
              </div>

              <button
                id="btn-save-supplier-submit"
                type="submit"
                className="w-full bg-slate-900 hover:bg-slate-800 text-white font-bold py-3 px-4 rounded-xl text-xs transition-all flex items-center justify-center gap-1.5 mt-4 cursor-pointer"
              >
                <Check size={16} />
                <span>حفظ المورد والتسجيل</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
